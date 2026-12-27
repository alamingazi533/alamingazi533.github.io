// OneSignal v16 + privacy-scoped public-site cache worker
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");

const CACHE_PREFIX = "alamingazi533-public-site-";
const CACHE_NAME = CACHE_PREFIX + "v7";

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./404.html",
  "./about.html",
  "./privacy.html",
  "./terms.html"
];

const PUBLIC_ROOT_ASSETS = /^(?:professional\.css|site-app\.js|receipt-qr-fallback\.js|favicon(?:-[\w-]+)?\.(?:png|ico)|icon-[\w-]+\.(?:png|webp)|logo-[\w-]+\.(?:png|jpg|webp)|profile\.(?:jpg|webp))$/i;
const PUBLIC_POST_PAGE = /^\/p\/[a-f0-9]{8}\.html$/i;
const PUBLIC_ROOT_ASSET = /^\/[^/]+\.(?:css|js|png|jpg|jpeg|webp|gif|svg|ico|woff2?|ttf)$/i;

function isPublicCachePath(url) {
  const path = url.pathname;
  if (/\/admin(?:\.html|[-/])/i.test(path) || /(?:^|\/)(?:api|private|backup|trash|receipt|application|payment|customer|user)(?:\/|\.|$)/i.test(path)) {
    return false;
  }
  if (path === "/" || /\/(?:index|404|about|privacy|terms)\.html$/i.test(path)) return true;
  if (PUBLIC_POST_PAGE.test(path)) return true;
  if (!PUBLIC_ROOT_ASSET.test(path)) return false;
  const filename = path.slice(path.lastIndexOf("/") + 1);
  if (/\.json$/i.test(filename)) return filename.toLowerCase() === "manifest.json";
  if (/\.js$/i.test(filename)) return PUBLIC_ROOT_ASSETS.test(filename);
  if (/\.css$/i.test(filename)) return filename.toLowerCase() === "professional.css";
  return PUBLIC_ROOT_ASSETS.test(filename);
}

function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== "basic") return false;
  const cacheControl = (response.headers.get("Cache-Control") || "").toLowerCase();
  if (/(?:^|,)\s*(?:private|no-store)\b/.test(cacheControl)) return false;
  if (/\bvary\s*:\s*\*/i.test(response.headers.get("Vary") || "")) return false;
  return true;
}

async function cachePublicResponse(request, response) {
  if (!isCacheableResponse(response)) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response.clone());
}

async function matchOwnCache(request) {
  const cache = await caches.open(CACHE_NAME);
  return cache.match(request);
}

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          // Only this site's uniquely namespaced cache versions are eligible for cleanup.
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (!isPublicCachePath(url)) return;

  // Query-string variants are not persisted; public share URLs still use the
  // normal network-first path and fall back to the public app shell offline.
  const cacheRequest = new Request(event.request, { cache: "no-store" });
  event.respondWith(
    fetch(event.request)
      .then(async response => {
        try {
          if (!url.search && !url.hash) await cachePublicResponse(cacheRequest, response);
        } catch (_) {
          // A cache write failure must never prevent the network response.
        }
        return response;
      })
      .catch(async () => {
        const cached = !url.search && !url.hash ? await matchOwnCache(cacheRequest) : null;
        if (cached) return cached;
        if (url.pathname === "/" || /\/(?:index|404)\.html$/i.test(url.pathname)) {
          return (await matchOwnCache("./index.html")) || Response.error();
        }
        return Response.error();
      })
  );
});
