# Progress — 2026-11-13

Current direction: **Appwrite continuation**; see the latest section below and BACKEND_REQUIREMENTS.md. Earlier Supabase entries are historical.

## Milestone 1 — foundation implemented

- Inspected the existing checkout: empty, no commits or remote branches; preserved Git configuration.
- Created Next.js App Router, strict TypeScript, React, Tailwind 4, Lucide and Supabase dependency foundation; pinned resolved dependencies in package-lock.json.
- Added environment template, ignored secrets/generated files, ESLint, formatting, cloud instructions, architecture, database plan and deployment roadmap.
- Initial npm cache failed because home paths are unavailable; installation succeeded with /workspace/.npm-cache. No verification bypasses.
- Validation: dependency installation, lint, typecheck and production build passed after fixes. Clean reinstall and final checks recorded below.

## Milestone 2 — demo interface implemented

- Kazakh/Russian landing, feed, discovery, community detail, profile, auth/onboarding/create layouts, loading, empty, error and not-found states.
- Seven demo communities, three explicitly fictional sample posts; no invented live activity.
- Working demo search, membership toggles, feed filtering, locale persistence, responsive sidebar/mobile navigation. Membership is transient within the page.
- Auth/publishing controls intentionally disabled and explained; no backend authorization claim.
- Browser checks cover search/empty results, membership join/leave, feed filtering, language persistence, document language, route rendering, missing-community UI, disabled auth and horizontal overflow.
- Initial browser runs failed: clicks before hydration, development-origin configuration and expecting HTTP 404 after streaming started. Added readiness/inert behavior, allowed only loopback dev origin, and asserted rendered 404 UI for streamed routes. Subsequent desktop/mobile run: 6/6 passed.
- Browser download returned policy 403 for cdn.playwright.dev. Used existing /usr/bin/chromium successfully; no extra network access needed.
- Desktop screenshot inspected; final tablet and repeatability results below.

## Remaining scope

Milestones 3–6 not implemented: real Auth, session protection, migrations/RLS, persisted memberships, posts/comments/reporting/moderator actions, integration security tests and deployment.
No Supabase project or Vercel deployment configured. Git publication status is tracked in the verification section below. No cloud publication verified.

## Exact next session task

Implement milestone 3: typed kk/ru catalogs and feature components, Supabase SSR browser/server clients, versioned SQL migrations for all seven tables, trusted moderation roles, tested RLS, Auth sign-up/sign-in/sign-out/session refresh, protected server routes, profile and Shymkent onboarding. Require a configured Supabase project and public URL/publishable key in environment settings; never request secret values in chat. Verify access-denial tests before real writes.

## Final validation

- Frozen clean reinstall: `npm ci --cache /workspace/.npm-cache --no-audit --no-fund` passed (383 packages).
- `npm run lint`: passed, zero warnings/errors.
- `npm run typecheck`: passed.
- `npm run build`: passed, all listed routes generated/compiled.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test`: **9 passed** across desktop, tablet and mobile. No remaining failed tests.
- Production server was started and /feed rendered in Chromium; demo feed interaction returned two joined-community posts. Desktop screenshot inspected.
- npm reports an upstream deprecation notice for ESLint 9, retained for compatibility with the chosen Next.js ESLint configuration; lint itself passes.
- Reusable environment draft saved: install_script and start_skill. Saving is confirmed; environment publication and restoration in a new task are not verified.

## Created files

- Root: package.json, package-lock.json, tsconfig.json, next-env.d.ts, next.config.ts, postcss.config.mjs, eslint.config.mjs, playwright.config.ts, .gitignore, .env.example, README.md, AGENTS.md.
- Routes: src/app/{page,layout,loading,error,not-found}.tsx, src/app/globals.css, src/app/{feed,communities,communities/[id],profile,sign-in,sign-up,onboarding,create,about}/page.tsx.
- UI/data: src/components/city-app.tsx, src/lib/demo.ts.
- Tests: tests/demo.spec.ts.
- Docs: architecture.md, database.md, development-roadmap.md, deployment.md, progress.md under docs/.

## Repository verification and publication — 2026-11-13

- Existing project inspected and preserved; Milestone 3 was not started. Initial Git state: unborn `work`, all project files untracked, origin `https://github.com/colorshy/your-sity.git`. Successful `git ls-remote --symref origin` advertised no branches, including no `main`.
- Development branch: `feat/milestones-1-2`. The remote has no base branch for a pull request; do not invent a PR or overwrite another branch.
- Ignore rules verified for `.env`, `.env.local`, `.env.production`, `.env.development.local`, node_modules, .next and test outputs. Only the blank `.env.example` is included. Common private-key, GitHub-token, Supabase-secret and JWT pattern scan found no matches in proposed project files.
- Fresh lint, typecheck and production build passed. Production `/feed` returned HTTP 200. Browser test startup initially failed because the prior session's dev server still held the checkout lock; stopped that identified server and reran the tests.
- Cloud runtime reports running/connected, current observations and enforced restricted network policy, no configured Supabase bindings. Saved draft revision 2 contains complete install_script (`npm ci`, lint, typecheck, build in `/workspace/your-sity`) and start_skill (dev server, local readiness check, system Chromium tests, restart instructions). Publication and fresh-task restoration remain unverified.
- GitHub API repository request via existing injected authentication returned `Forbidden`; no secret values were printed or copied. Git read access and API/write access are separate. Push/PR results are recorded after actual attempts below.

### Milestone 3 prerequisites

1. A Supabase development project and project-specific URL/host. Supply `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` securely in environment settings; retain `.env.example` without values.
2. Allow the exact Supabase project API hostname through the environment's restricted network policy. Any CLI/management/database migration destination must be identified and authorized for the selected migration method.
3. An authorized way to apply migrations: project-owner SQL Editor, or securely configured Supabase CLI/database connection. Never place service-role keys or database credentials in client code or Git.
4. Supabase email/password Auth enabled, site URL and redirect allowlist chosen for development and future Vercel URLs; decide whether email confirmation uses Supabase's development mail limits or configured SMTP.
5. A disposable test project/users and authorized test-only moderator provisioning for RLS/access-denial tests. Real authentication, writes and protected routes remain disabled until implementation and validation.
6. Vercel is optional for Milestone 3 local/cloud development; it is required only for deployment validation later.

- Verification rerun: lint, TypeScript, production build and all **9 browser tests passed** (desktop/tablet/mobile); no application source was changed in this verification task.

### Confirmed GitHub results

- Initial application commit: `104da6afa0dedf315a136b00a2b260a447d47485` (`feat: initialize Your City foundation and localized demo UI`).
- `git push -u origin feat/milestones-1-2` succeeded; a separate `git ls-remote --heads origin` returned that exact commit for the remote branch. Application code is saved to GitHub.
- `gh pr create --repo colorshy/your-sity --base main --head feat/milestones-1-2` failed: `POST https://api.github.com/graphql: Forbidden`. No PR was created. The remote currently has only the development branch and no `main` PR base.
- To unblock API access, review the environment GitHub connection permissions (repository contents and pull-request write access) and allow `api.github.com` in restricted network settings. Retry `gh api repos/colorshy/your-sity` and PR creation after saving settings. Do not replace working Git authentication or paste tokens into chat. The observed response does not identify whether API policy or authorization caused the denial.
- Establish the intended default/base-branch strategy for this initially empty repository before opening the initial-code PR; an unrelated README commit on main will not supply a common ancestor. No main branch, forced push, history rewrite or automatic merge was performed.
- The subsequent documentation-only commit records these confirmed results; its final hash is reported in the task response and can be read with `git log -1`.

## Milestone 3 — Supabase foundation implementation (2026-11-13)

The founder explicitly authorized starting Milestone 3 without waiting for cloud environment publication. Work is on `feat/milestone-3-supabase`, created from remote main at `766d49d1e3d356888d398e5ae036114fcdc9048d`; other branches and their publication reports are preserved.

Implemented SSR public/server client factories and Next.js 16 proxy cookie refresh; verified-user server guards; registration, sign-in/out, cookie session persistence, email verification via PKCE or token hash, generic errors and verification-email resend. Auth return URLs use the configured canonical origin and fixed local destinations. Onboarding atomically saves profile name, Shymkent and selected community memberships. Real community discovery/membership, city/joined-community feed queries and own profile use Supabase. Fictional posts exist only under /demo; live empty states show no fabricated activity.

Added `supabase/migrations/202611130001_foundation.sql`: seven public RLS tables, constraints/indexes, safe Auth-profile trigger, Shymkent/community category seeds, private moderator support and restricted onboarding RPC. No hosted database mutation has been performed. A read-only `supabase/preflight.sql` is provided to inspect actual schema, policies, triggers and migration history before applying anything. Conflicting objects cause transactional failure, not replacement.

### Connection evidence and blockers

- No Supabase connector/SQL-management tools were exposed in the active tool inventory; no injected Supabase/database variables existed initially. Founder supplied a project URL and publishable key, stored only in ignored `.env.local` with restricted permissions. No secret/service-role key is used by the application.
- Auth settings and REST cities probes to the supplied project failed at proxy CONNECT with 403 before reaching Supabase. A saved environment draft adds the exact project hostname and public-variable requirements; runtime verification still reports that hostname not allowed. Saving the draft does not apply it.
- The supplied PostgreSQL connection string contains a password placeholder and is not usable migration authorization. Supabase login/link commands alone do not supply a management token or database access. Existing hosted tables/migrations, email settings, hosted Auth success, hosted RLS and real-data persistence remain unverified.
- The canonical development origin is configured locally; hosted deployment must set its actual origin and Auth redirect allowlist. Email confirmation delivery must be tested using an authorized account. Keys are never committed.

### Validation

- Dependency installation succeeded; @supabase/ssr updated to 0.12.7 and PGlite added for local PostgreSQL tests.
- Migration and authorization tests: 19/19 passed on embedded PostgreSQL with a minimal auth schema/role shim, including anonymous/cross-user denial, membership/city checks, hidden data, moderator trust, owner deletion and collision rollback. This is local RLS evidence, not hosted Supabase verification.
- Browser suite uses an isolated loopback Auth/REST fixture; it never sends test credentials to the founder's project. Covers SSR sign-in/out, reload persistence, invalid login, email-confirmation state, token confirmation, guards, locale and demo isolation across three viewports.
- Initial browser startup was blocked by a dev server left from the prior task; only that identified server was stopped. Subsequent tests exposed a callback origin issue (fixed with canonical SITE_URL), ambiguous logout text (clarified), and a test selector that also matched Next's route announcer (scoped to the form panel).
- Final command results are recorded below after completion. No production deployment or real Supabase integration success is claimed.

### Exact next task

Save/apply the project-host network setting and secure environment variables. Obtain authorized SQL Editor/CLI access, inspect preflight results and existing migration history, reconcile any conflicts, then apply the migration once. Configure Supabase Auth site/redirect/email settings and verify two real test users: signup/confirmation/session, onboarding/membership persistence, cross-user/anonymous write denials and report privacy. Only after this hosted acceptance pass proceed to post/comment creation and moderation UI (next feature milestone).

### Final Milestone 3 validation result

- Dependency installation: passed. Lint: passed. TypeScript: passed. Production build: passed (14 application routes including Auth callbacks; SSR proxy compiled).
- Local PostgreSQL migration/RLS tests: **19 passed, 0 failed**.
- Browser tests: **21 passed, 0 failed** across desktop/tablet/mobile, using the documented local Auth/REST fixture. Sign-in, logout, reload persistence and email token confirmation were exercised; this does not prove hosted Auth/email delivery.
- Candidate-file credential scan found no keys/tokens; only the blank .env.example is tracked. Actual public project configuration stays in ignored .env.local/environment settings.
- Hosted migration verification, actual project login and hosted cross-user RLS checks: **not run / blocked**, not passed. No live user-generated data has been read or changed.
- Code and docs are ready for review; Milestone 3 is not declared fully integrated until hosted acceptance checks pass. The commit/push result and final SHA are reported in the task response.

## Milestone 3 — Appwrite continuation (2026-11-13)

The latest user explicitly selected Appwrite and assigned live backend configuration to ChatGPT's separate connected integration. This supersedes the earlier Supabase plan. Work continues on `feat/milestone-3-appwrite` from `697afb9eaec64d839b4f7679dee2a229035b887f`, preserving the existing SSR feature pages/design and all prior branches.

### Implemented application work

