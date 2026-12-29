import { load } from "cheerio";
import type { ParsedAnnouncement } from "../../../types/announcements.ts";
import { normalizeNewlines, parseLinkByType } from "../../../utils/string.ts";
import { Parser } from "../../Parser.ts";

/**
 * Parses the Speech and Language Therapy department page.
 *
 * The page is legacy ISO-8859-9 (see `siteEncoding`) and lists announcements
 * as <p> elements inside #icerik_yazi instead of a <tbody> table. Announcements
 * are mostly file attachments; dates appear as a trailing <span class="tarih">
 * (e.g. "(09.03.21)" or "(Son güncelleme: 27.03.20 Saat:20:30)").
 *
 * Plain-text paragraphs (contact info, mourning notices, banners, text-only
 * updates without an anchor or a readable date) are not announcements and are
 * skipped.
 */
export class SpeechTherapyParser extends Parser {
  constructor() {
    super(
      "healtsci-st",
      "dilkonusmaterapisi.hacettepe.edu.tr",
      "/duyurular.shtml",
      "iso-8859-9",
    );
  }

  public override parse(siteData: string, limit?: number, cutoff?: number) {
    const $ = load(siteData);
    $("style, script").remove();

    const announcements: ParsedAnnouncement[] = [];

    $("#icerik_yazi p").each((_element, p) => {
      // Skip paragraphs without a visible anchor (image banners, text updates).
      const anchors = $(p)
        .find("a")
        .filter(
          (_index, el) => $(el).text().trim().replaceAll(/\S/g, "").length > 0,
        );
      if (anchors.length === 0) {
        return;
      }

      const date = parseDate($(p).find("span.tarih").first().text().trim());
      if (date === undefined) {
        return;
      }

      // Prefer an explicit headline (bold/underline text, or the anchor-wrapped
      // headline itself); fall back to the anchor text.
      const headline = $(p)
        .find("strong, u, b")
        .filter((_unused, el) => $(el).text().trim().length >= 25)
        .first()
        .text()
        .trim();
      const anchorText = anchors.first().text().trim();
      const title = normalizeNewlines(headline || anchorText).trim();
      if (!title) {
        return;
      }

      const links = new Set<string>();
      $(p)
        .find("a")
        .each((_linkIndex, el) => {
          const href = $(el).attr("href")?.trim().replaceAll("\n", " ");
          if (!href) {
            return;
          }
          const resolved = this.addBaseSite(href);
          if (resolved) {
            links.add(resolved);
          }
        });

      const { links: regularLinks, files } = parseLinkByType([...links]);

      announcements.push({
        date,
        title,
        ...(files ? { files } : {}),
        ...(regularLinks ? { links: regularLinks } : {}),
      });
    });

    announcements.sort((a, b) => b.date - a.date);
    const recent =
      cutoff !== undefined
        ? announcements.filter((announcement) => announcement.date >= cutoff)
        : announcements;
    return limit ? recent.slice(0, limit) : recent;
  }
}

function parseDate(text: string): number | undefined {
  const match = /(\d{2})\.(\d{2})\.(\d{2})(?:\s+Saat:(\d{2}):(\d{2}))?/.exec(
    text,
  );
  if (!match) {
    return undefined;
  }

  const [, day, month, year, hour, minute] = match;
  const date = new Date(
    2000 + Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour ?? 0),
    Number(minute ?? 0),
    0,
    0,
  );

  return Number.isFinite(date.valueOf()) ? date.valueOf() : undefined;
}
