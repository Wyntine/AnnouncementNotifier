import {
  ANNOUNCEMENT_AGE_DAYS,
  FETCH_CONCURRENCY,
  ONE_DAY_IN_MILISECONDS,
} from "../constants.ts";
import type { AnnouncementSchema } from "../types/announcements.ts";
import { logChecker } from "../utils/log.ts";
import { fetchSchoolSitesWithTLSOff, isRequestOk } from "../utils/network.ts";
import type { Parser } from "./Parser.ts";
import { collectAllParsers } from "./parsers/index.ts";
import type { SqlDatabase } from "./SqlDatabase.ts";

export class Checker {
  public parsers: Parser[];
  private readonly database: SqlDatabase;
  private testModeLimit = 0;

  constructor(database: SqlDatabase) {
    this.database = database;
    this.parsers = collectAllParsers();
  }

  /**
   * Pulls all announcements from all sites to a single array. On non-initial
   * checks (database not empty) parsing stops at the age cutoff so older
   * announcements are never fetched; the initial check keeps everything.
   */
  public async refresh(): Promise<AnnouncementSchema[]> {
    await this.database.waitUntilInitialized();
    const cutoff = this.database.isEmpty()
      ? undefined
      : Date.now() - ANNOUNCEMENT_AGE_DAYS * ONE_DAY_IN_MILISECONDS;

    const announcements = await this.fetchParsers({
      parsers: this.parsers,
      ...(cutoff !== undefined ? { cutoff } : {}),
    });

    if (cutoff === undefined) {
      // Initial check: keep everything the sites return.
      return announcements;
    }

    // Parsing already stops at the cutoff on newest-first listings; filter
    // again so out-of-order pages cannot leak older announcements in.
    const recent = announcements.filter(
      (announcement) => announcement.date >= cutoff,
    );
    const dropped = announcements.length - recent.length;
    if (dropped > 0) {
      logChecker(
        `Filtered ${dropped.toString()} announcement(s) older than ${ANNOUNCEMENT_AGE_DAYS.toString()} days`,
      );
    }
    return recent;
  }

  public enableTestMode(parserAnnouncementLimit: number): void {
    this.testModeLimit = parserAnnouncementLimit;
  }

  public async fetchParsers({
    parsers,
    cutoff,
  }: {
    parsers: Parser[];
    /** Announcements older than this are not fetched; undefined fetches all. */
    cutoff?: number;
  }): Promise<AnnouncementSchema[]> {
    await this.database.waitUntilInitialized();

    const tasks: { parser: Parser; parserName: string; siteUrl: string }[] = [];
    for (const parser of parsers) {
      const { sites } = parser;
      const { name } = parser;

      if (typeof sites === "string") {
        tasks.push({ parser, parserName: name, siteUrl: sites });
      } else {
        for (const [sub, siteUrl] of Object.entries(sites)) {
          tasks.push({ parser, parserName: `${name}-${sub}`, siteUrl });
        }
      }
    }

    const announcements: AnnouncementSchema[] = [];
    let nextIndex = 0;

    const worker = async (): Promise<void> => {
      while (nextIndex < tasks.length) {
        const task = tasks[nextIndex++];
        if (!task) {
          continue;
        }
        const result = await this.runParser(
          task.parser,
          task.parserName,
          task.siteUrl,
          cutoff,
        );
        announcements.push(...result);
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(FETCH_CONCURRENCY, tasks.length) }, () =>
        worker(),
      ),
    );

    return announcements.toSorted((ann1, ann2) => ann2.date - ann1.date);
  }

  public async runParser(
    parser: Parser,
    parserName: string,
    siteUrl: string,
    cutoff?: number,
  ): Promise<AnnouncementSchema[]> {
    try {
      const request = await fetchSchoolSitesWithTLSOff(
        parser.addBaseSite(siteUrl) ?? siteUrl,
      );

      if (!isRequestOk(request.statusCode)) {
        logChecker(`Request failed for "${parserName}" (${siteUrl})`);
        return [];
      }

      const siteData = await parser.decodeBody(request);
      return (await parser.parse(siteData, this.testModeLimit, cutoff)).map(
        (announcement) => ({
          ...announcement,
          parser: parserName,
        }),
      );
    } catch (error) {
      logChecker(`Failed to parse "${parserName}" (${siteUrl}):`, error);
      return [];
    }
  }
}
