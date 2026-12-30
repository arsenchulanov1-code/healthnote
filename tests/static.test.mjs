// Быстрые проверки без браузера: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import vm from 'node:vm';

const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(root + p, 'utf8');
const run = (p, ctx) => { vm.runInNewContext(read(p), ctx); return ctx.window; };
const T = run('assets/js/i18n.js', {window: {}}).HN_TEXT;
const html = read('index.html'), app = read('assets/js/app.js');

test('каждый текст есть на трёх языках', () => {
  const ru = Object.keys(T.ru).sort();
  for (const l of ['kk', 'en']) assert.deepEqual(Object.keys(T[l]).sort(), ru, l);
});

test('подстановки вида {name} одинаковы на всех языках', () => {
  const marks = v => JSON.stringify(v).match(/\{[a-z]+\}/g)?.sort() ?? [];
  for (const k of Object.keys(T.ru)) for (const l of ['kk', 'en']) assert.deepEqual(marks(T[l][k]), marks(T.ru[k]), `${l}.${k}`);
});

test('у каждого ключа из index.html есть текст, и русский текст в разметке совпадает со словарём', () => {
  const used = [...html.matchAll(/data-(?:i|i-aria|i-ph|i-title|local)="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(used.filter(k => !(k in T.ru)), []);
  const plain = v => v.replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
  for (const [, k, text] of html.matchAll(/data-i="([^"]+)"[^>]*>([^<]+)</g)) if (!(CLOUD_ONLY.has(k))) assert.equal(plain(text), T.ru[k], k);
});
const CLOUD_ONLY = new Set(['noteLocal']);   // подпись меняет app.js

test('каждый ключ, который запрашивает app.js, есть в словаре', () => {
  const used = [...app.matchAll(/\bt\('([A-Za-z0-9]+)'\)/g)].map(m => m[1]);
  assert.ok(used.length > 40);
  assert.deepEqual(used.filter(k => !(k in T.ru)), []);
});

test('страницы не берут скрипты, стили и шрифты с чужих сайтов', () => {
  for (const page of ['index.html', 'privacy.html']) {
    const h = read(page);
    assert.doesNotMatch(h, /<script[^>]+src="https?:/, page);
    assert.doesNotMatch(h, /<link[^>]+rel="stylesheet"[^>]+href="https?:/, page);
    assert.doesNotMatch(h, /<script>/, `${page}: встроенные скрипты запрещены правилом CSP`);
    assert.match(h, /http-equiv="Content-Security-Policy"/, page);
  }
  assert.doesNotMatch(read('assets/css/style.css'), /url\(["']?https?:/);
});

test('CSP разрешает именно тот сервер, который указан в config.js', () => {
  const url = run('assets/js/config.js', {window: {}, document: {documentElement: {dataset: {}}}, location: {hash: ''}}).HN_CLOUD.url;
  if (!url) return;
  const host = new URL(url).host, csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(csp.includes(`https://${host} wss://${host}`), 'поменяйте адрес в строке Content-Security-Policy в index.html');
});

test('файлы для работы без интернета существуют', () => {
  const sw = read('sw.js'), list = [...sw.matchAll(/'([^']+\.(?:html|css|js|woff2|svg|webp|webmanifest))'/g)].map(m => m[1]);
  assert.ok(list.length > 12);
  assert.deepEqual(list.filter(f => !existsSync(root + f)), []);
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual(m.icons.map(i => i.src).filter(f => !existsSync(root + f)), []);
});

test('в schema.sql есть все функции базы, которые вызывает сайт, и гостям закрыты личные', () => {
  const sql = read('supabase/schema.sql');
  for (const fn of ['get_card', 'regenerate_card_id', 'delete_my_account']) {
    assert.ok(app.includes(fn), fn);
    assert.match(sql, new RegExp(`function public\\.${fn}\\(`));
  }
  for (const fn of ['regenerate_card_id', 'delete_my_account']) assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\(\\) from public, anon`));
});

test('редакция политики в app.js совпадает с датой в privacy.html', () => {
  const [y, , d] = app.match(/PRIVACY_VERSION = '(\d{4}-\d\d-\d\d)'/)[1].split('-');
  assert.match(read('privacy.html'), new RegExp(`Редакция от ${+d} [а-я]+ ${y} года`));
});
