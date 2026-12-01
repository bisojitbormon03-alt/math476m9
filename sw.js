/* Math476m9 service worker
 * - Network-first for page navigations (users always get the newest app when online),
 *   with the cached app shell as an offline fallback.
 * - Stale-while-revalidate for same-origin icons/manifest only.
 * - Everything else (Firebase, Google sign-in, ad scripts, the Master Coin backend,
 *   non-GET requests, same-origin JS such as firebase.js) is NOT intercepted.
 * - Never caches API responses or user data.
 */
const VERSION = 'v1';
const CACHE = 'm476m9-shell-' + VERSION;
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
const STATIC_RE = /\.(?:png|ico|svg|webmanifest)$|\/manifest\.json$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(SHELL.map((u) => cache.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('m476m9-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === new URL('sw.js', self.location.href).pathname) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() =>
        caches.match('./index.html').then((hit) => hit || caches.match('./')).then((hit) =>
          hit || new Response('You are offline. Please reconnect and try again.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          })
        )
      )
    );
    return;
  }

  if (STATIC_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          const net = fetch(req).then((res) => {
            if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
            return res;
          }).catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});
