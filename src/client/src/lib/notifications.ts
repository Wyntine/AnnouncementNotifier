import type { AnnouncementSchema } from "../../../types/announcements.ts";
import type { UpdatedAnnouncement } from "../../../types/api.ts";
import { fetchHealth, fetchUpdates } from "./api.ts";
import { store } from "./stores.svelte.ts";

const POLL_INTERVAL = 60 * 1000; // 1 minute, while the app is visible

/**
 * Only announcements from the last 5 days can be "new" (matching
 * ANNOUNCEMENT_AGE_DAYS on the server). The server only fetches this
 * window on refreshes, so anything older is pre-existing backlog —
 * notifying about it (e.g. through a filtered view) is noise.
 */
const RECENT_WINDOW = 5 * 24 * 60 * 60 * 1000;

const LAST_UPDATE_KEY = "announcer:last-update-notified";
const NOTIFIED_KEY = "announcer:notified-ids";
const MAX_NOTIFIED_IDS = 1000;

let lastChecked: string | null = null;
let baselineDone = false;

/**
 * Announcement ids already notified — by polling, by an update check, or by
 * a Web Push forwarded by the service worker. Persisted so a refresh (manual
 * or automatic) never re-notifies an announcement the user has already
 * been told about, even if they have not marked it read. "Unread" alone
 * cannot gate notifications: it only means "not marked read", which stays
 * true for announcements the user already received.
 */
let notifiedIds = loadNotifiedIds();
let pushDedupInstalled = false;

function loadNotifiedIds(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(NOTIFIED_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? new Set(
          parsed.filter((item): item is string => typeof item === "string"),
        )
      : new Set();
  } catch {
    return new Set();
  }
}

function markNotified(ids: Iterable<string>): void {
  let changed = false;
  for (const id of ids) {
    if (id && !notifiedIds.has(id)) {
      notifiedIds.add(id);
      changed = true;
    }
  }
  if (!changed) {
    return;
  }
  if (notifiedIds.size > MAX_NOTIFIED_IDS) {
    notifiedIds = new Set([...notifiedIds].slice(-MAX_NOTIFIED_IDS));
  }
  try {
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...notifiedIds]));
  } catch {
    // Storage unavailable; dedup still works for this session.
  }
}

function installPushDedupListener(): void {
  if (pushDedupInstalled || !("serviceWorker" in navigator)) {
    return;
  }
  pushDedupInstalled = true;
  navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
    const data: unknown = event.data;
    if (
      typeof data === "object" &&
      data !== null &&
      "type" in data &&
      data.type === "announcer:push" &&
      "payload" in data &&
      typeof data.payload === "object" &&
      data.payload !== null &&
      "announcementIds" in data.payload &&
      Array.isArray(data.payload.announcementIds)
    ) {
      markNotified(
        data.payload.announcementIds.filter(
          (id): id is string => typeof id === "string",
        ),
      );
    }
  });
}

function loadLastUpdateNotified(): number | null {
  try {
    const raw = localStorage.getItem(LAST_UPDATE_KEY);
    const parsed = raw === null ? Number.NaN : Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  } catch {
    // Storage unavailable; fall through and treat every update as new.
  }
  return null;
}

function persistLastUpdateNotified(timestamp: number): void {
  try {
    localStorage.setItem(LAST_UPDATE_KEY, String(timestamp));
  } catch {
    // Storage unavailable; the timestamp stays session-only.
  }
}

let pollTimer: ReturnType<typeof setInterval> | null = null;
let pollInFlight = false;
let notificationsStarted = false;

function isVisible(): boolean {
  return document.visibilityState !== "hidden";
}

function startPollTimer(): void {
  if (pollTimer !== null) {
    return;
  }
  pollTimer = setInterval(() => {
    if (isVisible()) {
      void poll();
    }
  }, POLL_INTERVAL);
}

