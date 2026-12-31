import type {
  PushPreferences,
  PushSubscriptionRequest,
} from "../../../types/api.ts";
import {
  fetchVapidPublicKey,
  registerPushSubscription,
  removePushSubscription,
  updatePushPreferences,
} from "./api.ts";
import { store } from "./stores.svelte.ts";

const DEVICE_ID_KEY = "announcer:push-device-id";
const PUSH_DB_NAME = "announcer-push";
const PUSH_META_STORE = "meta";

export function isPushSupported(): boolean {
  return (
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) {
      return existing;
    }
  } catch {
    // Storage unavailable; generate an ephemeral id for this session.
  }
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `device-${Date.now().toString()}-${Math.random().toString(36).slice(2)}`;
  try {
    localStorage.setItem(DEVICE_ID_KEY, id);
  } catch {
    // Storage unavailable; the id stays session-only.
  }
  return id;
}

function currentPreferences(): PushPreferences {
  return {
    enabled: store.notificationsEnabled,
    lang: store.lang,
    categories: [...store.notifyCategories],
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * The service worker cannot read localStorage, so the device id and
 * preferences are mirrored into IndexedDB for its
 * `pushsubscriptionchange` handler. Best-effort: failures only mean the
 * worker falls back to defaults and the page re-syncs on next load.
 */
async function writePushMeta(key: string, value: unknown): Promise<void> {
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(PUSH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(PUSH_META_STORE)) {
          request.result.createObjectStore(PUSH_META_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(PUSH_META_STORE, "readwrite");
      transaction.objectStore(PUSH_META_STORE).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  } catch {
    // IndexedDB unavailable; the page-side sync remains the source of truth.
  }
}

function persistForWorker(preferences: PushPreferences): void {
  void writePushMeta("deviceId", getDeviceId());
  void writePushMeta("preferences", preferences);
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

function toSubscriptionRequest(
  deviceId: string,
  subscription: PushSubscription,
  preferences: PushPreferences,
): PushSubscriptionRequest | null {
  const json = subscription.toJSON();
  const endpoint = json["endpoint"];
  const p256dh = json.keys?.["p256dh"];
  const auth = json.keys?.["auth"];
  if (!endpoint || !p256dh || !auth) {
    return null;
  }
  return {
    deviceId,
    subscription: {
      endpoint,
      keys: { p256dh, auth },
    },
    preferences,
  };
}

/**
 * Creates (or re-registers) the push subscription and stores it on the
 * server. No-op unless push is supported and permission is granted.
 */
export async function subscribePush(): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") {
    return false;
  }
  const registration = await getRegistration();
  if (!registration) {
    return false;
  }
  const preferences = currentPreferences();
  persistForWorker(preferences);

  try {
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const { publicKey } = await fetchVapidPublicKey();
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    const body = toSubscriptionRequest(
      getDeviceId(),
      subscription,
      preferences,
    );
    if (!body) {
      return false;
    }
    await registerPushSubscription(body);
    return true;
  } catch {
    return false;
  }
}

/**
 * Pushes the current notification preferences to the server, creating the
 * subscription first if needed. Called after the mute switch, filter, or
 * language changes. No-op when notifications are off or permission is not
 * granted — unsubscribing is handled by `unsubscribePush`.
 */
export async function syncPushPreferences(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== "granted") {
    return;
  }
  const preferences = currentPreferences();
  if (!preferences.enabled) {
    return;
  }
  persistForWorker(preferences);

  const registration = await getRegistration();
  if (!registration) {
    return;
  }
  let subscription: PushSubscription | null;
  try {
    subscription = await registration.pushManager.getSubscription();
  } catch {
    return;
  }
  if (!subscription) {
    await subscribePush();
    return;
  }
  try {
    await updatePushPreferences({
      deviceId: getDeviceId(),
      endpoint: subscription.endpoint,
      preferences,
    });
  } catch {
    // Unknown to the server (e.g. the worker re-registered it); re-register.
    const body = toSubscriptionRequest(
      getDeviceId(),
      subscription,
      preferences,
    );
    if (body) {
      try {
        await registerPushSubscription(body);
      } catch {
        // Best-effort; the next foreground sync retries.
      }
    }
  }
}

/** Removes the server-side subscription and unsubscribes the browser. */
export async function unsubscribePush(): Promise<void> {
  if (!isPushSupported()) {
    return;
  }
  const registration = await getRegistration();
  if (!registration) {
    return;
  }
  let subscription: PushSubscription | null;
  try {
    subscription = await registration.pushManager.getSubscription();
  } catch {
    return;
  }
  if (!subscription) {
    return;
  }
  try {
    await removePushSubscription({
      deviceId: getDeviceId(),
      endpoint: subscription.endpoint,
    });
  } catch {
    // The server copy may already be gone; still drop the browser side.
  }
  try {
    await subscription.unsubscribe();
  } catch {
    // Already unsubscribed.
  }
}
