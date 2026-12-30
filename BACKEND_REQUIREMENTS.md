# Appwrite handoff for the connected ChatGPT backend operator

## MVP 5.2 isolated lab (supersedes the historical photo-unavailable section below)

The application now has server-mediated private image upload and repost rows in source. Hosted behavior remains unverified. Do not change the shared `your-city` project, its Frankfurt data or its existing eleven tables for this isolated lab. The connected operator reports that a separate Frankfurt project `6ab4b121002386b3d769` is already provisioned with all 13 tables, the private media bucket and eight synthetic catalog rows, with zero users and personal posts. Do not recreate these resources or copy real users, profiles, posts, email addresses, sessions or rows. Appwrite project environments are unavailable on the current plan (`403 billing_plan_not_allowed`).

For this already-provisioned lab, run only the read-only `npm run mvp5:bootstrap` when credentials are available; require `operations: []` and investigate any difference without applying it. The pinned contract for `your_city_db` has eleven base tables, `post_reposts`, `post_media`, eight synthetic catalog rows and `your-city-post-media`. Table grants: `cities` and `communities` have only `read("any")`; every other table has `[]`; all use `rowSecurity=false`, `enabled=true`. The bucket uses `permissions=[]`, `fileSecurity=true`, `enabled=true`, maximum 5 MiB **per file**, extensions jpg/png/webp, antivirus and metadata stripping. Column/index definitions and seed values are pinned in [isolated-bootstrap.ts](src/lib/migrations/isolated-bootstrap.ts). Incompatible metadata or unavailable provider features stop the run; never relax grants or bucket protections.

The existing shared project still requires a separate approved backup/restore and additive migration procedure. Runtime Preview credentials for the lab need `sessions.write`, `tables.read`, `rows.read`, `rows.write`, `buckets.read`, `files.read`, `files.write`; migration credentials additionally need database/table/bucket creation and read plus row creation/read. Confirm exact available Appwrite scope names in the connected Console. Vercel Preview binds the isolated runtime key, `APPWRITE_TARGET=isolated` and isolated project ID only to `feat/mvp-5-social-feed`, retains SSO and Firewall, and never changes Production. See [MVP_52_ISOLATED_RELEASE.md](docs/product/MVP_52_ISOLATED_RELEASE.md) for the operational sequence and live acceptance gate.

This document specifies the application's exact contract. Codex has not inspected or modified the live schema. The founder confirms the resources exist. Reuse them; do not recreate the project/database/tables, generate alternate IDs, replace existing rows, or delete data to satisfy this contract. Do not ask the founder to perform routine backend administration.

## Fixed resources

Endpoint `https://fra.cloud.appwrite.io/v1`, project `your-city`, database `your_city_db`.
Tables: cities, profiles, communities, community_memberships, posts, comments, reports.
Preserve city row `$id=shymkent` and community rows `$id` in drivers, discounts, city-news, students, neighborhoods, events, marketplace. Their community city reference must resolve to shymkent.

## 1. Inspect before changing

Through the connected Appwrite tools read every table's enabled flag, rowSecurity, permissions, columns (including status, required/default/array/format/enum/size), indexes and existing records. Check existing profile ownership/membership duplicates and the current transaction API availability. Report actual mismatches to this file's contract. Do not print private profile contents, sessions or API keys in chat.

The application uses TablesDB from node-appwrite 31.2.0. `npm run appwrite:inspect` is an optional **read-only** SDK inspection helper for a machine with authorized access. It never creates or changes resources. All ordinary application data operations fail closed if metadata does not meet the schema/permission contract.

## 2. Exact permission operation and expected result

Use the existing `updateTable` operation for each existing table, preserving name/description/data:

| Existing table                                            | permissions                     | rowSecurity | enabled |
| --------------------------------------------------------- | ------------------------------- | ----------- | ------- |
| cities, communities                                       | `[Permission.read(Role.any())]` | false       | true    |
| profiles, community_memberships, posts, comments, reports | `[]`                            | false       | true    |

