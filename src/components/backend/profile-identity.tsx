import Link from "next/link";
import { translator } from "@/lib/locale";

export function ProfileAvatar({ name }: { name: string }) {
  return (
    <span className="app-avatar" aria-hidden="true">
      {Array.from(name.trim())[0]?.toLocaleUpperCase() ?? "?"}
    </span>
  );
}

export function ProfileLink({ uid, name }: { uid: string; name: string }) {
  return (
    <Link className="profile-person" href={"/people/" + uid}>
      <ProfileAvatar name={name} />
      <span>{name}</span>
    </Link>
  );
}

export async function ProfileIdentity({
  name,
  following,
  followers,
  friends,
  subject,
}: {
  name: string;
  following: number;
  followers: number;
  friends?: number;
  subject?: string;
}) {
  const { t } = await translator();
  const list = (view: string) =>
    "/connections?view=" + view + (subject ? "&user=" + subject : "");
  const stats = [
    {
      label: t("Жазылымдар", "Подписки"),
      count: following,
      href: list("following"),
    },
    {
      label: t("Жазылушылар", "Подписчики"),
      count: followers,
      href: list("followers"),
    },
    ...(friends === undefined
      ? []
      : [
          {
            label: t("Достар", "Друзья"),
            count: friends,
            href: subject ? list("friends") : "/friends",
          },
        ]),
  ];
  return (
    <>
      <div className="profile-identity">
        <ProfileAvatar name={name} />
        <h1>{name}</h1>
      </div>
      <ul className="profile-counts">
        {stats.map(({ label, count, href }) => (
          <li key={href}>
            <Link href={href}>
              <span>{label}</span>
              <strong>{count}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
