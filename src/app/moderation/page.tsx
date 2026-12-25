import Link from "next/link";
import { notFound } from "next/navigation";
import {
  claimMessageCase,
  resolveContentCase,
  resolveMessageCase,
} from "@/app/moderation-actions";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { Submit } from "@/components/backend/submit";
import { Pagination, pageNumber } from "@/components/backend/pagination";

const QUEUE_TYPES = new Set(["all", "post", "comment", "message"] as const);
const QUEUE_STATUSES = new Set([
  "all",
  "open",
  "under_review",
  "resolved",
  "dismissed",
] as const);
const QUEUE_CATEGORIES = new Set([
  "all",
  "spam",
  "harassment",
  "threats",
  "scam",
  "other",
] as const);

type QueueType = "all" | "post" | "comment" | "message";
type QueueStatus = "all" | "open" | "under_review" | "resolved" | "dismissed";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    status?: string;
    category?: string;
    page?: string;
    historyPage?: string;
    error?: string;
    message?: string;
  }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service, user } = await requireResident();
  if (!service.isModerator()) notFound();
  const [params, { locale, t }] = await Promise.all([
    searchParams,
    translator(),
  ]);
  const type = (
    params.type && QUEUE_TYPES.has(params.type as QueueType)
      ? params.type
      : "all"
  ) as QueueType;
  const status = (
    params.status && QUEUE_STATUSES.has(params.status as QueueStatus)
      ? params.status
      : "open"
  ) as QueueStatus;
  const category =
    params.category &&
    QUEUE_CATEGORIES.has(
      params.category as "all" | "spam" | "harassment" | "threats" | "scam" | "other",
    )
      ? params.category
      : "all";
  const page = pageNumber(params.page);
  const historyPage = pageNumber(params.historyPage);

  const [queue, history] = await Promise.all([
    service.moderationQueue({ type, status, category, page }),
    service.moderationHistory(historyPage),
  ]);

  const time = new Intl.DateTimeFormat(locale === "kk" ? "kk-KZ" : "ru-RU", {
    timeZone: "Asia/Almaty",
    dateStyle: "short",
    timeStyle: "short",
  });

  const typeLabel = (value: string) =>
    value === "post"
      ? t("Жазба", "Публикация")
      : value === "comment"
        ? t("Пікір", "Комментарий")
        : value === "message"
          ? t("Хабар", "Сообщение")
          : value;

  const statusLabel = (value: string) =>
    value === "open"
      ? t("Ашық", "Открыта")
      : value === "under_review"
        ? t("Қаралуда", "На рассмотрении")
        : value === "resolved"
          ? t("Шешілді", "Решена")
          : value === "dismissed"
            ? t("Қабылданбады", "Отклонена")
            : value;

  const categoryLabel = (value: string) =>
    value === "content"
      ? t("Контент", "Контент")
      : value === "spam"
        ? t("Спам", "Спам")
        : value === "harassment"
          ? t("Қудалау / қорлау", "Домогательства / оскорбления")
          : value === "threats"
            ? t("Қауіп төндіру", "Угрозы")
            : value === "scam"
              ? t("Алаяқтық", "Мошенничество")
              : value === "other"
                ? t("Басқа", "Другое")
                : value;

  const outcomeLabel = (value: string) =>
    value === "claimed"
      ? t("Қарауға алынды", "Взята в работу")
      : value === "hide"
        ? t("Жасырылды", "Скрыто")
        : value === "dismiss"
          ? t("Қабылданбады", "Отклонено")
          : value === "warn"
            ? t("Ескерту", "Предупреждение")
            : value === "uphold"
              ? t("Расталды", "Подтверждено")
              : value;

  const queueQuery = new URLSearchParams({ type, status, category });
  if (historyPage > 1) queueQuery.set("historyPage", String(historyPage));
  const queuePath = `/moderation?${queueQuery.toString()}&page=`;

  const historyQuery = new URLSearchParams({ type, status, category });
  if (page > 1) historyQuery.set("page", String(page));
  const historyPath = `/moderation?${historyQuery.toString()}&historyPage=`;

  return (
    <Shell>
      <h1>{t("Модерация", "Модерация")}</h1>
      <Notice error={params.error} message={params.message} />

      <form
        method="get"
        action="/moderation"
        className="form-panel moderation-filters"
        aria-label={t("Шағымдар сүзгісі", "Фильтры очереди")}
      >
        <label>
          {t("Түрі", "Тип")}
          <select name="type" defaultValue={type}>
            <option value="all">{t("Барлығы", "Все")}</option>
            <option value="post">{t("Жазбалар", "Публикации")}</option>
            <option value="comment">{t("Пікірлер", "Комментарии")}</option>
            <option value="message">{t("Жеке хабарлар", "Сообщения")}</option>
          </select>
        </label>
        <label>
          {t("Мәртебе", "Статус")}
          <select name="status" defaultValue={status}>
            <option value="open">{t("Ашық", "Открытые")}</option>
            <option value="under_review">
              {t("Қаралуда", "На рассмотрении")}
            </option>
            <option value="resolved">{t("Шешілген", "Решённые")}</option>
            <option value="dismissed">{t("Қабылданбаған", "Отклонённые")}</option>
            <option value="all">{t("Барлығы", "Все")}</option>
          </select>
        </label>
        <label>
          {t("Санат", "Категория")}
          <select name="category" defaultValue={category}>
            <option value="all">{t("Барлығы", "Все")}</option>
            <option value="spam">{t("Спам", "Спам")}</option>
            <option value="harassment">
              {t("Қудалау / қорлау", "Домогательства / оскорбления")}
            </option>
            <option value="threats">{t("Қауіп төндіру", "Угрозы")}</option>
            <option value="scam">{t("Алаяқтық", "Мошенничество")}</option>
            <option value="other">{t("Басқа", "Другое")}</option>
          </select>
        </label>
        <div className="moderation-filter-actions">
          <button className="primary">
            {t("Сүзгіні қолдану", "Применить фильтр")}
          </button>
          <Link className="all-link" href="/moderation">
            {t("Қалпына келтіру", "Сбросить")}
          </Link>
        </div>
      </form>

      <section aria-labelledby="moderation-queue-heading">
        <h2 id="moderation-queue-heading">
          {t("Шағымдар кезегі", "Очередь жалоб")} ({queue.items.length})
        </h2>
        {queue.items.length ? (
          queue.items.map((item) => (
            <article
              className="post moderation-card"
              key={`${item.report_type}-${item.id}`}
            >
              <div className="moderation-badges">
                <span className="badge badge-type">
                  {typeLabel(item.report_type)}
                </span>
                <span className={`badge badge-status badge-${item.status}`}>
                  {statusLabel(item.status)}
                </span>
                <span className="badge badge-category">
                  {categoryLabel(item.category)}
                </span>
              </div>

              <div className="moderation-meta">
                <time dateTime={item.created_at}>
                  {time.format(new Date(item.created_at))}
                </time>
                {item.reporter_name && (
                  <span>
                    {t("Шағымданушы", "Заявитель")}: {item.reporter_name}
                  </span>
                )}
                {item.report_type === "message" && item.reported_user_name && (
                  <span>
                    {t("Шағымдалған тұрғын", "Жалоба на")}:{" "}
                    {item.reported_user_name}
                  </span>
                )}
                {item.reviewer_name && (
                  <span>
                    {t("Модератор", "Модератор")}: {item.reviewer_name}
                  </span>
                )}
              </div>

              {item.report_type === "message" ? (
                <>
                  {item.reason && (
                    <p className="moderation-reason">{item.reason}</p>
                  )}
                  <details className="moderation-evidence">
                    <summary>
                      {t(
                        "Жіберілген дәлелді көрсету",
                        "Показать отправленное доказательство",
                      )}
                    </summary>
                    <blockquote className="moderation-excerpt">
                      {item.evidence_excerpt}
                    </blockquote>
                    {item.evidence_created_at && (
                      <small>
                        {t("Хабар уақыты", "Время сообщения")}:{" "}
                        <time dateTime={item.evidence_created_at}>
                          {time.format(new Date(item.evidence_created_at))}
                        </time>
                      </small>
                    )}
                  </details>

                  {item.status === "open" && (
                    <form
                      action={claimMessageCase}
                      className="moderation-inline-action"
                    >
                      <input type="hidden" name="report" value={item.id} />
                      <Submit>{t("Қарауға алу", "Взять в работу")}</Submit>
                    </form>
                  )}

                  {item.status === "open" ||
                  (item.status === "under_review" &&
                    item.reviewer_id === user.id) ? (
                    <form
                      action={resolveMessageCase}
                      className="moderation-resolve-form"
                    >
                      <input type="hidden" name="report" value={item.id} />
                      <label>
                        {t("Қорытынды", "Решение")}
                        <select name="outcome" required defaultValue="uphold">
                          <option value="uphold">
                            {t("Бұзушылықты растау", "Подтвердить нарушение")}
                          </option>
                          <option value="warn">
                            {t("Ескерту беру", "Предупредить")}
                          </option>
                          <option value="dismiss">
                            {t("Шағымды қабылдамау", "Отклонить жалобу")}
                          </option>
                        </select>
                      </label>
                      <label>
                        {t(
                          "Шешім негіздемесі (5–500 таңба)",
                          "Обоснование решения (5–500 символов)",
                        )}
                        <textarea
                          name="reason"
                          minLength={5}
                          maxLength={500}
                          rows={2}
                          required
                        />
                      </label>
                      <Submit>
                        {t("Шешімді сақтау", "Сохранить решение")}
                      </Submit>
                    </form>
                  ) : item.status === "under_review" ? (
                    <p className="muted-label">
                      {t(
                        "Басқа модератор қарап жатыр",
                        "На рассмотрении у другого модератора",
                      )}
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="moderation-reason">{item.reason}</p>
                  <p className="moderation-ref">
                    {item.post_id}
                    {item.comment_id ? " / " + item.comment_id : ""}
                  </p>
                  {item.status === "open" && (
                    <form
                      action={resolveContentCase}
                      className="moderation-resolve-form"
                    >
                      <input type="hidden" name="report" value={item.id} />
                      <label>
                        {t("Шешім", "Решение")}
                        <select name="decision">
                          <option value="hide">
                            {item.comment_id
                              ? t("Пікірді жасыру", "Скрыть комментарий")
                              : t("Жазбаны жасыру", "Скрыть публикацию")}
                          </option>
                          <option value="dismiss">
                            {t("Шағымды қабылдамау", "Отклонить жалобу")}
                          </option>
                        </select>
                      </label>
                      <label>
                        {t(
                          "Түсініктеме (міндетті емес)",
                          "Комментарий (необязательно)",
                        )}
                        <input name="reason" maxLength={500} />
                      </label>
                      <Submit>{t("Қолдану", "Применить")}</Submit>
                    </form>
                  )}
                </>
              )}
            </article>
          ))
        ) : (
          <p className="empty">{t("Шағымдар жоқ", "Жалоб нет")}</p>
        )}
        <Pagination page={page} more={queue.more} path={queuePath} />
      </section>

      <section
        className="moderation-history-section"
        aria-labelledby="moderation-history-heading"
      >
        <h2 id="moderation-history-heading">
          {t("Шешімдер тарихы", "История решений модерации")}
        </h2>
        {!service.repo.supportsModerationHistory ? (
          <p className="empty">
            {t(
              "Шешімдер тарихы бұл ортада қолжетімсіз.",
              "История решений модерации недоступна в этой среде.",
            )}
          </p>
        ) : history.items.length ? (
          <ol className="moderation-history">
            {history.items.map((entry) => (
              <li key={entry.id} className="history-entry">
                <div className="moderation-badges">
                  <span className="badge badge-type">
                    {typeLabel(entry.report_type)}
                  </span>
                  <span className="badge badge-outcome">
                    {outcomeLabel(entry.outcome)}
                  </span>
                  <span className="badge badge-transition">
                    {statusLabel(entry.from_status)} →{" "}
                    {statusLabel(entry.to_status)}
                  </span>
                </div>
                <p className="history-reason">{entry.reason}</p>
                <div className="moderation-meta">
                  <span>
                    ID: <code>{entry.report_id}</code>
                  </span>
                  {entry.reviewer_name && (
                    <span>
                      {t("Модератор", "Модератор")}: {entry.reviewer_name}
                    </span>
                  )}
                  <time dateTime={entry.created_at}>
                    {time.format(new Date(entry.created_at))}
                  </time>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty">
            {t(
              "Шешімдер тарихы әзірге бос.",
              "История решений пока пуста.",
            )}
          </p>
        )}
        {(history.more || historyPage > 1) && (
          <Pagination
            page={historyPage}
            more={history.more}
            path={historyPath}
          />
        )}
      </section>
    </Shell>
  );
}
