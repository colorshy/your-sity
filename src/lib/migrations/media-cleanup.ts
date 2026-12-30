import { draftLifetimeMs } from "../appwrite/media-limits";

export function isProtectedEventCover(eventStatus: string | null) {
  return eventStatus === "scheduled" || eventStatus === "cancelled";
}

export function eventCoverCleanupCandidate(
  eventStatus: string | null,
  createdAt: string,
  now: number,
) {
  if (isProtectedEventCover(eventStatus)) return false;
  if (eventStatus === "hidden") return true;
  return (
    eventStatus === null &&
    Number.isFinite(Date.parse(createdAt)) &&
    Date.parse(createdAt) < now - draftLifetimeMs
  );
}

export function cleanupCandidate(
  postStatus: string | null,
  createdAt: string,
  now: number,
  protectedByEvent = false,
) {
  if (protectedByEvent) return false;
  if (postStatus === "deleted" || postStatus === "hidden") return true;
  return (
    postStatus === null &&
    Number.isFinite(Date.parse(createdAt)) &&
    Date.parse(createdAt) < now - draftLifetimeMs
  );
}
