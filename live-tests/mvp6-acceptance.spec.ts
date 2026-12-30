/** Authorized HTTPS Preview only; never loaded by local playwright.config.ts. */
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { toAlmatyDateTimeLocal } from "../src/lib/events";

test.skip(
  process.env.YOUR_CITY_LIVE_BETA !== "1" ||
    !process.env.YOUR_CITY_VERIFIED_PREVIEW,
  "Requires verified authorized Preview",
);

async function login(page: Page, role: "A" | "B" | "MODERATOR") {
  await page.goto("/sign-in");
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await page
    .locator('input[name="email"]')
    .fill(process.env["BETA_EMAIL_" + role]!);
  await page
    .locator('input[name="password"]')
    .fill(process.env["BETA_PASSWORD_" + role]!);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(
    page.getByRole("heading", { name: /^(Лента города|Қала лентасы)$/ }),
  ).toBeVisible();
  if ((await page.locator("html").getAttribute("lang")) === "kk")
    await page.getByRole("button", { name: "РУС", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
}

test("live MVP 6.0–6.2 acceptance: privacy, Messenger 2.0, moderation and City Events", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(240000);
  const extraHTTPHeaders: Record<string, string> = process.env
    .BETA_PREVIEW_BYPASS
    ? { "x-vercel-protection-bypass": process.env.BETA_PREVIEW_BYPASS }
    : {};
  const a = await browser.newContext({ baseURL, extraHTTPHeaders });
  const b = await browser.newContext({ baseURL, extraHTTPHeaders });
  const m = await browser.newContext({ baseURL, extraHTTPHeaders });
  for (const context of [a, b, m])
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === new URL(baseURL!).origin
        ? route.continue()
        : route.abort(),
    );

  const alice = await a.newPage();
  const bob = await b.newPage();
  const moderator = await m.newPage();
  const marker = "mvp6-" + randomUUID().slice(0, 8);
  const firstMessage = `Beta msg ${marker}`;
  const editedMessage = `Beta msg edited ${marker}`;
  const replyMessage = `Beta reply ${marker}`;
  const deleteMessage = `Beta delete ${marker}`;
  const txtName = `note-${marker}.txt`;
  const txtBuffer = Buffer.from(`Beta attachment ${marker}`, "utf8");
  const eventTitle = `Beta Event ${marker}`;
  const updatedEventTitle = `Beta Event Updated ${marker}`;
  const startsLocal = toAlmatyDateTimeLocal(
    new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  );
  const endsLocal = toAlmatyDateTimeLocal(
    new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
  );

  try {
    await login(alice, "A");
    await login(bob, "B");
    await login(moderator, "MODERATOR");

    // Resolve Bob's user ID from /people using his visible profile link.
    await bob.goto("/profile");
    const bobName = (
      await bob.locator('input[name="display_name"]').inputValue()
    ).trim();
    expect(bobName.length).toBeGreaterThanOrEqual(2);

    await alice.goto("/people");
    await alice.getByRole("searchbox", { name: "Поиск по имени" }).fill(bobName);
    await alice.getByRole("button", { name: "Найти", exact: true }).click();
    const bobLinkHref = await alice
      .locator('.resident-directory a[href^="/people/"]')
      .first()
      .getAttribute("href");
    expect(bobLinkHref).toMatch(/^\/people\/[a-z0-9]+$/i);
    const bobId = bobLinkHref!.split("/").pop()!;

    // 1. Privacy settings (/profile/privacy): set "nobody", verify persistence, restore "everyone".
    await alice.goto("/profile/privacy");
    await alice.locator('input[name="dm_policy"][value="nobody"]').check();
    await alice
      .getByRole("button", { name: "Сохранить настройки", exact: true })
      .click();
    await expect(alice.getByRole("status")).toContainText(
      "Настройки приватности сохранены.",
    );
    await alice.reload();
    await expect(
      alice.locator('input[name="dm_policy"][value="nobody"]'),
    ).toBeChecked();
    await alice.locator('input[name="dm_policy"][value="everyone"]').check();
    await alice.locator('input[name="read_receipts"]').check();
    await alice
      .getByRole("button", { name: "Сохранить настройки", exact: true })
      .click();
    await expect(alice.getByRole("status")).toContainText(
      "Настройки приватности сохранены.",
    );

    // 2. Messenger 2.0: send with TXT attachment, Bob replies, Alice edits, searches, and soft-deletes.
    await alice.goto(`/messages/${bobId}`);
    const aliceComposer = alice.getByRole("textbox", {
      name: "Сообщение",
      exact: true,
    });
    await aliceComposer.fill(firstMessage);
    await alice.locator('input[type="file"]').setInputFiles([
      { name: txtName, mimeType: "text/plain", buffer: txtBuffer },
    ]);
    await expect(alice.locator(".attachment-preview-list li")).toHaveCount(1);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();

    const aliceItem = alice
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: firstMessage });
    await expect(aliceItem).toBeVisible();
    const attachmentHref = await aliceItem
      .locator(".chat-attachment-file")
      .filter({ hasText: txtName })
      .getAttribute("href");
    expect(attachmentHref).toMatch(/^\/api\/messages\/files\/[a-z0-9]+$/);

    // Bob verifies attachment download returns HTTP 200 and replies to Alice's message.
    const download = await b.request.get(attachmentHref!, {
      headers: { connection: "close" },
    });
    expect(download.status()).toBe(200);
    expect(await download.body()).toEqual(txtBuffer);

    await alice.goto("/profile");
    const aliceName = (
      await alice.locator('input[name="display_name"]').inputValue()
    ).trim();
    await bob.goto("/people");
    await bob.getByRole("searchbox", { name: "Поиск по имени" }).fill(aliceName);
    await bob.getByRole("button", { name: "Найти", exact: true }).click();
    const aliceLinkHref = await bob
      .locator('.resident-directory a[href^="/people/"]')
      .first()
      .getAttribute("href");
    const aliceId = aliceLinkHref!.split("/").pop()!;

    await bob.goto(`/messages/${aliceId}`);
    const bobAliceItem = bob
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: firstMessage });
    await expect(bobAliceItem).toBeVisible();
    await bobAliceItem
      .getByRole("button", { name: "Ответить", exact: true })
      .click();
    await bob
      .getByRole("textbox", { name: "Сообщение", exact: true })
      .fill(replyMessage);
    await bob.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(
      bob
        .locator("ol.private-chat li.chat-item")
        .filter({ hasText: replyMessage }),
    ).toBeVisible();

    // Alice edits her message and searches the dialog.
    await alice.goto(`/messages/${bobId}`);
    const editDetails = alice
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: firstMessage })
      .locator("details.message-edit");
    await editDetails.locator("summary").click();
    await editDetails.locator('textarea[name="body"]').fill(editedMessage);
    await editDetails
      .getByRole("button", { name: "Сохранить изменения", exact: true })
      .click();
    await expect(alice.getByRole("status")).toContainText("Сообщение изменено.");
    await expect(
      alice
        .locator("ol.private-chat li.chat-item")
        .filter({ hasText: editedMessage }),
    ).toContainText("изменено");

    const searchBox = alice.getByRole("searchbox", { name: "Поиск в диалоге" });
    await searchBox.fill(editedMessage);
    await alice.getByRole("button", { name: "Найти", exact: true }).click();
    await expect(alice.locator(".chat-search-count")).toHaveText("Найдено: 1");

    // Alice sends and soft-deletes a throwaway message.
    await alice.goto(`/messages/${bobId}`);
    await alice
      .getByRole("textbox", { name: "Сообщение", exact: true })
      .fill(deleteMessage);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    const throwaway = alice
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: deleteMessage });
    await expect(throwaway).toBeVisible();
    await throwaway
      .getByRole("button", { name: "Удалить сообщение", exact: true })
      .click();
    await expect(alice.getByRole("status")).toContainText("Сообщение удалено.");

    // 3. Message report & Moderation workflow.
    await bob.goto(`/messages/${aliceId}`);
    const reportDetails = bob
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: editedMessage })
      .locator("details.message-report");
    await reportDetails.locator("summary").click();
    await reportDetails.locator('select[name="category"]').selectOption("spam");
    await reportDetails
      .locator('textarea[name="description"]')
      .fill(`Beta report ${marker}`);
    await reportDetails
      .getByRole("button", { name: "Отправить жалобу", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText("Жалоба отправлена.");

    await moderator.goto("/moderation?type=message&status=open&category=spam");
    const modCard = moderator
      .locator("article.moderation-card")
      .filter({ hasText: `Beta report ${marker}` });
    await expect(modCard).toHaveCount(1);
    await modCard.locator('select[name="outcome"]').selectOption("dismiss");
    await modCard
      .locator('textarea[name="reason"]')
      .fill(`Resolved ${marker}`);
    await modCard
      .getByRole("button", { name: "Сохранить решение", exact: true })
      .click();
    await expect(modCard).toHaveCount(0);
    await expect(
      moderator
        .locator(".moderation-history-section")
        .getByText(`Resolved ${marker}`),
    ).toBeVisible();

    // 4. City Events: create, discover, join, edit, cancel, verify notification.
    await alice.goto("/events/create");
    await alice.getByLabel("Название события", { exact: true }).fill(eventTitle);
    await alice.getByLabel("Категория", { exact: true }).selectOption("community");
    await alice
      .getByLabel("Описание", { exact: true })
      .fill(`Hosted acceptance event ${marker}`);
    await alice.getByLabel("Начало события", { exact: true }).fill(startsLocal);
    await alice.getByLabel("Окончание события", { exact: true }).fill(endsLocal);
    await alice
      .getByLabel("Адрес или район", { exact: true })
      .fill("ул. Туркестанская, 10");
    await alice.getByLabel("Площадка", { exact: true }).fill(`Площадка ${marker}`);
    await alice
      .getByLabel("Лимит участников (необязательно)", { exact: true })
      .fill("2");
    await alice
      .locator(".event-form")
      .getByRole("button", { name: "Создать событие", exact: true })
      .click();
    await expect(alice).toHaveURL(/\/events\/[a-z0-9]+\?message=event_created$/);
    const eventPath = new URL(alice.url()).pathname;

    await bob.goto("/events");
    await bob.locator('.events-filters input[name="q"]').fill(marker);
    await bob
      .locator(".events-filters")
      .getByRole("button", { name: "Найти", exact: true })
      .click();
    await expect(
      bob.locator(".events-grid li.event-card").filter({ hasText: eventTitle }),
    ).toHaveCount(1);

    await bob.goto(eventPath);
    await bob.getByRole("button", { name: "Участвовать", exact: true }).click();
    await expect(bob.locator(".event-detail-meta")).toContainText("1 / 2");

    await alice.goto(eventPath);
    const eventEdit = alice.locator("details.event-edit-details");
    await eventEdit.locator("summary").click();
    await eventEdit
      .getByLabel("Название события", { exact: true })
      .fill(updatedEventTitle);
    await eventEdit
      .getByRole("button", { name: "Сохранить изменения", exact: true })
      .click();
    await expect(
      alice.getByRole("heading", { name: updatedEventTitle }),
    ).toBeVisible();

    await alice
      .getByRole("button", { name: "Отменить событие", exact: true })
      .click();
    await expect(alice.locator(".event-badge-cancelled")).toHaveText("Отменено");

    await bob.goto(eventPath);
    await expect(bob.locator(".event-badge-cancelled")).toHaveText("Отменено");
    await bob.goto("/notifications");
    await expect(
      bob
        .locator("article.post")
        .filter({ hasText: "Отменил(а) событие" })
        .filter({ has: bob.locator(`a[href="${eventPath}"]`) }),
    ).toHaveCount(1);
  } finally {
    try {
      await alice.goto("/profile/privacy");
      await alice.locator('input[name="dm_policy"][value="everyone"]').check();
      await alice.locator('input[name="read_receipts"]').check();
      await alice
        .getByRole("button", { name: "Сохранить настройки", exact: true })
        .click();
    } catch {}
    await Promise.all([a.close(), b.close(), m.close()]);
  }
});
