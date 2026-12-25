/** Shared server-domain tests; in-memory repository, NOT hosted Appwrite evidence. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Memory, setup } from "./test-support/memory";
import { CityService } from "../src/lib/appwrite/service";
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
