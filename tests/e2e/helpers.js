import {readFileSync} from 'node:fs';

export const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');

// No test talks to the real Supabase project: requests to it are answered here or fail
export async function offline(page) {
  await page.route(/supabase\.co/, r => r.abort('internetdisconnected'));
}

// the site in its "no server" mode: the account lives in this browser and the QR link holds the whole card
export async function localMode(page) {
  await page.route(/\/js\/config\.js$/, r => r.fulfill({contentType: 'text/javascript', body: 'window.HN_CLOUD={url:"",key:""};'}));
}

// collects page errors and requests to other sites
export function watch(page) {
  const errors = [], outside = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/supabase|internetdisconnected|ERR_INTERNET/.test(m.text())) errors.push(m.text()); });
  page.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  return {errors, outside};
}

export async function signUp(page, name = 'Айгерим Тест') {
  await page.goto('/#account');
  await page.fill('#regName', name);
  await page.fill('#regEmail', 'test@example.com');
  await page.fill('#regPass', 'kara-tau-2026');
  await page.check('#regConsent');
  await page.click('#regForm button[type=submit]');
  await page.waitForSelector('#workspace:not([hidden])');
}

// axe-core, without the CSP (it blocks the inline script axe is injected with)
export async function axeViolations(page, context) {
  await page.evaluate(src => { const f = new Function(src); f(); }, AXE).catch(() => {});
  return page.evaluate(async ctx => {
    const r = await window.axe.run(ctx ? document.querySelector(ctx) : document, {runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']});
    return r.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
  }, context);
}