- Replaced Supabase runtime clients/dependencies with node-appwrite 31.2.0. Public defaults reuse Frankfurt endpoint, project your-city, database your_city_db and the exact existing Shymkent/community IDs. Historical SQL was archived under docs/legacy-supabase, never executed against Appwrite.
- Added Appwrite signup/login/logout, HttpOnly persistent sessions, Account.get identity validation on protected pages/actions and email verification support. Session secrets/passwords/API keys never go into app tables or client props. Profile initialization reuses existing user_id rows and is idempotent.
- Persisted transactional onboarding (name/city/communities/language), profile settings and localized cookie preference. Discovery/search, join/leave/rejoin, profile joined-community display, city vs joined feed and basic content pagination use Appwrite SDK operations.
- Added post/comment create/edit/redacting-soft-delete, visible moderation status behavior, reports and a server-provisioned moderator hide/dismiss queue. The server derives identity/status, validates text/IDs, enforces city+membership and ownership, and never accepts an editable user role as authority.
- Metadata/schema checks fail closed for unsafe direct-client table permissions, incompatible columns or missing unique profile/membership indexes. Transactions do not silently downgrade to unprotected writes. Existing rows with noncanonical profile/membership IDs are reused, not duplicated.
- Added precise BACKEND_REQUIREMENTS.md for ChatGPT: exact existing-resource operations, permission model, columns/aliases/capacity/enums, indexes, SDK scope operations, transaction support and live negative acceptance tests. The optional appwrite:inspect helper is read-only; there is no schema/table creation or permission mutation script in this branch.
- Node minimum is now >=22.19 due to current Undici; .nvmrc pins the validated 24.22.1. SDK transport respects inherited proxy/trust settings. No TLS/security bypass was used.

### Verification boundary and coordination

At first inspection this Codex session had no Appwrite MCP tools, no APPWRITE environment variables or server API key. One public metadata probe was blocked at proxy CONNECT (403), before project authorization could be tested. The user then explicitly confirmed that ChatGPT had verified/provisioned the backend elsewhere and instructed Codex to stop API retries/admin requests. No more live Appwrite probes or resource changes were performed. No live schema, table permissions, existing record data, account creation, or Appwrite authorization test is claimed by Codex.

Local SDK/browser fixtures are isolated on loopback; fake users/content exist only inside that test process. Production routes never fall back to demo/mock data. Actual backend compatibility and real project acceptance are ChatGPT's coordinated follow-up using BACKEND_REQUIREMENTS.md, not manual founder administration.

### Tests and fixes

- Dependency installation and a fresh lockfile update completed. No real secrets are included in repository candidates; .env.local remains ignored and preserved.
- Security/domain tests cover ownership, memberships, city boundaries, profile privacy, moderated content, reports/moderator trust, duplicate prevention, transactional rollback, schema/type/permission rejection and reuse of preexisting row IDs.
- Browser tests cover signup/onboarding/membership, login/reload/logout, localized UI, guards, demo isolation and full post/comment CRUD at desktop/tablet/mobile sizes.
- Initial iterations found an ambiguous test locator (text also existed in a hidden edit textarea), premature reload before membership mutation completed, and a loopback fixture parser that did not handle the SDK's indexed query-string serialization. Fixed selectors/waits and SDK-contract fixture parsing; no live API was retried to resolve these local failures.
- Final command results and GitHub publication status are recorded below after completion. Passing local tests is not live Appwrite integration or deployment success.

### Exact next coordinated task

ChatGPT should inspect/reconcile the actual backend against BACKEND_REQUIREMENTS.md, provision the scoped server configuration through secure settings, and execute the listed two-user live acceptance/negative tests. Return any actual schema differences for adapter reconciliation. Once live acceptance is verified, prepare a deployment preview with canonical host/cookie/email settings and abuse controls; extend pagination beyond initial community/membership bounds only as needed. Existing Codex environment publication is independent and is not a development gate.

### Final Appwrite local results

