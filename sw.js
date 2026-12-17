// Offline support. Saves the app's files on the device so it works with no connection,
// e.g. when added to an iPhone home screen. Only runs over http(s), never from file://.
//
// App files: network first (so pushed changes show up straight away when online),
// falling back to the saved copy when offline or when the network takes over 3 seconds.
// Google Fonts: saved copy first, since font files never change.
//
// Adding a new file the app loads (e.g. another pack)? Add it to APP_FILES.

const CACHE = "kanji-cards-v1";
const APP_FILES = [
  "./",
  "index.html",
  "app.js",
  "style.css",
  "packs/n5.js",
  "packs/class-1.js",
  "manifest.json",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png"
];
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) event.respondWith(networkFirst(event));
  else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") event.respondWith(cacheFirst(req));
});

async function networkFirst(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const fromNetwork = fetch(req).then(res => {
    if (res.ok) return cache.put(req, res.clone()).then(() => res);
    return res;
  });
  event.waitUntil(fromNetwork.catch(() => {})); // let a slow download finish and refresh the saved copy
  const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  try {
    const res = await Promise.race([fromNetwork, timeout]);
    if (res) return res;
  } catch (e) { /* offline */ }
  const saved = await cache.match(req, { ignoreSearch: true })
    || (req.mode === "navigate" ? await cache.match("./") : undefined);
  return saved || fromNetwork;
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}
