export function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) {
    return;
  }
  // Registered in dev as well: Firefox only offers "Install" for sites
  // with a manifest and an active service worker.
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // Registration failures are non-fatal.
  });
}
