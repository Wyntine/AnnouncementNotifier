/* Service worker: cache the app shell, network-first for everything else,
   plus Web Push delivery when the page is backgrounded or closed. */
const CACHE_NAME = "announcer-shell-v2";
const PUSH_DB_NAME = "announcer-push";
const PUSH_META_STORE = "meta";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(["/", "/index.html"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache API responses; the data changes on every refresh.
  if (request.method !== "GET" || url.pathname.startsWith("/api")) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached ?? caches.match("/")),
      ),
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function readPushMeta(key) {
  try {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(PUSH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(PUSH_META_STORE)) {
          request.result.createObjectStore(PUSH_META_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const value = await new Promise((resolve, reject) => {
      const transaction = db.transaction(PUSH_META_STORE, "readonly");
      const request = transaction.objectStore(PUSH_META_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return value;
  } catch {
    return undefined;
  }
}

async function writePushMeta(key, value) {
  try {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(PUSH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(PUSH_META_STORE)) {
          request.result.createObjectStore(PUSH_META_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(PUSH_META_STORE, "readwrite");
      transaction.objectStore(PUSH_META_STORE).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  } catch {
    // Best-effort; the page re-syncs on next foreground load.
  }
}

function normalizePayload(data) {
  const fallback = {
    kind: "new",
    title: "Announcement Notifier",
    body: "New announcements",
    tag: `push-${Date.now()}`,
    url: "/",
    announcementIds: [],
    lastChecked: Date.now(),
  };
  if (!data || typeof data !== "object") {
    return fallback;
  }
  return {
    ...fallback,
    ...(typeof data.title === "string" && data.title
      ? { title: data.title }
      : {}),
    ...(typeof data.body === "string" && data.body ? { body: data.body } : {}),
    ...(typeof data.tag === "string" && data.tag ? { tag: data.tag } : {}),
    ...(typeof data.url === "string" && data.url ? { url: data.url } : {}),
    ...(Array.isArray(data.announcementIds)
      ? {
          announcementIds: data.announcementIds.filter(
            (id) => typeof id === "string",
          ),
        }
      : {}),
    ...(typeof data.lastChecked === "number"
      ? { lastChecked: data.lastChecked }
      : {}),
  };
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let data;
      try {
        data = event.data ? event.data.json() : undefined;
      } catch {
        data = undefined;
      }
      const payload = normalizePayload(data);

      // Let any open page suppress the duplicate polling notification.
      try {
        const clients = await self.clients.matchAll({
          includeUncontrolled: true,
          type: "window",
        });
        for (const client of clients) {
          client.postMessage({ type: "announcer:push", payload });
        }
      } catch {
        // No clients to notify; the notification below still shows.
      }

      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: payload.tag,
        renotify: true,
        data: {
          url: payload.url,
          announcementIds: payload.announcementIds,
          lastChecked: payload.lastChecked,
        },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/";
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        includeUncontrolled: true,
        type: "window",
      });
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          try {
            await client.navigate(url);
          } catch {
            // Stay on the focused page.
          }
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keyResponse = await fetch("/api/push/vapid-public-key");
        if (!keyResponse.ok) {
          return;
        }
        const { publicKey } = await keyResponse.json();
        let subscription = event.newSubscription ?? null;
        if (!subscription) {
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }
        const json = subscription.toJSON();
        if (!json.keys?.p256dh || !json.keys?.auth) {
          return;
        }
        let deviceId = await readPushMeta("deviceId");
        if (typeof deviceId !== "string" || !deviceId) {
          deviceId =
            typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `device-${Date.now().toString()}-${Math.random().toString(36).slice(2)}`;
          await writePushMeta("deviceId", deviceId);
        }
        const stored = await readPushMeta("preferences");
        const preferences =
          stored &&
          typeof stored === "object" &&
          typeof stored.enabled === "boolean"
            ? stored
            : { enabled: true, lang: "tr", categories: [] };
        await fetch("/api/push/subscriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceId,
            subscription: {
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
            },
            preferences,
          }),
        });
      } catch {
        // The page re-syncs on next foreground load.
      }
    })(),
  );
});
