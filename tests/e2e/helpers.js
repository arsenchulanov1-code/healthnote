import {readFileSync} from 'node:fs';

const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
export const PASS = 'kara-tau-2026';

// Ни один тест не обращается к настоящей базе: здесь отвечает поддельный Supabase
export async function fakeServer(page, cards = {}) {
  const state = {online: true, exists: false, id: 'abc123def456', card: null, consent: null, cards};
  const user = () => ({id: 'u1', email: 'test@example.com', aud: 'authenticated', user_metadata: {name: 'Айгерим Тест', ...state.consent}, identities: [{}]});
  const jwt = ['{"alg":"HS256"}', JSON.stringify({sub: 'u1', exp: 4e9}), 'x'].map(s => Buffer.from(s).toString('base64url')).join('.');
  const session = () => ({access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1e3) + 3600, user: user()});
  const headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'};
  await page.route(/supabase\.co/, r => {
    const q = r.request(), url = q.url(), m = q.method(), json = (o, status = 200) => r.fulfill({status, headers: {...headers, 'content-type': 'application/json'}, body: JSON.stringify(o)});
    if (!state.online) return r.abort('internetdisconnected');
    if (m === 'OPTIONS') return r.fulfill({status: 200, headers});
    if (url.includes('/signup')) { state.exists = true; state.consent = q.postDataJSON().data; return json(session()); }
    if (url.includes('/token')) return state.exists && q.postDataJSON().password === PASS ? json(session()) : json({code: 'invalid_credentials', message: 'Invalid login credentials'}, 400);
    if (url.includes('/logout')) return state.exists ? r.fulfill({status: 204, headers}) : json({message: 'User not found'}, 403);
    if (url.includes('/user')) return json(user());
    if (url.includes('rpc/get_card')) return json(state.cards[q.postDataJSON().card_id] ?? null);
    if (url.includes('rpc/regenerate_card_id')) { state.cards['new456new456'] = state.cards[state.id]; delete state.cards[state.id]; state.id = 'new456new456'; return json(state.id); }
    if (url.includes('rpc/delete_my_account')) { delete state.cards[state.id]; state.exists = false; state.card = null; return r.fulfill({status: 204, headers}); }
    if (url.includes('/cards')) {
      if (m === 'GET') return json(state.card ? [{id: state.id, card: state.card}] : []);
      const d = q.postDataJSON(); state.card = d.card; state.cards[state.id] = d.public; return m === 'POST' ? json({id: state.id, card: state.card}, 201) : json(null, 200);
    }
    return json({}, 404);
  });
  return state;
}

// сайт без сервера: аккаунт хранится в браузере, а карточка записана в самой ссылке
export async function localMode(page) {
  await page.route(/\/js\/config\.js$/, async r => { const res = await r.fetch(); await r.fulfill({response: res, body: (await res.text()).replace(/url: "https[^"]*", key: "[^"]*"/, 'url: "", key: ""')}); });
}

export function watch(page) {
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET|status of 40/.test(m.text())) errors.push(m.text()); });
  page.on('request', r => requests.push(r.url()));
  return {errors, requests};
}

export async function signUp(page, name = 'Айгерим Тест') {
  await page.goto('/#account');
  await page.fill('#regName', name);
  await page.fill('#regEmail', 'test@example.com');
  await page.fill('#regPass', PASS);
  await page.check('#regConsent');
  await page.click('#regForm button[type=submit]');
  await page.locator('#workspace').waitFor();
}

export async function saveCard(page, fields) {
  for (const [id, v] of Object.entries(fields)) await page.fill('#' + id, v);
  await page.click('#medForm button[type=submit]');
  await page.waitForFunction(() => document.getElementById('savedNote').textContent);
}

export async function axeViolations(page) {
  await page.evaluate(src => { new Function(src)(); }, AXE);
  return page.evaluate(async () => (await window.axe.run(document, {runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']})).violations
    .filter(v => ['serious', 'critical'].includes(v.impact)).map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`));
}
