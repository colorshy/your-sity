import Link from "next/link";
import { notFound } from "next/navigation";
import { accountConnection } from "@/app/actions";
import { Configuration, Notice, Shell } from "@/components/backend/shell";
import { ProfileLink } from "@/components/backend/profile-identity";
import { Submit } from "@/components/backend/submit";
import { appwriteConfig } from "@/lib/appwrite/config";
import { AccessError, validId } from "@/lib/appwrite/policy";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; user?: string; error?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  const { view, user: subject = user.id, error } = await searchParams;
  if (typeof subject !== "string" || !validId(subject)) notFound();
  if (view !== "following" && view !== "followers" && view !== "friends")
    notFound();
  if (view === "friends" && !service.repo.supportsFriendships) notFound();
  const { t } = await translator();
  const own = subject === user.id;
  const canUnfollow = own && view === "following";
  let people;
  try {
    people =
      view === "friends"
        ? (await service.friends(subject)).filter(
            ({ row }) => row.status === "accepted",
          )
        : (await service.followLists(subject))[view];
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  const labels = {
    following: {
      title: t("Жазылымдар", "Подписки"),
      empty: t("Жазылымдар жоқ", "Подписок пока нет"),
    },
    followers: {
      title: t("Жазылушылар", "Подписчики"),
      empty: t("Жазылушылар жоқ", "Подписчиков пока нет"),
    },
    friends: {
      title: t("Достар", "Друзья"),
      empty: t("Достар әзірге жоқ", "Друзей пока нет"),
    },
  };
  return (
    <Shell>
      <Link href={own ? "/profile" : "/people/" + subject}>
        {t("Профильге оралу", "Вернуться в профиль")}
      </Link>
      <h1>{labels[view].title}</h1>
      <Notice error={error} />
      {people.length ? (
        <ul className="profile-people">
          {people.map(({ uid, name }) => (
            <li className="post" key={uid}>
              <ProfileLink uid={uid} name={name} />
              {canUnfollow && (
                <form action={accountConnection} className="beta-actions">
                  <input type="hidden" name="target" value={uid} />
                  <input type="hidden" name="kind" value="follow" />
                  <input type="hidden" name="enabled" value="false" />
                  <input type="hidden" name="source" value="following" />
                  <Submit pendingLabel={t("Сақталып жатыр…", "Сохраняем…")}>
                    {t("Жазылудан бас тарту", "Отписаться")}
                  </Submit>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{labels[view].empty}</p>
      )}
    </Shell>
  );
}
