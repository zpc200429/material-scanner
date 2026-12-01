"use strict";

const cachePrefix = "material-scanner-";
const cacheName = cachePrefix + "github-1.2.4-effects";
const assets = ["index.html", "style.css", "effects.css", "scan.js", "app.js", "effects.js", "install.js", "app.webmanifest", "icon.svg"];
const urls = assets.map((asset) => new URL(asset, self.registration.scope).href);
const home = urls[0];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(urls)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  const isHome = request.mode === "navigate" && url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === new URL(home).pathname);
  if (!isHome && !urls.includes(request.url)) return;
  // Cache only the shipped UI. Selected images and generated PDFs never enter it.
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const saved = await cache.match(isHome ? home : request);
    // Network-first with cache fallback: shipped UI updates reach users immediately,
    // while offline visits still work from the last good cache.
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) cache.put(isHome ? home : request, fresh.clone());
      return fresh;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
