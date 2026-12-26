import Link from "next/link";
import { notFound } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Configuration, Shell } from "@/components/backend/shell";
import { ProfileAvatar } from "@/components/backend/profile-identity";

export default async function Page() {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  if (!service.repo.supportsMessages) notFound();
  const [{ t, locale }, dialogs] = await Promise.all([
    translator(),
    service.dialogs(),
  ]);
  const unreadCount = dialogs.filter((dialog) => dialog.unread).length;
  const time = new Intl.DateTimeFormat(locale === "kk" ? "kk-KZ" : "ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Almaty",
  });
  return (
    <Shell>
      <h1>{t("Жеке хабарлар", "Сообщения")}</h1>
      <p role="status">
        {t("Оқылмаған чаттар", "Непрочитанные диалоги")} · {unreadCount}
      </p>
      <p>
        {t(
          "Жаңа чат бастау үшін тұрғынның профилін ашыңыз.",
          "Чтобы начать новый чат, откройте профиль жителя.",
        )}
      </p>
      <div className="header-actions messages-inbox-actions">
        <Link href="/friends">{t("Достар", "Друзья")}</Link>
        <Link href="/people">{t("Қала тұрғындары", "Жители города")}</Link>
      </div>
      {dialogs.length ? (
        <ul className="profile-people">
          {dialogs.map(({ uid, name, unread, at }) => (
            <li className="post" key={uid}>
              <Link className="profile-person" href={"/messages/" + uid}>
                <ProfileAvatar name={name} />
                <span className="dialog-identity">
                  {name}
                  <time dateTime={at}>{time.format(new Date(at))}</time>
                </span>
                {unread && (
                  <strong>{t("Жаңа хабар", "Новое сообщение")}</strong>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{t("Әзірге чат жоқ", "Диалогов пока нет")}</p>
      )}
    </Shell>
  );
}
