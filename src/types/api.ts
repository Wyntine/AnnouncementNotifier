import type { AnnouncementSchema } from "./announcements.ts";

/** A single announcement category inside a parser's department. */
export type ApiCategory = {
  name: string;
  label: string;
  url: string;
};

/**
 * One entry per registered parser, describing the hierarchy the client
 * filters against: a department (the parser name) and the categories
 * it scrapes. Names are the API filter keys; labels are display names.
 */
export type ApiParser = {
  name: string;
  label: string;
  department: string;
  categories: ApiCategory[];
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

export type ErrorResponse = {
  error: string;
};