Read back the metadata and assert the values. This is an intentional **trusted-server-only** data model: no browser/session client can create/update/delete rows, and private data is not directly readable. With rowSecurity=false, old per-row grants cannot bypass these table restrictions; preserve existing rows/row grants unless separately audited. Public city/community reads remain available. This also prevents spoofing author/user IDs through a direct Appwrite database request.

Next.js validates the real session with Account.get; only then does its server-only API-key client access data. It projects author display names without exposing profiles' city/locale/account data. Do not grant Role.users() create or update permissions to make the UI work. Do not enable direct browser database writes.

## 3. Columns / mapping contract

All ID references below are **scalar strings**, not relationship objects/arrays, maximum supported Appwrite ID length 36. Fields are not duplicated when an accepted alias already exists. Adapter mapping is automatic from actual metadata; if several aliases exist, the first column returned by metadata that matches is selected, so reconcile ambiguous alias columns rather than keeping conflicting copies.

| Table                 | Canonical field                 | Accepted existing aliases           | Required type / accepted values                             |
| --------------------- | ------------------------------- | ----------------------------------- | ----------------------------------------------------------- |
| cities                | name_kk                         | nameKk, name_kz                     | scalar string                                               |
| cities                | name_ru                         | nameRu                              | scalar string                                               |
| communities           | city_id                         | cityId                              | string, existing city ID                                    |
| communities           | name_kk / name_ru               | same aliases as cities              | scalar string                                               |
| communities           | description_kk / description_ru | canonical keys only                 | optional scalar strings; UI allows absence                  |
| profiles              | user_id                         | userId                              | string, actual Account.$id; immutable via user actions      |
| profiles              | display_name                    | displayName, name                   | string size >=80; server bounds 2–80 trimmed characters     |
| profiles              | city_id                         | cityId                              | string, shymkent initially                                  |
| profiles              | locale                          | language                            | string: kk or ru                                            |
| profiles              | onboarded                       | onboarding_complete                 | boolean                                                     |
| community_memberships | user_id                         | userId                              | string                                                      |
| community_memberships | community_id                    | communityId                         | string                                                      |
| posts                 | author_id                       | authorId, user_id, userId           | string, server-derived Account.$id                          |
| posts                 | community_id                    | communityId                         | string                                                      |
| posts                 | body                            | content, text                       | string size >=5000; server bounds 1–5000 trimmed characters |
| posts                 | status                          | moderation_status, moderationStatus | string/enum allowing published, hidden, deleted             |
| comments              | author_id                       | authorId, user_id, userId           | string, server-derived                                      |
| comments              | post_id                         | postId                              | string                                                      |
| comments              | body                            | content, text                       | string size >=2000; server bounds 1–2000                    |
| comments              | status                          | moderation_status, moderationStatus | string/enum allowing published, hidden, deleted             |
| reports               | reporter_id                     | reporterId, user_id, userId         | string, server-derived                                      |
| reports               | post_id                         | postId                              | string                                                      |
| reports               | reason                          | canonical only                      | string size >=1000; server bounds 5–1000                    |
| reports               | status                          | canonical only                      | string/enum allowing open, resolved, dismissed              |

All mapped columns must have status=available and array=false. SDK string/varchar/text/mediumtext/longtext scalar types are supported; enum is additionally supported for locale/status. Content capacity must meet the bounds above. Use Appwrite `$id`, `$createdAt`, `$updatedAt`; no duplicate id/timestamp columns are necessary. Extra unrecognized required columns without defaults cause readiness rejection because the app cannot safely invent their values. Supply their actual purpose/approved mapping to Codex or configure an appropriate optional/default state while preserving data. Do not loosen a meaningful existing constraint without reviewing it.

