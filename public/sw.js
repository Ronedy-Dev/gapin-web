/*
 * Service worker de Gapin : il ne sert qu'à afficher « hors connexion ».
 * Il ne garde AUCUNE page, réponse d'API ni photo : les téléphones sont parfois partagés, et une boutique
 * fermée doit disparaître. Seuls la page hors connexion et le logo sont gardés.
 * Changer VERSION dès que l'un de ces deux fichiers change.
 * Coupure d'urgence : NEXT_PUBLIC_PWA=off (voir README).
 */
const VERSION = "gapin-hors-ligne-1";
const OFFLINE = "/hors-ligne";
const FILES = [OFFLINE, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name)));
      // La page est demandée pendant que le service worker démarre : pas d'attente sur un petit téléphone
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { pathname } = new URL(request.url);
  // Tout le reste (données, scripts, photos, back-office) suit son chemin normal, sans passer par ici
  if (request.mode === "navigate" && request.method === "GET") {
    if (pathname === "/equipe" || pathname.startsWith("/equipe/")) return;
    event.respondWith(
      (async () => {
        try {
          return (await event.preloadResponse) ?? (await fetch(request));
        } catch {
          return (await caches.match(OFFLINE)) ?? Response.error();
        }
      })(),
    );
  } else if (pathname === "/icons/icon-192.png") {
    event.respondWith(caches.match(request).then((kept) => kept ?? fetch(request)));
  }
});
