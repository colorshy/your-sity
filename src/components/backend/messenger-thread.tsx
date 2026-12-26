"use client";

import { useRef, useState, type ReactNode } from "react";
import { deleteMessageAction, editMessageAction } from "@/app/message-actions";
import type { ChatMessage } from "@/lib/appwrite/service";
import {
  formatBytes,
  MessageComposer,
  type ComposerReplyTarget,
} from "./message-composer";
import { MessageReportForm } from "./message-report-form";
import { Submit } from "./submit";

function attachmentBadge(mime: string, fileName: string): string {
  if (mime === "application/pdf") return "PDF";
  if (mime === "text/plain") return "TXT";
  const dot = fileName.lastIndexOf(".");
  if (dot >= 0 && dot < fileName.length - 1) {
    return fileName.slice(dot + 1, dot + 5).toUpperCase();
  }
  return "FILE";
}

function buildExcerpt(message: ChatMessage, t: (kk: string, ru: string) => string): string {
  const cleaned = message.body.trim().replace(/\s+/g, " ");
  if (cleaned) {
    return cleaned.length > 100 ? cleaned.slice(0, 97) + "…" : cleaned;
  }
  if (message.attachments.length > 0) {
    return t("Тіркеме", "Вложение");
  }
  return t("Хабар", "Сообщение");
}

function formatAlmatyTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const almaty = new Date(ms + 5 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(almaty.getUTCDate())}.${pad(almaty.getUTCMonth() + 1)}.${almaty.getUTCFullYear()}, ${pad(almaty.getUTCHours())}:${pad(almaty.getUTCMinutes())}`;
}

export function MessengerThread({
  peer,
  peerName,
  messages,
  locale,
  receiptsShared,
  canSend,
  attachmentsEnabled,
  supportsMessageReports,
  requestId,
  readForm,
  composerLabels,
}: {
  peer: string;
  peerName: string;
  messages: ChatMessage[];
  locale: string;
  receiptsShared: boolean;
  canSend: boolean;
  attachmentsEnabled: boolean;
  supportsMessageReports: boolean;
  requestId: string;
  readForm?: ReactNode;
  composerLabels: {
    label: string;
    pendingLabel: string;
    send: string;
    errors: Record<"rate" | "unavailable" | "invalid" | "save", string>;
  };
}) {
  const t = (kk: string, ru: string) => (locale === "kk" ? kk : ru);
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(
    null,
  );
  const [openEdits, setOpenEdits] = useState<Record<string, boolean>>({});
  const [request, setRequest] = useState(requestId);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function rotateRequest() {
    setRequest(crypto.randomUUID());
  }

  function handleReply(message: ChatMessage) {
    setReplyTarget({
      id: message.id,
      senderName: message.mine ? t("Сіз", "Вы") : peerName,
      excerpt: buildExcerpt(message, t),
    });
    rotateRequest();
    textareaRef.current?.focus();
    textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function handleCancelReply() {
    setReplyTarget(null);
    rotateRequest();
    textareaRef.current?.focus();
  }

  return (
    <>
      {messages.length ? (
        <ol className="private-chat" aria-label={t("Хат алмасу", "Переписка")}>
          {messages.map((message) => (
            <li
              id={"msg-" + message.id}
              key={message.id}
              className="post chat-item"
              data-own={message.mine}
              data-deleted={message.deleted || undefined}
            >
              {message.deleted ? (
                <>
                  <p className="message-deleted">
                    {t("Хабар өшірілді", "Сообщение удалено")}
                  </p>
                  <small className="chat-meta">
                    {message.mine ? t("Сіз", "Вы") : peerName}
                    {" · "}
                    <time dateTime={message.created_at}>
                      {formatAlmatyTime(message.created_at)}
                    </time>
                  </small>
                </>
              ) : (
                <>
                  {message.replyTo &&
                    (message.replyTo.status === "ok" ? (
                      <blockquote className="reply-quote">
                        <a href={"#msg-" + message.replyTo.id}>
                          <strong>{message.replyTo.senderName}</strong>
                          <span>
                            {message.replyTo.body ||
                              t("Тіркеме", "Вложение")}
                          </span>
                        </a>
                      </blockquote>
                    ) : message.replyTo.status === "deleted" ? (
                      <blockquote className="reply-quote reply-quote-muted">
                        {t(
                          "Бастапқы хабар өшірілді",
                          "Исходное сообщение удалено",
                        )}
                      </blockquote>
                    ) : (
                      <blockquote className="reply-quote reply-quote-muted">
                        {t(
                          "Бастапқы хабар қолжетімсіз",
                          "Исходное сообщение недоступно",
                        )}
                      </blockquote>
                    ))}

                  {message.body ? (
                    <p className="chat-body">{message.body}</p>
                  ) : null}

                  {message.attachments.length > 0 && (
                    <div className="chat-attachments">
                      {message.attachments.map((att) =>
                        att.isImage ? (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="chat-attachment-image"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={att.url}
                              alt={att.fileName}
                              loading="lazy"
                            />
                          </a>
                        ) : (
                          <a
                            key={att.id}
                            href={att.url}
                            download={att.fileName}
                            className="chat-attachment-file"
                          >
                            <span
                              className="chat-file-badge"
                              aria-hidden="true"
                            >
                              {attachmentBadge(att.mime, att.fileName)}
                            </span>
                            <span className="chat-file-meta">
                              <span className="chat-file-name">
                                {att.fileName}
                              </span>
                              <small>{formatBytes(att.bytes, locale)}</small>
                            </span>
                          </a>
                        ),
                      )}
                    </div>
                  )}

                  <small className="chat-meta">
                    {message.mine ? t("Сіз", "Вы") : peerName}
                    {" · "}
                    <time dateTime={message.created_at}>
                      {formatAlmatyTime(message.created_at)}
                    </time>
                    {message.edited && message.edited_at && (
                      <>
                        {" · "}
                        <span
                          className="message-edited"
                          title={formatAlmatyTime(message.edited_at)}
                        >
                          {t("өзгертілді", "изменено")}
                        </span>
                      </>
                    )}
                    {message.mine && (
                      <>
                        {" · "}
                        {message.read
                          ? t("Оқылды", "Прочитано")
                          : receiptsShared
                            ? t("Чатқа жеткізілді", "Доставлено в чат")
                            : t("Жіберілді", "Отправлено")}
                      </>
                    )}
                  </small>

                  {(canSend || message.mine) && (
                    <div className="message-actions-row">
                      {canSend && (
                        <button
                          type="button"
                          className="message-reply-btn"
                          onClick={() => handleReply(message)}
                        >
                          {t("Жауап беру", "Ответить")}
                        </button>
                      )}
                      {message.mine && (
                        <>
                          <details
                            className="message-edit"
                            onToggle={(event) => {
                              const isOpen = event.currentTarget.open;
                              setOpenEdits((prev) =>
                                Boolean(prev[message.id]) === isOpen
                                  ? prev
                                  : { ...prev, [message.id]: isOpen },
                              );
                            }}
                          >
                            <summary>{t("Өзгерту", "Изменить")}</summary>
                            {openEdits[message.id] ? (
                              <form
                                action={editMessageAction}
                                className="message-edit-form"
                              >
                                <input type="hidden" name="peer" value={peer} />
                                <input
                                  type="hidden"
                                  name="message"
                                  value={message.id}
                                />
                                <label>
                                  {t("Хабар мәтіні", "Текст сообщения")}
                                  <textarea
                                    name="body"
                                    defaultValue={message.body}
                                    maxLength={2000}
                                    rows={2}
                                    required={message.attachments.length === 0}
                                  />
                                </label>
                                <Submit
                                  pendingLabel={t("Сақталуда…", "Сохраняем…")}
                                >
                                  {t(
                                    "Өзгерістерді сақтау",
                                    "Сохранить изменения",
                                  )}
                                </Submit>
                              </form>
                            ) : null}
                          </details>
                          <form
                            action={deleteMessageAction}
                            className="inline-action"
                          >
                            <input type="hidden" name="peer" value={peer} />
                            <input
                              type="hidden"
                              name="message"
                              value={message.id}
                            />
                            <Submit
                              pendingLabel={t("Өшірілуде…", "Удаляем…")}
                            >
                              {t("Хабарды өшіру", "Удалить сообщение")}
                            </Submit>
                          </form>
                        </>
                      )}
                    </div>
                  )}

                  {!message.mine && supportsMessageReports && (
                    <MessageReportForm
                      peerUid={peer}
                      messageId={message.id}
                      locale={locale}
                    />
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty">{t("Әзірге хабар жоқ", "Сообщений пока нет")}</p>
      )}
      {readForm}
      {canSend ? (
        <MessageComposer
          peer={peer}
          requestId={requestId}
          request={request}
          onRotateRequest={rotateRequest}
          locale={locale}
          attachmentsEnabled={attachmentsEnabled}
          replyTarget={replyTarget}
          onCancelReply={handleCancelReply}
          textareaRef={textareaRef}
          label={composerLabels.label}
          pendingLabel={composerLabels.pendingLabel}
          send={composerLabels.send}
          errors={composerLabels.errors}
        />
      ) : (
        <p className="message-notice" role="status">
          {t(
            "Бұл пайдаланушыға жаңа хабар жіберу шектелген. Хат алмасу тарихы сақталды.",
            "Отправка новых сообщений этому пользователю ограничена. История переписки сохранена.",
          )}
        </p>
      )}
    </>
  );
}
