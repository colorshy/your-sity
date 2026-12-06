import { Thread } from "@/components/backend/thread";
import { AccountConnections } from "@/components/backend/interactions";
import { notFound } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { AccessError } from "@/lib/appwrite/policy";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { PostList } from "@/components/backend/data";
import { Submit } from "@/components/backend/submit";
import { Pagination, pageNumber } from "@/components/backend/pagination";
import { savePost, deletePost, saveComment, reportPost } from "@/app/actions";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    message?: string;
    page?: string;
    comment?: string;
  }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  const { id } = await params;
  let post;
  try {
    post = await service.post(id);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  const query = await searchParams;
  const requestedPage = pageNumber(query.page);
  const { t } = await translator();
  const { comments, page, missing } =
    post.status === "published"
      ? await service.commentThread(id, requestedPage, query.comment)
      : { comments: [], page: requestedPage, missing: false };
  const authors = await service.authors([post, ...comments]);
  const joined = (await service.memberships()).some(
    (m) => m.community_id === post.community_id,
  );
  return (
    <Shell>
      <h1>{t("Талқылау", "Обсуждение")}</h1>
      <Notice {...query} />
      {post.status === "published" && (
        <PostList service={service} posts={[post]} />
      )}
      <AccountConnections service={service} targetId={post.author_id} />
      {post.status !== "published" && (
        <p role="status">
          {t(
            "Жазба жасырылған немесе жойылған",
            "Публикация скрыта или удалена",
          )}
        </p>
      )}
      {post.author_id === user.id && (
        <section className="form-panel">
          {post.status === "published" && joined && (
            <details>
              <summary>
                {t("Жазбаны өңдеу", "Редактировать публикацию")}
              </summary>
              <form action={savePost}>
                <input type="hidden" name="post" value={post.id} />
                <label>
                  {t("Мәтін", "Текст")}
                  <textarea
                    name="body"
                    defaultValue={post.body}
                    maxLength={5000}
                    required
                  />
                </label>
                <Submit>{t("Сақтау", "Сохранить")}</Submit>
              </form>
            </details>
          )}
          <form action={deletePost}>
            <input type="hidden" name="post" value={post.id} />
            <Submit>{t("Жазбаны жою", "Удалить публикацию")}</Submit>
          </form>
        </section>
      )}
      <h2>{t("Пікірлер", "Комментарии")}</h2>
      {missing && (
        <p role="status">
          {t("Пікір қолжетімсіз.", "Комментарий недоступен.")}
        </p>
      )}
      <Thread
        comments={comments.slice(0, 20)}
        authors={authors}
        postId={post.id}
        userId={user.id}
        joined={joined}
      />
      <Pagination
        page={page}
        more={comments.length > 20}
        path={"/posts/" + id + "?page="}
      />
      {post.status === "published" && joined && (
        <form action={saveComment} className="form-panel">
          <input type="hidden" name="post" value={post.id} />
          <label>
            {t("Пікіріңіз", "Ваш комментарий")}
            <textarea name="body" required maxLength={2000} />
          </label>
          <Submit>{t("Жіберу", "Отправить")}</Submit>
        </form>
      )}
      {post.status === "published" && (
        <details className="form-panel">
          <summary>{t("Шағымдану", "Пожаловаться")}</summary>
          <form action={reportPost}>
            <input type="hidden" name="post" value={post.id} />
            <label>
              {t("Себебі", "Причина")}
              <textarea name="reason" required minLength={5} maxLength={1000} />
            </label>
            <Submit>{t("Шағым жіберу", "Отправить жалобу")}</Submit>
          </form>
        </details>
      )}
    </Shell>
  );
}
