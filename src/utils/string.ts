import type { LinkParseResult } from "../types/utils.ts";

const excludedFileExtensions = [".html", ".php"];

const emailRegex = /^[^\s@:/]+@[^\s@]+\.[^\s@]+$/;

// Turkish phone numbers are 10 digits, optionally prefixed with "0" or
// "+90"; separators (spaces, parentheses, dashes, dots) may sit between digits.
const turkishPhoneRegex = /^(?:\+90|0)?[\s().-]*\d(?:[\s().-]*\d){9}$/;

// A schemeless full domain (e.g. "piazza.com/course/x") has a host-like
// first segment: dot-separated labels of letters, digits and hyphens.
const hostSegmentRegex =
  /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

// Filenames end with a file extension; domains end with a TLD.
const fileExtensionRegex =
  /\.(?:pdf|html?|s?html?|php\d?|docx?|xlsx?|pptx?|jpe?g|png|gif|svg|webp|zip|rar|7z|gz|tar|mp[34]|mov|avi|txt|rtf|csv|odt|ods|odp|xml|json)$/i;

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
 * Splits given links into `files` and `links` arrays.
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
      } else {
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
      !isEmailLink(link)
    );
  } catch {
    return false;
  }
}

/**
 * Returns true if the link is a `mailto:` link or a bare email address.
 */
export function isEmailLink(link: string): boolean {
  return link.startsWith("mailto:") || emailRegex.test(link);
}

/**
 * Returns true if the link is a bare Turkish phone number.
 */
export function isTurkishPhone(link: string): boolean {
  return turkishPhoneRegex.test(link);
}

/**
 * Returns true if the link is a schemeless full domain such as
 * "piazza.com/hacettepe.edu.tr/fall2020/bbm427", rather than a path whose
 * first segment merely contains a dot (e.g. "graduate-schedular.pdf" or a
 * parent-relative "../files/x.pdf").
 */
export function isSchemelessDomain(link: string): boolean {
  const firstSegment = link.split("/")[0] ?? "";
  return (
    hostSegmentRegex.test(firstSegment) &&
    !fileExtensionRegex.test(firstSegment)
  );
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