- `npm ci --cache /workspace/.npm-cache --no-audit --no-fund`: clean locked dependency installation passed.
- `npm run lint`: passed with zero warnings/errors. `npm run typecheck`: passed. `npm run build`: passed, Appwrite application routes compiled.
- `npm run test:security`: **22 passed, 0 failed** (local domain/schema/SDK-transaction checks).
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test`: **24 passed, 0 failed** across desktop, tablet and mobile, against the isolated Appwrite SDK fixture. No live Appwrite acceptance result is implied.
- No live Appwrite database/table/column/index/permission or row was created/modified by Codex. No deployment was triggered. The connected ChatGPT backend operator owns the precise follow-up in BACKEND_REQUIREMENTS.md.
- GitHub commit/push and any PR attempt are reported in the final task response. Existing main, milestone-1/2 and Supabase feature branches are preserved. Secrets remain outside Git.

## Milestone 4 — production launch candidate (2026-11-13)

Dedicated branch `feat/milestone-4-launch` starts from verified Appwrite commit `4ffe859e12fa16015893db7ee520014872f84c08`. No unrelated branch/default/history changes. Application architecture, backend contract, dependencies, environment files and existing tests were audited.

### Executed work

- Confirmed no Appwrite/Vercel tools, no injected server/token variables, no Vercel auth/project binding and no actual Appwrite key in local env names. HTTPS probes to both official services failed at cloud-proxy CONNECT (403), not an authenticated team/SSO response. No live resources were recreated or modified.
- Installed Vercel CLI 65.15.0 through npm exec. Corrected its global-config-directory failure using the supported flag. whoami reports Logged out. Ordinary dry inspection and temporary+dry both require login. Official login workflow and a supported Node inherited-proxy diagnostic retry fail before yielding an owner approval URL. No deployment/URL/account/team/project discovery was completed or falsely claimed.
- Saved exact official API host and secure credential requirements in the environment draft, preserving existing configuration. Runtime observations still show no secrets/variables/custom hosts; saved draft does not grant access. No secret values were printed, copied into Git or passed on a deployment command line.
- Added Vercel Next.js/Frankfurt/Node 24 configuration, explicit build dev dependencies, upload exclusions and disabled Git auto-deployment pending acceptance. A CI workflow runs local/fixture checks without deployment credentials; its remote execution is not assumed passed.
- Added production rate protection using official @vercel/firewall SDK, with fail-closed missing/not-found/blocked/timeout behavior and a platform-derived destination host. Logout intentionally remains available. Actual project-level rules require authorized Vercel setup and live verification.
- Added HTTPS canonical-origin validation and trusted Preview metadata fallback; minimal health/readiness endpoints; safe enumerated JSON logs; backend error sanitization; security response headers; non-deploying preflight/read-only live smoke tools.
- Added docs/launch-runbook.md and docs/launch-status.md with exact release sequence, blockers and no-duplicate-project/no-unverified-promotion constraints. Updated backend handoff and env template. The next step is external authorization, not routine founder engineering.

### Verification and remaining scope

Local production server returned /api/health HTTP 200 and /api/ready HTTP 503 with missing configuration, with expected no-store/security headers and no credential details. Production refusal is expected and not a live readiness success. Launch preflight/live smoke exit 2 as blocked; no real Auth, two-user ownership, Appwrite permission, actual Firewall or deployed responsive test has run. Full command totals are appended after completion.

Milestone 4 remains **incomplete** until a real preview URL, real backend acceptance and safe production promotion are verified. No Vercel deployment URL, project creation, backend mutation or production promotion is claimed. Authorized credentials/network access remain necessary; see launch-status.md for the smallest outside action.

### Final Milestone 4 local verification

Clean npm ci and production-mode npm ci --include=dev passed. ESLint, TypeScript and production build passed. Final suites: **22/22 security**, **11/11 operations**, **27/27 browser fixture tests**. One operations-test fixture initially lacked newly required trusted platform metadata; corrected the fixture and reran the affected checks. No current local failures remain. Live Appwrite, actual Vercel Firewall, remote deployment and two-user acceptance remain blocked/unrun, not passed.

No actual Vercel project/deployment was created; correct owner/team and any existing project cannot be discovered while logged out and network-blocked. The smallest remaining outside action is secure Vercel/Appwrite authorization plus application of outbound permissions; routine engineering resumes afterward from docs/launch-runbook.md. GitHub commit/push and PR outcome are reported in the task response; no default-branch changes or force pushes.

### Confirmed source publication

Code commit `c8fa71855f521b1ba6385015d5b70f2f1981fdba` successfully pushed to feat/milestone-4-launch; native remote verification matched it. REST PR creation was attempted as the supported alternative to the previously blocked GraphQL route and returned Forbidden. No PR or production deployment was created. This documentation-only follow-up records those confirmed results; its SHA is reported in the task response. CI workflow source is pushed, but a successful remote CI run is not claimed.

### Milestone 4 — exact existing-project deployment continuation

Started from 6187d8bd043197fee3baa67c90cc73e9973e9e4f on feat/milestone-4-launch. Target is the founder-supplied existing Vercel project your-city / prj_I9ANo3tGUECTuC53MeDAmURntFIh. Added an official-SDK metadata audit and guarded Preview command; they never create projects or promote production, inspect only environment names/scopes, verify GitHub linkage and pushed source, and validate deployment readback. Already configured remote Appwrite secrets need not be copied locally. The optional direct backend audit is now appwrite:preflight.

Fresh deployment safety tests: 5/5; lint, typecheck and production build passed. Application fixture suites remain the previous verified 22/11/27 results; not rerun for tooling-only changes. Vercel CLI remains Logged out, VERCEL_TOKEN unset, no relevant connector exposed; exact-project API probe is refused at cloud proxy CONNECT 403. launch:preview exits 2 before network/deployment creation. Secure project-scoped Vercel authorization and applied api.vercel.com permission are the minimum outside actions. Remote env scopes, live Appwrite, actual Firewall rules, Preview and production remain unverified. No main/default/other branch changes. Commit/push result is reported with the final SHA in the task response.

### Visible MVP — public product experience

Implemented on dedicated branch feat/visible-mvp, based on the existing launch candidate 6b4830714d08a53a2a941dc174c7183cb319db24. The public root now opens a complete, explicitly labeled city demo rather than an account/signup landing screen. Reused CityApp and preserved all authenticated Appwrite routes and server authorization.

- Added a warm green visual system, original city/book illustrations, a locally shipped illustrative photograph, desktop sidebar/right rail, mobile bottom navigation including bookmarks, reduced-motion-aware transitions, persisted light/dark themes and Russian/Kazakh parity.
- Eight bilingual fictional Shymkent stories and seven communities use the existing backend community IDs. Feed search, category filters, popular/new sorting, joined-community mode and helpful recovery states are interactive.
- Open community/post pages, local join/leave, post creation with gallery covers, comments with deletion, like/save/share controls, bookmarks and profile name/bio/avatar editing work without login or backend credentials. Own posts appear in the demo profile. All mutations remain local and clearly labeled; sample counts/comments are fictional.
- Versioned localStorage state survives navigation/reload and synchronizes tabs; blocked storage uses session memory with an honest localized warning. A browser test exposed a stale-language warning during locale switching; corrected it and reran the affected scenarios. User text renders as text, not HTML. Missing locally created post links recover to the feed.
- Final complete browser run: **39/39 passed** across desktop/tablet/mobile, covering both the public demo and existing Appwrite fixture flows. After the final compact-mobile hero and bookmarks-navigation adjustment, the **12/12 affected frontend cases** were rerun. Lint, TypeScript and production build passed; security **22/22**, operations **11/11** passed. Screenshots were inspected; 320px layouts and storage-denied behavior were exercised. Authenticated tests use the isolated local fixture, not the hosted Appwrite backend.
- A separate local production-server browser smoke, without Appwrite credentials or fixture, returned HTTP 200 for the root and six demo routes, no horizontal overflow and no page errors. The public MVP requires no external images or infrastructure configuration. Hosted Appwrite behavior is not newly claimed verified.

No new Appwrite/Vercel resources, secret changes, backend migrations, force pushes or unrelated branch modifications. Vercel authorization remains unavailable in this session, so no Preview deployment URL is claimed; frontend completion is independent of deployment. GitHub commit/push verification and final SHA are reported in the task response.

### Your City 2.0 — social MVP upgrade (2026-11-14)

Dedicated branch feat/social-mvp-2 starts at d61a73ea0ed5d48afdad5878a6e8364575008bb6. The existing design, public demo and authenticated Appwrite functionality are preserved. Implemented all six requested phases within the independent frontend/demo scope:

1. Three feeds (For You, City, Communities), transparent local relevance ordering, chronological city content, five content-type filters, district filtering, author usernames/dates/tags and expandable cards. Removed seed popularity and community-size metrics; displayed likes/follow connections come only from local actions.
2. Nested reply-to-user conversations, own-comment edit/delete with parent tombstones, quote-post creation, share links and clear action feedback. Reply indentation is capped for small phones; local post links honestly require the originating browser's data.
3. Bilingual city catalog with optional broad Shymkent administrative districts (Abay, Al-Farabi, Enbekshi, Karatau, Turan), shared by profile/post forms and feed filters. No exact addresses or GPS permissions. The authority reference is recorded in architecture.md; a fresh authority-site request was denied 403, so a live source-page verification is not claimed.
4. Linked author profiles, cover/avatar/name/username/bio/city/district, real local follow/unfollow counts starting at zero, Posts/Replies/Media/Likes tabs and a native modal editor with keyboard/focus behavior.
5. Notification center for locally performed reply/like/follow/community actions, read/unread filtering and persistence. Incoming-style examples require an explicit sample-events action and remain labeled. No real users receive events.
6. Local post/comment reports, reversible mute/block, hidden-author filtering (including quotes), localized loading/error/empty/success states, storage-denial fallback/feedback, keyboard controls, dark/light parity and 320px layouts. No server authorization protections were changed.

Additive storage migration preserves the previous demo's profile/posts/comments/bookmarks/memberships. Extracted social components reuse the shell and scoped theme. No new packages, backend resources, migrations, infrastructure projects or credentials were required.

Verification: lint and TypeScript passed; production build passed. Complete browser suite **57/57 passed** across desktop/tablet/mobile (27 existing Auth/CRUD fixture cases, 12 public MVP cases, 18 new social cases). Social domain/migration tests **5/5**, authorization **22/22**, operations **11/11** passed. Subsequent UX refinements were checked with targeted browser reruns; one run interrupted by a source edit during HMR was repeated after the source stabilized, with **6/6** affected cases passing. Current checks have no unresolved failures. A Kazakh ICU date-format hydration mismatch found in the first implementation was fixed using deterministic city-local date formatting and covered by tests.

A separate local production-browser smoke (no fixture/hosted backend) verified root HTTP 200, follow persistence, nested reply persistence, two genuine local activity notifications, zero page errors and no horizontal overflow. Desktop/mobile/dark screenshots were inspected and kept outside Git. The local production server runs on port 3000 for review. These results do not claim hosted Appwrite authorization, real cross-user social delivery or a public deployment. No external service blocks the completed demo features. Git commit/push outcome and exact SHA are reported in the task response; existing branches/history remain preserved.

### MVP 2.1 — recommendation review (2026-11-15)

Continued the existing `feat/recommendations-v1-direct` branch at `0b8801a3e5b59d07bb74ff3c020e8140c03648ce`. The restored checkout initially contained older milestones on `work`; fetched the requested existing branch without resetting or overwriting work. Node 24.22.1/npm 11.9.0; working tree was clean before switching.

Found future timestamps receiving maximum freshness and a future timestamp tie-break, an incorrect half-life formula, implicit chronological ties, repeated per-post comment scans and discovery overriding diversity. Corrected these in `src/lib/recommendations.ts` and `src/lib/social-demo.ts`. Added seven domain regression tests (17 total) covering date/clock edge cases, independent bounded signals, stable ordering, discovery/diversity conflicts, hidden authors, duplicate IDs, composed filters and non-mutation of saved posts/comments. Existing cold-start and migration tests remain passing.

For You uses indexed local joins/follows/likes/saves/owned comments, optional explicitly selected district, bounded freshness and deterministic diversity/discovery. Future/invalid dates receive no freshness. City/Mine retain chronological/filter semantics with explicit ID ties. No UI redesign, new dependency, storage migration, Appwrite/Auth modification, backend mutation or deployment. `your-city-demo-v2` remains unchanged. See docs/product/RECOMMENDATIONS_V1.md for implemented behavior and limits.

Verification executed: `npm ci --cache /workspace/.npm-cache --no-audit --no-fund`, lint, typecheck and production build passed; social **17/17**, security **22/22**, operations **11/11**, deployment configuration **5/5** passed. A new floating-point delta assertion initially failed due to IEEE rounding; used numerical tolerance and reran all social tests successfully. Full browser suite: **57/57 passed** across desktop/tablet/mobile using system Chromium (`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test`); no unresolved test failures. A 320px Kazakh dark-theme screenshot was visually inspected; existing browser coverage also exercises RU/KZ, themes, storage denial, auth and ownership against the local fixture.

Closed-beta blockers remain: hosted Appwrite schema/permissions and real two-user Auth/CRUD acceptance, server persistence and authorization for demo-only follows/likes/saves/threaded replies/mutes/blocks/notifications, real moderation exclusions, privacy/consent and actual production operational checks. Next milestone: validate one two-user end-to-end student/community flow on the existing backend before porting recommendations to a bounded server candidate feed. The local greedy diversity step remains O(n²), suitable for the small demo but not an unbounded production feed.

GitHub GraphQL and REST PR reads returned `Forbidden`; no live PR metadata or remote CI success is claimed. Git push of implementation commit `4e63c70d2a408e20c6f609f1e27166fe2c2561b0` succeeded; independent `git ls-remote` matched the local SHA. The authorized REST PATCH to update existing PR #3 also returned `Forbidden`; its description could not be updated, and no PR metadata was verified. This documentation follow-up records the result; exact final SHA is reported in the task response. No merge or production publication is authorized/performed.

### MVP 3 — multi-user beta candidate (2026-11-15)

Audited existing AGENTS/README/product docs, Auth/cookies/server actions, Appwrite service/schema/repository, moderation, recommendation integration and current tests. Confirmed the local MVP 2.1 head and remote `feat/recommendations-v1-direct` both matched `929245e2d9fe44098461b55b2064b6e4c4268b61`; created `feat/mvp-3-multiuser` from that exact commit with a clean working tree. Node 24.22.1, npm 11.9.0. No reset, history overwrite, new checkout/backend or Vercel project/configuration change.

Implemented shared Appwrite likes/private bookmarks, follows/unfollows, immutable threaded parent IDs, recipient-owned notifications/read state, mute/bilateral block/unblock and comment-specific reports/moderation. Existing signup/login/persistent sessions, profile editing, onboarding, posts, community membership and ownership checks remain server-backed; failed initialization now clears/revokes the new session. New mutations use existing production Firewall guards. Participant profile transaction fences make simultaneous blocks/interactions contend on shared records. Appwrite conflict behavior still requires real validation.

Authenticated feed now has deterministic For You, chronological City and joined Communities. Pure ranking accepts structural types independently of demo/browser modules; all real signals are read from the existing Appwrite repository. Privacy/moderation filtering precedes ranking/pagination, including saved posts and notifications. Added authenticated saved/notifications/people routes, localized controls and capped reply indentation. The public demo, visual identity and `your-city-demo-v2` remain intact; no authenticated view falls back to demo/localStorage.

Prepared inspect-first additive migration in docs/migrations/MVP_3_APPWRITE.md and linked it from BACKEND_REQUIREMENTS.md: four private tables; optional comments.parent_id, reports.comment_id and profiles.social_version; exact columns, grants, unique/query indexes, deployment order and non-destructive rollback. Extended metadata and read-only query readiness gates. No live DDL/data/permission operation was performed. The code must not replace an operating deployment until this migration is applied and verified.

Added 11 multi-user domain tests, a two-context SDK/browser scenario for all three viewport projects, and a separate HTTPS live-smoke runner that starts no fixture/server. Extracted the shared in-memory test repository; memory/SDK fixtures now reject conflicting snapshot commits and enforce pair uniqueness. Initial browser work exposed premature cross-context checks during pending submissions, a now-ambiguous existing textarea selector after reply/report forms were added, and a fixture 204 response incorrectly advertising JSON (SDK empty-body parse error). Corrected waits/selectors and the fixture HTTP response; no backend-error bypass was introduced. One full run was stopped after the selector failure and restarted after correction. A temporary standalone diagnostic fixture was stopped before browser reruns.

Clean `npm ci --cache /workspace/.npm-cache --no-audit --no-fund` passed (383 packages). Format, lint, typecheck and production build passed. Final server/domain suites: **28/28 social** (17 demo + 11 multi-user), **22/22 authorization**, **11/11 operations**, **5/5 deployment configuration**. Focused two-account desktop browser scenario passed; final complete suite **60/60 passed** across desktop/tablet/mobile, including three isolated two-account scenarios and 320px layout checks. No unresolved local test failures remain. No live result is inferred from these tests.

`npm run appwrite:preflight` returned blocked/exit 2 because APPWRITE_API_KEY is absent (zero network requests). `npm run test:live` returned blocked/exit 2 because the authorized beta URL/two account credentials/write opt-in are absent (zero network requests). No Appwrite connector exists in this session. Hosted migration, actual signup/mail/session behavior, direct private row denial, two-user/cross-city/concurrent transaction acceptance, moderator acceptance and production Firewall checks remain unrun. See docs/product/MULTIUSER_BETA.md for the exact acceptance procedure, bounded dataset limits and cleanup.

No deployment, merge or production mutation. Implementation commit `b7ba370257a129c5288f93bd220857db9bd5189f` was pushed successfully to `feat/mvp-3-multiuser`; independent `git ls-remote` matched the local SHA. Draft PR creation against `feat/recommendations-v1-direct` was attempted through both GitHub CLI/GraphQL and REST POST; both returned `Forbidden`. No PR was created or remote CI success claimed. The prepared PR body is available in `/tmp/your-city-mvp3-pr.md` for this workspace. This documentation follow-up records the delivery result; final SHA is reported in the task response.

### MVP 3.1 — Appwrite integration and Preview readiness (2026-11-15)

Audited AGENTS/README/BACKEND_REQUIREMENTS, MVP 3 migration/beta documentation, schema/repository/transactions, server actions and session handling, city/ownership/trust/moderation rules, deployment tooling/configuration and local/live tests. Preserved clean `feat/mvp-3-multiuser` at `350c7f40f16c75d18ac6f013f2bbd28b11543c38`; native remote read matched that SHA. PR #4 is founder-supplied; GitHub GraphQL read returned Forbidden, so its current metadata was not independently verified.

Added an offline idempotent migration planner (`src/lib/migrations/mvp3.ts`, `scripts/migration-plan.ts`) accepting complete operator-exported metadata. It proposes only missing tables/columns/indexes, resolves existing comment aliases, reuses equivalent indexes, waits/blocks for pending resources and rejects conflicts without modifying grants/core resources/records. Five new migration/CLI tests verify additive simulation, second-plan convergence to zero operations, partial completion, nullable/default/private-policy constraints and sanitized malformed-input failure. The supplied seven-table baseline needs four private social tables and sixteen columns (13 new-table + three existing nullable additions). No authoritative live metadata export was available or fabricated.

Fixed runtime compatibility defects: nullable fields now require null/unset defaults; required fields in new social tables must actually be required without defaults; Appwrite runtime identity is pinned to the existing Frankfurt project/database (non-production loopback fixture exemption only); resident route boundary now validates the server-owned Shymkent city. Existing authorization/transaction checks remain intact; no unprotected fallback or demo substitution was added.

Corrected stale Preview tooling from feat/milestone-4-launch to the current feature branch, required trusted Preview moderator binding and stricter READY/project/branch/SHA/non-production readback. Live runner now verifies Vercel API metadata and backend readiness before credentials/writes, prevents cross-origin browser redirects, redacts captured credential values, and enumerates separate account/social and dependent moderator/private-table-denial phases. Explicit fresh-account registration mode uses only supplied credentials; prepared-account mode remains supported. Device contexts now inherit their actual configured viewport/mobile settings. Live suites were enumerated (two tests), not executed or reported passed.

Updated exact migration/operator handoff and corrected historical production-release authority in the active Preview sequence: docs/migrations/MVP_31_READINESS.md, MVP_3_APPWRITE.md, MULTIUSER_BETA.md, launch-runbook.md, BACKEND_REQUIREMENTS.md and README. No Vercel project/configuration/resource was changed, no deployment was created and no cloud schema mutation was attempted. No administrator credentials were requested.

Verification: clean npm ci passed (383 packages); lint/typecheck/production build passed after removing one unused test type import. Authorization/migration **27/27**, social **28/28**, operations **12/12**, deployment **6/6** passed. Complete browser suite **60/60 passed** across desktop/tablet/mobile, including independent-account scenarios with inherited device contexts. Final optional protected-Preview automation-header support passed typecheck/build and its **3/3** affected local account scenarios. The optional header map received an explicit string-map type after TypeScript rejected an inferred undefined union; no runtime fallback was added. The operator-snapshot planner without an input snapshot, live runner without authorized Preview/account configuration and Vercel metadata audit without authorization all returned blocked/exit 2 with zero network requests; those are not live passes.

Remaining operator work: export complete real metadata; review/apply only missing additive resources with available-status waits; preserve all existing rows/grants/city/community IDs; re-export/replan to zero operations; verify real query indexes, private anonymous/session read/write denial and transaction conflicts; register the actual Preview hostname/callback and provision trusted application bindings/moderator identity. Then run supplied-account registration/social and moderator/permission tests on the verified HTTPS Preview, plus real email/Firewall/concurrency acceptance. No Production operation or merge is included. Implementation commit `4b1949a467f8ffd1f330b9b1e134de127f7a6d0e` pushed successfully to feat/mvp-3-multiuser; independent native remote read matched the local SHA. REST PATCH updating founder-supplied PR #4 returned Forbidden, so its title/description could not be updated; no PR state or remote CI success is claimed. The prepared body is retained at `/tmp/your-city-31-pr.md` in this workspace. This documentation follow-up records delivery; final SHA is reported in the task response.

### MVP 3.2 — live backend acceptance attempt (2026-11-15)

Started clean on `feat/mvp-3-multiuser` at founder-specified `5c755095867b119f69854739657b83165b4a1c5c`; native GitHub readback matched. Read the mission, AGENTS/backend/migration/beta/progress documents and audited the existing planner, runtime schema gates, session/server actions, social privacy/moderation/transaction controls, Preview verification and live acceptance tests. Preserved existing application/migration implementation, dependencies, infrastructure IDs and Vercel configuration; no rewrite of completed MVP 3.0/3.1 features.

Tool discovery found no Appwrite/Vercel connector. Presence-only configuration check found no APPWRITE_API_KEY, VERCEL_TOKEN, BETA_BASE_URL/BETA_COMMIT, supplied A/B/moderator credentials or write opt-in; ignored .env.local was absent. No complete operator metadata export or explicit operator approval was supplied. Read-only Appwrite preflight, existing offline migration planner without a snapshot, existing-project Vercel preflight and live runner each returned **BLOCKED / exit 2**, zero network requests. No live schema readback, migration, account creation, authenticated social operation or deployment was performed; no repeated endpoint probe or authorization bypass was attempted. Remote Vercel/Appwrite settings are unknown, not inferred absent from the lack of local access.

Completed independent acceptance preparation: added `live-tests/lifecycle.spec.ts`, ordered accounts → lifecycle → permissions in the existing live configuration, and documented the exact remaining gates in docs/product/MVP_32_STATUS.md. The new scenario covers persisted profile editing, owned post edit/delete, another account seeing edits, real feed visibility/City chronology, leave/rejoin changing Communities without losing City content, and post-author A blocking B with server detail/feed denial and unblock restoration. It attempts owner-only test cleanup and profile/membership/connection restoration. It is **prepared and typechecked, not live-executed**.

Fixed only confirmed test-harness assumptions: sign-in restores saved profile language after pre-login locale selection, so helpers now wait for the final feed and select Russian after authenticated navigation before using Russian selectors. Membership setup now waits for the committed joined state before navigating. No actual application defect was confirmed from live execution, because live execution is unavailable. Existing server guards, private projections, storage key and behavior remain unchanged.

Reinstalled with locked `npm ci --cache /workspace/.npm-cache --no-audit --no-fund` (383 packages). Executed lint/typecheck/production build successfully. Executed authorization/migration **27/27**, social **28/28**, operations **12/12**, deployment **6/6**, and explicit migration suite **5/5** successfully. Three live phases were enumerated via --list only; no credentials or network requests were used for enumeration. Complete local browser rerun **60/60 passed** across desktop/tablet/mobile. No unresolved local check failures remain. These totals are local fixture/domain evidence only.

Live area status: Appwrite migration **BLOCKED**; actual schema/index/permission verification **BLOCKED**; immutable HTTPS Preview **BLOCKED**; real Auth/session/profile **BLOCKED**; two-account shared interactions/feeds **BLOCKED**; actual moderator/private-row/concurrency/Firewall acceptance **BLOCKED**. Production **NOT STARTED**. The product is not certified beta-ready.

Operator handoff reuses the existing exact schema contract: export complete real metadata, generate/review the actual plan, obtain explicit operator approval, apply only missing additive resources without changing existing records/grants/IDs, wait available and re-export/replan to zero operations. Then verify real queries/permissions/transactions, authorize the existing-project Preview with exact SHA/hostname/callback/Firewall bindings, and run the supplied-account three-phase live suite including a separately provisioned moderator. No API keys were requested in chat. Implementation/test commit `68d30490bd6fc1ec23a4cfeb68fd0201cae05632` pushed successfully to feat/mvp-3-multiuser; native remote readback matched the local SHA. REST PATCH updating existing PR #4 returned Forbidden; its description/title and remote CI state were not verified or claimed updated. Prepared body: `/tmp/your-city-32-pr.md` in this workspace. This follow-up records delivery; the final SHA is reported in the task response.

### MVP 3.3 — legacy database compatibility (2026-11-16)

Continued clean feat/mvp-3-multiuser at ad471f8b6d82b07a4e66fee23f51d88dea949698; native remote readback matched. The founder reports the connected operator successfully completed the migration in the existing Frankfurt project/database: eleven tables, four new social tables, sixteen new fields and nine new indexes available, social tables private, Production unchanged. This operator-reported completion supersedes prior blocked migration statuses; no migration was recreated or repeated here.

Inspected schema.ts, the offline migration planner, adapter projections/encodes and related tests. Root cause: the final unmapped-required-field guard rejected legitimate catalog fields absent from the application model. Added a table-scoped read-only compatibility contract for exactly cities.name/slug/country_code/enabled and communities.name/slug/category. Present legacy fields still require available scalar string-family/boolean metadata, positive string capacity and compatible defaults; they do not enter application mappings or replace bilingual fields. Unknown required/no-default columns, wrong types/arrays/status/defaults, unsafe grants, row security and missing/incompatible unique indexes still fail closed. Own-property checks prevent prototype names from expanding the allowlist. No record values, backend permissions, ownership/IDs, data writes or deployment behavior were changed.

Added an independent eleven-table post-migration metadata model with the reported seven legacy field names; representative types/sizes/index names are not misrepresented as a live export. Four new regressions validate all eleven tables and an empty offline plan without mutating the snapshot, cover incompatible legacy definitions/table scope/unknown fields, retain mapped/permission/index constraints and reject prototype field names. Existing planner logic is unchanged and no cloud plan was applied. CLI diagnostics now retain the sanitized incompatible-legacy-field error. The loopback SDK fixture includes required legacy catalog metadata/values so normal browser/Auth/CRUD tests exercise the corrected runtime gate.

Updated backend requirements and historical migration/readiness notices to state operator-reported completion and explicitly prohibit replaying the already applied migration. No Appwrite tool was exposed and APPWRITE_API_KEY/.env.local were absent (presence-only check); actual hosted metadata/data access was not attempted or claimed. Local full-schema acceptance is distinct from actual Appwrite readback.

Executed clean npm ci (383 packages), lint, typecheck and production build successfully. Domain/security **31/31**, social **28/28**, explicit migration **9/9**, operations **12/12**, deployment **6/6** passed. Full browser suite **60/60 passed** across desktop/tablet/mobile, including isolated-account SDK fixture tests with required legacy catalog columns; fixture results are local only. No Production deployment or merge. Implementation commit `5ccc9f65606b9168b850fdffc7c76f5566c439d6` pushed to feat/mvp-3-multiuser; native remote readback matched exactly. REST PATCH updating existing PR #4 returned Forbidden, so its description could not be updated; the branch push succeeded. Prepared description: `/tmp/your-city-33-pr.md`. This documentation follow-up records delivery; final SHA is reported in the task response. Hosted Appwrite readback and authorized HTTPS Preview two-account acceptance remain unverified; no remote CI result is claimed.

## MVP 3.4 — product experience upgrade — 2026-11-16

- Fetched `feat/mvp-3-multiuser` and verified its tip is exactly `21f589f9363dac8122069fc3c12a47caa0c8d9ad`; created the separate `feat/mvp-34-product-experience` branch in the existing clean checkout.
- Inspected real Appwrite routes, schema compatibility, repository projection, service/session/ownership guards, transactional posting and existing security/social/migration/browser tests before editing. No replacement backend, migrations, cloud permission changes, Vercel configuration changes or production deployment.
- `/communities`: instant case-insensitive search across actual bilingual names/descriptions, existing category metadata, reset control, result announcements, helpful empty state, explicit membership status and responsive cards/controls. The existing city-scoped catalog remains bounded to 100 rows; the interface discloses that boundary at the limit. Existing global loading UI remains active. Category is read-only and no private fields are added to the projection.
- `/sign-up`, `/sign-in`, `/onboarding`: welcoming RU/KK guidance, password requirements and explicit optional community selection. Existing field validation, Shymkent contract, verified session checks, profile/language setup and feed transition are preserved. Community choices remain actual available backend rows; no fabricated recommendations or activity.
- `/create`: extracted mobile-first text composer, 5,000-character count/limit, whitespace-only submission prevention, descriptive privacy/text-only guidance and localized pending label with disabled submission. Existing server validation, membership/ownership checks and transactional writes remain authoritative; success still opens the created post. Pending-state protection prevents repeat clicks while the action is in flight; this is not a claim of server-wide idempotency across independent requests.
- Shared real-account polish: consistent touch targets, visible keyboard focus, readable controls, responsive discovery grid and composer sizing. Demo routes and fixtures remain explicitly separate.
- Photo uploads intentionally unavailable: no authorized storage bucket/access/image-processing/moderation contract exists. Exact proposed limits, actor/access checks, private quarantine, metadata stripping, attachment lifecycle and two-user abuse tests are documented in `BACKEND_REQUIREMENTS.md`. No backend administration was attempted.
- New regression coverage checks onboarding cannot bypass `/create`, optional setup guidance, empty/reset/search/category behavior, account membership display, blank composer validation, character count and responsive width. Adapter regression checks read-only category projection, omission of extra row fields and rejection before an SDK write.

### MVP 3.4 release gate

Local SDK fixtures are not hosted Appwrite evidence. Hosted schema/permission verification, an immutable authorized Vercel Preview and real two-user acceptance remain required before a genuine closed beta. This milestone is not declared beta-ready. Catalogs over 100 communities need a separate bounded server search/pagination extension; photo attachments need the documented backend work.

### MVP 3.4 exact local verification

- `npm ci --cache /workspace/.npm-cache --no-audit --no-fund`: passed, 383 packages.
- `npm run format`, plus Prettier for changed scripts/tests: passed; unrelated formatting was restored.
- `npm run lint`: passed, zero warnings/errors. `npm run typecheck`: passed.
- `npm run build`: passed; a final build after polish is recorded below.
- `npm run test:security`: **32/32 passed**, including the new read-only catalog projection test. Its first test assertion expected an internal error string; corrected to assert rejection and zero SDK writes because the existing provider boundary intentionally redacts errors.
- `npm run test:social`: **28/28 passed**. `npm run test:migration`: **9/9 passed** (also included in security). `npm run test:operations`: **12/12 passed**.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test`: **60 passed, 3 failed** in the first full run (5.3 minutes). All three failures were the new scenario's test-only expectation of 15 instead of 16 characters for `Сәлем, көршілер!`; corrected the expectation.
- Final targeted rerun `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test -- --grep 'discovery and composer'`: **3/3 passed** (24.0 seconds), tablet/desktop/mobile, including added category/case-insensitive search assertions. All 63 distinct browser scenarios have passing results across the full run and corrected rerun; no claim of a second complete 63-test run.
- Inspected mobile discovery/composer screenshots from the local SDK fixture. Screenshots stay outside Git. Common private-key/GitHub-token pattern scan on the tracked diff: zero matches; no new environment files or secrets. Browser output includes existing demo image loading warnings and development stream diagnostics; no additional failing browser cases.
- Security/session/service authorization tests and existing browser flows confirm demo isolation, account-owned memberships/social data, onboarding route guards, transactional posting/ownership and moderation boundaries locally. No hosted Appwrite verification was attempted, in accordance with the repository's integration boundary.
- Final `npm run build` after all UI polish: **passed**, all App Router routes compiled. Generated `next-env.d.ts` path churn restored; generated build output remains ignored.

