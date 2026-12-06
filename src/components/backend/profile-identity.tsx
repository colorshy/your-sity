import { translator } from "@/lib/locale";

export async function ProfileIdentity({
  name,
  following,
  followers,
}: {
  name: string;
  following: number;
  followers: number;
}) {
  const { t } = await translator();
  return (
    <>
      <div className="profile-identity">
        <span className="app-avatar" aria-hidden="true">
          {Array.from(name.trim())[0]?.toLocaleUpperCase() ?? "?"}
        </span>
        <h1>{name}</h1>
      </div>
      <dl className="profile-counts">
        <div>
          <dt>{t("Жазылымдар", "Подписки")}</dt>
          <dd>{following}</dd>
        </div>
        <div>
          <dt>{t("Жазылушылар", "Подписчики")}</dt>
          <dd>{followers}</dd>
        </div>
      </dl>
    </>
  );
}
