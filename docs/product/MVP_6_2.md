# MVP 6.2 — City Events

Local implementation baseline on `feat/mvp-5-social-feed`, descending from MVP 6.1 (`49b3d7c38d2f354f7068422955d500c2b7e0e1e9`). No cloud migration, deployment, push or Production change has been performed.

## 1. Ownership and authorization

- Only an authenticated, onboarded resident of the same city (`shymkent`) can browse `/events`, view event details, create events, or join events.
- `organizer_id` and `city_id` are always derived on the server from the verified session and resident profile. Client-supplied organizer or city values are ignored.
- Editing and cancelling are restricted strictly to the event organizer (`owner(actor.id, event.organizer_id)`). Non-organizers and cross-city residents are rejected with `AccessError`.
- Event cover uploads reuse the existing private `your-city-post-media` bucket with deterministic per-owner IDs (`eventCoverFileId(ownerId, draftId)`) and server-side image validation (`validateImage()` for JPEG, PNG and WebP up to 5 MiB). Cover downloads go through `GET /api/events/cover/[id]`, which rechecks event visibility (`private, no-store`, `nosniff`).

## 2. Visibility and privacy

- `tab=upcoming` displays only `scheduled`, non-expired (`ends_at > now`) events within the viewer's city, excluding organizers who are muted or bilaterally blocked.
- `tab=mine` displays events where the viewer is either the organizer or a `"going"` attendee (including recently cancelled events so attendees can see cancellation status).
- `hidden` events are inaccessible to ordinary residents and visible only to the organizer or server-configured moderators.
- Public organizer projections expose only `id` and `display_name` (never city, locale, email or account metadata).
- Blocking or muting an organizer hides their events from discovery and detail views while still allowing existing attendees to call `leaveEvent()`.

## 3. Participation, capacity and notifications

- Eight bilingual (RU/KK) categories: `sports`, `music`, `education`, `business`, `culture`, `community`, `entertainment`, `other`.
- Dates are entered and displayed deterministically in `Asia/Almaty` (UTC+5) and stored as ISO UTC strings (`ends_at > starts_at`, maximum duration 14 days, `ends_at > now`).
- Optional integer capacity (`1..10000`, or `null` for unlimited). Lowering capacity below the current `"going"` attendee count is rejected.
- `joinEvent()` executes inside `messageTransaction()` with `fenceParticipants([organizer_id])`, retrying HTTP 409 conflicts so concurrent last-seat joins cannot exceed capacity.
- `leaveEvent()` is idempotent and permitted even if an event was cancelled or its organizer was blocked.
- `updateEvent()` and `cancelEvent()` notify all `"going"` attendees (excluding the organizer) through the existing server-private `notifications` table using `event_updated` and `event_cancelled` kinds. Notifications are validated against `city_events` at read time and link directly to `/events/[id]`.

## 4. Moderation requirements (before hosted beta)

- `city_events.status` already includes `"hidden"` for future moderator hide/restore actions.
- Event reporting (e.g., spam, misleading venue, unsafe gathering) and an event moderation queue should be added in MVP 6.3 before opening event creation to real residents.
- Safety & Operations should define organizer guidelines, prohibited event categories, response SLAs, and abuse reporting contacts.

## 5. Known limitations and product notes

- Discovery uses the existing bounded repository scan (`allRows`, 1,000-row safety limit), followed by server-side filtering and 20-per-page pagination. Large-scale launches should add indexed date/search queries.
- Cover images are currently stored in `your-city-post-media` with deterministic IDs; before hosted release, extend orphan media cleanup (`media-cleanup.ts`) to distinguish event covers from post attachments so cleanup jobs never discard active event covers.
- No waitlist, recurring events, ticket payments, RSVP approval flow, or calendar `.ics` export is included in MVP 6.2.
- Before applying the isolated Appwrite migration, update `scripts/isolated-bootstrap.ts` CLI runner to also create/verify `your-city-message-files` (from MVP 6.1).
