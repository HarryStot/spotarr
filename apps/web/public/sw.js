// Spotarr's service worker. It only receives what Android's share sheet sends
// (the manifest's share_target): a form, that a page cannot read. The texts go
// on to /share in its address; the pictures wait in a cache for that page.
// Everything else goes to the network, as without it.

// Also in src/lib/pictures.ts.
const PICTURES = "shared-pictures";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { method, url } = event.request;
  if (method !== "POST" || new URL(url).pathname !== "/share") return;
  event.respondWith(receive(event.request));
});

async function receive(request) {
  const form = await request.formData();
  const query = new URLSearchParams();
  for (const name of ["title", "text", "url"]) {
    const value = form.get(name);
    if (typeof value === "string" && value) query.set(name, value);
  }
  const pictures = form.getAll("pictures").filter((file) => file instanceof File && file.size > 0);
  await caches.delete(PICTURES);
  if (pictures.length > 0) {
    const cache = await caches.open(PICTURES);
    for (const [position, picture] of pictures.entries()) {
      await cache.put(`/shared-pictures/${position}`, new Response(picture));
    }
    query.set("pictures", String(pictures.length));
  }
  return Response.redirect(new URL(`/share?${query}`, self.location.origin).href, 303);
}
