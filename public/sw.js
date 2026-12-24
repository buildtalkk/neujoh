const scope = new URL(self.registration.scope)
const cacheName = 'neujoh-static-v2-' + scope.pathname
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(
  caches.delete('neujoh-static-v1-' + scope.pathname).then(() => self.clients.claim())
))
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== scope.origin || url.search || event.request.headers.has('Authorization')) return
  const path = url.pathname.slice(scope.pathname.length)
  if (!url.pathname.startsWith(scope.pathname) || !/^(assets\/[\w.-]+\.(js|css|woff2)|icon-(192|512)\.png)$/.test(path)) return
  event.respondWith(caches.open(cacheName).then(async cache => {
    const cached = await cache.match(event.request)
    if (cached) return cached
    const response = await fetch(event.request)
    if (response.ok && response.type === 'basic') await cache.put(event.request, response.clone())
    return response
  }))
})
