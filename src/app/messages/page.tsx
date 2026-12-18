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
  const [{ t }, dialogs] = await Promise.all([translator(), service.dialogs()]);
  return (
    <Shell>
      <h1>{t("Жеке хабарлар", "Сообщения")}</h1>
      <p>
        {t(
          "Жаңа чат бастау үшін тұрғынның профилін ашыңыз.",
          "Чтобы начать новый чат, откройте профиль жителя.",
        )}
      </p>
      <Link href="/friends">{t("Достар", "Друзья")}</Link>
      {dialogs.length ? (
        <ul className="profile-people">
          {dialogs.map(({ uid, name, unread }) => (
            <li className="post" key={uid}>
              <Link className="profile-person" href={"/messages/" + uid}>
                <ProfileAvatar name={name} />
                <span>{name}</span>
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
