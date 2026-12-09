// Serves decrypted items from Cache Storage at  <site>/v/<id>/...
// Content only exists in this browser after the correct password was entered.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname + 'v/')) return;
  const rest = url.pathname.slice(scope.pathname.length + 2);        // "<id>/<path>"
  const id = decodeURIComponent(rest.split('/')[0]);
  url.search = ''; url.hash = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  event.respondWith((async () => {
    const cache = await caches.open('vault-' + id);
    const hit = await cache.match(url.href);
    if (hit) return hit;
    if (event.request.mode === 'navigate') {
      // Not unlocked on this device (or locked again): send to the dashboard prompt.
      return Response.redirect(scope.href + 'index.html#item=' + encodeURIComponent(id), 302);
    }
    return new Response('Locked', { status: 404 });
  })());
});