If a mapped column is missing, use the connected column-create operation on that existing table with the canonical name/type above. On populated tables add it safely as optional first, wait until available, then backfill only from verified corresponding existing data and finalize constraints/defaults. Never fabricate authors, user IDs or moderation history. In particular, do not turn previously hidden/flagged content into published content when backfilling status. If no trustworthy backfill exists, keep writes gated and report the incompatible records rather than assigning them to an arbitrary user.

New profiles use `$id=Account.$id`. Existing profiles with different row IDs are reused by their unique user_id. New memberships use the first 32 hex characters of SHA-256(JSON.stringify([userId,communityId])); existing memberships with different row IDs are reused. Do not rename or recreate existing rows.

## 4. Index operations

Inspect existing equivalent indexes first, using the mapped physical column names. Reuse them. Create missing indexes on the **existing** tables, using these stable suggested keys. Wait for status=available and verify the exact queries below. If duplicates prevent a unique index, report them without deleting records.

| Suggested key       | Table                 | Type   | Columns                                    |
| ------------------- | --------------------- | ------ | ------------------------------------------ |
| yc_profiles_user    | profiles              | unique | user_id                                    |
| yc_membership_pair  | community_memberships | unique | user_id, community_id                      |
| yc_communities_city | communities           | key    | city_id                                    |
| yc_memberships_user | community_memberships | key    | user_id (reuse unique prefix if supported) |
| yc_posts_city_feed  | posts                 | key    | community_id, status, $createdAt, $id      |
| yc_posts_author     | posts                 | key    | author_id, status, $createdAt, $id         |
| yc_comments_post    | comments              | key    | post_id, status, $createdAt, $id           |
| yc_reports_queue    | reports               | key    | status, $createdAt, $id                    |

The profile and membership unique indexes are mandatory readiness checks in the adapter. Index order for those unique constraints may differ. For built-in timestamp/id ordering, reuse Appwrite's system indexes when equivalent; if this deployment does not permit explicitly indexing a system column, choose the supported equivalent plan and verify the SDK query rather than changing data.

Queries to verify: profiles filtered by user_id; communities by city_id; memberships by user_id and user_id+community_id; posts by community_id IN city/joined IDs + status=published sorted $createdAt DESC/$id DESC; own posts by author_id+status with same order; comments by post_id+status; reports by status. Feed/comments use limit=21, offset=(page-1)*20.

## 5. Auth / server configuration

- Enable Appwrite email/password accounts and sessions. Configure the application's actual hostname as a Web platform/approved redirect hostname; local development canonical origin is NEXT_PUBLIC_SITE_URL.
- Provide server-only `APPWRITE_API_KEY` through deployment/cloud secret settings. It must authorize Account.createEmailPasswordSession (sessions.write) and the actual TablesDB table-metadata reads, row reads/writes and transaction create/commit/rollback operations. Determine the exact supported scope names from the connected project's scope list; do not give all scopes. The application does not create databases/tables/columns/indexes or manage users through the Users API.
- `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_DATABASE_ID` use the fixed values above. No key is NEXT_PUBLIC. Next.js stores the returned session secret only in an HttpOnly, SameSite=Lax cookie; production uses Secure and __Host- prefix.
- Registration uses Account.create (anonymous account signup), then server session creation; new profile is identity-derived and idempotent. Onboarding uses an Appwrite transaction for profile/membership consistency. Publishing/editing/comment changes use transactions and server-side membership/ownership validation.
- Email verification is requested by an authenticated user from /profile; callback is NEXT_PUBLIC_SITE_URL/auth/confirm with Appwrite userId/secret. Verification tokens are not sessions and are not stored in application rows.
- Provision moderators only through trusted server configuration `APPWRITE_MODERATOR_IDS` (comma-separated Account IDs). User-editable preferences/roles/forms never grant moderator access. /moderation reads reports and can hide a reported post or dismiss the report transactionally.
- Configure deployment/edge abuse limits for Next.js auth actions and content writes. Do not assume API-key-backed Appwrite calls inherit anonymous endpoint rate limits; no distributed rate limiter is claimed by this milestone.

## 6. Acceptance checks using disposable authorized accounts