function stopPollTimer(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function onVisibilityChange(): void {
  if (isVisible()) {
    // Catch up on any refresh missed while backgrounded; Web Push covers
    // background delivery, so polling only runs while the app is open.
    void poll();
    startPollTimer();
  } else {
    stopPollTimer();
  }
}

/**
 * Starts the smart-polling loop: health is checked every minute while the
 * app is visible, and announcements are only re-fetched when the server's
 * lastChecked changes. Polling pauses when the page is hidden and resumes
 * (with an immediate catch-up poll) when it comes back to the foreground.
 */
export function startNotifications(): void {
  if (notificationsStarted) {
    return;
  }
  notificationsStarted = true;
  installPushDedupListener();
  document.addEventListener("visibilitychange", onVisibilityChange);
  if (isVisible()) {
    void poll();
    startPollTimer();
  }
}

export function stopNotifications(): void {
  notificationsStarted = false;
  document.removeEventListener("visibilitychange", onVisibilityChange);
  stopPollTimer();
  store.polling = false;
}

export async function requestNotificationPermission(): Promise<void> {
  if ("Notification" in window && Notification.permission === "default") {
    await Notification.requestPermission();
  }
}

/**
 * Forces a reload even when the server reports no new refresh, for manual
 * pull-to-refresh. Regular polls skip the reload when lastChecked is
 * unchanged.
 */
export function refreshNow(): Promise<void> {
  return poll(true);
}

async function poll(force = false): Promise<void> {
  if (!isVisible() || pollInFlight) {
    return;
  }
  pollInFlight = true;
  store.polling = true;
  try {
    const health = await fetchHealth();
    if (!force && health.lastChecked === lastChecked) {
      return;
    }
    lastChecked = health.lastChecked;

    await store.loadAnnouncements();

    // First load: skip the notification pass. The first-login logic already
    // treats the backlog as read; fresh announcements notify on later polls.
    const firstPass = !baselineDone;
    baselineDone = true;

    await pollUpdates(firstPass);

    if (firstPass) {
      // Everything already on screen has been seen; baseline it so later
      // polls (including a manual refresh) do not notify about it.
      markNotified(
        store.announcements.flatMap((announcement) =>
          announcement.id ? [announcement.id] : [],
        ),
      );
      return;
    }

    const fresh = store.notifiableAnnouncements.filter(
      (announcement) =>
        announcement.id &&
        !notifiedIds.has(announcement.id) &&
        !store.isRead(announcement) &&
        announcement.date >= Date.now() - RECENT_WINDOW,
    );
    if (fresh.length > 0) {
      markNotified(
        fresh.flatMap((announcement) =>
          announcement.id ? [announcement.id] : [],
        ),
      );
      notify(fresh);
    }
  } catch {
    // Polling failures are transient; the next tick retries.
  } finally {
    pollInFlight = false;
    store.polling = false;
  }
}

/**
 * Checks for silently edited announcements since the last notification pass.
 * Updated ids are flipped back to unread regardless of notification state;
 * the browser notification itself only fires after the first pass.
 */
async function pollUpdates(firstPass: boolean): Promise<void> {
  const since = loadLastUpdateNotified() ?? store.firstLogin;
  let updates: UpdatedAnnouncement[];
  try {
    updates = (await fetchUpdates(since)).updates;
  } catch {
    // Transient failure: keep the old window and retry on the next tick.
    return;
  }
  persistLastUpdateNotified(Date.now());

  if (updates.length === 0) {
    return;
  }

  for (const update of updates) {
    if (update.id) {
      store.markUnread(update.id);
    }
  }

  if (firstPass) {
    markNotified(updates.flatMap((update) => (update.id ? [update.id] : [])));
    return;
  }

  const notifiable = updates.filter(
    (update) =>
      (update.id === undefined || !notifiedIds.has(update.id)) &&
      (store.notifyCategories.size === 0 ||
        store.notifyCategories.has(update.parser)),
  );
  if (notifiable.length > 0) {
    // Record before notifying so the fresh-announcement pass below does not
    // also fire for an announcement already announced as updated.
    markNotified(
      notifiable.flatMap((update) => (update.id ? [update.id] : [])),
    );
    notifyUpdates(notifiable);
  }
}

function notify(items: AnnouncementSchema[]): void {
  if (
    !store.notificationsEnabled ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  for (const item of items.slice(0, 3)) {
    new Notification(item.title, {
      body: `${store.categoryMeta(item.parser).text} · ${new Date(item.date).toLocaleString(store.locale)}`,
      icon: "/icon-192.png",
      ...(item.id ? { tag: item.id } : {}),
    });
  }

  if (items.length > 3) {
    new Notification(`${(items.length - 3).toString()} more announcements`, {
      icon: "/icon-192.png",
    });
  }
}

function notifyUpdates(items: UpdatedAnnouncement[]): void {
  if (
    !store.notificationsEnabled ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  const prefix = store.lang === "tr" ? "Güncellendi" : "Updated";

  for (const item of items.slice(0, 3)) {
    new Notification(item.title, {
      body: `${prefix} · ${store.categoryMeta(item.parser).text} · ${new Date(item.date).toLocaleString(store.locale)}`,
      icon: "/icon-192.png",
      // The timestamp keeps repeated edits on the same announcement from
      // being collapsed into one notification.
      tag: `${item.id}-${String(item.updatedAt)}`,
    });
  }

  if (items.length > 3) {
    new Notification(
      `${(items.length - 3).toString()} more updated announcements`,
      { icon: "/icon-192.png" },
    );
  }
}