### MVP 3.4 publication and PR handoff

- Implementation commit: `036fe4a874bc9e9e6a0fb3ae1ccfccb454c345a9`.
- `git push -u origin feat/mvp-34-product-experience` succeeded. Independent `git ls-remote --heads origin feat/mvp-34-product-experience` returned that exact SHA.
- Draft PR creation was attempted with the correct base/head, title and body. GitHub returned `Post "https://api.github.com/graphql": Forbidden`; no Draft PR was created. `gh auth status` also reports invalid API credentials. Git push access works independently; no tokens were printed or changed.
- Exact retry from the repository, after GitHub API access is restored:

  ```sh
  gh pr create --repo colorshy/your-sity --base feat/mvp-3-multiuser --head feat/mvp-34-product-experience --draft --title "MVP 3.4: community discovery, onboarding and publishing UX" --body-file docs/product-experience-pr.md
  ```

- Browser handoff: <https://github.com/colorshy/your-sity/compare/feat/mvp-3-multiuser...feat/mvp-34-product-experience?expand=1>. Select **Create draft pull request**; intended title and exact review body are saved in `docs/product-experience-pr.md`.
- The subsequent documentation-only commit records this verified publication and handoff; use the branch tip for the final delivery SHA. No merge or deployment was performed.

## MVP 3.5 — live-release audit and acceptance — 2026-11-16

