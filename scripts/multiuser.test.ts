/** Shared server-domain tests; in-memory repository, NOT hosted Appwrite evidence. */
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { Memory, setup } from "./test-support/memory";
import { CityService, eventCoverFileId } from "../src/lib/appwrite/service";
import { EVENT_CATEGORIES } from "../src/lib/events";
import { AccessError } from "../src/lib/appwrite/policy";
import {
  maxAttachmentBytes,
  sanitizeFileName,
  validateAttachment,
} from "../src/lib/appwrite/message-files";
import {
  fields,
  uniqueFields,
  inspectSchema,
  type TableMetadata,
} from "../src/lib/appwrite/schema";
import type {
  Rows,
  Table,
  Base,
  Filter,
  Page,
} from "../src/lib/appwrite/types";

test("shared likes and private bookmarks persist across independently constructed services", async () => {
  const { repo, alice, bob } = await setup();
  const p = await alice.createPost("events", "Shared post");
  await bob.interact(p.id, "like", true);
  await bob.interact(p.id, "like", true);
  await bob.interact(p.id, "bookmark", true);
  assert.ok((await repo.get("profiles", "alice"))?.social_version);
  assert.ok((await repo.get("profiles", "bob"))?.social_version);
  const bobReloaded = new CityService(repo, { id: "bob", name: "Bob" });
  assert.deepEqual(await bobReloaded.postInteractions(p.id), {
    count: 1,
    liked: true,
    bookmarked: true,
  });
  assert.deepEqual(await alice.postInteractions(p.id), {
    count: 1,
    liked: false,
    bookmarked: false,
  });
  assert.equal((await bobReloaded.savedPosts())[0].id, p.id);
  assert.deepEqual(await alice.savedPosts(), []);
  assert.equal((await alice.notifications()).length, 1);
  await bob.interact(p.id, "like", false);
  await bob.interact(p.id, "like", true);
  assert.equal(
    (await alice.notifications()).length,
    1,
    "toggle cannot spam repeated notifications",
  );
  await bob.interact(p.id, "like", false);
  await bob.interact(p.id, "bookmark", false);
  assert.equal((await alice.postInteractions(p.id)).count, 0);
  assert.deepEqual(await bob.savedPosts(), []);
});
test("feed interaction counts are real and viewer state survives service reconstruction", async () => {
  const { repo, alice, bob } = await setup();
  await bob.membership("events", true);
  const post = await alice.createPost("events", "Existing text-only post");
  await bob.createComment(post.id, "Visible comment");
  await bob.interact(post.id, "like", true);
  await bob.interact(post.id, "bookmark", true);
  const fresh = new CityService(repo, { id: "bob", name: "Bob" });
  assert.deepEqual((await fresh.postInteractionsBatch([post]))[post.id], {
    likes: 1,
    comments: 1,
    reposts: 0,
    reposterIds: [],
    liked: true,
    bookmarked: true,
    reposted: false,
  });
  await bob.interact(post.id, "like", false);
  await bob.interact(post.id, "bookmark", false);
  assert.deepEqual((await fresh.postInteractionsBatch([post]))[post.id], {
    likes: 0,
    comments: 1,
    reposts: 0,
    reposterIds: [],
    liked: false,
    bookmarked: false,
    reposted: false,
  });
});
test("reposts are idempotent, attributed and hidden with their source", async () => {
  const { repo, alice, bob } = await setup();
  await bob.membership("events", true);
  const post = await alice.createPost("events", "Source");
  await bob.repost(post.id, true);
  await bob.repost(post.id, true);
  assert.equal((await repo.list("post_reposts")).length, 1);
  assert.equal((await alice.postInteractionsBatch([post]))[post.id].reposts, 1);
  assert.ok(
    (await alice.posts("city")).some(
      (p) => p.id === post.id && "reposted_by" in p && p.reposted_by === "bob",
    ),
  );
  const [entry] = await alice.authorPosts("bob");
  assert.equal(entry.author_id, "alice");
  assert.equal(entry.reposted_by, "bob");
  assert.equal(entry.created_at, post.created_at);
  assert.ok(entry.reposted_at);
  assert.deepEqual(
    (await alice.notifications()).map((n) => n.kind),
    ["repost"],
  );
  assert.deepEqual(await bob.notifications(), []);
  await bob.repost(post.id, false);
  assert.equal((await repo.list("post_reposts")).length, 0);
  assert.deepEqual(await alice.authorPosts("bob"), []);
  await bob.repost(post.id, true);
  assert.equal((await alice.notifications()).length, 1);
  await alice.deletePost(post.id);
  assert.deepEqual(await alice.authorPosts("bob"), []);
  assert.deepEqual(await alice.notifications(), []);
  assert.equal(
    (await alice.posts("city")).some((p) => p.id === post.id),
    false,
  );
  await assert.rejects(bob.repost(post.id, true));
});
test("threaded replies validate post/parent/ownership and notify real recipients", async () => {
  const { alice, bob, repo } = await setup();
  await bob.membership("events", true);
  const p = await alice.createPost("events", "Post");
  const other = await alice.createPost("events", "Other");
  const c = await bob.createComment(p.id, "Comment");
  const reply = await alice.createComment(p.id, "Reply", c.id);
  assert.equal(reply.parent_id, c.id);
  assert.equal((await bob.notifications())[0].kind, "reply");
  await assert.rejects(bob.createComment(other.id, "Wrong post", c.id));
  await assert.rejects(bob.editComment(reply.id, "Forged ownership"));
  await bob.deleteComment(c.id);
  const thread = await alice.comments(p.id);
  assert.equal(thread.find((r) => r.id === c.id)?.body, "[deleted]");
  assert.ok(thread.some((r) => r.id === reply.id));
  await assert.rejects(alice.createComment(p.id, "Reply to deleted", c.id));
  assert.equal((await repo.get("comments", reply.id))?.parent_id, c.id);
});
test("follow state and notifications are idempotent and recipient-owned", async () => {
  const { alice, bob, repo } = await setup();
  await bob.connection("alice", "follow", true);
  await bob.connection("alice", "follow", true);
  assert.deepEqual(await bob.relationshipCounts("bob"), {
    following: 1,
    followers: 0,
  });
  assert.deepEqual(await alice.relationshipCounts("alice"), {
    following: 0,
    followers: 1,
  });
  const events = await alice.notifications();
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, "follow");
  await assert.rejects(bob.readNotification(events[0].id));
  await alice.readNotification(events[0].id);
  assert.equal((await alice.notifications())[0].is_read, true);
  assert.equal((await bob.connections()).length, 1);
  await bob.connection("alice", "follow", false);
  assert.equal((await bob.connections()).length, 0);
  assert.deepEqual(await alice.relationshipCounts("alice"), {
    following: 0,
    followers: 0,
  });
  assert.equal((await repo.list("notifications"))[0].recipient_id, "alice");
  await assert.rejects(bob.connection("bob", "follow", true));
  await assert.rejects(bob.connection("../alice", "block", true));
});
test("mute and bilateral block apply to feeds, detail, comments, bookmarks and notifications", async () => {
  const { alice, bob, repo } = await setup();
  await bob.membership("events", true);
  const p = await alice.createPost("events", "Alice post");
  const q = await bob.createPost("events", "Bob post");
  await bob.createComment(p.id, "Bob comment");
  await alice.createComment(q.id, "Alice comment");
  await bob.interact(p.id, "bookmark", true);
  await bob.connection("alice", "follow", true);
  await alice.connection("bob", "follow", true);
  await bob.connection("alice", "mute", true);
  assert.ok((await bob.posts("city")).every((r) => r.author_id !== "alice"));
  await assert.rejects(bob.post(p.id));
  assert.deepEqual(await bob.savedPosts(), []);
  assert.deepEqual(await bob.notifications(), []);
  assert.equal((await bob.comments(q.id)).length, 0);
  await bob.connection("alice", "mute", false);
  await bob.connection("alice", "block", true);
  await assert.rejects(alice.post(q.id));
  await assert.rejects(bob.post(p.id));
  await assert.rejects(alice.interact(q.id, "like", true));
  await assert.rejects(alice.connection("bob", "follow", true));
  assert.equal(
    (await repo.list("connections")).filter((r) => r.kind === "follow").length,
    0,
  );
  await bob.connection("alice", "block", false);
  assert.equal((await bob.post(p.id)).id, p.id);
  assert.equal((await alice.post(q.id)).id, q.id);
});
test("a failure writing notifications rolls back the associated shared action", async () => {
  class Broken extends Memory {
    override async create<K extends Table>(
      table: K,
      id: string,
      data: Omit<Rows[K], keyof Base>,
    ) {
      if (table === "notifications") throw new Error("Backend unavailable");
      return super.create(table, id, data);
    }
  }
  const { alice, bob, repo } = await setup(new Broken());
  const p = await alice.createPost("events", "Post");
  await bob.membership("events", true);
  await assert.rejects(bob.interact(p.id, "like", true));
  assert.deepEqual(await repo.list("post_likes"), []);
  await assert.rejects(bob.connection("alice", "follow", true));
  assert.deepEqual(await repo.list("connections"), []);
  await assert.rejects(bob.createComment(p.id, "Comment"));
  assert.deepEqual(await repo.list("comments"), []);
});
test("server For You uses real follows and interactions without changing city/community order", async () => {
  const { alice, bob, repo } = await setup();
  const fresh = await alice.createPost("events", "Fresh");
  const older = await alice.createPost("events", "Older");
  const before = await bob.posts("city");
  await bob.interact(older.id, "like", true);
  await bob.interact(older.id, "bookmark", true);
  const now = Date.now();
  assert.equal((await bob.posts("for-you", 1, undefined, now))[0].id, older.id);
  assert.deepEqual(
    await bob.posts("for-you", 1, undefined, now),
    await bob.posts("for-you", 1, undefined, now),
  );
  assert.deepEqual(await bob.posts("city"), before);
  assert.deepEqual(await bob.posts("mine"), []);
  await bob.membership("events", true);
  assert.equal((await bob.posts("mine")).length, 2);
  await repo.update("posts", fresh.id, { status: "hidden" });
  assert.ok((await bob.posts("for-you")).every((r) => r.id !== fresh.id));
});
test("cross-city targets and forged interaction kinds fail without side effects", async () => {
  const { alice, bob, repo } = await setup();
  const outsider = new CityService(repo, { id: "outsider", name: "Outside" });
  await assert.rejects(outsider.onboard("Outside", "other", ["foreign"], "ru"));
  assert.equal(await outsider.profile(), null);
  await outsider.ensureProfile();
  await repo.update("profiles", "outsider", {
    onboarded: true,
    city_id: "other",
  });
  await assert.rejects(bob.connection("outsider", "follow", true));
  await assert.rejects(bob.connection("alice", "admin" as "follow", true));
  const p = await alice.createPost("events", "Post");
  await assert.rejects(bob.interact(p.id, "admin" as "like", true));
  await assert.rejects(outsider.interact(p.id, "like", true));
  assert.deepEqual(await repo.list("post_likes"), []);
});
test("comment reports moderate only the reported comment and redact notifications", async () => {
  const { repo, alice, bob } = await setup();
  await bob.membership("events", true);
  const p = await alice.createPost("events", "Post");
  const c = await bob.createComment(p.id, "Reported comment");
  await alice.report(p.id, "Abusive comment", c.id);
  const mod = new CityService(repo, { id: "mod", name: "Moderator" }, ["mod"]);
  const report = (await mod.reports())[0];
  await mod.resolveReport(report.id, "hide");
  assert.equal((await repo.get("comments", c.id))?.status, "hidden");
  assert.equal((await bob.post(p.id)).status, "published");
  assert.deepEqual(await alice.comments(p.id), []);
  assert.deepEqual(await alice.notifications(), []);
  await assert.rejects(bob.editComment(c.id, "Restore"));
  await assert.rejects(alice.report(p.id, "Wrong comment", "missing"));
});
test("privacy lists are fully paginated and dataset limits fail closed", async () => {
  const { repo, alice, bob } = await setup();
  const p = await alice.createPost("events", "Post");
  for (let i = 0; i < 105; i++)
    await repo.create("connections", "mute" + i, {
      user_id: "bob",
      target_id: "u" + i,
      kind: "mute",
    });
  await repo.create("connections", "last-block", {
    user_id: "alice",
    target_id: "bob",
    kind: "block",
  });
  await assert.rejects(bob.post(p.id));
  assert.equal((await bob.connections()).length, 105);
  const limited = new CityService(
    {
      ...repo,
      list: async () => Array.from({ length: 100 }, () => ({})),
    } as never,
    { id: "bob", name: "Bob" },
  );
  await assert.rejects(limited.allRows("connections"));
});
test("new table schema gates enforce nullable columns, unique pairs and private grants", () => {
  for (const table of [
    "post_likes",
    "bookmarks",
    "connections",
    "notifications",
    "comments",
    "reports",
  ] as const) {
    const metadata: TableMetadata = {
      $id: table,
      enabled: true,
      rowSecurity: false,
      $permissions: [],
      columns: Object.keys(fields[table]).map((key) => ({
        key,
        type: key === "is_read" ? "boolean" : "string",
        size: 10000,
        status: "available",
        required: !(
          (table === "comments" && key === "parent_id") ||
          (table === "reports" && key === "comment_id") ||
          (table === "notifications" && ["post_id", "comment_id"].includes(key))
        ),
      })),
      indexes:
        uniqueFields[table]
          ?.map((_, i, cols) => ({
            key: "unique" + i,
            type: "unique",
            columns: cols,
            status: "available",
          }))
          .slice(0, 1) ?? [],
    };
    assert.ok(inspectSchema(table, metadata));
    assert.throws(() =>
      inspectSchema(table, { ...metadata, $permissions: ['read("users")'] }),
    );
    if (uniqueFields[table])
      assert.throws(() => inspectSchema(table, { ...metadata, indexes: [] }));
    const nullable = metadata.columns.find((c) => !c.required);
    if (nullable)
      assert.throws(() =>
        inspectSchema(table, {
          ...metadata,
          columns: metadata.columns.map((c) => ({ ...c, required: true })),
        }),
      );
  }
});