Verify actual SDK table metadata first, then signup/login/logout/reload, onboarding/name/language/city, search/join/leave/rejoin without duplicate memberships, city vs joined feed, post/comment create/edit/delete, and report/moderator decisions. Verify direct Appwrite unauthenticated AND session-authenticated row writes fail, private profiles/memberships/reports cannot be read directly, another user cannot edit/delete content via Next.js actions, forged author/role/user fields are ignored, moderated content cannot be restored by authors, and cross-city operations fail. Soft deletion redacts body to [deleted] and sets status=deleted; related records are preserved, not cascade-deleted.

No live acceptance result is claimed from local mocks. Codex will run the application's local checks and provide a commit; ChatGPT owns live Appwrite schema/permission administration and live acceptance in its separately connected integration.

## Milestone 4 deployment handoff

The application now uses the official @vercel/firewall SDK for production auth/write checks. The authorized Vercel operator must configure programmatic auth/write rate-limit rules and bind their IDs; missing rules/provider failures deny mutations. Logout remains available for session revocation. No production protection is claimed from development fixture tests. Appwrite's scoped key must be provisioned securely in Vercel (never copy a cloud proxy placeholder as the real value).

The preview callback origin may be derived from trusted VERCEL_URL metadata; production requires its explicit HTTPS canonical origin. Register the actual callback hostname(s) through the connected Appwrite integration. /api/ready now performs read-only metadata/data/query checks and exposes only status, not private rows. A 200 there does not replace actual account, transaction, direct-write denial, moderation and Firewall acceptance tests. See docs/launch-runbook.md for the release sequence; no live backend or Vercel resource has been changed by this Milestone 4 execution.

## MVP 3 multi-user additive contract

Apply the inspect-first, non-destructive migration in [docs/migrations/MVP_3_APPWRITE.md](docs/migrations/MVP_3_APPWRITE.md) to the existing database through authorized backend administration. It adds nullable comment parent IDs and server-private likes, bookmarks, connections and notifications. This migration is prepared, **not applied or live-verified** by Codex. Missing metadata fails closed; no localStorage fallback is used in authenticated routes. See [beta acceptance](docs/product/MULTIUSER_BETA.md).

## MVP 3.1 operator-ready migration preparation

The offline planner, exact export format, blockers and operator-only sequence are documented in [MVP_31_READINESS.md](docs/migrations/MVP_31_READINESS.md). No cloud schema mutations or administrator credential requests are authorized for Codex in this task. Preserve existing records/grants/IDs. Apply approved missing resources separately, replan to zero operations and then validate real query/transaction/row-access behavior on the authorized Preview. Runtime now also rejects non-null defaults on nullable additions and wrong Frankfurt project/database/endpoint configuration.

## MVP 3.3 — verified legacy catalog column compatibility

The connected operator reports the existing migration complete (11 tables; all added resources available). Do not recreate resources, rerun the cloud migration or alter existing data/permissions for this compatibility fix.

The validator now recognizes only these extra legacy columns on their specific read-only catalog tables: cities.name, cities.slug, cities.country_code (scalar string/varchar/text family) and cities.enabled (scalar boolean); communities.name, communities.slug, communities.category (scalar string/varchar/text family). Present columns must be available, non-array and have a compatible scalar default; string capacity must be positive. They are validated separately and never added to application encode/projection mappings. They do not replace required bilingual name fields or community city references. Unknown required columns without a usable default still reject readiness; private grants, mapped field constraints, unique indexes and all other guards remain unchanged. Future catalog provisioning would need explicit legacy values rather than automatically inventing them.

Local regression metadata models the operator-reported column structure and all 11 expected tables; representative types/sizes/index names are explicitly labeled as a local model, not an exported live snapshot. The offline planner must return no operations for that compatible completed structure. No cloud readback or migration reapplication is claimed from local tests.

## MVP 3.4: catalog and photo attachment contract

