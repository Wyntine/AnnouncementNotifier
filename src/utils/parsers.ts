import { createHash } from "node:crypto";
import type { Parser } from "../classes/Parser.ts";
import {
  CATEGORY_LABELS,
  GROUP_LABELS,
  PARSER_LABELS,
} from "../classes/parsers/labels.ts";
import type { ApiCategory, ApiNode, BilingualLabel } from "../types/api.ts";

/**
 * Builds the parser hierarchy the client filters against. Each parser name
 * is split on dashes: every proper prefix becomes a node (a parser node
 * when a parser of that exact name exists, otherwise a pure group node),
 * and the parser node is attached under its last prefix. So "edu-mse" is
 * both a parser and the parent of "edu-mse-bio" and friends, while a
 * prefix without a parser of its own becomes a plain group.
 *
 * Names come from the parser registry structure (not string splitting of
 * labels), since dashes appear both inside department names and between a
 * department and its categories.
 */
export function buildParserHierarchy(parsers: Parser[]): ApiNode[] {
  const nodes = new Map<string, ApiNode>();

  // 1. Create every parser node with its categories and site URL.
  for (const parser of parsers) {
    const { name, baseSite, sites } = parser;
    const categories: ApiCategory[] =
      typeof sites === "string"
        ? [
            {
              name,
              label:
                PARSER_LABELS[name] ??
                GROUP_LABELS[name] ??
                fallbackLabel(name),
              url: `https://${baseSite}${sites}`,
            },
          ]
        : Object.entries(sites).map(([sub, siteUrl]) => ({
            name: `${name}-${sub}`,
            label: CATEGORY_LABELS[sub] ?? fallbackLabel(sub),
            url: `https://${baseSite}${siteUrl}`,
          }));

    nodes.set(name, {
      name,
      isParser: true,
      label: PARSER_LABELS[name] ?? GROUP_LABELS[name] ?? fallbackLabel(name),
      ...(typeof sites === "string"
        ? { url: `https://${baseSite}${sites}` }
        : {}),
      categories,
      children: [],
    });
  }

  // 2. Nest each parser under its dash-prefix ancestors, creating pure
  //    group nodes for prefixes that have no parser of their own.
  for (const parser of parsers) {
    const segments = parser.name.split("-");
    let parent: ApiNode | undefined;
    for (let index = 0; index < segments.length - 1; index++) {
      const key = segments.slice(0, index + 1).join("-");
      let node = nodes.get(key);
      if (!node) {
        node = {
          name: key,
          isParser: false,
          label: GROUP_LABELS[key] ?? fallbackLabel(key),
          categories: [],
          children: [],
        };
        nodes.set(key, node);
      }
      if (parent && !parent.children.includes(node)) {
        parent.children.push(node);
      }
      parent = node;
    }
    const node = nodes.get(parser.name);
    if (node && parent && !parent.children.includes(node)) {
      parent.children.push(node);
    }
  }

  // 3. Collect roots (names without dashes) and sort deterministically by
  //    name; the client re-sorts by the active language's label.
  const sortNode = (node: ApiNode): ApiNode => {
    node.categories.sort(compareCategories);
    node.children.sort(compareNodes);
    for (const child of node.children) {
      sortNode(child);
    }
    return node;
  };
  return [...nodes.values()]
    .filter((node) => !node.name.includes("-"))
    .toSorted(compareNodes)
    .map(sortNode);
}

/** Last dash segment of a name, used as the label fallback. */
function lastSegment(name: string): string {
  return name.split("-").at(-1) ?? name;
}

function fallbackLabel(name: string): BilingualLabel {
  const segment = lastSegment(name);
  return { tr: segment, en: segment };
}

const compareNodes = (a: ApiNode, b: ApiNode): number =>
  a.name.localeCompare(b.name);

const compareCategories = (a: ApiCategory, b: ApiCategory): number =>
  a.name.localeCompare(b.name);

/**
 * Stable identifier for an announcement, used for deduplication and
 * read-state tracking. When the announcement has a URL, the id keys on
 * the parser and URL alone — sites edit titles and dates in place, but
 * the page URL stays. Otherwise it falls back to the title and date.
 */
export function announcementId(announcement: {
  parser: string;
  url?: string | undefined;
  title?: string | undefined;
  date?: number | undefined;
}): string {
  const key = announcement.url
    ? `${announcement.parser}|${announcement.url}`
    : `${announcement.parser}|${announcement.title ?? ""}|${(announcement.date ?? 0).toString()}`;
  return createHash("sha1").update(key).digest("hex").slice(0, 16);
}