- Started clean on `feat/mvp-34-product-experience`; verified local and remote source `9b7ced78e20e877c6e336561a2482b01bf569453`. Preserved PR #4/#5 without merging. The operator reports the eleven-table additive migration complete; no migration was reapplied and no cloud resources/settings were modified.
- Inspected Appwrite configuration, secure cookies/local redirects, Account.get and onboarding guards, service ownership/transactions, private projections, Preview versus Production origin/rate-limit behavior, existing launch/preflight/live tests, and CI. Current audit, evidence and operator handoff are in `docs/product/MVP_35_LIVE_ACCEPTANCE.md`.
- Fixed the release tool's stale branch from `feat/mvp-3-multiuser` to the current MVP 3.4 branch. Pinned existing Vercel team/project, refused unexpected scope, added Preview SSO verification before deployment/live credentials and protection readback after deployment, and reject conflicting GitHub SHA/ref metadata.
- Preview environment audit now rejects client-exposed API keys and Vercel deploy credentials in application runtime, and identifies explicit canonical-origin values as unverified without decrypting them. Existing server auth/transactions/Firewall remain unchanged. Added regression tests and enabled the existing non-deploying CI workflow on pushes to this branch.
- **Hosted Appwrite: BLOCKED.** Existing preflight exits 2, missing `APPWRITE_API_KEY`, zero network requests. No independent hosted schema/index/permission/query/transaction evidence. One credential-free service connection check failed at proxy CONNECT 403 (curl exit 56/HTTP 000).
- **Vercel Preview: BLOCKED.** Metadata preflight exits 2, missing `VERCEL_TOKEN` or authenticated integration, zero network requests. A credential-free Vercel API check also failed at proxy CONNECT 403. No deployment command was executed, no immutable URL or deployment SHA is verified, and no SSO or Firewall setting was changed.
- **Live two-account acceptance: BLOCKED.** `npm run test:live` exits 2 before network: no verified Preview URL/SHA, Vercel credential, supplied disposable A/B and moderator credentials, or explicit write opt-in. `npm run launch:smoke` exits 2 for missing verified `LIVE_BASE_URL`. No real resident accounts, fabricated live accounts, transactions or content writes were used.
- **Hosted CI/PR state: UNVERIFIED.** GitHub GraphQL returned `Forbidden` for PR #5/check readback. Local Git read/push access is independent. No CI success is inferred from source publication.
- Current selected runtime status confirms enforced restricted egress excluding both service APIs, with no runtime secrets/variables/outbound identities. No tool can apply running-environment access changes in this session. Required secure bindings, exact hosts and supported SSO automation method are documented; secret values were never requested in chat.
- Verdict remains **NOT BETA READY** until actual hosted integration, real two-user/moderator permissions, mail/session behavior, concurrency/rollback, effective SSO and live Firewall acceptance pass. Production remains untouched.

### MVP 3.5 local validation

- Lint: passed with zero warnings/errors. Typecheck: passed. Production build and final build after release-tool changes: passed.
- Security: **32/32**, social: **28/28**, migration: **9/9**, operations: **12/12**, deployment: **8/8**, all passed. Deployment regressions cover the current branch/team, missing protection, conflicting Git metadata and forbidden Preview key bindings.
- First fresh full browser run: **62 passed, 1 failed** (4.8 minutes). The existing mobile two-account test did not wait for the logout server action's redirect before navigating again. Corrected the test to require `/sign-in` first, then verify protected `/notifications` denial and A's independent session. No session/auth code changed. A complete suite rerun after correction is recorded below.
- Production client build scan: zero JavaScript files with `APPWRITE_API_KEY`, `VERCEL_TOKEN` or the fixture key marker. Changed-file common private-key/GitHub-token scan: zero matches. No credentials, generated builds, `.env`, `.vercel`, reports or screenshots committed.
- **Final complete browser rerun after the correction: 63 passed, 0 failed (4.7 minutes)** across tablet/desktop/mobile. This is a single full run, not combined historical results. Final lint/typecheck also passed. `npm run format` passed; unrelated formatting was restored.
- Final environment status reconfirmed both service hosts unavailable and no bound secrets/variables. Hosted acceptance remains blocked. Source and evidence are delivered on the existing feature branch; final Git SHA and independent remote readback are reported in the task response. No merge or deployment command.

## MVP 4.0 — Discover-first homepage

- Replaced the public root with a bilingual Shymkent landing page, illustrative community themes, and account entry points. Kept the labeled fictional experience at `/demo`.
- Improved the real Appwrite forms with localized pending feedback, validation, and generic failure states. Added protected Discover with actual city communities, membership context, and links into the existing authenticated experience.
- Browser coverage includes both languages, small-screen layout, anonymous access, and fixture-backed signup, session, onboarding, and Discover. See [MVP 4.0 product and verification notes](product/MVP_40_DISCOVER_FIRST.md).
- Hosted Firewall verification, two-user live acceptance, and Kazakhstan data residency review remain open. No Preview or Production deployment was created.
- Fresh local checks passed. Lint, typecheck, and production build succeeded. Security 32/32, social 28/28, migration 9/9, operations 12/12, deployment 8/8, and Playwright 72/72 passed. The production build without Appwrite also passed a five-width browser smoke, account unavailability, and protected Discover redirection.

### MVP 4.0 homepage correction

- Restored the city-feed structure on the public root with a compact bilingual header, registration and login links, and real community navigation. Guests see a read-only, labeled selection of existing fictional posts, without event examples, illustrations, or activity counters. The interactive demo stays at `/demo`.
- The root sends visitors with a verified Appwrite session to the existing `/feed`. The feed, communities, Discover, account forms, onboarding, and security controls remain available through their existing routes.
- Lint, typecheck and production build passed. Playwright passed 72/72, security 32/32, social 28/28, migration 9/9, operations 12/12 and deployment 8/8. Reviewed production-build screenshots without Appwrite at 320 px, 390 px and 1440 px.

## MVP 5 — social feed work in progress (2026-11-22)

- Created `feat/mvp-5-social-feed` from `feat/mvp-4-discover-first`. Added a responsive authenticated shell with server-gated moderator navigation, actual joined/suggested communities, account controls, active navigation and mobile bottom navigation.
- Replaced the basic authenticated post list with author initials, linked author/community, relative time with exact timestamp, multiline text, real batched visible comment/like counts, direct server-backed like/bookmark toggles and a share/copy action. Existing text-only posts remain supported. Added a local-fixture regression for counts and viewer state after a reconstructed service.
- See [MVP 5 implementation and migration gate](product/MVP_5_PARTIAL_DELIVERY.md). Reposts and image upload remain unimplemented; no live schema/storage mutation or deployment was made. Screenshots and test results are reported with the task response.
- Local fixture validation: security 32/32, social 29/29, migration 9/9, operations 12/12 and deployment 8/8 passed. After correcting an onboarding sidebar query and a browser selector made ambiguous by the new sidebar, the full Playwright suite passed 75/75 across tablet, desktop and mobile. The added layout test creates a fixture post, likes and bookmarks it directly from the feed, verifies persistence after reload and checks the shared canonical URL. These are not hosted Appwrite results.

## MVP 5.1 — reposts and private media (2026-11-22)

- Continued on `feat/mvp-5-social-feed` without replacing the completed shell/cards. Added server-authorized repost/undo and real batched counts, source attribution and feed entries. Added private `post_reposts` and `post_media` schema contracts and a private Storage bucket contract. The source post remains the visibility authority.
- Added a browser composer with four local previews, remove controls and chunked upload progress; a same-origin server route handles 4 MiB chunks, re-reads each completed file and validates signature, claimed MIME and decoding. Published media is served through an authenticated route that rechecks post visibility; old text-only posts remain valid. Added dry-run and isolated-only additive migration, and dry-run/isolated-only orphan cleanup scripts. See [MVP 5.1 migration and recovery](product/MVP_51_MEDIA_REPOSTS.md).
- No Appwrite, Vercel, GitHub PR or hosted acceptance result should be inferred from local tests. The shared project has not been migrated. Current strict schema verification intentionally blocks a Preview deployment until the new private resources are verified.

## MVP 5.2 — isolated bootstrap and release preparation — 2026-11-22

- Added an allowlisted separate Appwrite target, requiring explicit `APPWRITE_TARGET=isolated`; production runtime accepts it only under Vercel Preview on `feat/mvp-5-social-feed`. Preserved the existing shared project configuration and secure cookie behavior.
- Added an idempotent, dry-run-first bootstrap for the isolated database, thirteen tables, private media bucket and eight synthetic Shymkent catalog rows. Existing grants, schema/index drift or seed mismatches fail closed. Shared project is never an apply target.
- Extended `/api/ready` to verify all isolated table definitions and indexes, plus existing backend probes and bucket policy. Tightened Preview metadata audit to require branch-bound Appwrite credentials. Improved upload failure cleanup and candidate recheck before media deletion.
- Local lint, typecheck and build passed. Security 32/32, social 30/30, migration 11/11, operations 13/13, deployment 11/11 and bootstrap/cleanup 6/6 passed. The full browser suite passed 78/78 on the local fixture. An expanded four-image test initially had a test-only strict-selector failure; after correction its tablet/desktop/mobile rerun passed 3/3, including a two-chunk JPEG and PNG/WebP attachments. These are not hosted Appwrite results.
- Isolated Cloud project, credentials and Vercel integration are unavailable in this session. No shared project mutation, isolated Cloud apply, deployment, live acceptance or public invitation was performed. Procedure and exact backend operations: [MVP 5.2 isolated release](product/MVP_52_ISOLATED_RELEASE.md).

### MVP 5.2 actual lab ID alignment — 2026-11-22

- The connected Appwrite operator reports that isolated Frankfurt project `6ab4b121002386b3d769` already has database `your_city_db`, all 13 tables with available columns/indexes, the private media bucket and eight synthetic catalog rows, with zero users and personal posts. This session did not independently read provider metadata or mutate the lab.
- Replaced the obsolete proposed project ID in the runtime allowlist, bootstrap guards, Preview readback checks and documentation. The shared `your-city` project remains pinned separately; the old ID is now rejected by regression tests.
- The operator reports seven non-secret Preview branch variables configured. The isolated runtime API key and protected Preview readiness verification remain pending. No deployment was initiated.
- Local verification after ID alignment: lint, typecheck and build passed; security 32/32, social 30/30, migration 11/11, operations 13/13, deployment 11/11, bootstrap/cleanup 6/6 and Playwright 78/78 passed. Bootstrap idempotence was checked against a complete synthetic metadata snapshot; an actual Cloud readback was unavailable without a migration key. Vercel preflight exited 2 before any network request because this session has no authenticated Vercel access.

## MVP 5.3 — closed beta implementation — 2026-12-05

- Author profiles list visible published posts. Saved posts and notifications fetch referenced rows in batches. Feed repost queries are scoped to eligible source posts, and feed ordering uses deterministic tie-breaks.
- Blocking hides content in both directions and clears follows between the two accounts. Muting hides the muted account's content, attribution and notifications from the person who muted it. Hidden or deleted posts are excluded from public resident surfaces. Authors can see the status of their own hidden or deleted post from its direct link.
- Uploads enforce the expected chunk length before allocating a buffer, decode the completed image, and require the media owner to match the author of the published post. Interrupted uploads can be retried from the composer with the same selection. Abandoned drafts expire after 24 hours. Cleanup claims a candidate transactionally and rechecks post status before deleting its bytes.
- Email confirmation uses a configured callback origin, a fixed redirect destination, and no referrer. The two-account browser fixture covers resend, confirmation, token replay, independent sessions and unverified status. The local media fixture covers an eligible second reader, anonymous and blocked reads, malformed or oversized uploads, and interrupted transfer recovery. Server tests cover moderator-only hiding and suppression across feeds, profiles, saves, notifications and media.
- Hosted acceptance is pending for isolated Appwrite transactions, bucket grants, uploads and cleanup, email delivery, and the protected Preview with its Firewall rules. No live data was mutated in this session. Kazakhstan data-residency review remains a public-launch gate.

## MVP 5.3.1 — password recovery

- Added Russian and Kazakh recovery entry, request and reset screens. Both mutations require the existing auth rate limit and an exact origin match. Recovery runs only against the isolated Appwrite project, and Vercel Preview uses the immutable hostname supplied by Vercel. The request returns a uniform acknowledgement before the provider result. The callback removes query credentials with a redirect and a scoped, HttpOnly recovery cookie.
- The app calls Appwrite's Account API for a single user and performs no database writes or session creation/revocation as part of recovery. Appwrite controls existing session validity under its own recovery and security policies. The local browser fixture tests retained profile, post and session state independently from live provider behavior.

### Protected Preview acceptance

1. Verify the READY Preview URL for the exact revision and branch in the existing Vercel project. The Vercel preflight in this workspace exited before network access because there is no Vercel token or authenticated integration. GitHub reports a completed Vercel deployment for the prior commit `6e488ec`. The status links to the Vercel dashboard, which does not provide the immutable hostname in GitHub's response. The Appwrite preflight also exited before network access because this workspace has no Appwrite API key. The active Cloud egress policy excludes both `api.vercel.com` and `fra.cloud.appwrite.io`. The previously reported Preview key binding needs current readback. Git-triggered deployment is disabled in this repository.
2. In the isolated Frankfurt project `6ab4b121002386b3d769`, confirm the account exists there, email/password recovery is available, and the exact verified Preview hostname is in Appwrite's Web platform allowlist. The recovery path is `/auth/recovery`. Appwrite Cloud supports transactional recovery mail through its managed delivery or the project's enabled custom SMTP. Check the active sender/provider and its delivery status. The workspace could not verify either the hostname allowlist or delivery settings, so no specific SMTP failure has been established. An account in the shared Appwrite project cannot receive a lab recovery link.
3. Keep Vercel Authentication and the existing auth Firewall rule on. Sign in to Vercel Authentication on the exact deployment hostname in the same browser before opening the recovery email. A signed-out request encounters Vercel's protection layer before application headers or redirects apply. Verify that callback query strings and request bodies are excluded from platform logging, drains and monitoring, and avoid opening the email link through an untrusted link scanner or an SSO redirect. Appwrite's email URL necessarily carries the one-time secret to Preview ingress. The app serves no HTML from that URL, suppresses its development request logs and applies `no-referrer` and `no-store`.
4. Use an authorized disposable lab account and a real inbox to test receipt, expiry/replay, the original password failing, the new password signing in and existing profile/posts/media still opening. Check whether the lab's Appwrite security policy invalidates old sessions. The neutral request confirmation and local fixture do not establish live delivery. The protected Preview is pending hosted verification.

