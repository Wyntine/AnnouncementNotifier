import type { LinkParseResult } from "../types/utils.ts";

const excludedFileExtensions = [".html", ".php"];

/**
 * Trims and splits the text using "\n\n" as delimeter.
 */
export function normalizeUnevenHTMLToArray(text: string): string[] {
  return text
    .trim()
    .split("\n\n")
    .map((i) => i.replaceAll("\n", " ").replaceAll(/ +/g, " ").trim());
}

export function normalizeNewlines(text: string): string {
  return text.replaceAll(/\n(?!\n)/g, " ").replaceAll("  ", " ");
}

/**
 * Trims and normalizes uneven spaces from the text.
 */
export function normalizeUnevenHTML(text: string): string {
  return normalizeUnevenHTMLToArray(text).join("\n\n");
}

/**
 * Filters given links and returns an object with `files` and `links` array.
 * - `files` array will have links ending with an extension name.
 * - `links` array will have other links.
 * @see {@link LinkParseResult} - Returned object
 * @see {@link isLinkAFile()}
 */
export function parseLinkByType(
  links: string[],
  fileUrls?: string[],
): LinkParseResult {
  const result = links.reduce(
    (prev, link) => {
      if (isLinkAFile(link) || fileUrls?.includes(link)) {
        prev.files.push(link);
      } else if (!isIgnoredLink(link)) {
        prev.links.push(link);
      }

      return prev;
    },
    { files: [] as string[], links: [] as string[] },
  );

  let resultObj = {};

  if (result.files.length > 0) {
    resultObj = { ...resultObj, files: result.files };
  }

  if (result.links.length > 0) {
    resultObj = { ...resultObj, links: result.links };
  }

  return resultObj;
}

// Links that are never useful for the announcements (e.g. phone numbers).
export function isIgnoredLink(link: string): boolean {
  if (link.startsWith("tel:")) {
    return true;
  }

  if (link.startsWith("http://") || link.startsWith("https://")) {
    return false;
  }
  // Other exception links (e.g. mailto:) are meaningful, keep them.
  return !linkHasException(link);
}

// TODO: Find a better way to filter for attachment extensions in the future
// TODO: without defining a static file extension list.
export function isLinkAFile(link: string): boolean {
  try {
    const url = new URL(link);
    const linkExtension = url.pathname.split("/").at(-1) ?? "";

    return (
      linkExtension.includes(".") &&
      // TODO: Use endsWith instead of includes for extension matching
      !excludedFileExtensions.find((file) => linkExtension.includes(file)) &&
      !linkHasException(link)
    );
  } catch {
    return false;
  }
}

// TODO: Check host instead of includes for @gmail.com
export function linkHasException(link: string): boolean {
  return link.startsWith("mailto:") || link.includes("@gmail.com");
}

/**
 * Encodes a link exactly once.
 *
 * Links scraped from the sites are often already percent-encoded (e.g.
 * `26-27%20duyurular%20(m).pdf`). Applying `encodeURI` directly would escape
 * every existing `%` into `%25`, producing a broken double-encoded link.
 * Decoding before encoding keeps both raw and pre-encoded links intact.
 */
export function encodeLink(link: string): string {
  try {
    return encodeURI(decodeURI(link));
  } catch {
    // Some escapes may be malformed (e.g. a bare "%"); encode as-is then.
    return encodeURI(link);
  }
}
