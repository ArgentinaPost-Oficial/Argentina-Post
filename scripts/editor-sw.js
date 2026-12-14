// Build replaces the version and shell digest with the ones for this release.
const cacheName = "argentina-post-editor-__VERSION__";
const shell = "/editor/";
const files = [
  shell,
  shell + "manifest.webmanifest",
  shell + "icon-192.png",
  shell + "icon-512.png",
  /* media */
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const response = await fetch(shell, { cache: "reload" });
      if (!response.ok) throw Error("Editor no disponible");
      const bytes = await response.clone().arrayBuffer();
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      if (digest !== "__SHELL_HASH__") throw Error("Despliegue en curso");
      await cache.addAll(
        files.slice(1).map((url) => new Request(url, { cache: url.startsWith("/ap-")?"force-cache":"reload" })),
      );
      await cache.put(shell, response);
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("argentina-post-editor-") && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "ACTIVATE") event.waitUntil(self.skipWaiting());
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  const key = url.pathname === shell + "index.html" ? shell : url.pathname;
  if (files.includes(key))
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (cache) => (await cache.match(key)) || fetch(event.request),
        ),
    );
});