test("concurrent block and like conflicts fail closed without a partial notification", async () => {
  const { repo, alice, bob } = await setup();
  const p = await alice.createPost("events", "Concurrent privacy");
  const results = await Promise.allSettled([
    bob.interact(p.id, "like", true),
    alice.connection("bob", "block", true),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  if (results[1].status === "fulfilled") {
    assert.deepEqual(await repo.list("post_likes"), []);
    assert.deepEqual(await repo.list("notifications"), []);
    await assert.rejects(bob.interact(p.id, "like", true));
  } else {
    await alice.connection("bob", "block", true);
    assert.deepEqual(await alice.notifications(), []);
    await assert.rejects(bob.post(p.id));
  }
});

test("moderated media and source posts disappear from all resident surfaces", async () => {
  const { repo, alice, bob } = await setup();
  const moderator = new CityService(repo, bob.actor, [bob.actor.id]);
  await alice.reserveMedia("media", {
    file_id: "media",
    post_id: "draft",
    position: 0,
    bytes: 32,
    mime: "image/png",
  });
  await assert.rejects(alice.createPost("events", "Interrupted", "draft"));
  await assert.rejects(bob.createPost("events", "Foreign draft", "draft"));
  await assert.rejects(bob.mediaForFile("media"));
  await repo.update("post_media", "media", { ready: true });
  const post = await alice.createPost("events", "Moderated source", "draft");
  await bob.interact(post.id, "bookmark", true);
  await bob.interact(post.id, "like", true);
  await bob.membership("events", true);
  await bob.repost(post.id, true);
  assert.equal((await bob.mediaForFile("media")).owner_id, alice.actor.id);
  assert.equal((await bob.authorPosts(alice.actor.id))[0].id, post.id);

  await bob.report(post.id, "Synthetic moderation case");
  const [report] = await moderator.reports();
  await assert.rejects(bob.resolveReport(report.id, "hide"));
  await moderator.resolveReport(report.id, "hide");
  await assert.rejects(bob.post(post.id));
  await assert.rejects(bob.mediaForFile("media"));
  await assert.rejects(alice.mediaForFile("media"));
  assert.deepEqual(await bob.savedPosts(), []);
  assert.deepEqual(await bob.authorPosts(alice.actor.id), []);
  assert.deepEqual(await bob.posts("city"), []);
  assert.deepEqual(await alice.notifications(), []);
});

test("notification targets resolve to the comment's visible page and disappear when hidden", async () => {
  const { alice, bob, repo } = await setup();
  await bob.membership("events", true);
  const post = await alice.createPost("events", "Long thread");
  const comment = await bob.createComment(post.id, "Earlier comment");
  for (let n = 0; n < 21; n++)
    await repo.create("comments", "later-" + n, {
      author_id: "alice",
      post_id: post.id,
      parent_id: null,
      status: "published",
      body: "Later comment",
    });
  const [notification] = await alice.notifications();
  assert.equal(notification.comment_id, comment.id);
  const thread = await alice.commentThread(
    post.id,
    1,
    notification.comment_id!,
  );
  assert.equal(thread.page, 2);
  assert.equal(thread.missing, false);
  assert.ok(thread.comments.slice(0, 20).some((c) => c.id === comment.id));
  await alice.connection("bob", "mute", true);
  assert.deepEqual(await alice.notifications(), []);
  assert.equal(
    (await alice.commentThread(post.id, 1, comment.id)).missing,
    true,
  );
});

test("notification pagination skips suppressed events before filling a page", async () => {
  const { alice, repo } = await setup();
  for (let n = 0; n < 24; n++)
    await repo.create("notifications", "visible-" + n, {
      recipient_id: "alice",
      actor_id: "bob",
      kind: "follow",
      is_read: false,
    });
  for (let n = 0; n < 52; n++)
    await repo.create("notifications", "self-" + n, {
      recipient_id: "alice",
      actor_id: "alice",
      kind: "like",
      is_read: false,
    });
  const first = await alice.notifications(1);
  const second = await alice.notifications(2);
  assert.equal(first.length, 21);
  assert.equal(second.length, 4);
  assert.equal(first[20].id, second[0].id);
  assert.ok([...first, ...second].every((event) => event.actor_id === "bob"));
});

test("community filtering is server scoped and city ordering uses repost time", async () => {
  const { alice, bob, repo } = await setup();
  await bob.membership("events", true);
  await repo.create("communities", "district", {
    city_id: "shymkent",
    name_ru: "Район",
    name_kk: "Аудан",
    description_ru: "",
    description_kk: "",
  });
  await alice.membership("district", true);
  const original = await alice.createPost("events", "Older source");
  await alice.createPost("district", "Other community");
  await bob.repost(original.id, true);
  const originalRow = (await repo.get("posts", original.id))!;
  originalRow.created_at = "2025-01-01T00:00:00.000Z";
  const entries = await alice.posts("city", 1, "events");
  assert.deepEqual(
    entries.map((entry) => entry.reposted_by),
    ["bob", undefined],
  );
  assert.equal(entries[0].created_at, originalRow.created_at);
  assert.ok(entries[0].reposted_at! > entries[0].created_at);
  assert.deepEqual(await bob.posts("mine", 1, "district"), []);
  await assert.rejects(bob.posts("city", 1, "foreign"));
});

test("For You stops reading originals once the visible ranking window is full", async () => {
  class CountingMemory extends Memory {
    postReads = 0;
    override async list<K extends Table>(
      table: K,
      filters: Filter[] = [],
      page: Page = {},
    ) {
      if (table === "posts") this.postReads += 1;
      return super.list(table, filters, page);
    }
  }
  const { repo, alice } = await setup(new CountingMemory());
  for (let n = 0; n < 450; n++)
    await repo.create("posts", "candidate-" + n, {
      author_id: "alice",
      community_id: "events",
      body: "Feed candidate",
      status: "published",
    });
  assert.equal((await alice.posts("for-you")).length, 21);
  assert.equal((repo as CountingMemory).postReads, 2);
});

test("friend requests are private, reciprocal on acceptance and independent of follows", async () => {
  const { repo, alice, bob } = await setup();
  await assert.rejects(alice.changeFriendship("alice", "send"));
  await alice.connection("bob", "follow", true);
  const sends = await Promise.allSettled([
    alice.changeFriendship("bob", "send"),
    alice.changeFriendship("bob", "send"),
  ]);
  assert.ok(sends.some((result) => result.status === "fulfilled"));
  await alice.changeFriendship("bob", "send");
  await assert.rejects(bob.changeFriendship("alice", "send"));
  const [request] = await repo.list("friendships");
  assert.equal((await repo.list("friendships")).length, 1);
  assert.equal(request.status, "pending");
  assert.equal(request.requester_id, "alice");
  assert.equal(request.recipient_id, "bob");
  assert.equal(
    (await bob.notifications()).filter((n) => n.kind === "friend_request")
      .length,
    1,
  );
  const fresh = new CityService(repo, { id: "bob", name: "Bob" });
  assert.equal(
    (await fresh.friendship("alice"))?.request_id,
    request.request_id,
  );
  await assert.rejects(
    alice.changeFriendship("bob", "accept", request.request_id),
  );
  await assert.rejects(
    alice.changeFriendship("bob", "decline", request.request_id),
  );
  await assert.rejects(
    bob.changeFriendship("alice", "cancel", request.request_id),
  );

  const outsider = new CityService(repo, { id: "other", name: "Other" });
  await repo.create("profiles", "other", {
    user_id: "other",
    display_name: "Other",
    city_id: "shymkent",
    locale: "ru",
    onboarded: true,
  });
  await assert.rejects(
    outsider.changeFriendship("alice", "accept", request.request_id),
  );
  assert.deepEqual(await outsider.friends(), []);
  assert.equal(await outsider.friendship("alice"), null);

  await fresh.changeFriendship("alice", "accept", request.request_id);
  await fresh.changeFriendship("alice", "accept", request.request_id);
  assert.deepEqual(
    (await alice.friends()).map(({ uid, row }) => [uid, row.status]),
    [["bob", "accepted"]],
  );
  assert.deepEqual(
    (await fresh.friends()).map(({ uid, row }) => [uid, row.status]),
    [["alice", "accepted"]],
  );
  assert.deepEqual(
    (await alice.notifications()).map((n) => n.kind),
    ["friend_accepted"],
  );
  assert.equal((await alice.connections())[0].kind, "follow");
  await assert.rejects(
    alice.changeFriendship("bob", "cancel", request.request_id),
  );
});

test("decline and cancel persist and stale forms cannot respond to a replacement request", async () => {
  const { alice, bob, repo } = await setup();
  await alice.changeFriendship("bob", "send");
  const first = (await bob.friendship("alice"))!;
  await bob.changeFriendship("alice", "decline", first.request_id);
  assert.equal((await repo.get("friendships", first.id))?.status, "declined");
  assert.deepEqual(await bob.friends(), []);
  await alice.changeFriendship("bob", "send");
  const next = (await bob.friendship("alice"))!;
  assert.notEqual(next.request_id, first.request_id);
  await assert.rejects(
    bob.changeFriendship("alice", "accept", first.request_id),
  );
  await alice.changeFriendship("bob", "cancel", next.request_id);
  assert.equal((await repo.get("friendships", first.id))?.status, "cancelled");
  await assert.rejects(
    bob.changeFriendship("alice", "accept", next.request_id),
  );
  assert.deepEqual(await alice.friends(), []);
  assert.equal(await bob.friendship("alice"), null);
});

test("blocking clears pending and accepted friendships and denies requests until unblocked", async () => {
  const { alice, bob, repo } = await setup();
  for (const accept of [false, true]) {
    await alice.changeFriendship("bob", "send");
    const request = (await bob.friendship("alice"))!;
    if (accept)
      await bob.changeFriendship("alice", "accept", request.request_id);
    await bob.connection("alice", "block", true);
    assert.deepEqual(await alice.friends(), []);
    assert.deepEqual(await bob.friends(), []);
    assert.deepEqual(await repo.list("friendships"), []);
    assert.deepEqual(await bob.notifications(), []);
    await assert.rejects(alice.changeFriendship("bob", "send"));
    await assert.rejects(
      bob.changeFriendship("alice", "accept", request.request_id),
    );
    await bob.connection("alice", "block", false);
    assert.equal(await alice.friendship("bob"), null);
  }
  await alice.changeFriendship("bob", "send");
  await repo.update("profiles", "bob", { onboarded: false });
  assert.deepEqual(await alice.friends(), []);
  await assert.rejects(alice.friendship("bob"));
});

test("relationship lists use visible profiles and only expose accepted friends of other residents", async () => {
  const { alice, bob, repo } = await setup();
  await alice.connection("bob", "follow", true);
  assert.deepEqual(await bob.followLists("bob"), {
    following: [],
    followers: [{ uid: "alice", name: "Alice" }],
  });
  await alice.changeFriendship("bob", "send");
  assert.deepEqual(await bob.friends("alice"), []);
  const request = (await bob.friendship("alice"))!;
  await assert.rejects(
    bob.changeFriendship("alice", "remove", request.request_id),
  );
  await bob.changeFriendship("alice", "accept", request.request_id);
  assert.deepEqual(
    (await bob.friends("alice")).map(({ uid }) => uid),
    ["bob"],
  );

  const third = new CityService(repo, { id: "third", name: "Third" });
  await repo.create("profiles", "third", {
    user_id: "third",
    display_name: "Third",
    city_id: "shymkent",
    locale: "ru",
    onboarded: true,
  });
  await assert.rejects(
    third.changeFriendship("alice", "remove", request.request_id),
  );
  await assert.rejects(alice.changeFriendship("bob", "remove", "stale"));
  await alice.changeFriendship("bob", "remove", request.request_id);
  assert.deepEqual(await bob.friends(), []);
  assert.deepEqual(await alice.friends(), []);
  assert.equal((await alice.followLists("alice")).following.length, 1);
  await bob.connection("alice", "block", true);
  await assert.rejects(alice.followLists("bob"));
  await assert.rejects(alice.friends("bob"));
});

test("direct messages are private, idempotent and readable only by their participants", async () => {
  const { repo, alice, bob } = await setup();
  await alice.changeFriendship("bob", "send");
  const friendship = (await bob.friendship("alice"))!;
  await bob.changeFriendship("alice", "accept", friendship.request_id);
  await assert.rejects(alice.sendMessage("alice", "Self", "request-1"));
  await assert.rejects(alice.sendMessage("bob", " ".repeat(5), "request-1"));
  await assert.rejects(alice.sendMessage("bob", "x".repeat(2001), "request-1"));
  await alice.sendMessage("bob", "Private first message", "request-1");
  await alice.sendMessage("bob", "Private first message", "request-1");
  await assert.rejects(alice.sendMessage("bob", "Changed retry", "request-1"));
  const history = (await bob.chat("alice")).messages;
  assert.equal(history.length, 1);
  assert.equal((await repo.list("messages")).length, 1);
  const [first] = history;
  assert.equal(first.body, "Private first message");
  assert.equal((await alice.chat("bob")).messages[0].read, false);
  const notifications = (await bob.notifications()).filter(
    (n) => n.kind === "direct_message",
  );
  assert.equal(notifications.length, 1);
  assert.equal(JSON.stringify(notifications).includes(first.body), false);
  assert.ok(
    (await alice.notifications()).every((n) => n.kind !== "direct_message"),
  );
  assert.equal((await bob.dialogs())[0].unread, true);

  await repo.create("profiles", "third", {
    user_id: "third",
    display_name: "Third",
    city_id: "shymkent",
    locale: "ru",
    onboarded: true,
  });
  const third = new CityService(repo, { id: "third", name: "Third" }, [
    "third",
  ]);
  assert.deepEqual(await third.dialogs(), []);
  assert.deepEqual((await third.chat("alice")).messages, []);
  assert.deepEqual((await third.chat("bob")).messages, []);
  await assert.rejects(third.readMessages("alice", first.id));
  await assert.rejects(alice.readMessages("bob", first.id));

  await alice.sendMessage("bob", "Unseen second", "request-2");
  await bob.readMessages("alice", first.id);
  assert.deepEqual(
    (await alice.chat("bob")).messages.map((row) => row.read),
    [true, false],
  );
  assert.equal((await bob.dialogs())[0].unread, true);
  const reloaded = new CityService(repo, { id: "bob", name: "Bob" });
  await reloaded.readMessages(
    "alice",
    (await reloaded.chat("alice")).readThrough!,
  );
  await reloaded.readMessages("alice", first.id);
  assert.equal((await bob.dialogs())[0].unread, false);
  assert.deepEqual(
    (await alice.chat("bob")).messages.map((row) => row.read),
    [true, true],
  );

  await alice.changeFriendship("bob", "remove", friendship.request_id);
  assert.equal((await bob.chat("alice")).canSend, true);
  await bob.sendMessage("alice", "After removal", "request-3");
  assert.equal(
    (await alice.chat("bob")).messages.at(-1)?.body,
    "After removal",
  );
  await bob.connection("alice", "block", true);
  await assert.rejects(alice.chat("bob"));
  await assert.rejects(bob.chat("alice"));
  await assert.rejects(alice.sendMessage("bob", "Blocked", "request-3"));
  await assert.rejects(bob.sendMessage("alice", "Blocked", "request-4"));
  assert.deepEqual(await alice.dialogs(), []);
  assert.deepEqual(await bob.dialogs(), []);
  assert.deepEqual(await bob.notifications(), []);
});

test("messages can be exchanged without a friendship or follow", async () => {
  const { repo, alice, bob } = await setup();
  assert.equal(await alice.friendship("bob"), null);
  assert.deepEqual(await alice.connections(), []);
  assert.equal((await alice.chat("bob")).canSend, true);
  assert.deepEqual((await alice.chat("bob")).messages, []);
  await alice.sendMessage("bob", "Hello", "before-friendship");
  await bob.sendMessage("alice", "Hello back", "reply");
  await alice.changeFriendship("bob", "send");
  const request = (await bob.friendship("alice"))!;
  await alice.sendMessage("bob", "Pending", "pending-friendship");
  await bob.changeFriendship("alice", "decline", request.request_id);
  await bob.sendMessage("alice", "Declined", "after-decline");
  assert.equal((await repo.list("messages")).length, 4);
  assert.deepEqual(
    (await alice.chat("bob")).messages.map((m) => m.body),
    ["Hello", "Hello back", "Pending", "Declined"],
  );
  await assert.rejects(alice.sendMessage("missing", "Unknown", "unknown"));
  await assert.rejects(alice.sendMessage("alice", "Self", "self"));
  await repo.create("profiles", "outsider", {
    user_id: "outsider",
    display_name: "Outsider",
    city_id: "other-city",
    locale: "ru",
    onboarded: true,
  });
  await assert.rejects(alice.chat("outsider"));
  await assert.rejects(alice.sendMessage("outsider", "Outside", "outside"));
});

test("history pages keep a stable sequence when newer messages arrive", async () => {
  const { alice, bob } = await setup();
  await alice.changeFriendship("bob", "send");
  await bob.changeFriendship(
    "alice",
    "accept",
    (await bob.friendship("alice"))!.request_id,
  );
  for (let i = 1; i <= 23; i++)
    await alice.sendMessage("bob", "Message " + i, "request-" + i);
  const latest = await bob.chat("alice");
  assert.equal(latest.older, 4);
  assert.deepEqual(
    latest.messages.map((m) => m.sequence),
    Array.from({ length: 20 }, (_, i) => i + 4),
  );
  await bob.sendMessage("alice", "New reply", "reply");
  assert.deepEqual(
    (await bob.chat("alice", latest.older!)).messages.map((m) => m.sequence),
    [1, 2, 3],
  );
  assert.equal((await bob.dialogs())[0].unread, true);
});

test("concurrent sends retry fresh snapshots without losing messages or duplicating retries", async () => {
  const { repo, alice, bob } = await setup();
  await Promise.all([
    alice.sendMessage("bob", "One", "same-request"),
    alice.sendMessage("bob", "One", "same-request"),
    bob.sendMessage("alice", "Two", "distinct-request"),
  ]);
  const chat = await alice.chat("bob");
  assert.deepEqual(
    chat.messages.map((m) => m.sequence),
    [1, 2],
  );
  assert.deepEqual(chat.messages.map((m) => m.body).sort(), ["One", "Two"]);
  assert.equal((await repo.list("dialogs")).length, 1);
  assert.equal((await repo.list("messages")).length, 2);
  assert.equal((await repo.list("notifications")).length, 2);
});

test("a block committed during a send prevents the conflicted send from retrying past it", async () => {
  const staged = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  class PausedMessages extends Memory {
    override async create<K extends Table>(
      table: K,
      id: string,
      data: Omit<Rows[K], keyof Base>,
    ) {
      const row = await super.create(table, id, data);
      if (table === "messages") {
        staged.resolve();
        await resume.promise;
      }
      return row;
    }
  }
  const { repo, alice, bob } = await setup(new PausedMessages());
  const send = assert.rejects(
    alice.sendMessage("bob", "Racing block", "before-block"),
  );
  await staged.promise;
  try {
    await bob.connection("alice", "block", true);
  } finally {
    resume.resolve();
  }
  await send;
  assert.deepEqual(await repo.list("dialogs"), []);
  assert.deepEqual(await repo.list("messages"), []);
  assert.deepEqual(await repo.list("notifications"), []);
});

test("an unrelated unblock during pagination cannot expose a blocked conversation", async () => {
  class ShiftingConnections extends Memory {
    removed = false;
    override async list<K extends Table>(
      table: K,
      filters: Filter[] = [],
      page: Page = {},
    ) {
      const rows = await super.list(table, filters, page);
      if (table === "connections" && rows.length === 100 && !this.removed) {
        this.removed = true;
        await this.delete("connections", "block0");
      }
      return rows;
    }
  }
  const repo = new ShiftingConnections();
  const { alice, bob } = await setup(repo);
  await alice.sendMessage("bob", "Private", "initial");
  for (let i = 0; i <= 100; i++)
    await repo.create("connections", "block" + i, {
      user_id: i === 100 ? "alice" : "other" + i,
      target_id: "bob",
      kind: "block",
    });
  assert.deepEqual(await bob.dialogs(), []);
  assert.equal(repo.removed, true);
  assert.ok(await repo.get("connections", "block100"));
  await assert.rejects(bob.chat("alice"));
  assert.deepEqual(await bob.notifications(), []);
});

test("resident search paginates visible city residents and projects viewer relationships", async () => {
  const { repo, alice, bob } = await setup();
  for (let i = 0; i < 24; i++)
    await repo.create("profiles", "neighbor" + i, {
      user_id: "neighbor" + i,
      display_name: "Тұрғын " + i,
      locale: "kk",
      onboarded: i !== 22,
      city_id: i === 23 ? "other" : "shymkent",
    });
  await alice.connection("neighbor21", "mute", true);
  const first = await alice.residentDirectory(" ТҰРҒЫН ", 1),
    second = await alice.residentDirectory("тұрғын", 2);
  assert.equal(first.people.length, 20);
  assert.equal(first.more, true);
  assert.equal(second.more, false);
  const ids = [...first.people, ...second.people].map((p) => p.uid);
  assert.equal(new Set(ids).size, 21);
  assert.ok(
    ["neighbor21", "neighbor22", "neighbor23"].every((id) => !ids.includes(id)),
  );
  assert.deepEqual((await alice.residentDirectory("Alice")).people, []);
  await alice.connection("bob", "follow", true);
  await bob.changeFriendship("alice", "send");
  assert.deepEqual((await alice.residentDirectory("bOb")).people, [
    {
      uid: "bob",
      name: "Bob",
      following: true,
      friendship: "incoming",
      canMessage: true,
    },
  ]);
  assert.equal(
    (await bob.residentDirectory("Alice")).people[0].friendship,
    "outgoing",
  );
  await alice.changeFriendship(
    "bob",
    "accept",
    (await alice.friendship("bob"))!.request_id,
  );
  assert.equal(
    (await alice.residentDirectory("Bob")).people[0].friendship,
    "accepted",
  );
  await bob.connection("alice", "block", true);
  assert.deepEqual((await alice.residentDirectory("Bob")).people, []);
  assert.deepEqual((await bob.residentDirectory("Alice")).people, []);
});

test("MVP 6.0 messaging preferences restrict new sends while preserving existing history", async () => {
  const { repo, alice, bob } = await setup();
  assert.deepEqual(await bob.preferences(), {
    dm_policy: "everyone",
    read_receipts: true,
  });
  await alice.sendMessage("bob", "Initial history", "req-init");
  assert.equal((await alice.chat("bob")).canSend, true);

  await bob.updatePreferences("friends", true);
  assert.deepEqual(await bob.preferences(), {
    dm_policy: "friends",
    read_receipts: true,
  });
  const restrictedFriends = await alice.chat("bob");
  assert.equal(restrictedFriends.canSend, false);
  assert.deepEqual(
    restrictedFriends.messages.map((m) => m.body),
    ["Initial history"],
  );
  const dialogBefore = (await repo.list("dialogs"))[0];
  await assert.rejects(alice.sendMessage("bob", "Should fail", "req-fail-1"));
  assert.equal((await repo.list("messages")).length, 1);
  assert.equal((await repo.list("notifications")).length, 1);
  const dialogAfterFriends = (await repo.list("dialogs"))[0];
  assert.equal(dialogAfterFriends.left_sent, dialogBefore.left_sent);
  assert.equal(dialogAfterFriends.right_sent, dialogBefore.right_sent);

  // Accepting friendship permits sending under friends policy.
  await alice.changeFriendship("bob", "send");
  const friendship = (await bob.friendship("alice"))!;
  await bob.changeFriendship("alice", "accept", friendship.request_id);
  assert.equal((await alice.chat("bob")).canSend, true);
  await alice.sendMessage("bob", "Friend message", "req-friend");
  assert.equal((await repo.list("messages")).length, 2);

  // Nobody policy restricts even friends while preserving history.
  await bob.updatePreferences("nobody", true);
  const restrictedNobody = await alice.chat("bob");
  assert.equal(restrictedNobody.canSend, false);
  assert.deepEqual(
    restrictedNobody.messages.map((m) => m.body),
    ["Initial history", "Friend message"],
  );
  const dialogBeforeNobody = (await repo.list("dialogs"))[0];
  const notificationsBeforeNobody = (await repo.list("notifications")).length;
  await assert.rejects(alice.sendMessage("bob", "Blocked by nobody", "req-nobody"));
  assert.equal((await repo.list("messages")).length, 2);
  assert.equal((await repo.list("notifications")).length, notificationsBeforeNobody);
  const dialogAfterNobody = (await repo.list("dialogs"))[0];
  assert.equal(dialogAfterNobody.left_sent, dialogBeforeNobody.left_sent);
  assert.equal(dialogAfterNobody.right_sent, dialogBeforeNobody.right_sent);

  await assert.rejects(
    bob.updatePreferences("invalid" as "everyone", true),
  );
  await bob.updatePreferences("everyone", true);
  assert.equal((await alice.chat("bob")).canSend, true);
});

test("MVP 6.0 residentDirectory canMessage reflects preference without leaking dm_policy", async () => {
  const { alice, bob } = await setup();
  const entryEveryone = (await alice.residentDirectory("Bob")).people[0];
  assert.deepEqual(Object.keys(entryEveryone).sort(), [
    "canMessage",
    "friendship",
    "following",
    "name",
    "uid",
  ].sort());
  assert.equal(entryEveryone.canMessage, true);

  await bob.updatePreferences("friends", true);
  const entryFriendsNonFriend = (await alice.residentDirectory("Bob")).people[0];
  assert.equal(entryFriendsNonFriend.canMessage, false);
  assert.equal("dm_policy" in entryFriendsNonFriend, false);

  await bob.updatePreferences("nobody", true);
  const entryNobody = (await alice.residentDirectory("Bob")).people[0];
  assert.equal(entryNobody.canMessage, false);
  assert.equal("dm_policy" in entryNobody, false);
  assert.deepEqual(entryNobody, entryFriendsNonFriend);

  await bob.updatePreferences("friends", true);
  await alice.changeFriendship("bob", "send");
  const request = (await bob.friendship("alice"))!;
  await bob.changeFriendship("alice", "accept", request.request_id);
  const entryFriendAccepted = (await alice.residentDirectory("Bob")).people[0];
  assert.equal(entryFriendAccepted.canMessage, true);
  assert.equal("dm_policy" in entryFriendAccepted, false);
});

test("MVP 6.0 preference revocation racing with an in-flight send retries and denies cleanly", async () => {
  const staged = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let paused = false;
  class PausedOnMessage extends Memory {
    override async create<K extends Table>(
      table: K,
      id: string,
      data: Omit<Rows[K], keyof Base>,
    ) {
      const row = await super.create(table, id, data);
      if (table === "messages" && !paused) {
        paused = true;
        staged.resolve();
        await resume.promise;
      }
      return row;
    }
  }
  const { repo, alice, bob } = await setup(new PausedOnMessage());
  const send = assert.rejects(
    alice.sendMessage("bob", "Racing pref revocation", "req-race-pref"),
  );
  await staged.promise;
  try {
    await bob.updatePreferences("nobody", true);
  } finally {
    resume.resolve();
  }
  await send;
  assert.deepEqual(await repo.list("dialogs"), []);
  assert.deepEqual(await repo.list("messages"), []);
  assert.deepEqual(await repo.list("notifications"), []);
});

test("MVP 6.0 friendship removal racing with an in-flight send under friends mode denies cleanly", async () => {
  const staged = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let paused = false;
  class PausedOnMessage extends Memory {
    override async create<K extends Table>(
      table: K,
      id: string,
      data: Omit<Rows[K], keyof Base>,
    ) {
      const row = await super.create(table, id, data);
      if (table === "messages" && !paused) {
        paused = true;
        staged.resolve();
        await resume.promise;
      }
      return row;
    }
  }
  const { repo, alice, bob } = await setup(new PausedOnMessage());
  await bob.updatePreferences("friends", true);
  await alice.changeFriendship("bob", "send");
  const friendship = (await bob.friendship("alice"))!;
  await bob.changeFriendship("alice", "accept", friendship.request_id);
  const notificationsBefore = (await repo.list("notifications")).length;

  const send = assert.rejects(
    alice.sendMessage("bob", "Racing unfriend", "req-race-unfriend"),
  );
  await staged.promise;
  try {
    await bob.changeFriendship("alice", "remove", friendship.request_id);
  } finally {
    resume.resolve();
  }
  await send;
  assert.deepEqual(await repo.list("dialogs"), []);
  assert.deepEqual(await repo.list("messages"), []);
  assert.equal((await repo.list("notifications")).length, notificationsBefore);
});

test("MVP 6.0 read receipts are reciprocal while local unread clearing still works", async () => {
  const { alice, bob } = await setup();
  await bob.updatePreferences("everyone", false);
  await alice.sendMessage("bob", "Hidden receipt message", "req-rr-1");

  const bobChatBefore = await bob.chat("alice");
  assert.equal(bobChatBefore.readReceiptsEnabled, false);
  assert.equal(bobChatBefore.receiptsShared, false);
  assert.equal((await bob.dialogs())[0].unread, true);
  assert.ok(bobChatBefore.readThrough);

  await bob.readMessages("alice", bobChatBefore.readThrough!);
  assert.equal((await bob.dialogs())[0].unread, false);
  assert.equal((await bob.chat("alice")).readThrough, null);

  const aliceChatHidden = await alice.chat("bob");
  assert.equal(aliceChatHidden.receiptsShared, false);
  assert.equal(aliceChatHidden.messages[0].read, false);

  // Re-enabling restores receipt visibility for previously read messages.
  await bob.updatePreferences("everyone", true);
  const aliceChatRestored = await alice.chat("bob");
  assert.equal(aliceChatRestored.receiptsShared, true);
  assert.equal(aliceChatRestored.messages[0].read, true);

  // Sender disabling read_receipts also suppresses reciprocal receipt visibility.
  await alice.updatePreferences("everyone", false);
  assert.equal((await alice.chat("bob")).receiptsShared, false);
  assert.equal((await alice.chat("bob")).messages[0].read, false);
});

test("MVP 6.0 blockedAndMutedUsers returns separated display-name-only lists", async () => {
  const { repo, alice } = await setup();
  await repo.create("profiles", "carol", {
    user_id: "carol",
    display_name: "Carol",
    city_id: "shymkent",
    locale: "ru",
    onboarded: true,
  });
  await repo.create("profiles", "outsider", {
    user_id: "outsider",
    display_name: "Outsider",
    city_id: "other-city",
    locale: "ru",
    onboarded: true,
  });
  await repo.create("profiles", "ghost", {
    user_id: "ghost",
    display_name: "Ghost",
    city_id: "shymkent",
    locale: "ru",
    onboarded: false,
  });

  await alice.connection("bob", "block", true);
  await alice.connection("carol", "mute", true);
  await repo.create("connections", "raw-outsider", {
    user_id: "alice",
    target_id: "outsider",
    kind: "block",
  });
  await repo.create("connections", "raw-ghost", {
    user_id: "alice",
    target_id: "ghost",
    kind: "mute",
  });

  const lists = await alice.blockedAndMutedUsers();
  assert.deepEqual(lists, {
    blocked: [{ uid: "bob", name: "Bob" }],
    muted: [{ uid: "carol", name: "Carol" }],
  });
  assert.deepEqual(Object.keys(lists.blocked[0]).sort(), ["name", "uid"]);
  assert.deepEqual(Object.keys(lists.muted[0]).sort(), ["name", "uid"]);

  await alice.connection("bob", "block", false);
  await alice.connection("carol", "mute", false);
  assert.deepEqual(await alice.blockedAndMutedUsers(), {
    blocked: [],
    muted: [],
  });
});

test("MVP 6.0 message reporting minimizes excerpt, deduplicates, enforces authorization, and survives post-block reporting", async () => {
  const { repo, alice, bob } = await setup();
  const charlie = new CityService(repo, { id: "charlie", name: "Charlie" });
  await charlie.onboard("Charlie", "shymkent", [], "ru");

  const longBody = "X".repeat(650);
  await alice.sendMessage("bob", longBody, "req-long-msg");
  const msg = (await bob.chat("alice")).messages[0];

  // Rejects own message, foreign participant, invalid category, oversized description.
  await assert.rejects(alice.reportMessage("bob", msg.id, "spam", "Self"));
  await assert.rejects(charlie.reportMessage("alice", msg.id, "spam", "Foreign"));
  await assert.rejects(bob.reportMessage("alice", msg.id, "invalid", "Bad cat"));
  await assert.rejects(
    bob.reportMessage("alice", msg.id, "spam", "D".repeat(1001)),
  );

  // Legitimate incoming message report minimizes excerpt <= 500 chars.
  const first = await bob.reportMessage("alice", msg.id, "spam", "  Unsolicited  ");
  assert.equal(first.duplicate, false);
  const stored = await repo.get("message_reports", first.id);
  assert.ok(stored);
  assert.equal(stored.evidence_excerpt.length, 500);
  assert.equal(stored.evidence_excerpt.endsWith("..."), true);
  assert.equal(stored.evidence_excerpt, "X".repeat(497) + "...");
  assert.equal(stored.description, "Unsolicited");
  assert.equal(stored.status, "open");
  assert.equal(stored.reviewer_id, null);

  // Idempotent duplicate retry returns duplicate: true with strictly 1 row.
  const second = await bob.reportMessage("alice", msg.id, "harassment", "Retry");
  assert.equal(second.id, first.id);
  assert.equal(second.duplicate, true);
  assert.equal((await repo.list("message_reports")).length, 1);

  // Reporting a different incoming message after blocking sender still works and preserves evidence.
  await alice.sendMessage("bob", "Short abusive message", "req-short-msg");
  const secondMsg = (await bob.chat("alice")).messages.find(
    (m) => m.body === "Short abusive message",
  )!;
  await bob.connection("alice", "block", true);
  const postBlockReport = await bob.reportMessage(
    "alice",
    secondMsg.id,
    "threats",
    "Reported after blocking",
  );
  assert.equal(postBlockReport.duplicate, false);
  const postBlockRow = await repo.get("message_reports", postBlockReport.id);
  assert.equal(postBlockRow?.evidence_excerpt, "Short abusive message");
  assert.equal((await repo.list("message_reports")).length, 2);
});

test("MVP 6.0 moderation dashboard enforces roles, transitions, concurrency conflicts, audit trail, filters and pagination", async () => {
  const { repo, alice, bob } = await setup();
  const mod1 = new CityService(repo, { id: "mod1", name: "Mod One" }, [
    "mod1",
    "mod2",
  ]);
  const mod2 = new CityService(repo, { id: "mod2", name: "Mod Two" }, [
    "mod1",
    "mod2",
  ]);
  await mod1.onboard("Mod One", "shymkent", [], "ru");
  await mod2.onboard("Mod Two", "shymkent", [], "ru");

  // Prepare post report, comment report, and message report.
  const post = await alice.createPost("events", "Reported post");
  await bob.membership("events", true);
  const comment = await alice.createComment(post.id, "Reported comment");
  await bob.report(post.id, "Post spam reason");
  await bob.report(post.id, "Comment abuse reason", comment.id);
  const postReportRow = (await repo.list("reports")).find((r) => !r.comment_id)!;
  const commentReportRow = (await repo.list("reports")).find(
    (r) => r.comment_id === comment.id,
  )!;

  await alice.sendMessage("bob", "Suspicious scam link", "req-scam");
  const msg = (await bob.chat("alice")).messages[0];
  const msgReport = await bob.reportMessage(
    "alice",
    msg.id,
    "scam",
    "Asked for transfer",
  );

  // Non-moderator denial on all moderation methods.
  await assert.rejects(bob.moderationQueue());
  await assert.rejects(bob.claimMessageReport(msgReport.id));
  await assert.rejects(bob.resolveMessageReport(msgReport.id, "warn", "No auth"));
  await assert.rejects(bob.resolveReport(postReportRow.id, "dismiss", "No auth"));
  await assert.rejects(bob.moderationHistory());

  // Claim message report: open -> under_review.
  await mod1.claimMessageReport(msgReport.id);
  const claimed = await repo.get("message_reports", msgReport.id);
  assert.equal(claimed?.status, "under_review");
  assert.equal(claimed?.reviewer_id, "mod1");

  // Second moderator cannot re-claim or resolve a case owned by mod1.
  await assert.rejects(mod2.claimMessageReport(msgReport.id));
  await assert.rejects(
    mod2.resolveMessageReport(msgReport.id, "dismiss", "Trying to steal case"),
  );

  // Mod1 resolves claimed case: under_review -> resolved.
  await mod1.resolveMessageReport(
    msgReport.id,
    "uphold",
    "Confirmed phishing attempt",
  );
  const resolvedMsg = await repo.get("message_reports", msgReport.id);
  assert.equal(resolvedMsg?.status, "resolved");
  assert.equal(resolvedMsg?.reviewer_id, "mod1");

  // Neither moderator can re-claim or overwrite resolved case.
  await assert.rejects(mod1.claimMessageReport(msgReport.id));
  await assert.rejects(
    mod1.resolveMessageReport(msgReport.id, "dismiss", "Overwrite attempt"),
  );
  await assert.rejects(
    mod2.resolveMessageReport(msgReport.id, "warn", "Overwrite attempt"),
  );

  // Resolve post & comment reports and verify moderation_decisions audit rows.
  await mod2.resolveReport(postReportRow.id, "hide", "Violates city rules");
  await mod2.resolveReport(commentReportRow.id, "dismiss", "No violation found");

  const history = await mod1.moderationHistory();
  assert.equal(history.more, false);
  assert.equal(history.items.length, 4);
  assert.deepEqual(
    history.items.map((h) => [h.report_type, h.from_status, h.to_status, h.outcome]),
    [
      ["comment", "open", "dismissed", "dismiss"],
      ["post", "open", "resolved", "hide"],
      ["message", "under_review", "resolved", "uphold"],
      ["message", "open", "under_review", "claimed"],
    ],
  );
  assert.equal(history.items[0].reviewer_name, "Mod Two");
  assert.equal(history.items[2].reviewer_name, "Mod One");

  // Verify moderationQueue filters (type, status, category) and pagination.
  for (let i = 0; i < 22; i++) {
    await alice.sendMessage("bob", "Spam wave " + i, "req-wave-" + i);
    const waveMsg = (await bob.chat("alice")).messages.find(
      (m) => m.body === "Spam wave " + i,
    )!;
    await bob.reportMessage("alice", waveMsg.id, "spam", "Wave " + i);
  }
  const openPage1 = await mod1.moderationQueue({
    type: "message",
    status: "open",
    category: "spam",
    page: 1,
  });
  const openPage2 = await mod1.moderationQueue({
    type: "message",
    status: "open",
    category: "spam",
    page: 2,
  });
  assert.equal(openPage1.items.length, 20);
  assert.equal(openPage1.more, true);
  assert.equal(openPage2.items.length, 2);
  assert.equal(openPage2.more, false);
  assert.ok(
    openPage1.items.every(
      (i) => i.report_type === "message" && i.status === "open" && i.category === "spam",
    ),
  );

  const resolvedScam = await mod1.moderationQueue({
    type: "message",
    status: "resolved",
    category: "scam",
  });
  assert.equal(resolvedScam.items.length, 1);
  assert.equal(resolvedScam.items[0].id, msgReport.id);

  const resolvedPosts = await mod1.moderationQueue({
    type: "post",
    status: "resolved",
  });
  assert.equal(resolvedPosts.items.length, 1);
  assert.equal(resolvedPosts.items[0].id, postReportRow.id);

  const dismissedComments = await mod1.moderationQueue({
    type: "comment",
    status: "dismissed",
  });
  assert.equal(dismissedComments.items.length, 1);
  assert.equal(dismissedComments.items[0].id, commentReportRow.id);

  const allUnderReview = await mod1.moderationQueue({
    type: "all",
    status: "under_review",
  });
  assert.equal(allUnderReview.items.length, 0);
});

test("MVP 6.1 message replies resolve in-dialog, across pages, validate targets and stay idempotent", async () => {
  const { repo, alice, bob } = await setup();
  const charlie = new CityService(repo, { id: "charlie", name: "Charlie" });
  await charlie.onboard("Charlie", "shymkent", [], "ru");

  // Create a foreign dialog message that must not be valid as a reply target.
  await charlie.sendMessage("bob", "Foreign dialog message", "req-foreign-1");
  const foreignMsg = (await bob.chat("charlie")).messages[0];

  // Create first message in Alice <-> Bob dialog, then push 21 more messages so it falls off the latest page.
  await alice.sendMessage("bob", "Original topic message", "req-orig");
  const original = (await bob.chat("alice")).messages[0];
  for (let i = 1; i <= 21; i++) {
    await alice.sendMessage("bob", `Filler message ${i}`, `req-fill-${i}`);
  }

  // Latest page does not contain original.
  const latestBefore = await bob.chat("alice");
  assert.equal(
    latestBefore.messages.some((m) => m.id === original.id),
    false,
  );

  // Reply across pages to original.
  await bob.sendMessage("alice", "Cross-page reply", "req-reply-1", {
    replyToId: original.id,
  });
  // Idempotent retry with identical replyToId succeeds without duplicating.
  await bob.sendMessage("alice", "Cross-page reply", "req-reply-1", {
    replyToId: original.id,
  });
  // Mismatched replyToId with same requestId rejects.
  await assert.rejects(
    bob.sendMessage("alice", "Cross-page reply", "req-reply-1", {
      replyToId: foreignMsg.id,
    }),
    AccessError,
  );
  // Omit replyToId with same requestId also rejects.
  await assert.rejects(
    bob.sendMessage("alice", "Cross-page reply", "req-reply-1"),
    AccessError,
  );

  const bobLatest = await bob.chat("alice");
  const replyMsg = bobLatest.messages.find((m) => m.body === "Cross-page reply")!;
  assert.deepEqual(replyMsg.replyTo, {
    status: "ok",
    id: original.id,
    senderName: "Alice",
    body: "Original topic message",
    hasAttachments: false,
  });

  // In-dialog reply to the replyMsg itself also resolves.
  await alice.sendMessage("bob", "In-dialog follow-up", "req-reply-2", {
    replyToId: replyMsg.id,
  });
  const aliceLatest = await alice.chat("bob");
  const followUp = aliceLatest.messages.find(
    (m) => m.body === "In-dialog follow-up",
  )!;
  assert.deepEqual(followUp.replyTo, {
    status: "ok",
    id: replyMsg.id,
    senderName: "Bob",
    body: "Cross-page reply",
    hasAttachments: false,
  });

  // Foreign-dialog, nonexistent, and already-deleted reply targets reject.
  await assert.rejects(
    alice.sendMessage("bob", "Bad foreign reply", "req-bad-1", {
      replyToId: foreignMsg.id,
    }),
    AccessError,
  );
  await assert.rejects(
    alice.sendMessage("bob", "Bad missing reply", "req-bad-2", {
      replyToId: "nonexistent-msg-id",
    }),
    AccessError,
  );
  await alice.deleteMessage("bob", original.id);
  await assert.rejects(
    bob.sendMessage("alice", "Reply to deleted", "req-bad-3", {
      replyToId: original.id,
    }),
    AccessError,
  );
  assert.equal(
    (await bob.chat("alice")).messages.filter((m) => m.body === "Cross-page reply")
      .length,
    1,
  );
});

test("MVP 6.1 message editing preserves ordering, treats unchanged body as no-op and guards ownership", async () => {
  const { alice, bob } = await setup();
  await alice.sendMessage("bob", "First body", "req-edit-1");
  await bob.sendMessage("alice", "Second body", "req-edit-2");
  const before = (await alice.chat("bob")).messages;
  const first = before[0];
  const second = before[1];

  // Unchanged body is a no-op (edited stays false, edited_at stays null).
  await alice.editMessage("bob", first.id, "First body");
  const afterNoop = (await alice.chat("bob")).messages[0];
  assert.equal(afterNoop.edited, false);
  assert.equal(afterNoop.edited_at, null);

  // Author edits own message -> sets edited/edited_at, keeps sequence & created_at.
  await alice.editMessage("bob", first.id, "Updated first body");
  const after = (await alice.chat("bob")).messages;
  assert.deepEqual(
    after.map((m) => [m.id, m.sequence, m.created_at]),
    [
      [first.id, first.sequence, first.created_at],
      [second.id, second.sequence, second.created_at],
    ],
  );
  assert.equal(after[0].body, "Updated first body");
  assert.equal(after[0].edited, true);
  assert.ok(after[0].edited_at);

  // Empty body without attachments rejects.
  await assert.rejects(alice.editMessage("bob", first.id, "   "), AccessError);

  // Non-author cannot edit.
  await assert.rejects(
    bob.editMessage("alice", first.id, "Forged edit"),
    AccessError,
  );

  // Deleted message cannot be edited.
  await alice.deleteMessage("bob", first.id);
  await assert.rejects(
    alice.editMessage("bob", first.id, "Edit after delete"),
    AccessError,
  );

  // Blocked peer cannot edit their own message in the blocked dialog.
  await alice.connection("bob", "block", true);
  await assert.rejects(
    bob.editMessage("alice", second.id, "Edit while blocked"),
    AccessError,
  );
});

test("MVP 6.1 message deletion hides content, switches replies to deleted and preserves existing reports", async () => {
  const { repo, alice, bob } = await setup();
  const mod = new CityService(repo, { id: "mod", name: "Mod" }, ["mod"]);
  await mod.onboard("Mod", "shymkent", [], "ru");

  await alice.sendMessage("bob", "Evidence text to keep", "req-del-src");
  const src = (await bob.chat("alice")).messages[0];
  await bob.sendMessage("alice", "Reply quoting evidence", "req-del-reply", {
    replyToId: src.id,
  });

  // Report before deletion.
  const report = await bob.reportMessage(
    "alice",
    src.id,
    "spam",
    "Reported before delete",
  );
  assert.equal(report.duplicate, false);

  // Non-author cannot delete.
  await assert.rejects(bob.deleteMessage("alice", src.id), AccessError);

  // Soft-delete by author.
  const deletedResult = await alice.deleteMessage("bob", src.id);
  assert.deepEqual(deletedResult, { deletedFileIds: [] });
  // Repeated delete is idempotent.
  assert.deepEqual(await alice.deleteMessage("bob", src.id), {
    deletedFileIds: [],
  });

  // chat() projects tombstone + clears body/attachments + switches reply preview.
  const view = await bob.chat("alice");
  const tombstone = view.messages.find((m) => m.id === src.id)!;
  assert.equal(tombstone.deleted, true);
  assert.equal(tombstone.body, "");
  assert.deepEqual(tombstone.attachments, []);
  const replyView = view.messages.find((m) => m.body === "Reply quoting evidence")!;
  assert.deepEqual(replyView.replyTo, { status: "deleted" });

  // Existing report keeps its evidence_excerpt intact in moderationQueue().
  const queue = await mod.moderationQueue({ type: "message", status: "open" });
  const queued = queue.items.find((item) => item.id === report.id);
  assert.ok(queued);
  assert.equal(queued.evidence_excerpt, "Evidence text to keep");

  // New report against an already-deleted message throws AccessError.
  await assert.rejects(
    bob.reportMessage("alice", src.id, "harassment", "Late report"),
    AccessError,
  );
});

test("MVP 6.1 attachment validation, sanitization, upload lifecycle and authorization", async () => {
  const png = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const jpeg = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  const webp = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "blue" },
  })
    .webp()
    .toBuffer();
  const validPdf = Buffer.from(
    "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF",
    "utf8",
  );
  const validTxt = Buffer.from("Шымкент заметка", "utf8");

  // Valid formats pass.
  assert.equal(await validateAttachment(png, "image/png"), "image/png");
  assert.equal(await validateAttachment(jpeg, "image/jpeg"), "image/jpeg");
  assert.equal(await validateAttachment(webp, "image/webp"), "image/webp");
  assert.equal(
    await validateAttachment(validPdf, "application/pdf"),
    "application/pdf",
  );
  assert.equal(await validateAttachment(validTxt, "text/plain"), "text/plain");

  // Forged MIME, malformed PDF, binary NUL text, oversized buffer, unsupported MIME all reject.
  await assert.rejects(
    validateAttachment(png, "application/pdf"),
    AccessError,
  );
  await assert.rejects(
    validateAttachment(
      Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\nno-eof-marker", "utf8"),
      "application/pdf",
    ),
    AccessError,
  );
  await assert.rejects(
    validateAttachment(Buffer.from([0x41, 0x00, 0x42]), "text/plain"),
    AccessError,
  );
  await assert.rejects(
    validateAttachment(
      Buffer.alloc(maxAttachmentBytes + 1, 0x41),
      "text/plain",
    ),
    AccessError,
  );
  await assert.rejects(
    validateAttachment(Buffer.from("<svg/>"), "image/svg+xml"),
    AccessError,
  );

  // Filename sanitization strips traversal paths & control chars, rejects empty/dot names.
  assert.equal(sanitizeFileName("../../etc/passwd.txt"), "passwd.txt");
  assert.equal(sanitizeFileName("C:\\temp\\отчёт\u00001.pdf"), "отчёт_1.pdf");
  assert.throws(() => sanitizeFileName(""), AccessError);
  assert.throws(() => sanitizeFileName("   "), AccessError);
  assert.throws(() => sanitizeFileName(".."), AccessError);
  assert.throws(() => sanitizeFileName("/a/b/."), AccessError);
  assert.equal(sanitizeFileName("a".repeat(150) + ".pdf").length, 120);
  assert.equal(sanitizeFileName("a".repeat(150) + ".pdf").endsWith(".pdf"), true);

  // End-to-end attachment reservation -> ready -> attachment-only and text+attachment messages.
  const { repo, alice, bob } = await setup();
  const third = new CityService(repo, { id: "third", name: "Third" });
  await third.onboard("Third", "shymkent", [], "ru");

  const draft1 = "draft-att-only";
  await alice.reserveMessageAttachment("bob", "file-png-1", {
    draft_id: draft1,
    file_name: "../../photo.png",
    mime: "image/png",
    bytes: png.length,
    position: 0,
  });
  // Unpublished draft cannot be fetched by anyone.
  await assert.rejects(alice.attachmentForFile("file-png-1"), AccessError);
  await assert.rejects(bob.attachmentForFile("file-png-1"), AccessError);
  await assert.rejects(
    alice.sendMessage("bob", "", "req-att-unready", { draftId: draft1 }),
    AccessError,
  );
  await repo.update("message_attachments", "file-png-1", { ready: true });
  // Still unlinked to a sent message -> denied.
  await assert.rejects(bob.attachmentForFile("file-png-1"), AccessError);

  // Attachment-only message with empty text body succeeds.
  await alice.sendMessage("bob", "", "req-att-only", { draftId: draft1 });
  const attOnlyMsg = (await bob.chat("alice")).messages[0];
  assert.equal(attOnlyMsg.body, "");
  assert.equal(attOnlyMsg.attachments.length, 1);
  assert.equal(attOnlyMsg.attachments[0].fileName, "photo.png");
  assert.equal(attOnlyMsg.attachments[0].isImage, true);
  assert.equal(attOnlyMsg.attachments[0].url, "/api/messages/files/file-png-1");

  // Both participants can access; third party cannot.
  assert.equal((await alice.attachmentForFile("file-png-1")).file_name, "photo.png");
  assert.equal((await bob.attachmentForFile("file-png-1")).file_name, "photo.png");
  await assert.rejects(third.attachmentForFile("file-png-1"), AccessError);

  // Text + PDF attachment message.
  const draft2 = "draft-with-text";
  await alice.reserveMessageAttachment("bob", "file-pdf-2", {
    draft_id: draft2,
    file_name: "schedule.pdf",
    mime: "application/pdf",
    bytes: validPdf.length,
    position: 0,
  });
  await repo.update("message_attachments", "file-pdf-2", { ready: true });
  await alice.sendMessage("bob", "See attached schedule", "req-att-text", {
    draftId: draft2,
  });
  const pdfMsg = (await bob.chat("alice")).messages[1];
  assert.equal(pdfMsg.body, "See attached schedule");
  assert.equal(pdfMsg.attachments[0].isImage, false);
  assert.equal(pdfMsg.attachments[0].mime, "application/pdf");

  // Deleting message marks attachment not-ready and returns deletedFileIds, denying access.
  const deleted = await alice.deleteMessage("bob", attOnlyMsg.id);
  assert.deepEqual(deleted, { deletedFileIds: ["file-png-1"] });
  await assert.rejects(alice.attachmentForFile("file-png-1"), AccessError);
  await assert.rejects(bob.attachmentForFile("file-png-1"), AccessError);

  // Blocking peer denies remaining attachment access immediately.
  await bob.connection("alice", "block", true);
  await assert.rejects(alice.attachmentForFile("file-pdf-2"), AccessError);
  await assert.rejects(bob.attachmentForFile("file-pdf-2"), AccessError);
});

