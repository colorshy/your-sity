import { createHash, randomUUID } from "node:crypto";
import type {
  Actor,
  Repository,
  Post,
  Table,
  Filter,
  Rows,
  Notification,
  Connection,
  Friendship,
  Dialog,
  FriendOperation,
  DmPolicy,
  Message,
  MessageAttachment,
  MessageReportCategory,
  ModerationDecision,
  ModerationReportType,
  CityEvent,
} from "./types";
import {
  eventDateRange,
  isEventCategory,
  isEventDateFilter,
  type EventCategory,
  type EventDateFilter,
} from "../events";
import { draftLifetimeMs } from "./media-limits";
import {
  isAttachmentMime,
  isImageAttachment,
  maxAttachmentBytes,
  maxAttachmentsPerMessage,
  sanitizeFileName,
} from "./message-files";
import { rankForYou } from "../recommendations";
import { BackendUnavailableError } from "./provider-boundary";
import { AccessError, owner, text, validId } from "./policy";
export type ResidentPreferences = {
  dm_policy: DmPolicy;
  read_receipts: boolean;
};
export type ModerationQueueItem = {
  id: string;
  created_at: string;
  report_type: ModerationReportType;
  status: string;
  reporter_id: string;
  reporter_name: string;
  category: string;
  reason: string;
  post_id?: string;
  comment_id?: string | null;
  dialog_id?: string;
  message_id?: string;
  reported_user_id?: string;
  reported_user_name?: string;
  evidence_excerpt?: string;
  evidence_created_at?: string;
  reviewer_id?: string | null;
  reviewer_name?: string | null;
};
export type ModerationQueueFilters = {
  type?: "all" | "post" | "comment" | "message";
  status?: "all" | "open" | "under_review" | "resolved" | "dismissed";
  category?: string;
  page?: number;
};
export type ModerationHistoryItem = ModerationDecision & {
  reviewer_name: string;
};
export type MessageReplyPreview =
  | {
      status: "ok";
      id: string;
      senderName: string;
      body: string;
      hasAttachments: boolean;
    }
  | { status: "deleted" }
  | { status: "unavailable" };
export type ChatAttachment = {
  id: string;
  fileId: string;
  fileName: string;
  mime: string;
  bytes: number;
  isImage: boolean;
  url: string;
};
export type ChatMessage = Message & {
  mine: boolean;
  read: boolean;
  deleted: boolean;
  edited: boolean;
  replyTo: MessageReplyPreview | null;
  attachments: ChatAttachment[];
};
export type ChatSearchResult = {
  id: string;
  sequence: number;
  senderId: string;
  senderName: string;
  mine: boolean;
  body: string;
  created_at: string;
  edited: boolean;
  attachmentCount: number;
};
export type EventInput = {
  title: string;
  description: string;
  category: string;
  starts_at: string;
  ends_at: string;
  location: string;
  venue: string;
  capacity?: number | null;
  cover_draft?: string;
  cover_mime?: string;
};
export type EventSummary = CityEvent & {
  organizerName: string;
  attendeeCount: number;
  joined: boolean;
  isOrganizer: boolean;
  isFull: boolean;
  canJoin: boolean;
  coverUrl: string | null;
};
export type EventDetail = EventSummary & {
  organizer: { id: string; display_name: string };
};
const EVENT_COVER_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_EVENT_DURATION_MS = 14 * 86400 * 1000;
const CANCELLED_MINE_RETENTION_MS = 7 * 86400 * 1000;
const DM_POLICIES: readonly DmPolicy[] = ["everyone", "friends", "nobody"];
const MESSAGE_REPORT_CATEGORIES: readonly MessageReportCategory[] = [
  "spam",
  "harassment",
  "threats",
  "scam",
  "other",
];
export const membershipId = (user: string, community: string) =>
  createHash("sha256")
    .update(JSON.stringify([user, community]))
    .digest("hex")
    .slice(0, 32);
export const eventCoverFileId = (ownerId: string, draftId: string) =>
  membershipId(ownerId, JSON.stringify(["event_cover", draftId]));
function validateEventInput(input: EventInput, nowMs = Date.now()) {
  const title = text(input.title, 3, 120);
  const description = text(input.description, 10, 3000);
  if (!isEventCategory(input.category)) throw new AccessError("Invalid input");
  const category: EventCategory = input.category;
  const rawStart = input.starts_at.trim();
  const rawEnd = input.ends_at.trim();
  const startsMs = Date.parse(rawStart);
  const endsMs = Date.parse(rawEnd);
  if (
    !Number.isFinite(startsMs) ||
    !Number.isFinite(endsMs) ||
    endsMs <= startsMs ||
    endsMs - startsMs > MAX_EVENT_DURATION_MS ||
    endsMs <= nowMs
  )
    throw new AccessError("Invalid input");
  const location = text(input.location, 2, 160);
  const venue = text(input.venue, 2, 120);
  let capacity: number | null = null;
  if (input.capacity !== null && input.capacity !== undefined) {
    if (
      typeof input.capacity !== "number" ||
      !Number.isInteger(input.capacity) ||
      input.capacity < 1 ||
      input.capacity > 10000
    )
      throw new AccessError("Invalid input");
    capacity = input.capacity;
  }
  const draft = input.cover_draft?.trim() ?? "";
  const mime = input.cover_mime?.trim() ?? "";
  if (Boolean(draft) !== Boolean(mime)) throw new AccessError("Invalid input");
  if (draft && (!validId(draft) || !EVENT_COVER_MIMES.has(mime)))
    throw new AccessError("Invalid input");
  return {
    title,
    description,
    category,
    starts_at: new Date(startsMs).toISOString(),
    ends_at: new Date(endsMs).toISOString(),
    location,
    venue,
    capacity,
    cover_draft: draft || null,
    cover_mime: mime || null,
  };
}
function friendshipId(left: string, right: string) {
  const [first, second] = [left, right].sort();
  return membershipId(first, second);
}
const activeFriendship = (row: Friendship) =>
  row.status === "pending" || row.status === "accepted";
type FeedPost = Post & { reposted_by?: string; reposted_at?: string };
const repostEntry = (post: Post, repost: Rows["post_reposts"]): FeedPost => ({
  ...post,
  reposted_by: repost.user_id,
  reposted_at: repost.created_at,
});
const newestPost = (a: FeedPost, b: FeedPost) =>
  (b.reposted_at ?? b.created_at).localeCompare(
    a.reposted_at ?? a.created_at,
  ) ||
  b.id.localeCompare(a.id) ||
  (b.reposted_by ?? "").localeCompare(a.reposted_by ?? "");
const pageOffset = (page: number) =>
  (Math.min(1000, Math.max(1, Math.trunc(page) || 1)) - 1) * 20;
