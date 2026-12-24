// Network-first for every GET. The cache is only an offline fallback: a
// cache-first version kept serving stale chunks across rebuilds (2b6c359).
//
// Cache Storage is shared across the origin. When bumping CACHE_NAME, add the
// previous name to RETIRED_CACHE_NAMES so activation removes its old chunks.
const CACHE_NAME = 'animovi-v3'
const RETIRED_CACHE_NAMES = ['vrm-tuber-v1', 'animovi-v1', 'animovi-v2']

const PRECACHE_ASSETS = ['/']

// Cache.put() rejects a 206 partial response, which a media Range request gets.
function isCacheable(response) {
  return response.status === 200
}

// Each build names its files after their content, so a changed page marks a new build.
// Files that the new page still names stay, because the browser may not request them again.
async function dropOldBuild(page) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match('/')
  if (!cached || cached.headers.get('etag') === page.headers.get('etag')) return
  const html = await page.text()
  const old = (await cache.keys()).filter(({ url }) => !html.includes(new URL(url).pathname))
  await Promise.all(old.map((request) => cache.delete(request)))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => RETIRED_CACHE_NAMES.includes(key))
          .map((key) => caches.delete(key))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  // Cache.put() rejects non-GET requests, so the browser handles them directly.
  if (event.request.method !== 'GET') return

  // The app has one page. Each online navigation replaces the offline shell,
  // so the shell matches the chunks that this visit caches.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(async (response) => {
          if (isCacheable(response)) {
            const clone = response.clone()
            // Finish before the page loads, so that its own files stay in the cache.
            await dropOldBuild(response.clone()).catch(() => {})
            caches.open(CACHE_NAME).then((cache) => cache.put('/', clone))
          }
          return response
        })
        .catch(() => caches.match('/', { cacheName: CACHE_NAME }))
    )
    return
  }

  // Cross-origin responses, such as the MediaPipe WASM and models, stay out of
  // the cache.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (
          isCacheable(response) &&
          event.request.url.startsWith(self.location.origin)
        ) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
        }
        return response
      })
      .catch(() =>
        caches.match(event.request, { cacheName: CACHE_NAME }).then((cached) => {
          if (cached) return cached
          return Response.error()
        })
      )
  )
})
