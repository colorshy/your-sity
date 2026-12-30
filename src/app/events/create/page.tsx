import Link from "next/link";
import { notFound } from "next/navigation";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Shell, Configuration, Notice } from "@/components/backend/shell";
import { EventForm } from "@/components/backend/event-form";
import { createEventAction } from "@/app/event-actions";

export default async function CreateEventPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  if (!service.repo.supportsEvents) notFound();
  const { locale, t } = await translator();
  const params = await searchParams;

  return (
    <Shell>
      <Link href="/events" className="event-back-link">
        ← {t("Оқиғаларға оралу", "Ко всем событиям")}
      </Link>
      <h1>{t("Жаңа оқиға", "Новое событие")}</h1>
      <Notice error={params.error} message={params.message} />
      <EventForm
        mode="create"
        locale={locale}
        action={createEventAction}
      />
    </Shell>
  );
}
