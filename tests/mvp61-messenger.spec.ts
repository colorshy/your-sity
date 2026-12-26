import { test, expect, type Page } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";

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

function uidFor(email: string) {
  return createHash("sha256").update(email).digest("hex").slice(0, 32);
}

test("MVP 6.1 Messenger 2.0 attachments, replies, editing, search, localization and deletion", async (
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
  const aliceEmail = `msg2-a-${info.project.name}-${token}@example.test`;
  const bobEmail = `msg2-b-${info.project.name}-${token}@example.test`;
  const carolEmail = `msg2-c-${info.project.name}-${token}@example.test`;
  const aliceId = uidFor(aliceEmail);
  const bobId = uidFor(bobEmail);

  const pngBuffer = await sharp({
    create: { width: 12, height: 12, channels: 3, background: "teal" },
  })
    .png()
    .toBuffer();
  const pdfBuffer = Buffer.from(
    "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF",
    "utf8",
  );
  const txtContent = `Шымкент заметка ${token}`;
  const txtBuffer = Buffer.from(txtContent, "utf8");

  const pngName = `shymkent-${token}.png`;
  const pdfName = `plan-${token}.pdf`;
  const txtName = `notes-${token}.txt`;
  const caption = `Привет с вложениями ${token}`;
  const replyText = `Ответ на фото ${token}`;
  const editedReplyText = `Отредактированный ответ ${token}`;

  try {
    await account(alice, aliceEmail, `Msg Alice ${token}`, "Test-password-123!");
    await account(bob, bobEmail, `Msg Bob ${token}`, "Test-password-123!");
    await account(carol, carolEmail, `Msg Carol ${token}`, "Test-password-123!");

    // 1. Verify /messages inbox link, unread count, mobile bottom nav and 320px overflow.
    await alice.goto("/messages");
    await expect(
      alice.getByRole("link", { name: "Жители города", exact: true }),
    ).toBeVisible();
    await expect(
      alice.getByRole("status").filter({ hasText: "Непрочитанные диалоги · 0" }),
    ).toBeVisible();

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
      await alice.setViewportSize({ width: 320, height: 740 });
      expect(
        await alice.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        "Horizontal overflow on /messages at 320px",
      ).toBe(true);
      await alice.setViewportSize(viewport ?? { width: 412, height: 915 });
    }

    // 2. Attachments: reject forged PDF, preserve draft, replace with valid PNG + PDF + TXT and send.
    await alice.goto(`/messages/${bobId}`);
    const fileInput = alice.locator('input[type="file"]');
    await expect(fileInput).toBeEnabled();
    const composer = alice.getByRole("textbox", {
      name: "Сообщение",
      exact: true,
    });
    await composer.fill(caption);

    await fileInput.setInputFiles([
      {
        name: `forged-${token}.pdf`,
        mimeType: "application/pdf",
        buffer: pngBuffer,
      },
    ]);
    await expect(alice.locator(".attachment-preview-list li")).toHaveCount(1);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(
      alice
        .locator(".message-composer")
        .getByRole("alert")
        .filter({ hasText: "Содержимое файла не соответствует допустимому формату" }),
    ).toBeVisible();
    await expect(composer).toHaveValue(caption);

    await alice
      .getByRole("button", {
        name: `Удалить вложение: forged-${token}.pdf`,
        exact: true,
      })
      .click();
    await expect(alice.locator(".attachment-preview-list li")).toHaveCount(0);

    await fileInput.setInputFiles([
      { name: pngName, mimeType: "image/png", buffer: pngBuffer },
      { name: pdfName, mimeType: "application/pdf", buffer: pdfBuffer },
      { name: txtName, mimeType: "text/plain", buffer: txtBuffer },
    ]);
    await expect(alice.locator(".attachment-preview-list li")).toHaveCount(3);
    await alice.getByRole("button", { name: "Отправить", exact: true }).click();

    const aliceAttachmentItem = alice
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: caption });
    await expect(aliceAttachmentItem).toBeVisible();
    const aliceMsgId = (await aliceAttachmentItem.getAttribute("id"))!.replace(
      /^msg-/,
      "",
    );
    await expect(aliceAttachmentItem.locator(".chat-attachment-image img")).toHaveCount(1);
    await expect(aliceAttachmentItem.locator(".chat-attachment-file")).toHaveCount(2);
    await expect(aliceAttachmentItem).toContainText("PDF");
    await expect(aliceAttachmentItem).toContainText("TXT");

    const imageUrl = await aliceAttachmentItem
      .locator(".chat-attachment-image")
      .getAttribute("href");
    const pdfUrl = await aliceAttachmentItem
      .locator(".chat-attachment-file")
      .filter({ hasText: pdfName })
      .getAttribute("href");
    const txtUrl = await aliceAttachmentItem
      .locator(".chat-attachment-file")
      .filter({ hasText: txtName })
      .getAttribute("href");
    expect(imageUrl).toMatch(/^\/api\/messages\/files\/[a-z0-9]+$/);
    expect(pdfUrl).toMatch(/^\/api\/messages\/files\/[a-z0-9]+$/);
    expect(txtUrl).toMatch(/^\/api\/messages\/files\/[a-z0-9]+$/);
    const attachmentUrls = [
      { url: imageUrl!, bytes: pngBuffer, mime: "image/png", disposition: "inline" },
      { url: pdfUrl!, bytes: pdfBuffer, mime: "application/pdf", disposition: "attachment" },
      { url: txtUrl!, bytes: txtBuffer, mime: "text/plain", disposition: "attachment" },
    ];

    // Verify access rules & security headers for Alice, Bob, Carol, anonymous, and direct Appwrite.
    for (const entry of attachmentUrls) {
      const aRes = await a.request.get(entry.url, { headers: close });
      expect(aRes.status()).toBe(200);
      expect(await aRes.body()).toEqual(entry.bytes);
      expect(aRes.headers()["content-type"]).toContain(entry.mime);
      expect(aRes.headers()["x-content-type-options"]).toBe("nosniff");
      expect(aRes.headers()["cache-control"]).toContain("no-store");
      expect(aRes.headers()["content-disposition"]?.toLowerCase()).toContain(
        entry.disposition,
      );

      const bRes = await b.request.get(entry.url, { headers: close });
      expect(bRes.status()).toBe(200);
      expect(await bRes.body()).toEqual(entry.bytes);

      const cRes = await c.request.get(entry.url, { headers: close });
      expect(cRes.status()).toBe(404);

      const anonRes = await anon.request.get(entry.url, {
        maxRedirects: 0,
        headers: close,
      });
      expect(anonRes.status()).toBe(307);

      const fileId = entry.url.split("/").pop();
      const direct = await b.request.get(
        `http://127.0.0.1:54321/v1/storage/buckets/your-city-message-files/files/${fileId}/view`,
        { headers: close },
      );
      expect(direct.status()).toBe(401);
    }

    // 3. Replies: Bob previews, cancels, re-selects, and sends reply quoting Alice's message.
    await bob.goto(`/messages/${aliceId}`);
    const bobAliceItem = bob
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: caption });
    await expect(bobAliceItem).toBeVisible();
    await bobAliceItem
      .getByRole("button", { name: "Ответить", exact: true })
      .click();
    await expect(bob.locator(".composer-reply-bar")).toContainText("Ответ:");
    await bob
      .getByRole("button", { name: "Отменить ответ", exact: true })
      .click();
    await expect(bob.locator(".composer-reply-bar")).toHaveCount(0);

    await bobAliceItem
      .getByRole("button", { name: "Ответить", exact: true })
      .click();
    await expect(bob.locator(".composer-reply-bar")).toBeVisible();
    const bobComposer = bob.getByRole("textbox", {
      name: "Сообщение",
      exact: true,
    });
    await bobComposer.fill(replyText);
    await bob.getByRole("button", { name: "Отправить", exact: true }).click();

    const bobReplyItem = bob
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: replyText });
    await expect(bobReplyItem).toBeVisible();
    await expect(
      bobReplyItem.locator(`blockquote.reply-quote a[href="#msg-${aliceMsgId}"]`),
    ).toBeVisible();

    await alice.reload();
    const aliceReplyItem = alice
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: replyText });
    await expect(aliceReplyItem).toBeVisible();
    await expect(
      aliceReplyItem.locator(`blockquote.reply-quote a[href="#msg-${aliceMsgId}"]`),
    ).toBeVisible();

    // 4. Editing: Bob edits his reply -> notice, edited indicator, order preserved across reload.
    const editDetails = bobReplyItem.locator("details.message-edit");
    await editDetails.locator("summary").click();
    await editDetails.locator('textarea[name="body"]').fill(editedReplyText);
    await editDetails
      .getByRole("button", { name: "Сохранить изменения", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText("Сообщение изменено.");

    await bob.reload();
    const bobOrder = await bob
      .locator("ol.private-chat li.chat-item")
      .allInnerTexts();
    expect(bobOrder.length).toBe(2);
    expect(bobOrder[0]).toContain(caption);
    expect(bobOrder[1]).toContain(editedReplyText);
    expect(bobOrder[1]).toContain("изменено");

    // 5. Conversation search (body keyword, attachment filename, empty result, reset).
    const searchBox = bob.getByRole("searchbox", { name: "Поиск в диалоге" });
    await searchBox.fill(editedReplyText);
    await bob.getByRole("button", { name: "Найти", exact: true }).click();
    await expect(bob.locator(".chat-search-count")).toHaveText("Найдено: 1");
    await expect(bob.locator(".chat-search-item")).toHaveCount(1);
    await expect(
      bob.getByRole("link", { name: "Перейти к сообщению", exact: true }),
    ).toBeVisible();

    await searchBox.fill(txtName);
    await bob.getByRole("button", { name: "Найти", exact: true }).click();
    await expect(bob.locator(".chat-search-count")).toHaveText("Найдено: 1");
    await expect(bob.locator(".chat-search-item")).toContainText(caption);

    await searchBox.fill(`missing-${token}`);
    await bob.getByRole("button", { name: "Найти", exact: true }).click();
    await expect(bob.locator(".chat-search-count")).toHaveText("Найдено: 0");
    await expect(
      bob.getByText("В этом диалоге ничего не найдено.", { exact: true }),
    ).toBeVisible();

    await bob
      .getByRole("link", { name: "Сбросить поиск", exact: true })
      .click();
    await expect(bob.locator(".chat-search-results")).toHaveCount(0);

    // Quick KK localization check on Messenger 2.0 labels.
    await bob.goto("/profile");
    await bob.locator('select[name="locale"]').selectOption("kk");
    await bob.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(bob.locator("html")).toHaveAttribute("lang", "kk");
    await bob.goto(`/messages/${aliceId}`);
    await expect(
      bob.getByRole("searchbox", { name: "Чат ішінде іздеу" }),
    ).toBeVisible();
    await expect(
      bob.locator("ol.private-chat li.chat-item").filter({ hasText: editedReplyText }),
    ).toContainText("өзгертілді");

    await bob.goto("/profile");
    await bob.locator('select[name="locale"]').selectOption("ru");
    await bob.getByRole("button", { name: "Сақтау", exact: true }).click();
    await expect(bob.locator("html")).toHaveAttribute("lang", "ru");

    // 6. Report preservation + deletion + attachment revocation.
    await bob.goto(`/messages/${aliceId}`);
    const reportDetails = bob
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: caption })
      .locator("details.message-report");
    await reportDetails.locator("summary").click();
    await reportDetails.locator('select[name="category"]').selectOption("spam");
    await reportDetails
      .locator('textarea[name="description"]')
      .fill(`Report before delete ${token}`);
    await reportDetails
      .getByRole("button", { name: "Отправить жалобу", exact: true })
      .click();
    await expect(bob.getByRole("status")).toContainText("Жалоба отправлена.");

    // Alice deletes her message with the 3 attachments.
    await alice.reload();
    await alice
      .locator("ol.private-chat li.chat-item")
      .filter({ hasText: caption })
      .getByRole("button", { name: "Удалить сообщение", exact: true })
      .click();
    await expect(alice.getByRole("status")).toContainText("Сообщение удалено.");
    await expect(alice.locator(`#msg-${aliceMsgId} .message-deleted`)).toHaveText(
      "Сообщение удалено",
    );

    // Bob reloads: tombstone visible, reply quote gracefully says deleted, all attachment URLs return 404.
    await bob.reload();
    await expect(bob.locator(`#msg-${aliceMsgId} .message-deleted`)).toHaveText(
      "Сообщение удалено",
    );
    await expect(
      bob
        .locator("ol.private-chat li.chat-item")
        .filter({ hasText: editedReplyText })
        .locator(".reply-quote-muted"),
    ).toHaveText("Исходное сообщение удалено");

    for (const entry of attachmentUrls) {
      expect(
        (await b.request.get(entry.url, { headers: close })).status(),
      ).toBe(404);
      expect(
        (await a.request.get(entry.url, { headers: close })).status(),
      ).toBe(404);
    }

    // Zero horizontal overflow at 320px inside the active thread.
    await bob.setViewportSize({ width: 320, height: 740 });
    expect(
      await bob.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      "Horizontal overflow on /messages/[id] at 320px",
    ).toBe(true);
  } finally {
    await Promise.all([a.close(), b.close(), c.close(), anon.close()]);
  }
});
