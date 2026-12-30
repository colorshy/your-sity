import type { Table } from "./types";
import { safeTablePolicy } from "./policy";
export const fields: Record<Table, Record<string, string[]>> = {
  post_likes: { user_id: ["user_id"], post_id: ["post_id"] },
  bookmarks: { user_id: ["user_id"], post_id: ["post_id"] },
  connections: {
    user_id: ["user_id"],
    target_id: ["target_id"],
    kind: ["kind"],
  },
  notifications: {
    recipient_id: ["recipient_id"],
    actor_id: ["actor_id"],
    kind: ["kind"],
    post_id: ["post_id"],
    comment_id: ["comment_id"],
    is_read: ["is_read"],
  },
  cities: {
    name_kk: ["name_kk", "nameKk", "name_kz"],
    name_ru: ["name_ru", "nameRu"],
  },
  profiles: {
    social_version: ["social_version"],
    user_id: ["user_id", "userId"],
    display_name: ["display_name", "displayName", "name"],
    city_id: ["city_id", "cityId"],
    locale: ["locale", "language"],
    onboarded: ["onboarded", "onboarding_complete"],
  },
  communities: {
    city_id: ["city_id", "cityId"],
    name_kk: ["name_kk", "nameKk", "name_kz"],
    name_ru: ["name_ru", "nameRu"],
  },
  community_memberships: {
    user_id: ["user_id", "userId"],
    community_id: ["community_id", "communityId"],
  },
  posts: {
    author_id: ["author_id", "authorId", "user_id", "userId"],
    community_id: ["community_id", "communityId"],
    body: ["body", "content", "text"],
    status: ["status", "moderation_status", "moderationStatus"],
  },
  comments: {
    parent_id: ["parent_id"],
    author_id: ["author_id", "authorId", "user_id", "userId"],
    post_id: ["post_id", "postId"],
    body: ["body", "content", "text"],
    status: ["status", "moderation_status", "moderationStatus"],
  },
  reports: {
    comment_id: ["comment_id"],
    reporter_id: ["reporter_id", "reporterId", "user_id", "userId"],
    post_id: ["post_id", "postId"],
    reason: ["reason"],
    status: ["status"],
  },
  post_reposts: { user_id: ["user_id"], post_id: ["post_id"] },
  friendships: {
    requester_id: ["requester_id"],
    recipient_id: ["recipient_id"],
    request_id: ["request_id"],
    status: ["status"],
  },
  dialogs: {
    left_id: ["left_id"],
    right_id: ["right_id"],
    left_sent: ["left_sent"],
    right_sent: ["right_sent"],
    left_read: ["left_read"],
    right_read: ["right_read"],
    last_message_at: ["last_message_at"],
  },
  messages: {
    dialog_id: ["dialog_id"],
    sender_id: ["sender_id"],
    sequence: ["sequence"],
    body: ["body"],
    reply_to_id: ["reply_to_id"],
    edited_at: ["edited_at"],
    deleted_at: ["deleted_at"],
  },
  message_attachments: {
    dialog_id: ["dialog_id"],
    message_id: ["message_id"],
    file_id: ["file_id"],
    owner_id: ["owner_id"],
    file_name: ["file_name"],
    mime: ["mime"],
    bytes: ["bytes"],
    position: ["position"],
    ready: ["ready"],
  },
  user_preferences: {
    user_id: ["user_id"],
    dm_policy: ["dm_policy"],
    read_receipts: ["read_receipts"],
  },
  message_reports: {
    dialog_id: ["dialog_id"],
    message_id: ["message_id"],
    reporter_id: ["reporter_id"],
    reported_user_id: ["reported_user_id"],
    category: ["category"],
    description: ["description"],
    evidence_excerpt: ["evidence_excerpt"],
    evidence_created_at: ["evidence_created_at"],
    status: ["status"],
    reviewer_id: ["reviewer_id"],
  },
  moderation_decisions: {
    report_type: ["report_type"],
    report_id: ["report_id"],
    reviewer_id: ["reviewer_id"],
    from_status: ["from_status"],
    to_status: ["to_status"],
    outcome: ["outcome"],
    reason: ["reason"],
  },
  city_events: {
    city_id: ["city_id"],
    organizer_id: ["organizer_id"],
    title: ["title"],
    description: ["description"],
    category: ["category"],
    starts_at: ["starts_at"],
    ends_at: ["ends_at"],
    location: ["location"],
    venue: ["venue"],
    capacity: ["capacity"],
    cover_file_id: ["cover_file_id"],
    cover_mime: ["cover_mime"],
    status: ["status"],
  },
  event_attendees: {
    event_id: ["event_id"],
    user_id: ["user_id"],
    status: ["status"],
  },
  post_media: {
    post_id: ["post_id"],
    file_id: ["file_id"],
    owner_id: ["owner_id"],
    position: ["position"],
    mime: ["mime"],
    bytes: ["bytes"],
    ready: ["ready"],
  },
};
export const uniqueFields: Partial<Record<Table, string[]>> = {
  profiles: ["user_id"],
  community_memberships: ["user_id", "community_id"],
  post_likes: ["user_id", "post_id"],
  post_reposts: ["user_id", "post_id"],
  post_media: ["file_id"],
  bookmarks: ["user_id", "post_id"],
  connections: ["user_id", "target_id", "kind"],
  messages: ["dialog_id", "sequence"],
  message_attachments: ["file_id"],
  user_preferences: ["user_id"],
  event_attendees: ["event_id", "user_id"],
};
export const tables = Object.keys(fields) as Table[];
export function tablesForProject(isolated: boolean) {
  return isolated
    ? tables
    : tables.filter(
        (table) =>
          ![
            "friendships",
            "dialogs",
            "messages",
            "message_attachments",
            "user_preferences",
            "message_reports",
            "moderation_decisions",
            "city_events",
            "event_attendees",
          ].includes(table),
      );
}
export type Column = {
  key: string;
  type: string;
  status: string;
  required: boolean;
  size?: number;
  elements?: string[];
  default?: unknown;
  array?: boolean;
};
export type TableMetadata = {
  $id: string;
  enabled: boolean;
  rowSecurity: boolean;
  $permissions: string[];
  columns: Column[];
  indexes?: {
    $id?: string;
    key: string;
    type: string;
    columns: string[];
    status: string;
  }[];
};
export type Schema = { keys: Record<string, string>; columns: Column[] };
// Verified catalog-only legacy columns. Validate them without mapping them into
// application reads/writes; this is not an exemption for arbitrary extra fields.
const legacyCatalogColumns: Partial<
  Record<Table, Record<string, "string" | "boolean">>
