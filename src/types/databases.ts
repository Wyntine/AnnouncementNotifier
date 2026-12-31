import type { AnnouncementSchema } from "./announcements.ts";
import type { UpdatedAnnouncement } from "./api.ts";

/**
 * What one refresh found: brand-new announcements and in-place edits.
 * Updates detected during the baseline pass are synced silently and are
 * not reported here.
 */
export interface RefreshChanges {
  /** Announcements whose id was not seen before. */
  added: AnnouncementSchema[];
  /** Announcements whose content changed on the site. */
  updated: UpdatedAnnouncement[];
}

/** A stored Web Push subscription, keyed by its push-service endpoint. */
export interface PushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  /** Client-generated device token; used to authorize updates/removals. */
  deviceId: string;
  enabled: boolean;
  lang: "tr" | "en";
  /** Parser/category names; empty means all. */
  categories: string[];
  createdAt: number;
  updatedAt: number;
}

/**
 * Common functions to be used across different database providers.
 *
 * The helper should keep a copy of announcements and last check date in itself.
 */
export interface DatabaseHelper {
  getAnnouncements(options?: GetAnnouncementsOptions): AnnouncementSchema[];
  /**
   * Adds given announcements to the temporary announcements and reports
   * which of them were new or changed.
   */
  addAnnouncements(data: AnnouncementSchema[]): RefreshChanges;
  /**
   * Replaces temporary last check date with a specific time or current time.
   */
  updateLastChecked(date?: number): this;
  /**
   * Saves current announcement and last check date data to the database file.
   */
  save(): Promise<void>;
  /**
   * Loads current announcement and last check date data from the file,
   * and replaces the data inside the helper.
   */
  load(): Promise<void>;
  /**
   * Waits until the database is initialized. Used for server start-up.
   */
  waitUntilInitialized(): Promise<void>;
  /**
   * Returns true when the database holds no announcements (initial state).
   */
  isEmpty(): boolean;
}

export interface GetAnnouncementsOptions {
  /**
   * Return announcements from selected parsers
   */
  parsers?: string[];
  after?: number;
  /**
   * Case-insensitive substring match against the announcement title.
   */
  q?: string;
  /**
   * Maximum number of announcements to return (after sorting).
   */
  limit?: number;
  /**
   * Number of announcements to skip (after sorting).
   */
  offset?: number;
}
