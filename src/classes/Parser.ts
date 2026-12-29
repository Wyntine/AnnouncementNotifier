import { load } from "cheerio";
import type { ParsedAnnouncement } from "../types/announcements.ts";
import { log, logParser } from "../utils/log.ts";
import { fetchSchoolSitesWithTLSOff, isRequestOk } from "../utils/network.ts";
import {
  encodeLink,
  isEmailLink,
  isLinkAFile,
  isSchemelessDomain,
  isTurkishPhone,
  normalizeNewlines,
  parseLinkByType,
} from "../utils/string.ts";

export class Parser {
  public name: string;
  public baseSite: string;
  public sites: string | SubParsers;
  // public urlsAsFile: string[] = [];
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
    siteEncoding?: string,
  ) {
    this.name = name;
    this.baseSite = baseSite;
    this.sites = sites;

    if (siteEncoding) {
      this.siteEncoding = siteEncoding;
    }
  }

  /**
   * @param limit Maximum number of announcements to return (test mode).
   * @param cutoff Announcements older than this are skipped. Listing pages are
   * newest-first, so parsing stops at the first row older than the cutoff and
   * its sub-site is never fetched.
   */
  // TODO: Return type is a union but always a Promise; change to Promise<ParsedAnnouncement[]>
  public parse(
    siteData: string,
    limit?: number,
    cutoff?: number,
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
        if (cutoff !== undefined && date < cutoff) {
          // Newest-first listing: once a row is older than the cutoff, the
          // rest of the page is older too, so stop before fetching its sub-site.
          break;
        }

        if (!title || !Number.isFinite(date) || !link) {
          // TODO: Log error message
          logParser("Missing announcement data.");
          log(`- title: ${title}`);
          log(`- date: ${date.toString()}`);
          log(`- link: ${link ?? ""}`);
          continue;
        }

        const isFile = isLinkAFile(link);
        const isParseable =
          link.startsWith(`https://${this.baseSite}`) && !isFile;

        // TODO: parseSubSite fetches every announcement link (N+1 requests); add caching/concurrency limit
        const subSiteLinks = isParseable
          ? ((await this.parseSubSite(link)) ?? [link])
          : [link];

        announcements.push({
          date,
          title,
          ...parseLinkByType(subSiteLinks),
          ...(isParseable ? { url: link } : {}),
        });
      }

      return announcements;
    })();
  }

  /**
   * Fetches an announcement's detail page and extracts its links.
   * Returns null when the page cannot be fetched or parsed, so a single
   * failing sub-site does not discard the whole listing; the caller falls
   * back to the announcement's own link.
   */
  public async parseSubSite(siteLink: string): Promise<string[] | null> {
    try {
      const response = await fetchSchoolSitesWithTLSOff(siteLink);

      if (!isRequestOk(response.statusCode)) {
        logParser(`Request failed for sub-site "${siteLink}"`);
        return null;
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
    } catch (error) {
      logParser(`Failed to parse sub-site "${siteLink}":`, error);
      return null;
    }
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
   * Resolves a raw href into an absolute link:
   * - absolute links and `mailto:`/`tel:` schemes are kept intact
   * - bare email addresses get `mailto:`, bare phone numbers get `tel:`
   * - schemeless full domains (e.g. "piazza.com/course") keep their host
   * - everything else is resolved against the site root, which also handles
   *   root-relative ("/path"), parent-relative ("../path"), protocol-relative
   *   ("//host/path") and bare filename hrefs
   */
  public addBaseSite(link: string | undefined): string | undefined {
    if (!link) {
      return undefined;
    }

    const trimmed = link.trim();
    if (!trimmed) {
      return undefined;
    }

    if (/^(?:https?|mailto|tel):/i.test(trimmed)) {
      return trimmed;
    }

    if (isEmailLink(trimmed)) {
      return `mailto:${trimmed}`;
    }

    if (isTurkishPhone(trimmed)) {
      return `tel:${trimmed}`;
    }

    if (isSchemelessDomain(trimmed)) {
      return encodeLink(`https://${trimmed}`);
    }

    try {
      return new URL(trimmed, `https://${this.baseSite}/`).href;
    } catch {
      // Malformed href: fall back to plain concatenation against the site.
      return encodeLink(`https://${this.baseSite}/${trimmed}`);
    }
  }
}

/**
 * A record that consists of <sub parser name, parsed website name>
 */
type SubParsers = Record<string, string>;