Discovery reads only the resident's existing city-scoped community catalog (bounded to 100 rows), with account-owned memberships loaded separately. Local filtering searches both bilingual names and descriptions; category options come only from the existing scalar `communities.category` column when present. Category is a read-only projection, never an encoded write field. No category, description, member count or activity is invented when data is missing. At 100 rows the interface discloses the search boundary; expansion requires a separately designed bounded server search/pagination contract. Existing catalog policy has no per-community visibility/moderation field; do not claim support for private communities without a schema and authorization extension.

Photo attachments remain unavailable. The repository has no authorized storage bucket contract, attachment model, upload/access actions or moderation/image-processing pipeline. Before implementation, the backend integration must provide and verify:

1. Existing development bucket ID and inspected metadata/permissions, or an explicitly authorized provisioning plan; no public bucket or cloud changes were made in this task.
2. A server-only upload endpoint using verified Account.get, completed Shymkent onboarding and current community membership. Files must be owned by the server-derived actor; downloads must recheck post visibility, community access and moderation status. No API key or privileged upload token may reach clients.
3. Limits enforced on the server: at most 4 files per post; at most 5 MiB each; JPEG, PNG and WebP only. Verify decoded content and signatures, reject SVG/animated or unsupported input, cap decoded dimensions/pixels, strip EXIF/location metadata and re-encode trusted derivatives. Browser accept attributes are insufficient.
4. Private quarantine, scanning/moderation and rejection states before publish; approved derivative access through authorized delivery. No unreviewed original URLs embedded in public posts.
5. A versioned attachment-to-post/actor relationship, transactional authorization and idempotent publish linkage; orphan cleanup, failed-upload cleanup, deletion/moderation propagation and storage quotas/rate limits.
6. Two-user tests for forged attachment IDs, cross-account reads/writes/deletes, hidden/deleted post images, membership loss, malformed/oversized files and duplicate publish retries.

These are requirements for future authorized work, not claims of deployed infrastructure. Text publishing retains the existing server validation, membership checks and transactions.

## MVP 5.5 — isolated friendships

After separate approval, use the isolated bootstrap planner for Frankfurt project
`6ab4b121002386b3d769`, database `your_city_db`. For an already provisioned lab,
the expected dry-run delta is exactly `create-table:friendships`. Investigate any
other operation before applying. The table is enabled with empty permissions and
row security off. Add required scalar string columns `requester_id`,
`recipient_id`, `request_id` (36 each) and `status` (16). Add key indexes
`yc_friends_requester` on `(requester_id, status)` and `yc_friends_recipient`
on `(recipient_id, status)`. Wait for columns and indexes to become available
and replan to zero operations before deploying this revision to Preview.

Appwrite's unique row ID derives from the sorted pair of Account IDs. Each new
request gets a fresh `request_id`. Acceptance, decline and cancellation check
the request ID and the actor's role. Accepted friendships appear for both
participants. Blocking removes the pair atomically and unblocking does not
restore it. The existing server-private `notifications` table supports
`friend_request` and `friend_accepted` in its current string column. Existing
rows and tables require no backfill or changes. The shared project does not load
the friendships table or enable friendship actions.

Check `/api/ready` on the immutable isolated Preview and verify two authorized
test accounts, notification delivery, refresh persistence, concurrent requests
and block behavior against real Appwrite. Local fixture results cover the app
and SDK contract, while hosted permission and transaction checks remain separate.

## MVP 5.6 — private messages migration plan

Target only the isolated Frankfurt project `6ab4b121002386b3d769` and database
`your_city_db`. Obtain approval before applying. On a complete MVP 5.5 database,
the bootstrap dry-run must return only `create-table:dialogs` and
`create-table:messages`. The shared project schema and existing rows require no
changes or backfill.