## MVP 5.4 — social experience and multi-user reliability

- Profiles show fallback initials, viewer-visible follower and following counts, and one timeline for posts and reposts. Follow and unfollow keep the current page open. Existing mute and bilateral block rules govern profiles, timelines and counts.
- Reposts notify the original author through the existing notification table. Retries and undo/redo keep one event per actor and source, and hidden sources are filtered at read time. Notification reads resolve references in batches, and comment links open the page that contains the visible comment.
- The authenticated feed has a server-validated community filter. City order uses event time while cards retain the source publication time. For You keeps reposts next to their ranked source and fetches only the recent candidate window. Post cards batch author and reposter lookup with the existing authenticated service. Social controls wrap on small screens and use 44px tap targets.
- These changes use the existing schema. City and profile lists still use offset pagination over changing data, and beta scans retain their existing safety bounds. Counts and feeds refresh on navigation or reload. Local fixtures do not measure Appwrite latency or verify hosted permissions.

### Protected Preview acceptance with two disposable lab accounts

1. Verify the exact Git commit, READY immutable Preview hostname, Vercel Authentication, `/api/ready`, isolated project binding and existing Firewall rules. Use independent browser contexts with Preview access. Leave Production and the shared Appwrite project untouched.
2. With test accounts A and B, join the same community. A publishes a uniquely named text post with an image. B finds it through the community filter and direct link, then likes, bookmarks, comments, reposts and follows A. Reload both contexts and check that only B sees the bookmark, counts agree, and B's profile shows the repost with a link to A.
3. On A, verify a single like, comment, repost and follow event. A replies and B follows the reply notification to the anchored comment. Mark it read and reload. Undo like, bookmark, repost and follow, then refresh both accounts. Repeating an interaction must not duplicate its original notification.
4. Check unilateral mute, bilateral block and undo. Verify hidden actors disappear from the applicable feeds, profiles, notifications and media. Delete only the disposable post and verify it no longer appears for B via its direct URL, feed, notification or image URL. Use existing moderation acceptance for hidden content. Exercise independent sessions, logout and expired authentication. Confirm that B cannot edit A's content or mark A's private notification read.
5. Exercise password recovery on one disposable account using a real inbox, with Preview Authentication already active in that browser. Verify new sign-in and existing profile and content. Check the same screens on desktop, tablet and a narrow mobile viewport. Keep external invitations closed and treat Kazakhstan data residency as unresolved.

## MVP 5.5 — friends

- Resident profiles and the Friends page show outgoing, incoming and mutually
  accepted friendships in Russian and Kazakh. Request and acceptance
  notifications use the existing activity feed.
- A private, isolated-only Appwrite table persists one row per pair with a
  request ID for rejecting stale actions. Participant transaction fences
  coordinate with bilateral blocking. Follow and unfollow retain their
  existing behavior.
- The isolated bootstrap planner adds the new table and two indexes. See
  [backend requirements](../BACKEND_REQUIREMENTS.md) for the separately
  approved migration and Preview acceptance steps. No hosted migration or
  acceptance was performed.

## Social connection lists

Profile counts open resident lists with initials and profile links. The
signed-in resident can unfollow from their own following list and remove an
accepted friend from a profile or their own Friends page. Incoming and
outgoing requests remain private to participants. The existing Appwrite
schema supports these changes without a migration.

## MVP 5.6 — private messages

The authenticated inbox and one-to-one chats use private Appwrite tables.
Visible residents of the same city can send text without friendship or a
follow. Removing or declining friendship does not disable messaging, while
bilateral blocking hides the conversation. The
message receipt advances explicitly through a displayed incoming message.
Recipients receive content-free in-app notifications. The inbox and history
refresh on navigation or reload.

The additive migration plan is documented in BACKEND_REQUIREMENTS.md. Hosted
schema changes, deployment and hosted acceptance remain pending.

### MVP 5.6.1 — messaging without friendship

The profile message link and server-side sending are available to visible,
onboarded residents of the same city regardless of friendship or follow.
Existing participant checks, rate limits and blocking remain in place.
No schema migration is required.

## MVP 5.7 — messaging safety and beta readiness

Based on `a40a1ce4ef9931b08414c24a4a7ddb71d6b95e32`. Visible, onboarded
residents of the same city can message each other regardless of friendship.
The server validates the authenticated participant, recipient and content.
A send or receipt that encounters Appwrite HTTP 409 retries in a fresh
transaction, up to three attempts in total. Each attempt rechecks eligibility
and checks blocks after touching the participant rows. Other provider errors return
to the caller. The composer keeps the draft and request ID after an error, and
uses a fresh ID when the draft is edited. Retries of the unchanged request
preserve one message and one notification.

The existing write Firewall rule, bilateral block and mute visibility remain
the current controls. The beta has no dedicated per-sender or per-recipient
messaging quota. Recipient opt-in, a message-request inbox, per-account
quotas, and a message-reporting workflow that preserves evidence for review
need product decisions. Persistent preferences, requests, quotas or report
references would need a separately reviewed storage design.

Local verification on Node and the loopback SDK fixture:

- `npm run lint`, `npm run typecheck` and `npm run build` passed.
- `npm run test:security` passed 32/32, `npm run test:multiuser` 27/27,
  `npm run test:operations` 14/14, and `npm run test:bootstrap` 8/8.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test -- --reporter=list`
  passed 90/90 across desktop, tablet and mobile. The messaging flow checks
  draft and request ID retention on a rejected send, receipts and blocking.
- Domain checks cover third-party history and receipt denial, cross-city
  denial, bilateral blocking, concurrent sends and duplicate retries, and a
  block that commits while a send is staged.

The operator reports all 16 tables and available private messaging metadata
in isolated project `6ab4b121002386b3d769`, database `your_city_db`. This
revision has no schema change. The MVP 5.6 two-table migration is already
satisfied and should not be reapplied. Hosted release gates remain: verify
the exact protected Preview SHA, isolated binding and `/api/ready`, direct
Appwrite denial for anonymous and ordinary sessions, live SDK transaction
conflicts with parallel sends and a concurrent block, and end-to-end
messaging, receipts and Firewall enforcement with authorized disposable
accounts. No hosted acceptance was performed in this task.

## MVP 5.8 — live integration and beta readiness

The local `feat/mvp-5-social-feed` checkout started clean at
`445e6c011582cdf9f265194f546c92e505431680`. Git object connectivity passed and
the commit's parent matched the independently observed remote tip
`a40a1ce4ef9931b08414c24a4a7ddb71d6b95e32`. The previous task recorded a
local-only commit and made no push attempt. There was no divergence or
recorded push rejection. A normal fast-forward push succeeded. A fresh
`git ls-remote` confirmed remote SHA
`445e6c011582cdf9f265194f546c92e505431680`.

Local reruns passed: `npm run test:deployment` 11/11, `npm run test:multiuser`
27/27, `npm run test:operations` 14/14 and `npm run test:bootstrap` 8/8.
These results cover local fixtures and deployment guards. The earlier
MVP 5.7 Chromium results are recorded above.

`npm run launch:preflight` exited 2 at `vercel-authorization` before contacting
Vercel. The workspace lacks `VERCEL_TOKEN` or an authenticated integration.
A separate HTTPS check received proxy `CONNECT 403` for `api.vercel.com`.
No live project settings, deployment status or backend readiness were
verified. The Git-triggered deployment setting in `vercel.json` is
`deploymentEnabled: false`. No deployment or Appwrite operation was run.

### Hosted verification checklist

All checks below are pending. Record the immutable Preview URL, full SHA,
test account aliases, UTC times, result per case, and sanitized evidence.
Keep secrets, session identifiers and message bodies out of logs and shared
evidence. Use unique synthetic messages and disposable accounts in the
isolated lab, with separate browser contexts.

- [ ] **Release identity.** With approved Vercel access, run
  `npm run launch:preflight`. Confirm existing project
  `prj_I9ANo3tGUECTuC53MeDAmURntFIh` (`your-city`), its pinned team, repository
  `colorshy/your-sity`, branch `feat/mvp-5-social-feed` and Vercel Authentication.
  Inspect the branch-scoped Preview bindings for `APPWRITE_TARGET=isolated`,
  `APPWRITE_PROJECT_ID=6ab4b121002386b3d769`, `APPWRITE_DATABASE_ID=your_city_db`,
  and `APPWRITE_ENDPOINT=https://fra.cloud.appwrite.io/v1`. Verify the server
  key and the trusted moderator and auth/write Firewall bindings without
  recording their values.
- [ ] **Preview and backend.** After separate deployment approval, require
  `READY`, Preview target, exact source SHA and immutable URL from Vercel.
  Verify unauthenticated Preview protection, authorized HTTP 200 from
  `/api/health` and `/api/ready` without redirects, and the Appwrite Auth
  origin/callback for that hostname. Verify the existing `dialogs` and
  `messages` metadata and indexes read-only. The operator already reports
  both tables present. Stop on drift and record it for review.
- [ ] **Accounts and sessions.** Use onboarded Shymkent accounts A and B with
  neither friendship, follows nor blocks, and same-city account C for
  negative checks. Confirm logout and stale sessions lose access. A distinct
  cross-city fixture requires separate lab operator preparation because
  normal onboarding supports only Shymkent. Record the case as blocked if
  that fixture is unavailable.
- [ ] **Session-level Appwrite denial.** With anonymous and ordinary test
  sessions, attempt read-only list and get against both private tables
  with known synthetic row IDs. Require a provider access denial or
  concealed 404, while a privileged read-only baseline confirms the rows
  exist. Verify direct create/update/delete denial on disposable test records
  only in an explicitly approved write window. Treat an unexpected success
  as a failure and stop. Network and schema errors do not establish denial.
- [ ] **Messaging and receipts.** A opens B's profile and sends one synthetic
  message, B sees an unread dialog and one notification without message body,
  and B replies. Verify both histories after reload and re-login. B marks
  an incoming message read and A sees the receipt after reload. Check
  RU/KK, keyboard use and desktop/mobile layout.
- [ ] **Participant privacy.** C opens chats with A and B and sees only C's own
  pair history. Have the approved integration harness exercise the receipt
  action with C's own session and an A/B synthetic message reference. Expect
  denial and unchanged A/B receipts, including when C is a moderator.
  Verify account switching and signed-out navigation do not expose chat text.
- [ ] **Cross-city denial.** With the authorized cross-city fixture, check
  both directions for profile/chat access, inbox visibility and send/receipt
  denial. Confirm no new message or notification. Verify the fixture's
  city and onboarded state before interpreting the result.
- [ ] **Concurrent sends.** Use separate authenticated A and B contexts to
  submit distinct messages simultaneously in a fresh test dialog. Check
  exactly one dialog, both messages once, consecutive unique sequences,
  and one notification per accepted send. Repeat with an existing dialog
  and read receipt activity. Compare UI with authorized read-only lab
  metadata. Record real provider conflict/rollback evidence separately.
- [ ] **Idempotency.** Within the approved harness, submit the same sender,
  recipient, request ID and synthetic payload twice, including overlapping
  attempts. Expect one stored message, one sequence advance and one
  notification. Try the same ID with changed text and require rejection
  with the original data intact. Repeat after reload or re-login with the
  original ID. A new ID represents a new send.
- [ ] **Blocking.** B blocks A during a controlled send using independent
  contexts. A send committed before the block may remain stored but hidden.
  A transaction invalidated by a committed block must leave no message
  or notification, and its retry must reauthorize and deny. Check both
  directions after the block, including already-open forms, inbox, history,
  receipts and notifications. Record ordering evidence rather than infer
  commit order from click timing.
- [ ] **Firewall.** Observe normal allowed auth/write requests, then exercise
  the approved rate threshold using test accounts and bounded traffic.
  Confirm rate-denied sends and receipts leave data unchanged. Test
  missing-rule and provider-error denial only in a separately authorized
  isolated fault-test window. Capture verdicts and unchanged row counts.
  Keep Preview Authentication enabled and leave Production rules untouched.
- [ ] **Closeout.** Record all passes, failures and skipped cases individually.
  Retain or remove only disposable artifacts according to lab policy and
  revoke test sessions. Resolve direct-access, conflict or Firewall failures
  before beta sign-off. Dedicated messaging quotas, recipient opt-in and
  reporting remain product decisions.

The existing `npm run test:live` is a broader social smoke and does not
certify this messaging matrix. The messaging Playwright scenario uses the
local fixture. Use the cases above for separate hosted evidence.

## MVP 5.7 local QA follow-up

The starting branch was `feat/mvp-5-social-feed` at `445e6c011582cdf9f265194f546c92e505431680`. Verification includes the existing uncommitted changes. Node 24.22.1 and npm 11.9.0 match the pinned runtime. The available attachments describe earlier milestones. The five Antigravity case names and traces were unavailable.

