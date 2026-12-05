import { notFound, redirect } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { AccessError } from "@/lib/appwrite/policy";
import { Shell, Configuration } from "@/components/backend/shell";
import { AccountConnections } from "@/components/backend/interactions";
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
  let profile, posts;
  try {
    profile = await service.target(id);
    posts = await service.authorPosts(id, page);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  return (
    <Shell>
      <h1>{profile.display_name}</h1>
      <p>{t("Шымкент тұрғыны", "Житель Шымкента")}</p>
      <AccountConnections service={service} targetId={id} />
      <h2>{t("Жазбалар", "Публикации")}</h2>
      <PostList posts={posts.slice(0, 20)} authors={[profile]} />
      <Pagination
        page={page}
        more={posts.length > 20}
        path={"/people/" + id + "?page="}
      />
    </Shell>
  );
}
