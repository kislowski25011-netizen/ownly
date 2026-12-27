// Shows a page of our own when there is no connection. It stores that page in both languages and nothing else:
// purchases never stay on the device, so logging out leaves nothing behind.
const CACHE = "ownly-offline-2";
const PAGES = ["/offline.de.html", "/offline.en.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PAGES.map((page) => new Request(page, { cache: "reload" })))),
  );
  self.skipWaiting();
});

async function offlinePage() {
  const cache = await caches.open(CACHE);
  // Written by features/install/install.tsx.
  const language = await (await cache.match("/offline-language"))?.text();
  return (await cache.match(language === "en" ? "/offline.en.html" : "/offline.de.html")) ?? Response.error();
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("ownly-offline-") && key !== CACHE) await caches.delete(key);
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) ?? (await fetch(event.request));
      } catch {
        return offlinePage();
      }
    })(),
  );
});
