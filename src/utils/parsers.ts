import { createHash } from "node:crypto";
import type { Parser } from "../classes/Parser";
import type { ApiCategory, ApiParser } from "../types/api";

/**
 * Builds the parser hierarchy the client filters against: one entry per
 * registered parser, with its department and the categories it scrapes.
 *
 * Names come from the parser registry structure (not string splitting),
 * since dashes appear both inside department names and between a
 * department and its categories.
 */
export function buildParserHierarchy(parsers: Parser[]): ApiParser[] {
  return parsers.map((parser) => {
    const { name, baseSite, sites } = parser;
    const categories: ApiCategory[] =
      typeof sites === "string"
        ? [{ name, label: name, url: `https://${baseSite}${sites}` }]
        : Object.entries(sites).map(([sub, siteUrl]) => ({
            name: `${name}-${sub}`,
            label: sub,
            url: `https://${baseSite}${siteUrl}`,
          }));

    return { name, label: name, department: name, categories };
  });
}

/**
 * Stable identifier for an announcement, used for deduplication and
 * read-state tracking. When the announcement has a URL, the id keys on
 * the parser and URL alone — sites edit titles and dates in place, but
 * the page URL stays. Otherwise it falls back to the title and date.
 */
export function announcementId(announcement: {
  parser: string;
  url?: string | undefined;
  title?: string | undefined;
  date?: number | undefined;
}): string {
  const key = announcement.url
    ? `${announcement.parser}|${announcement.url}`
    : `${announcement.parser}|${announcement.title ?? ""}|${(announcement.date ?? 0).toString()}`;
  return createHash("sha1").update(key).digest("hex").slice(0, 16);
}
