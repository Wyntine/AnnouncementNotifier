import { load } from "cheerio";
import type { ParsedAnnouncement } from "../../types/announcements.ts";
import { logParser } from "../../utils/log.ts";
import {
  fetchSchoolSitesWithTLSOff,
  isRequestOk,
} from "../../utils/network.ts";
import { normalizeNewlines, parseLinkByType } from "../../utils/string.ts";
import { forceUTCTime } from "../../utils/time.ts";
import { Parser } from "../Parser.ts";

/**
 * SKSDB (Sağlık, Kültür ve Spor Daire Başkanlığı) has no API —
 * the announcements page is server-rendered PHP. List entries look like:
 *
 * `<p><code>dd.mm.yyyy</code> <a href=".../post.php?id=...">Title</a>`
 *
 * Detail pages (`post.php`) contain the announcement body in
 * `article.hentry .hentry__content` with the title in `.icerik_baslik`.
 */
export class SKSDBParser extends Parser {
  constructor() {
    super("sksdb", "sksdb.hacettepe.edu.tr", "/bidbnew/announcements.php");
  }

  public override async parse(
    siteData: string,
    limit?: number,
    cutoff?: number,
  ): Promise<ParsedAnnouncement[]> {
    const $ = load(siteData);

    // The slider on top of the page also links to post.php pages;
    // restrict parsing to the announcement list paragraphs.
    const entries = $("p")
      .filter((_unused, el) => $(el).children("code").length > 0)
      .map((_el, el) => {
        const dateText = $(el).find("code").first().text().trim();
        const anchor = $(el).find("a").first();

        return {
          id: this.getPostId(anchor.attr("href")),
          date: this.parseDate(dateText),
          link: this.addBaseSite(anchor.attr("href")) ?? "",
          title: normalizeNewlines(anchor.text().trim()),
        };
      })
      .get();

    const announcements: ParsedAnnouncement[] = [];

    for (const entry of limit ? entries.slice(0, limit) : entries) {
      const { id, date, title } = entry;
      const { link } = entry;

      if (!title || !Number.isFinite(date) || !link) {
        logParser("Missing announcement data.");
        logParser(`- title: ${title}`);
        logParser(`- date: ${date}`);
        logParser(`- link: ${link}`);
        continue;
      }

      if (cutoff !== undefined && date < cutoff) {
        // Newest-first listing: once a row is older than the cutoff, the
        // rest of the page is older too, so stop before fetching its sub-site.
        break;
      }

      const subSiteData = await this.fetchPost(link);
      if (subSiteData === undefined) {
        // Keep the announcement even if the detail page can't be fetched.
        logParser(`Failed to fetch announcement: ${link}`);
        announcements.push({ date, title, ...(id ? { id } : {}), url: link });
        continue;
      }

      const $post = load(subSiteData);
      // Remove inline <style>/<script> so their source doesn't leak into text.
      $post("style, script").remove();

      const $article = $post("article.hentry").first();
      const $content = $article.find(".hentry__content").first().length
        ? $article.find(".hentry__content").first()
        : $article.length
          ? $article
          : $post(".icerik_baslik").nextAll().first();
      // Keep link text, drop the anchors themselves.
      const description = $content
        .clone()
        .find("a")
        .each(function (_unused, el) {
          $(el).replaceWith($(el).text());
        })
        .end()
        .text()
        .trim();

      const links: string[] = [];
      $content.find("a").each((_unused, el) => {
        const postLink = this.addBaseSite($(el).attr("href"));

        if (postLink) {
          links.push(postLink);
        }
      });

      announcements.push({
        date,
        title,
        ...(id ? { id } : {}),
        ...(description ? { description: [description] } : {}),
        ...parseLinkByType(links),
        url: link,
      });
    }

    return announcements;
  }

  /**
   * Fetches an announcement detail page, returning its HTML body
   * or `undefined` if the request failed.
   */
  private async fetchPost(link: string): Promise<string | undefined> {
    const response = await fetchSchoolSitesWithTLSOff(link);

    if (!isRequestOk(response.statusCode)) {
      return undefined;
    }

    return this.decodeBody(response);
  }

  /**
   * Parses a `dd.mm.yyyy` date string.
   */
  private parseDate(dateText: string): number {
    const [day, month, year] = dateText.split(".").map(Number);

    if (!day || !month || !year) {
      return NaN;
    }

    return forceUTCTime(
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    ).valueOf();
  }

  /**
   * Extracts the post id from a `post.php?id=...` link.
   */
  private getPostId(href: string | undefined): string | undefined {
    if (!href) {
      return undefined;
    }

    return (
      new URL(href, `https://${this.baseSite}`).searchParams.get("id") ??
      undefined
    );
  }
}