| Table      | Required scalar columns (no defaults)                                                                                                             | Indexes                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `dialogs`  | `left_id`, `right_id` as strings (36), `left_sent`, `right_sent`, `left_read`, `right_read` as integers, `last_message_at` as ISO UTC string (24) | `yc_dialogs_left` (`left_id`), `yc_dialogs_right` (`right_id`) |
| `messages` | `dialog_id`, `sender_id` as strings (36), `sequence` as integer, `body` as string (2000)                                                          | Unique `yc_message_sequence` (`dialog_id`, `sequence`)         |

Both tables are enabled with empty permissions and row security off. The
service derives the dialog row ID from the sorted participants. It derives
message row IDs from sender, dialog and the form request ID for idempotent
retries. It updates the dialog, message and content-free `direct_message`
notification in one Appwrite transaction. The current notifications schema
already accommodates that kind. Runtime requires both tables for the isolated
deployment. The shared runtime excludes them.

For the authorized operator, use `npm run mvp5:bootstrap -- --snapshot <lab.json>`
to verify the plan offline, or `npm run mvp5:bootstrap` to inspect the authorized
isolated project. Only after approval and an exact two-operation plan, the
operator can apply via `npm run mvp5:bootstrap -- --isolated --apply`. Wait for
the columns and indexes to become available, then require an empty dry-run and
verify `/api/ready` on the isolated protected Preview. Verify that direct
Appwrite access denies both anonymous and ordinary sessions and test real
transactions with authorized disposable accounts.

## MVP 6.0 — isolated safety, privacy and moderation proposal (NOT APPLIED)

Target only the isolated Frankfurt project `6ab4b121002386b3d769` and database
`your_city_db`. **No cloud migration has been run in this task.** Obtain separate
approval before applying. On a complete 16-table MVP 5.9 database, the bootstrap
dry-run must return exactly three operations: `create-table:user_preferences`,
`create-table:message_reports` and `create-table:moderation_decisions`. The shared
`your-city` project remains pinned at 13 tables via `tablesForProject(false)` and
requires no schema change or backfill.

| Table                  | Required columns (no defaults unless noted)                                                                                                                                                                                                                                                                                                                                                                                             | Indexes                                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `user_preferences`     | `user_id` string (36, req), `dm_policy` string (16, req: `everyone`/`friends`/`nobody`), `read_receipts` boolean (req)                                                                                                                                                                                                                                                                                                                   | Unique `yc_prefs_user` (`user_id`)                                                                                       |
| `message_reports`      | `dialog_id` string (36, req), `message_id` string (36, req), `reporter_id` string (36, req), `reported_user_id` string (36, req), `category` string (32, req: `spam`/`harassment`/`threats`/`scam`/`other`), `description` string (1000, optional/null), `evidence_excerpt` string (500, req), `evidence_created_at` string (32, req), `status` string (16, req: `open`/`under_review`/`resolved`), `reviewer_id` string (36, optional/null) | Key `yc_msg_reports_queue` (`status`), key `yc_msg_reports_dialog` (`dialog_id`), key `yc_msg_reports_reported` (`reported_user_id`) |
| `moderation_decisions` | `report_type` string (16, req: `post`/`comment`/`message`), `report_id` string (36, req), `reviewer_id` string (36, req), `from_status` string (16, req), `to_status` string (16, req), `outcome` string (32, req: `claimed`/`hide`/`dismiss`/`warn`/`uphold`), `reason` string (500, req)                                                                                                                                                | Key `yc_mod_decisions_report` (`report_id`), key `yc_mod_decisions_reviewer` (`reviewer_id`)                             |

All three tables are enabled with empty permissions (`[]`) and `rowSecurity=false`
(trusted-server-only). Row IDs: `user_preferences` uses `$id = user_id` (absent
row defaults on the server to `dm_policy="everyone"`, `read_receipts=true`);
`message_reports` uses deterministic `membershipId(reporter_id, JSON.stringify(["msg_report", dialog_id, message_id]))`
for idempotent retries; `moderation_decisions` uses generated IDs as an append-only
audit trail.

Before applying to the isolated lab:
1. Approve retention, expiry and deletion rules for `evidence_excerpt` (single
   reported message truncated to 500 chars) and `moderation_decisions`.
