import { test, expect, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";

const live = process.env.YOUR_CITY_LIVE_BETA === "1";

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

function uidFor(email: string) {
  return createHash("sha256").update(email).digest("hex").slice(0, 32);
}

test("MVP 6.0 privacy, reciprocal receipts, blocked management, reporting and moderation guard", async (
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
  const alice = await a.newPage();
  const aliceDirectory = await a.newPage();
  const bob = await b.newPage();

  for (const page of [alice, aliceDirectory, bob]) {
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(20000);
  }

  const token = randomUUID().slice(0, 8);
  const aliceName = `Safety Alice ${token}`;
  const bobName = `Safety Bob ${token}`;
  const aliceEmail = `safety-a-${info.project.name}-${token}@example.test`;
  const bobEmail = `safety-b-${info.project.name}-${token}@example.test`;
  const aliceId = uidFor(aliceEmail);
  const bobId = uidFor(bobEmail);

  const initialMessage = `Initial safety history ${token}`;
  const staleDraft = `Stale restricted draft ${token}`;
  const receiptMessage = `Receipt hidden check ${token}`;

  try {
    await account(alice, aliceEmail, aliceName, "Test-password-123!");
    await account(bob, bobEmail, bobName, "Test-password-123!");

    // 1. Non-moderator receives 404 on /moderation.
    await alice.goto("/moderation");
    await expect(
      alice.getByRole("heading", { name: "404", exact: true }),
    ).toBeVisible();

    // 2. /profile/privacy reachable from /profile in RU and KK, nav intact on mobile.
    await bob.goto("/profile");
    const privacyLinkRu = bob.getByRole("link", {
      name: "Настройки приватности и блокировок",
      exact: true,
    });
    await expect(privacyLinkRu).toBeVisible();
    await privacyLinkRu.click();
    await expect(bob).toHaveURL(/\/profile\/privacy$/);
    await expect(
      bob.getByRole("heading", {
        name: "Настройки приватности и безопасности",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await bob.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    if (info.project.name === "mobile") {
      const mobileItems = await bob
        .locator(".app-bottom .app-nav > a, .app-bottom .app-nav > button.nav-more")
        .allInnerTexts();
      expect(mobileItems.map((s) => s.trim())).toEqual([
        "Главная",
        "Сообщества",
        "Сообщения",
        "Профиль",
        "Ещё",
      ]);
    }

    // Switch to KK and verify link + heading on /profile/privacy.
    await bob.goto("/profile");
    await bob.locator('select[name="locale"]').selectOption("kk");
    await bob.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(bob.locator("html")).toHaveAttribute("lang", "kk");
    const privacyLinkKk = bob.getByRole("link", {
      name: "Құпиялылық және бұғаттау баптаулары",
      exact: true,
    });
    await expect(privacyLinkKk).toBeVisible();
    await privacyLinkKk.click();
    await expect(bob).toHaveURL(/\/profile\/privacy$/);
    await expect(
      bob.getByRole("heading", {
        name: "Құпиялылық және қауіпсіздік баптаулары",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      bob.getByRole("link", { name: /Профильге оралу/ }),
    ).toBeVisible();

    // Switch back to RU for remaining assertions.
    await bob.goto("/profile");
    await bob.locator('select[name="locale"]').selectOption("ru");
    await bob.getByRole("button", { name: "Сақтау", exact: true }).click();
    await expect(bob.locator("html")).toHaveAttribute("lang", "ru");

    // 3. Messaging preferences flow: initial exchange, friends restriction, stale tab refusal, nobody restriction, restore.
    await alice.goto(`/messages/${bobId}`);
    const composer = alice.getByRole("textbox", {
      name: "Сообщение",
      exact: true,
    });
    await composer.fill(initialMessage);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(composer).toHaveValue("");
    await expect(
      alice
        .locator("ol.private-chat")
        .getByText(initialMessage, { exact: true }),
    ).toBeVisible();

    // Keep Alice's chat tab open with active composer while Bob switches dm_policy to "friends".
    await bob.goto("/profile/privacy");
    await bob.locator('input[name="dm_policy"][value="friends"]').check();
    await bob
      .getByRole("button", { name: "Сохранить настройки", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText(
      "Настройки приватности сохранены.",
    );

    // Directory reflects restriction without leaking friends vs nobody.
    await aliceDirectory.goto("/people");
    await aliceDirectory
      .getByRole("searchbox", { name: "Поиск по имени" })
      .fill(bobName);
    await aliceDirectory
      .getByRole("button", { name: "Найти", exact: true })
      .click();
    const bobDirectoryCard = aliceDirectory
      .locator(".resident-directory li")
      .filter({ has: aliceDirectory.locator(`a[href="/people/${bobId}"]`) });
    await expect(bobDirectoryCard).toContainText("Сообщения ограничены");
    await expect(
      bobDirectoryCard.getByRole("link", { name: "Написать сообщение" }),
    ).toHaveCount(0);

    // Alice tries to send from stale open chat tab -> refused, draft preserved, history intact.
    await composer.fill(staleDraft);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(
      alice
        .getByRole("alert")
        .filter({ hasText: "Не удалось отправить сообщение" }),
    ).toBeVisible();
    await expect(composer).toHaveValue(staleDraft);
    await expect(alice.getByText(initialMessage, { exact: true })).toBeVisible();

    // Bob sets dm_policy to "nobody"; history stays visible while composer is replaced.
    await bob.goto("/profile/privacy");
    await bob.locator('input[name="dm_policy"][value="nobody"]').check();
    await bob
      .getByRole("button", { name: "Сохранить настройки", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText(
      "Настройки приватности сохранены.",
    );
    await alice.reload();
    await expect(alice.getByText(initialMessage, { exact: true })).toBeVisible();
    await expect(
      alice.getByRole("textbox", { name: "Сообщение", exact: true }),
    ).toHaveCount(0);
    await expect(
      alice.getByText(/Отправка новых сообщений этому пользователю ограничена/),
    ).toBeVisible();

    // Bob restores dm_policy to "everyone" and disables read_receipts.
    await bob.goto("/profile/privacy");
    await bob.locator('input[name="dm_policy"][value="everyone"]').check();
    await bob.locator('input[name="read_receipts"]').uncheck();
    await bob
      .getByRole("button", { name: "Сохранить настройки", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText(
      "Настройки приватности сохранены.",
    );

    // 4. Read receipt reciprocity.
    await alice.reload();
    const reopenedComposer = alice.getByRole("textbox", {
      name: "Сообщение",
      exact: true,
    });
    await reopenedComposer.fill(receiptMessage);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(reopenedComposer).toHaveValue("");
    await expect(
      alice
        .locator("ol.private-chat")
        .getByText(receiptMessage, { exact: true }),
    ).toBeVisible();

    await bob.goto(`/messages/${aliceId}`);
    await expect(bob.getByText(receiptMessage, { exact: true })).toBeVisible();
    const readForm = bob.getByRole("form", { name: "Статус прочтения" });
    await expect(readForm).toContainText(
      "Отметка о прочтении очистит локальный индикатор непрочитанных сообщений, но не отправит статус прочтения отправителю.",
    );
    await readForm
      .getByRole("button", { name: "Отметить прочитанным", exact: true })
      .click();
    await expect(
      bob.getByRole("form", { name: "Статус прочтения" }),
    ).toHaveCount(0);

    // Alice still sees "Отправлено", NOT "Прочитано".
    await alice.reload();
    const aliceMessageItem = alice
      .locator("ol.private-chat li")
      .filter({ hasText: receiptMessage });
    await expect(aliceMessageItem).toContainText("Отправлено");
    await expect(aliceMessageItem).not.toContainText("Прочитано");

    // Bob's inbox clears unread indicator.
    await bob.goto("/messages");
    await expect(
      bob.getByRole("status").filter({ hasText: "Непрочитанные диалоги · 0" }),
    ).toBeVisible();
    await expect(bob.getByText("Новое сообщение")).toHaveCount(0);

    // 5. Blocked-user management via /profile/privacy.
    await alice.goto(`/people/${bobId}`);
    await alice
      .getByRole("button", { name: "Заблокировать", exact: true })
      .click();
    await expect(alice).toHaveURL(/\/profile$/);

    await alice.goto("/profile/privacy");
    const blockedSection = alice.locator("section.privacy-section").filter({
      has: alice.getByRole("heading", {
        name: /^Заблокированные пользователи \(\d+\)$/,
      }),
    });
    const blockedRow = blockedSection
      .locator("li.blocked-row")
      .filter({ hasText: bobName });
    await expect(blockedRow).toBeVisible();
    await blockedRow
      .getByRole("button", { name: "Разблокировать", exact: true })
      .click();
    await expect(alice.getByRole("status")).toContainText(
      "Пользователь разблокирован.",
    );
    await expect(
      blockedSection.locator("li.blocked-row").filter({ hasText: bobName }),
    ).toHaveCount(0);

    await alice.goto(`/people/${bobId}`);
    await expect(
      alice.getByRole("heading", { name: "404", exact: true }),
    ).toHaveCount(0);
    await expect(alice.getByText(bobName).first()).toBeVisible();

    // 6. Incoming message reporting + idempotent duplicate retry.
    await bob.goto(`/messages/${aliceId}`);
    const targetItem = bob
      .locator("ol.private-chat li")
      .filter({ hasText: initialMessage });
    const reportDetails = targetItem.locator("details.message-report");
    await reportDetails.locator("summary").click();
    await expect(reportDetails).toContainText(
      "Модераторам будет передан только фрагмент этого входящего сообщения (до 500 символов) и его время. Остальная переписка остаётся приватной.",
    );
    await reportDetails.locator('select[name="category"]').selectOption("spam");
    await reportDetails
      .locator('textarea[name="description"]')
      .fill(`Spam report ${token}`);
    await reportDetails
      .getByRole("button", { name: "Отправить жалобу", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText("Жалоба отправлена.");

    // Re-submit report for the same message -> idempotent already_reported confirmation.
    const reportDetailsRetry = bob
      .locator("ol.private-chat li")
      .filter({ hasText: initialMessage })
      .locator("details.message-report");
    await reportDetailsRetry.locator("summary").click();
    await reportDetailsRetry
      .locator('select[name="category"]')
      .selectOption("spam");
    await reportDetailsRetry
      .locator('textarea[name="description"]')
      .fill(`Spam retry ${token}`);
    await reportDetailsRetry
      .getByRole("button", { name: "Отправить жалобу", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText(
      "Жалоба на это сообщение уже отправлена.",
    );

    // Zero horizontal overflow at 320px.
    await bob.setViewportSize({ width: 320, height: 740 });
    for (const route of ["/profile/privacy", "/people", `/messages/${aliceId}`]) {
      await bob.goto(route);
      expect(
        await bob.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `Horizontal overflow detected on ${route} at 320px`,
      ).toBe(true);
    }
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});
