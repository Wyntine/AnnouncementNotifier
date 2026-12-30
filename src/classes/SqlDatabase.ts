import { existsSync, mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";
import { parse } from "yaml";
import { DEFAULT_FETCH_LIMIT } from "../constants.ts";
import type { AnnouncementSchema } from "../types/announcements.ts";
import type {
  DatabaseHelper,
  GetAnnouncementsOptions,
} from "../types/databases.ts";
import { log } from "../utils/log.ts";
import { announcementId } from "../utils/parsers.ts";

const SELECT_COLUMNS =
  "id, parser, title, date, url, description, links, files";

/** Returns the value as a string array when it is one, undefined otherwise. */
function toStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const strings = value.filter(
    (item): item is string => typeof item === "string",
  );
  return strings.length > 0 ? strings : undefined;
}

/**
 * SQLite-backed announcement storage, using the built-in node:sqlite
 * module (no external dependency).
 *
 * Announcements and the last check date are cached in memory; new data is
 * staged by addAnnouncements/updateLastChecked and persisted by save() in
 * a single transaction. The legacy YAML database
 * (database/announcements.yml) is migrated automatically on first run.
 */
export class SqlDatabase implements DatabaseHelper {
  private static readonly dbPath = join(".", "database", "announcements.db");
  private static readonly legacyYamlPath = join(
    ".",
    "database",
    "announcements.yml",
  );

  private readonly db: DatabaseSync;
  private lastChecked = 0;
  /** Bumped on every committed save so response ETags invalidate. */
  private revision = 0;
  private announcements: AnnouncementSchema[] = [];
  /** Staged since the last save(); persisted by save(). */
  private pending: (AnnouncementSchema & { id: string })[] = [];
  private readonly initPromise: Promise<void>;

  constructor() {
    mkdirSync(dirname(SqlDatabase.dbPath), { recursive: true });
    this.db = new DatabaseSync(SqlDatabase.dbPath);
    this.initPromise = this.load().catch((error: unknown) => {
      log("[Database] Failed to load database:", error);
    });
  }

