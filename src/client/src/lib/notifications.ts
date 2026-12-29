import type { AnnouncementSchema } from "../../../types/announcements.ts";
import { fetchHealth } from "./api.ts";
import { store } from "./stores.svelte.ts";

const POLL_INTERVAL = 30_000;

/**
 * Only announcements from the last week can be "new". The server only
 * fetches this window on refreshes, so anything older is pre-existing
 * backlog — notifying about it (e.g. through a filtered view) is noise.
 */
const RECENT_WINDOW = 7 * 24 * 60 * 60 * 1000;

let lastChecked: string | null = null;
let baselineDone = false;

/**
 * Starts the smart-polling loop: health is checked every 30 seconds and
 * announcements are only re-fetched when the server's lastChecked changes.
 */
export function startNotifications(): void {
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

    // First load: treat everything currently stored as already read.
    if (!baselineDone) {
      baselineDone = true;
      store.markAllRead();
      return;
    }

    const fresh = store.notifiableAnnouncements.filter(
      (announcement) =>
        announcement.id &&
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

function notify(items: AnnouncementSchema[]): void {
  if (
    !store.notificationsEnabled ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  for (const item of items.slice(0, 3)) {
    const parser = store.parserMap.get(item.parser);
    new Notification(item.title, {
      body: `${parser?.label ?? item.parser} · ${new Date(item.date).toLocaleString()}`,
      icon: "/icon.svg",
      ...(item.id ? { tag: item.id } : {}),
    });
  }

  if (items.length > 3) {
    new Notification(`${(items.length - 3).toString()} more announcements`, {
      icon: "/icon.svg",
    });
  }
}
