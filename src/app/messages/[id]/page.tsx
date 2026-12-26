import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readMessages } from "@/app/message-actions";
import { appwriteConfig } from "@/lib/appwrite/config";
import { AccessError } from "@/lib/appwrite/policy";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Configuration, Notice, Shell } from "@/components/backend/shell";
import { ProfileLink } from "@/components/backend/profile-identity";
import { MessengerThread } from "@/components/backend/messenger-thread";
import { pageNumber, Pagination } from "@/components/backend/pagination";
import { Submit } from "@/components/backend/submit";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    before?: string;
    error?: string;
    message?: string;
    q?: string | string[];
    searchPage?: string;
  }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  if (!service.repo.supportsMessages) notFound();
  const [
    { id },
    { before, error, message, q, searchPage },
    { locale, t },
  ] = await Promise.all([params, searchParams, translator()]);
  const cursor = before === undefined ? undefined : Number(before);
  if (cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor <= 1))
    notFound();
  let chat;
  try {
    chat = await service.chat(id, cursor);
  } catch (err) {
    if (err instanceof AccessError) notFound();
    throw err;
  }
  const url = "/messages/" + id;
  const requestId = randomUUID();
  const time = new Intl.DateTimeFormat(locale === "kk" ? "kk-KZ" : "ru-RU", {
    timeZone: "Asia/Almaty",
    dateStyle: "short",
    timeStyle: "short",
  });

  const hasQuery = q !== undefined;
  const rawQuery = typeof q === "string" ? q : "";
  const trimmedQuery = rawQuery.trim();
  const invalidQuery =
    hasQuery &&
    (Array.isArray(q) || trimmedQuery.length === 0 || trimmedQuery.length > 80);
  const sPage = pageNumber(searchPage);
  const search =
    hasQuery && !invalidQuery
      ? await service.searchChat(id, trimmedQuery, sPage)
      : null;

  const latestIds = new Set(chat.messages.map((item) => item.id));

  const readForm = chat.readThrough ? (
    <form
      action={readMessages}
      className="beta-actions"
      aria-label={t("Оқу күйі", "Статус прочтения")}
    >
      <input type="hidden" name="peer" value={id} />
      <input type="hidden" name="request" value={chat.readThrough} />
      <small>
        {chat.readReceiptsEnabled === false
          ? t(
              "Оқу белгісі өз тізіміңіздегі оқылмаған хабар индикаторын тазартады, бірақ жіберушіге оқу күйін жібермейді.",
              "Отметка о прочтении очистит локальный индикатор непрочитанных сообщений, но не отправит статус прочтения отправителю.",
            )
          : t(
              "Жіберуші осы хабарға дейінгі барлық хабардың оқылғанын көреді, соның ішінде алдыңғы беттердегілер де.",
              "Отправитель увидит, что вы прочитали все сообщения до этого включительно, в том числе на предыдущих страницах.",
            )}
      </small>
      <Submit>{t("Оқылды деп белгілеу", "Отметить прочитанным")}</Submit>
    </form>
  ) : null;

  return (
    <Shell>
      <header className="chat-header">
        <Link href="/messages" className="chat-back-link">
          <span aria-hidden="true">←</span> {t("Барлық чат", "Все диалоги")}
        </Link>
        <h1>{t("Жеке чат", "Личный чат")}</h1>
        <ProfileLink uid={id} name={chat.peer.display_name} />
      </header>
      <Notice error={error} message={message} />
      <form method="get" action={url} className="form-panel chat-search-form">
        <label>
          {t("Чат ішінде іздеу", "Поиск в диалоге")}
          <input
            type="search"
            name="q"
            defaultValue={rawQuery.slice(0, 80)}
            maxLength={80}
          />
        </label>
        <div className="chat-search-actions">
          <button type="submit" className="primary">
            {t("Іздеу", "Найти")}
          </button>
          {hasQuery && (
            <Link href={url} className="chat-search-reset">
              {t("Іздеуді тазалау", "Сбросить поиск")}
            </Link>
          )}
        </div>
      </form>
      {invalidQuery && (
        <p role="alert">
          {t(
            "1-ден 80 таңбаға дейін сұрау енгізіңіз.",
            "Введите запрос от 1 до 80 символов.",
          )}
        </p>
      )}
      {search && (
        <section
          className="chat-search-results"
          aria-label={t("Іздеу нәтижелері", "Результаты поиска")}
        >
          <p role="status" className="chat-search-count">
            {t("Табылды", "Найдено")}: {search.total}
          </p>
          {search.results.length ? (
            <ul className="chat-search-list">
              {search.results.map((item) => {
                const inCurrentLatest =
                  before === undefined && latestIds.has(item.id);
                const jumpHref = inCurrentLatest
                  ? `${url}#msg-${item.id}`
                  : `${url}?before=${item.sequence + 1}#msg-${item.id}`;
                const snippet = item.body
                  ? item.body.length > 180
                    ? item.body.slice(0, 177) + "…"
                    : item.body
                  : t("Тіркеме", "Вложение");
                return (
                  <li key={item.id} className="post chat-search-item">
                    <div className="chat-search-meta">
                      <strong>{item.mine ? t("Сіз", "Вы") : item.senderName}</strong>
                      <time dateTime={item.created_at}>
                        {time.format(new Date(item.created_at))}
                      </time>
                      {item.edited && (
                        <span className="badge message-edited-badge">
                          {t("өзгертілді", "изменено")}
                        </span>
                      )}
                      {item.attachmentCount > 0 && (
                        <span className="badge">
                          {t("Тіркемелер", "Вложения")}: {item.attachmentCount}
                        </span>
                      )}
                    </div>
                    <p className="chat-search-snippet">{snippet}</p>
                    <Link href={jumpHref} className="chat-search-jump">
                      {t("Хабарға өту", "Перейти к сообщению")}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="empty">
              {t(
                "Бұл чаттан ештеңе табылмады.",
                "В этом диалоге ничего не найдено.",
              )}
            </p>
          )}
          <Pagination
            page={sPage}
            more={search.more}
            path={url + "?q=" + encodeURIComponent(trimmedQuery) + "&searchPage="}
          />
        </section>
      )}
      <div className="header-actions chat-pager">
        {chat.older && (
          <Link href={url + "?before=" + chat.older}>
            {t("Ескі хабарлар", "Более ранние сообщения")}
          </Link>
        )}
        {before !== undefined && (
          <Link href={url}>{t("Соңғы хабарлар", "Последние сообщения")}</Link>
        )}
      </div>
      <MessengerThread
        key={JSON.stringify([user.id, id, chat.lastSent])}
        peer={id}
        peerName={chat.peer.display_name}
        messages={chat.messages}
        locale={locale}
        receiptsShared={chat.receiptsShared}
        canSend={chat.canSend}
        attachmentsEnabled={Boolean(service.repo.supportsMessageAttachments)}
        supportsMessageReports={Boolean(service.repo.supportsMessageReports)}
        requestId={requestId}
        readForm={readForm}
        composerLabels={{
          label: t("Хабар", "Сообщение"),
          pendingLabel: t("Жіберіліп жатыр…", "Отправляем…"),
          send: t("Жіберу", "Отправить"),
          errors: {
            rate: t(
              "Тым көп сұрау. Кейінірек қайталаңыз.",
              "Слишком много запросов. Попробуйте позже.",
            ),
            unavailable: t(
              "Қызмет уақытша қолжетімсіз.",
              "Сервис временно недоступен.",
            ),
            invalid: t(
              "Хабарға 1–2000 таңба енгізіңіз.",
              "Не удалось отправить сообщение. Введите от 1 до 2000 символов.",
            ),
            save: t(
              "Хабар жіберілмеді. Қайта көріңіз.",
              "Не удалось отправить сообщение. Повторите попытку.",
            ),
          },
        }}
      />
    </Shell>
  );
}
