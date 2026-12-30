"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireResident } from "@/lib/auth";
import { AccessError, validId } from "@/lib/appwrite/policy";
import type { EventInput } from "@/lib/appwrite/service";
import { parseAlmatyDateTimeLocal } from "@/lib/events";
import { guardAction } from "@/lib/operations/abuse";

const value = (f: FormData, key: string) => String(f.get(key) ?? "");

function parseEventDateTime(raw: string): string {
  const trimmed = raw.trim();
  const almaty = parseAlmatyDateTimeLocal(trimmed);
  if (almaty) return almaty;
  if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return "";
}

function parseEventForm(form: FormData): EventInput {
  const rawCapacity = value(form, "capacity").trim();
  const capacity = !rawCapacity
    ? null
    : /^\d+$/.test(rawCapacity)
      ? Number(rawCapacity)
      : Number.NaN;
  const coverDraft = value(form, "cover_draft").trim();
  const coverMime = value(form, "cover_mime").trim();
  return {
    title: value(form, "title"),
    description: value(form, "description"),
    category: value(form, "category"),
    starts_at: parseEventDateTime(value(form, "starts_at")),
    ends_at: parseEventDateTime(value(form, "ends_at")),
    location: value(form, "location"),
    venue: value(form, "venue"),
    capacity,
    ...(coverDraft ? { cover_draft: coverDraft } : {}),
    ...(coverMime ? { cover_mime: coverMime } : {}),
  };
}

export async function createEventAction(form: FormData) {
  await guardAction("write", (code) => "/events/create?error=" + code);
  const { service } = await requireResident();
  let createdId = "";
  try {
    const created = await service.createEvent(parseEventForm(form));
    createdId = created.id;
  } catch (error) {
    redirect(
      "/events/create?error=" +
        (error instanceof AccessError && error.message === "Invalid input"
          ? "invalid"
          : "save"),
    );
  }
  revalidatePath("/events");
  revalidatePath("/events/" + createdId);
  redirect("/events/" + createdId + "?message=event_created");
}

export async function updateEventAction(form: FormData) {
  const eventId = value(form, "event");
  if (!validId(eventId)) redirect("/events");
  await guardAction(
    "write",
    (code) => "/events/" + eventId + "?error=" + code,
  );
  const { service } = await requireResident();
  try {
    await service.updateEvent(eventId, parseEventForm(form));
  } catch (error) {
    if (
      error instanceof AccessError &&
      error.message === "Event capacity below attendee count"
    )
      redirect("/events/" + eventId + "?error=event_full");
    if (error instanceof AccessError && error.message === "Invalid input")
      redirect("/events/" + eventId + "?error=invalid");
    redirect("/events/" + eventId + "?error=save");
  }
  revalidatePath("/events");
  revalidatePath("/events/" + eventId);
  revalidatePath("/notifications");
  redirect("/events/" + eventId + "?message=event_updated");
}

export async function cancelEventAction(form: FormData) {
  const eventId = value(form, "event");
  if (!validId(eventId)) redirect("/events");
  await guardAction(
    "write",
    (code) => "/events/" + eventId + "?error=" + code,
  );
  const { service } = await requireResident();
  try {
    await service.cancelEvent(eventId);
  } catch {
    redirect("/events/" + eventId + "?error=save");
  }
  revalidatePath("/events");
  revalidatePath("/events/" + eventId);
  revalidatePath("/notifications");
  redirect("/events/" + eventId + "?message=event_cancelled");
}

export async function joinEventAction(form: FormData) {
  const eventId = value(form, "event");
  if (!validId(eventId)) redirect("/events");
  await guardAction(
    "write",
    (code) => "/events/" + eventId + "?error=" + code,
  );
  const { service } = await requireResident();
  try {
    await service.joinEvent(eventId);
  } catch (error) {
    if (
      error instanceof AccessError &&
      error.message === "Event capacity reached"
    )
      redirect("/events/" + eventId + "?error=event_full");
    redirect("/events/" + eventId + "?error=save");
  }
  revalidatePath("/events");
  revalidatePath("/events/" + eventId);
  redirect("/events/" + eventId + "?message=event_joined");
}

export async function leaveEventAction(form: FormData) {
  const eventId = value(form, "event");
  if (!validId(eventId)) redirect("/events");
  await guardAction(
    "write",
    (code) => "/events/" + eventId + "?error=" + code,
  );
  const { service } = await requireResident();
  try {
    await service.leaveEvent(eventId);
  } catch {
    redirect("/events/" + eventId + "?error=save");
  }
  revalidatePath("/events");
  revalidatePath("/events/" + eventId);
  redirect("/events/" + eventId + "?message=event_left");
}
