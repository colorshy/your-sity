import { BackendUnavailableError, providerCall } from "./provider-boundary";
import { validId } from "./policy";
import { Query, type TablesDB } from "node-appwrite";
import type { Base, Filter, Page, Repository, Rows, Table } from "./types";
import type { Schema } from "./schema";
type OptionalTable =
  | "friendships"
  | "dialogs"
  | "messages"
  | "message_attachments"
  | "user_preferences"
  | "message_reports"
  | "moderation_decisions"
  | "city_events"
  | "event_attendees";
export class AppwriteRepository implements Repository {
  constructor(
    private db: TablesDB,
    private databaseId: string,
    private schemas: Record<Exclude<Table, OptionalTable>, Schema> &
      Partial<Record<OptionalTable, Schema>>,
    private transactionId?: string,
  ) {}
  get supportsFriendships() {
    return Boolean(this.schemas.friendships);
  }
  get supportsMessages() {
    return Boolean(
      this.schemas.dialogs && this.schemas.messages && this.supportsFriendships,
    );
  }
  get supportsMessageAttachments() {
    return Boolean(this.schemas.message_attachments && this.supportsMessages);
  }
  get supportsPreferences() {
    return Boolean(this.schemas.user_preferences);
  }
  get supportsMessageReports() {
    return Boolean(this.schemas.message_reports && this.supportsMessages);
  }
  get supportsModerationHistory() {
    return Boolean(this.schemas.moderation_decisions);
  }
  get supportsEvents() {
    return Boolean(this.schemas.city_events && this.schemas.event_attendees);
  }
  private schema(table: Table) {
    const schema = this.schemas[table];
    if (!schema) throw new Error("Unavailable table");
    return schema;
  }
  private normalize<K extends Table>(
    table: K,
    row: Record<string, unknown>,
  ): Rows[K] {
    const value: Record<string, unknown> = {
      id: row.$id,
      created_at: row.$createdAt,
    };
    for (const [field, key] of Object.entries(this.schema(table).keys))
      value[field] = row[key];
    if (table === "messages") {
      value.reply_to_id ??= null;
      value.edited_at ??= null;
      value.deleted_at ??= null;
    }
    if (table === "city_events") {
      value.capacity ??= null;
      value.cover_file_id ??= null;
      value.cover_mime ??= null;
    }
    if (table === "communities") {
      if (typeof row.category === "string") value.category = row.category;
      value.description_kk ??= "";
      value.description_ru ??= "";
    }
    return value as Rows[K];
  }
  private encode(table: Table, data: object) {
    const out: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(data)) {
      const key = this.schema(table).keys[field];
      if (!key) throw new Error("Unmapped write field");
      out[key] = value;
    }
    return out;
  }
  async get<K extends Table>(table: K, id: string): Promise<Rows[K] | null> {
    if (!validId(id)) throw new Error("Invalid row ID");
    try {
      return this.normalize(
        table,
        await providerCall(() =>
          this.db.getRow({
            databaseId: this.databaseId,
            tableId: table,
            rowId: id,
            transactionId: this.transactionId,
          }),
        ),
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error &&
        "code" in error &&
        error.code === 404
      )
        return null;
      throw error;
    }
  }
  async list<K extends Table>(
    table: K,
    filters: Filter[] = [],
    page: Page = {},
  ): Promise<Rows[K][]> {
    const queries = filters.map((f) =>
      Query.equal(
        f.field === "id"
          ? "$id"
          : (this.schema(table).keys[f.field] ?? f.field),
        Array.isArray(f.value) ? f.value : [f.value],
      ),
    );
    queries.push(
      Query.limit(page.limit ?? 100),
      page.after
        ? Query.cursorAfter(page.after)
        : Query.offset(page.offset ?? 0),
    );
    if (page.desc)
      queries.push(Query.orderDesc("$createdAt"), Query.orderDesc("$id"));
    else queries.push(Query.orderAsc("$id"));
    const result = await providerCall(() =>
      this.db.listRows({
        databaseId: this.databaseId,
        tableId: table,
        queries,
        transactionId: this.transactionId,
      }),
    );
    return result.rows.map((r) => this.normalize(table, r));
  }
  async create<K extends Table>(
    table: K,
    id: string,
    data: Omit<Rows[K], keyof Base>,
  ): Promise<Rows[K]> {
    if (!validId(id)) throw new Error("Invalid row ID");
    return this.normalize(
      table,
      await providerCall(() =>
        this.db.createRow({
          databaseId: this.databaseId,
          tableId: table,
          rowId: id,
          data: this.encode(table, data),
          permissions: [],
          transactionId: this.transactionId,
        }),
      ),
    );
  }
  async update<K extends Table>(
    table: K,
    id: string,
    data: Partial<Omit<Rows[K], keyof Base>>,
  ): Promise<Rows[K]> {
    if (!validId(id)) throw new Error("Invalid row ID");
    return this.normalize(
      table,
      await providerCall(() =>
        this.db.updateRow({
          databaseId: this.databaseId,
          tableId: table,
          rowId: id,
          data: this.encode(table, data),
          permissions: [],
          transactionId: this.transactionId,
        }),
      ),
    );
  }
  async delete(table: Table, id: string) {
    if (!validId(id)) throw new Error("Invalid row ID");
    await providerCall(() =>
      this.db.deleteRow({
        databaseId: this.databaseId,
        tableId: table,
        rowId: id,
        transactionId: this.transactionId,
      }),
    );
  }
  async transaction<T>(work: (repo: Repository) => Promise<T>): Promise<T> {
    if (this.transactionId) return work(this);
    const tx = await providerCall(() => this.db.createTransaction({ ttl: 60 }));
    try {
      const result = await work(
        new AppwriteRepository(this.db, this.databaseId, this.schemas, tx.$id),
      );
      const commit = await providerCall(() =>
        this.db.updateTransaction({ transactionId: tx.$id, commit: true }),
      );
      if (commit?.status !== "committed") throw new BackendUnavailableError();
      return result;
    } catch (error) {
      try {
        await providerCall(() =>
          this.db.updateTransaction({
            transactionId: tx.$id,
            rollback: true,
          }),
        );
      } catch {}
      throw error;
    }
  }
}
