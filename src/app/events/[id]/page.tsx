import Link from "next/link";
import { notFound } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { AccessError } from "@/lib/appwrite/policy";
import { translator } from "@/lib/locale";
import { eventCategoryLabel, formatAlmatyDateTime } from "@/lib/events";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { ProfileLink } from "@/components/backend/profile-identity";
import { Submit } from "@/components/backend/submit";
import { EventForm } from "@/components/backend/event-form";
import {
  cancelEventAction,
  joinEventAction,
  leaveEventAction,
  updateEventAction,
} from "@/app/event-actions";

export default async function EventDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  if (!service.repo.supportsEvents) notFound();
  const { locale, t } = await translator();
  const { id } = await params;
  const query = await searchParams;

  let ev;
  try {
    ev = await service.event(id);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    return (
      <Shell>
        <Link href="/events" className="event-back-link">
          ← {t("Оқиғаларға оралу", "Ко всем событиям")}
        </Link>
        <p role="alert">
          {t(
            "Оқиғаны жүктеу мүмкін болмады.",
            "Не удалось загрузить событие.",
          )}
        </p>
        <a className="primary" href={"/events/" + id}>
          {t("Қайталау", "Повторить")}
        </a>
      </Shell>
    );
  }

  return (
    <Shell>
      <Link href="/events" className="event-back-link">
        ← {t("Оқиғаларға оралу", "Ко всем событиям")}
      </Link>
      <Notice error={query.error} message={query.message} />

      <article className="event-detail">
        {ev.coverUrl && (
          <div className="event-detail-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ev.coverUrl} alt={ev.title} loading="eager" />
          </div>
        )}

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
          {ev.isFull && ev.status === "scheduled" && (
            <span className="event-badge event-badge-full">
              {t("Орын жоқ", "Мест нет")}
            </span>
          )}
        </div>

        <h1>{ev.title}</h1>

        <dl className="event-detail-meta">
          <div>
            <dt>{t("Басталуы", "Начало")}</dt>
            <dd>{formatAlmatyDateTime(ev.starts_at)} (UTC+5)</dd>
          </div>
          <div>
            <dt>{t("Аяқталуы", "Окончание")}</dt>
            <dd>{formatAlmatyDateTime(ev.ends_at)} (UTC+5)</dd>
          </div>
          <div>
            <dt>{t("Өтетін орын", "Площадка")}</dt>
            <dd>{ev.venue}</dd>
          </div>
          <div>
            <dt>{t("Мекенжай", "Адрес")}</dt>
            <dd>{ev.location}</dd>
          </div>
          <div>
            <dt>{t("Ұйымдастырушы", "Организатор")}</dt>
            <dd>
              <ProfileLink
                uid={ev.organizer.id}
                name={ev.organizer.display_name || t("Тұрғын", "Житель")}
              />
            </dd>
          </div>
          <div>
            <dt>{t("Қатысушылар", "Участники")}</dt>
            <dd>
              {ev.capacity !== null
                ? `${ev.attendeeCount} / ${ev.capacity}`
                : String(ev.attendeeCount)}
            </dd>
          </div>
        </dl>

        <section className="event-detail-description">
          <h2>{t("Сипаттама", "Описание")}</h2>
          <p>{ev.description}</p>
        </section>

        <div className="event-actions">
          {ev.joined ? (
            <form action={leaveEventAction}>
              <input type="hidden" name="event" value={ev.id} />
              <Submit pendingLabel={t("Бас тартылуда…", "Отменяем…")}>
                {t("Қатысудан бас тарту", "Отменить участие")}
              </Submit>
            </form>
          ) : ev.canJoin ? (
            <form action={joinEventAction}>
              <input type="hidden" name="event" value={ev.id} />
              <Submit pendingLabel={t("Жазылуда…", "Записываем…")}>
                {t("Қатысу", "Участвовать")}
              </Submit>
            </form>
          ) : ev.isFull && ev.status === "scheduled" ? (
            <p role="status" className="event-status-note">
              {t("Орын жоқ", "Мест нет")}
            </p>
          ) : ev.status === "cancelled" ? (
            <p role="status" className="event-status-note">
              {t("Оқиғадан бас тартылды", "Событие отменено")}
            </p>
          ) : ev.status === "hidden" ? (
            <p role="status" className="event-status-note">
              {t("Оқиға жасырылған", "Событие скрыто")}
            </p>
          ) : null}
        </div>

        {ev.isOrganizer && ev.status === "scheduled" && (
          <section
            className="event-organizer-panel"
            aria-label={t(
              "Ұйымдастырушы әрекеттері",
              "Действия организатора",
            )}
          >
            <details className="event-edit-details">
              <summary>
                {t("Оқиғаны өзгерту", "Редактировать событие")}
              </summary>
              <EventForm
                mode="edit"
                locale={locale}
                action={updateEventAction}
                event={ev}
              />
            </details>
            <form action={cancelEventAction} className="event-cancel-form">
              <input type="hidden" name="event" value={ev.id} />
              <Submit pendingLabel={t("Болдырылуда…", "Отменяем…")}>
                {t("Оқиғаны болдырмау", "Отменить событие")}
              </Submit>
            </form>
          </section>
        )}
      </article>
    </Shell>
  );
}
