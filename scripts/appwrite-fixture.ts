/** Loopback SDK contract fixture. No live Appwrite resources are touched. */
import { postMigrationSchema } from "./test-support/post-migration-schema";
import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import {
  fields,
  tables,
  uniqueFields,
  type TableMetadata,
} from "../src/lib/appwrite/schema";
import { membershipId } from "../src/lib/appwrite/service";
type Raw = Record<string, unknown> & {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  $permissions: string[];
};
// Exercise the same required catalog extras at the real SDK/runtime boundary.
const legacyColumns = new Map(
  postMigrationSchema()
    .tables.filter((t) => ["cities", "communities"].includes(t.$id))
    .map((t) => [
      t.$id,
      t.columns.filter(
        (c) =>
          !Object.keys(fields[t.$id as keyof typeof fields]).includes(c.key),
      ),
    ]),
);
const database = "your_city_db",
  now = () => new Date().toISOString();
const rows = new Map<string, Raw>();
const mediaFiles = new Map<string, Buffer>();
const users = new Map<
  string,
  { $id: string; name: string; email: string; emailVerification: boolean }
>();
const sessions = new Map<string, string>();
const transactions = new Map<string, Map<string, Raw>>();
const transactionVersions = new Map<string, number>();
let revision = 0;
function row(
  table: string,
  id: string,
  data: Record<string, unknown>,
  target = rows,
) {
  const r = {
    $id: id,
    $createdAt: now(),
    $updatedAt: now(),
    $permissions: [],
    ...data,
  };
  target.set(table + ":" + id, r);
  if (target === rows) revision++;
  return r;
}
row("cities", "shymkent", {
  name_kk: "Шымкент",
  name_ru: "Шымкент",
  name: "Шымкент",
  slug: "shymkent",
  country_code: "KZ",
  enabled: true,
});
for (const [id, kk, ru] of [
  ["drivers", "Көлік жүргізушілері", "Автолюбители"],
  ["discounts", "Жеңілдіктер", "Скидки"],
  ["city-news", "Қала өмірі", "Новости города"],
  ["students", "Студенттер", "Студенты"],
  ["neighborhoods", "Көршілер", "Соседи"],
  ["events", "Іс-шаралар", "События"],
  ["marketplace", "Маркет", "Маркет"],
])
  row("communities", id, {
    city_id: "shymkent",
    name_kk: kk,
    name_ru: ru,
    name: ru,
    slug: id,
    category: "city",
  });
