import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  allowedIsolatedEndpoint,
  definitions,
  isolatedDatabase,
  isolatedMessageBucketDefinition,
  isolatedProject,
  planIsolatedBootstrap,
  seedRows,
  verifyMessageBucket,
  type BootstrapSnapshot,
} from "../src/lib/migrations/isolated-bootstrap";
import {
  fields,
  tables,
  tablesForProject,
  type TableMetadata,
} from "../src/lib/appwrite/schema";
import { mediaBucket, maxImageBytes } from "../src/lib/appwrite/media-limits";
import {
  allowedAttachmentExtensions,
  maxAttachmentBytes,
  messageBucket,
} from "../src/lib/appwrite/message-files";
function tableMeta(table: (typeof tables)[number]): TableMetadata {
  const definition = definitions[table];
  return {
    $id: table,
    enabled: true,
    rowSecurity: false,
    $permissions: ["cities", "communities"].includes(table)
      ? ['read("any")']
      : [],
    columns: definition.columns.map((c) => ({
      ...c,
      status: "available",
      array: false,
      default: null,
    })),
    indexes: definition.indexes.map((i) => ({
      key: i.key,
      type: i.type,
      columns: i.attributes,
      status: "available",
    })),
  };
}
function complete(): BootstrapSnapshot {
  return {
    database: { $id: isolatedDatabase, enabled: true },
    tables: tables.map(tableMeta),
    bucket: {
      $id: mediaBucket,
      enabled: true,
      fileSecurity: true,
      $permissions: [],
      maximumFileSize: maxImageBytes,
      allowedFileExtensions: ["jpg", "png", "webp"],
      antivirus: true,
      stripMetadata: true,
    },
    messageBucket: {
      $id: messageBucket,
      enabled: true,
      fileSecurity: true,
      $permissions: [],
      maximumFileSize: maxAttachmentBytes,
      allowedFileExtensions: [...allowedAttachmentExtensions],
      antivirus: true,
      stripMetadata: true,
    },
    rows: Object.fromEntries(
      seedRows.map((seed) => [seed.table + ":" + seed.id, { ...seed.data }]),
    ),
  };
}
test("empty isolated project plans database, 22 tables, buckets and deterministic seeds", () => {
  const operations = planIsolatedBootstrap({ tables: [], rows: {} });
  assert.equal(
    operations.filter((x) => x.startsWith("create-table:")).length,
    22,
  );
  assert.equal(operations.filter((x) => x.startsWith("create-row:")).length, 8);
  assert.ok(operations.includes("create-database:" + isolatedDatabase));
  assert.ok(operations.includes("create-bucket:" + mediaBucket));
  assert.ok(operations.includes("create-bucket:" + messageBucket));
  assert.deepEqual(planIsolatedBootstrap(complete()), []);
  assert.equal(Object.keys(fields).length, 22);
  assert.equal(tablesForProject(true).length, 22);
  const sharedTables = tablesForProject(false);
  assert.equal(sharedTables.length, 13);
  for (const isolatedOnly of [
    "friendships",
    "dialogs",
    "messages",
    "message_attachments",
    "user_preferences",
    "message_reports",
    "moderation_decisions",
    "city_events",
    "event_attendees",
  ]) {
    assert.equal(sharedTables.includes(isolatedOnly as (typeof tables)[number]), false);
  }
  assert.equal(isolatedProject, "6ab4b121002386b3d769");
});
test("MVP 6.2 dry-run delta from a 20-table MVP 6.1 snapshot plans city_events and event_attendees", () => {
  const snapshot = complete();
  const mvp62Tables = ["city_events", "event_attendees"];
  const added = snapshot.tables.filter((table) =>
    mvp62Tables.includes(table.$id),
  );
  assert.equal(added.length, 2);
  snapshot.tables = snapshot.tables.filter(
    (table) => !mvp62Tables.includes(table.$id),
  );
  assert.equal(snapshot.tables.length, 20);
  assert.ok(snapshot.messageBucket);
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-table:city_events",
    "create-table:event_attendees",
  ]);
  snapshot.tables.push(...added);
  assert.deepEqual(planIsolatedBootstrap(snapshot), []);

  for (const tableId of mvp62Tables) {
    const table = snapshot.tables.find((t) => t.$id === tableId)!;
    const savedPermissions = table.$permissions;
    table.$permissions = ['read("users")'];
    assert.throws(
      () => planIsolatedBootstrap(snapshot),
      /Unsafe table policy/,
    );
    table.$permissions = savedPermissions;

    const savedIndexes = table.indexes;
    table.indexes = savedIndexes!.slice(0, -1);
    assert.throws(
      () => planIsolatedBootstrap(snapshot),
      /Required index missing/,
    );
    table.indexes = savedIndexes;
  }
  assert.deepEqual(planIsolatedBootstrap(snapshot), []);
});
test("MVP 6.1 dry-run delta from a 19-table MVP 6.0 snapshot plans columns, attachment table and message bucket", () => {
  const snapshot = complete();
  const mvp62Tables = ["city_events", "event_attendees"];
  snapshot.tables = snapshot.tables.filter(
    (table) => !mvp62Tables.includes(table.$id),
  );
  const attachmentTable = snapshot.tables.find(
    (table) => table.$id === "message_attachments",
  )!;
  const savedBucket = snapshot.messageBucket!;
  const messagesTable = snapshot.tables.find(
    (table) => table.$id === "messages",
  )!;
  const savedColumns = messagesTable.columns;
  messagesTable.columns = savedColumns.filter((c) =>
    ["dialog_id", "sender_id", "sequence", "body"].includes(c.key),
  );
  assert.deepEqual(
    messagesTable.columns.map((c) => c.key),
    ["dialog_id", "sender_id", "sequence", "body"],
  );
  snapshot.tables = snapshot.tables.filter((table) => table !== attachmentTable);
  delete snapshot.messageBucket;
  assert.equal(snapshot.tables.length, 19);
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-column:messages.reply_to_id",
    "create-column:messages.edited_at",
    "create-column:messages.deleted_at",
    "create-table:message_attachments",
    "create-table:city_events",
    "create-table:event_attendees",
    "create-bucket:your-city-message-files",
  ]);
  messagesTable.columns = savedColumns;
  snapshot.tables.push(attachmentTable);
  snapshot.messageBucket = savedBucket;
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-table:city_events",
    "create-table:event_attendees",
  ]);

  attachmentTable.$permissions = ['read("users")'];
  assert.throws(() => planIsolatedBootstrap(snapshot), /Unsafe table policy/);
  attachmentTable.$permissions = [];
  attachmentTable.indexes!.pop();
  assert.throws(
    () => planIsolatedBootstrap(snapshot),
    /Required index missing/,
  );
});
test("verifyMessageBucket rejects unsafe permissions, wrong extensions or disabled protections", () => {
  const valid = {
    $id: isolatedMessageBucketDefinition.bucketId,
    enabled: isolatedMessageBucketDefinition.enabled,
    fileSecurity: isolatedMessageBucketDefinition.fileSecurity,
    $permissions: [...isolatedMessageBucketDefinition.permissions],
    maximumFileSize: isolatedMessageBucketDefinition.maximumFileSize,
    allowedFileExtensions: [
      ...isolatedMessageBucketDefinition.allowedFileExtensions,
    ],
    antivirus: isolatedMessageBucketDefinition.antivirus,
    stripMetadata: isolatedMessageBucketDefinition.stripMetadata,
  };
  assert.doesNotThrow(() => verifyMessageBucket(valid));
  for (const invalid of [
    { $id: "wrong-bucket" },
    { enabled: false },
    { fileSecurity: false },
    { $permissions: ['read("any")'] },
    { maximumFileSize: maxAttachmentBytes + 1 },
    { allowedFileExtensions: ["jpg", "png", "webp"] },
    { allowedFileExtensions: ["jpg", "png", "webp", "pdf", "txt", "svg"] },
    { antivirus: false },
    { stripMetadata: false },
  ]) {
    assert.throws(
      () => verifyMessageBucket({ ...valid, ...invalid }),
      /Unsafe message attachment bucket configuration/,
    );
  }
});
test("MVP 6.0 dry-run delta from a 17-table lab plans exactly 3 tables", () => {
  const snapshot = complete();
  const laterTables = ["city_events", "event_attendees"];
  snapshot.tables = snapshot.tables.filter(
    (table) => !laterTables.includes(table.$id),
  );
  const mvp6Tables = [
    "user_preferences",
    "message_reports",
    "moderation_decisions",
  ];
  const added = snapshot.tables.filter((table) =>
    mvp6Tables.includes(table.$id),
  );
  assert.equal(added.length, 3);
  snapshot.tables = snapshot.tables.filter(
    (table) => !mvp6Tables.includes(table.$id),
  );
  assert.equal(snapshot.tables.length, 17);
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-table:user_preferences",
    "create-table:message_reports",
    "create-table:moderation_decisions",
    "create-table:city_events",
    "create-table:event_attendees",
  ]);
  snapshot.tables.push(...added);
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-table:city_events",
    "create-table:event_attendees",
  ]);

  const messageReports = snapshot.tables.find(
    (table) => table.$id === "message_reports",
  )!;
  messageReports.$permissions = ['read("users")'];
  assert.throws(() => planIsolatedBootstrap(snapshot), /Unsafe table policy/);
  messageReports.$permissions = [];
  messageReports.indexes!.pop();
  assert.throws(
    () => planIsolatedBootstrap(snapshot),
    /Required index missing/,
  );
});
test("MVP 5.5 adds only the private friendships table to the provisioned lab", () => {
  const snapshot = complete();
  const friendships = snapshot.tables.find(
    (table) => table.$id === "friendships",
  )!;
  snapshot.tables = snapshot.tables.filter((table) => table !== friendships);
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-table:friendships",
  ]);

  snapshot.tables.push(friendships);
  assert.deepEqual(planIsolatedBootstrap(snapshot), []);
  friendships.$permissions = ['read("users")'];
  assert.throws(() => planIsolatedBootstrap(snapshot), /Unsafe table policy/);
  friendships.$permissions = [];
  friendships.indexes!.pop();
  assert.throws(
    () => planIsolatedBootstrap(snapshot),
    /Required index missing/,
  );
});
test("partial bootstrap resumes and never rewrites existing rows", () => {
  const snapshot = complete();
  snapshot.tables.pop();
  delete snapshot.rows["communities:events"];
  const operations = planIsolatedBootstrap(snapshot);
  assert.deepEqual(operations, [
    "create-table:post_media",
    "create-row:communities:events",
  ]);
});
test("bootstrap rejects unsafe policy, drift, incomplete index and bad seed", () => {
  const snapshot = complete();
  const cities = snapshot.tables.find((t) => t.$id === "cities")!;
  cities.$permissions = [];
  assert.throws(() => planIsolatedBootstrap(snapshot));
  cities.$permissions = ['read("any")'];
  const posts = snapshot.tables.find((t) => t.$id === "posts")!;
  posts.indexes = [];
  assert.throws(() => planIsolatedBootstrap(snapshot));
  posts.indexes = tableMeta("posts").indexes;
  snapshot.rows["cities:shymkent"]!.name_ru = "Unexpected";
  assert.throws(() => planIsolatedBootstrap(snapshot));
});
test("only pinned cloud or explicit loopback self-hosted endpoint is allowed", () => {
  assert.equal(
    allowedIsolatedEndpoint("https://fra.cloud.appwrite.io/v1", false),
    true,
  );
  assert.equal(
    allowedIsolatedEndpoint("http://127.0.0.1:54321/v1", true),
    true,
  );
  for (const endpoint of [
    "https://other.example/v1",
    "http://127.0.0.1:54321/v1",
    "http://localhost:54321/v1",
    "http://127.0.0.1:54321/v1?token=x",
  ])
    assert.equal(allowedIsolatedEndpoint(endpoint, false), false);
});
test("bootstrap CLI refuses shared and obsolete projects before any provider request", () => {
  for (const project of ["your-city", "your-city-mvp51-lab"]) {
    const run = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/isolated-bootstrap.ts",
        "--apply",
        "--isolated",
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: {
          ...process.env,
          APPWRITE_MIGRATION_PROJECT_ID: project,
          APPWRITE_MIGRATION_API_KEY: "synthetic-only",
        },
      },
    );
    assert.equal(run.status, 2);
    assert.match(run.stderr, /blocked-or-failed/);
    assert.doesNotMatch(run.stderr, /synthetic-only/);
  }
});

