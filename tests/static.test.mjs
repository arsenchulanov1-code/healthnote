// Fast checks that need no browser: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(root + p, 'utf8');

function loadTexts() {
  const ctx = {window: {}};
  vm.runInNewContext(read('js/i18n.js'), ctx);
  return ctx.window.HN_T;
}

test('every text exists in Kazakh, Russian and English', () => {
  const T = loadTexts();
  const keys = l => new Set(Object.keys(T[l]));
  for (const l of ['kk', 'en']) {
    const missing = [...keys('ru')].filter(k => !keys(l).has(k));
    const extra = [...keys(l)].filter(k => !keys('ru').has(k));
    assert.deepEqual(missing, [], `${l}: texts missing`);
    assert.deepEqual(extra, [], `${l}: texts not in Russian`);
  }
});

test('placeholders like {email} are the same in every language', () => {
  const T = loadTexts();
  const marks = v => JSON.stringify(v).match(/\{[a-z]+\}/g)?.sort() ?? [];
  for (const k of Object.keys(T.ru)) for (const l of ['kk', 'en'])
    assert.deepEqual(marks(T[l][k]), marks(T.ru[k]), `${l}.${k}`);
});

test('lists (marquee, FAQ…) have the same length in every language', () => {
  const T = loadTexts();
  for (const k of Object.keys(T.ru)) if (Array.isArray(T.ru[k]))
    for (const l of ['kk', 'en']) assert.equal(T[l][k].length, T.ru[k].length, `${l}.${k}`);
});

test('every data-i key used in the HTML has a text', () => {
  const T = loadTexts();
  const html = read('index.html');
  const used = [...html.matchAll(/data-i(?:-aria|-ph|-title)?="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(used.filter(k => !(k in T.ru)), []);
});

test('SRI hashes in js/loader.js match the files in vendor/', () => {
  const src = read('js/loader.js');
  const entries = [...src.matchAll(/"[a-z]+":"(vendor\/[^ ]+) (sha384-[^"]+)"/g)];
  assert.ok(entries.length >= 6);
  for (const [, path, sri] of entries) {
    const hash = 'sha384-' + createHash('sha384').update(readFileSync(root + path)).digest('base64');
    assert.equal(sri, hash, `${path}: run npm run sri`);
  }
});

test('pages load no scripts, styles or fonts from other sites', () => {
  for (const page of ['index.html', 'privacy.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /<script[^>]+src="https?:/, page);
    assert.doesNotMatch(html, /<link[^>]+rel="stylesheet"[^>]+href="https?:/, page);
    assert.doesNotMatch(html, /<script>(?!\s*<\/script>)/, `${page}: inline scripts are blocked by the CSP`);
    assert.match(html, /http-equiv="Content-Security-Policy"/, page);
  }
  assert.doesNotMatch(read('css/fonts.css') + read('css/styles.css'), /url\(["']?https?:/);
});

test('every innerHTML write is marked safe-html with a reason', () => {
  const lines = read('js/app.js').split('\n');
  const bad = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /\.innerHTML\s*=/.test(l) && !/safe-html/.test(l));
  assert.deepEqual(bad.map(([n]) => n), []);
});

test('files the service worker saves for offline use exist', () => {
  const sw = read('sw.js');
  const list = JSON.parse(sw.match(/const CORE = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  for (const f of list) if (f !== './') assert.ok(existsSync(root + f), f);
});

test('the manifest is valid and its icons exist', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.name && m.start_url);
  for (const i of m.icons) assert.ok(existsSync(root + i.src), i.src);
});

test('the database script has the account functions the site calls', () => {
  const sql = read('supabase/schema.sql');
  const js = read('js/app.js');
  for (const fn of [...js.matchAll(/rpc\('([a-z_]+)'\)/g)].map(m => m[1]))
    assert.match(sql, new RegExp(`function public\\.${fn}\\(`), fn);
  assert.match(sql, /revoke all on function public\.delete_my_account\(\) from public, anon/);
});
