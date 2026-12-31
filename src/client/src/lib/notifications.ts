import type { AnnouncementSchema } from "../../../types/announcements.ts";
import type { UpdatedAnnouncement } from "../../../types/api.ts";
import { fetchHealth, fetchUpdates } from "./api.ts";
import { store } from "./stores.svelte.ts";

const POLL_INTERVAL = 5 * 60 * 1000; // 5 minutes

/**
 * Only announcements from the last 5 days can be "new" (matching
 * ANNOUNCEMENT_AGE_DAYS on the server). The server only fetches this
 * window on refreshes, so anything older is pre-existing backlog —
 * notifying about it (e.g. through a filtered view) is noise.
 */
const RECENT_WINDOW = 5 * 24 * 60 * 60 * 1000;

const LAST_UPDATE_KEY = "announcer:last-update-notified";

let lastChecked: string | null = null;
let baselineDone = false;

/**
 * Announcement ids already announced by a Web Push that reached this page
 * through the service worker. Polling skips them so a foreground page does
 * not re-notify what the push already showed.
 */
const pushSeenIds = new Set<string>();
let pushDedupInstalled = false;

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
      for (const id of data.payload.announcementIds) {
        if (typeof id === "string") {
          pushSeenIds.add(id);
        }
      }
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

/**
 * Starts the smart-polling loop: health is checked every 5 minutes and
 * announcements are only re-fetched when the server's lastChecked changes.
 */
export function startNotifications(): void {
  installPushDedupListener();
  void poll();
  setInterval(() => void poll(), POLL_INTERVAL);
}

export async function requestNotificationPermission(): Promise<void> {
  if ("Notification" in window && Notification.permission === "default") {
    await Notification.requestPermission();
  }
}

async function poll(): Promise<void> {
  try {
    const health = await fetchHealth();
    if (health.lastChecked === lastChecked) {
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
      return;
    }

    const fresh = store.notifiableAnnouncements.filter(
      (announcement) =>
        announcement.id &&
        !pushSeenIds.has(announcement.id) &&
        !store.isRead(announcement) &&
        announcement.date >= Date.now() - RECENT_WINDOW,
    );
    if (fresh.length > 0) {
      notify(fresh);
    }
  } catch {
    // Polling failures are transient; the next tick retries.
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
    return;
  }

  const notifiable = updates.filter(
    (update) =>
      (update.id === undefined || !pushSeenIds.has(update.id)) &&
      (store.notifyCategories.size === 0 ||
        store.notifyCategories.has(update.parser)),
  );
  if (notifiable.length > 0) {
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
