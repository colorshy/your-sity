import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { AccessError } from "@/lib/appwrite/policy";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { FriendshipControls } from "@/components/backend/friendship";
import { AccountConnections } from "@/components/backend/interactions";
import { ProfileIdentity } from "@/components/backend/profile-identity";
import { PostList } from "@/components/backend/data";
import { Pagination, pageNumber } from "@/components/backend/pagination";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; error?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  const { id } = await params;
  if (id === user.id) redirect("/profile");
  const { t } = await translator();
  const { page: requestedPage, error } = await searchParams;
  const page = pageNumber(requestedPage);
  let profile, posts, counts, friendship, friends;
  try {
    [profile, posts, counts, friendship, friends] = await Promise.all([
      service.target(id),
      service.authorPosts(id, page),
      service.relationshipCounts(id),
      service.repo.supportsFriendships ? service.friendship(id) : null,
      service.repo.supportsFriendships ? service.friends(id) : null,
    ]);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  const canMessage = service.repo.supportsMessages
    ? await service.canMessagePeer(id)
    : false;
  return (
    <Shell>
      <ProfileIdentity
        name={profile.display_name}
        {...counts}
        subject={id}
        friends={friends?.length}
      />
      <p>{t("Шымкент тұрғыны", "Житель Шымкента")}</p>
      <Notice error={error} />
      {service.repo.supportsFriendships && (
        <FriendshipControls
          row={friendship}
          actor={user.id}
          target={id}
          source="profile"
        />
      )}
      {service.repo.supportsMessages &&
        (canMessage ? (
          <Link href={"/messages/" + id}>
            {t("Хабар жазу", "Написать сообщение")}
          </Link>
        ) : (
          <div className="message-restricted-actions">
            <span className="muted-label">
              {t("Жаңа хабарлар шектелген", "Новые сообщения ограничены")}
            </span>
            <Link href={"/messages/" + id}>{t("Чатты ашу", "Открыть чат")}</Link>
          </div>
        ))}
      <AccountConnections service={service} targetId={id} />
      <h2>{t("Жазбалар мен репосттар", "Публикации и репосты")}</h2>
      <PostList posts={posts.slice(0, 20)} service={service} />
      <Pagination
        page={page}
        more={posts.length > 20}
        path={"/people/" + id + "?page="}
      />
    </Shell>
  );
}