const id = () => randomUUID().replaceAll("-", "");
export class CityService {
  constructor(
    readonly repo: Repository,
    readonly actor: Actor,
    readonly moderators: readonly string[] = [],
  ) {
    if (!validId(actor.id)) throw new AccessError();
  }
  async profile() {
    let p = await this.repo.get("profiles", this.actor.id);
    if (p) owner(this.actor.id, p.user_id);
    else {
      const matches = await this.repo.list(
        "profiles",
        [{ field: "user_id", value: this.actor.id }],
        { limit: 2 },
      );
      if (matches.length > 1)
        throw new AccessError("Duplicate profiles require backend review");
      p = matches[0] ?? null;
    }
    return p;
  }
  async ensureProfile() {
    const existing = await this.profile();
    if (existing) return existing;
    try {
      return await this.repo.create("profiles", this.actor.id, {
        user_id: this.actor.id,
        display_name:
          this.actor.name.trim().length >= 2 &&
          this.actor.name.trim().length <= 80
            ? this.actor.name.trim()
            : "Тұрғын",
        city_id: "shymkent",
        locale: "kk",
        onboarded: false,
      });
    } catch (error) {
      const p = await this.profile();
      if (p) return p;
      throw error;
    }
  }
  async resident() {
    const p = await this.profile();
    if (!p?.onboarded || p.city_id !== "shymkent")
      throw new AccessError("Onboarding required");
    return p;
  }
  async cities() {
    return (await this.repo.list("cities", [], { limit: 100 })).filter(
      (c) => c.id === "shymkent",
    );
  }
  async communities() {
    const p = await this.resident();
    return this.repo.list(
      "communities",
      [{ field: "city_id", value: p.city_id }],
      { limit: 100 },
    );
  }
  async memberships() {
    return this.repo.list(
      "community_memberships",
      [{ field: "user_id", value: this.actor.id }],
      { limit: 100 },
    );
  }
  async community(cid: string) {
    const p = await this.resident();
    const c = validId(cid) ? await this.repo.get("communities", cid) : null;
    if (!c || c.city_id !== p.city_id) throw new AccessError();
    return c;
  }
  async joined(cid: string) {
    await this.community(cid);
    const rows = await this.repo.list(
      "community_memberships",
      [
        { field: "user_id", value: this.actor.id },
        { field: "community_id", value: cid },
      ],
      { limit: 2 },
    );
    if (!rows.length) throw new AccessError("Join community first");
  }
  async onboard(
    name: string,
    city: string,
    communities: string[],
    locale: string,
  ) {
    name = text(name, 2, 80);
    if (
      city !== "shymkent" ||
      communities.length > 30 ||
      !communities.every(validId) ||
      !["ru", "kk"].includes(locale)
    )
      throw new AccessError("Invalid input");
    await this.ensureProfile();
    await this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const p = await svc.profile();
      if (!p || (p.onboarded && p.city_id !== city))
        throw new AccessError("City changes require administrator");
      if (!(await repo.get("cities", city))) throw new AccessError();
      const selected = [...new Set(communities)];
      for (const cid of selected) {
        const c = await repo.get("communities", cid);
        if (c?.city_id !== city) throw new AccessError();
      }
      const old = await svc.memberships();
      if (old.length >= 100) throw new AccessError("Too many memberships");
      for (const m of old)
        if (!selected.includes(m.community_id))
          await repo.delete("community_memberships", m.id);
      for (const cid of selected)
        if (!old.some((m) => m.community_id === cid))
          await repo.create(
            "community_memberships",
            membershipId(this.actor.id, cid),
            { user_id: this.actor.id, community_id: cid },
          );
      await repo.update("profiles", p.id, {
        display_name: name,
        city_id: city,
        locale,
        onboarded: true,
      });
    });
  }
  async membership(cid: string, join: boolean) {
    await this.community(cid);
    if (join) {
      const matches = await this.repo.list(
        "community_memberships",
        [
          { field: "user_id", value: this.actor.id },
          { field: "community_id", value: cid },
        ],
        { limit: 2 },
      );
      if (matches.length > 1)
        throw new AccessError("Duplicate memberships require backend review");
      if (matches.length === 1) return;
      if ((await this.memberships()).length >= 100) throw new AccessError();
      try {
        await this.repo.create(
          "community_memberships",
          membershipId(this.actor.id, cid),
          { user_id: this.actor.id, community_id: cid },
        );
      } catch (error) {
        const existing = await this.repo.get(
          "community_memberships",
          membershipId(this.actor.id, cid),
        );
        if (
          existing?.user_id !== this.actor.id ||
          existing.community_id !== cid
        )
          throw error;
      }
    } else {
      const rows = await this.repo.list(
        "community_memberships",
        [
          { field: "user_id", value: this.actor.id },
          { field: "community_id", value: cid },
        ],
        { limit: 100 },
      );
      for (const row of rows)
        await this.repo.delete("community_memberships", row.id);
    }
  }
  async updateProfile(name: string, locale: string) {
    const p = await this.resident();
    if (!["ru", "kk"].includes(locale)) throw new AccessError();
    return this.repo.update("profiles", p.id, {
      display_name: text(name, 2, 80),
      locale,
    });
  }
  // Beta safety bounds: never silently truncate privacy lists or eligible records.
  async allRows<K extends Table>(
    table: K,
    filters: Filter[] = [],
    desc = false,
  ): Promise<Rows[K][]> {
    const result: Rows[K][] = [];
    // Deleting a previously seen connection must not shift a block past the next page.
    while (result.length < 1000) {
      const batch = await this.repo.list(table, filters, {
        limit: 100,
        after: result.at(-1)?.id,
        desc,
      });
      result.push(...batch);
      if (batch.length < 100) return result;
    }
    throw new AccessError("Beta dataset limit reached");
  }
  private async rowsByIds<K extends Table>(
    table: K,
    field: string,
    ids: string[],
  ) {
    const unique = [...new Set(ids)];
    const rows: Rows[K][] = [];
    for (let offset = 0; offset < unique.length; offset += 50)
      rows.push(
        ...(await this.allRows(table, [
          { field, value: unique.slice(offset, offset + 50) },
        ])),
      );
    return rows;
  }
  async connections() {
    await this.resident();
    return this.allRows("connections", [
      { field: "user_id", value: this.actor.id },
    ]);
  }
  async hiddenAuthors() {
    await this.resident();
    const [mine, inbound] = await Promise.all([
      this.allRows("connections", [
        { field: "user_id", value: this.actor.id },
        { field: "kind", value: ["block", "mute"] },
      ]),
      this.allRows("connections", [
        { field: "target_id", value: this.actor.id },
        { field: "kind", value: "block" },
      ]),
    ]);
    return new Set([
      ...mine.map((c) => c.target_id),
      ...inbound.map((c) => c.user_id),
    ]);
  }
  async posts(mode: string, page = 1, community?: string, now = Date.now()) {
    const cs = community
      ? [await this.community(community)]
      : await this.communities();
    let ids = cs.map((c) => c.id);
    const memberships =
      mode === "city" || mode === "explore" ? [] : await this.memberships();
    if (mode === "mine") {
      const joined = new Set(memberships.map((m) => m.community_id));
      ids = ids.filter((cid) => joined.has(cid));
    }
    if (!ids.length) return [];
    const hidden = await this.hiddenAuthors();
    const filters = [
      { field: "community_id", value: ids },
      { field: "status", value: "published" },
    ];
    let eligible: Post[];
    if (mode === "for-you") {
      eligible = [];
      // Only the newest 200 visible originals can enter the ranked feed.
      for (
        let offset = 0;
        offset < 1000 && eligible.length < 200;
        offset += 100
      ) {
        const batch = await this.repo.list("posts", filters, {
          limit: 100,
          offset,
          desc: true,
        });
        eligible.push(...batch.filter((p) => !hidden.has(p.author_id)));
        if (batch.length < 100) break;
        if (offset === 900 && eligible.length < 200)
          throw new AccessError("Beta dataset limit reached");
      }
      eligible = eligible.slice(0, 200);
    } else {
      eligible = (await this.allRows("posts", filters, true)).filter(
        (p) => !hidden.has(p.author_id),
      );
    }
    if (mode === "for-you") {
      const [connections, likes, saved, comments] = await Promise.all([
        this.connections(),
        this.allRows("post_likes", [
          { field: "user_id", value: this.actor.id },
        ]),
        this.allRows("bookmarks", [{ field: "user_id", value: this.actor.id }]),
        this.allRows("comments", [
          { field: "author_id", value: this.actor.id },
          { field: "status", value: "published" },
        ]),
      ]);
      // Rank a bounded recent candidate window; no demo fixture or browser state is used.
      eligible = rankForYou(
        {
          joined: memberships.map((m) => m.community_id),
          following: connections
            .filter((c) => c.kind === "follow")
            .map((c) => c.target_id),
          likes: likes.map((l) => l.post_id),
          saved: saved.map((b) => b.post_id),
          comments: comments.map((c) => ({
            post: c.post_id,
            authorId: "me",
            deleted: false,
          })),
          profile: { neighborhood: "" },
          blocked: [...hidden],
          muted: [],
        },
        eligible.slice(0, 200).map((p) => ({
          ...p,
          community: p.community_id,
          authorId: p.author_id,
          createdAt: p.created_at,
        })),
        now,
      );
    }
    if (eligible.length) {
      const reposts = await this.rowsByIds(
        "post_reposts",
        "post_id",
        eligible.map((post) => post.id),
      );
      const byPost = new Map<string, FeedPost[]>();
      const byId = new Map(eligible.map((p) => [p.id, p]));
      for (const repost of reposts) {
        const source = byId.get(repost.post_id);
        if (!source || hidden.has(repost.user_id)) continue;
        const entries = byPost.get(source.id) ?? [];
        entries.push(repostEntry(source, repost));
        byPost.set(source.id, entries);
      }
      const entries: FeedPost[] = eligible.flatMap((p) => [
        p,
        ...(byPost.get(p.id) ?? []).sort(newestPost),
      ]);
      const offset = pageOffset(page);
      return (mode === "for-you" ? entries : entries.sort(newestPost)).slice(
        offset,
        offset + 21,
      );
    }
    return [];
  }
  async post(pid: string) {
    const p = validId(pid) ? await this.repo.get("posts", pid) : null;
    if (!p) throw new AccessError();
    await this.community(p.community_id);
    if ((await this.hiddenAuthors()).has(p.author_id)) throw new AccessError();
    if (p.status !== "published" && p.author_id !== this.actor.id)
      throw new AccessError();
    return p;
  }
  async comments(pid: string, page = 1) {
    return (await this.commentThread(pid, page)).comments;
  }
  async commentThread(pid: string, page: number, focus?: string) {
    await this.post(pid);
    const hidden = await this.hiddenAuthors();
    const rows = await this.allRows(
      "comments",
      [
        { field: "post_id", value: pid },
        { field: "status", value: ["published", "deleted"] },
      ],
      true,
    );
    const visibleParents = new Set(
      rows
        .filter(
          (reply) =>
            reply.status === "published" && !hidden.has(reply.author_id),
        )
        .map((reply) => reply.parent_id),
    );
    const visible = rows.filter(
      (c) =>
        !hidden.has(c.author_id) &&
        (c.status === "published" || visibleParents.has(c.id)),
    );
    const index = focus
      ? visible.findIndex((c) => c.id === focus && c.status === "published")
      : -1;
    if (index >= 0) page = Math.floor(index / 20) + 1;
    const offset = pageOffset(page);
    return {
      comments: visible.slice(offset, offset + 21),
      page,
      missing: Boolean(focus && index < 0),
    };
  }
  async createPost(cid: string, body: string, draftId?: string) {
    if (draftId && !validId(draftId)) throw new AccessError();
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      await svc.joined(cid);
      if (draftId) await svc.fenceParticipants([]);
      const media = draftId
        ? await repo.list(
            "post_media",
            [{ field: "post_id", value: draftId }],
            { limit: 5 },
          )
        : [];
      if (
        media.length > 4 ||
        media.some(
          (m) =>
            m.owner_id !== this.actor.id ||
            !m.ready ||
            Date.parse(m.created_at) <= Date.now() - draftLifetimeMs,
        )
      )
        throw new AccessError();
      body = text(body, media.length ? 0 : 1, 5000);
      // Serialize publication with cleanup's claim on the same media rows.
      for (const attachment of media)
        await repo.update("post_media", attachment.id, { ready: true });
      return repo.create("posts", draftId || id(), {
        author_id: this.actor.id,
        community_id: cid,
        body,
        status: "published",
      });
    });
  }
  async reserveMedia(
    fileId: string,
    media: Omit<Rows["post_media"], "id" | "created_at" | "ready" | "owner_id">,
  ) {
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      await svc.fenceParticipants([]);
      if (
        (await repo.get("post_media", fileId)) ||
        (await repo.get("posts", media.post_id))
      )
        throw new AccessError();
      const pending = await repo.list(
        "post_media",
        [{ field: "post_id", value: media.post_id }],
        { limit: 5 },
      );
      if (
        pending.length >= 4 ||
        pending.some(
          (m) => m.owner_id !== this.actor.id || m.position === media.position,
        )
      )
        throw new AccessError();
      await repo.create("post_media", fileId, {
        ...media,
        owner_id: this.actor.id,
        ready: false,
      });
    });
  }
  async mediaForPosts(posts: Pick<Post, "id" | "author_id">[]) {
    const owners = new Map(posts.map((p) => [p.id, p.author_id]));
    const ids = [...owners.keys()];
    if (!ids.length) return [];
    return (
      await this.allRows("post_media", [{ field: "post_id", value: ids }])
    )
      .filter((m) => m.ready && owners.get(m.post_id) === m.owner_id)
      .sort((a, b) => a.position - b.position);
  }
  async mediaForFile(fileId: string) {
    if (!validId(fileId)) throw new AccessError();
    const rows = await this.repo.list(
      "post_media",
      [{ field: "file_id", value: fileId }],
      { limit: 2 },
    );
    if (rows.length !== 1 || !rows[0].ready) throw new AccessError();
    const post = await this.post(rows[0].post_id);
    if (post.status !== "published" || post.author_id !== rows[0].owner_id)
      throw new AccessError();
    return rows[0];
  }
  async editPost(pid: string, body: string) {
    body = text(body, 1, 5000);
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const p = await svc.post(pid);
      owner(this.actor.id, p.author_id);
      await svc.joined(p.community_id);
      if (p.status !== "published")
        throw new AccessError("Moderated content cannot be edited");
      return repo.update("posts", pid, { body });
    });
  }
  async deletePost(pid: string) {
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const p = await svc.post(pid);
      owner(this.actor.id, p.author_id);
      await repo.update("posts", pid, { status: "deleted", body: "[deleted]" });
    });
  }
  async createComment(pid: string, body: string, parentId = "") {
    body = text(body, 1, 2000);
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const p = await svc.post(pid);
      if (p.status !== "published") throw new AccessError();
      await svc.joined(p.community_id);
      let recipient = p.author_id;
      if (parentId) {
        if (!validId(parentId)) throw new AccessError();
        const parent = await repo.get("comments", parentId);
        if (
          !parent ||
          parent.post_id !== pid ||
          parent.status !== "published" ||
          (await svc.hiddenAuthors()).has(parent.author_id)
        )
          throw new AccessError();
        recipient = parent.author_id;
      }
      await svc.fenceParticipants([p.author_id, recipient]);
      const comment = await repo.create("comments", id(), {
        author_id: this.actor.id,
        post_id: pid,
        parent_id: parentId || null,
        body,
        status: "published",
      });
      await svc.notify(
        recipient,
        parentId ? "reply" : "comment",
        comment.id,
        pid,
        comment.id,
      );
      if (parentId && p.author_id !== recipient)
        await svc.notify(p.author_id, "comment", comment.id, pid, comment.id);
      return comment;
    });
  }
  async editComment(cid: string, body: string) {
    if (!validId(cid)) throw new AccessError();
    body = text(body, 1, 2000);
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const c = await repo.get("comments", cid);
      if (!c) throw new AccessError();
      owner(this.actor.id, c.author_id);
      const p = await svc.post(c.post_id);
      await svc.joined(p.community_id);
      if (c.status !== "published" || p.status !== "published")
        throw new AccessError();
      await svc.fenceParticipants([p.author_id]);
      return repo.update("comments", cid, { body });
    });
  }
  async deleteComment(cid: string) {
    if (!validId(cid)) throw new AccessError();
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const c = await repo.get("comments", cid);
      if (!c) throw new AccessError();
      owner(this.actor.id, c.author_id);
      const post = await svc.post(c.post_id);
      await svc.fenceParticipants([post.author_id]);
      await repo.update("comments", cid, {
        status: "deleted",
        body: "[deleted]",
      });
    });
  }
  async report(pid: string, reason: string, commentId = "") {
    const p = await this.post(pid);
    if (p.status !== "published") throw new AccessError();
    if (commentId) {
      if (!validId(commentId)) throw new AccessError();
      const c = await this.repo.get("comments", commentId);
      if (
        !c ||
        c.post_id !== pid ||
        c.status !== "published" ||
        (await this.hiddenAuthors()).has(c.author_id)
      )
        throw new AccessError();
    }
    const rid = membershipId(
      this.actor.id,
      commentId ? JSON.stringify([pid, commentId]) : pid,
    );
    await this.repo.create("reports", rid, {
      comment_id: commentId || null,
      post_id: pid,
      reporter_id: this.actor.id,
      reason: text(reason, 5, 1000),
      status: "open",
    });
  }
  async target(uid: string) {
    if (!validId(uid) || uid === this.actor.id) throw new AccessError();
    const mine = await this.resident();
    const matches = await this.repo.list(
      "profiles",
      [{ field: "user_id", value: uid }],
      { limit: 2 },
    );
    const p = matches[0];
    if (matches.length !== 1 || !p.onboarded || p.city_id !== mine.city_id)
      throw new AccessError();
    return { id: p.user_id, display_name: p.display_name };
  }
  // Touch shared participant rows inside the transaction. Block and interaction
  // writers then conflict even when the connection query originally found no row.
  private async fenceParticipants(uids: string[]) {
    for (const uid of [...new Set([this.actor.id, ...uids])].sort()) {
      const participant = new CityService(this.repo, { id: uid, name: "" });
      const profile = await participant.resident();
      await this.repo.update("profiles", profile.id, { social_version: id() });
    }
  }
  async notify(
    recipient: string,
    kind: Notification["kind"],
    event: string,
    postId?: string,
    commentId?: string,
  ) {
    if (recipient === this.actor.id) return;
    const receiver = new CityService(this.repo, { id: recipient, name: "" });
    await receiver.resident();
    if (
      (await receiver.hiddenAuthors()).has(this.actor.id) ||
      (await this.hiddenAuthors()).has(recipient)
    )
      return;
    const nid = membershipId(recipient, JSON.stringify([kind, event]));
    if (await this.repo.get("notifications", nid)) return;
    await this.repo.create("notifications", nid, {
      recipient_id: recipient,
      actor_id: this.actor.id,
      kind,
      post_id: postId || null,
      comment_id: commentId || null,
      is_read: false,
    });
  }
  async interact(pid: string, kind: "like" | "bookmark", enabled: boolean) {
    if (!["like", "bookmark"].includes(kind)) throw new AccessError();
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      const p = await svc.post(pid);
      if (p.status !== "published") throw new AccessError();
      await svc.fenceParticipants([p.author_id]);
      const table = kind === "like" ? "post_likes" : "bookmarks";
      const rid = membershipId(this.actor.id, pid);
      const existing = await repo.get(table, rid);
      if (existing) {
        owner(this.actor.id, existing.user_id);
        if (existing.post_id !== pid) throw new AccessError();
      }
      if (enabled && !existing) {
        await repo.create(table, rid, { user_id: this.actor.id, post_id: pid });
        if (kind === "like") await svc.notify(p.author_id, "like", rid, pid);
      } else if (!enabled && existing) await repo.delete(table, rid);
    });
  }
  private async messagePeer(uid: string, writing = false) {
    if (!this.repo.supportsMessages) throw new AccessError();
    const peer = await this.target(uid);
    if (writing) await this.fenceParticipants([uid]);
    const [outgoing, incoming] = await Promise.all([
      this.repo.list(
        "connections",
        [
          { field: "user_id", value: this.actor.id },
          { field: "target_id", value: uid },
          { field: "kind", value: ["mute", "block"] },
        ],
        { limit: 1 },
      ),
      this.repo.list(
        "connections",
        [
          { field: "user_id", value: uid },
          { field: "target_id", value: this.actor.id },
          { field: "kind", value: "block" },
        ],
        { limit: 1 },
      ),
    ]);
    if (outgoing.length || incoming.length) throw new AccessError();
    return peer;
  }
  private async dialogBetween(uid: string) {
    const [left, right] = [this.actor.id, uid].sort();
    const key = friendshipId(left, right);
    const dialog = await this.repo.get("dialogs", key);
    if (dialog && (dialog.left_id !== left || dialog.right_id !== right))
      throw new AccessError();
    return { key, left, right, dialog };
  }
  private dialogReceipts(dialog: Dialog) {
    return dialog.left_id === this.actor.id
      ? {
          mine: dialog.left_read,
          peer: dialog.right_read,
          incoming: dialog.right_sent,
        }
      : {
          mine: dialog.right_read,
          peer: dialog.left_read,
          incoming: dialog.left_sent,
        };
  }
  async dialogs() {
    if (!this.repo.supportsMessages) throw new AccessError();
    const actor = this.actor.id;
    const [left, right, hidden, resident] = await Promise.all([
      this.allRows("dialogs", [{ field: "left_id", value: actor }]),
      this.allRows("dialogs", [{ field: "right_id", value: actor }]),
      this.hiddenAuthors(),
      this.resident(),
    ]);
    const people = await this.visiblePeople(
      [
        ...left.map((dialog) => ({ uid: dialog.right_id, dialog })),
        ...right.map((dialog) => ({ uid: dialog.left_id, dialog })),
      ],
      resident.city_id,
      hidden,
    );
    return people
      .map(({ uid, name, dialog }) => {
        const { mine, incoming } = this.dialogReceipts(dialog);
        return {
          uid,
          name,
          at: dialog.last_message_at,
          unread: incoming > mine,
        };
      })
      .sort((a, b) => b.at.localeCompare(a.at) || a.uid.localeCompare(b.uid));
  }
  async preferences(uid = this.actor.id): Promise<ResidentPreferences> {
    if (!validId(uid)) throw new AccessError();
    if (!this.repo.supportsPreferences) {
      return { dm_policy: "everyone", read_receipts: true };
    }
    const row = await this.repo.get("user_preferences", uid);
    if (!row) return { dm_policy: "everyone", read_receipts: true };
    owner(uid, row.user_id);
    const dm_policy = DM_POLICIES.includes(row.dm_policy)
      ? row.dm_policy
      : "everyone";
    return { dm_policy, read_receipts: Boolean(row.read_receipts) };
  }
  async updatePreferences(
    dm_policy: DmPolicy,
    read_receipts: boolean,
  ): Promise<ResidentPreferences> {
    if (!this.repo.supportsPreferences) throw new AccessError();
    if (!DM_POLICIES.includes(dm_policy) || typeof read_receipts !== "boolean")
      throw new AccessError("Invalid input");
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor, this.moderators);
      await svc.resident();
      await svc.fenceParticipants([]);
      const existing = await repo.get("user_preferences", this.actor.id);
      if (existing) {
        owner(this.actor.id, existing.user_id);
        await repo.update("user_preferences", this.actor.id, {
          dm_policy,
          read_receipts,
        });
      } else {
        await repo.create("user_preferences", this.actor.id, {
          user_id: this.actor.id,
          dm_policy,
          read_receipts,
        });
      }
      return { dm_policy, read_receipts };
    });
  }
  async canMessagePeer(uid: string): Promise<boolean> {
    if (!validId(uid) || uid === this.actor.id) return false;
    const prefs = await this.preferences(uid);
    if (prefs.dm_policy === "everyone") return true;
    if (prefs.dm_policy === "nobody") return false;
    if (!this.repo.supportsFriendships) return false;
    const row = await this.repo.get(
      "friendships",
      friendshipId(this.actor.id, uid),
    );
    return Boolean(
      row &&
        row.status === "accepted" &&
        ((row.requester_id === this.actor.id && row.recipient_id === uid) ||
          (row.requester_id === uid && row.recipient_id === this.actor.id)),
    );
  }
  async blockedAndMutedUsers() {
    const resident = await this.resident();
    const conns = await this.allRows("connections", [
      { field: "user_id", value: this.actor.id },
      { field: "kind", value: ["block", "mute"] },
    ]);
    const blockedIds = [
      ...new Set(conns.filter((c) => c.kind === "block").map((c) => c.target_id)),
    ];
    const mutedIds = [
      ...new Set(conns.filter((c) => c.kind === "mute").map((c) => c.target_id)),
    ];
    const allIds = [...new Set([...blockedIds, ...mutedIds])];
    const profiles = allIds.length
      ? await this.rowsByIds("profiles", "user_id", allIds)
      : [];
    const names = new Map(
      profiles
        .filter((p) => p.onboarded && p.city_id === resident.city_id)
        .map((p) => [p.user_id, p.display_name]),
    );
    const project = (uids: string[]) =>
      uids
        .flatMap((uid) => {
          const name = names.get(uid);
          return name === undefined ? [] : [{ uid, name }];
        })
        .sort(
          (a, b) => a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid),
        );
    return {
      blocked: project(blockedIds),
      muted: project(mutedIds),
    };
  }
  async reserveMessageAttachment(
    peerUid: string,
    fileId: string,
    meta: {
      draft_id: string;
      file_name: string;
      mime: string;
      bytes: number;
      position: number;
    },
  ): Promise<MessageAttachment> {
    if (
      !this.repo.supportsMessageAttachments ||
      !validId(peerUid) ||
      !validId(fileId) ||
      !validId(meta.draft_id) ||
      !Number.isInteger(meta.position) ||
      meta.position < 0 ||
      meta.position >= maxAttachmentsPerMessage ||
      !isAttachmentMime(meta.mime) ||
      !Number.isSafeInteger(meta.bytes) ||
      meta.bytes < (meta.mime === "text/plain" ? 1 : 16) ||
      meta.bytes > maxAttachmentBytes
    )
      throw new AccessError("Invalid input");
    const fileName = sanitizeFileName(meta.file_name);
    return this.messageTransaction(async (svc, repo) => {
      await svc.messagePeer(peerUid, true);
      if (!(await svc.canMessagePeer(peerUid)))
        throw new AccessError("Recipient messaging restricted");
      const { key } = await svc.dialogBetween(peerUid);
      if (
        (await repo.get("message_attachments", fileId)) ||
        (await repo.get("messages", meta.draft_id))
      )
        throw new AccessError();
      const pending = await repo.list(
        "message_attachments",
        [{ field: "message_id", value: meta.draft_id }],
        { limit: maxAttachmentsPerMessage + 1 },
      );
      if (
        pending.length >= maxAttachmentsPerMessage ||
        pending.some(
          (item) =>
            item.owner_id !== this.actor.id ||
            item.dialog_id !== key ||
            item.position === meta.position ||
            item.file_id === fileId,
        )
      )
        throw new AccessError();
      return repo.create("message_attachments", fileId, {
        dialog_id: key,
        message_id: meta.draft_id,
        file_id: fileId,
        owner_id: this.actor.id,
        file_name: fileName,
        mime: meta.mime,
        bytes: meta.bytes,
        position: meta.position,
        ready: false,
      });
    });
  }
  async attachmentForFile(fileId: string): Promise<MessageAttachment> {
    if (!this.repo.supportsMessageAttachments || !validId(fileId))
      throw new AccessError();
    const rows = await this.repo.list(
      "message_attachments",
      [{ field: "file_id", value: fileId }],
      { limit: 2 },
    );
    if (rows.length !== 1 || !rows[0].ready) throw new AccessError();
    const att = rows[0];
    const dialog = await this.repo.get("dialogs", att.dialog_id);
    if (
      !dialog ||
      (this.actor.id !== dialog.left_id && this.actor.id !== dialog.right_id)
    )
      throw new AccessError();
    const peerUid =
      dialog.left_id === this.actor.id ? dialog.right_id : dialog.left_id;
    await this.messagePeer(peerUid, false);
    const msg = await this.repo.get("messages", att.message_id);
    if (
      !msg ||
      msg.dialog_id !== dialog.id ||
      msg.sender_id !== att.owner_id ||
      msg.deleted_at
    )
      throw new AccessError();
    return att;
  }
  async chat(uid: string, before?: number) {
    const [peer, myProfile, { dialog }, canSend, myPrefs, peerPrefs] =
      await Promise.all([
        this.messagePeer(uid),
        this.resident(),
        this.dialogBetween(uid),
        this.canMessagePeer(uid),
        this.preferences(this.actor.id),
        this.preferences(uid),
      ]);
    const receiptsShared = myPrefs.read_receipts && peerPrefs.read_receipts;
    if (!dialog) {
      return {
        peer,
        canSend,
        readReceiptsEnabled: myPrefs.read_receipts,
        receiptsShared,
        lastSent: 0,
        messages: [] as ChatMessage[],
        older: null,
        readThrough: null,
      };
    }
    const latest = Math.max(dialog.left_sent, dialog.right_sent);
    const end = before === undefined ? latest : Math.min(latest, before - 1);
    const start = Math.max(1, end - 19);
    const sequence = Array.from(
      { length: Math.max(0, end - start + 1) },
      (_, index) => start + index,
    );
    const history = sequence.length
      ? await this.repo.list(
          "messages",
          [
            { field: "dialog_id", value: dialog.id },
            { field: "sequence", value: sequence },
          ],
          { limit: sequence.length },
        )
      : [];
    const sorted = history.sort((a, b) => a.sequence - b.sequence);
    const byId = new Map<string, Message>(sorted.map((row) => [row.id, row]));
    const missingReplyIds = [
      ...new Set(
        sorted.flatMap((row) =>
          !row.deleted_at && row.reply_to_id && !byId.has(row.reply_to_id)
            ? [row.reply_to_id]
            : [],
        ),
      ),
    ];
    const replyRows = missingReplyIds.length
      ? await this.rowsByIds("messages", "id", missingReplyIds)
      : [];
    for (const ref of replyRows) byId.set(ref.id, ref);
    const activeIds = [
      ...new Set([
        ...sorted.filter((row) => !row.deleted_at).map((row) => row.id),
        ...sorted.flatMap((row) => {
          if (row.deleted_at || !row.reply_to_id) return [];
          const ref = byId.get(row.reply_to_id);
          return ref && ref.dialog_id === dialog.id && !ref.deleted_at
            ? [ref.id]
            : [];
        }),
      ]),
    ];
    const attachmentRows =
      this.repo.supportsMessageAttachments && activeIds.length
        ? await this.rowsByIds("message_attachments", "message_id", activeIds)
        : [];
    const attachmentsByMessage = new Map<string, MessageAttachment[]>();
    for (const att of attachmentRows) {
      if (!att.ready || att.dialog_id !== dialog.id) continue;
      const list = attachmentsByMessage.get(att.message_id) ?? [];
      list.push(att);
      attachmentsByMessage.set(att.message_id, list);
    }
    const receipts = this.dialogReceipts(dialog);
    const messages: ChatMessage[] = sorted.map((row) => {
      const deleted = Boolean(row.deleted_at);
      const edited = !deleted && Boolean(row.edited_at);
      const attachments: ChatAttachment[] = deleted
        ? []
        : (attachmentsByMessage.get(row.id) ?? [])
            .filter((att) => att.owner_id === row.sender_id)
            .sort((a, b) => a.position - b.position)
            .map((att) => ({
              id: att.id,
              fileId: att.file_id,
              fileName: att.file_name,
              mime: att.mime,
              bytes: att.bytes,
              isImage: isImageAttachment(att.mime),
              url: "/api/messages/files/" + att.file_id,
            }));
      let replyTo: MessageReplyPreview | null = null;
      if (!deleted && row.reply_to_id) {
        const ref = byId.get(row.reply_to_id);
        if (!ref || ref.dialog_id !== dialog.id) {
          replyTo = { status: "unavailable" };
        } else if (ref.deleted_at) {
          replyTo = { status: "deleted" };
        } else {
          const refAttachments = (attachmentsByMessage.get(ref.id) ?? []).filter(
            (att) => att.owner_id === ref.sender_id,
          );
          replyTo = {
            status: "ok",
            id: ref.id,
            senderName:
              ref.sender_id === this.actor.id
                ? myProfile.display_name
                : peer.display_name,
            body: ref.body.slice(0, 140),
            hasAttachments: refAttachments.length > 0,
          };
        }
      }
      return {
        ...row,
        body: deleted ? "" : row.body,
        mine: row.sender_id === this.actor.id,
        read:
          row.sender_id === this.actor.id
            ? receiptsShared && row.sequence <= receipts.peer
            : row.sequence <= receipts.mine,
        deleted,
        edited,
        replyTo,
        attachments,
      };
    });
    const readThrough =
      messages.findLast((row) => !row.mine && !row.read)?.id ?? null;
    return {
      peer,
      canSend,
      readReceiptsEnabled: myPrefs.read_receipts,
      receiptsShared,
      lastSent:
        dialog.left_id === this.actor.id ? dialog.left_sent : dialog.right_sent,
      messages,
      older: start > 1 ? start : null,
      readThrough,
    };
  }
  async searchChat(
    uid: string,
    rawQuery: string,
    page = 1,
  ): Promise<{
    peer: { id: string; display_name: string };
    results: ChatSearchResult[];
    more: boolean;
    total: number;
  }> {
    if (!this.repo.supportsMessages || !Number.isInteger(page) || page < 1)
      throw new AccessError("Invalid search query");
    const needle = rawQuery.trim().normalize("NFC");
    if (!needle || needle.length > 80)
      throw new AccessError("Invalid search query");
    const lowerNeedle = needle.toLocaleLowerCase();
    const [peer, myProfile, { dialog }] = await Promise.all([
      this.messagePeer(uid),
      this.resident(),
      this.dialogBetween(uid),
    ]);
    if (!dialog) return { peer, results: [], more: false, total: 0 };
    const [allMessages, allAttachments] = await Promise.all([
      this.allRows("messages", [{ field: "dialog_id", value: dialog.id }]),
      this.repo.supportsMessageAttachments
        ? this.allRows("message_attachments", [
            { field: "dialog_id", value: dialog.id },
          ])
        : Promise.resolve([] as MessageAttachment[]),
    ]);
    const attsByMessage = new Map<string, MessageAttachment[]>();
    for (const att of allAttachments) {
      if (!att.ready) continue;
      const list = attsByMessage.get(att.message_id) ?? [];
      list.push(att);
      attsByMessage.set(att.message_id, list);
    }
    const matches = allMessages
      .filter((msg) => {
        if (msg.deleted_at) return false;
        const msgAtts = (attsByMessage.get(msg.id) ?? []).filter(
          (att) => att.owner_id === msg.sender_id,
        );
        return (
          msg.body.normalize("NFC").toLocaleLowerCase().includes(lowerNeedle) ||
          msgAtts.some((att) =>
            att.file_name
              .normalize("NFC")
              .toLocaleLowerCase()
              .includes(lowerNeedle),
          )
        );
      })
      .sort((a, b) => b.sequence - a.sequence);
    const offset = pageOffset(page);
    const sliced = matches.slice(offset, offset + 20);
    const results: ChatSearchResult[] = sliced.map((msg) => {
      const attachmentCount = (attsByMessage.get(msg.id) ?? []).filter(
        (att) => att.owner_id === msg.sender_id,
      ).length;
      return {
        id: msg.id,
        sequence: msg.sequence,
        senderId: msg.sender_id,
        senderName:
          msg.sender_id === this.actor.id
            ? myProfile.display_name
            : peer.display_name,
        mine: msg.sender_id === this.actor.id,
        body: msg.body,
        created_at: msg.created_at,
        edited: Boolean(msg.edited_at),
        attachmentCount,
      };
    });
    return {
      peer,
      results,
      more: matches.length > offset + 20,
      total: matches.length,
    };
  }
  private async messageTransaction<T>(
    work: (service: CityService, repo: Repository) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.repo.transaction((repo) =>
          work(new CityService(repo, this.actor, this.moderators), repo),
        );
      } catch (error) {
        // A conflict invalidates the snapshot. Reauthorize in a fresh transaction.
        if (
          !(error instanceof BackendUnavailableError) ||
          error.code !== 409 ||
          attempt >= 3
        )
          throw error;
      }
    }
  }
  async sendMessage(
    uid: string,
    body: string,
    requestId: string,
    options?: { replyToId?: string; draftId?: string },
  ) {
    if (!this.repo.supportsMessages || !validId(requestId))
      throw new AccessError();
    const replyToId = options?.replyToId?.trim() || "";
    const draftId = options?.draftId?.trim() || "";
    if (replyToId && !validId(replyToId)) throw new AccessError("Invalid input");
    if (draftId && (!this.repo.supportsMessageAttachments || !validId(draftId)))
      throw new AccessError("Invalid input");
    const content = draftId ? text(body, 0, 2000) : text(body, 1, 2000);
    await this.messageTransaction(async (svc, repo) => {
      await svc.messagePeer(uid, true);
      if (!(await svc.canMessagePeer(uid)))
        throw new AccessError("Recipient messaging restricted");
      // Messaging does not require friendship. messagePeer and the participant
      // transaction fence enforce resident visibility, block, and DM policy restrictions.
      const { key, left, right, dialog } = await svc.dialogBetween(uid);
      const messageId = membershipId(
        this.actor.id,
        JSON.stringify([key, requestId]),
      );
      const existing = await repo.get("messages", messageId);
      if (existing) {
        if (
          existing.dialog_id !== key ||
          existing.sender_id !== this.actor.id ||
          existing.body !== content ||
          (existing.reply_to_id ?? null) !== (replyToId || null)
        )
          throw new AccessError();
        return;
      }
      if (replyToId) {
        const targetMsg = await repo.get("messages", replyToId);
        if (!targetMsg || targetMsg.dialog_id !== key || targetMsg.deleted_at)
          throw new AccessError();
      }
      if (draftId) {
        const staged = await svc.allRows("message_attachments", [
          { field: "message_id", value: draftId },
        ]);
        if (
          staged.length < 1 ||
          staged.length > maxAttachmentsPerMessage ||
          staged.some(
            (item) =>
              !item.ready ||
              item.owner_id !== this.actor.id ||
              item.dialog_id !== key ||
              Date.parse(item.created_at) <= Date.now() - draftLifetimeMs,
          )
        )
          throw new AccessError();
        if (!content && !staged.length) throw new AccessError("Invalid input");
        for (const item of staged)
          await repo.update("message_attachments", item.id, {
            message_id: messageId,
          });
      }

      const sequence =
        1 + Math.max(dialog?.left_sent ?? 0, dialog?.right_sent ?? 0);
      if (!Number.isSafeInteger(sequence)) throw new AccessError();
      const sent =
        this.actor.id === left
          ? { left_sent: sequence }
          : { right_sent: sequence };
      const data = { ...sent, last_message_at: new Date().toISOString() };
      if (dialog) await repo.update("dialogs", key, data);
      else
        await repo.create("dialogs", key, {
          left_id: left,
          right_id: right,
          left_sent: 0,
          right_sent: 0,
          left_read: 0,
          right_read: 0,
          ...data,
        });
      await repo.create("messages", messageId, {
        dialog_id: key,
        sender_id: this.actor.id,
        sequence,
        body: content,
        reply_to_id: replyToId || null,
        edited_at: null,
        deleted_at: null,
      });
      await svc.notify(uid, "direct_message", messageId);
    });
  }
  async editMessage(uid: string, messageId: string, body: string) {
    if (!this.repo.supportsMessages || !validId(uid) || !validId(messageId))
      throw new AccessError();
    const content = text(body, 0, 2000);
    await this.messageTransaction(async (svc, repo) => {
      await svc.messagePeer(uid, true);
      const { dialog } = await svc.dialogBetween(uid);
      const msg = await repo.get("messages", messageId);
      if (!dialog || !msg || msg.dialog_id !== dialog.id || msg.deleted_at)
        throw new AccessError();
      owner(this.actor.id, msg.sender_id);
      if (!content) {
        const hasAttachments = repo.supportsMessageAttachments
          ? (
              await svc.allRows("message_attachments", [
                { field: "message_id", value: messageId },
              ])
            ).some(
              (att) =>
                att.ready &&
                att.owner_id === this.actor.id &&
                att.dialog_id === dialog.id,
            )
          : false;
        if (!hasAttachments) throw new AccessError("Invalid input");
      }
      if (msg.body === content) return;
      await repo.update("messages", messageId, {
        body: content,
        edited_at: new Date().toISOString(),
      });
    });
  }
  async deleteMessage(
    uid: string,
    messageId: string,
  ): Promise<{ deletedFileIds: string[] }> {
    if (!this.repo.supportsMessages || !validId(uid) || !validId(messageId))
      throw new AccessError();
    return this.messageTransaction(async (svc, repo) => {
      await svc.messagePeer(uid, true);
      const { dialog } = await svc.dialogBetween(uid);
      const msg = await repo.get("messages", messageId);
      if (!dialog || !msg || msg.dialog_id !== dialog.id)
        throw new AccessError();
      owner(this.actor.id, msg.sender_id);
      if (msg.deleted_at) return { deletedFileIds: [] };
      const deletedFileIds: string[] = [];
      if (repo.supportsMessageAttachments) {
        const attachments = await svc.allRows("message_attachments", [
          { field: "message_id", value: messageId },
        ]);
        for (const att of attachments) {
          if (att.owner_id === this.actor.id && att.dialog_id === dialog.id) {
            await repo.update("message_attachments", att.id, { ready: false });
            deletedFileIds.push(att.file_id);
          }
        }
      }
      await repo.update("messages", messageId, {
        body: "[deleted]",
        deleted_at: new Date().toISOString(),
      });
      return { deletedFileIds };
    });
  }
  async readMessages(uid: string, through: string) {
    if (!this.repo.supportsMessages || !validId(through))
      throw new AccessError();
    await this.messageTransaction(async (svc, repo) => {
      await svc.messagePeer(uid, true);
      const { dialog } = await svc.dialogBetween(uid);
      const message = await repo.get("messages", through);
      if (
        !dialog ||
        !message ||
        message.dialog_id !== dialog.id ||
        message.sender_id !== uid
      )
        throw new AccessError();
      if (message.sequence <= svc.dialogReceipts(dialog).mine) return;
      const field =
        this.actor.id === dialog.left_id ? "left_read" : "right_read";
      await repo.update("dialogs", dialog.id, { [field]: message.sequence });
    });
  }
  async reportMessage(
    peerUid: string,
    messageId: string,
    category: string,
    description?: string,
  ): Promise<{ id: string; duplicate: boolean }> {
    if (
      !this.repo.supportsMessageReports ||
      !validId(peerUid) ||
      !validId(messageId) ||
      !MESSAGE_REPORT_CATEGORIES.includes(category as MessageReportCategory)
    )
      throw new AccessError("Invalid input");
    const trimmedDesc =
      description === undefined ? null : description.trim() || null;
    if (trimmedDesc !== null && trimmedDesc.length > 1000)
      throw new AccessError("Invalid input");
    return this.messageTransaction(async (svc, repo) => {
      await svc.target(peerUid);
      const { dialog } = await svc.dialogBetween(peerUid);
      if (!dialog) throw new AccessError();
      const message = await repo.get("messages", messageId);
      if (
        !message ||
        message.dialog_id !== dialog.id ||
        message.sender_id !== peerUid
      )
        throw new AccessError();
      if (message.deleted_at) throw new AccessError("Deleted message");
      const reportId = membershipId(
        this.actor.id,
        JSON.stringify(["msg_report", dialog.id, messageId]),
      );
      const existing = await repo.get("message_reports", reportId);
      if (existing) {
        if (
          existing.reporter_id !== this.actor.id ||
          existing.dialog_id !== dialog.id ||
          existing.message_id !== messageId
        )
          throw new AccessError();
        return { id: existing.id, duplicate: true };
      }
      const excerpt =
        message.body.length > 500
          ? message.body.slice(0, 497) + "..."
          : message.body;
      const created = await repo.create("message_reports", reportId, {
        dialog_id: dialog.id,
        message_id: messageId,
        reporter_id: this.actor.id,
        reported_user_id: peerUid,
        category: category as MessageReportCategory,
        description: trimmedDesc,
        evidence_excerpt: excerpt,
        evidence_created_at: message.created_at,
        status: "open",
        reviewer_id: null,
      });
      return { id: created.id, duplicate: false };
    });
  }
  async residentDirectory(query = "", page = 1) {
    const resident = await this.resident();
    const needle = query.trim().normalize("NFC").toLowerCase();
    if (needle.length > 80) throw new AccessError("Invalid search");
    const [profiles, hidden] = await Promise.all([
      this.allRows("profiles", [{ field: "city_id", value: resident.city_id }]),
      this.hiddenAuthors(),
    ]);
    const matches = profiles
      .filter(
        (p) =>
          p.onboarded &&
          p.user_id !== this.actor.id &&
          validId(p.user_id) &&
          !hidden.has(p.user_id) &&
          p.display_name.normalize("NFC").toLowerCase().includes(needle),
      )
      .sort(
        (a, b) =>
          a.display_name.localeCompare(b.display_name, "kk") ||
          a.user_id.localeCompare(b.user_id),
      );
    const offset = pageOffset(page);
    const visible = matches.slice(offset, offset + 20);
    const ids = visible.map((p) => p.user_id);
    const [follows, friendships, prefsRows] = await Promise.all([
      ids.length
        ? this.repo.list(
            "connections",
            [
              { field: "user_id", value: this.actor.id },
              { field: "target_id", value: ids },
              { field: "kind", value: "follow" },
            ],
            { limit: 20 },
          )
        : [],
      this.repo.supportsFriendships && ids.length
        ? this.rowsByIds(
            "friendships",
            "id",
            ids.map((uid) => friendshipId(this.actor.id, uid)),
          )
        : [],
      this.repo.supportsPreferences && ids.length
        ? this.rowsByIds("user_preferences", "user_id", ids)
        : [],
    ]);
    const policyByUser = new Map<string, DmPolicy>(
      prefsRows.map((r) => [
        r.user_id,
        DM_POLICIES.includes(r.dm_policy) ? r.dm_policy : "everyone",
      ]),
    );
    return {
      more: matches.length > offset + 20,
      people: visible.map((p) => {
        const row = friendships.find(
          (r) =>
            activeFriendship(r) &&
            ((r.requester_id === this.actor.id &&
              r.recipient_id === p.user_id) ||
              (r.recipient_id === this.actor.id &&
                r.requester_id === p.user_id)),
        );
        const friendship =
          row?.status === "accepted"
            ? "accepted"
            : row?.requester_id === this.actor.id
              ? "outgoing"
              : row
                ? "incoming"
                : "none";
        const policy = policyByUser.get(p.user_id) ?? "everyone";
        const canMessage =
          policy === "everyone" ||
          (policy === "friends" &&
            Boolean(this.repo.supportsFriendships) &&
            friendship === "accepted");
        return {
          uid: p.user_id,
          name: p.display_name,
          following: follows.some((f) => f.target_id === p.user_id),
          friendship,
          canMessage,
        };
      }),
    };
  }
  async friendship(uid: string) {
    if (!this.repo.supportsFriendships) throw new AccessError();
    await this.target(uid);
    if ((await this.hiddenAuthors()).has(uid)) throw new AccessError();
    const row = await this.repo.get(
      "friendships",
      friendshipId(this.actor.id, uid),
    );
    return row && activeFriendship(row) ? row : null;
  }
  private async visiblePeople<T extends { uid: string }>(
    entries: T[],
    city: string,
    hidden: Set<string>,
  ) {
    const visible = entries.filter(({ uid }) => !hidden.has(uid));
    const profiles = await this.rowsByIds(
      "profiles",
      "user_id",
      visible.map(({ uid }) => uid),
    );
    const names = new Map(
      profiles
        .filter((p) => p.onboarded && p.city_id === city)
        .map((p) => [p.user_id, p.display_name]),
    );
    return visible
      .flatMap((entry) => {
        const name = names.get(entry.uid);
        return name === undefined ? [] : [{ ...entry, name }];
      })
      .sort(
        (a, b) => a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid),
      );
  }
  private async relationshipViewer(uid: string) {
    const [resident, hidden] = await Promise.all([
      this.resident(),
      this.hiddenAuthors(),
    ]);
    if (uid !== this.actor.id) await this.target(uid);
    if (hidden.has(uid)) throw new AccessError();
    return { city: resident.city_id, hidden };
  }
  async friends(uid = this.actor.id) {
    if (!this.repo.supportsFriendships) throw new AccessError();
    const { city, hidden } = await this.relationshipViewer(uid);
    const status = uid === this.actor.id ? ["pending", "accepted"] : "accepted";
    const [outgoing, incoming] = await Promise.all([
      this.allRows("friendships", [
        { field: "requester_id", value: uid },
        { field: "status", value: status },
      ]),
      this.allRows("friendships", [
        { field: "recipient_id", value: uid },
        { field: "status", value: status },
      ]),
    ]);
    return this.visiblePeople(
      [
        ...outgoing.map((row) => ({ row, uid: row.recipient_id })),
        ...incoming.map((row) => ({ row, uid: row.requester_id })),
      ],
      city,
      hidden,
    );
  }
  async changeFriendship(
    uid: string,
    operation: FriendOperation,
    requestId?: string,
  ) {
    if (!this.repo.supportsFriendships) throw new AccessError();
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      await svc.target(uid);
      await svc.fenceParticipants([uid]);
      if ((await svc.hiddenAuthors()).has(uid)) throw new AccessError();

      const actor = this.actor.id;
      const key = friendshipId(actor, uid);
      const row = await repo.get("friendships", key);
      if (
        row &&
        !(
          (row.requester_id === actor && row.recipient_id === uid) ||
          (row.requester_id === uid && row.recipient_id === actor)
        )
      )
        throw new AccessError();

      if (operation === "send") {
        if (row && activeFriendship(row)) {
          if (row.status === "pending" && row.requester_id === actor) return;
          throw new AccessError();
        }
        const request_id = id();
        const data = {
          requester_id: actor,
          recipient_id: uid,
          request_id,
          status: "pending" as const,
        };
        if (row) await repo.update("friendships", key, data);
        else await repo.create("friendships", key, data);
        await svc.notify(uid, "friend_request", request_id);
        return;
      }

      if (operation === "remove") {
        if (!row || row.status !== "accepted" || row.request_id !== requestId)
          throw new AccessError();
        await repo.delete("friendships", key);
        return;
      }

      const status =
        operation === "cancel"
          ? "cancelled"
          : operation === "accept"
            ? "accepted"
            : operation === "decline"
              ? "declined"
              : null;
      if (
        !row ||
        !status ||
        row.request_id !== requestId ||
        (operation === "cancel" ? row.requester_id : row.recipient_id) !== actor
      )
        throw new AccessError();
      if (row.status === status) return;
      if (row.status !== "pending") throw new AccessError();
      await repo.update("friendships", key, { status });
      if (status === "accepted")
        await svc.notify(uid, "friend_accepted", row.request_id);
    });
  }
  async connection(uid: string, kind: Connection["kind"], enabled: boolean) {
    if (!["follow", "mute", "block"].includes(kind)) throw new AccessError();
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor);
      await svc.target(uid);
      await svc.fenceParticipants([uid]);
      const rid = membershipId(this.actor.id, JSON.stringify([kind, uid]));
      const existing = await repo.get("connections", rid);
      if (existing) {
        owner(this.actor.id, existing.user_id);
        if (existing.target_id !== uid || existing.kind !== kind)
          throw new AccessError();
      }
      // Permit removing preferences even when the other user has blocked the viewer.
      if (enabled && kind === "follow" && (await svc.hiddenAuthors()).has(uid))
        throw new AccessError();
      if (enabled && !existing) {
        await repo.create("connections", rid, {
          user_id: this.actor.id,
          target_id: uid,
          kind,
        });
        if (kind === "follow") await svc.notify(uid, "follow", rid);
      } else if (!enabled && existing) await repo.delete("connections", rid);
      if (enabled && kind === "block") {
        if (repo.supportsFriendships) {
          const key = friendshipId(this.actor.id, uid);
          if (await repo.get("friendships", key))
            await repo.delete("friendships", key);
        }
        for (const [from, to] of [
          [this.actor.id, uid],
          [uid, this.actor.id],
        ]) {
          const follows = await svc.allRows("connections", [
            { field: "user_id", value: from },
            { field: "target_id", value: to },
            { field: "kind", value: "follow" },
          ]);
          for (const follow of follows)
            await repo.delete("connections", follow.id);
        }
      }
    });
  }
  async postInteractions(pid: string) {
    await this.post(pid);
    const likes = await this.allRows("post_likes", [
      { field: "post_id", value: pid },
    ]);
    const hidden = await this.hiddenAuthors();
    return {
      count: likes.filter((l) => !hidden.has(l.user_id)).length,
      liked: !!(await this.repo.get(
        "post_likes",
        membershipId(this.actor.id, pid),
      )),
      bookmarked: !!(await this.repo.get(
        "bookmarks",
        membershipId(this.actor.id, pid),
      )),
    };
  }
  async repost(pid: string, enabled: boolean) {
    if (!validId(pid)) throw new AccessError();
    await this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor, this.moderators);
      await svc.resident();
      const rid = membershipId(this.actor.id, pid);
      const existing = await repo.get("post_reposts", rid);
      if (enabled) {
        const post = await svc.post(pid);
        if (post.status !== "published") throw new AccessError();
        await svc.joined(post.community_id);
        await svc.fenceParticipants([post.author_id]);
        if (!existing) {
          await repo.create("post_reposts", rid, {
            user_id: this.actor.id,
            post_id: pid,
          });
          await svc.notify(post.author_id, "repost", rid, pid);
        }
      }
      if (!enabled && existing) {
        owner(this.actor.id, existing.user_id);
        await repo.delete("post_reposts", rid);
      }
    });
  }
  async postInteractionsBatch(posts: Pick<Post, "id">[]) {
    const ids = [...new Set(posts.map((p) => p.id))];
    if (!ids.length)
      return {} as Record<
        string,
        {
          likes: number;
          comments: number;
          reposts: number;
          reposterIds: string[];
          liked: boolean;
          bookmarked: boolean;
          reposted: boolean;
        }
      >;
    const [likes, comments, bookmarks, reposts, hidden] = await Promise.all([
      this.allRows("post_likes", [{ field: "post_id", value: ids }]),
      this.allRows("comments", [
        { field: "post_id", value: ids },
        { field: "status", value: "published" },
      ]),
      this.allRows("bookmarks", [
        { field: "user_id", value: this.actor.id },
        { field: "post_id", value: ids },
      ]),
      this.allRows("post_reposts", [{ field: "post_id", value: ids }]),
      this.hiddenAuthors(),
    ]);
    return Object.fromEntries(
      ids.map((pid) => [
        pid,
        {
          likes: likes.filter(
            (l) => l.post_id === pid && !hidden.has(l.user_id),
          ).length,
          reposts: reposts.filter(
            (r) => r.post_id === pid && !hidden.has(r.user_id),
          ).length,
          reposterIds: reposts
            .filter((r) => r.post_id === pid && !hidden.has(r.user_id))
            .map((r) => r.user_id),
          comments: comments.filter(
            (c) => c.post_id === pid && !hidden.has(c.author_id),
          ).length,
          liked: likes.some(
            (l) => l.post_id === pid && l.user_id === this.actor.id,
          ),
          bookmarked: bookmarks.some((b) => b.post_id === pid),
          reposted: reposts.some(
            (r) => r.post_id === pid && r.user_id === this.actor.id,
          ),
        },
      ]),
    );
  }
  async ownPosts(page = 1) {
    return this.authorPosts(this.actor.id, page);
  }
  async authorPosts(uid: string, page = 1) {
    const hidden = await this.hiddenAuthors();
    if (!validId(uid) || hidden.has(uid)) throw new AccessError();
    const [communities, posts, reposts] = await Promise.all([
      this.communities(),
      this.allRows(
        "posts",
        [
          { field: "author_id", value: uid },
          { field: "status", value: "published" },
        ],
        true,
      ),
      this.allRows("post_reposts", [{ field: "user_id", value: uid }], true),
    ]);
    const city = new Set(communities.map((c) => c.id));
    const sources = await this.rowsByIds(
      "posts",
      "id",
      reposts.map((r) => r.post_id),
    );
    const visible = new Map(
      sources
        .filter(
          (p) =>
            p.status === "published" &&
            city.has(p.community_id) &&
            !hidden.has(p.author_id),
        )
        .map((p) => [p.id, p]),
    );
    const entries = posts.filter((p) => city.has(p.community_id));
    const combined: FeedPost[] = [...entries];
    for (const repost of reposts) {
      const source = visible.get(repost.post_id);
      if (source) combined.push(repostEntry(source, repost));
    }
    const offset = pageOffset(page);
    return combined.sort(newestPost).slice(offset, offset + 21);
  }
  async followLists(uid: string) {
    const { city, hidden } = await this.relationshipViewer(uid);
    const [following, followers] = await Promise.all([
      this.allRows("connections", [
        { field: "user_id", value: uid },
        { field: "kind", value: "follow" },
      ]),
      this.allRows("connections", [
        { field: "target_id", value: uid },
        { field: "kind", value: "follow" },
      ]),
    ]);
    const followingIds = new Set(following.map((row) => row.target_id));
    const followerIds = new Set(followers.map((row) => row.user_id));
    const people = await this.visiblePeople(
      [...new Set([...followingIds, ...followerIds])].map((uid) => ({ uid })),
      city,
      hidden,
    );
    return {
      following: people.filter(({ uid }) => followingIds.has(uid)),
      followers: people.filter(({ uid }) => followerIds.has(uid)),
    };
  }
  async relationshipCounts(uid: string) {
    const { following, followers } = await this.followLists(uid);
    return { following: following.length, followers: followers.length };
  }
  async savedPosts(page = 1) {
    await this.resident();
    const saved = await this.allRows(
      "bookmarks",
      [{ field: "user_id", value: this.actor.id }],
      true,
    );
    const hidden = await this.hiddenAuthors();
    const communities = new Set((await this.communities()).map((c) => c.id));
    const byId = new Map(
      (
        await this.rowsByIds(
          "posts",
          "id",
          saved.map((item) => item.post_id),
        )
      )
        .filter(
          (post) =>
            post.status === "published" &&
            communities.has(post.community_id) &&
            !hidden.has(post.author_id),
        )
        .map((post) => [post.id, post]),
    );
    const posts = saved.flatMap(({ post_id }) => {
      const post = byId.get(post_id);
      return post ? [post] : [];
    });
    const offset = pageOffset(page);
    return posts.slice(offset, offset + 21);
  }
  async notifications(page = 1) {
    const [resident, hidden, communities] = await Promise.all([
      this.resident(),
      this.hiddenAuthors(),
      this.communities(),
    ]);
    const city = new Set(communities.map((c) => c.id));
    const offset = pageOffset(page);
    const visible: Notification[] = [];
    const isEventNotif = (n: Notification) =>
      n.kind === "event_updated" || n.kind === "event_cancelled";
    for (let cursor = 0; cursor < 1000; cursor += 50) {
      const batch = await this.repo.list(
        "notifications",
        [{ field: "recipient_id", value: this.actor.id }],
        { limit: 50, offset: cursor, desc: true },
      );
      const candidates = batch.filter(
        (n) => n.actor_id !== this.actor.id && !hidden.has(n.actor_id),
      );
      const eventIds = candidates.flatMap((n) =>
        isEventNotif(n) && n.post_id ? [n.post_id] : [],
      );
      const [posts, comments, events] = await Promise.all([
        this.rowsByIds(
          "posts",
          "id",
          candidates.flatMap((n) =>
            !isEventNotif(n) && n.post_id ? [n.post_id] : [],
          ),
        ),
        this.rowsByIds(
          "comments",
          "id",
          candidates.flatMap((n) => (n.comment_id ? [n.comment_id] : [])),
        ),
        this.repo.supportsEvents && eventIds.length
          ? this.rowsByIds("city_events", "id", eventIds)
          : Promise.resolve([] as CityEvent[]),
      ]);
      const visiblePosts = new Set(
        posts
          .filter(
            (p) =>
              p.status === "published" &&
              city.has(p.community_id) &&
              !hidden.has(p.author_id),
          )
          .map((p) => p.id),
      );
      const visibleEvents = new Set(
        events
          .filter(
            (ev) =>
              ev.city_id === resident.city_id &&
              ev.status !== "hidden" &&
              !hidden.has(ev.organizer_id),
          )
          .map((ev) => ev.id),
      );
      const visibleComments = new Map(
        comments
          .filter((c) => c.status === "published" && !hidden.has(c.author_id))
          .map((c) => [c.id, c.post_id]),
      );
      visible.push(
        ...candidates.filter((n) =>
          isEventNotif(n)
            ? Boolean(n.post_id && visibleEvents.has(n.post_id))
            : (!n.post_id || visiblePosts.has(n.post_id)) &&
              (!n.comment_id ||
                visibleComments.get(n.comment_id) === n.post_id),
        ),
      );
      if (visible.length > offset + 20 || batch.length < 50)
        return visible.slice(offset, offset + 21);
    }
    throw new AccessError("Beta dataset limit reached");
  }
  async readNotification(nid: string) {
    await this.resident();
    if (!validId(nid)) throw new AccessError();
    const n = await this.repo.get("notifications", nid);
    if (!n) throw new AccessError();
    owner(this.actor.id, n.recipient_id);
    await this.repo.update("notifications", nid, { is_read: true });
  }
  isModerator() {
    return this.moderators.includes(this.actor.id);
  }
  async reports(page = 1) {
    if (!this.isModerator()) throw new AccessError();
    return this.repo.list("reports", [{ field: "status", value: "open" }], {
      limit: 21,
      offset: pageOffset(page),
      desc: true,
    });
  }
  async moderationQueue(
    filters: ModerationQueueFilters = {},
  ): Promise<{ items: ModerationQueueItem[]; more: boolean }> {
    if (!this.isModerator()) throw new AccessError();
    const type = filters.type ?? "all";
    const status = filters.status ?? "open";
    const category = filters.category?.trim() || "all";
    const page = filters.page ?? 1;
    const includeContent =
      type !== "message" &&
      status !== "under_review" &&
      (category === "all" || category === "content");
    const includeMessages =
      Boolean(this.repo.supportsMessageReports) &&
      (type === "all" || type === "message") &&
      status !== "dismissed" &&
      category !== "content";
    const reportFilters: Filter[] =
      status === "all" ? [] : [{ field: "status", value: status }];
    const msgFilters: Filter[] = [
      ...(status === "all" ? [] : [{ field: "status", value: status }]),
      ...(category === "all" ? [] : [{ field: "category", value: category }]),
    ];
    const [contentRows, messageRows] = await Promise.all([
      includeContent ? this.allRows("reports", reportFilters, true) : [],
      includeMessages ? this.allRows("message_reports", msgFilters, true) : [],
    ]);
    const filteredContent = contentRows.filter((r) =>
      type === "post"
        ? !r.comment_id
        : type === "comment"
          ? Boolean(r.comment_id)
          : true,
    );
    type RawItem =
      | { kind: "content"; created_at: string; id: string; row: Rows["reports"] }
      | {
          kind: "message";
          created_at: string;
          id: string;
          row: Rows["message_reports"];
        };
    const merged: RawItem[] = [
      ...filteredContent.map(
        (row): RawItem => ({
          kind: "content",
          created_at: row.created_at,
          id: row.id,
          row,
        }),
      ),
      ...messageRows.map(
        (row): RawItem => ({
          kind: "message",
          created_at: row.created_at,
          id: row.id,
          row,
        }),
      ),
    ].sort(
      (a, b) =>
        b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
    );
    const offset = pageOffset(page);
    const sliced = merged.slice(offset, offset + 21);
    const more = sliced.length > 20;
    const pageRaw = sliced.slice(0, 20);
    const userIds = pageRaw.flatMap((item) =>
      item.kind === "content"
        ? [item.row.reporter_id]
        : [
            item.row.reporter_id,
            item.row.reported_user_id,
            ...(item.row.reviewer_id ? [item.row.reviewer_id] : []),
          ],
    );
    const profiles = userIds.length
      ? await this.authors(userIds.map((uid) => ({ author_id: uid })))
      : [];
    const names = new Map(profiles.map((p) => [p.id, p.display_name]));
    const items: ModerationQueueItem[] = pageRaw.map((item) => {
      if (item.kind === "content") {
        const r = item.row;
        return {
          id: r.id,
          created_at: r.created_at,
          report_type: r.comment_id ? "comment" : "post",
          status: r.status,
          reporter_id: r.reporter_id,
          reporter_name: names.get(r.reporter_id) ?? "",
          category: "content",
          reason: r.reason,
          post_id: r.post_id,
          comment_id: r.comment_id ?? null,
        };
      }
      const r = item.row;
      return {
        id: r.id,
        created_at: r.created_at,
        report_type: "message",
        status: r.status,
        reporter_id: r.reporter_id,
        reporter_name: names.get(r.reporter_id) ?? "",
        category: r.category,
        reason: r.description ?? "",
        dialog_id: r.dialog_id,
        message_id: r.message_id,
        reported_user_id: r.reported_user_id,
        reported_user_name: names.get(r.reported_user_id) ?? "",
        evidence_excerpt: r.evidence_excerpt,
        evidence_created_at: r.evidence_created_at,
        reviewer_id: r.reviewer_id ?? null,
        reviewer_name: r.reviewer_id ? (names.get(r.reviewer_id) ?? "") : null,
      };
    });
    return { items, more };
  }
  async claimMessageReport(reportId: string) {
    if (
      !this.isModerator() ||
      !this.repo.supportsMessageReports ||
      !validId(reportId)
    )
      throw new AccessError();
    await this.repo.transaction(async (repo) => {
      const row = await repo.get("message_reports", reportId);
      if (!row || row.status !== "open") throw new AccessError();
      await repo.update("message_reports", reportId, {
        status: "under_review",
        reviewer_id: this.actor.id,
      });
      if (repo.supportsModerationHistory) {
        await repo.create("moderation_decisions", id(), {
          report_type: "message",
          report_id: reportId,
          reviewer_id: this.actor.id,
          from_status: "open",
          to_status: "under_review",
          outcome: "claimed",
          reason: "Assigned for review",
        });
      }
    });
  }
  async resolveMessageReport(
    reportId: string,
    outcome: "uphold" | "warn" | "dismiss",
    reason: string,
  ) {
    if (
      !this.isModerator() ||
      !this.repo.supportsMessageReports ||
      !validId(reportId) ||
      !["uphold", "warn", "dismiss"].includes(outcome)
    )
      throw new AccessError();
    const cleanedReason = text(reason, 5, 500);
    await this.repo.transaction(async (repo) => {
      const row = await repo.get("message_reports", reportId);
      if (
        !row ||
        !(
          row.status === "open" ||
          (row.status === "under_review" && row.reviewer_id === this.actor.id)
        )
      )
        throw new AccessError();
      await repo.update("message_reports", reportId, {
        status: "resolved",
        reviewer_id: this.actor.id,
      });
      if (repo.supportsModerationHistory) {
        await repo.create("moderation_decisions", id(), {
          report_type: "message",
          report_id: reportId,
          reviewer_id: this.actor.id,
          from_status: row.status,
          to_status: "resolved",
          outcome,
          reason: cleanedReason,
        });
      }
    });
  }
  async resolveReport(rid: string, decision: string, note?: string) {
    if (
      !this.isModerator() ||
      !validId(rid) ||
      !["hide", "dismiss"].includes(decision)
    )
      throw new AccessError();
    const defaultReason =
      decision === "hide"
        ? "Content hidden by moderator"
        : "Report dismissed by moderator";
    const trimmedNote = note?.trim() ?? "";
    const reason = trimmedNote ? text(trimmedNote, 1, 500) : defaultReason;
    await this.repo.transaction(async (repo) => {
      const report = await repo.get("reports", rid);
      if (!report || report.status !== "open") throw new AccessError();
      if (decision === "hide") {
        const post = await repo.get("posts", report.post_id);
        if (!post) throw new AccessError();
        if (report.comment_id) {
          const comment = await repo.get("comments", report.comment_id);
          if (!comment || comment.post_id !== post.id) throw new AccessError();
          if (comment.status !== "deleted")
            await repo.update("comments", comment.id, { status: "hidden" });
        } else if (post.status !== "deleted")
          await repo.update("posts", post.id, { status: "hidden" });
      }
      const toStatus = decision === "hide" ? "resolved" : "dismissed";
      await repo.update("reports", rid, {
        status: toStatus,
      });
      if (repo.supportsModerationHistory) {
        await repo.create("moderation_decisions", id(), {
          report_type: report.comment_id ? "comment" : "post",
          report_id: rid,
          reviewer_id: this.actor.id,
          from_status: "open",
          to_status: toStatus,
          outcome: decision === "hide" ? "hide" : "dismiss",
          reason,
        });
      }
    });
  }
  async moderationHistory(
    page = 1,
  ): Promise<{ items: ModerationHistoryItem[]; more: boolean }> {
    if (!this.isModerator()) throw new AccessError();
    if (!this.repo.supportsModerationHistory) {
      return { items: [], more: false };
    }
    const rows = await this.repo.list("moderation_decisions", [], {
      limit: 21,
      offset: pageOffset(page),
      desc: true,
    });
    const more = rows.length > 20;
    const pageRows = rows.slice(0, 20);
    const profiles = pageRows.length
      ? await this.authors(pageRows.map((r) => ({ author_id: r.reviewer_id })))
      : [];
    const names = new Map(profiles.map((p) => [p.id, p.display_name]));
    return {
      items: pageRows.map((r) => ({
        ...r,
        reviewer_name: names.get(r.reviewer_id) ?? "",
      })),
      more,
    };
  }
  async authors(posts: Pick<Post, "author_id">[]) {
    const ids = [...new Set(posts.map((p) => p.author_id))];
    if (!ids.length) return [];
    const profiles = await this.repo.list(
      "profiles",
      [{ field: "user_id", value: ids }],
      { limit: 100 },
    );
    return profiles
      .filter((p) => ids.includes(p.user_id))
      .map((p) => ({ id: p.user_id, display_name: p.display_name }));
  }
  async createEvent(input: EventInput): Promise<CityEvent> {
    if (!this.repo.supportsEvents) throw new AccessError();
    const validated = validateEventInput(input);
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor, this.moderators);
      const resident = await svc.resident();
      const cover_file_id = validated.cover_draft
        ? eventCoverFileId(this.actor.id, validated.cover_draft)
        : null;
      return repo.create("city_events", id(), {
        city_id: resident.city_id,
        organizer_id: this.actor.id,
        title: validated.title,
        description: validated.description,
        category: validated.category,
        starts_at: validated.starts_at,
        ends_at: validated.ends_at,
        location: validated.location,
        venue: validated.venue,
        capacity: validated.capacity,
        cover_file_id,
        cover_mime: validated.cover_mime,
        status: "scheduled",
      });
    });
  }
  async updateEvent(eventId: string, input: EventInput): Promise<CityEvent> {
    if (!this.repo.supportsEvents || !validId(eventId)) throw new AccessError();
    const validated = validateEventInput(input);
    return this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor, this.moderators);
      const resident = await svc.resident();
      const existing = await repo.get("city_events", eventId);
      if (!existing || existing.city_id !== resident.city_id)
        throw new AccessError();
      owner(this.actor.id, existing.organizer_id);
      if (existing.status !== "scheduled")
        throw new AccessError("Event cannot be edited");
      await svc.fenceParticipants([]);
      const attendees = await svc.allRows("event_attendees", [
        { field: "event_id", value: eventId },
        { field: "status", value: "going" },
      ]);
      if (
        validated.capacity !== null &&
        validated.capacity < attendees.length
      )
        throw new AccessError("Event capacity below attendee count");
      const cover_file_id = validated.cover_draft
        ? eventCoverFileId(this.actor.id, validated.cover_draft)
        : (existing.cover_file_id ?? null);
      const cover_mime = validated.cover_draft
        ? validated.cover_mime
        : (existing.cover_mime ?? null);
      const updated = await repo.update("city_events", eventId, {
        title: validated.title,
        description: validated.description,
        category: validated.category,
        starts_at: validated.starts_at,
        ends_at: validated.ends_at,
        location: validated.location,
        venue: validated.venue,
        capacity: validated.capacity,
        cover_file_id,
        cover_mime,
      });
      const updateToken = id();
      for (const att of attendees) {
        if (att.user_id === this.actor.id) continue;
        await svc.notify(
          att.user_id,
          "event_updated",
          eventId + ":" + updateToken,
          eventId,
        );
      }
      return updated;
    });
  }
  async cancelEvent(eventId: string): Promise<void> {
    if (!this.repo.supportsEvents || !validId(eventId)) throw new AccessError();
    await this.repo.transaction(async (repo) => {
      const svc = new CityService(repo, this.actor, this.moderators);
      const resident = await svc.resident();
      const existing = await repo.get("city_events", eventId);
      if (!existing || existing.city_id !== resident.city_id)
        throw new AccessError();
      owner(this.actor.id, existing.organizer_id);
      if (existing.status === "cancelled") return;
      if (existing.status === "hidden") throw new AccessError();
      await svc.fenceParticipants([]);
      await repo.update("city_events", eventId, { status: "cancelled" });
      const attendees = await svc.allRows("event_attendees", [
        { field: "event_id", value: eventId },
        { field: "status", value: "going" },
      ]);
      for (const att of attendees) {
        if (att.user_id === this.actor.id) continue;
        await svc.notify(att.user_id, "event_cancelled", eventId, eventId);
      }
    });
  }
  async events(filters?: {
    q?: string;
    category?: string;
    date?: EventDateFilter;
    tab?: "upcoming" | "mine";
    page?: number;
  }): Promise<{ items: EventSummary[]; more: boolean; total: number }> {
    if (!this.repo.supportsEvents) throw new AccessError();
    const [resident, hidden] = await Promise.all([
      this.resident(),
      this.hiddenAuthors(),
    ]);
    const needle = (filters?.q ?? "").trim().normalize("NFC");
    if (needle.length > 80) throw new AccessError("Invalid input");
    const lowerNeedle = needle.toLocaleLowerCase();
    const category = filters?.category?.trim() || "all";
    if (category !== "all" && !isEventCategory(category))
      throw new AccessError("Invalid input");
    const dateFilter: EventDateFilter = filters?.date ?? "all";
    if (!isEventDateFilter(dateFilter)) throw new AccessError("Invalid input");
    const tab = filters?.tab ?? "upcoming";
    const page = filters?.page ?? 1;
    const now = Date.now();
    const range = eventDateRange(dateFilter, now);

    let candidates: CityEvent[];
    if (tab === "mine") {
      const [organized, memberships] = await Promise.all([
        this.allRows("city_events", [
          { field: "organizer_id", value: this.actor.id },
          { field: "status", value: ["scheduled", "cancelled", "hidden"] },
        ]),
        this.allRows("event_attendees", [
          { field: "user_id", value: this.actor.id },
        ]),
      ]);
      const joinedEventIds = memberships
        .filter((m) => m.status === "going")
        .map((m) => m.event_id);
      const joinedEvents = joinedEventIds.length
        ? await this.rowsByIds("city_events", "id", joinedEventIds)
        : [];
      const byId = new Map<string, CityEvent>();
      for (const ev of [...organized, ...joinedEvents]) {
        if (ev.city_id !== resident.city_id) continue;
        if (ev.status === "hidden" && ev.organizer_id !== this.actor.id)
          continue;
        if (ev.organizer_id !== this.actor.id && hidden.has(ev.organizer_id))
          continue;
        const endsMs = Date.parse(ev.ends_at);
        if (!Number.isFinite(endsMs)) continue;
        if (ev.status === "cancelled") {
          if (endsMs <= now - CANCELLED_MINE_RETENTION_MS) continue;
        } else if (endsMs <= now) {
          continue;
        }
        byId.set(ev.id, ev);
      }
      candidates = [...byId.values()];
    } else {
      const scheduled = await this.allRows("city_events", [
        { field: "city_id", value: resident.city_id },
        { field: "status", value: "scheduled" },
      ]);
      candidates = scheduled.filter((ev) => {
        const endsMs = Date.parse(ev.ends_at);
        return (
          Number.isFinite(endsMs) &&
          endsMs > now &&
          !hidden.has(ev.organizer_id)
        );
      });
    }

    const filtered = candidates
      .filter((ev) => {
        if (category !== "all" && ev.category !== category) return false;
        if (range) {
          const startsMs = Date.parse(ev.starts_at);
          const endsMs = Date.parse(ev.ends_at);
          if (!(startsMs <= range.endMs && endsMs >= range.startMs))
            return false;
        }
        if (lowerNeedle) {
          const haystack = [ev.title, ev.description, ev.location, ev.venue]
            .join("\n")
            .normalize("NFC")
            .toLocaleLowerCase();
          if (!haystack.includes(lowerNeedle)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Date.parse(a.starts_at) - Date.parse(b.starts_at) ||
          a.id.localeCompare(b.id),
      );

    const total = filtered.length;
    const offset = pageOffset(page);
    const pageRows = filtered.slice(offset, offset + 20);
    const more = total > offset + 20;
    if (!pageRows.length) return { items: [], more, total };

    const [profiles, attendeeRows] = await Promise.all([
      this.authors(pageRows.map((ev) => ({ author_id: ev.organizer_id }))),
      this.rowsByIds(
        "event_attendees",
        "event_id",
        pageRows.map((ev) => ev.id),
      ),
    ]);
    const names = new Map(profiles.map((p) => [p.id, p.display_name]));
    const countByEvent = new Map<string, number>();
    const joinedSet = new Set<string>();
    for (const att of attendeeRows) {
      if (att.status !== "going") continue;
      countByEvent.set(
        att.event_id,
        (countByEvent.get(att.event_id) ?? 0) + 1,
      );
      if (att.user_id === this.actor.id) joinedSet.add(att.event_id);
    }

    const items: EventSummary[] = pageRows.map((ev) => {
      const attendeeCount = countByEvent.get(ev.id) ?? 0;
      const joined = joinedSet.has(ev.id);
      const isOrganizer = ev.organizer_id === this.actor.id;
      const capacity = ev.capacity ?? null;
      const isFull = capacity !== null && attendeeCount >= capacity;
      const canJoin =
        ev.status === "scheduled" &&
        Date.parse(ev.ends_at) > now &&
        !joined &&
        !isFull;
      return {
        ...ev,
        capacity,
        cover_file_id: ev.cover_file_id ?? null,
        cover_mime: ev.cover_mime ?? null,
        organizerName: names.get(ev.organizer_id) ?? "",
        attendeeCount,
        joined,
        isOrganizer,
        isFull,
        canJoin,
        coverUrl: ev.cover_file_id ? "/api/events/cover/" + ev.id : null,
      };
    });
    return { items, more, total };
  }
  async event(eventId: string): Promise<EventDetail> {
    if (!this.repo.supportsEvents || !validId(eventId)) throw new AccessError();
    const resident = await this.resident();
    const ev = await this.repo.get("city_events", eventId);
    if (!ev || ev.city_id !== resident.city_id) throw new AccessError();
    if (
      ev.status === "hidden" &&
      ev.organizer_id !== this.actor.id &&
      !this.isModerator()
    )
      throw new AccessError();
    if (
      ev.organizer_id !== this.actor.id &&
      (await this.hiddenAuthors()).has(ev.organizer_id)
    )
      throw new AccessError();
    const [profiles, attendees] = await Promise.all([
      this.authors([{ author_id: ev.organizer_id }]),
      this.allRows("event_attendees", [
        { field: "event_id", value: eventId },
        { field: "status", value: "going" },
      ]),
    ]);
    const organizerName = profiles[0]?.display_name ?? "";
    const attendeeCount = attendees.length;
    const joined = attendees.some((att) => att.user_id === this.actor.id);
    const isOrganizer = ev.organizer_id === this.actor.id;
    const capacity = ev.capacity ?? null;
    const isFull = capacity !== null && attendeeCount >= capacity;
    const canJoin =
      ev.status === "scheduled" &&
      Date.parse(ev.ends_at) > Date.now() &&
      !joined &&
      !isFull;
    return {
      ...ev,
      capacity,
      cover_file_id: ev.cover_file_id ?? null,
      cover_mime: ev.cover_mime ?? null,
      organizerName,
      attendeeCount,
      joined,
      isOrganizer,
      isFull,
      canJoin,
      coverUrl: ev.cover_file_id ? "/api/events/cover/" + ev.id : null,
      organizer: { id: ev.organizer_id, display_name: organizerName },
    };
  }
  async joinEvent(eventId: string): Promise<void> {
    if (!this.repo.supportsEvents || !validId(eventId)) throw new AccessError();
    await this.messageTransaction(async (svc, repo) => {
      const resident = await svc.resident();
      const ev = await repo.get("city_events", eventId);
      if (
        !ev ||
        ev.city_id !== resident.city_id ||
        ev.status !== "scheduled" ||
        Date.parse(ev.ends_at) <= Date.now()
      )
        throw new AccessError();
      await svc.fenceParticipants([ev.organizer_id]);
      if ((await svc.hiddenAuthors()).has(ev.organizer_id))
        throw new AccessError();
      const attId = membershipId(this.actor.id, eventId);
      const existing = await repo.get("event_attendees", attId);
      if (existing) {
        owner(this.actor.id, existing.user_id);
        if (existing.event_id !== eventId) throw new AccessError();
        return;
      }
      if (ev.capacity !== null && ev.capacity !== undefined) {
        const attendees = await svc.allRows("event_attendees", [
          { field: "event_id", value: eventId },
          { field: "status", value: "going" },
        ]);
        if (attendees.length >= ev.capacity)
          throw new AccessError("Event capacity reached");
      }
      await repo.create("event_attendees", attId, {
        event_id: eventId,
        user_id: this.actor.id,
        status: "going",
      });
    });
  }
  async leaveEvent(eventId: string): Promise<void> {
    if (!this.repo.supportsEvents || !validId(eventId)) throw new AccessError();
    await this.messageTransaction(async (_svc, repo) => {
      const attId = membershipId(this.actor.id, eventId);
      const att = await repo.get("event_attendees", attId);
      if (!att) return;
      owner(this.actor.id, att.user_id);
      await repo.delete("event_attendees", attId);
    });
  }
  async eventCover(eventId: string): Promise<{ fileId: string; mime: string }> {
    const ev = await this.event(eventId);
    if (!ev.cover_file_id || !ev.cover_mime) throw new AccessError();
    return { fileId: ev.cover_file_id, mime: ev.cover_mime };
  }
}
