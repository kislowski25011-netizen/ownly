// Shows a page of our own when there is no connection. It stores that one page and nothing else:
// purchases never stay on the device, so logging out leaves nothing behind.
const language = new URL(self.location.href).searchParams.get("language") === "en" ? "en" : "de";
const CACHE = `ownly-offline-1-${language}`;
const PAGE = `/offline.${language}.html`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(PAGE, { cache: "reload" }))));
  self.skipWaiting();
});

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
        return (await caches.match(PAGE)) ?? Response.error();
      }
    })(),
  );
});