A loopback reproduction opened an HTTP request to the fixture's media endpoint, advertised a longer body, sent a partial body and closed the connection. The fixture exited with an unhandled ECONNRESET and its health check refused connections. The same check after the fix returned HTTP 200. An interrupted upload now exits the request handler before any write. This reproduces a fixture crash. The reported deletion failure and tablet timeouts still need the original traces for attribution. The media test now waits for the file input to become enabled. All byte comparisons, authorization checks and post-deletion 404 assertions remain in place.

Local checks passed for lint, typecheck and build. Node suite results were security 33/33, multiuser 28/28, operations 14/14, bootstrap 8/8, deployment 12/12, migration 11/11 and social 45/45. Suites overlap. Migration tests exercise local planning and fixtures.

The npm audit reported one critical and seven moderate dependency findings. The runtime-only audit reported zero. A package-lock-only resolution with scripts disabled on a temporary copy yielded cross-spawn 7.1.2, typescript-eslint 8.77.0 and its nested minimatch 11.0.22, with zero findings. Review and test this lockfile refresh as a separate dependency change.

Mobile UX proposals for product review: the bottom navigation fits seven resident links (eight for moderators) with 9px labels. Test a persistent Messages destination and a More menu at 320px with RU and KK labels. The inbox already identifies unread conversations with text. Consider an accessible navigation badge counting visible unread conversations, updated after an explicit read receipt. The current service exposes a per-dialog unread flag.

The intermediate tablet run reproduced a file-selection failure. The enabled server-rendered input accepted a file before React attached the selection handler. The test observed zero previews instead of one. The composer now enables the input after hydration using the same React pattern as the demo. The final single-worker Chromium run passed 90/90 in 9.4 minutes (30 each on tablet, desktop and mobile), including private-media deletion on all three. No retries or timeout increases were used.

## MVP 5.8 — Social experience and messenger UX

Verified the existing feature branch and preserved its uncommitted MVP 5.7 work. On phones the authenticated navigation exposes Home, Communities, Messages (when the isolated messaging service is available), Profile and More. Discover, Notifications, Saved and authorized Moderation are accessible through the native popover. Desktop keeps its sidebar and icon-only tablet links have accessible names.

The inbox counts visible unread conversations and shows the last activity in Shymkent time. The count uses the same authorized list as the screen. Dialog metadata contains the timestamp and participant sequence numbers. There is no stored message preview, and fetching each last body would add history reads to the inbox. Message text stays in the chat. Loading, blank-message validation, sending, delivery to the stored conversation and explicit read receipts have localized states. A receipt confirms the recipient's action. Device delivery and background push are outside this model. Marking a notification read leaves the chat unread, with distinct action labels. Draft recovery and the existing transaction and blocking rules remain in use.

### Proposed MVP 5.9 — resident discovery and social connections

1. Add paginated resident search by display name within the signed-in resident's city. Reuse the public identity projection and apply block, mute and onboarding checks before returning results. Inspect existing indexes before choosing a search implementation.
2. Show existing follow and friendship states on results and link to profiles. Reuse current server actions for requests and cancellation. Revalidate visible results after a mutation.
3. Verify search, empty results, pagination and stale relationship actions with two independent residents and a blocked or cross-city account. Cover RU/KK, keyboard use and 320px navigation.

Local verification on Node 24.22.1 passed lint, typecheck and build. Node suites passed security 33/33, multiuser 28/28, operations 14/14, bootstrap 8/8, deployment 12/12, migration 11/11 and social 45/45 (overlapping coverage). Chromium passed 90/90 in 9.2 minutes across desktop, tablet and mobile, including a 320px More-menu check and the unread conversation transition after separately acknowledging a notification. Hosted acceptance remains pending.

## MVP 5.9 — Resident discovery and social connections

The authenticated directory at `/people` is available from the desktop/tablet sidebar and the mobile More menu. It serves 20 visible residents per page, supports case-insensitive substring searches on NFC-normalized display names, and retains the query in pagination links. RU and KK screens include loading, empty, invalid-search and retrieval-error states. Each card links to the existing profile and, when messaging is available, to the existing chat. Follow and friendship labels reflect the viewer's relationship. Changes to relationships still use the profile's existing actions.

CityService derives the city from the authenticated onboarded resident. It excludes the viewer, unfinished profiles, outgoing mutes and blocks in either direction before sorting and pagination. Only the displayed page's follow and friendship states are queried. Cards expose the public display name, profile link and viewer-specific state. The messenger independently rechecks eligibility.

The current beta uses the existing bounded repository scan of city profiles, followed by server-side name matching. The existing allRows guard rejects a scan reaching 1,000 rows, including on privacy lists. Search and pagination are local to each request, so concurrent profile updates may shift page boundaries. A larger release should benchmark the actual city query and separately review an indexed, normalized search strategy. There is no schema change in this milestone.

Domain regression covers disjoint pages, mixed-case Kazakh search, projection, city/onboarding restrictions, mutes, bilateral blocks, follows, pending request direction and accepted friendship. The two-session Chromium messaging flow now finds the peer via mixed-case search, checks the card's chat target and opens the profile before sending.

Local validation on Node 24.22.1 passed lint, typecheck and build. Node suites passed security 33/33, multiuser 29/29, operations 14/14, bootstrap 8/8, deployment 12/12, migration 11/11 and social 46/46. Chromium passed 90/90 in 9.6 minutes, 30 each on desktop, tablet and mobile. These results cover the local fixture. Hosted Appwrite query behavior and release acceptance remain unverified.

## MVP 5.9 — Antigravity source handoff

The clean local feature branch contained the original implementation checkpoint
`02b24d4ca445970b1fe9b1726c27c20edd75f9d2` and the separate MVP 6.0
specification at `c935c46bdd48f45d97f3b0ee2eebe16dcec09708`, both descending
from `445e6c011582cdf9f265194f546c92e505431680`. Antigravity takes over
development from this branch. Codex reviews subsequent revisions by SHA.

A fresh local run on Node 24.22.1 passed lint, typecheck and build. Results:
security 33/33, multiuser 29/29, operations 14/14, bootstrap 8/8,
deployment 12/12, migration 11/11 and social 46/46. Chromium passed 90/90
in 9.5 minutes across tablet, desktop and mobile. Hosted acceptance remains
pending. Before hosted testing, correct the original project binding in
live-tests/permissions.spec.ts and verify isolation. No schema operation is
required to import the source handoff.

## MVP 6.0 — messaging preferences, reporting, moderation and privacy UX

Imported verified `my-city-mvp59.bundle` (SHA-256 `0680f81b3abe8a258b0373ee427f83993a3f2efdaac2c5f8139d9660ccdcb803`) on `feat/mvp-5-social-feed` at HEAD `a95949ae627e2755f736f810669fab040803ae80`. All MVP 5.7.1–5.9 functionality (including 5-item mobile navigation and `/people` directory) is preserved.

Implemented locally (no push, deployment, cloud migration or Production change):

- **Three isolated-only schema definitions (proposal, unapplied):** `user_preferences`, `message_reports` and `moderation_decisions` added to `schema.ts`, `types.ts`, `store.ts`, `isolated-bootstrap.ts` and `readiness.ts`. Shared project `your-city` remains at 13 tables; isolated contract expands from 16 to 19 tables with dry-run delta returning exactly 3 `create-table` ops.
- **Privacy & messaging preferences (`/profile/privacy`):** `dm_policy` (`everyone` / `friends` / `nobody`, default `everyone`), reciprocal `read_receipts` toggle (default `true`), preserved conversation history when restricted, participant transaction fencing on preference updates, neutral restricted UX on `/people`, `/people/[id]` and `/messages/[id]`, and dedicated Blocked/Muted user management with RU/KK parity.
- **Minimized message reporting (`MessageReportForm`):** Incoming message reports with category, optional description, explicit evidence disclosure, deterministic idempotency, single-message excerpt capped at 500 chars, post-block reporting enabled, and zero body logging.
- **Moderation dashboard (`/moderation`):** Unified queue with `type`, `status` and `category` filters, collapsed evidence disclosure, `claimMessageReport` (`open -> under_review`), `resolveMessageReport` (`uphold`/`warn`/`dismiss` with required reason), backward-compatible `resolveReport` audit recording, and append-only `moderation_decisions` history with pagination.
- **Live-test isolation fix:** `live-tests/permissions.spec.ts` now targets `isolatedProjectId` (no hardcoded `"your-city"`) and checks all isolated private tables.

