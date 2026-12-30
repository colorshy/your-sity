import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { toAlmatyDateTimeLocal } from "../src/lib/events";

const live = process.env.YOUR_CITY_LIVE_BETA === "1";
const close = { connection: "close" };

async function account(
  page: Page,
  email: string,
  name: string,
  password: string,
) {
  await page.goto("/sign-up");
  if ((await page.locator("html").getAttribute("lang")) === "kk") {
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  }
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page
    .getByRole("button", { name: "Зарегистрироваться", exact: true })
    .click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.locator('input[value="events"]').check();
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page).toHaveURL(/\/feed$/);
  if ((await page.locator("html").getAttribute("lang")) === "kk") {
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  }
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
}

test("MVP 6.2 City Events creation, cover security, discovery, RSVP capacity, notifications, cancellation and KK locale", async (
  { browser, baseURL, viewport, isMobile, hasTouch, userAgent },
  info,
) => {
  test.skip(live, "Local fixture only");
  test.setTimeout(180000);

  const contextOptions = {
    baseURL,
    viewport: viewport ?? undefined,
    isMobile,
    hasTouch,
    userAgent,
  };
  const a = await browser.newContext(contextOptions);
  const b = await browser.newContext(contextOptions);
  const c = await browser.newContext(contextOptions);
  const anon = await browser.newContext(contextOptions);
  const alice = await a.newPage();
  const bob = await b.newPage();
  const carol = await c.newPage();

  for (const page of [alice, bob, carol]) {
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(20000);
  }

  const token = randomUUID().slice(0, 8);
  const aliceEmail = `ev-a-${info.project.name}-${token}@example.test`;
  const bobEmail = `ev-b-${info.project.name}-${token}@example.test`;
  const carolEmail = `ev-c-${info.project.name}-${token}@example.test`;

  const title = `Джаз на площади ${token}`;
  const updatedTitle = `Большой джаз вечер ${token}`;
  const description = `Акустический концерт под открытым небом в центре города ${token}.`;
  const location = `ул. Туркестанская, 10`;
  const venue = `Амфитеатр ${token}`;
  const updatedVenue = `Дендропарк ${token}`;

  const startsLocal = toAlmatyDateTimeLocal(
    new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  );
  const endsLocal = toAlmatyDateTimeLocal(
    new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
  );

  const pngBuffer = await sharp({
    create: { width: 32, height: 24, channels: 3, background: "navy" },
  })
    .png()
    .toBuffer();

  try {
    await account(alice, aliceEmail, `Ev Alice ${token}`, "Test-password-123!");
    await account(bob, bobEmail, `Ev Bob ${token}`, "Test-password-123!");
    await account(carol, carolEmail, `Ev Carol ${token}`, "Test-password-123!");

    // 1. Mobile bottom nav keeps 5 items, "Ещё" popover links to "События", zero overflow at 320px.
    if (info.project.name === "mobile") {
      const mobileItems = await alice
        .locator(
          ".app-bottom .app-nav > a, .app-bottom .app-nav > button.nav-more",
        )
        .allInnerTexts();
      expect(mobileItems.map((s) => s.trim())).toEqual([
        "Главная",
        "Сообщества",
        "Сообщения",
        "Профиль",
        "Ещё",
      ]);
      await alice.locator(".app-bottom button.nav-more").click();
      const eventsNavLink = alice
        .locator("#city-more")
        .getByRole("link", { name: "События", exact: true });
      await expect(eventsNavLink).toBeVisible();
      await eventsNavLink.click();
      await expect(alice).toHaveURL(/\/events$/);
      await alice.setViewportSize({ width: 320, height: 740 });
      expect(
        await alice.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        "Horizontal overflow on /events at 320px",
      ).toBe(true);
      await alice.setViewportSize(viewport ?? { width: 412, height: 915 });
    } else {
      await alice
        .locator(".app-left .app-nav")
        .getByRole("link", { name: "События", exact: true })
        .click();
      await expect(alice).toHaveURL(/\/events$/);
    }

    await expect(
      alice.getByRole("heading", { name: "События города", exact: true }),
    ).toBeVisible();

    // 2. Create event with capacity=1 and PNG cover image.
    await alice
      .locator(".events-header")
      .getByRole("link", { name: "Создать событие", exact: true })
      .click();
    await expect(alice).toHaveURL(/\/events\/create$/);
    await alice.getByLabel("Название события", { exact: true }).fill(title);
    await alice.getByLabel("Категория", { exact: true }).selectOption("music");
    await alice.getByLabel("Описание", { exact: true }).fill(description);
    await alice
      .getByLabel("Начало события", { exact: true })
      .fill(startsLocal);
    await alice
      .getByLabel("Окончание события", { exact: true })
      .fill(endsLocal);
    await alice
      .getByLabel("Адрес или район", { exact: true })
      .fill(location);
    await alice.getByLabel("Площадка", { exact: true }).fill(venue);
    await alice
      .getByLabel("Лимит участников (необязательно)", { exact: true })
      .fill("1");
    await alice.locator('input[type="file"]').setInputFiles({
      name: `cover-${token}.png`,
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(alice.locator(".event-cover-preview img")).toBeVisible();
    await alice
      .locator(".event-form")
      .getByRole("button", { name: "Создать событие", exact: true })
      .click();

    await expect(alice).toHaveURL(/\/events\/[a-z0-9]+\?message=event_created$/);
    const eventPath = new URL(alice.url()).pathname;
    const eventId = eventPath.split("/").pop()!;
    await expect(alice.getByRole("status")).toContainText("Событие создано");
    await expect(alice.getByRole("heading", { name: title })).toBeVisible();
    await expect(alice.locator(".event-detail-cover img")).toBeVisible();

    // 3. Cover security headers for Alice, Bob, and anonymous redirect.
    const coverUrl = `/api/events/cover/${eventId}`;
    const aliceCover = await a.request.get(coverUrl, { headers: close });
    expect(aliceCover.status()).toBe(200);
    expect(aliceCover.headers()["content-type"]).toContain("image/png");
    expect(aliceCover.headers()["x-content-type-options"]).toBe("nosniff");
    expect(aliceCover.headers()["cache-control"]).toContain("no-store");

    const bobCover = await b.request.get(coverUrl, { headers: close });
    expect(bobCover.status()).toBe(200);
    expect(bobCover.headers()["x-content-type-options"]).toBe("nosniff");
    expect(bobCover.headers()["cache-control"]).toContain("no-store");

    const anonCover = await anon.request.get(coverUrl, {
      maxRedirects: 0,
      headers: close,
    });
    expect(anonCover.status()).toBe(307);

    // 4. Discovery on /events: search, music + week filter, 0 / 1 count, empty state.
    await bob.goto("/events");
    const searchInput = bob.locator('.events-filters input[name="q"]');
    const categorySelect = bob.locator('.events-filters select[name="category"]');
    const dateSelect = bob.locator('.events-filters select[name="date"]');

    await searchInput.fill(token);
    await categorySelect.selectOption("music");
    await dateSelect.selectOption("week");
    await bob
      .locator(".events-filters")
      .getByRole("button", { name: "Найти", exact: true })
      .click();

    const eventCard = bob
      .locator(".events-grid li.event-card")
      .filter({ hasText: title });
    await expect(eventCard).toHaveCount(1);
    await expect(eventCard).toContainText("0 / 1");
    await expect(eventCard).toContainText("Музыка");

    await searchInput.fill(`missing-event-${token}`);
    await bob
      .locator(".events-filters")
      .getByRole("button", { name: "Найти", exact: true })
      .click();
    await expect(bob.locator(".events-grid")).toHaveCount(0);
    await expect(bob.locator(".events-empty")).toContainText(
      "По выбранным фильтрам события не найдены.",
    );

    // 5. Bob joins -> count becomes 1 / 1 and "Вы идёте" badge appears in /events?tab=mine.
    await bob.goto(eventPath);
    await bob.getByRole("button", { name: "Участвовать", exact: true }).click();
    await expect(bob.getByRole("status")).toContainText("Вы записались");
    await expect(bob.locator(".event-detail-meta")).toContainText("1 / 1");

    await bob.goto("/events?tab=mine");
    const bobMineCard = bob
      .locator(".events-grid li.event-card")
      .filter({ hasText: title });
    await expect(bobMineCard).toHaveCount(1);
    await expect(bobMineCard.locator(".event-badge-joined")).toHaveText(
      "Вы идёте",
    );

    // 6. Carol sees "Мест нет" and cannot join.
    await carol.goto(eventPath);
    await expect(carol.locator(".event-badge-full")).toHaveText("Мест нет");
    await expect(
      carol.getByRole("button", { name: "Участвовать", exact: true }),
    ).toHaveCount(0);

    // 7. Alice edits title & venue -> Bob receives "Обновил(а) событие" notification linking to /events/[id].
    await alice.goto(eventPath);
    const editDetails = alice.locator("details.event-edit-details");
    await editDetails.locator("summary").click();
    await editDetails
      .getByLabel("Название события", { exact: true })
      .fill(updatedTitle);
    await editDetails
      .getByLabel("Площадка", { exact: true })
      .fill(updatedVenue);
    await editDetails
      .getByRole("button", { name: "Сохранить изменения", exact: true })
      .click();
    await expect(
      alice.getByRole("status").filter({ hasText: "Событие обновлено" }),
    ).toBeVisible();
    await expect(
      alice.getByRole("heading", { name: updatedTitle }),
    ).toBeVisible();
    await expect(alice.locator(".event-detail-meta")).toContainText(
      updatedVenue,
    );

    await bob.goto("/notifications");
    const updateNotif = bob
      .locator("article.post")
      .filter({ hasText: "Обновил(а) событие" })
      .filter({ has: bob.locator(`a[href="${eventPath}"]`) });
    await expect(updateNotif).toHaveCount(1);

    // 8. Alice cancels event -> status "Отменено", Bob sees "Отменил(а) событие" notification, then leaves.
    await alice.goto(eventPath);
    await alice
      .getByRole("button", { name: "Отменить событие", exact: true })
      .click();
    await expect(
      alice.getByRole("status").filter({ hasText: "Событие отменено." }),
    ).toBeVisible();
    await expect(alice.locator(".event-badge-cancelled")).toHaveText(
      "Отменено",
    );

    await bob.goto("/notifications");
    const cancelNotif = bob
      .locator("article.post")
      .filter({ hasText: "Отменил(а) событие" })
      .filter({ has: bob.locator(`a[href="${eventPath}"]`) });
    await expect(cancelNotif).toHaveCount(1);

    await bob.goto(eventPath);
    await expect(bob.locator(".event-badge-cancelled")).toHaveText("Отменено");

    // 9. Switch Bob to Kazakh (ҚАЗ) and verify localized headings/category labels/statuses.
    await bob.goto("/profile");
    await bob.locator('select[name="locale"]').selectOption("kk");
    await bob.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(bob.locator("html")).toHaveAttribute("lang", "kk");

    await bob.goto("/events?tab=mine");
    await expect(
      bob.getByRole("heading", { name: "Қала оқиғалары", exact: true }),
    ).toBeVisible();
    const kkCard = bob
      .locator(".events-grid li.event-card")
      .filter({ hasText: updatedTitle });
    await expect(kkCard).toContainText("Музыка");
    await expect(kkCard.locator(".event-badge-cancelled")).toHaveText(
      "Бас тартылды",
    );

    await bob.goto(eventPath);
    await expect(
      bob.locator(".event-back-link"),
    ).toContainText("Оқиғаларға оралу");
    await expect(bob.locator(".event-badge-cancelled")).toHaveText(
      "Бас тартылды",
    );
    await expect(
      bob.locator(".event-actions").getByRole("button", {
        name: "Қатысудан бас тарту",
        exact: true,
      }),
    ).toBeVisible();

    // Switch back to RU and leave the cancelled event.
    await bob.goto("/profile");
    await bob.locator('select[name="locale"]').selectOption("ru");
    await bob.getByRole("button", { name: "Сақтау", exact: true }).click();
    await expect(bob.locator("html")).toHaveAttribute("lang", "ru");

    await bob.goto(eventPath);
    await bob
      .getByRole("button", { name: "Отменить участие", exact: true })
      .click();
    await expect(
      bob.getByRole("status").filter({ hasText: "Вы отменили участие" }),
    ).toBeVisible();
    await expect(bob.locator(".event-detail-meta")).toContainText("0 / 1");

    if (info.project.name === "mobile") {
      await bob.setViewportSize({ width: 320, height: 740 });
      expect(
        await bob.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        "Horizontal overflow on /events/[id] at 320px",
      ).toBe(true);
    }
  } finally {
    await Promise.all([a.close(), b.close(), c.close(), anon.close()]);
  }
});
