import { test, expect } from "@playwright/test";
import { randomUUID, randomFillSync } from "node:crypto";
import sharp from "sharp";
test("private image upload and repost persist in local Appwrite fixture", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(120000);
  await page.goto("/sign-up");
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await page.locator('input[name="name"]').fill("Media Tester");
  await page
    .locator('input[name="email"]')
    .fill(`media-${info.project.name}-${randomUUID()}@example.test`);
  await page.locator('input[name="password"]').fill("Test-password-123!");
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.locator('input[value="events"]').check();
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await page.goto("/create");
  await expect(page.locator('input[type="file"]')).toBeEnabled();
  const large = info.project.name === "desktop";
  const bytes = large
    ? await sharp(randomFillSync(Buffer.alloc(2500 * 2500 * 3)), {
        raw: { width: 2500, height: 2500, channels: 3 },
      })
        .jpeg({ quality: 85 })
        .toBuffer()
    : await sharp({
        create: { width: 8, height: 8, channels: 3, background: "green" },
      })
        .png()
        .toBuffer();
  if (large) expect(bytes.length).toBeGreaterThan(4 * 1024 * 1024);
  const files = [
    {
      name: large ? "shymkent.jpg" : "shymkent.png",
      mimeType: large ? "image/jpeg" : "image/png",
      buffer: bytes,
    },
  ];
  if (large) {
    const png = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: "green",
      },
    })
      .png()
      .toBuffer();
    const webp = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: "blue",
      },
    })
      .webp()
      .toBuffer();
    files.push(
      { name: "extra.png", mimeType: "image/png", buffer: png },
      { name: "extra.webp", mimeType: "image/webp", buffer: webp },
      { name: "extra-two.webp", mimeType: "image/webp", buffer: webp },
    );
  }
  const close = { connection: "close" };
  if (large) {
    const headers = {
      ...close,
      origin: new URL(page.url()).origin,
      "x-city-draft": randomUUID(),
      "x-city-file": randomUUID(),
      "x-city-start": "0",
      "x-city-position": "0",
      "x-city-mime": "image/png",
      "x-city-total": String(bytes.length),
    };
    const upload = (data: Buffer, updated = {}) =>
      page.request.post("/api/media/upload", {
        data,
        headers: { ...headers, ...updated },
      });
    expect(
      (
        await upload(Buffer.alloc(16), { origin: "https://example.test" })
      ).status(),
    ).toBe(403);
    expect(
      (
        await upload(Buffer.alloc(16), {
          "x-city-total": String(5 * 1024 * 1024 + 1),
        })
      ).status(),
    ).toBe(400);
    expect((await upload(Buffer.alloc(16))).status()).toBe(400);
    expect(
      (
        await upload(files[1].buffer, {
          "x-city-mime": "image/webp",
          "x-city-total": String(files[1].buffer.length),
        })
      ).status(),
    ).toBe(415);

    const firstPart = bytes.subarray(0, 4 * 1024 * 1024);
    const pending = await upload(firstPart, {
      "x-city-mime": "image/jpeg",
    });
    expect(await pending.json()).toEqual({ complete: false });
    expect(
      (
        await page.request.get("/api/media/" + headers["x-city-file"], {
          headers: close,
        })
      ).status(),
    ).toBe(404);
  }
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.locator(".app-upload-previews img")).toHaveCount(
    files.length,
  );
  if (large) {
    await page.route("**/api/media/upload", (route) =>
      route.request().headers()["x-city-start"] === "0"
        ? route.continue()
        : route.abort(),
    );
    await page.getByRole("button", { name: "Опубликовать" }).click();
    await expect(page.locator(".post-composer").getByRole("alert")).toHaveText(
      "Не удалось загрузить изображение. Попробуйте снова.",
    );
    await page.unroute("**/api/media/upload");
  }
  await page.getByRole("button", { name: "Опубликовать" }).click();
  await expect(page).toHaveURL(/\/posts\//);
  const postUrl = page.url();
  await expect(page.locator(".app-media-grid img")).toHaveCount(files.length);
  const imageUrls = await page
    .locator(".app-media-grid a")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  const imageUrl = await page
    .locator(".app-media-grid a")
    .first()
    .getAttribute("href");
  expect(imageUrl).toMatch(/^\/api\/media\/[a-z0-9]+$/);
  const response = await page.request.get(imageUrl!, { headers: close });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain(
    large ? "image/jpeg" : "image/png",
  );
  const anonymous = await browser.newContext({ baseURL: page.url() });
  expect(
    (
      await anonymous.request.get(imageUrl!, {
        maxRedirects: 0,
        headers: close,
      })
    ).status(),
  ).toBe(307);
  expect(
    (
      await anonymous.request.post("/api/media/upload", {
        data: Buffer.from([1]),
        headers: close,
      })
    ).status(),
  ).toBe(403);
  await anonymous.close();
  const viewer = await browser.newContext({ baseURL: page.url() });
  try {
    const other = await viewer.newPage();
    await other.goto("/sign-up");
    await other.getByRole("button", { name: "РУС", exact: true }).click();
    await other.locator('input[name="name"]').fill("Media Viewer");
    await other
      .locator('input[name="email"]')
      .fill(`viewer-${randomUUID()}@example.test`);
    await other.locator('input[name="password"]').fill("Test-password-123!");
    await other.getByRole("button", { name: "Зарегистрироваться" }).click();
    await expect(other).toHaveURL(/onboarding$/);
    await other.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(other).toHaveURL(/feed$/);
    const fileId = imageUrl!.split("/").pop();
    const direct = await viewer.request.get(
      `http://127.0.0.1:54321/v1/storage/buckets/your-city-post-media/files/${fileId}/view`,
      { headers: close },
    );
    expect(direct.status()).toBe(401);
    expect(await direct.body()).toHaveLength(0);
    const deleteAttempt = await viewer.request.delete(
      `http://127.0.0.1:54321/v1/storage/buckets/your-city-post-media/files/${fileId}`,
      { headers: close },
    );
    expect(deleteAttempt.status()).toBe(401);
    const replacement = await viewer.request.post("/api/media/upload", {
      headers: {
        ...close,
        origin: new URL(postUrl).origin,
        "x-city-draft": new URL(postUrl).pathname.split("/").pop()!,
        "x-city-file": fileId!,
        "x-city-mime": large ? "image/jpeg" : "image/png",
        "x-city-total": String(bytes.length),
        "x-city-start": "0",
        "x-city-position": "0",
      },
      data: bytes.subarray(0, 4 * 1024 * 1024),
    });
    expect(replacement.status()).toBe(409);
    const allowed = await viewer.request.get(imageUrl!, { headers: close });
    expect(allowed.status()).toBe(200);
    expect(await allowed.body()).toEqual(bytes);
    expect(allowed.headers()["cache-control"]).toContain("no-store");
    await other.goto(postUrl);
    await other
      .getByRole("button", { name: "Заблокировать", exact: true })
      .click();
    await expect(other).toHaveURL(/profile$/);
    const denied = await viewer.request.get(imageUrl!, { headers: close });
    expect(denied.status()).toBe(404);
    expect(await denied.body()).toHaveLength(0);
  } finally {
    await viewer.close();
  }
  await page.getByRole("button", { name: "Репост" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Отменить репост" }),
  ).toContainText("1");
  await page.goto("/feed?mode=city");
  await expect(page.locator(".app-repost-attribution")).toBeVisible();
  if (info.project.name === "mobile")
    await page.setViewportSize({ width: 375, height: 812 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page
    .locator(".app-post")
    .first()
    .getByRole("button", { name: "Отменить репост" })
    .click();
  await expect(
    page.locator(".app-post").first().getByRole("button", { name: "Репост" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".app-repost-attribution")).toHaveCount(0);
  await page.goto(postUrl);
  await page.getByRole("button", { name: "Удалить публикацию" }).click();
  await expect(page).toHaveURL(/\/feed$/);
  expect((await page.request.get(imageUrl!, { headers: close })).status()).toBe(
    404,
  );
  for (const url of imageUrls)
    expect((await page.request.get(url, { headers: close })).status()).toBe(
      404,
    );
});
