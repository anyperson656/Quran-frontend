/* Service worker.
   - Site files: network first, BUT if the network is slow or half-dead (weak signal, wifi without internet)
     it gives up after 3 seconds and uses the saved copy, so the site never hangs.
   - Google fonts: the saved copy is used straight away (and refreshed in the background).
   The "Download Quran" bar in Settings fills the "quran-offline-v1" cache; caches.match() below finds it. */
const CACHE_NAME = "quran-shell-v1";
const FONT_CACHE = "quran-fonts-v1";
const WAIT_MS = 3000;

self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });

function networkFirst(req) {
  const net = fetch(req);
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), WAIT_MS));
  return Promise.race([net, timeout]).catch(async () => {
    const saved = await caches.match(req);
    if (saved) return saved;
    return net.catch(() => Response.error()); // nothing saved: keep waiting for the network
  });
}

async function fontFetch(req) {
  const cache = await caches.open(FONT_CACHE);
  const saved = await cache.match(req);
  const refresh = fetch(req).then((res) => {
    if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
    return res;
  });
  if (saved) { refresh.catch(() => {}); return saved; }
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), 4000));
  return Promise.race([refresh, timeout]).catch(() => Response.error());
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
    return;
  }
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    event.respondWith(fontFetch(req));
  }
});

/* prayer alerts: tapping the notification opens the Direction & Prayers page */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ("focus" in c) return c.focus(); }
      return self.clients.openWindow("./#/direction");
    })
  );
});