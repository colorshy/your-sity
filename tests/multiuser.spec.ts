import { test, expect, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
const live = process.env.YOUR_CITY_LIVE_BETA === "1";
async function account(
  page: Page,
  email: string,
  name: string,
  password: string,
) {
  const signup = !live || process.env.BETA_REGISTER_ACCOUNTS === "1";
  await page.goto(signup ? "/sign-up" : "/sign-in");
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  if (signup) await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page
    .getByRole("button", {
      name: signup ? "Зарегистрироваться" : "Войти",
      exact: true,
    })
    .click();
  if (signup) {
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.locator('input[value="events"]').check();
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  }
  await expect(page).toHaveURL(/\/feed$/);
  await expect(
    page.getByRole("heading", { name: /^(Лента города|Қала лентасы)$/ }),
  ).toBeVisible();
  // Login restores the saved profile locale; select RU after that server response.
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await page.goto("/communities");
  const card = page
    .locator("article")
    .filter({ has: page.locator('a[href="/communities/events"]') });
  const join = card.getByRole("button", { name: "Вступить", exact: true });
  if (await join.count()) {
    await join.click();
    await expect(
      card.getByRole("button", { name: "Выйти", exact: true }),
    ).toBeVisible();
  }
}

test(
  live
    ? "authorized live two-account beta smoke"
    : "two isolated accounts share server social data (local Appwrite fixture)",
  async (
    { browser, baseURL, viewport, isMobile, hasTouch, userAgent },
    info,
  ) => {
    test.setTimeout(180000);
    const a = await browser.newContext({
        baseURL,
        extraHTTPHeaders:
          live && process.env.BETA_PREVIEW_BYPASS
            ? { "x-vercel-protection-bypass": process.env.BETA_PREVIEW_BYPASS }
            : {},
        viewport: viewport ?? undefined,
        isMobile,
        hasTouch,
        userAgent,
      }),
      b = await browser.newContext({
        baseURL,
        extraHTTPHeaders:
          live && process.env.BETA_PREVIEW_BYPASS
            ? { "x-vercel-protection-bypass": process.env.BETA_PREVIEW_BYPASS }
            : {},
        viewport: viewport ?? undefined,
        isMobile,
        hasTouch,
        userAgent,
      });
    if (live)
      for (const context of [a, b])
        await context.route("**/*", (route) =>
          new URL(route.request().url()).origin === new URL(baseURL!).origin
            ? route.continue()
            : route.abort(),
        );
    const alice = await a.newPage(),
      bob = await b.newPage();
    for (const page of [alice, bob]) {
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(20000);
    }
    const token = randomUUID().slice(0, 8);
    let postURL = "";
    try {
      const aliceEmail = `beta-a-${info.project.name}-${token}@example.test`;
      await account(
        alice,
        live ? process.env.BETA_EMAIL_A! : aliceEmail,
        "Beta Alice",
        live ? process.env.BETA_PASSWORD_A! : "Test-password-123!",
      );
      await account(
        bob,
        live
          ? process.env.BETA_EMAIL_B!
          : `beta-b-${info.project.name}-${token}@example.test`,
        "Beta Bob",
        live ? process.env.BETA_PASSWORD_B! : "Test-password-123!",
      );
      if (!live) {
        await alice.goto("/profile");
        await expect(
          alice.getByText("Подтвердите email", { exact: true }),
        ).toBeVisible();
        await alice
          .getByRole("button", { name: "Отправить письмо подтверждения" })
          .click();
        await expect(
          alice.getByText("Письмо подтверждения запрошено. Проверьте почту."),
        ).toBeVisible();
        const userId = createHash("sha256")
          .update(aliceEmail)
          .digest("hex")
          .slice(0, 32);
        const secret = createHash("sha256")
          .update("fixture-email:" + userId)
          .digest("hex");
        const callback = `/auth/confirm?userId=${userId}&secret=${secret}&next=https://example.test`;
        const confirmation = await alice.request.get(callback, {
          maxRedirects: 0,
        });
        expect(confirmation.headers()["location"]).toBe(
          baseURL + "/profile?message=verified",
        );
        expect(confirmation.headers()["referrer-policy"]).toBe("no-referrer");
        const replay = await alice.request.get(callback, { maxRedirects: 0 });
        expect(replay.headers()["location"]).toBe(
          baseURL + "/sign-in?error=verification",
        );
        await alice.goto("/profile");
        await expect(
          alice.getByText("Подтвердите email", { exact: true }),
        ).toHaveCount(0);
        await bob.goto("/profile");
        await expect(
          bob.getByText("Подтвердите email", { exact: true }),
        ).toBeVisible();
      }
      await alice.goto("/create");
      await alice.locator('select[name="community"]').selectOption("events");
      await alice
        .locator('textarea[name="body"]')
        .fill("Beta shared post " + token);
      await alice
        .getByRole("button", { name: "Опубликовать", exact: true })
        .click();
      await expect(alice).toHaveURL(/\/posts\/[a-z0-9]+$/);
      postURL = alice.url();
      const authorId = (await alice
        .locator('.post a[href^="/people/"]')
        .first()
        .getAttribute("href"))!
        .split("/")
        .pop();
      if (!live) {
        for (const path of [
          "/feed?mode=city",
          "/communities/events",
          "/people/" + authorId,
        ]) {
          await bob.goto(path);
          await expect(
            bob.locator(".post").filter({ hasText: token }),
          ).toContainText("Beta Alice");
        }
      }
      await bob.goto(postURL);
      await expect(
        bob.getByRole("button", {
          name: "Редактировать публикацию",
          exact: true,
        }),
      ).toHaveCount(0);
      await expect(
        bob.getByText("Редактировать публикацию", { exact: true }),
      ).toHaveCount(0);
      await expect(
        bob.getByRole("button", { name: "Удалить публикацию", exact: true }),
      ).toHaveCount(0);
      await bob.getByRole("button", { name: "Нравится", exact: true }).click();
      await expect(
        bob.getByRole("button", { name: "Убрать нравится", exact: true }),
      ).toBeVisible();
      await bob
        .getByRole("button", { name: "В закладки", exact: true })
        .click();
      await alice.reload();
      await expect(
        alice.locator(".app-post-actions button[aria-label='Нравится']"),
      ).toContainText("1");
      await expect(
        alice.getByRole("button", { name: "Нравится", exact: true }),
      ).toBeVisible();
      await bob.goto("/feed?mode=city");
      await bob.locator(".feed-filter select").selectOption("drivers");
      await bob.getByRole("button", { name: "Применить", exact: true }).click();
      await expect(bob).toHaveURL(/mode=city&community=drivers/);
      await expect(bob.locator(".post").filter({ hasText: token })).toHaveCount(
        0,
      );
      await bob.locator(".feed-filter select").selectOption("events");
      await bob.getByRole("button", { name: "Применить", exact: true }).click();
      await expect(bob.locator(".post").filter({ hasText: token })).toHaveCount(
        1,
      );
      await bob.goto("/saved");
      await expect(bob.locator(".post")).toContainText(
        "Beta shared post " + token,
      );
      await alice.goto("/saved");
      await expect(
        alice.locator(".post").filter({ hasText: token }),
      ).toHaveCount(0);
      await bob.goto(postURL);
      await bob
        .locator("form")
        .filter({
          has: bob.getByRole("button", { name: "Отправить", exact: true }),
        })
        .locator("textarea")
        .fill("Bob comment " + token);
      await bob.getByRole("button", { name: "Отправить", exact: true }).click();
      const comment = bob
        .locator("[data-comment-id]")
        .filter({ hasText: "Bob comment " + token });
      const commentId = await comment.getAttribute("data-comment-id");
      const bobId = (await comment
        .locator('a[href^="/people/"]')
        .first()
        .getAttribute("href"))!
        .split("/")
        .pop();
      expect(bobId).not.toBe(authorId);
      await alice.goto(postURL);
      const shared = alice.locator(`[data-comment-id="${commentId}"]`);
      await shared.getByText("Ответить", { exact: true }).click();
      await shared
        .getByRole("textbox", { name: "Ваш ответ" })
        .fill("Alice reply " + token);
      await shared
        .getByRole("button", { name: "Отправить ответ", exact: true })
        .click();
      await expect(
        alice.locator(`[data-parent-id="${commentId}"]`),
      ).toContainText("Alice reply " + token);
      await bob.reload();
      await expect(
        bob.locator(`[data-parent-id="${commentId}"]`),
      ).toContainText("Alice reply " + token);
      await bob.goto("/notifications");
      const notification = bob
        .locator("[data-notification-id]")
        .filter({ hasText: "Ответил на ваш комментарий" })
        .first();
      await expect(notification).toBeVisible();
      await notification
        .getByRole("button", { name: "Отметить прочитанным" })
        .click();
      await expect(notification).toContainText("Прочитано");
      await bob.reload();
      await expect(notification).toContainText("Прочитано");
      await notification.getByRole("link", { name: "Обсуждение" }).click();
      await expect(bob).toHaveURL(/\?comment=[a-z0-9]+#comment-[a-z0-9]+$/);
      await expect(
        bob.locator(`[data-parent-id="${commentId}"]`),
      ).toContainText("Alice reply " + token);
      await bob.getByRole("button", { name: "Репост", exact: true }).click();
      await expect(
        bob.getByRole("button", { name: "Отменить репост" }),
      ).toBeVisible();
      await bob.goto("/profile");
      const repost = bob.locator(".post").filter({ hasText: token });
      await expect(repost.locator(".app-repost-attribution")).toContainText(
        "поделился публикацией",
      );
      await repost
        .locator(".app-post-meta")
        .locator(`a[href="/people/${authorId}"]`)
        .click();
      const aliceProfile = new URL("/people/" + authorId, baseURL).href;
      await expect(bob).toHaveURL(aliceProfile);
      await bob
        .getByRole("button", { name: "Подписаться", exact: true })
        .click();
      await expect(
        bob.getByRole("button", { name: "Отписаться", exact: true }),
      ).toBeVisible();
      await expect(bob).toHaveURL(aliceProfile);
      await bob.reload();
      await expect(
        bob.locator(".profile-counts li").filter({ hasText: "Подписчики" }),
      ).toContainText("1");
      await bob.goto("/profile");
      await expect(
        bob.locator(".profile-counts li").filter({ hasText: "Подписки" }),
      ).toContainText("1");
      await alice.goto("/notifications");
      for (const event of [
        "Подписался на вас",
        "Поделился вашей публикацией",
        "Отметил вашу публикацию",
        "Оставил комментарий",
      ]) {
        await expect(
          alice.locator("[data-notification-id]").filter({ hasText: event }),
        ).toHaveCount(1);
      }
      await bob.goto(aliceProfile);
      await bob
        .getByRole("button", { name: "Отписаться", exact: true })
        .click();
      await expect(
        bob.getByRole("button", { name: "Подписаться", exact: true }),
      ).toBeVisible();
      await bob.reload();
      await expect(
        bob.locator(".profile-counts li").filter({ hasText: "Подписчики" }),
      ).toContainText("0");
      await bob.goto(postURL);
      await bob.getByRole("button", { name: "Отменить репост" }).click();
      await expect(
        bob.getByRole("button", { name: "Репост", exact: true }),
      ).toBeVisible();
      await bob.goto("/profile");
      await expect(bob.locator(".post").filter({ hasText: token })).toHaveCount(
        0,
      );
      await bob.goto(postURL);
      await bob.getByRole("button", { name: "Заглушить", exact: true }).click();
      await expect(bob).toHaveURL(/\/profile$/);
      await bob.goto("/feed?mode=city");
      await expect(bob.locator(".post").filter({ hasText: token })).toHaveCount(
        0,
      );
      await bob.goto("/profile");
      await bob
        .getByRole("button", { name: "Отменить заглушение", exact: true })
        .click();
      await expect(
        bob.locator(`[data-connection-target="${authorId}"]`),
      ).toHaveCount(0);
      await bob.goto(postURL);
      await expect(bob.locator(".post-body")).toContainText(token);
      await bob
        .getByRole("button", { name: "Заблокировать", exact: true })
        .click();
      await expect(bob).toHaveURL(/\/profile$/);
      await bob.goto("/saved");
      await expect(bob.locator(".post").filter({ hasText: token })).toHaveCount(
        0,
      );
      await alice.goto("/people/" + bobId);
      await expect(
        alice.getByRole("button", { name: "Подписаться", exact: true }),
      ).toHaveCount(0);
      await bob.goto("/profile");
      await bob
        .getByRole("button", { name: "Разблокировать", exact: true })
        .click();
      await expect(
        bob.locator(`[data-connection-target="${authorId}"]`),
      ).toHaveCount(0);
      await bob.goto(postURL);
      await expect(bob.locator(".post-body")).toContainText(token);
      await bob.reload();
      await expect(
        bob.getByRole("button", { name: "Убрать из закладок", exact: true }),
      ).toBeVisible();
      await bob
        .getByRole("button", { name: "Убрать из закладок", exact: true })
        .click();
      await expect(
        bob.getByRole("button", { name: "В закладки", exact: true }),
      ).toBeVisible();
      await bob
        .getByRole("button", { name: "Убрать нравится", exact: true })
        .click();
      await expect(
        bob.getByRole("button", { name: "Нравится", exact: true }),
      ).toBeVisible();
      await bob.setViewportSize({ width: 320, height: 740 });
      for (const route of ["/feed", "/saved", "/notifications", "/profile"]) {
        await bob.goto(route);
        expect(
          await bob.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      expect(
        await bob.evaluate(() => localStorage.getItem("your-city-demo-v2")),
      ).toBeNull();
      await bob.goto("/profile");
      await bob
        .getByRole("button", { name: "Выйти из аккаунта", exact: true })
        .click();
      // Let the server action revoke the session and finish its redirect before
      // starting another navigation, which can otherwise cancel the action.
      await expect(bob).toHaveURL(/\/sign-in$/);
      await bob.goto("/notifications");
      await expect(bob).toHaveURL(/\/sign-in$/);
      if (!live) {
        await b.addCookies([
          {
            name: "your-city-session",
            value: "expired-fixture-session",
            url: baseURL!,
            httpOnly: true,
          },
        ]);
        await bob.goto("/notifications");
        await expect(bob).toHaveURL(/sign-in$/);
      }
      await alice.goto("/profile");
      await expect(alice).toHaveURL(/\/profile$/);
    } finally {
      try {
        if (postURL) {
          await alice.goto(postURL);
          const remove = alice.getByRole("button", {
            name: "Удалить публикацию",
            exact: true,
          });
          if (await remove.count()) {
            await remove.click();
            await expect(alice).toHaveURL(/\/feed$/);
          }
        }
      } catch {
        console.warn(
          "Beta smoke cleanup incomplete; inspect disposable test accounts.",
        );
      }
      await a.close();
      await b.close();
    }
  },
);

test("discovery and composer guide a new resident without demo content", async ({
  page,
}, info) => {
  test.skip(live, "Local regression uses disposable fixture accounts only");
  await page.goto("/sign-up");
  await page.getByRole("button", { name: "РУС", exact: true }).click();
  await page.locator('input[name="name"]').fill("UX Resident");
  await page
    .locator('input[name="email"]')
    .fill(`ux-${info.project.name}-${randomUUID()}@example.test`);
  await page.locator('input[name="password"]').fill("Test-password-123!");
  await page
    .getByRole("button", { name: "Зарегистрироваться", exact: true })
    .click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.goto("/create");
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(
    page.getByText("Выберите сообщества · необязательно"),
  ).toBeVisible();
  await page.locator('input[value="events"]').check();
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await page.goto("/communities");
  const search = page.getByRole("searchbox");
  await search.fill("zzzz-no-community");
  await expect(
    page.getByRole("heading", { name: "Сообщества не найдены" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Сбросить", exact: true }).click();
  await expect(page.locator("article").first()).toBeVisible();
  await expect(
    page.locator('article a[href="/communities/events"]').locator(".."),
  ).toContainText("Вы участник");
  await page
    .getByRole("combobox", { name: "Категория", exact: true })
    .selectOption("city");
  await expect(page.locator("article").first()).toBeVisible();
  await search.fill("сОбЫтИя");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("События");
  await page.goto("/create");
  const publish = page.getByRole("button", {
    name: "Опубликовать",
    exact: true,
  });
  await expect(publish).toBeDisabled();
  await page.getByRole("textbox", { name: "Текст", exact: true }).fill("   ");
  await expect(publish).toBeDisabled();
  await page
    .getByRole("textbox", { name: "Текст", exact: true })
    .fill("Сәлем, көршілер!");
  await expect(publish).toBeEnabled();
  await expect(page.locator("#post-counter")).toContainText("16 / 5000");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("friend requests persist across independent resident sessions (local Appwrite fixture)", async ({
  browser,
  baseURL,
  viewport,
  isMobile,
  hasTouch,
  userAgent,
}) => {
  test.skip(live, "Local fixture only");
  test.setTimeout(120000);
  const options = {
    baseURL,
    viewport: viewport ?? undefined,
    isMobile,
    hasTouch,
    userAgent,
  };
  const a = await browser.newContext(options);
  const b = await browser.newContext(options);
  const alice = await a.newPage();
  const bob = await b.newPage();
  const token = randomUUID().slice(0, 8);
  const aliceEmail = `friends-a-${token}@example.test`;
  const bobEmail = `friends-b-${token}@example.test`;
  const profile = (email: string) =>
    "/people/" + createHash("sha256").update(email).digest("hex").slice(0, 32);
  const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
  try {
    await alice.goto("/friends");
    await expect(alice).toHaveURL(/\/sign-in$/);
    await account(alice, aliceEmail, "Friends Alice", "Test-password-123!");
    await account(bob, bobEmail, "Friends Bob", "Test-password-123!");
    await alice.goto("/profile");
    await alice.getByRole("link", { name: /^Друзья \d+$/ }).click();
    await expect(alice).toHaveURL(/\/friends$/);

    await alice.goto(profile(bobEmail));
    await button(alice, "Подписаться").click();
    await expect(button(alice, "Отписаться")).toBeVisible();
    await bob.goto("/profile");
    await bob.getByRole("link", { name: /^Подписчики 1$/ }).click();
    const follower = bob.getByRole("link", {
      name: "Friends Alice",
      exact: true,
    });
    await expect(follower).toHaveAttribute("href", profile(aliceEmail));
    await expect(follower.locator(".app-avatar")).toHaveText("F");
    await expect(button(bob, "Отписаться")).toHaveCount(0);
    await alice.goto("/profile");
    await alice.getByRole("link", { name: /^Подписки 1$/ }).click();
    await expect(alice).toHaveURL(/\/connections\?view=following$/);
    await alice.reload();
    await expect(
      alice.getByRole("link", { name: "Friends Bob", exact: true }),
    ).toBeVisible();
    await button(alice, "Отписаться").click();
    await expect(alice.getByText("Подписок пока нет")).toBeVisible();
    await alice.reload();
    await expect(alice.getByText("Подписок пока нет")).toBeVisible();
    await bob.reload();
    await expect(bob.getByText("Подписчиков пока нет")).toBeVisible();
    await alice.goto(profile(bobEmail));
    await button(alice, "Добавить в друзья").click();
    await expect(alice.getByText("Заявка отправлена")).toBeVisible();
    await alice.reload();
    await expect(button(alice, "Отменить заявку")).toBeVisible();
    await expect(button(alice, "Подписаться")).toBeVisible();
    await alice.goto("/friends");
    await expect(
      alice
        .getByRole("region", { name: "Исходящие заявки" })
        .getByText("Friends Bob"),
    ).toBeVisible();
    await bob.goto("/notifications");
    await expect(
      bob.getByText("Отправил заявку в друзья", { exact: true }),
    ).toHaveCount(1);
    await bob.goto(profile(aliceEmail));
    await expect(bob.getByText("Ответить на заявку")).toBeVisible();
    await bob.goto("/friends");
    await bob.reload();
    const incoming = bob.getByRole("region", { name: "Входящие заявки" });
    await expect(incoming.getByText("Friends Alice")).toBeVisible();
    await incoming.getByRole("button", { name: "Отклонить" }).click();
    await expect(incoming.getByText("Пока пусто")).toBeVisible();

    await alice.goto(profile(bobEmail));
    await button(alice, "Добавить в друзья").click();
    await button(alice, "Отменить заявку").click();
    await expect(button(alice, "Добавить в друзья")).toBeVisible();
    await bob.reload();
    await expect(incoming.getByText("Пока пусто")).toBeVisible();

    await button(alice, "Добавить в друзья").click();
    await expect(button(alice, "Отменить заявку")).toBeVisible();
    await bob.reload();
    await incoming.getByRole("button", { name: "Принять" }).click();
    await expect(
      bob
        .getByRole("region", { name: "Список друзей" })
        .getByText("Friends Alice"),
    ).toBeVisible();
    await alice.reload();
    await expect(alice.getByText("В друзьях", { exact: true })).toBeVisible();
    await alice.goto("/friends");
    await expect(
      alice
        .getByRole("region", { name: "Список друзей" })
        .getByText("Friends Bob"),
    ).toBeVisible();
    expect(
      await alice.locator("body").evaluate((body) => body.scrollWidth),
    ).toBeLessThanOrEqual(viewport!.width);
    await alice.goto("/notifications");
    await expect(
      alice.getByText("Принял заявку в друзья", { exact: true }),
    ).toHaveCount(1);
    await alice.reload();
    await expect(
      alice.getByText("Принял заявку в друзья", { exact: true }),
    ).toHaveCount(1);

    await bob.goto(profile(aliceEmail));
    await expect(bob.getByText("В друзьях", { exact: true })).toBeVisible();
    await bob.getByRole("link", { name: /^Друзья 1$/ }).click();
    await expect(
      bob.getByRole("link", { name: "Friends Bob", exact: true }),
    ).toBeVisible();
    await expect(button(bob, "Удалить из друзей")).toHaveCount(0);
    await bob.goto("/profile");
    await bob.getByRole("link", { name: /^Друзья 1$/ }).click();
    await button(bob, "Удалить из друзей").click();
    await expect(
      bob
        .getByRole("region", { name: "Список друзей" })
        .getByText("Пока пусто"),
    ).toBeVisible();
    await bob.reload();
    await expect(
      bob
        .getByRole("region", { name: "Список друзей" })
        .getByText("Пока пусто"),
    ).toBeVisible();
    await alice.goto("/profile");
    await expect(alice.getByRole("link", { name: /^Друзья 0$/ })).toBeVisible();
    await bob.goto(profile(aliceEmail));
    await expect(button(bob, "Добавить в друзья")).toBeVisible();
    await button(bob, "Заблокировать").click();
    await expect(bob).toHaveURL(/\/profile$/);
    await alice.goto("/friends");
    await expect(
      alice
        .getByRole("region", { name: "Список друзей" })
        .getByText("Пока пусто"),
    ).toBeVisible();
    await alice.goto(profile(bobEmail));
    await expect(alice.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(button(alice, "Добавить в друзья")).toHaveCount(0);
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});

test("residents exchange private messages without friendship (local Appwrite fixture)", async ({
  browser,
  baseURL,
  viewport,
  isMobile,
  hasTouch,
  userAgent,
}) => {
  test.skip(live, "Local fixture only");
  test.setTimeout(120000);
  const options = {
    baseURL,
    viewport: viewport ?? undefined,
    isMobile,
    hasTouch,
    userAgent,
  };
  const a = await browser.newContext(options);
  const b = await browser.newContext(options);
  const alice = await a.newPage();
  const bob = await b.newPage();
  const token = randomUUID().slice(0, 8);
  const aliceEmail = `messages-a-${token}@example.test`;
  const bobEmail = `messages-b-${token}@example.test`;
  const id = (email: string) =>
    createHash("sha256").update(email).digest("hex").slice(0, 32);
  const aliceId = id(aliceEmail),
    bobId = id(bobEmail);
  const message = "Личное сообщение " + token;
  try {
    await alice.goto("/messages/" + bobId);
    await expect(alice).toHaveURL(/\/sign-in$/);
    await account(alice, aliceEmail, "Chat Alice", "Test-password-123!");
    await account(bob, bobEmail, "Chat Bob", "Test-password-123!");
    await alice.goto("/messages");
    await expect(alice.getByText("Диалогов пока нет")).toBeVisible();
    await alice.goto("/messages/" + bobId);
    await expect(alice.getByText("Сообщений пока нет")).toBeVisible();

    await alice.goto("/people");
    await alice
      .getByRole("searchbox", { name: "Поиск по имени" })
      .fill("cHAt BOB");
    await alice.getByRole("button", { name: "Найти" }).click();
    const directoryCard = alice
      .locator(".resident-directory li")
      .filter({ has: alice.locator('a[href="/people/' + bobId + '"]') });
    await expect(directoryCard).toContainText("Не в друзьях");
    await expect(
      directoryCard.getByRole("link", { name: "Написать сообщение" }),
    ).toHaveAttribute("href", "/messages/" + bobId);
    await directoryCard.getByRole("link", { name: "Chat Bob" }).click();
    await expect(
      alice.getByRole("button", { name: "Добавить в друзья" }),
    ).toBeVisible();
    await alice.getByRole("link", { name: "Написать сообщение" }).click();
    const composer = alice.getByRole("textbox", {
      name: "Сообщение",
      exact: true,
    });
    await composer.fill("   ");
    const request = alice
      .locator("form")
      .filter({ has: composer })
      .locator('[name="request"]');
    const requestId = await request.inputValue();
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(
      alice
        .getByRole("alert")
        .filter({ hasText: "Не удалось отправить сообщение" }),
    ).toBeVisible();
    await expect(composer).toHaveValue("   ");
    await expect(request).toHaveValue(requestId);
    await composer.fill(message);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(composer).toHaveValue("");
    await expect(alice.getByText(message, { exact: true })).toBeVisible();
    await expect(alice.getByText(/Доставлено в чат$/)).toBeVisible();
    await alice.reload();
    await expect(alice.getByText(message, { exact: true })).toHaveCount(1);

    await bob.goto("/messages");
    await expect(
      bob.getByRole("link", { name: /Chat Alice.*Новое сообщение/ }),
    ).toBeVisible();
    await bob.goto("/notifications");
    const notice = bob
      .locator("[data-notification-id]")
      .filter({ hasText: "Отправил личное сообщение" });
    await expect(notice).toHaveCount(1);
    await expect(notice).not.toContainText(message);
    await notice
      .getByRole("button", { name: "Отметить уведомление прочитанным" })
      .click();
    await expect(notice).toContainText("Уведомление прочитано");
    await bob.goto("/messages");
    await expect(
      bob.getByRole("status").filter({ hasText: "Непрочитанные диалоги · 1" }),
    ).toBeVisible();
    await expect(bob.locator(".profile-person time")).toHaveAttribute(
      "datetime",
      /T/,
    );
    await bob.goto("/notifications");
    await notice.getByRole("link", { name: "Открыть чат" }).click();
    await expect(bob.getByText(message, { exact: true })).toBeVisible();
    const reply = bob.getByRole("textbox", { name: "Сообщение", exact: true });
    await reply.fill("Черновик");
    const replyId = bob.locator('form:has(textarea) [name="request"]');
    const originalId = await replyId.inputValue();
    await bob
      .getByRole("button", { name: "Отметить прочитанным", exact: true })
      .click();
    await expect(
      bob.getByRole("form", { name: "Статус прочтения" }),
    ).toHaveCount(0);
    await expect(reply).toHaveValue("Черновик");
    await expect(replyId).toHaveValue(originalId);
    await alice.reload();
    await expect(alice.getByText(/Прочитано$/)).toBeVisible();
    expect(
      await alice.locator("body").evaluate((body) => body.scrollWidth),
    ).toBeLessThanOrEqual(viewport!.width);

    await bob.goto("/messages");
    await expect(bob.getByText("Непрочитанные диалоги · 0")).toBeVisible();
    await bob.goto("/people/" + aliceId);
    await bob
      .getByRole("button", { name: "Заблокировать", exact: true })
      .click();
    await expect(bob).toHaveURL(/\/profile$/);
    await alice.reload();
    await expect(alice.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(alice.getByText(message, { exact: true })).toHaveCount(0);
    await alice.goto("/messages");
    await expect(alice.getByText("Диалогов пока нет")).toBeVisible();
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});
