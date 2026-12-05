// Vaidore service worker: tinklas pirmiausia (visada naujausia versija), be ryšio - paskutinė išsaugota kopija.
// Keičiant CACHE pavadinimą, telefonai išmeta seną kopiją. Duomenų bazė ir apmokėjimas (Supabase) - kitas adresas, neliečiami.
// v51b: tvarkomi tik puslapiai (navigacija) - nuotraukos, scenarijai ir šriftai eina tiesiai į naršyklės talpyklą
// (img/o, assets - immutable), kad telefonas nekopijuotų kiekvienos nuotraukos į Cache Storage (lėtino ir pildė atmintį).
const CACHE = "vaidore-v13";
// Santykiniai keliai - veikia ir svetainės šaknyje, ir GitHub Pages poaplankyje (/vaidore/)
const CORE = ["./", "manifest.webmanifest", "favicon.svg", "icons/icon-192.png"];
const HOME = new URL("./", self.registration.scope).href;

self.addEventListener("install", e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("vaidore-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || req.mode !== "navigate") return;
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match(HOME)))
  );
});
