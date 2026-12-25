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
import { MessageComposer } from "@/components/backend/message-composer";
import { MessageReportForm } from "@/components/backend/message-report-form";
import { Submit } from "@/components/backend/submit";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ before?: string; error?: string; message?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  if (!service.repo.supportsMessages) notFound();
  const [{ id }, { before, error, message }, { locale, t }] = await Promise.all([
    params,
    searchParams,
    translator(),
  ]);
  const cursor = before === undefined ? undefined : Number(before);
  if (cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor <= 1))
    notFound();
  let chat;
  try {
    chat = await service.chat(id, cursor);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  const url = "/messages/" + id;
  const requestId = randomUUID();
  const time = new Intl.DateTimeFormat(locale === "kk" ? "kk-KZ" : "ru-RU", {
    timeZone: "Asia/Almaty",
    dateStyle: "short",
    timeStyle: "short",
  });
  return (
    <Shell>
      <Link href="/messages">{t("Барлық чат", "Все диалоги")}</Link>
      <h1>{t("Жеке чат", "Личный чат")}</h1>
      <ProfileLink uid={id} name={chat.peer.display_name} />
      <Notice error={error} message={message} />
      <div className="header-actions">
        {chat.older && (
          <Link href={url + "?before=" + chat.older}>
            {t("Ескі хабарлар", "Более ранние сообщения")}
          </Link>
        )}
        {before !== undefined && (
          <Link href={url}>{t("Соңғы хабарлар", "Последние сообщения")}</Link>
        )}
      </div>
      {chat.messages.length ? (
        <ol className="private-chat" aria-label={t("Хат алмасу", "Переписка")}>
          {chat.messages.map((message) => (
            <li key={message.id} className="post" data-own={message.mine}>
              <p>{message.body}</p>
              <small>
                {message.mine ? t("Сіз", "Вы") : chat.peer.display_name}
                {" · "}
                <time dateTime={message.created_at}>
                  {time.format(new Date(message.created_at))}
                </time>
                {message.mine && (
                  <>
                    {" · "}
                    {message.read
                      ? t("Оқылды", "Прочитано")
                      : chat.receiptsShared
                        ? t("Чатқа жеткізілді", "Доставлено в чат")
                        : t("Жіберілді", "Отправлено")}
                  </>
                )}
              </small>
              {!message.mine && service.repo.supportsMessageReports && (
                <MessageReportForm
                  peerUid={id}
                  messageId={message.id}
                  locale={locale}
                />
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty">{t("Әзірге хабар жоқ", "Сообщений пока нет")}</p>
      )}
      {chat.readThrough && (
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
      )}
      {chat.canSend ? (
        <MessageComposer
          key={JSON.stringify([user.id, id, chat.lastSent])}
          peer={id}
          requestId={requestId}
          label={t("Хабар", "Сообщение")}
          pendingLabel={t("Жіберіліп жатыр…", "Отправляем…")}
          send={t("Жіберу", "Отправить")}
          errors={{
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
          }}
        />
      ) : (
        <p className="message-notice" role="status">
          {t(
            "Бұл пайдаланушыға жаңа хабар жіберу шектелген. Хат алмасу тарихы сақталды.",
            "Отправка новых сообщений этому пользователю ограничена. История переписки сохранена.",
          )}
        </p>
      )}
    </Shell>
  );
}
