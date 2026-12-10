/* HealthNote service worker: the site and the emergency card keep opening without internet.
   - pages, styles and scripts: from the network, but after 3 seconds of waiting (or with no network) from the saved copy;
   - libraries in vendor/, fonts and icons: from the saved copy (they are checked by SRI and change only with a new release);
   - requests to the Supabase server are never cached here; the card page keeps its own copy of the last opened cards.
   Bump VERSION when the list of files below changes. */
const VERSION = 'hn-v1';
const CORE = [
  './', 'index.html', 'privacy.html', 'manifest.webmanifest',
  'css/styles.css', 'css/fonts.css',
  'js/config.js', 'js/loader.js', 'js/preload.js', 'js/i18n.js', 'js/app.js',
  'fonts/onest-cyrillic-wght-normal.woff2', 'fonts/onest-cyrillic-ext-wght-normal.woff2', 'fonts/onest-latin-wght-normal.woff2',
  'fonts/fira-sans-extra-condensed-cyrillic-800-normal.woff2', 'fonts/fira-sans-extra-condensed-cyrillic-900-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const immutable = url => /\/(vendor|fonts|icons)\//.test(url.pathname);

async function fromCacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
  return res;
}

async function fromNetworkFirst(req) {
  const cache = await caches.open(VERSION);
  const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
  const slow = new Promise(r => setTimeout(r, 3000));
  try {
    const res = await Promise.race([net, slow.then(() => null)]);
    if (res) return res;
    const hit = await cache.match(req, {ignoreSearch: req.mode === 'navigate'});
    return hit || await net;
  } catch (err) {
    const hit = await cache.match(req, {ignoreSearch: req.mode === 'navigate'}) || (req.mode === 'navigate' && await cache.match('index.html'));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // the Supabase server and anything else outside the site
  e.respondWith(immutable(url) ? fromCacheFirst(req) : fromNetworkFirst(req));
});