  public getAnnouncements(
    options: GetAnnouncementsOptions = {},
  ): AnnouncementSchema[] {
    const { parsers = [], after, q, limit, offset } = options;
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (parsers.length > 0) {
      conditions.push(`parser IN (${parsers.map(() => "?").join(", ")})`);
      params.push(...parsers);
    }
    if (after) {
      conditions.push("date > ?");
      params.push(after);
    }
    if (q) {
      // LIKE is case-insensitive for ASCII only, same as the old
      // toLowerCase() comparison; escape wildcards to keep it a substring
      // match.
      conditions.push("lower(title) LIKE ? ESCAPE '\\'");
      params.push(
        `%${q.replaceAll("%", "\\%").replaceAll("_", "\\_").toLowerCase()}%`,
      );
    }

    const skip = offset && offset > 0 ? offset : 0;
    const take = limit && limit > 0 ? limit : DEFAULT_FETCH_LIMIT;
    const where =
      conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";

    const rows = this.db
      .prepare(
        `SELECT ${SELECT_COLUMNS} FROM announcements${where} ORDER BY date DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, take, skip);

    return rows.map((row) => this.rowToAnnouncement(row));
  }

  public addAnnouncements(data: AnnouncementSchema[]): this {
    const seen = new Set(
      this.announcements.map((announcement) => announcement.id),
    );

    for (const announcement of data) {
      const withId: AnnouncementSchema & { id: string } = {
        ...announcement,
        id: announcement.id ?? announcementId(announcement),
      };
      if (seen.has(withId.id)) {
        continue;
      }
      seen.add(withId.id);
      this.announcements.push(withId);
      this.pending.push(withId);
    }

    this.announcements = this.announcements.toSorted((a, b) => b.date - a.date);
    return this;
  }

  public updateLastChecked(date = Date.now()): this {
    this.lastChecked = date;
    return this;
  }

  public getLastChecked(): number {
    return this.lastChecked;
  }

  public getRevision(): number {
    return this.revision;
  }

  public async save(): Promise<void> {
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO announcements
        (id, parser, title, date, url, description, links, files)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const setLastChecked = this.db.prepare(`
      INSERT INTO meta (key, value) VALUES ('lastChecked', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    this.db.exec("BEGIN");
    try {
      for (const announcement of this.pending) {
        insert.run(
          announcement.id,
          announcement.parser,
          announcement.title,
          announcement.date,
          announcement.url ?? null,
          announcement.description
            ? JSON.stringify(announcement.description)
            : null,
          announcement.links ? JSON.stringify(announcement.links) : null,
          announcement.files ? JSON.stringify(announcement.files) : null,
        );
      }
      setLastChecked.run(this.lastChecked.toString());
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }

    this.revision += 1;
    this.pending = [];
  }

  public async load(): Promise<void> {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        parser TEXT NOT NULL,
        title TEXT NOT NULL,
        date INTEGER NOT NULL,
        url TEXT,
        description TEXT,
        links TEXT,
        files TEXT
      );
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    const migrated = this.db
      .prepare("SELECT value FROM meta WHERE key = 'migratedFromYaml'")
      .get();
    if (!migrated && existsSync(SqlDatabase.legacyYamlPath)) {
      await this.migrateFromYaml();
    }

    this.remapAnnouncementIds();

    const rows = this.db
      .prepare(`SELECT ${SELECT_COLUMNS} FROM announcements`)
      .all();
    this.announcements = rows.map((row) => this.rowToAnnouncement(row));

    const lastChecked = this.db
      .prepare("SELECT value FROM meta WHERE key = 'lastChecked'")
      .get();
    if (lastChecked) {
      this.lastChecked = Number(lastChecked["value"]) || 0;
    }
  }

  public async waitUntilInitialized() {
    await this.initPromise;
  }

  public isEmpty(): boolean {
    return this.announcements.length === 0;
  }

  /**
   * Imports the legacy YAML database into the announcements table. The YAML
   * file is left in place as a backup; a meta flag prevents re-importing on
   * later starts.
   */
  private async migrateFromYaml(): Promise<void> {
    const setFlag = this.db.prepare(`
      INSERT INTO meta (key, value) VALUES ('migratedFromYaml', '1')
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    let entries: unknown[] = [];
    let lastChecked = 0;
    try {
      const parsed: unknown = parse(
        await readFile(SqlDatabase.legacyYamlPath, "utf8"),
      );
      const data: Record<string, unknown> =
        typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
          ? { ...parsed }
          : {};
      entries = Array.isArray(data["announcements"])
        ? data["announcements"]
        : [];
      if (typeof data["lastChecked"] === "number") {
        lastChecked = data["lastChecked"];
      }
    } catch (error) {
      log(
        "[Database] Malformed legacy YAML, starting with empty database:",
        error,
      );
    }

    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO announcements
        (id, parser, title, date, url, description, links, files)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const setLastChecked = this.db.prepare(`
      INSERT INTO meta (key, value) VALUES ('lastChecked', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    let migrated = 0;
    this.db.exec("BEGIN");
    try {
      for (const entry of entries) {
        const announcement = this.legacyEntryToAnnouncement(entry);
        if (!announcement) {
          continue;
        }
        const result = insert.run(
          announcement.id,
          announcement.parser,
          announcement.title,
          announcement.date,
          announcement.url ?? null,
          announcement.description
            ? JSON.stringify(announcement.description)
            : null,
          announcement.links ? JSON.stringify(announcement.links) : null,
          announcement.files ? JSON.stringify(announcement.files) : null,
        );
        if (Number(result["changes"]) > 0) {
          migrated += 1;
        }
      }
      if (lastChecked > 0) {
        setLastChecked.run(lastChecked.toString());
      }
      setFlag.run();
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }

    log(
      `[Database] Migrated ${migrated.toString()} announcement(s) from the legacy YAML database.`,
    );
  }

  /**
   * Normalizes stored ids to the current scheme. Legacy rows were hashed
   * from parser, URL, title, and date, so a title or date edit on the
   * site would mint a new id for the same announcement. Recompute each
   * id from its stable fields and rewrite the row; rows that collapse
   * onto an already-kept id (same parser and URL) are dropped, newest
   * first. Idempotent: rows already on the current scheme are untouched.
   */
  private remapAnnouncementIds(): void {
    const rows = this.db
      .prepare(
        "SELECT id, parser, title, date, url FROM announcements ORDER BY date DESC",
      )
      .all();
    const update = this.db.prepare(
      "UPDATE announcements SET id = ? WHERE id = ?",
    );
    const remove = this.db.prepare("DELETE FROM announcements WHERE id = ?");

    const kept = new Set<string>();
    let remapped = 0;
    let dropped = 0;
    this.db.exec("BEGIN");
    try {
      for (const row of rows) {
        const oldId = typeof row["id"] === "string" ? row["id"] : "";
        const newId = announcementId({
          parser: typeof row["parser"] === "string" ? row["parser"] : "",
          title: typeof row["title"] === "string" ? row["title"] : "",
          date: typeof row["date"] === "number" ? row["date"] : 0,
          url: typeof row["url"] === "string" ? row["url"] : undefined,
        });
        if (newId === oldId) {
          kept.add(oldId);
          continue;
        }
        if (kept.has(newId)) {
          remove.run(oldId);
          dropped += 1;
          continue;
        }
        kept.add(newId);
        update.run(newId, oldId);
        remapped += 1;
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }

    if (remapped > 0 || dropped > 0) {
      log(
        `[Database] Remapped ${remapped.toString()} announcement id(s) to the stable scheme${
          dropped > 0
            ? `, dropped ${dropped.toString()} duplicate(s) collapsing onto the same id`
            : ""
        }.`,
      );
    }
  }

  /**
   * Normalizes one legacy YAML entry. Entries without a date (saved as null
   * when NaN dates were serialized) get date 0, which sorts them last.
   */
  private legacyEntryToAnnouncement(
    entry: unknown,
  ): (AnnouncementSchema & { id: string }) | null {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      return null;
    }
    const record: Record<string, unknown> = { ...entry };
    const title = typeof record["title"] === "string" ? record["title"] : "";
    const parser = typeof record["parser"] === "string" ? record["parser"] : "";
    if (!title || !parser) {
      return null;
    }

    const date =
      typeof record["date"] === "number" && Number.isFinite(record["date"])
        ? record["date"]
        : 0;
    const url = typeof record["url"] === "string" ? record["url"] : undefined;
    const announcement: AnnouncementSchema & { id: string } = {
      date,
      id:
        typeof record["id"] === "string" && record["id"]
          ? record["id"]
          : url === undefined
            ? announcementId({ parser, title, date })
            : announcementId({ parser, title, date, url }),
      parser,
      title,
    };

    if (url !== undefined) {
      announcement.url = url;
    }
    const description = toStringArray(record["description"]);
    if (description) {
      announcement.description = description;
    }
    const links = toStringArray(record["links"]);
    if (links) {
      announcement.links = links;
    }
    const files = toStringArray(record["files"]);
    if (files) {
      announcement.files = files;
    }

    return announcement;
  }

  private rowToAnnouncement(
    row: Record<string, SQLOutputValue>,
  ): AnnouncementSchema {
    const id = typeof row["id"] === "string" ? row["id"] : "";
    const parser = typeof row["parser"] === "string" ? row["parser"] : "";
    const title = typeof row["title"] === "string" ? row["title"] : "";
    const date = typeof row["date"] === "number" ? row["date"] : 0;
    const url = typeof row["url"] === "string" ? row["url"] : undefined;

    const announcement: AnnouncementSchema = {
      date,
      id,
      parser,
      title,
    };

    if (url !== undefined) {
      announcement.url = url;
    }
    const description = this.parseJsonArray(row["description"]);
    if (description) {
      announcement.description = description;
    }
    const links = this.parseJsonArray(row["links"]);
    if (links) {
      announcement.links = links;
    }
    const files = this.parseJsonArray(row["files"]);
    if (files) {
      announcement.files = files;
    }

    return announcement;
  }

  private parseJsonArray(
    value: SQLOutputValue | undefined,
  ): string[] | undefined {
    if (typeof value !== "string") {
      return undefined;
    }
    try {
      const parsed: unknown = JSON.parse(value);
      return toStringArray(parsed);
    } catch {
      return undefined;
    }
  }
}
