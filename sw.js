// Service worker: guarda l'app a la memòria cau perquè funcioni sense connexió.
// Canvia el número de versió cada cop que pugis una versió nova de l'app
// (ha de coincidir amb APP_VERSION a index.html).
const CACHE = "spywalls-v20";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const PAGE_TIMEOUT_MS = 2500;

self.addEventListener("install", e => {
  // cache: "reload" = baixa sempre del servidor, sense fer servir la memòria del navegador
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Baixa del servidor i desa la còpia nova.
async function refresh(cache, url) {
  const r = await fetch(url, { cache: "no-store" });
  if (r.ok) await cache.put(url, r.clone());
  return r;
}

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const key = url.origin + url.pathname; // sense paràmetres

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = (await cache.match(key)) || (e.request.mode === "navigate" ? await cache.match("./index.html") : undefined);
    const net = refresh(cache, key);
    e.waitUntil(net.catch(() => {})); // deixa acabar la descàrrega encara que ja s'hagi respost

    if (!hit) return net;
    if (e.request.mode !== "navigate") return hit; // icones i manifest: còpia local i s'actualitza per sota

    // La pàgina: primer el servidor (sempre l'última versió). Si no hi ha xarxa o tarda massa, la còpia local.
    const fresh = await Promise.race([
      net.catch(() => null),
      new Promise(resolve => setTimeout(() => resolve(null), PAGE_TIMEOUT_MS))
    ]);
    return fresh && fresh.ok ? fresh : hit;
  })());
});