2. Run read-only `npm run mvp5:bootstrap` (or `-- --snapshot <lab.json>`) and
   verify exactly the three `create-table:*` operations above with zero drift.
3. Only after separate approval, apply via `npm run mvp5:bootstrap -- --isolated --apply`,
   wait for all columns/indexes to become available, require an empty dry-run,
   and verify `/api/ready` plus direct-access denial for anonymous and ordinary
   sessions using `live-tests/permissions.spec.ts` (now bound to `isolatedProjectId`).

## MVP 6.1 — Messenger 2.0 schema & storage proposal (NOT APPLIED)

Target only the isolated Frankfurt project `6ab4b121002386b3d769` and database
`your_city_db`. **No cloud migration or storage bucket creation has been run.**
The shared `your-city` project stays pinned at 13 tables (`tablesForProject(false)`).
From a complete 19-table MVP 6.0 database, `planIsolatedBootstrap` emits exactly
five operations:

1. `create-column:messages.reply_to_id` (`string`, size `36`, optional, default `null`)
2. `create-column:messages.edited_at` (`string`, size `32`, optional, default `null`)
3. `create-column:messages.deleted_at` (`string`, size `32`, optional, default `null`)
4. `create-table:message_attachments` (enabled, `rowSecurity=false`, `$permissions=[]`):
   - Columns: `dialog_id` (36, req), `message_id` (36, req), `file_id` (36, req), `owner_id` (36, req), `file_name` (120, req), `mime` (64, req), `bytes` (integer, req), `position` (integer, req), `ready` (boolean, req).
   - Indexes: unique `yc_msg_att_file` (`file_id`), key `yc_msg_att_message` (`message_id`), key `yc_msg_att_dialog` (`dialog_id`).
5. `create-bucket:your-city-message-files` (separate from `your-city-post-media` so existing post-media bucket checks stay untouched):
   - `$permissions=[]`, `fileSecurity=true`, `enabled=true`, `maximumFileSize=5242880` (5 MiB), `allowedFileExtensions=["jpg","png","webp","pdf","txt"]`, `antivirus=true`, `stripMetadata=true`.

Zero backfill is required for existing `messages` rows. Soft-deleting a message
redacts `messages.body` to `"[deleted]"`, sets `deleted_at`, marks its
`message_attachments` rows `ready=false`, deletes file bytes from
`your-city-message-files`, and preserves previously submitted `message_reports`
and their minimized `evidence_excerpt` snapshots.

## MVP 6.2 — City Events schema proposal (NOT APPLIED)

Target only the isolated Frankfurt project `6ab4b121002386b3d769` and database
`your_city_db`. **No cloud migration has been run.** The shared `your-city`
project stays pinned at 13 tables (`tablesForProject(false)`). The isolated
contract expands from 20 to 22 tables. Event cover images reuse the existing
private `your-city-post-media` bucket (no new bucket required).

From a complete 20-table MVP 6.1 snapshot (with `your-city-message-files`),
`planIsolatedBootstrap` emits exactly two operations:

1. `create-table:city_events` (enabled, `rowSecurity=false`, `$permissions=[]`):
   - Required columns: `city_id` (36), `organizer_id` (36), `title` (120), `description` (3000), `category` (24), `starts_at` (32), `ends_at` (32), `location` (160), `venue` (120), `status` (16: `scheduled`/`cancelled`/`hidden`).
   - Optional nullable columns (`default=null`): `capacity` (integer), `cover_file_id` (string 36), `cover_mime` (string 32).
   - Indexes: key `yc_events_city_status` (`city_id`, `status`), key `yc_events_organizer` (`organizer_id`, `status`), key `yc_events_category` (`city_id`, `category`).
