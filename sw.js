/* HealthNote без интернета: копия сайта и экстренной карточки остаётся на телефоне.
   Всё берётся из сети, а если сети нет или она молчит 3 секунды, из сохранённой копии. Поэтому после обновления
   сайта люди сразу видят новую версию и номер версии здесь менять не нужно. Шрифты не меняются и берутся из копии сразу.
   Запросы к серверу Supabase здесь не сохраняются: копии открытых карточек хранит сама страница (см. app.js). */
const CACHE = 'hn-site';
/* нужно для карточки: всё это телефон уже загрузил, когда её открыл */
const CARD = ['./', 'assets/css/style.css', 'assets/js/config.js', 'assets/js/i18n.js', 'assets/js/app.js', 'vendor/qrcode.min.js',
  'assets/fonts/geologica-cyrillic-wght-normal.woff2', 'assets/fonts/geologica-latin-wght-normal.woff2', 'assets/fonts/geologica-cyrillic-ext-wght-normal.woff2'];
/* остальное сохраняется, если человек открыл сам сайт */
const SITE = ['privacy.html', 'assets/js/privacy.js', 'manifest.webmanifest', 'assets/img/icon.svg', 'assets/img/bracelet.webp', 'assets/js/bracelet.js', 'vendor/three.min.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CARD)).then(() => self.skipWaiting())));
/* хранилище общее для всех сайтов на этом адресе github.io, поэтому стираем только свои старые копии */
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('hn-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'site') e.waitUntil(caches.open(CACHE).then(async c => { for (const f of SITE) if (!await c.match(f)) await c.add(f); }).catch(() => {})); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(answer(e, req));
});
async function answer(e, req) {
  const cache = await caches.open(CACHE), page = req.mode === 'navigate';
  const saved = () => cache.match(req, { ignoreSearch: page }).then(hit => hit || (page ? cache.match('./') : undefined));
  if (/\.woff2$/.test(new URL(req.url).pathname)) { const hit = await saved(); if (hit) return hit; }
  const net = fetch(req).then(res => { if (res.ok && res.status === 200) e.waitUntil(cache.put(req, res.clone())); return res; });
  try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))]); }
  catch (err) { return (await saved()) || net; }
}
