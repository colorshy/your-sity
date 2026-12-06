import { notFound, redirect } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { AccessError } from "@/lib/appwrite/policy";
import { Shell, Configuration } from "@/components/backend/shell";
import { AccountConnections } from "@/components/backend/interactions";
import { ProfileIdentity } from "@/components/backend/profile-identity";
import { PostList } from "@/components/backend/data";
import { Pagination, pageNumber } from "@/components/backend/pagination";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  const { id } = await params;
  if (id === user.id) redirect("/profile");
  const { t } = await translator();
  const page = pageNumber((await searchParams).page);
  let profile, posts, counts;
  try {
    [profile, posts, counts] = await Promise.all([
      service.target(id),
      service.authorPosts(id, page),
      service.relationshipCounts(id),
    ]);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  return (
    <Shell>
      <ProfileIdentity name={profile.display_name} {...counts} />
      <p>{t("Шымкент тұрғыны", "Житель Шымкента")}</p>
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