> = {
  cities: {
    name: "string",
    slug: "string",
    country_code: "string",
    enabled: "boolean",
  },
  communities: { name: "string", slug: "string", category: "string" },
};
const stringCapacity = (c: Column) =>
  c.size ??
  (
    { text: 65535, mediumtext: 16777215, longtext: 2147483647 } as Record<
      string,
      number
    >
  )[c.type] ??
  0;
function validateLegacyColumn(table: Table, c: Column): boolean {
  const catalog = legacyCatalogColumns[table];
  if (!catalog || !Object.hasOwn(catalog, c.key)) return false;
  const expected = catalog[c.key];
  const string = expected === "string";
  const capacity = stringCapacity(c);
  if (
    c.status !== "available" ||
    c.array ||
    (string
      ? !["string", "varchar", "text", "mediumtext", "longtext"].includes(
          c.type,
        ) ||
        !Number.isFinite(capacity) ||
        capacity < 1
      : c.type !== "boolean") ||
    (c.default != null &&
      (typeof c.default !== expected ||
        (string && (c.default as string).length > capacity)))
  )
    throw new Error("Incompatible legacy column: " + table + "." + c.key);
  return true;
}
export function inspectSchema(
  table: Table,
  metadata: TableMetadata,
  checkPermissions = true,
): Schema {
  if (metadata.$id !== table) throw new Error("Unexpected table identity");
  if (
    checkPermissions &&
    !safeTablePolicy(
      table,
      metadata.$permissions,
      metadata.rowSecurity,
      metadata.enabled,
    )
  )
    throw new Error("Unsafe table policy: " + table);
  const keys: Record<string, string> = {};
  for (const [field, aliases] of Object.entries(fields[table])) {
    const c = metadata.columns.find((c) => aliases.includes(c.key));
    if (
      !c ||
      c.status !== "available" ||
      c.array ||
      (["onboarded", "is_read", "ready", "read_receipts"].includes(field)
        ? c.type !== "boolean"
        : [
              "position",
              "bytes",
              "sequence",
              "left_sent",
              "right_sent",
              "left_read",
              "right_read",
              "capacity",
            ].includes(field)
          ? c.type !== "integer"
          : ![
              "string",
              "varchar",
              "text",
              "mediumtext",
              "longtext",
              ...(["status", "locale"].includes(field) ? ["enum"] : []),
            ].includes(c.type))
    )
      throw new Error("Incompatible column: " + table + "." + field);
    if (
      ((table === "profiles" && field === "social_version") ||
        (table === "comments" && field === "parent_id") ||
        (table === "reports" && field === "comment_id") ||
        (table === "messages" &&
          ["reply_to_id", "edited_at", "deleted_at"].includes(field)) ||
        (table === "message_reports" &&
          ["description", "reviewer_id"].includes(field)) ||
        (table === "city_events" &&
          ["capacity", "cover_file_id", "cover_mime"].includes(field)) ||
        (table === "notifications" &&
          ["post_id", "comment_id"].includes(field))) &&
      (c.required || c.default != null)
    )
      throw new Error(
        "Nullable column must be optional with null default: " +
          table +
          "." +
          field,
      );
    if (
      [
        "post_likes",
        "post_reposts",
        "post_media",
        "bookmarks",
        "connections",
        "notifications",
        "friendships",
        "dialogs",
        "messages",
        "message_attachments",
        "user_preferences",
        "message_reports",
        "moderation_decisions",
        "city_events",
        "event_attendees",
      ].includes(table) &&
      !(
        table === "messages" &&
        ["reply_to_id", "edited_at", "deleted_at"].includes(field)
      ) &&
      !(
        table === "notifications" && ["post_id", "comment_id"].includes(field)
      ) &&
      !(
        table === "message_reports" &&
        ["description", "reviewer_id"].includes(field)
      ) &&
      !(
        table === "city_events" &&
        ["capacity", "cover_file_id", "cover_mime"].includes(field)
      ) &&
      (!c.required || c.default != null)
    )
      throw new Error(
        "Required column contract mismatch: " + table + "." + field,
      );
    const capacity = stringCapacity(c);
    const minimum =
      field === "last_message_at" ||
      ["edited_at", "deleted_at", "starts_at", "ends_at"].includes(field)
        ? 24
        : field === "title" || field === "venue"
          ? 120
          : field === "location"
            ? 160
            : field === "file_name"
              ? 120
              : field === "mime"
                ? table === "message_attachments"
                  ? 64
                  : 32
                : field === "cover_mime"
                  ? 32
                  : field === "body"
                    ? table === "posts"
                      ? 5000
                      : 2000
                    : field === "display_name"
                      ? 80
                      : field === "description"
                        ? table === "city_events"
                          ? 3000
                          : 1000
                        : field === "evidence_excerpt"
                          ? 500
                          : field === "reason"
                            ? table === "moderation_decisions"
                              ? 500
                              : 1000
                            : field.endsWith("_id") ||
                                field === "social_version"
                              ? 36
                              : field === "category"
                                ? table === "city_events"
                                  ? 24
                                  : 32
                                : [
                                      "outcome",
                                      "evidence_created_at",
                                    ].includes(field)
                                  ? 32
                                  : [
                                        "kind",
                                        "dm_policy",
                                        "report_type",
                                        "from_status",
                                        "to_status",
                                      ].includes(field) ||
                                      ([
                                        "friendships",
                                        "message_reports",
                                        "city_events",
                                        "event_attendees",
                                      ].includes(table) &&
                                        field === "status")
                                    ? 16
                                    : 0;
    if (minimum && capacity < minimum)
      throw new Error("Content column too short: " + table + "." + field);
    if (field === "status" && c.elements) {
      for (const v of table === "reports"
        ? ["open", "resolved", "dismissed"]
        : table === "message_reports"
          ? ["open", "under_review", "resolved"]
          : table === "friendships"
            ? ["pending", "accepted", "declined", "cancelled"]
            : table === "city_events"
              ? ["scheduled", "cancelled", "hidden"]
              : table === "event_attendees"
                ? ["going"]
                : ["published", "hidden", "deleted"])
        if (!c.elements.includes(v))
          throw new Error("Unsupported status enum: " + table);
    }
    keys[field] = c.key;
  }
  if (table === "communities") {
    for (const f of ["description_kk", "description_ru"])
      if (metadata.columns.some((c) => c.key === f)) keys[f] = f;
  }
  for (const c of metadata.columns) {
    if (validateLegacyColumn(table, c)) continue;
    if (c.required && c.default == null && !Object.values(keys).includes(c.key))
      throw new Error("Unmapped required column: " + table + "." + c.key);
  }

  const unique = uniqueFields[table] ?? [];
  if (
    unique.length &&
    !metadata.indexes?.some(
      (i) =>
        i.status === "available" &&
        i.type === "unique" &&
        i.columns.length === unique.length &&
        unique.every((f) => i.columns.includes(keys[f])),
    )
  )
    throw new Error("Required unique index missing: " + table);
  if (
    table === "post_reposts" ||
    table === "post_media" ||
    table === "friendships" ||
    table === "dialogs" ||
    table === "message_attachments" ||
    table === "message_reports" ||
    table === "moderation_decisions" ||
    table === "city_events" ||
    table === "event_attendees"
  ) {
    const required =
      table === "post_reposts"
        ? [["user_id"], ["post_id"]]
        : table === "post_media"
          ? [["post_id"], ["post_id", "position"]]
          : table === "dialogs"
            ? [["left_id"], ["right_id"]]
            : table === "message_attachments"
              ? [["message_id"], ["dialog_id"]]
              : table === "message_reports"
                ? [["status"], ["dialog_id"], ["reported_user_id"]]
                : table === "moderation_decisions"
                  ? [["report_id"], ["reviewer_id"]]
                  : table === "city_events"
                    ? [
                        ["city_id", "status"],
                        ["organizer_id", "status"],
                        ["city_id", "category"],
                      ]
                    : table === "event_attendees"
                      ? [["event_id"], ["user_id"]]
                      : [
                          ["requester_id", "status"],
                          ["recipient_id", "status"],
                        ];
    for (const columns of required) {
      if (
        !metadata.indexes?.some(
          (i) =>
            i.status === "available" &&
            (i.type === "key" || i.type === "unique") &&
            i.columns.length === columns.length &&
            columns.every((f, n) => i.columns[n] === keys[f]),
        )
      )
        throw new Error(
          "Required index missing: " + table + "." + columns.join("_"),
        );
    }
  }
  return { keys, columns: metadata.columns };
}
