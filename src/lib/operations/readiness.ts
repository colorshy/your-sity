import type { Repository } from "@/lib/appwrite/types";
export async function verifyBackend(repo: Repository) {
  const city = await repo.get("cities", "shymkent");
  if (!city) throw new Error("Required city missing");
  const communities = await repo.list(
    "communities",
    [{ field: "city_id", value: "shymkent" }],
    { limit: 100 },
  );
  if (
    ![
      "drivers",
      "discounts",
      "city-news",
      "students",
      "neighborhoods",
      "events",
      "marketplace",
    ].every((id) => communities.some((c) => c.id === id))
  )
    throw new Error("Required communities missing");
  const probe = "launch-readiness-probe";
  // Read-only query/index verification. No fake accounts, content, or transactions are created.
  await Promise.all([
    ...(repo.supportsMessages
      ? [
          repo.list("dialogs", [{ field: "left_id", value: probe }], {
            limit: 1,
          }),
          repo.list("dialogs", [{ field: "right_id", value: probe }], {
            limit: 1,
          }),
          repo.list(
            "messages",
            [
              { field: "dialog_id", value: probe },
              { field: "sequence", value: [1, 2] },
            ],
            { limit: 2 },
          ),
        ]
      : []),
    ...(repo.supportsMessageAttachments
      ? [
          repo.list(
            "message_attachments",
            [{ field: "message_id", value: probe }],
            { limit: 1 },
          ),
          repo.list(
            "message_attachments",
            [{ field: "dialog_id", value: probe }],
            { limit: 1 },
          ),
        ]
      : []),
    ...(repo.supportsFriendships
      ? ["requester_id", "recipient_id"].map((field) =>
          repo.list(
            "friendships",
            [
              { field, value: probe },
              { field: "status", value: ["pending", "accepted"] },
            ],
            { limit: 1 },
          ),
        )
      : []),
    ...(repo.supportsPreferences
      ? [
          repo.list("user_preferences", [{ field: "user_id", value: probe }], {
            limit: 1,
          }),
        ]
      : []),
    ...(repo.supportsMessageReports
      ? [
          repo.list("message_reports", [{ field: "status", value: "open" }], {
            limit: 1,
            desc: true,
          }),
          repo.list("message_reports", [{ field: "dialog_id", value: probe }], {
            limit: 1,
          }),
          repo.list(
            "message_reports",
            [{ field: "reported_user_id", value: probe }],
            { limit: 1 },
          ),
        ]
      : []),
    ...(repo.supportsModerationHistory
      ? [
          repo.list(
            "moderation_decisions",
            [{ field: "report_id", value: probe }],
            { limit: 1, desc: true },
          ),
          repo.list(
            "moderation_decisions",
            [{ field: "reviewer_id", value: probe }],
            { limit: 1, desc: true },
          ),
        ]
      : []),
    ...(repo.supportsEvents
      ? [
          repo.list(
            "city_events",
            [
              { field: "city_id", value: "shymkent" },
              { field: "status", value: "scheduled" },
            ],
            { limit: 1 },
          ),
          repo.list("event_attendees", [{ field: "event_id", value: probe }], {
            limit: 1,
          }),
          repo.list("event_attendees", [{ field: "user_id", value: probe }], {
            limit: 1,
          }),
        ]
      : []),
    repo.list("post_likes", [{ field: "user_id", value: probe }], { limit: 1 }),
    repo.list("post_likes", [{ field: "post_id", value: probe }], { limit: 1 }),
    repo.list("bookmarks", [{ field: "user_id", value: probe }], {
      limit: 1,
      desc: true,
    }),
    repo.list("connections", [{ field: "user_id", value: probe }], {
      limit: 1,
    }),
    repo.list(
      "connections",
      [
        { field: "target_id", value: probe },
        { field: "kind", value: "block" },
      ],
      { limit: 1 },
    ),
    repo.list("notifications", [{ field: "recipient_id", value: probe }], {
      limit: 1,
      desc: true,
    }),
    repo.list(
      "comments",
      [
        { field: "author_id", value: probe },
        { field: "status", value: "published" },
      ],
      { limit: 1 },
    ),
    repo.list(
      "comments",
      [
        { field: "post_id", value: probe },
        { field: "status", value: ["published", "deleted"] },
      ],
      { limit: 1, desc: true },
    ),
    repo.list("profiles", [{ field: "user_id", value: probe }], { limit: 1 }),
    repo.list(
      "community_memberships",
      [
        { field: "user_id", value: probe },
        { field: "community_id", value: "events" },
      ],
      { limit: 1 },
    ),
    repo.list(
      "posts",
      [
        { field: "community_id", value: communities.map((c) => c.id) },
        { field: "status", value: "published" },
      ],
      { limit: 1, desc: true },
    ),
    repo.list(
      "posts",
      [
        { field: "author_id", value: probe },
        { field: "status", value: "published" },
      ],
      { limit: 1, desc: true },
    ),
    repo.list(
      "comments",
      [
        { field: "post_id", value: probe },
        { field: "status", value: "published" },
      ],
      { limit: 1, desc: true },
    ),
    repo.list("reports", [{ field: "status", value: "open" }], {
      limit: 1,
      desc: true,
    }),
  ]);
}
