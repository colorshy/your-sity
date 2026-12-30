import Link from "next/link";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { Submit } from "@/components/backend/submit";
import { Pagination, pageNumber } from "@/components/backend/pagination";
import { readNotification } from "@/app/actions";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; error?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  const { t } = await translator();
  const params = await searchParams,
    page = pageNumber(params.page);
  const title = t("Хабарламалар", "Уведомления");
  let notifications, authors;
  try {
    notifications = await service.notifications(page);
    authors = await service.authors(
      notifications.map((n) => ({ author_id: n.actor_id })),
    );
  } catch {
    return (
      <Shell>
        <h1>{title}</h1>
        <p role="alert">
          {t(
            "Хабарламаларды жүктеу мүмкін болмады.",
            "Не удалось загрузить уведомления.",
          )}
        </p>
        <a className="primary" href={"/notifications?page=" + page}>
          {t("Қайталау", "Повторить")}
        </a>
      </Shell>
    );
  }
  const names = new Map(
    authors.map((author) => [author.id, author.display_name]),
  );
  const descriptions = {
    direct_message: t("Жеке хабар жіберді", "Отправил личное сообщение"),
    like: t("Жазбаңызды ұнатты", "Отметил вашу публикацию"),
    follow: t("Сізге жазылды", "Подписался на вас"),
    reply: t("Пікіріңізге жауап берді", "Ответил на ваш комментарий"),
    repost: t("Жазбаңызды қайта жариялады", "Поделился вашей публикацией"),
    comment: t("Пікір қалдырды", "Оставил комментарий"),
    friend_request: t("Достық сұрауын жіберді", "Отправил заявку в друзья"),
    friend_accepted: t("Достық сұрауын қабылдады", "Принял заявку в друзья"),
    event_updated: t("Оқиғаны жаңартты", "Обновил(а) событие"),
    event_cancelled: t("Оқиғаны болдырмады", "Отменил(а) событие"),
  };
  return (
    <Shell>
      <h1>{title}</h1>
      <Notice {...params} />
      <p>
        {t(
          "Жаңарту үшін бетті қайта жүктеңіз.",
          "Обновите страницу, чтобы увидеть новые уведомления.",
        )}
      </p>
      {notifications.length ? (
        notifications.slice(0, 20).map((n) => (
          <article className="post" key={n.id} data-notification-id={n.id}>
            <Link href={"/people/" + n.actor_id}>
              {names.get(n.actor_id) ?? t("Тұрғын", "Житель")}
            </Link>
            <p>{descriptions[n.kind]}</p>
            {(n.kind === "friend_request" || n.kind === "friend_accepted") && (
              <Link href="/friends">{t("Достар", "Друзья")}</Link>
            )}
            {n.kind === "direct_message" && service.repo.supportsMessages && (
              <Link href={"/messages/" + n.actor_id}>
                {t("Чатты ашу", "Открыть чат")}
              </Link>
            )}
            {n.post_id &&
              (n.kind === "event_updated" || n.kind === "event_cancelled" ? (
                <Link href={"/events/" + n.post_id}>
                  {t("Оқиғаны ашу", "Открыть событие")}
                </Link>
              ) : (
                <Link
                  href={
                    "/posts/" +
                    n.post_id +
                    (n.comment_id
                      ? "?comment=" + n.comment_id + "#comment-" + n.comment_id
                      : "")
                  }
                >
                  {t("Талқылау", "Обсуждение")}
                </Link>
              ))}
            {!n.is_read ? (
              <form action={readNotification}>
                <input type="hidden" name="notification" value={n.id} />
                <Submit pendingLabel={t("Белгіленіп жатыр…", "Отмечаем…")}>
                  {n.kind === "direct_message"
                    ? t(
                        "Хабарландыруды оқылды деп белгілеу",
                        "Отметить уведомление прочитанным",
                      )
                    : t("Оқылды деп белгілеу", "Отметить прочитанным")}
                </Submit>
              </form>
            ) : (
              <p>
                {n.kind === "direct_message"
                  ? t("Хабарландыру оқылды", "Уведомление прочитано")
                  : t("Оқылды", "Прочитано")}
              </p>
            )}
          </article>
        ))
      ) : (
        <p className="empty">{t("Хабарламалар жоқ", "Уведомлений нет")}</p>
      )}
      <Pagination
        page={page}
        more={notifications.length > 20}
        path="/notifications?page="
      />
    </Shell>
  );
}