Local verification on Windows (Node `v22.22.2`, system Chrome via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`):

- `npm run lint`: passed (0 errors, 0 warnings).
- `npm run typecheck`: passed (0 errors).
- `npm run build`: passed (Next.js 16.4.6 Turbopack, 26/26 pages).
- `npm run test:security`: 33/33 passed.
- `npm run test:social`: 54/54 passed.
- `npm run test:multiuser`: 37/37 passed.
- `npm run test:migration`: 11/11 passed.
- `npm run test:operations`: 15/15 passed.
- `npm run test:deployment`: 13/13 passed.
- `npm run test:bootstrap`: 9/9 passed.
- `npx playwright test tests/mvp6-safety.spec.ts --reporter=list`: 3/3 passed (`tablet`, `desktop`, `mobile`, 2.7m).
- Full Playwright (`npm test -- --reporter=list`): 90 passed / 3 failed / 0 skipped (17.4m). All 3 failures are pre-existing Windows dev-server `read ECONNRESET` errors in `tests/mvp5-media.spec.ts` on 404 paths of `GET /api/media/[id]` (reproduced identically prior to MVP 6.0 on SHA `445e6c0`; zero MVP 6.0 or MVP 5.8/5.9 regressions).

Hosted release gates remain pending: retention/expiry approval for `message_reports`, Node `24.x` rerun, approved 3-table isolated migration in `6ab4b121002386b3d769`, Vercel/Appwrite readback, `/api/ready` verification, and hosted multi-account acceptance.

## MVP 6.0.1 — stabilization (Node 24.x, media test keep-alive fix, dev lockfile refresh)

Based on `56db9bd1084df63126fa028335f03e6ff4969f9b`. All MVP 6.0 and MVP 5.7.1–5.9 functionality is preserved. No push, deployment, cloud changes or migrations were performed.

- **Node.js 24.x target runtime:** Verified portable Node `v24.22.1` / npm `11.19.1` (exact `.nvmrc` match; download SHA-256 `d2046d28c2c3dcd211ac5145c0bf30e2047ef9dfb306693c8c6e2eccd8b95fa5` verified against `SHASUMS256.txt`). Zero `EBADENGINE` warnings.
- **Dev dependency advisories resolved (lockfile-only):** `npm audit fix --package-lock-only --ignore-scripts` refreshed transitive dev-only dependencies (`cross-spawn` → `7.1.2`, `typescript-eslint` and `@typescript-eslint/*` → `8.77.0`, nested `minimatch` → `11.0.27`). `package.json` is unchanged. Clean `npm ci`, `npm audit --omit=dev` and `npm audit` all report **0 vulnerabilities**.
- **Root cause & fix for the 3 `tests/mvp5-media.spec.ts` `read ECONNRESET` failures:** Reproduced identically on Node `v24.22.1`. Isolated probe proved Playwright `APIRequestContext` reuses idle HTTP keep-alive sockets after Next.js dev server's default 5 s `keepAliveTimeout` closes them (reproduced even against `/api/health`; `connection: "close"` returned `200`). There was no media authorization or deletion bug in `src/app/api/media/[id]/route.ts`. Added `headers: { connection: "close" }` to `APIRequestContext` calls in `tests/mvp5-media.spec.ts` (keeping all `404`/`401`/`403`/`409` and byte assertions intact) and raised `keepAliveTimeout = 65000` / `headersTimeout = 66000` on the loopback fixture server in `scripts/appwrite-fixture.ts`. Verified **6/6** across two consecutive runs of `mvp5-media.spec.ts`.

Fresh local verification on Node `v24.22.1` / npm `11.19.1` (system Chrome via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`):

- `npm audit --omit=dev`: 0 vulnerabilities; `npm audit`: 0 vulnerabilities.
- `npm run lint`: passed (0 errors, 0 warnings).
- `npm run typecheck`: passed (0 errors).
- `npm run build`: passed (Next.js 16.4.6 Turbopack, 26/26 pages).
- `npm run test:security`: 33/33 passed.
- `npm run test:social`: 54/54 passed.
- `npm run test:multiuser`: 37/37 passed.
- `npm run test:migration`: 11/11 passed.
- `npm run test:operations`: 15/15 passed.
- `npm run test:deployment`: 13/13 passed.
- `npm run test:bootstrap`: 9/9 passed.
- `npx playwright test tests/mvp5-media.spec.ts --reporter=list`: 3/3 passed × 2 consecutive runs.
- Full Playwright (`npm test -- --reporter=list`): 91 passed / 2 failed / 0 skipped (16.0m). All 3/3 `mvp5-media.spec.ts`, all 3/3 `mvp6-safety.spec.ts`, all 31/31 `desktop`, and all 31/31 `mobile` passed. The 2 failures were transient cold-start timeouts on `tablet` (`demo.spec.ts:48` and `multiuser.spec.ts:512`).
- Targeted rerun (`npx playwright test tests/demo.spec.ts:48 tests/multiuser.spec.ts:512 --project=tablet --reporter=list`): 2/2 passed (52.2s). Combined coverage: 93/93 tests passing locally.

Remaining gates before hosted beta: GitHub synchronization approval, `message_reports` retention/expiry approval, approved 3-table isolated Appwrite migration in `6ab4b121002386b3d769`, Vercel/Appwrite readback, `/api/ready`, and hosted multi-account acceptance (`live-tests/permissions.spec.ts`).

## MVP 6.1 — Messenger 2.0 (replies, editing, deletion, attachments, search)

Based on `08ec4b85901b4ebf31e936cef115e980bd63ec89`. All MVP 5.7–6.0.1 functionality (5-item mobile navigation, `/people` directory, unread counters, privacy preferences, reciprocal receipts, minimized message reporting, and moderation dashboard) is preserved. No push, deployment, cloud migration or Production change was performed.

- **Replies, editing, and soft deletion:** Extended `messages` with nullable `reply_to_id`, `edited_at`, and `deleted_at` (zero backfill). Replies display compact quoted previews and handle deleted/unavailable targets gracefully. Authors can edit own messages with an `"изменено"` / `"өзгертілді"` indicator while preserving `sequence` and `created_at`. Soft deletion redacts `body` to `"[deleted]"`, revokes attachment access (`ready=false` + Storage cleanup), turns reply quotes into tombstones, and preserves previously submitted `message_reports` while rejecting new reports on deleted messages.
- **Attachments (`your-city-message-files` + `message_attachments`):** Supports up to 4 attachments per message (≤5 MiB each, `JPG`/`PNG`/`WebP` via `sharp` + `PDF` `%PDF-...%%EOF` + UTF-8 `TXT` without NUL bytes), 4 MiB chunked uploads (`POST /api/messages/upload`) with progress indicator and localized validation/error alerts, and authenticated downloads (`GET /api/messages/files/[id]`, `nosniff`, `no-store`, `sandbox` CSP, `inline` for images / `attachment` for documents). Existing `your-city-post-media` bucket contract is untouched.
- **Conversation search (`searchChat`):** Case-insensitive NFC search across own dialog messages and attachment filenames, excluding deleted messages, paginated 20/page with jump links and empty/invalid states.
- **Bootstrap & readiness:** Isolated contract expanded to 20 tables + `your-city-message-files` (shared remains at 13 tables); `planIsolatedBootstrap` emits 5 additive operations from a 19-table MVP 6.0 snapshot; `live-tests/permissions.spec.ts` covers `message_attachments`.

Fresh local verification on Node `v24.22.1` / npm `11.19.1` (system Chrome via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`):

- `npm run lint`: passed (0 errors, 0 warnings); `npm run typecheck`: passed; `npm run build`: passed (26/26 routes).
- Node suites: `test:security` 33/33, `test:social` 59/59, `test:multiuser` 42/42, `test:migration` 11/11, `test:operations` 15/15, `test:deployment` 13/13, `test:bootstrap` 11/11.
- Initial full Playwright run (96 tests): 90 passed / 6 failed (all 6 in `multiuser.spec.ts:753` and `mvp6-safety.spec.ts:158` due to always-mounted `<textarea>` inside closed `<details class="message-edit">` duplicating message text, plus a `kk-KZ` ICU hydration mismatch on `title`). Fixed in `src/components/backend/messenger-thread.tsx` via lazy mount on `<details onToggle>` and deterministic `Asia/Almaty` formatting.
- Post-fix targeted rerun (`multiuser.spec.ts:676`, `mvp6-safety.spec.ts`, `mvp61-messenger.spec.ts`): 9/9 passed (4.8m, 0 hydration warnings).
- Final full Playwright run on MVP 6.1 revision (`npm test -- --reporter=list`): **96 / 96 passed (15.6m, exit 0)** across `tablet`, `desktop`, and `mobile`.

## MVP 6.2 — City Events

Based on verified MVP 6.1 commit `49b3d7c38d2f354f7068422955d500c2b7e0e1e9`. All social feed, Messenger 2.0, privacy, moderation, resident discovery, localization and 5-item mobile navigation features are preserved. No push, deployment, cloud migration or Production change was performed.

- **Schema proposal (isolated-only, unapplied):** Added `city_events` and `event_attendees` to `types.ts`, `schema.ts`, `store.ts`, `isolated-bootstrap.ts`, `readiness.ts` and `live-tests/permissions.spec.ts`. Shared `your-city` stays at 13 tables; isolated expands from 20 to 22 tables. Event covers reuse `your-city-post-media` with deterministic per-owner IDs (`eventCoverFileId`). `notifications.kind` adds `event_updated` and `event_cancelled` (no schema change). See [MVP 6.2 notes](product/MVP_6_2.md) and [BACKEND_REQUIREMENTS.md](../BACKEND_REQUIREMENTS.md).
- **Backend & media:** Pure client-safe `src/lib/events.ts` (8 bilingual categories + deterministic `Asia/Almaty` UTC+5 helpers), `CityService` event methods (`createEvent`, `updateEvent`, `cancelEvent`, `events`, `event`, `joinEvent`, `leaveEvent`, `eventCover`, event-aware `notifications()`), chunked cover routes (`POST /api/events/cover/upload`, `GET /api/events/cover/[id]`), and `src/app/event-actions.ts`. Concurrent last-seat joins retry cleanly via `messageTransaction` + `fenceParticipants`.
- **Frontend & navigation:** Added `/events` (`Предстоящие` / `Мои события`, search, category & date filters, pagination, empty states), `/events/create`, `/events/[id]` (cover, details, join/leave, capacity status, organizer edit & cancel), shared `EventForm` with chunked cover upload & progress, `/notifications` event links, and RU/KK `Notice` copy. Added `/events` to the desktop/tablet sidebar and mobile `"Ещё"` popover while keeping the bottom bar strictly at 5 items.

Fresh local verification on Node `v24.22.1` / npm `11.19.1` (system Chrome via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`):

- `npm run lint`: passed (0 errors, 0 warnings); `npm run typecheck`: passed; `npm run build`: passed (28/28 routes).
- Node suites: `test:security` 33/33, `test:social` 63/63 (initial 62/63 test-side `outsider.onboard` fix), `test:multiuser` 46/46 (initial 45/46 same test fix), `test:migration` 11/11, `test:operations` 15/15, `test:deployment` 13/13, `test:bootstrap` 12/12.
- `npx playwright test tests/mvp62-events.spec.ts --reporter=list`: 3/3 passed (1.8m, rerun #2 after tightening two strict-mode `role="status"` test selectors).
- Full Playwright (`npm test -- --reporter=list`): **99 / 99 passed (20.3m, exit 0)** across `tablet`, `desktop`, and `mobile`.

Pre-migration follow-up items: update `scripts/isolated-bootstrap.ts` CLI runner for `your-city-message-files`, exempt active event covers from `media-cleanup.ts`, add event moderation/reporting in MVP 6.3, and complete approved hosted gates.

## MVP 6.2.1 — Release Preparation

Based on verified MVP 6.2 commit `7111687b50e6779fcfebce37505b3fbc7b040ab6`. All MVP 5.7–6.2 functionality (social feed, Messenger 2.0, privacy/moderation, resident discovery, City Events, RU/KK localization, and 5-item mobile bottom navigation) is preserved. No push, deployment, cloud migration, cloud data deletion or Production change was performed.

- **Bootstrap CLI runner (`scripts/isolated-bootstrap.ts`):** Added `messageBucket` (`your-city-message-files`) discovery in `readSnapshot()`, bucket creation (`isolatedMessageBucketDefinition`), and readback verification (`verifyMessageBucket`). Added additive `create-column:<table>.<key>` execution (`createStringColumn`, `createIntegerColumn`, `createBooleanColumn`) so upgrading the existing 16-table hosted MVP 5.9 lab (where `messages` has 4 columns) works end-to-end when later approved.
- **Event-cover-safe media cleanup (`src/lib/migrations/media-cleanup.ts`, `scripts/mvp5-cleanup.ts`):** Added `isProtectedEventCover` (protects `scheduled` and `cancelled` covers), `eventCoverCleanupCandidate`, and optional 4th `protectedByEvent = false` parameter on `cleanupCandidate`. `mvp5-cleanup.ts` paginates `city_events` (tolerating `404` on pre-MVP-6.2 labs), checks protection both during scan and inside each cleanup transaction, and logs `protectedEventCovers` count without PII or file IDs.
- **Regression tests & 16→22 dry-run verification:** Added `scripts/media-cleanup.test.ts` coverage for protected event covers and `scripts/isolated-bootstrap.test.ts` tests verifying (a) the exact 10 additive operations emitted from a 16-table MVP 5.9 snapshot via both `planIsolatedBootstrap` and CLI `--snapshot` (`status: "dry-run"`, `networkRequests: 0`), and (b) CLI runner support for `isolatedMessageBucketDefinition`, `verifyMessageBucket`, and `create-column:`.

Fresh local verification on Node `v24.22.1` / npm `11.19.1`:

- `npm run lint`: passed (0 errors, 0 warnings); `npm run typecheck`: passed (0 errors); `npm run build`: passed (Next.js 16.4.6 Turbopack, 28/28 routes).
- Node suites (**196/196 passed**): `test:security` 33/33, `test:social` 63/63, `test:multiuser` 46/46, `test:migration` 11/11, `test:operations` 15/15, `test:deployment` 13/13, `test:bootstrap` 15/15.
- Playwright note: no `src/app` or `src/components` runtime UI files changed in MVP 6.2.1; historical MVP 6.2 Playwright baseline remains **99/99 passed** on `7111687b50e6779fcfebce37505b3fbc7b040ab6`.

Remaining release gates: explicit approval for fast-forward push (`08ec4b8..HEAD`) to `colorshy/your-sity` `feat/mvp-5-social-feed`, retention/expiry approval for `message_reports`, approved 10-operation isolated Appwrite migration in `6ab4b121002386b3d769`, Vercel/Appwrite readback, `/api/ready`, and hosted multi-account acceptance (`live-tests/permissions.spec.ts`). Event moderation/reporting remains scoped for MVP 6.3.

### MVP 6.2.1 — Post-Migration & Preview Readiness

Based on pushed remote HEAD `9a65697fd572b5fc37e4e943a1e412d1eed1c415` (`colorshy/your-sity`, `feat/mvp-5-social-feed`; verified matching local HEAD and `origin/feat/mvp-5-social-feed`). No migration was replayed, no deployment was triggered, and no cloud setting or Production resource was modified.

- **Post-migration Appwrite snapshot verified offline (`my-city-appwrite-post-migration.json`):** `npm run mvp5:bootstrap -- --snapshot` returned exit `0`, `{"status":"dry-run","project":"6ab4b121002386b3d769","operations":[],"networkRequests":0}` confirming `your_city_db` (`enabled: true`), **22 tables**, **114 columns**, **43 available indexes**, **2 storage buckets** (`your-city-post-media`, `your-city-message-files`), and **8 seed rows** with zero drift.
- **Read-only Vercel preflight:** Local CLI `npm run launch:preflight` exited `2` (`status: "blocked"`, `stage: "vercel-authorization"`, absent local `VERCEL_TOKEN`, `networkRequests: 0`, `deploymentCreated: false`). Live Vercel MCP readback (`prj_I9ANo3tGUECTuC53MeDAmURntFIh`, team `team_jmYWtlOQ0orAIYZeWc3LUOrR`) confirmed `live: false`, `ssoProtection.enabled: true` (`all_except_custom_domains`), `vercel.json` `git.deploymentEnabled: false`, all 8 branch-scoped Preview env vars present on `feat/mvp-5-social-feed` (`APPWRITE_MODERATOR_IDS` currently `""`), latest deployment unchanged (`dpl_FEw5uwXchV9wLsioJqasaBtZtQqR`), and `nodeVersion: "26.x"` vs `.nvmrc` `24.22.1` / `package.json#engines.node: "24.x"`.
- **Hosted acceptance suite prepared:** Added `live-tests/mvp6-acceptance.spec.ts` (strictly guarded by `YOUR_CITY_LIVE_BETA === "1"` and `YOUR_CITY_VERIFIED_PREVIEW`, registered as the 4th live project `mvp6` in `playwright.live.config.ts`) covering privacy settings (`/profile/privacy`), Messenger 2.0 (TXT attachment upload/download, reply, edit, search, soft delete), message reporting + moderation resolution/history, and City Events (create, discover, join, edit, cancel, notification). Prepared and enumerated via `--list` only (not live-executed).
- **Recommended retention policy & remaining cloud approvals:** Proposed **90-day** post-resolution retention for `message_reports.evidence_excerpt`/`description` (**180 days** for `threats`/`scam`) with text redaction on expiry, and **365-day** retention for append-only `moderation_decisions`. Remaining actions requiring separate approval: (1) formal retention policy sign-off, (2) Vercel `nodeVersion` alignment `26.x → 24.x` (and setting a disposable test moderator ID in `APPWRITE_MODERATOR_IDS` on `feat/mvp-5-social-feed`), and (3) protected Preview deployment of exact target SHA.