const verificationTokens = new Map<string, string>();
function createUser(email: string, name = "Test Resident", onboarded = true) {
  const id = createHash("sha256").update(email).digest("hex").slice(0, 32);
  const u = { $id: id, email, name, emailVerification: onboarded };
  users.set(id, u);
  if (onboarded) {
    row("profiles", id, {
      user_id: id,
      display_name: name,
      city_id: "shymkent",
      locale: "kk",
      onboarded: true,
    });
    row("community_memberships", membershipId(id, "events"), {
      user_id: id,
      community_id: "events",
    });
  }
  return u;
}
function metadata(table: string): TableMetadata {
  return {
    $id: table,
    enabled: true,
    rowSecurity: false,
    $permissions: ["cities", "communities"].includes(table)
      ? ['read("any")']
      : [],
    columns: [
      ...Object.keys(fields[table as keyof typeof fields]).map((key) => ({
        key,
        type: ["onboarded", "is_read", "ready"].includes(key)
          ? "boolean"
          : ["position", "bytes"].includes(key)
            ? "integer"
            : "string",
        status: "available",
        required:
          !(table === "profiles" && key === "social_version") &&
          !(table === "comments" && key === "parent_id") &&
          !(table === "reports" && key === "comment_id") &&
          !(
            table === "notifications" && ["post_id", "comment_id"].includes(key)
          ),
        size: 10000,
      })),
      ...(legacyColumns.get(table) ?? []),
    ],
    indexes: [
      ...(uniqueFields[table as keyof typeof fields]
        ? [
            {
              key: "unique_pair",
              type: "unique",
              columns: uniqueFields[table as keyof typeof fields]!,
              status: "available",
            },
          ]
        : []),
      ...(table === "post_reposts"
        ? [["user_id"], ["post_id"]]
        : table === "post_media"
          ? [["post_id"], ["post_id", "position"]]
          : []
      ).map((columns, i) => ({
        key: `required_${i}`,
        type: "key",
        columns,
        status: "available",
      })),
    ],
  };
}
createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:54321");
  const rawBytes = Buffer.concat((await Array.fromAsync(req)) as Buffer[]);
  const raw = rawBytes.toString();
  if (
    url.pathname === "/v1/storage/buckets/your-city-post-media" &&
    req.method === "GET"
  ) {
    if (req.headers["x-appwrite-key"] !== "test-server-key") {
      res.writeHead(401);
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        $id: "your-city-post-media",
        enabled: true,
        fileSecurity: true,
        $permissions: [],
        maximumFileSize: 5 * 1024 * 1024,
        allowedFileExtensions: ["jpg", "png", "webp"],
        antivirus: true,
        stripMetadata: true,
      }),
    );
    return;
  }
  const mediaPath = url.pathname.match(
    /^\/v1\/storage\/buckets\/your-city-post-media\/files(?:\/([a-zA-Z0-9._-]+)(?:\/(view))?)?$/,
  );
  if (mediaPath) {
    if (req.headers["x-appwrite-key"] !== "test-server-key") {
      res.writeHead(401);
      res.end();
      return;
    }
    const fileId = mediaPath[1];
    if (req.method === "POST") {
      const form = await new Request(url, {
        method: "POST",
        headers: req.headers as HeadersInit,
        body: rawBytes,
      }).formData();
      const id = String(form.get("fileId"));
      const file = form.get("file");
      if (!(file instanceof File)) {
        res.writeHead(400);
        res.end();
        return;
      }
      const chunk = Buffer.from(await file.arrayBuffer());
      const current = mediaFiles.get(id) ?? Buffer.alloc(0);
      mediaFiles.set(id, Buffer.concat([current, chunk]));
      const total = Number(
        String(req.headers["content-range"] ?? "").split("/")[1],
      );
      res.writeHead(201, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          $id: id,
          chunksUploaded: mediaFiles.get(id)!.length >= total ? 2 : 1,
          chunksTotal: mediaFiles.get(id)!.length >= total ? 2 : 2,
        }),
      );
      return;
    }
    if (
      req.method === "GET" &&
      mediaPath[2] === "view" &&
      fileId &&
      mediaFiles.has(fileId)
    ) {
      res.writeHead(200, { "content-type": "application/octet-stream" });
      res.end(mediaFiles.get(fileId));
      return;
    }
    if (req.method === "DELETE" && fileId) {
      mediaFiles.delete(fileId);
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
    return;
  }
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(raw || "{}");
  } catch {}
  const send = (code: number, data: unknown) => {
    // A 204 has no entity. Advertising JSON here makes SDK 31 parse an empty body.
    if (code === 204) {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  };
  const fail = (code: number) =>
    send(code, {
      code,
      message: "Fixture rejected request",
      type: code === 401 ? "user_unauthorized" : "general_error",
    });
  if (url.pathname === "/health") return send(200, { fixture: true });
  const path = url.pathname.replace(/^\/v1/, "");
  if (path === "/account" && req.method === "POST") {
    if ([...users.values()].some((u) => u.email === body.email))
      return fail(409);
    const u = createUser(String(body.email), String(body.name), false);
    return send(201, u);
  }
  if (path === "/account/sessions/email") {
    if (body.password !== "Test-password-123!") return fail(401);
    let u = [...users.values()].find((u) => u.email === body.email);
    u ??= createUser(String(body.email));
    const secret = randomUUID();
    sessions.set(secret, u.$id);
    return send(201, {
      $id: randomUUID(),
      userId: u.$id,
      secret,
      expire: new Date(Date.now() + 86400000).toISOString(),
      current: true,
    });
  }
  if (path === "/account" && req.method === "GET") {
    const uid = sessions.get(String(req.headers["x-appwrite-session"]));
    return uid ? send(200, users.get(uid)) : fail(401);
  }
  if (path === "/account/sessions/current" && req.method === "DELETE") {
    sessions.delete(String(req.headers["x-appwrite-session"]));
    return send(204, null);
  }
  if (path === "/account/verifications/email") {
    if (req.method === "PUT") {
      const user = users.get(String(body.userId));
      if (
        !user ||
        verificationTokens.get(user.$id) !== body.secret ||
        !body.secret
      )
        return fail(401);
      verificationTokens.delete(user.$id);
      user.emailVerification = true;
      return send(200, {});
    }
    const uid = sessions.get(String(req.headers["x-appwrite-session"]));
    if (!uid) return fail(401);
    const callback = new URL(String(body.url));
    if (
      callback.origin !== "http://127.0.0.1:3100" ||
      callback.pathname !== "/auth/confirm"
    )
      return fail(400);
    verificationTokens.set(
      uid,
      createHash("sha256")
        .update("fixture-email:" + uid)
        .digest("hex"),
    );
    return send(201, {});
  }
  if (req.headers["x-appwrite-key"] !== "test-server-key") return fail(401);
  if (path === "/tablesdb/transactions" && req.method === "POST") {
    const id = randomUUID();
    transactions.set(id, structuredClone(rows));
    transactionVersions.set(id, revision);
    return send(201, { $id: id });
  }
  const tx = path.match(/^\/tablesdb\/transactions\/([^/]+)$/);
  if (tx) {
    const state = transactions.get(tx[1]);
    if (!state) return fail(404);
    if (body.commit) {
      if (transactionVersions.get(tx[1]) !== revision) {
        transactions.delete(tx[1]);
        transactionVersions.delete(tx[1]);
        return fail(409);
      }
      rows.clear();
      for (const [key, value] of state) rows.set(key, value);
      revision++;
    }
    transactions.delete(tx[1]);
    transactionVersions.delete(tx[1]);
    return send(200, { $id: tx[1] });
  }
  const match = path.match(
    /^\/tablesdb\/([^/]+)\/tables\/([^/]+)(?:\/rows(?:\/([^/]+))?)?$/,
  );
  if (
    !match ||
    match[1] !== database ||
    !tables.includes(match[2] as (typeof tables)[number])
  )
    return fail(404);
  const table = match[2],
    id = match[3];
  if (!path.includes("/rows")) return send(200, metadata(table));
  const transactionId = String(
    body.transactionId ?? url.searchParams.get("transactionId") ?? "",
  );
  const target = transactions.get(transactionId) || rows;
  if (id) {
    const existing = target.get(table + ":" + id);
    if (!existing) return fail(404);
    if (req.method === "DELETE") {
      target.delete(table + ":" + id);
      if (target === rows) revision++;
      return send(204, null);
    }
    if (req.method === "PATCH")
      return send(
        200,
        row(
          table,
          id,
          { ...existing, ...(body.data as object), $updatedAt: now() },
          target,
        ),
      );
    return send(200, existing);
  }
  if (req.method === "POST") {
    const rowId = String(body.rowId);
    if (target.has(table + ":" + rowId)) return fail(409);
    const unique = uniqueFields[table as keyof typeof fields];
    if (
      unique &&
      [...target.entries()].some(
        ([key, r]) =>
          key.startsWith(table + ":") &&
          unique.every(
            (f) => r[f] === (body.data as Record<string, unknown>)[f],
          ),
      )
    )
      return fail(409);
    return send(
      201,
      row(table, rowId, body.data as Record<string, unknown>, target),
    );
  }
  const queries = Array.from(url.searchParams.entries())
    .filter(([key]) => /^queries(?:\[\d*\])?$/.test(key))
    .map(([, value]) => value)
    .map(
      (q) =>
        JSON.parse(q) as {
          method: string;
          attribute: string;
          values: unknown[];
        },
    );
  let result = [...target.entries()]
    .filter(([key]) => key.startsWith(table + ":"))
    .map(([, value]) => value);
  for (const q of queries)
    if (q.method === "equal")
      result = result.filter((r) => q.values.includes(r[q.attribute]));
  if (queries.some((q) => q.method === "orderDesc"))
    result = result.sort(
      (a, b) =>
        String(b.$createdAt).localeCompare(a.$createdAt) ||
        b.$id.localeCompare(a.$id),
    );
  else if (queries.some((q) => q.method === "orderAsc"))
    result = result.sort((a, b) => a.$id.localeCompare(b.$id));
  const total = result.length,
    offset = Number(queries.find((q) => q.method === "offset")?.values[0] ?? 0),
    limit = Number(queries.find((q) => q.method === "limit")?.values[0] ?? 25);
  return send(200, { total, rows: result.slice(offset, offset + limit) });
}).listen(54321, "127.0.0.1");