test("MVP 6.1 searchChat supports NFC RU/KK case-insensitive search, attachment names, excludes deleted and paginates", async () => {
  const { repo, alice, bob } = await setup();
  const third = new CityService(repo, { id: "third", name: "Third" });
  await third.onboard("Third", "shymkent", [], "ru");

  // 22 matching messages (RU + KK mixed case) + 1 deleted match + 1 attachment-filename match.
  for (let i = 1; i <= 22; i++) {
    const label =
      i % 2 === 0 ? `ШЫМКЕНТ КЕЗДЕСУ ${i}` : `Шымкент встреча ${i}`;
    await alice.sendMessage("bob", label, `req-search-${i}`);
  }
  await alice.sendMessage("bob", "Шымкент удалённое", "req-search-del");
  const deletedMsg = (await alice.chat("bob")).messages.find(
    (m) => m.body === "Шымкент удалённое",
  )!;
  await alice.deleteMessage("bob", deletedMsg.id);

  // Message whose body does NOT contain the query, but its attachment filename does.
  await alice.reserveMessageAttachment("bob", "file-search-txt", {
    draft_id: "draft-search-txt",
    file_name: "Қазақстан_Есеп.txt",
    mime: "text/plain",
    bytes: Buffer.byteLength("Заметка", "utf8"),
    position: 0,
  });
  await repo.update("message_attachments", "file-search-txt", { ready: true });
  await alice.sendMessage("bob", "Файл без ключа", "req-search-file", {
    draftId: "draft-search-txt",
  });

  // RU/KK case-insensitive NFC search with pagination (>20 results).
  const page1 = await bob.searchChat("alice", "  шымкент  ", 1);
  const page2 = await bob.searchChat("alice", "ШЫМКЕНТ", 2);
  assert.equal(page1.total, 22);
  assert.equal(page1.results.length, 20);
  assert.equal(page1.more, true);
  assert.equal(page2.total, 22);
  assert.equal(page2.results.length, 2);
  assert.equal(page2.more, false);
  assert.ok(
    [...page1.results, ...page2.results].every((r) => r.id !== deletedMsg.id),
  );
  // Ordered newest first (descending sequence).
  assert.ok(page1.results[0].sequence > page1.results[19].sequence);
  assert.ok(page1.results[19].sequence > page2.results[0].sequence);

  // Kazakh mixed-case filename search.
  const fileMatch = await bob.searchChat("alice", "қазақстан_есеп".normalize("NFD"), 1);
  assert.equal(fileMatch.total, 1);
  assert.equal(fileMatch.results[0].body, "Файл без ключа");
  assert.equal(fileMatch.results[0].attachmentCount, 1);

  // Zero matches returns clean empty state.
  const empty = await bob.searchChat("alice", "абракадабра_нет_такого", 1);
  assert.equal(empty.total, 0);
  assert.equal(empty.more, false);
  assert.deepEqual(empty.results, []);

  // Validation: empty / whitespace / >80 chars / bad page reject.
  await assert.rejects(bob.searchChat("alice", ""), AccessError);
  await assert.rejects(bob.searchChat("alice", "   "), AccessError);
  await assert.rejects(bob.searchChat("alice", "x".repeat(81)), AccessError);
  await assert.rejects(bob.searchChat("alice", "Шымкент", 0), AccessError);

  // Foreign peer / outsider cannot search another dialog; blocked peer denied.
  await repo.create("profiles", "outsider", {
    user_id: "outsider",
    display_name: "Outsider",
    city_id: "other",
    locale: "ru",
    onboarded: true,
  });
  await assert.rejects(bob.searchChat("outsider", "Шымкент"), AccessError);
  assert.equal((await third.searchChat("alice", "Шымкент")).total, 0);
  await bob.connection("alice", "block", true);
  await assert.rejects(alice.searchChat("bob", "Шымкент"), AccessError);
  await assert.rejects(bob.searchChat("alice", "Шымкент"), AccessError);
});

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const futureIso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

