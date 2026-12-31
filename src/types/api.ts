import type { AnnouncementSchema } from "./announcements.ts";

/** A display name in both supported languages. */
export type BilingualLabel = {
  tr: string;
  en: string;
};

/** A single announcement category inside a parser's department. */
export type ApiCategory = {
  name: string;
  label: BilingualLabel;
  url: string;
};

/**
 * A node in the parser hierarchy. Nodes are unified: any node may be a
 * parser (`isParser`, with its own `categories` and, for single-site
 * parsers, a `url`) and may also carry nested `children` (sub-parsers or
 * pure groups). Pure groups have neither `url` nor categories. For example
 * "edu-mse" is both a parser and the parent of "edu-mse-bio" and friends.
 */
export type ApiNode = {
  /** Full parser name, or the full dash-joined key for a pure group. */
  name: string;
  isParser: boolean;
  label: BilingualLabel;
  /** Site URL of a single-site parser; undefined otherwise. */
  url?: string;
  /** The parser's own categories (sub-sites); empty for pure groups. */
  categories: ApiCategory[];
  /** Nested sub-parsers and groups; empty for leaves. */
  children: ApiNode[];
};

export type ParsersResponse = {
  tree: ApiNode[];
};

export type HealthResponse = {
  status: "ok";
  /** ISO timestamp of the last completed refresh, or null before the first. */
  lastChecked: string | null;
  /** ISO timestamp of the next scheduled refresh. */
  nextRefreshAt: string;
  uptime: number;
  parserCount: number;
};

export type AnnouncementsResponse = {
  announcements: AnnouncementSchema[];
  total: number;
  limit: number;
  offset: number;
};

/** An announcement whose content changed on the site after it was stored. */
export type UpdatedAnnouncement = AnnouncementSchema & {
  /** Epoch ms when the server detected the edit. */
  updatedAt: number;
};

export type UpdatesResponse = {
  updates: UpdatedAnnouncement[];
};

export type ErrorResponse = {
  error: string;
};

/** Notification preferences attached to a push subscription. */
export type PushPreferences = {
  enabled: boolean;
  lang: "tr" | "en";
  /** Parser/category names; empty means all. */
  categories: string[];
};

export type PushSubscriptionRequest = {
  deviceId: string;
  subscription: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  preferences: PushPreferences;
};

export type PushPreferencesUpdate = {
  deviceId: string;
  endpoint: string;
  preferences: PushPreferences;
};

export type PushPublicKeyResponse = {
  publicKey: string;
};

export type PushSubscriptionResponse = {
  ok: true;
};

/** Payload sent to the service worker's push handler. */
export type PushPayload = {
  kind: "new" | "updated";
  title: string;
  body: string;
  tag: string;
  url: string;
  announcementIds: string[];
  /** Epoch ms of the refresh that produced this push. */
  lastChecked: number;
};
