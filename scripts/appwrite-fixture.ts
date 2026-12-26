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
import { isolatedProjectId } from "../src/lib/appwrite/config";
import { definitions } from "../src/lib/migrations/isolated-bootstrap";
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
const updatedPasswords = new Map<string, string>();
const recoveryMail = new Map<
  string,
  { callback: string; secret: string; expires: number }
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
function metadata(table: (typeof tables)[number]): TableMetadata {
  const definition = definitions[table];
  return {
    $id: table,
    enabled: true,
    rowSecurity: false,
    $permissions: ["cities", "communities"].includes(table)
      ? ['read("any")']
      : [],
    columns: [
      ...definition.columns.map((column) => ({
        ...column,
        status: "available",
        array: false,
        default: null,
      })),
      ...(legacyColumns.get(table) ?? []).filter(
        (column) => !definition.columns.some(({ key }) => key === column.key),
      ),
    ],
    indexes: definition.indexes.map(({ key, type, attributes }) => ({
      key,
      type,
      columns: attributes,
      status: "available",
    })),
  };
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:54321");
  let rawBytes: Buffer<ArrayBuffer>;
  try {
    rawBytes = Buffer.concat((await Array.fromAsync(req)) as Buffer[]);
  } catch (error) {
    // A disconnected client has no response channel. Discard its partial body.
    if (req.destroyed && !req.complete) return;
    throw error;
  }
  const raw = rawBytes.toString();
  const bucketPath = url.pathname.match(
    /^\/v1\/storage\/buckets\/(your-city-post-media|your-city-message-files)$/,
  );
  if (bucketPath && req.method === "GET") {
    if (req.headers["x-appwrite-key"] !== "test-server-key") {
      res.writeHead(401);
      res.end();
      return;
    }
    const bucketId = bucketPath[1];
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        $id: bucketId,
        enabled: true,
        fileSecurity: true,
        $permissions: [],
        maximumFileSize: 5 * 1024 * 1024,
        allowedFileExtensions:
          bucketId === "your-city-message-files"
            ? ["jpg", "png", "webp", "pdf", "txt"]
            : ["jpg", "png", "webp"],
        antivirus: true,
        stripMetadata: true,
      }),
    );
    return;
  }
  const mediaPath = url.pathname.match(
    /^\/v1\/storage\/buckets\/(your-city-post-media|your-city-message-files)\/files(?:\/([a-zA-Z0-9._-]+)(?:\/(view))?)?$/,
  );
  if (mediaPath) {
    if (req.headers["x-appwrite-key"] !== "test-server-key") {
      res.writeHead(401);
      res.end();
      return;
    }
    const bucketId = mediaPath[1];
    const fileId = mediaPath[2];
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
      const key = `${bucketId}:${id}`;
      const current = mediaFiles.get(key) ?? Buffer.alloc(0);
      mediaFiles.set(key, Buffer.concat([current, chunk]));
      const total = Number(
        String(req.headers["content-range"] ?? "").split("/")[1],
      );
      res.writeHead(201, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          $id: id,
          chunksUploaded: mediaFiles.get(key)!.length >= total ? 2 : 1,
          chunksTotal: mediaFiles.get(key)!.length >= total ? 2 : 2,
        }),
      );
      return;
    }
    if (
      req.method === "GET" &&
      mediaPath[3] === "view" &&
      fileId &&
      mediaFiles.has(`${bucketId}:${fileId}`)
    ) {
      res.writeHead(200, { "content-type": "application/octet-stream" });
      res.end(mediaFiles.get(`${bucketId}:${fileId}`));
      return;
    }
    if (req.method === "DELETE" && fileId) {
      mediaFiles.delete(`${bucketId}:${fileId}`);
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
  if (path === "/account/recovery") {
    if (
      req.headers["x-appwrite-project"] !== isolatedProjectId ||
      req.headers["x-appwrite-key"] ||
      req.headers["x-appwrite-session"]
    )
      return fail(403);
    if (req.method === "POST") {
      if (body.url !== "http://127.0.0.1:3100/auth/recovery") return fail(400);
      const user = [...users.values()].find((u) => u.email === body.email);
      if (!user) return fail(404);
      const secret = randomUUID();
      const callback = new URL(body.url);
      callback.search = new URLSearchParams({
        userId: user.$id,
        secret,
      }).toString();
      recoveryMail.set(user.$id, {
        callback: callback.href,
        secret,
        expires:
          Date.now() + (user.email.startsWith("expired-") ? -1000 : 3600000),
      });
      return send(201, {});
    }
    const userId = String(body.userId);
    const token = recoveryMail.get(userId);
    if (!token || token.secret !== body.secret || token.expires <= Date.now())
      return fail(401);
    if (body.password === "Provider-rate-limit") return fail(429);
    if (body.password === "password") return fail(400);
    updatedPasswords.set(userId, String(body.password));
    recoveryMail.delete(userId);
    return send(200, {});
  }
  if (url.pathname === "/fixture/recovery-mail") {
    const user = [...users.values()].find(
      (u) => u.email === url.searchParams.get("email"),
    );
    const token = user && recoveryMail.get(user.$id);
    return token ? send(200, { callback: token.callback }) : fail(404);
  }
  if (path === "/account" && req.method === "POST") {
    if ([...users.values()].some((u) => u.email === body.email))
      return fail(409);
    const u = createUser(String(body.email), String(body.name), false);
    return send(201, u);
  }
  if (path === "/account/sessions/email") {
    let u = [...users.values()].find((u) => u.email === body.email);
    const password = (u && updatedPasswords.get(u.$id)) ?? "Test-password-123!";
    if (body.password !== password) return fail(401);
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
  if (path === "/tablesdb/" + database && req.method === "GET")
    return send(200, { $id: database, enabled: true });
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
    return send(200, {
      $id: tx[1],
      status: body.commit ? "committed" : "rolled_back",
    });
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
  if (!path.includes("/rows"))
    return send(200, metadata(table as (typeof tables)[number]));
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
    after = queries.find((q) => q.method === "cursorAfter")?.values[0],
    offset = after
      ? result.findIndex((row) => row.$id === after) + 1
      : Number(queries.find((q) => q.method === "offset")?.values[0] ?? 0),
    limit = Number(queries.find((q) => q.method === "limit")?.values[0] ?? 25);
  if (after && !offset) return fail(404);
  return send(200, { total, rows: result.slice(offset, offset + limit) });
});
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.listen(54321, "127.0.0.1");