function eventPayload(overrides: Partial<Parameters<CityService["createEvent"]>[0]> = {}) {
  return {
    title: "Вечерний концерт у фонтана",
    description: "Живая музыка и акустический сет для жителей города.",
    category: "music",
    starts_at: futureIso(2 * HOUR_MS),
    ends_at: futureIso(4 * HOUR_MS),
    location: "пл. Аль-Фараби, 1",
    venue: "Центральный парк",
    capacity: null,
    ...overrides,
  };
}

test("MVP 6.2 event creation, editing, cancellation, categories and input validation", async () => {
  const { repo, alice } = await setup();

  // All 8 categories are accepted on create.
  const createdIds: string[] = [];
  for (const category of EVENT_CATEGORIES) {
    const created = await alice.createEvent(
      eventPayload({ title: `Event ${category}`, category }),
    );
    assert.equal(created.category, category);
    assert.equal(created.status, "scheduled");
    assert.equal(created.city_id, "shymkent");
    assert.equal(created.organizer_id, "alice");
    createdIds.push(created.id);
  }
  assert.equal(createdIds.length, 8);

  // Update works and persists changes.
  const targetId = createdIds[0];
  const updated = await alice.updateEvent(
    targetId,
    eventPayload({
      title: "Обновлённый забег",
      venue: "Дендропарк",
      capacity: 50,
    }),
  );
  assert.equal(updated.title, "Обновлённый забег");
  assert.equal(updated.venue, "Дендропарк");
  assert.equal(updated.capacity, 50);

  // Cancel is idempotent and prevents further edits.
  await alice.cancelEvent(targetId);
  await alice.cancelEvent(targetId);
  assert.equal((await repo.get("city_events", targetId))?.status, "cancelled");
  await assert.rejects(
    alice.updateEvent(targetId, eventPayload({ title: "Поздно менять" })),
    AccessError,
  );

  // Validation failures.
  for (const bad of [
    eventPayload({ title: "ab" }),
    eventPayload({ description: "short" }),
    eventPayload({ category: "invalid" }),
    eventPayload({ starts_at: futureIso(-3 * HOUR_MS), ends_at: futureIso(-1 * HOUR_MS) }),
    eventPayload({ starts_at: futureIso(5 * HOUR_MS), ends_at: futureIso(5 * HOUR_MS) }),
    eventPayload({ starts_at: futureIso(6 * HOUR_MS), ends_at: futureIso(4 * HOUR_MS) }),
    eventPayload({ starts_at: futureIso(1 * HOUR_MS), ends_at: futureIso(15 * DAY_MS) }),
    eventPayload({ capacity: 0 }),
    eventPayload({ capacity: -5 }),
    eventPayload({ capacity: 10001 }),
    eventPayload({ capacity: 1.5 }),
    eventPayload({ location: "a" }),
    eventPayload({ venue: "a" }),
    eventPayload({ cover_draft: "validDraft1234", cover_mime: undefined }),
    eventPayload({ cover_draft: undefined, cover_mime: "image/png" }),
    eventPayload({ cover_draft: "validDraft1234", cover_mime: "image/svg+xml" }),
  ]) {
    await assert.rejects(alice.createEvent(bad), (err: unknown) => {
      assert.ok(err instanceof AccessError);
      assert.equal(err.message, "Invalid input");
      return true;
    });
  }
});

