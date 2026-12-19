// Service worker: makes the app installable and usable offline.
// Network first (so updates arrive), cache as fallback. API calls are never cached.
const CACHE = "business-app-v1";
const SHELL = [
  "./",
  "./css/app.css",
  "./fonts/geist-latin-ext-wght-normal.woff2",
  "./fonts/geist-latin-wght-normal.woff2",
  "./fonts/geist-mono-latin-ext-wght-normal.woff2",
  "./fonts/geist-mono-latin-wght-normal.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./js/demo.js",
  "./js/icons.js",
  "./js/lib/ares.js",
  "./js/lib/czpay.js",
  "./js/lib/mail.js",
  "./js/lib/merge.js",
  "./js/lib/qrcode.mjs",
  "./js/main.js",
  "./js/modules/calendar.js",
  "./js/modules/clients.js",
  "./js/modules/dashboard.js",
  "./js/modules/docs.js",
  "./js/modules/files.js",
  "./js/modules/finance.js",
  "./js/modules/invoices.js",
  "./js/modules/leads.js",
  "./js/modules/notes.js",
  "./js/modules/projects.js",
  "./js/modules/quotes.js",
  "./js/modules/settings.js",
  "./js/modules/tasks.js",
  "./js/modules/templates.js",
  "./js/modules/time.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/util.js",
  "./manifest.webmanifest"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((m) => m || (req.mode === "navigate" ? caches.match("./") : Response.error())))
  );
});
