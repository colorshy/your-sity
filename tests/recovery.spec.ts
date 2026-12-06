import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const oldPassword = "Test-password-123!";
const newPassword = "New-test-password-321!";
const neutralMessage =
  "Если с этим email связан аккаунт, запрос на отправку ссылки восстановления принят.";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
}

async function requestLink(page: Page, email: string) {
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  const submitted = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/forgot-password",
  );
  await page.getByRole("button", { name: "Отправить ссылку" }).click();
  await submitted;
  await expect(page).toHaveURL(/\/forgot-password\?message=requested$/);
  const status = page.getByRole("status");
  await expect(status.getByText(neutralMessage, { exact: true })).toBeVisible();
  return status.innerText();
}

async function readMail(page: Page, email: string) {
  const inbox = new URL("http://127.0.0.1:54321/fixture/recovery-mail");
  inbox.searchParams.set("email", email);
  let callback = "";
  await expect
    .poll(async () => {
      const response = await page.request.get(inbox.href);
      if (response.ok()) callback = (await response.json()).callback;
      return response.status();
    })
    .toBe(200);
  return callback;
}

async function submitPassword(
  page: Page,
  password: string,
  confirmation = password,
) {
  await page.getByLabel("Новый пароль", { exact: true }).fill(password);
  await page.getByLabel("Подтвердите пароль").fill(confirmation);
  await page.getByRole("button", { name: "Сохранить пароль" }).click();
}

test("recovery preserves the resident profile, posts and existing session", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const email = `recovery-${randomUUID()}@example.test`;
  await signIn(page, email, oldPassword);
  await expect(page).toHaveURL(/\/feed$/);
  await page.goto("/create");
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await page.locator('select[name="community"]').selectOption("events");
  await page
    .locator('textarea[name="body"]')
    .fill("Post created before password recovery");
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  await expect(page).toHaveURL(/\/posts\/[a-z0-9]+$/);
  const post = page.url();
  const author = await page
    .locator('.post a[href^="/people/"]')
    .first()
    .getAttribute("href");
  const other = await browser.newContext({ baseURL });
  try {
    const recovery = await other.newPage();
    await recovery.goto("/sign-in");
    await recovery
      .getByRole("link", { name: "Құпиясөзді ұмыттыңыз ба?" })
      .click();
    await expect(recovery).toHaveURL(/\/forgot-password$/);
    await recovery.getByRole("button", { name: "РУС", exact: true }).click();
    const known = await requestLink(recovery, email);
    await recovery
      .getByRole("link", { name: "Отправить запрос ещё раз" })
      .click();
    await expect(recovery).toHaveURL(/\/forgot-password$/);
    expect(await requestLink(recovery, `unknown-${email}`)).toBe(known);
    const mail = await readMail(recovery, email);
    const callback = new URL(mail);
    callback.searchParams.set("next", "https://example.invalid");
    const response = await recovery.request.get(callback.href, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(response.headers()["location"]).toBe(
      new URL("/reset-password", baseURL).href,
    );
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["set-cookie"]).toMatch(
      /Path=\/reset-password;.*HttpOnly/,
    );
    await recovery.goto(response.headers()["location"]);
    await expect(recovery.locator("body")).not.toContainText(
      callback.searchParams.get("secret")!,
    );
    await submitPassword(recovery, newPassword, oldPassword);
    await expect(recovery.getByRole("main").getByRole("alert")).toHaveText(
      "Пароли не совпадают.",
    );
    await recovery
      .locator("form")
      .filter({ has: recovery.getByLabel("Новый пароль", { exact: true }) })
      .evaluate((form) => {
        (form as HTMLFormElement).noValidate = true;
      });
    await submitPassword(recovery, "weak");
    await expect(recovery.getByRole("main").getByRole("alert")).toContainText(
      "от 8 до 128",
    );
    await submitPassword(recovery, "Provider-rate-limit");
    await expect(recovery.getByRole("main").getByRole("alert")).toHaveText(
      "Слишком много запросов. Попробуйте позже.",
    );
    await submitPassword(recovery, "password");
    await expect(recovery.getByRole("main").getByRole("alert")).toContainText(
      "от 8 до 128",
    );
    await submitPassword(recovery, newPassword);
    await expect(recovery).toHaveURL(/\/sign-in\?message=password-reset$/);
    await expect(recovery.getByRole("status")).toHaveText(
      "Пароль изменён. Войдите с новым паролем.",
    );
    expect(
      (await other.cookies()).some((c) =>
        /your-city-(session|recovery)/.test(c.name),
      ),
    ).toBe(false);

    await recovery.goto(mail);
    await submitPassword(recovery, oldPassword);
    await expect(recovery.getByRole("main").getByRole("alert")).toContainText(
      "уже использована",
    );
    await signIn(recovery, email, oldPassword);
    await expect(recovery).toHaveURL(/\/sign-in\?error=auth$/);
    await signIn(recovery, email, newPassword);
    await expect(recovery).toHaveURL(/\/feed$/);
    await recovery.goto(post);
    await expect(
      recovery
        .locator(".post-body")
        .filter({ hasText: "Post created before password recovery" }),
    ).toBeVisible();
    expect(
      await recovery
        .locator('.post a[href^="/people/"]')
        .first()
        .getAttribute("href"),
    ).toBe(author);
    await recovery.goto(author!);
    await expect(
      recovery.getByRole("heading", { name: "Test Resident" }),
    ).toBeVisible();
    await expect(
      recovery
        .locator(".post-body")
        .filter({ hasText: "Post created before password recovery" }),
    ).toBeVisible();
    await page.goto(post);
    await expect(
      page
        .locator(".post-body")
        .filter({ hasText: "Post created before password recovery" }),
    ).toBeVisible();
    expect(
      (await context.cookies()).some((c) => c.name === "your-city-session"),
    ).toBe(true);
  } finally {
    await other.close();
  }
});

test("expired and malformed recovery links cannot update the account", async ({
  page,
}) => {
  const email = `expired-${randomUUID()}@example.test`;
  await signIn(page, email, oldPassword);
  await expect(page).toHaveURL(/\/feed$/);
  await page.goto("/forgot-password");
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await requestLink(page, email);
  await page.goto(await readMail(page, email));
  await expect(page).toHaveURL(/\/reset-password$/);
  await submitPassword(page, newPassword);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ссылка недействительна",
  );
  await expect(page.getByLabel("Новый пароль", { exact: true })).toHaveCount(0);

  await page.goto("/auth/recovery?userId=one&userId=two&secret=ignored");
  await expect(page).toHaveURL(/\/reset-password\?error=link$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ссылка недействительна",
  );
  await signIn(page, email, oldPassword);
  await expect(page).toHaveURL(/\/feed$/);
});