test("MVP 6.2 RSVP idempotency, capacity enforcement, capacity floor and concurrent last-seat race", async () => {
  const { repo, alice, bob } = await setup();
  const carol = new CityService(repo, { id: "carol", name: "Carol" });
  await carol.onboard("Carol", "shymkent", [], "ru");

  const ev = await alice.createEvent(eventPayload({ capacity: 1 }));

  // Bob joins twice (idempotent), count stays 1/1.
  await bob.joinEvent(ev.id);
  await bob.joinEvent(ev.id);
  const afterBob = await alice.event(ev.id);
  assert.equal(afterBob.attendeeCount, 1);
  assert.equal(afterBob.isFull, true);

  // Carol cannot join when full.
  await assert.rejects(carol.joinEvent(ev.id), (err: unknown) => {
    assert.ok(err instanceof AccessError);
    assert.equal(err.message, "Event capacity reached");
    return true;
  });

  // Organizer can raise capacity to 2, then cannot lower back below current count (1 -> reject after Carol joins).
  await alice.updateEvent(ev.id, eventPayload({ capacity: 2 }));
  await carol.joinEvent(ev.id);
  assert.equal((await alice.event(ev.id)).attendeeCount, 2);
  await assert.rejects(
    alice.updateEvent(ev.id, eventPayload({ capacity: 1 })),
    (err: unknown) => {
      assert.ok(err instanceof AccessError);
      assert.equal(err.message, "Event capacity below attendee count");
      return true;
    },
  );

  // Leaving is idempotent and frees seats.
  await bob.leaveEvent(ev.id);
  await bob.leaveEvent(ev.id);
  await carol.leaveEvent(ev.id);
  assert.equal((await alice.event(ev.id)).attendeeCount, 0);

  // Concurrent last-seat HTTP 409 race with deterministic transaction barrier.
  const raceEvent = await alice.createEvent(eventPayload({ capacity: 1 }));
  let arrived = 0;
  let releaseBarrier!: () => void;
  const barrier = new Promise<void>((resolve) => {
    releaseBarrier = resolve;
  });
  const baseTransaction = repo.transaction.bind(repo);
  repo.transaction = async <T>(work: (txRepo: typeof repo) => Promise<T>): Promise<T> => {
    const baseline = JSON.stringify([...repo.rows]);
    const isolated = Object.create(Object.getPrototypeOf(repo)) as Memory;
    isolated.rows = structuredClone(repo.rows);
    const result = await work(isolated);
    arrived++;
    if (arrived === 2) releaseBarrier();
    await barrier;
    if (JSON.stringify([...repo.rows]) !== baseline) {
      const { BackendUnavailableError } = await import(
        "../src/lib/appwrite/provider-boundary"
      );
      throw new BackendUnavailableError(409);
    }
    repo.rows = isolated.rows;
    return result;
  };
  try {
    const outcomes = await Promise.allSettled([
      bob.joinEvent(raceEvent.id),
      carol.joinEvent(raceEvent.id),
    ]);
    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(rejected[0].status === "rejected");
    assert.ok(rejected[0].reason instanceof AccessError);
  } finally {
    repo.transaction = baseTransaction;
  }
  const finalAttendees = await repo.list("event_attendees", [
    { field: "event_id", value: raceEvent.id },
  ]);
  assert.equal(finalAttendees.length, 1);
});

