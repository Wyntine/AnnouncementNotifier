import { load } from "cheerio";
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
  public override parse(siteData: string) {
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- external API response; shape validated by usage
    const data: CSAPIAnnouncement[] = JSON.parse(siteData);
    return data.map((ann) => {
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
  }
}

interface CSAPIAnnouncement {
  /**
   * HTML text of the announcement
   */
  body: string;
  title: string;
  /**
   * Date format: dd.mm.yyyy
   */
  date: string;
  id: string;
  visible: boolean;
  important: boolean;
  relevant: boolean;
}
