import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import type {
  AnnouncementsResponse,
  HealthResponse,
  PushPreferences,
  PushPublicKeyResponse,
  PushSubscriptionRequest,
  PushSubscriptionResponse,
  UpdatesResponse,
} from "../types/api.ts";
import { logServer } from "../utils/log.ts";
import { buildParserHierarchy } from "../utils/parsers.ts";
import { Checker } from "./Checker.ts";
import { PushService } from "./PushService.ts";
import { SqlDatabase } from "./SqlDatabase.ts";

const SCHEDULE_INTERVAL = 60 * 60 * 1000; // 1 hour
const CLIENT_DIR = resolve(".", "dist", "client");
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

const MIME_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
};

/** Short content hash for ETags, matching the announcement-id style. */
function hashString(value: string): string {
  return createHash("sha1").update(value).digest("hex").slice(0, 16);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function parsePreferences(value: unknown): PushPreferences | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  if (typeof value["enabled"] !== "boolean") {
    return undefined;
  }
  if (value["lang"] !== "tr" && value["lang"] !== "en") {
    return undefined;
  }
  if (
    !Array.isArray(value["categories"]) ||
    value["categories"].length > 200 ||
    !value["categories"].every(isNonEmptyString)
  ) {
    return undefined;
  }
  return {
    enabled: value["enabled"],
    lang: value["lang"],
    categories: value["categories"],
  };
}

function parsePushSubscriptionRequest(
  value: unknown,
): PushSubscriptionRequest | undefined {
  if (!isRecord(value) || !isNonEmptyString(value["deviceId"])) {
    return undefined;
  }
  if (!isRecord(value["subscription"])) {
    return undefined;
  }
  const subscription = value["subscription"];
  if (
    !isNonEmptyString(subscription["endpoint"]) ||
    !isHttpsUrl(subscription["endpoint"])
  ) {
    return undefined;
  }
  if (!isRecord(subscription["keys"])) {
    return undefined;
  }
  const keys = subscription["keys"];
  if (!isNonEmptyString(keys["p256dh"]) || !isNonEmptyString(keys["auth"])) {
    return undefined;
  }
  const preferences = parsePreferences(value["preferences"]);
  if (!preferences) {
    return undefined;
  }
  return {
    deviceId: value["deviceId"],
    subscription: {
      endpoint: subscription["endpoint"],
      keys: { p256dh: keys["p256dh"], auth: keys["auth"] },
    },
    preferences,
  };
}

function parsePushPreferencesUpdate(
  value: unknown,
):
  | { deviceId: string; endpoint: string; preferences: PushPreferences }
  | undefined {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value["deviceId"]) ||
    !isNonEmptyString(value["endpoint"]) ||
    !isHttpsUrl(value["endpoint"])
  ) {
    return undefined;
  }
  const preferences = parsePreferences(value["preferences"]);
  if (!preferences) {
    return undefined;
  }
  return {
    deviceId: value["deviceId"],
    endpoint: value["endpoint"],
    preferences,
  };
}

function parsePushRemoval(
  value: unknown,
): { deviceId: string; endpoint: string } | undefined {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value["deviceId"]) ||
    !isNonEmptyString(value["endpoint"]) ||
    !isHttpsUrl(value["endpoint"])
  ) {
    return undefined;
  }
  return { deviceId: value["deviceId"], endpoint: value["endpoint"] };
}

export class AnnouncementServer {
  private httpServer: Server | null = null;
  private readonly checker: Checker;
  private readonly database: SqlDatabase;
  private readonly pushService: PushService;
  private timerId: NodeJS.Timeout | null = null;
  private nextRefreshAt = 0;
  private isRefreshing = false;
  /**
   * Memoized /api/parsers payload, keyed by a hash of the current parser
   * list; the tree rebuilds whenever the registered parsers change.
   */
  private parsersCache: { key: string; etag: string; body: string } | null =
    null;

  constructor() {
    this.database = new SqlDatabase();
    this.checker = new Checker(this.database);
    this.pushService = new PushService(this.database);
  }

  public async start(): Promise<void> {
    const port = Number.parseInt(process.env["PORT"] ?? "3000", 10);
    const host = process.env["HOST"] ?? "localhost";

    return new Promise((resolvePromise, reject) => {
      try {
        this.httpServer = createServer((req, res) => {
          void this.handleRequest(req, res);
        });

        this.httpServer.listen(port, host, () => {
          logServer(
            `HTTP server listening on http://${host}:${port.toString()}`,
          );
          resolvePromise();
        });

        this.httpServer.on("error", reject);

        void this.startAutoRefresh();
      } catch (error) {
        if (error instanceof Error) {
          reject(error);
        } else {
          logServer("Unknown error:", error);
          reject(new Error("Unknown error occured"));
        }
      }
    });
  }