test("MVP 6.2 events discovery supports tabs, category, date filters, NFC search, pagination and empty states", async () => {
  const { alice, bob } = await setup();

  // Create 22 upcoming events across categories, venues and dates.
  for (let i = 1; i <= 22; i++) {
    await alice.createEvent(
      eventPayload({
        title: i === 1 ? "ҚАЗАҚСТАН ФЕСТИВАЛІ" : `Шымкент митап ${i}`,
        description: i === 2 ? "Уникальное описание про керамику" : "Описание встречи для жителей",
        category: i <= 3 ? "music" : "community",
        venue: i === 3 ? "Дворец Туркестан" : "Парк Независимости",
        location: i === 4 ? "мкр. Нурсат, 15" : "ул. Байтурсынова, 10",
        starts_at: futureIso(i === 1 ? 1 * HOUR_MS : (i + 10) * DAY_MS),
        ends_at: futureIso(i === 1 ? 2 * HOUR_MS : (i + 10) * DAY_MS + 2 * HOUR_MS),
      }),
    );
  }

  // Upcoming page 1 & page 2 (20 + 2).
  const page1 = await bob.events({ tab: "upcoming", page: 1 });
  const page2 = await bob.events({ tab: "upcoming", page: 2 });
  assert.equal(page1.total, 22);
  assert.equal(page1.items.length, 20);
  assert.equal(page1.more, true);
  assert.equal(page2.total, 22);
  assert.equal(page2.items.length, 2);
  assert.equal(page2.more, false);

  // Category filter.
  const musicOnly = await bob.events({ category: "music" });
  assert.equal(musicOnly.total, 3);
  assert.ok(musicOnly.items.every((e) => e.category === "music"));

  // Date filter: today includes event 1 (+1h..+2h) or tomorrow edge; week/month check.
  const month = await bob.events({ date: "month" });
  assert.ok(month.total >= 1);
  assert.ok(month.total < 22); // events at +30..+32 days are beyond 31-day boundary depending on clock

  // Create a guaranteed "today" event inside current UTC+5 day? Just test event 1 appears in "week" & "month".
  const week = await bob.events({ date: "week" });
  assert.ok(week.items.some((e) => e.title === "ҚАЗАҚСТАН ФЕСТИВАЛІ"));

  // Case-insensitive NFC search across title, description, venue and location.
  assert.equal(
    (await bob.events({ q: "қазақстан фестивалі".normalize("NFD") })).total,
    1,
  );
  assert.equal((await bob.events({ q: "КЕРАМИКУ" })).total, 1);
  assert.equal((await bob.events({ q: "дворец туркестан" })).total, 1);
  assert.equal((await bob.events({ q: "нурсат" })).total, 1);

  // Empty state for nonexistent query.
  const empty = await bob.events({ q: "абракадабра_нет_событий" });
  assert.equal(empty.total, 0);
  assert.equal(empty.more, false);
  assert.deepEqual(empty.items, []);

  // Invalid query > 80 chars and bad category rejected.
  await assert.rejects(bob.events({ q: "я".repeat(81) }), AccessError);
  await assert.rejects(bob.events({ category: "bogus" }), AccessError);

  // Mine tab includes organized events (including cancelled) and joined events.
  const firstEvent = musicOnly.items[0];
  await bob.joinEvent(firstEvent.id);
  const bobMine = await bob.events({ tab: "mine" });
  assert.equal(bobMine.total, 1);
  assert.equal(bobMine.items[0].id, firstEvent.id);
  assert.equal(bobMine.items[0].joined, true);

  await alice.cancelEvent(firstEvent.id);
  const upcomingAfterCancel = await bob.events({ tab: "upcoming" });
  assert.equal(upcomingAfterCancel.total, 21);
  const aliceMine = await alice.events({ tab: "mine" });
  assert.equal(aliceMine.total, 22);
  assert.ok(
    aliceMine.items.some(
      (e) => e.id === firstEvent.id && e.status === "cancelled" && e.isOrganizer,
    ),
  );
  const bobMineAfterCancel = await bob.events({ tab: "mine" });
  assert.ok(
    bobMineAfterCancel.items.some(
      (e) => e.id === firstEvent.id && e.status === "cancelled",
    ),
  );
});

