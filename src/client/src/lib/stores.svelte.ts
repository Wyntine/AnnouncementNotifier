import type { AnnouncementSchema } from "../../../types/announcements.ts";
import type { ApiCategory, ApiNode } from "../../../types/api.ts";
import { fetchAnnouncements, fetchParsers } from "./api.ts";

const READ_KEY = "announcer:read-ids";
const NOTIFY_KEY = "announcer:notify-categories";
const FIRST_LOGIN_KEY = "announcer:first-login";
const NOTIFICATIONS_ENABLED_KEY = "announcer:notifications-enabled";
const LANG_KEY = "announcer:lang";
const MAX_READ_IDS = 2000;

/** The two languages the hierarchy labels are provided in. */
export type Lang = "tr" | "en";

function loadLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "tr";
  } catch {
    return "tr";
  }
}

function loadReadIds(): Set<string> {
  return loadStringSet(READ_KEY);
}

function loadStringSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? new Set(
          parsed.filter((item): item is string => typeof item === "string"),
        )
      : new Set();
  } catch {
    return new Set();
  }
}

/**
 * Whether the user wants notifications at all. The browser permission is
 * separate; this is the in-app mute switch shown in the settings menu.
 */
function loadNotificationsEnabled(): boolean {
  try {
    return localStorage.getItem(NOTIFICATIONS_ENABLED_KEY) !== "false";
  } catch {
    return true;
  }
}

const initialNotifyCategories = loadStringSet(NOTIFY_KEY);

/**
 * Timestamp of the first visit, persisted so the backlog before it counts as
 * read. Falls back to "now" when storage is unavailable, which marks the
 * backlog read for that session only.
 */
function loadFirstLogin(): number {
  try {
    const raw = localStorage.getItem(FIRST_LOGIN_KEY);
    const parsed = raw === null ? Number.NaN : Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  } catch {
    // Storage unavailable; fall through and stamp this session.
  }
  const now = Date.now();
  try {
    localStorage.setItem(FIRST_LOGIN_KEY, String(now));
  } catch {
    // Storage unavailable; the timestamp stays session-only.
  }
  return now;
}

/** Announcements per page; older pages load on scroll. */
const PAGE_SIZE = 50;

function persistReadIds(ids: Set<string>): void {
  // Keep the most recent ids to bound storage growth.
  localStorage.setItem(READ_KEY, JSON.stringify([...ids].slice(-MAX_READ_IDS)));
}

class AppStore {
  /** Parser hierarchy tree served by /api/parsers. */
  tree = $state<ApiNode[]>([]);
  /** Active display language for hierarchy labels. */
  lang = $state<Lang>(loadLang());
  /** Persisted filter deciding which announcements trigger notifications. */
  notifyCategories = $state<Set<string>>(initialNotifyCategories);
  /** Ephemeral view filter; seeded from the notification filter on load. */
  selectedCategories = $state<Set<string>>(new Set(initialNotifyCategories));
  announcements = $state<AnnouncementSchema[]>([]);
  total = $state(0);
  /** How many announcements have been fetched so far. */
  offset = $state(0);
  searchQuery = $state("");
  loading = $state(false);
  error = $state<string | null>(null);
  readIds = $state<Set<string>>(loadReadIds());
  /** Epoch ms of the first visit; older announcements count as read. */
  firstLogin = $state(loadFirstLogin());
  /** In-app mute switch for notifications, independent of browser permission. */
  notificationsEnabled = $state(loadNotificationsEnabled());

  /** BCP-47 locale for date formatting in the active language. */
  get locale(): string {
    return this.lang === "tr" ? "tr-TR" : "en-GB";
  }

  /** Node name -> node, for label lookups and card rendering. */
  nodeMap = $derived.by(() => {
    const map = new Map<string, ApiNode>();
    const visit = (nodes: ApiNode[]): void => {
      for (const node of nodes) {
        map.set(node.name, node);
        visit(node.children);
      }
    };
    visit(this.tree);
    return map;
  });

  /** Names of nodes that are parsers (announcement `parser` field values). */
  parserNames = $derived.by(() => {
    const names = new Set<string>();
    for (const node of this.nodeMap.values()) {
      if (node.isParser) {
        names.add(node.name);
      }
    }
    return names;
  });

  /** Category name -> its owning parser node and the category itself. */
  categoryMap = $derived.by(() => {
    const map = new Map<string, { parent: ApiNode; category: ApiCategory }>();
    const visit = (nodes: ApiNode[]): void => {
      for (const node of nodes) {
        for (const category of node.categories) {
          map.set(category.name, { parent: node, category });
        }
        visit(node.children);
      }
    };
    visit(this.tree);
    return map;
  });

  /**
   * The tree sorted for rendering: children alphabetically by the active
   * language's label at every level.
   */
  filterTree = $derived.by(() => {
    const compare = (a: ApiNode, b: ApiNode): number =>
      a.label[this.lang].localeCompare(b.label[this.lang], undefined, {
        sensitivity: "base",
      });
    const sortNode = (node: ApiNode): ApiNode => ({
      ...node,
      categories: node.categories.toSorted((a, b) =>
        a.label[this.lang].localeCompare(b.label[this.lang], undefined, {
          sensitivity: "base",
        }),
      ),
      children: node.children.toSorted(compare).map(sortNode),
    });
    return this.tree.toSorted(compare).map(sortNode);
  });

