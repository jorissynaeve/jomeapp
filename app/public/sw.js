/* JomeApp service worker: app-shell cache zodat de app ook offline (of bij slecht bereik) start.
 * - Navigatie: netwerk eerst, maar bij trage/ontbrekende verbinding (>3 s) meteen de gecachte versie.
 * - Gehashte bestanden (/_expo/...), iconen, manifest: cache eerst.
 * - /api/files/ (logo's): cache eerst, anders ophalen en bewaren.
 * - De rest van /api/ en /_/ (PocketBase) wordt NIET onderschept: data-sync is de taak van de app zelf.
 * Nieuwe versie: bij elke geslaagde navigatie wordt de shell ververst en worden verouderde /_expo/-bestanden opgeruimd.
 */
const SHELL = "jome-shell-v2";
const FILES = "jome-files-v1"; // logo's (winkelcatalogus en eigen kaartlogo's) zodat de kaarten offline mooi blijven
const NAV_TIMEOUT_MS = 3000;

const refs = (html) => {
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="(\/[^"#?]*)"/g)) urls.add(m[1]);
  return [...urls].filter((u) => !u.startsWith("/api/") && !u.startsWith("/_/"));
};

async function refreshShell(cache, response) {
  const html = await response.clone().text();
  await cache.put("/", response);
  const wanted = refs(html);
  await Promise.allSettled(wanted.map((u) => cache.match(u).then((hit) => hit || cache.add(u))));
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (p.startsWith("/_expo/") && !wanted.includes(p)) await cache.delete(req);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      const res = await fetch("/", { cache: "reload" });
      if (res.ok) await refreshShell(cache, res);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== SHELL && k !== FILES) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/files/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(FILES);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_/")) return;

  if (req.mode === "navigate") {
    event.respondWith(navigate(req));
    return;
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && (url.pathname.startsWith("/_expo/") || url.pathname.startsWith("/icons/"))) cache.put(req, res.clone());
      return res;
    })(),
  );
});

async function navigate(req) {
  const cache = await caches.open(SHELL);
  const cached = await cache.match("/");
  const network = fetch(req).then(async (res) => {
    if (res.ok) await refreshShell(cache, res.clone());
    return res;
  });
  if (!cached) return network;
  // Zonder verbinding of bij lie-fi: na NAV_TIMEOUT_MS de gecachte shell tonen.
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NAV_TIMEOUT_MS));
  return Promise.race([network.catch(() => cached), timeout]);
}
