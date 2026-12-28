/* Service worker: same behaviour as before (network first, saved copy when offline),
   plus the Google fonts are kept after the first visit so the Arabic font also works offline.
   The "Download Quran" bar in Settings fills the "quran-offline-v1" cache; caches.match() below finds it. */
const CACHE_NAME = "quran-shell-v1";
const FONT_CACHE = "quran-fonts-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(req)) || Response.error())
    );
    return;
  }

  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === "opaque")) {
          const c = await caches.open(FONT_CACHE);
          c.put(req, res.clone());
        }
        return res;
      } catch (e) {
        return (await caches.match(req)) || Response.error();
      }
    })());
  }
});