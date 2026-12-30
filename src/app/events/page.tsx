import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, MapPin, UserRound, Users } from "lucide-react";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import {
  EVENT_CATEGORIES,
  eventCategoryLabel,
  formatAlmatyDateTime,
  isEventCategory,
  isEventDateFilter,
  type EventDateFilter,
} from "@/lib/events";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { Pagination, pageNumber } from "@/components/backend/pagination";

const singleParam = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string | string[];
    q?: string | string[];
    category?: string | string[];
    date?: string | string[];
    page?: string | string[];
    error?: string | string[];
    message?: string | string[];
  }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  if (!service.repo.supportsEvents) notFound();
  const { locale, t } = await translator();
  const params = await searchParams;

  const tab = singleParam(params.tab) === "mine" ? "mine" : "upcoming";
  const invalidQuery =
    Array.isArray(params.q) ||
    (typeof params.q === "string" && params.q.trim().length > 80);
  const query = invalidQuery ? "" : (singleParam(params.q)?.trim() ?? "");
  const rawCategory = singleParam(params.category) ?? "all";
  const category = isEventCategory(rawCategory) ? rawCategory : "all";
  const rawDate = singleParam(params.date) ?? "all";
  const date: EventDateFilter = isEventDateFilter(rawDate) ? rawDate : "all";
  const page = pageNumber(singleParam(params.page));
  const error = singleParam(params.error);
  const message = singleParam(params.message);

  const pagerQuery = new URLSearchParams();
  if (tab === "mine") pagerQuery.set("tab", "mine");
  if (query) pagerQuery.set("q", query);
  if (category !== "all") pagerQuery.set("category", category);
  if (date !== "all") pagerQuery.set("date", date);
  const pagerPath =
    "/events?" + (pagerQuery.toString() ? pagerQuery.toString() + "&" : "") + "page=";

  const resetHref = tab === "mine" ? "/events?tab=mine" : "/events";

  let result: Awaited<ReturnType<typeof service.events>> | null = null;
  let loadFailed = false;
  if (!invalidQuery) {
    try {
      result = await service.events({ q: query, category, date, tab, page });
    } catch {
      loadFailed = true;
    }
  }

  return (
    <Shell>
      <header className="events-header">
        <h1>{t("Қала оқиғалары", "События города")}</h1>
        <Link href="/events/create" className="primary events-create-link">
          {t("Оқиға жасау", "Создать событие")}
        </Link>
      </header>

      <nav
        className="events-tabs"
        aria-label={t("Оқиға бөлімдері", "Разделы событий")}
      >
        <Link
          href="/events"
          aria-current={tab === "upcoming" ? "page" : undefined}
        >
          {t("Алдағы", "Предстоящие")}
        </Link>
        <Link
          href="/events?tab=mine"
          aria-current={tab === "mine" ? "page" : undefined}
        >
          {t("Менің оқиғаларым", "Мои события")}
        </Link>
      </nav>

      <form action="/events" method="get" className="events-filters">
        {tab === "mine" && <input type="hidden" name="tab" value="mine" />}
        <label className="events-filter-search">
          {t("Іздеу", "Поиск")}
          <input
            type="search"
            name="q"
            maxLength={80}
            defaultValue={query}
            placeholder={t(
              "Атауы, орны немесе сипаттамасы",
              "Название, место или описание",
            )}
          />
        </label>
        <label>
          {t("Санат", "Категория")}
          <select name="category" defaultValue={category}>
            <option value="all">{t("Барлық санаттар", "Все категории")}</option>
            {EVENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {eventCategoryLabel(cat, locale)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Күні", "Дата")}
          <select name="date" defaultValue={date}>
            <option value="all">{t("Кез келген уақыт", "Любая дата")}</option>
            <option value="today">{t("Бүгін", "Сегодня")}</option>
            <option value="week">{t("Осы аптада", "На этой неделе")}</option>
            <option value="month">{t("Осы айда", "В этом месяце")}</option>
          </select>
        </label>
        <div className="events-filter-actions">
          <button type="submit" className="primary">
            {t("Іздеу", "Найти")}
          </button>
          <Link href={resetHref} className="join events-reset-link">
            {t("Тазарту", "Сбросить")}
          </Link>
        </div>
      </form>

      <Notice error={error} message={message} />

      {invalidQuery && (
        <p role="alert">
          {t(
            "Іздеу сұрауы 80 таңбадан аспауы керек.",
            "Поисковый запрос не должен превышать 80 символов.",
          )}
        </p>
      )}

      {loadFailed && (
        <section className="empty">
          <p role="alert">
            {t(
              "Оқиғаларды жүктеу мүмкін болмады.",
              "Не удалось загрузить события.",
            )}
          </p>
          <Link className="primary" href={pagerPath + page}>
            {t("Қайталау", "Повторить")}
          </Link>
        </section>
      )}

      {result && result.items.length > 0 && (
        <ul className="events-grid">
          {result.items.map((ev) => (
            <li key={ev.id} className="event-card">
              <Link
                href={"/events/" + ev.id}
                className="event-cover"
                tabIndex={-1}
                aria-hidden="true"
              >
                {ev.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ev.coverUrl} alt="" loading="lazy" />
                ) : (
                  <span className="event-cover-placeholder">
                    <Calendar size={32} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                )}
              </Link>
              <div className="event-card-body">
                <div className="event-badges">
                  <span className="event-badge">
                    {eventCategoryLabel(ev.category, locale)}
                  </span>
                  {ev.status === "cancelled" && (
                    <span className="event-badge event-badge-cancelled">
                      {t("Бас тартылды", "Отменено")}
                    </span>
                  )}
                  {ev.status === "hidden" && (
                    <span className="event-badge event-badge-hidden">
                      {t("Жасырылған", "Скрыто")}
                    </span>
                  )}
                  {ev.joined && (
                    <span className="event-badge event-badge-joined">
                      {t("Қатысасыз", "Вы идёте")}
                    </span>
                  )}
                  {ev.isOrganizer && (
                    <span className="event-badge event-badge-organizer">
                      {t("Ұйымдастырушы", "Организатор")}
                    </span>
                  )}
                  {ev.isFull && !ev.joined && ev.status === "scheduled" && (
                    <span className="event-badge event-badge-full">
                      {t("Орын жоқ", "Мест нет")}
                    </span>
                  )}
                </div>

                <h2 className="event-card-title">
                  <Link href={"/events/" + ev.id}>{ev.title}</Link>
                </h2>

                <ul className="event-meta">
                  <li>
                    <Calendar size={15} aria-hidden="true" />
                    <span>
                      {formatAlmatyDateTime(ev.starts_at)} –{" "}
                      {formatAlmatyDateTime(ev.ends_at)}
                    </span>
                  </li>
                  <li>
                    <MapPin size={15} aria-hidden="true" />
                    <span>
                      {ev.venue}, {ev.location}
                    </span>
                  </li>
                  <li>
                    <UserRound size={15} aria-hidden="true" />
                    <span>{ev.organizerName || t("Тұрғын", "Житель")}</span>
                  </li>
                  <li>
                    <Users size={15} aria-hidden="true" />
                    <span>
                      {ev.capacity !== null
                        ? `${ev.attendeeCount} / ${ev.capacity}`
                        : String(ev.attendeeCount)}
                    </span>
                  </li>
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}

      {result && result.items.length === 0 && (
        <section className="empty events-empty">
          <p>
            {tab === "mine"
              ? t(
                  "Сізде әзірге қатысатын немесе ұйымдастырған оқиғалар жоқ.",
                  "У вас пока нет событий, в которых вы участвуете или которые организовали.",
                )
              : query || category !== "all" || date !== "all"
                ? t(
                    "Сүзгілерге сәйкес оқиғалар табылмады.",
                    "По выбранным фильтрам события не найдены.",
                  )
                : t(
                    "Әзірге алдағы қала оқиғалары жоқ.",
                    "Пока нет предстоящих событий города.",
                  )}
          </p>
          <Link
            href={tab === "mine" ? "/events" : "/events/create"}
            className="primary"
          >
            {tab === "mine"
              ? t("Барлық оқиғаларды көру", "Посмотреть все события")
              : t("Оқиға жасау", "Создать событие")}
          </Link>
        </section>
      )}

      {result && (
        <Pagination page={page} more={result.more} path={pagerPath} />
      )}
    </Shell>
  );
}