test("MVP 5.6 plans only the two private messaging tables on a prepared lab", () => {
  const snapshot = complete();
  const additional = snapshot.tables.filter(({ $id }) =>
    ["dialogs", "messages"].includes($id),
  );
  snapshot.tables = snapshot.tables.filter(
    (table) => !additional.includes(table),
  );
  assert.deepEqual(planIsolatedBootstrap(snapshot), [
    "create-table:dialogs",
    "create-table:messages",
  ]);
  snapshot.tables.push(...additional);
  assert.deepEqual(planIsolatedBootstrap(snapshot), []);
  additional[1].$permissions = ['read("users")'];
  assert.throws(() => planIsolatedBootstrap(snapshot), /Unsafe table policy/);
});

test("MVP 6.2.1 dry-run from 16-table hosted MVP 5.9 snapshot emits exact 10 additive operations via planner and CLI", () => {
  const snapshot = complete();
  const addedSinceMvp59 = [
    "message_attachments",
    "user_preferences",
    "message_reports",
    "moderation_decisions",
    "city_events",
    "event_attendees",
  ];
  snapshot.tables = snapshot.tables.filter(
    (table) => !addedSinceMvp59.includes(table.$id),
  );
  const messagesTable = snapshot.tables.find(
    (table) => table.$id === "messages",
  )!;
  messagesTable.columns = messagesTable.columns.filter((c) =>
    ["dialog_id", "sender_id", "sequence", "body"].includes(c.key),
  );
  delete snapshot.messageBucket;
  assert.equal(snapshot.tables.length, 16);
  assert.deepEqual(
    messagesTable.columns.map((c) => c.key),
    ["dialog_id", "sender_id", "sequence", "body"],
  );

  const expected = [
    "create-column:messages.reply_to_id",
    "create-column:messages.edited_at",
    "create-column:messages.deleted_at",
    "create-table:message_attachments",
    "create-table:user_preferences",
    "create-table:message_reports",
    "create-table:moderation_decisions",
    "create-table:city_events",
    "create-table:event_attendees",
    "create-bucket:your-city-message-files",
  ];
  assert.deepEqual(planIsolatedBootstrap(snapshot), expected);

  const dir = mkdtempSync(join(tmpdir(), "yc-mvp621-dryrun-"));
  const file = join(dir, "mvp59-16table.json");
  try {
    writeFileSync(file, JSON.stringify(snapshot), "utf8");
    const run = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/isolated-bootstrap.ts", "--snapshot", file],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: {
          ...process.env,
          APPWRITE_MIGRATION_PROJECT_ID: isolatedProject,
        },
      },
    );
    assert.equal(run.status, 0, run.stderr);
    const parsed = JSON.parse(run.stdout) as {
      status: string;
      project: string;
      operations: string[];
      networkRequests: number;
    };
    assert.equal(parsed.status, "dry-run");
    assert.equal(parsed.project, isolatedProject);
    assert.equal(parsed.networkRequests, 0);
    assert.deepEqual(parsed.operations, expected);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("isolated bootstrap CLI runner supports messageBucket and additive create-column operations", () => {
  const source = readFileSync("scripts/isolated-bootstrap.ts", "utf8");
  assert.match(source, /isolatedMessageBucketDefinition/);
  assert.match(source, /verifyMessageBucket/);
  assert.match(source, /create-column:/);
  assert.match(source, /createStringColumn/);
  assert.match(source, /createIntegerColumn/);
  assert.match(source, /createBooleanColumn/);
});
