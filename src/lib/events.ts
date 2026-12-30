export const EVENT_CATEGORIES = [
  "sports",
  "music",
  "education",
  "business",
  "culture",
  "community",
  "entertainment",
  "other",
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const EVENT_STATUSES = ["scheduled", "cancelled", "hidden"] as const;

export type EventStatus = (typeof EVENT_STATUSES)[number];

export type EventDateFilter = "all" | "today" | "week" | "month";

export function isEventCategory(v: string): v is EventCategory {
  return (EVENT_CATEGORIES as readonly string[]).includes(v);
}

export function isEventDateFilter(v: string): v is EventDateFilter {
  return v === "all" || v === "today" || v === "week" || v === "month";
}

export const EVENT_CATEGORY_LABELS: Record<
  EventCategory,
  { kk: string; ru: string }
> = {
  sports: { kk: "Спорт", ru: "Спорт" },
  music: { kk: "Музыка", ru: "Музыка" },
  education: { kk: "Білім", ru: "Образование" },
  business: { kk: "Бизнес", ru: "Бизнес" },
  culture: { kk: "Мәдениет", ru: "Культура" },
  community: { kk: "Қауымдастық", ru: "Сообщество" },
  entertainment: { kk: "Ойын-сауық", ru: "Развлечения" },
  other: { kk: "Басқа", ru: "Другое" },
};

export function eventCategoryLabel(cat: string, locale: string): string {
  const entry = isEventCategory(cat)
    ? EVENT_CATEGORY_LABELS[cat]
    : EVENT_CATEGORY_LABELS.other;
  return locale === "kk" ? entry.kk : entry.ru;
}

const ALMATY_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function almatyParts(ms: number) {
  const d = new Date(ms + ALMATY_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

export function formatAlmatyDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const p = almatyParts(ms);
  return `${pad2(p.day)}.${pad2(p.month)}.${p.year}, ${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function toAlmatyDateTimeLocal(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const p = almatyParts(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function parseAlmatyDateTimeLocal(value: string): string | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  )
    return null;
  const shiftedMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const check = new Date(shiftedMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  )
    return null;
  return new Date(shiftedMs - ALMATY_OFFSET_MS).toISOString();
}

export function eventDateRange(
  filter: EventDateFilter,
  nowMs = Date.now(),
): { startMs: number; endMs: number } | null {
  if (filter === "all") return null;
  const p = almatyParts(nowMs);
  const startOfTodayMs =
    Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0, 0) - ALMATY_OFFSET_MS;
  if (filter === "today") {
    return {
      startMs: startOfTodayMs,
      endMs: startOfTodayMs + DAY_MS - 1,
    };
  }
  if (filter === "week") {
    return {
      startMs: nowMs,
      endMs: startOfTodayMs + 8 * DAY_MS - 1,
    };
  }
  return {
    startMs: nowMs,
    endMs: startOfTodayMs + 31 * DAY_MS - 1,
  };
}
