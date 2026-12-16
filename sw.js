const cachePrefix = 'b1-themen-pwa-';
const cacheName = cachePrefix + 'v1';
const scope = new URL(self.registration.scope);
const resources = ['index.html', 'course.json', 'assets/oesd-speaking-answers.json'];
const cachedFiles = new Set(resources.map(path=>new URL(path,scope).pathname));

self.addEventListener('install', event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(resources)));
});

self.addEventListener('activate', event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith(cachePrefix) && key !== cacheName)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch', event=>{
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  const home = request.mode === 'navigate' && (url.pathname === scope.pathname ||
    url.pathname === new URL('index.html',scope).pathname);
  if (!home && !cachedFiles.has(url.pathname)) return;

  const key = home ? new URL('index.html',scope).href : url.origin + url.pathname;
  event.respondWith((async()=>{
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request);
      if (response.ok) {
        try { await cache.put(key,response.clone()); } catch {}
      }
      return response;
    } catch {
      return await cache.match(key) || Response.error();
    }
  })());
});
