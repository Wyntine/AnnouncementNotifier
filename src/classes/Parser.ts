import { load } from "cheerio";
import type { ParsedAnnouncement } from "../types/announcements.ts";
import { log, logParser } from "../utils/log.ts";
import {
  fetchSchoolSitesWithTLSOff,
  isRequestOk,
  isUnreachable,
} from "../utils/network.ts";
import {
  encodeLink,
  isLinkAFile,
  linkHasException,
  normalizeNewlines,
  parseLinkByType,
} from "../utils/string.ts";

const unrelativeSiteRegex = /^\/{2,}.+/;

export class Parser {
  public name: string;
  public baseSite: string;
  public sites: string | SubParsers;
  public urlsAsFile: string[] = [];
  /**
   * Character encoding used to decode the announcement page body.
   * Defaults to UTF-8 (the TextDecoder default). Some Hacettepe sites
   * serve legacy encodings (e.g. ISO-8859-9); set this to decode them.
   */
  public siteEncoding?: string;

  /**
   * @param name The parser's base name
   * @param baseSite The site to be parsed
   * @param sites Relative paths of (starting with `/`) sites that will be parsed.
   *  Can be mapped to assign sub-parsers to specific sites.
   * @param urlsAsFile Additional URLs to treat as files.
   * @param siteEncoding Optional character encoding (e.g. "iso-8859-9") used to decode the page.
   */
  constructor(
    name: string,
    baseSite: string,
    sites: string | SubParsers,
    urlsAsFile?: string[],
    siteEncoding?: string,
  ) {
    this.name = name;
    this.baseSite = baseSite;
    this.sites = sites;

    if (urlsAsFile) {
      this.urlsAsFile = urlsAsFile;
    }

    if (siteEncoding) {
      this.siteEncoding = siteEncoding;
    }
  }

  // TODO: Return type is a union but always a Promise; change to Promise<ParsedAnnouncement[]>
  public parse(
    siteData: string,
    limit?: number,
  ): ParsedAnnouncement[] | Promise<ParsedAnnouncement[]> {
    const $ = load(siteData);

    // Some sites embed inline <style> and <script> tags inside the
    // announcement rows (e.g. "new" blink effects). Remove them so their
    // source text does not leak into the extracted announcement titles.
    $("style, script").remove();

    const result = $("tbody > tr")
      .map((_row, row) => {
        const td = $(row).find("td").first();
        const anchor = td
          .find("a")
          .filter(
            (_unused, el) =>
              $(el).text().trim().replaceAll(/\S/g, "").length > 0,
          )
          .first();
        // TODO: May remove .tarih if some sites don't have it.
        const date = td.find("span.tarih").first().text();

        return {
          date: new Date(date).valueOf(),
          link: this.addBaseSite(
            anchor.attr("href")?.trim().replaceAll("\n", ""),
          ),
          title: normalizeNewlines(anchor.text().trim()),
        };
      })
      .get();

    // TODO: Find a non-chaotic way to fix that. May require a bigger refactor.
    return (async (): Promise<ParsedAnnouncement[]> => {
      const announcements = [];
      const finalResults = limit ? result.slice(0, limit) : result;

      for (const { link, date, title } of finalResults) {
        if (!title || !Number.isFinite(date) || !link) {
          // TODO: Log error message
          logParser("Missing announcement data.");
          log(`- title: ${title}`);
          log(`- date: ${date.toString()}`);
          log(`- link: ${link ?? ""}`);
          continue;
        }

        const isFile = isLinkAFile(link) || this.urlsAsFile.includes(link);
        const isParseable =
          link.startsWith(`https://${this.baseSite}`) && !isFile;

        if (isUnreachable(link)) {
          // TODO: Error log
          logParser(`Unreachable link detected: ${link}`);
          continue;
        }

        // TODO: parseSubSite fetches every announcement link (N+1 requests); add caching/concurrency limit
        const subSiteLinks = isParseable
          ? await this.parseSubSite(link)
          : [link];

        announcements.push({
          date,
          title,
          ...parseLinkByType(subSiteLinks, this.urlsAsFile),
          ...(isParseable ? { url: link } : {}),
        });
      }

      return announcements;
    })();
  }

  public async parseSubSite(siteLink: string): Promise<string[]> {
    // TODO: Wrap fetch in try/catch; a single failing sub-site crashes the whole parse
    const response = await fetchSchoolSitesWithTLSOff(siteLink);

    if (!isRequestOk(response.statusCode)) {
      // TODO: Log error message
      logParser("Request failed");
      return [];
    }

    const siteData = await this.decodeBody(response);
    const $ = load(siteData);
    return $(".icerik").extract({
      links: [
        {
          selector: "a",
          value: (el) => this.addBaseSite($(el).attr("href")),
        },
      ],
    }).links;
  }

  /**
   * Decodes the response body using this parser's character encoding.
   */
  public async decodeBody(response: {
    body: { bytes: () => Promise<Uint8Array> };
  }): Promise<string> {
    const bytes = await response.body.bytes();
    return new TextDecoder(this.siteEncoding ?? "utf8").decode(bytes);
  }

  /**
   * Changes the link to ensure that the link starts with "https://"
   * and if it's a relative path, adds the base site URL.
   */
  public addBaseSite(link: string | undefined): string | undefined {
    if (!link) {
      return undefined;
    }

    // mailto: and tel: are URI schemes, not site paths; keep them intact.
    if (link.startsWith("mailto:") || link.startsWith("tel:")) {
      return link;
    }

    // TODO: addBaseSite branch logic is convoluted and fragile; simplify
    const finalLink = link.startsWith("http")
      ? link
      : link.startsWith("/")
        ? unrelativeSiteRegex.test(link)
          ? `https://${link.replace(/^\/+/, "")}`
          : `https://${this.baseSite}${link}`
        : linkHasException(link)
          ? link
          : link.split("/").at(0)?.includes(".")
            ? `https://${link}`
            : `https://${this.baseSite}/${link}`;

    return finalLink ? encodeLink(finalLink) : undefined;
  }
}

/**
 * A record that consists of <sub parser name, parsed website name>
 */
type SubParsers = Record<string, string>;
