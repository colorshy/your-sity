import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readMessages, sendMessage } from "@/app/message-actions";
import { appwriteConfig } from "@/lib/appwrite/config";
import { AccessError } from "@/lib/appwrite/policy";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Configuration, Notice, Shell } from "@/components/backend/shell";
import { ProfileLink } from "@/components/backend/profile-identity";
import { Submit } from "@/components/backend/submit";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ before?: string; error?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  if (!service.repo.supportsMessages) notFound();
  const [{ id }, { before, error }, { locale, t }] = await Promise.all([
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
      <Notice error={error} />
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
                      : t("Жіберілді", "Отправлено")}
                  </>
                )}
              </small>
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
          <Submit>{t("Оқылды деп белгілеу", "Отметить прочитанным")}</Submit>
        </form>
      )}
      {chat.canSend ? (
        <form action={sendMessage} className="form-panel">
          <input type="hidden" name="peer" value={id} />
          <input type="hidden" name="request" value={randomUUID()} />
          <label>
            {t("Хабар", "Сообщение")}
            <textarea name="body" rows={3} maxLength={2000} required />
          </label>
          <Submit pendingLabel={t("Жіберіліп жатыр…", "Отправляем…")}>
            {t("Жіберу", "Отправить")}
          </Submit>
        </form>
      ) : (
        <p>
          {t(
            "Хабарды тек достарға жіберуге болады.",
            "Отправлять сообщения можно только друзьям.",
          )}
        </p>
      )}
    </Shell>
  );
}
