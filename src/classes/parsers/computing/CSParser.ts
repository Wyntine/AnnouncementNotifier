import { load } from "cheerio";
import type { CSAPIAnnouncement } from "../../../types/customParsers.ts";
import { logParser } from "../../../utils/log.ts";
import {
  normalizeUnevenHTMLToArray,
  parseLinkByType,
} from "../../../utils/string.ts";
import { forceUTCTime } from "../../../utils/time.ts";
import { Parser } from "../../Parser.ts";

export class CSParser extends Parser {
  constructor() {
    super("compsci-cs", "cs.hacettepe.edu.tr", "/json/announcements.json");
  }

  // TODO: Add HTML-like href functionality later.
  public override parse(siteData: string, limit?: number, cutoff?: number) {
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- external API response; shape validated by usage
    const data: CSAPIAnnouncement[] = JSON.parse(siteData);
    const announcements = data.map((ann) => {
      const { id, date, title, body } = ann;
      const $ = load(body);
      const t = load(title);
      const additionalData = $.extract({
        links: [
          {
            selector: "a",
            value: (el) => this.addBaseSite($(el).attr("href")),
          },
        ],
      });
      const links = parseLinkByType(additionalData.links);

      return {
        date: forceUTCTime(date.split(".").toReversed().join("-")).valueOf(),
        description: normalizeUnevenHTMLToArray($.text()),
        id,
        title: t.text(),
        ...links,
      };
    });

    // The API serves entries without a date (empty string), which parse to
    // an invalid date; drop them instead of storing NaN.
    const dated = announcements.filter((announcement) =>
      Number.isFinite(announcement.date),
    );
    const skipped = announcements.length - dated.length;
    if (skipped > 0) {
      logParser(
        `Skipped ${skipped.toString()} announcement(s) without a parsable date`,
      );
    }

    const recent =
      cutoff !== undefined
        ? dated.filter((announcement) => announcement.date >= cutoff)
        : dated;
    return limit ? recent.slice(0, limit) : recent;
  }
}
