import Link from "next/link";
import { ProfileLink } from "@/components/backend/profile-identity";
import { notFound } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Configuration, Notice, Shell } from "@/components/backend/shell";
import { FriendshipControls } from "@/components/backend/friendship";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  if (!service.repo.supportsFriendships) notFound();
  const [people, { t }, { error }] = await Promise.all([
    service.friends(),
    translator(),
    searchParams,
  ]);
  const incoming = people.filter(
    ({ row }) => row.status === "pending" && row.recipient_id === user.id,
  );
  const outgoing = people.filter(
    ({ row }) => row.status === "pending" && row.requester_id === user.id,
  );
  const accepted = people.filter(({ row }) => row.status === "accepted");
  const sections = [
    {
      key: "incoming",
      title: t("Кіріс сұраулар", "Входящие заявки"),
      entries: incoming,
    },
    {
      key: "outgoing",
      title: t("Жіберілген сұраулар", "Исходящие заявки"),
      entries: outgoing,
    },
    {
      key: "accepted",
      title: t("Достар тізімі", "Список друзей"),
      entries: accepted,
    },
  ];
  return (
    <Shell>
      <Link href="/profile">{t("Профильге оралу", "Вернуться в профиль")}</Link>
      <h1>{t("Достар", "Друзья")}</h1>
      <Notice error={error} />
      {sections.map(({ key, title, entries }) => (
        <section key={key} aria-labelledby={key}>
          <h2 id={key}>{title}</h2>
          {entries.length === 0 && (
            <p className="empty">{t("Әзірге бос", "Пока пусто")}</p>
          )}
          {entries.map(({ row, uid, name }) => (
            <article key={row.id} className="post">
              <ProfileLink uid={uid} name={name} />
              {row.status === "accepted" && service.repo.supportsMessages && (
                <div>
                  <Link href={"/messages/" + uid}>
                    {t("Хабар жазу", "Написать сообщение")}
                  </Link>
                </div>
              )}
              <FriendshipControls
                row={row}
                actor={user.id}
                target={uid}
                source="friends"
              />
            </article>
          ))}
        </section>
      ))}
    </Shell>
  );
}