  /** Announcements after the client-side category filter is applied. */
  visibleAnnouncements = $derived.by(() => {
    if (this.selectedCategories.size === 0) {
      return this.announcements;
    }
    return this.announcements.filter((announcement) =>
      this.selectedCategories.has(announcement.parser),
    );
  });

  /** Announcements the persisted notification filter applies to. */
  notifiableAnnouncements = $derived.by(() => {
    if (this.notifyCategories.size === 0) {
      return this.announcements;
    }
    return this.announcements.filter((announcement) =>
      this.notifyCategories.has(announcement.parser),
    );
  });

  unreadCount = $derived.by(
    () =>
      this.visibleAnnouncements.filter(
        (announcement) => !this.isRead(announcement),
      ).length,
  );

  async loadParsers(): Promise<void> {
    try {
      const response = await fetchParsers();
      this.tree = response.tree;
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  async loadAnnouncements(append = false): Promise<void> {
    if (append && (this.loading || this.announcements.length >= this.total)) {
      return;
    }
    const offset = append ? this.offset : 0;
    this.loading = true;
    this.error = null;
    try {
      const response = await fetchAnnouncements({
        parsers: [...this.selectedCategories],
        limit: PAGE_SIZE,
        offset,
        ...(this.searchQuery.length > 0 ? { q: this.searchQuery } : {}),
      });
      this.announcements = append
        ? [...this.announcements, ...response.announcements]
        : response.announcements;
      this.total = response.total;
      this.offset = offset + response.announcements.length;
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.loading = false;
    }
  }

  hasMore = $derived(this.announcements.length < this.total);

  /** Selects or deselects every category of a parser node at once. */
  toggleDepartment(node: ApiNode): void {
    const names = node.categories.map((category) => category.name);
    const allSelected = names.every((name) =>
      this.selectedCategories.has(name),
    );
    const next = new Set(this.selectedCategories);
    for (const name of names) {
      if (allSelected) {
        next.delete(name);
      } else {
        next.add(name);
      }
    }
    this.selectedCategories = next;
    void this.loadAnnouncements();
  }

  toggleCategory(name: string): void {
    const next = new Set(this.selectedCategories);
    if (next.has(name)) {
      next.delete(name);
    } else {
      next.add(name);
    }
    this.selectedCategories = next;
    void this.loadAnnouncements();
  }

  setSearch(query: string): void {
    if (query === this.searchQuery) {
      return;
    }
    this.searchQuery = query;
    void this.loadAnnouncements();
  }

  clearFilters(): void {
    this.selectedCategories = new Set();
    this.searchQuery = "";
    void this.loadAnnouncements();
  }

  /** Persists the current view selection as the notification filter. */
  saveNotifyFilter(): void {
    this.notifyCategories = new Set(this.selectedCategories);
    localStorage.setItem(
      NOTIFY_KEY,
      JSON.stringify([...this.notifyCategories]),
    );
  }

  markRead(id: string): void {
    const next = new Set(this.readIds);
    next.add(id);
    this.readIds = next;
    persistReadIds(next);
  }

  markAllRead(): void {
    const next = new Set(this.readIds);
    for (const announcement of this.visibleAnnouncements) {
      if (announcement.id) {
        next.add(announcement.id);
      }
    }
    this.readIds = next;
    persistReadIds(next);
  }

  /** True when the announcement predates the first login. */
  isBeforeFirstLogin(announcement: AnnouncementSchema): boolean {
    return announcement.date < this.firstLogin;
  }

  isRead(announcement: AnnouncementSchema): boolean {
    return (
      this.isBeforeFirstLogin(announcement) ||
      (announcement.id !== undefined && this.readIds.has(announcement.id))
    );
  }

  /** Persists the in-app notification mute switch. */
  setNotificationsEnabled(enabled: boolean): void {
    this.notificationsEnabled = enabled;
    try {
      localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, String(enabled));
    } catch {
      // Storage unavailable; the switch stays session-only.
    }
  }

  /** Persists the display language for hierarchy labels. */
  setLang(lang: Lang): void {
    this.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Storage unavailable; the choice stays session-only.
    }
  }

  /**
   * Card meta for an announcement's parser field: "<parser> (<category>)"
   * for category announcements, the parser label otherwise, with the link
   * the card embeds.
   */
  categoryMeta(parserName: string): { text: string; href: string } {
    const node = this.nodeMap.get(parserName);
    if (node?.isParser) {
      return {
        text: node.label[this.lang],
        href: node.url ?? node.categories[0]?.url ?? "",
      };
    }
    const entry = this.categoryMap.get(parserName);
    if (entry) {
      const { parent, category } = entry;
      return {
        text:
          category.name === parent.name
            ? parent.label[this.lang]
            : `${parent.label[this.lang]} (${category.label[this.lang]})`,
        href: category.url,
      };
    }
    return { text: parserName, href: "" };
  }
}

export const store = new AppStore();