2. `create-table:event_attendees` (enabled, `rowSecurity=false`, `$permissions=[]`):
   - Row `$id = membershipId(user_id, event_id)`.
   - Required columns: `event_id` (36), `user_id` (36), `status` (16: `going`).
   - Indexes: unique `yc_event_attendee_pair` (`event_id`, `user_id`), key `yc_event_attendees_event` (`event_id`), key `yc_event_attendees_user` (`user_id`).

Existing `notifications.kind` (`string(16)`) already accommodates `event_updated`
(13 chars) and `event_cancelled` (15 chars) with no schema change.

**Pre-migration CLI note (resolved in MVP 6.2.1):** `scripts/isolated-bootstrap.ts`
now reads, creates and verifies `messageBucket` (`your-city-message-files`) and
executes additive `create-column:<table>.<key>` operations.
`src/lib/migrations/media-cleanup.ts` and `scripts/mvp5-cleanup.ts` now exempt
valid `city_events.cover_file_id` images (`status` in `scheduled`/`cancelled`).

## MVP 6.2.1 — Hosted 16-table → 22-table Dry-Run Migration Plan (NOT APPLIED)

Target only the isolated Frankfurt project `6ab4b121002386b3d769` and database
`your_city_db`. **No cloud migration, bucket creation or data deletion has been
run.** The shared `your-city` project remains pinned at 13 tables
(`tablesForProject(false)`) and requires zero changes or backfill.

### CLI & cleanup hardening completed
- `scripts/isolated-bootstrap.ts` reads `your-city-message-files` in
  `readSnapshot()`, executes additive `create-column:<table>.<key>` via
  `TablesDB.createStringColumn` / `createIntegerColumn` / `createBooleanColumn`,
  creates `your-city-message-files` when missing, and verifies it via
  `verifyMessageBucket(...)` on readback.
- `src/lib/migrations/media-cleanup.ts` adds `isProtectedEventCover(status)`
  (`scheduled`/`cancelled` preserved; `hidden`/`null` unprotected),
  `eventCoverCleanupCandidate(status, createdAt, now)`, and a backward-compatible
  4th parameter `protectedByEvent = false` on `cleanupCandidate(...)`.
- `scripts/mvp5-cleanup.ts` paginates `city_events` (tolerating `404` on
  pre-MVP-6.2 labs where the table is absent), collects protected
  `cover_file_id` values, rechecks protection inside each cleanup transaction,
  and logs `protectedEventCovers` count without PII or file IDs.

### Verified dry-run delta (16-table hosted MVP 5.9 → 22-table MVP 6.2)
Offline execution against a synthetic 16-table MVP 5.9 snapshot (11 base tables
+ `post_reposts`, `post_media`, `friendships`, `dialogs`, 4-column `messages`,
`your-city-post-media` bucket, 8 seed rows, no `your-city-message-files`) via
`scripts/isolated-bootstrap.ts --snapshot <file>` returned `status: "dry-run"`,
`networkRequests: 0`, and **exactly 10 additive operations** (zero destructive
operations, zero seed rewrites, zero backfill):

1. `create-column:messages.reply_to_id` (`string(36)`, optional)
2. `create-column:messages.edited_at` (`string(32)`, optional)
3. `create-column:messages.deleted_at` (`string(32)`, optional)
4. `create-table:message_attachments`
5. `create-table:user_preferences`
6. `create-table:message_reports`
7. `create-table:moderation_decisions`
8. `create-table:city_events`
9. `create-table:event_attendees`
10. `create-bucket:your-city-message-files`

### Operator commands (only after separate approval)
- Offline dry-run: `npm run mvp5:bootstrap -- --snapshot <lab.json>`
- Read-only live dry-run: `npm run mvp5:bootstrap` (with `APPWRITE_MIGRATION_PROJECT_ID=6ab4b121002386b3d769` and migration credentials)
- Approved apply: `npm run mvp5:bootstrap -- --isolated --apply` (wait for async columns/indexes to reach `available`, then re-run read-only dry-run and require `operations: []`)
- Verify `/api/ready` and run `live-tests/permissions.spec.ts` against the isolated Preview.