  public async stop(): Promise<void> {
    return new Promise((resolvePromise) => {
      if (this.timerId) {
        clearTimeout(this.timerId);
        this.timerId = null;
      }

      if (this.httpServer) {
        this.httpServer.close(() => {
          resolvePromise();
        });
        // Keep-alive connections would otherwise keep the server open
        // until they time out on their own.
        this.httpServer.closeAllConnections();
      } else {
        resolvePromise();
      }
    });
  }

  private async handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    const { pathname } = url;

    if (pathname.startsWith("/api")) {
      await this.handleApi(req, res, url);
      return;
    }

    await this.handleStatic(req, res, pathname);
  }

  private async handleApi(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
  ): Promise<void> {
    const { pathname } = url;

    switch (pathname) {
      case "/api/health": {
        this.sendJson(res, 200, this.getHealth(), {
          "Cache-Control": "no-store",
        });
        break;
      }

      case "/api/parsers": {
        const { etag, body } = this.getParsersResponse();
        if (req.headers["if-none-match"] === etag) {
          this.sendNotModified(res, etag);
          break;
        }
        this.sendJson(res, 200, body, {
          "Cache-Control": "no-cache",
          ETag: etag,
        });
        break;
      }

      case "/api/announcements": {
        this.handleGetAnnouncements(req, res, url);
        break;
      }

      case "/api/updates": {
        this.handleGetUpdates(req, res, url);
        break;
      }

      case "/api/push/vapid-public-key": {
        if (req.method !== "GET") {
          this.sendJson(res, 405, { error: "Method not allowed" });
          break;
        }
        if (!this.pushService.enabled || !this.pushService.publicKey) {
          this.sendJson(res, 503, {
            error: "Push notifications are not configured",
          });
          break;
        }
        const body: PushPublicKeyResponse = {
          publicKey: this.pushService.publicKey,
        };
        this.sendJson(res, 200, body, { "Cache-Control": "no-store" });
        break;
      }

      case "/api/push/subscriptions": {
        if (req.method === "POST") {
          await this.handleRegisterPushSubscription(req, res);
        } else if (req.method === "PUT") {
          await this.handleUpdatePushSubscription(req, res);
        } else if (req.method === "DELETE") {
          await this.handleDeletePushSubscription(req, res);
        } else {
          this.sendJson(res, 405, { error: "Method not allowed" });
        }
        break;
      }

      case "/api/refresh": {
        if (req.method !== "POST") {
          this.sendJson(res, 405, { error: "Method not allowed" });
          break;
        }
        await this.refresh();
        this.sendJson(res, 200, this.getHealth());
        break;
      }

      default: {
        this.sendJson(res, 404, { error: "Not found" });
      }
    }
  }

  private getHealth(): HealthResponse {
    const lastChecked = this.database.getLastChecked();
    return {
      status: "ok",
      lastChecked: lastChecked > 0 ? new Date(lastChecked).toISOString() : null,
      nextRefreshAt: new Date(this.nextRefreshAt).toISOString(),
      uptime: process.uptime(),
      parserCount: this.checker.parsers.length,
    };
  }

  /**
   * The parser hierarchy is built from the registered parser list; the
   * cache is keyed by a hash of that list, so a changed registry rebuilds
   * the tree instead of serving a stale payload.
   */
  private getParsersResponse(): { etag: string; body: string } {
    const key = hashString(
      JSON.stringify(
        this.checker.parsers.map((parser) => ({
          name: parser.name,
          baseSite: parser.baseSite,
          sites: parser.sites,
        })),
      ),
    );
    if (!this.parsersCache || this.parsersCache.key !== key) {
      const body = JSON.stringify({
        tree: buildParserHierarchy(this.checker.parsers),
      });
      this.parsersCache = {
        key,
        etag: `W/"${hashString(body)}"`,
        body,
      };
    }
    return this.parsersCache;
  }

  private handleGetAnnouncements(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
  ): void {
    const rawParsers = url.searchParams.getAll("parsers");
    const parsers = rawParsers.filter(
      (parser): parser is string =>
        typeof parser === "string" && parser.length > 0,
    );
    const after = Number.parseInt(url.searchParams.get("after") ?? "0", 10);
    const q = url.searchParams.get("q") ?? undefined;
    const limit = Math.min(
      Math.max(
        Number.parseInt(url.searchParams.get("limit") ?? "", 10) ||
          DEFAULT_LIMIT,
        1,
      ),
      MAX_LIMIT,
    );
    const offset = Math.max(
      Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0,
      0,
    );

    // The ETag versions the dataset by lastChecked and the save revision
    // (bumped on every committed write, so data changes always invalidate
    // cached bodies even when lastChecked is untouched) plus the exact query
    // the response depends on (normalized so equivalent queries share one
    // ETag), letting unchanged revalidations skip the database entirely.
    const etag = `W/"${this.database.getLastChecked().toString()}-${this.database.getRevision().toString()}-${hashString(
      JSON.stringify({
        parsers: [...new Set(parsers)].toSorted(),
        after: after > 0 ? after : null,
        q: q || null,
        limit,
        offset,
      }),
    )}"`;
    if (req.headers["if-none-match"] === etag) {
      this.sendNotModified(res, etag);
      return;
    }

    const options = {
      parsers: parsers.length > 0 ? parsers : [],
      limit: Number.MAX_SAFE_INTEGER,
      offset: 0,
      ...(q !== undefined ? { q } : {}),
      ...(Number.isFinite(after) ? { after } : {}),
    };
    const all = this.database.getAnnouncements(options);
    const page = all.slice(offset, offset + limit);
    const response: AnnouncementsResponse = {
      announcements: page,
      total: all.length,
      limit,
      offset,
    };

    this.sendJson(res, 200, response, {
      "Cache-Control": "no-cache",
      ETag: etag,
    });
  }

  /**
   * Announcements edited on the site since `since` (epoch ms), newest edit
   * first. The ETag versions the dataset by lastChecked and the save revision
   * plus the exact `since` window, so unchanged revalidations skip the
   * database entirely.
   */
  private handleGetUpdates(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
  ): void {
    const since = Math.max(
      Number.parseInt(url.searchParams.get("since") ?? "0", 10) || 0,
      0,
    );

    const etag = `W/"${this.database.getLastChecked().toString()}-${this.database.getRevision().toString()}-${hashString(
      JSON.stringify({ since }),
    )}"`;
    if (req.headers["if-none-match"] === etag) {
      this.sendNotModified(res, etag);
      return;
    }

    const response: UpdatesResponse = {
      updates: this.database.getUpdates(since),
    };
    this.sendJson(res, 200, response, {
      "Cache-Control": "no-cache",
      ETag: etag,
    });
  }

  private async handleRegisterPushSubscription(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const body = await this.readJsonBody(req);
    if (!body.ok) {
      this.sendJson(res, body.status, { error: body.error });
      return;
    }
    const parsed = parsePushSubscriptionRequest(body.value);
    if (!parsed) {
      this.sendJson(res, 400, { error: "Invalid subscription request" });
      return;
    }
    const now = Date.now();
    this.database.upsertPushSubscription({
      endpoint: parsed.subscription.endpoint,
      p256dh: parsed.subscription.keys.p256dh,
      auth: parsed.subscription.keys.auth,
      deviceId: parsed.deviceId,
      enabled: parsed.preferences.enabled,
      lang: parsed.preferences.lang,
      categories: parsed.preferences.categories,
      createdAt: now,
      updatedAt: now,
    });
    this.sendJson(res, 200, { ok: true } satisfies PushSubscriptionResponse);
  }

  private async handleUpdatePushSubscription(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const body = await this.readJsonBody(req);
    if (!body.ok) {
      this.sendJson(res, body.status, { error: body.error });
      return;
    }
    const parsed = parsePushPreferencesUpdate(body.value);
    if (!parsed) {
      this.sendJson(res, 400, { error: "Invalid preferences request" });
      return;
    }
    const updated = this.database.updatePushPreferences(
      parsed.endpoint,
      parsed.deviceId,
      parsed.preferences,
    );
    if (!updated) {
      this.sendJson(res, 404, { error: "Subscription not found" });
      return;
    }
    this.sendJson(res, 200, { ok: true } satisfies PushSubscriptionResponse);
  }

  private async handleDeletePushSubscription(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const body = await this.readJsonBody(req);
    if (!body.ok) {
      this.sendJson(res, body.status, { error: body.error });
      return;
    }
    const parsed = parsePushRemoval(body.value);
    if (!parsed) {
      this.sendJson(res, 400, { error: "Invalid removal request" });
      return;
    }
    const removed = this.database.removePushSubscription(
      parsed.endpoint,
      parsed.deviceId,
    );
    if (!removed) {
      this.sendJson(res, 404, { error: "Subscription not found" });
      return;
    }
    this.sendJson(res, 200, { ok: true } satisfies PushSubscriptionResponse);
  }

  /**
   * Reads and parses a JSON request body, capped to keep abusive clients
   * from buffering unbounded payloads.
   */
  private async readJsonBody(
    req: IncomingMessage,
  ): Promise<
    | { ok: true; value: unknown }
    | { ok: false; status: 400 | 413; error: string }
  > {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      if (Buffer.isBuffer(chunk)) {
        size += chunk.length;
        chunks.push(chunk);
      } else if (typeof chunk === "string") {
        size += Buffer.byteLength(chunk);
        chunks.push(Buffer.from(chunk));
      } else {
        continue;
      }
      if (size > 16 * 1024) {
        req.destroy();
        return { ok: false, status: 413, error: "Request body too large" };
      }
    }
    try {
      return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString()) };
    } catch {
      return { ok: false, status: 400, error: "Invalid JSON body" };
    }
  }

  private async handleStatic(
    _req: IncomingMessage,
    res: ServerResponse,
    pathname: string,
  ): Promise<void> {
    // Normalize and guard against path traversal. A malformed percent
    // escape (e.g. "/%") throws URIError, which would otherwise become an
    // unhandled rejection and crash the process.
    let relative: string;
    try {
      relative = normalize(decodeURIComponent(pathname)).replace(
        /^(\.\.[/\\])+/,
        "",
      );
    } catch {
      res.writeHead(400, { "Content-Type": "text/plain" });
      res.end("Bad Request");
      return;
    }
    let filePath = join(CLIENT_DIR, relative);

    if (!filePath.startsWith(CLIENT_DIR)) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden");
      return;
    }

    // Serve the file if it exists, otherwise fall back to the SPA entry.
    let fileExists = existsSync(filePath) && (await stat(filePath)).isFile();
    if (!fileExists && !extname(pathname)) {
      filePath = join(CLIENT_DIR, "index.html");
      fileExists = existsSync(filePath);
    }

    if (!fileExists) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }

    const contentType =
      MIME_TYPES[extname(filePath)] ?? "application/octet-stream";
    // Vite hashes everything under /assets/, so those can be cached for a
    // year; everything else (index.html, sw.js, icons) must revalidate.
    // normalize() keeps the leading slash, so strip it before splitting.
    const [topLevel] = relative.replace(/^[/\\]+/, "").split(/[/\\]/);
    const cacheControl =
      topLevel === "assets"
        ? "public, max-age=31536000, immutable"
        : "no-cache";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
    });
    createReadStream(filePath).pipe(res);
  }

  private sendJson(
    res: ServerResponse,
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
  ): void {
    res.writeHead(status, { "Content-Type": "application/json", ...headers });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  }

  private sendNotModified(res: ServerResponse, etag: string): void {
    res.writeHead(304, { ETag: etag });
    res.end();
  }

  private async startAutoRefresh(): Promise<void> {
    // Provisional schedule so /api/health has a sane value before the database loads.
    this.nextRefreshAt = Date.now() + SCHEDULE_INTERVAL;
    this.scheduleNextRefresh();

    await this.database.waitUntilInitialized();

    const lastChecked = this.database.getLastChecked();
    const elapsed = Date.now() - lastChecked;

    if (lastChecked > 0 && elapsed < SCHEDULE_INTERVAL) {
      // A recent refresh exists; skip the start-up refresh and resume the schedule.
      this.nextRefreshAt = lastChecked + SCHEDULE_INTERVAL;
      logServer(
        `Skipping start-up refresh (last checked ${Math.round(elapsed / 60000).toString()} minute(s) ago)`,
      );
      this.scheduleNextRefresh();
    } else {
      this.nextRefreshAt = Date.now() + SCHEDULE_INTERVAL;
      void this.refresh();
    }
  }

  private scheduleNextRefresh(): void {
    if (this.timerId) {
      clearTimeout(this.timerId);
    }
    const delay = Math.max(this.nextRefreshAt - Date.now(), 0);
    this.timerId = setTimeout(() => {
      void this.refresh();
    }, delay);
  }

  private async refresh(): Promise<void> {
    if (this.isRefreshing) {
      return;
    }
    this.isRefreshing = true;

    try {
      logServer("Refreshing announcements...");
      // The initial check stores the whole backlog; pushing it would flood
      // every subscriber, so only non-initial refreshes notify.
      const initialCheck = this.database.isEmpty();
      const announcements = await this.checker.refresh();
      const changes = this.database.addAnnouncements(announcements);
      this.database.updateLastChecked();
      await this.database.save();
      logServer(`Refreshed ${announcements.length.toString()} announcements`);
      if (!initialCheck) {
        void this.pushService.notify(changes, this.database.getLastChecked());
      }
    } catch (error) {
      logServer("Error during refresh:", error);
    } finally {
      this.isRefreshing = false;
      this.nextRefreshAt = Date.now() + SCHEDULE_INTERVAL;
      this.scheduleNextRefresh();
    }
  }
}