test("MVP 6.2 notifications, organizer-only access, cross-city isolation, block privacy and cover ownership", async () => {
  const { repo, alice, bob } = await setup();
  const outsider = new CityService(repo, { id: "outsider", name: "Outsider" });
  await repo.create("profiles", "outsider", {
    user_id: "outsider",
    display_name: "Outsider",
    city_id: "other",
    locale: "ru",
    onboarded: true,
  });

  const draft = "draftcover123456";
  const ev = await alice.createEvent(
    eventPayload({
      cover_draft: draft,
      cover_mime: "image/png",
    }),
  );
  assert.equal(ev.cover_file_id, eventCoverFileId("alice", draft));
  assert.notEqual(ev.cover_file_id, eventCoverFileId("bob", draft));
  assert.equal((await bob.eventCover(ev.id)).fileId, eventCoverFileId("alice", draft));

  // Non-organizer cannot edit or cancel.
  await assert.rejects(bob.updateEvent(ev.id, eventPayload({ title: "Hijack" })), AccessError);
  await assert.rejects(bob.cancelEvent(ev.id), AccessError);

  // Cross-city resident cannot view, join, edit, cancel, or read cover.
  await assert.rejects(outsider.event(ev.id), AccessError);
  await assert.rejects(outsider.joinEvent(ev.id), AccessError);
  await assert.rejects(outsider.updateEvent(ev.id, eventPayload()), AccessError);
  await assert.rejects(outsider.cancelEvent(ev.id), AccessError);
  await assert.rejects(outsider.eventCover(ev.id), AccessError);

  // Bob joins; update & cancel notify Bob (and NOT organizer Alice).
  await bob.joinEvent(ev.id);
  await alice.updateEvent(ev.id, eventPayload({ title: "Новое название события" }));
  const afterUpdate = await bob.notifications();
  assert.equal(afterUpdate.filter((n) => n.kind === "event_updated" && n.post_id === ev.id).length, 1);
  assert.equal((await alice.notifications()).filter((n) => n.kind === "event_updated").length, 0);

  await alice.cancelEvent(ev.id);
  const afterCancel = await bob.notifications();
  assert.equal(afterCancel.filter((n) => n.kind === "event_cancelled" && n.post_id === ev.id).length, 1);
  assert.equal((await alice.notifications()).filter((n) => n.kind === "event_cancelled").length, 0);

  // Hidden event suppresses event notifications in notifications().
  await repo.update("city_events", ev.id, { status: "hidden" });
  const afterHidden = await bob.notifications();
  assert.equal(
    afterHidden.filter(
      (n) => n.kind === "event_updated" || n.kind === "event_cancelled",
    ).length,
    0,
  );

  // Blocked organizer is hidden from upcoming & detail view, while existing attendee can still leave.
  const ev2 = await alice.createEvent(eventPayload({ title: "Закрытое событие" }));
  await bob.joinEvent(ev2.id);
  await alice.connection("bob", "block", true);
  assert.equal((await bob.events({ tab: "upcoming" })).items.some((e) => e.id === ev2.id), false);
  await assert.rejects(bob.event(ev2.id), AccessError);
  await bob.leaveEvent(ev2.id);
  assert.equal(
    (await repo.list("event_attendees", [{ field: "event_id", value: ev2.id }])).length,
    0,
  );
});
