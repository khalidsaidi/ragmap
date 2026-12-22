// RAGMap service worker: keeps the app usable offline and delivers "new servers" notifications.
// Pages are network-first (a fresh deploy always wins); the last good copy of a page is served when
// the network is down, and the offline page when nothing is saved. Versioned scripts (?v=<hash>) and
// icons are cache-first. The server list (/servers.json) is network-first with the saved copy as
// fallback, so search still works offline. /api/, /mcp and the sign-in paths are never intercepted.
// The site is plain multi-page HTML, so every in-app navigation reaches this worker; no client
// "keep-page" messages are needed.
const VERSION = 'v2';
const MAX_PAGES = 40;
const PAGE_CACHE = `ragmap-pages-${VERSION}`;
const ASSET_CACHE = `ragmap-assets-${VERSION}`;
const DATA_CACHE = `ragmap-data-${VERSION}`;
const OFFLINE_URL = '/offline'; // served from offline.html (cleanUrls)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' }))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ragmap-') && ![PAGE_CACHE, ASSET_CACHE, DATA_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function pageKey(url) {
  const u = new URL(url);
  return u.origin + u.pathname;
}

async function savePage(request, response) {
  // Only real HTML pages: a redirect or an error page must never replace a good copy.
  if (!response.ok || response.redirected || !(response.headers.get('content-type') || '').includes('text/html')) return;
  const cache = await caches.open(PAGE_CACHE);
  await cache.put(pageKey(request.url), response);
  const keys = (await cache.keys()).filter((r) => !r.url.endsWith(OFFLINE_URL));
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(old);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/mcp') return;
  // Sign-in and accounts are never cached or answered offline.
  if (url.pathname === '/ask' || url.pathname === '/account' || /^\/(oauth|connect|\.well-known|__)\//.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          event.waitUntil(savePage(request, response.clone()));
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(PAGE_CACHE);
          return (await cache.match(pageKey(request.url))) || (await cache.match(OFFLINE_URL)) || Response.error();
        })
    );
    return;
  }

  if (url.pathname === '/servers.json') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(DATA_CACHE).then((c) => c.put('/servers.json', copy)));
          }
          return response;
        })
        .catch(() => caches.open(DATA_CACHE).then((c) => c.match('/servers.json')).then((hit) => hit || Response.error()))
    );
    return;
  }

  if (url.searchParams.has('v') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(ASSET_CACHE).then((cache) =>
        cache.match(request).then((hit) => hit || fetch(request).then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        }))
      )
    );
  }
});

// Notifications (web push). The server sends {title, body, url, tag}.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'RAGMap', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-monochrome-96.png',
      tag: data.tag || undefined,
      data: { url: data.url || '/' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  target.searchParams.set('source', 'push');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (new URL(w.url).origin === target.origin && 'focus' in w) {
          return w.navigate(target.href).then((c) => (c || w).focus());
        }
      }
      return self.clients.openWindow(target.href);
    })
  );
});
