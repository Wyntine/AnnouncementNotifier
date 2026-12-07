import { Parser } from "../../Parser.ts";
import { load } from "cheerio";
import type { ParsedAnnouncement } from "../../../types/announcements.ts";
import { logParser } from "../../../utils/log.ts";
import { normalizeNewlines, parseLinkByType } from "../../../utils/string.ts";

const monthNames: Record<string, number> = {
  ocak: 0,
  şubat: 1,
  mart: 2,
  nisan: 3,
  mayıs: 4,
  haziran: 5,
  temmuz: 6,
  ağustos: 7,
  eylül: 8,
  ekim: 9,
  kasım: 10,
  aralık: 11,
};

export class ActuarialSciencesParser extends Parser {
  constructor() {
    super("sci-act", "aktuerya.hacettepe.edu.tr", "/");
  }

  public override async parse(
    siteData: string,
    limit?: number,
  ): Promise<ParsedAnnouncement[]> {
    const $ = load(siteData);
    $("style, script").remove();

    const $announcements = $("div.baslik")
      .filter((_unused, el) => $(el).text().trim() === "Duyurular")
      .nextUntil("div.baslik")
      .filter((_unused, el) => $(el).is(".icerik"))
      .first();

    const entries = $announcements
      .find("p")
      .map((_unused, el) => {
        const anchor = $(el).find("a").first();
        const title = normalizeNewlines(
          anchor
            .clone()
            .filter(
              (_i, a) =>
                $(a).text().trim() !== "(EK)" && $(a).text().trim().length > 0,
            )
            .first()
            .text()
            .trim(),
        );

        const dateText = $(el).find("span.tarih").text();
        const attachment = $(el)
          .find("a")
          .filter((_i, a) => Boolean($(a).attr("href")))
          .last()
          .attr("href");

        return {
          date: this.parseDate(dateText),
          link: this.addBaseSite(attachment),
          title,
        };
      })
      .get();

    const announcements: ParsedAnnouncement[] = [];

    for (const entry of limit ? entries.slice(0, limit) : entries) {
      const { date, title } = entry;
      const { link } = entry;

      if (!title || !Number.isFinite(date)) {
        continue;
      }

      const links = link ? [link] : [];

      announcements.push({
        date,
        title,
        ...parseLinkByType(links),
      });
    }

    if (announcements.length === 0) {
      logParser("No announcements found on the Actuarial Sciences page.");
    }

    return announcements;
  }

  private parseDate(dateText: string): number {
    const cleaned = dateText.replace(/Son Güncelleme:?\s*/i, "").trim();

    const longForm = cleaned.match(
      /^(\d{1,2})\s+([A-Za-zçğıöşüÇĞİÖŞÜ]+)\s+(\d{4})$/,
    );

    if (longForm?.[1] && longForm[2] && longForm[3]) {
      const month = monthNames[longForm[2].toLocaleLowerCase("tr")];

      if (month !== undefined) {
        return new Date(
          Number(longForm[3]),
          month,
          Number(longForm[1]),
        ).valueOf();
      }
    }

    const shortForm = cleaned.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);

    if (shortForm?.[1] && shortForm[2] && shortForm[3]) {
      return new Date(
        Number(shortForm[3]),
        Number(shortForm[2]) - 1,
        Number(shortForm[1]),
      ).valueOf();
    }

    return NaN;
  }
}
