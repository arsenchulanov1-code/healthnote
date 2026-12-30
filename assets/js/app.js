/* HealthNote: логика сайта. Тексты в i18n.js, 3D-модель в bracelet.js (загружается отдельно, после первого экрана). */
(function () {
'use strict';
const T = window.HN_TEXT;
const $ = id => document.getElementById(id);
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  has(k) { try { return localStorage.getItem(k) !== null; } catch (e) { return false; } }
};
let lang = store.get('hn_lang') || 'ru'; if (!T[lang]) lang = 'ru';

/* ---------- номер скорой ---------- */
/* Тексты написаны с номером 103 (Казахстан). t() подставляет номер страны, в которой находится телефон: [скорая, общий экстренный].
   ZZ: страны нет в списке, показываем 112, его мобильная сеть почти везде переводит местным службам. */
const SOS = { KZ: ['103', '112'], RU: ['103', '112'], KG: ['103', '112'], UZ: ['103', '112'], TJ: ['103', '112'], TM: ['003', '112'], BY: ['103', '112'], UA: ['103', '112'],
  AZ: ['103', '112'], AM: ['103', '112'], GE: ['112'], TR: ['112'], MN: ['103', '105'], CN: ['120'], KR: ['119'], JP: ['119'], IN: ['108', '112'], AE: ['998', '999'],
  DE: ['112'], FR: ['15', '112'], IT: ['118', '112'], ES: ['112'], PL: ['999', '112'], GB: ['999', '112'], US: ['911'], CA: ['911'], ZZ: ['112'] };
const TZ = {
  KZ: 'Almaty Qostanay Aqtobe Aqtau Atyrau Oral Qyzylorda', KG: 'Bishkek', UZ: 'Tashkent Samarkand', TJ: 'Dushanbe', TM: 'Ashgabat', BY: 'Minsk', UA: 'Kyiv Kiev', AZ: 'Baku', AM: 'Yerevan',
  GE: 'Tbilisi', TR: 'Istanbul', MN: 'Ulaanbaatar Hovd Choibalsan', CN: 'Shanghai Urumqi', KR: 'Seoul', JP: 'Tokyo', IN: 'Kolkata Calcutta', AE: 'Dubai', DE: 'Berlin Busingen', FR: 'Paris', IT: 'Rome', ES: 'Madrid', PL: 'Warsaw', GB: 'London',
  RU: 'Moscow Kaliningrad Samara Volgograd Saratov Ulyanovsk Astrakhan Kirov Yekaterinburg Omsk Novosibirsk Barnaul Tomsk Novokuznetsk Krasnoyarsk Irkutsk Chita Yakutsk Khandyga Vladivostok Ust-Nera Magadan Sakhalin Srednekolymsk Kamchatka Anadyr',
  US: 'New_York Chicago Denver Los_Angeles Phoenix Detroit Boise Anchorage Juneau Sitka Nome Adak Honolulu Indiana Kentucky North_Dakota Menominee Metlakatla Yakutat Indianapolis Louisville',
  CA: 'Toronto Vancouver Edmonton Winnipeg Halifax Regina St_Johns Moncton Glace_Bay Goose_Bay Iqaluit Whitehorse Yellowknife'
};
function guessCountry() {
  const saved = store.get('hn_country'); if (saved && SOS[saved]) return saved;
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  const [area, city] = tz.split('/');
  if (!city || area === 'Etc') return 'KZ';   // часовой пояс неизвестен
  return Object.keys(TZ).find(c => TZ[c].split(' ').includes(city)) || 'ZZ';
}
let country = guessCountry();
/* в казахском окончание зависит от последнего слова числа: 103‑ке, 112‑ге, 999‑ға */
const KK_DAT = { '103': 'ке', '003': 'ке', '15': 'ке', '999': 'ға', '120': 'ға', '119': 'ға' };
function withSos(v) {
  const n = SOS[country][0]; if (n === '103' || typeof v !== 'string') return v;
  return v.replace(/(?<!\d)103(?!\d)(‑ке)?/g, (m, end) => end ? n + '‑' + (KK_DAT[n] || 'ге') : n);
}
const t = k => withSos(T[lang][k] ?? T.ru[k] ?? k);
function applySos() {
  const n = SOS[country][0], sel = $('cvCountry');
  document.querySelectorAll('.sos').forEach(a => { a.href = 'tel:' + n; (a.querySelector('b') || a).textContent = n; });
  let names = null; try { names = new Intl.DisplayNames([lang], { type: 'region' }); } catch (e) {}
  const label = c => (c === 'ZZ' ? t('cvCountryOther') : (names && names.of(c)) || c) + ': ' + SOS[c].join(', ');
  const codes = Object.keys(SOS).sort((a, b) => a === 'ZZ' ? 1 : b === 'ZZ' ? -1 : label(a).localeCompare(label(b), lang));
  sel.replaceChildren(...codes.map(c => new Option(label(c), c, c === country, c === country)));
}

/* аккаунты: на сервере HealthNote (Supabase), если он указан в HN_CLOUD, иначе только в этом браузере */
const CLOUD = (window.HN_CLOUD && HN_CLOUD.url && HN_CLOUD.key) ? { url: HN_CLOUD.url.replace(/\/+$/, ''), key: HN_CLOUD.key } : null;
let users = CLOUD ? {} : (store.get('hn_users') || {});
let session = CLOUD ? null : store.get('hn_session');
const me = () => session && users[session];

/* ---------- ссылка на карточку ---------- */
/* Адрес, на который ведёт QR-код. Если сайт переедет, впишите сюда новый адрес. */
const PUBLIC_URL = 'https://arsenchulanov1-code.github.io/healthnote/';
const baseUrl = () => PUBLIC_URL;
const b36enc = bytes => { let n = 1n; for (const b of bytes) n = (n << 8n) | BigInt(b); return n.toString(36); };
const b36dec = str => {
  let n = 0n; for (const ch of str) { const d = parseInt(ch, 36); if (Number.isNaN(d)) throw new Error('bad'); n = n * 36n + BigInt(d); }
  const out = []; while (n > 1n) { out.push(Number(n & 255n)); n >>= 8n; } if (n !== 1n) throw new Error('bad'); return new Uint8Array(out.reverse());
};
async function pipe(bytes, Stream) { const st = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw')); return new Uint8Array(await new Response(st).arrayBuffer()); }
async function encodeCard(fields) {
  const raw = new TextEncoder().encode(fields.join('\u001f')); let code = 'u' + b36enc(raw);
  if ('CompressionStream' in window) { try { const z = await pipe(raw, CompressionStream); if (z.length < raw.length) code = 'z' + b36enc(z); } catch (e) {} }
  return code;
}
async function decodeCard(code) {
  const kind = code[0], bytes = b36dec(code.slice(1));
  const raw = kind === 'z' ? await pipe(bytes, DecompressionStream) : kind === 'u' ? bytes : null;
  if (!raw) throw new Error('bad');
  return new TextDecoder().decode(raw).split('\u001f');
}
/* поля: [версия, язык, имя, рождение, кровь, помощь (хранится как allergy), лекарства, диагноз, телефон, пример, аллергии] */

/* ---------- мелочи ---------- */
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), 2800); }
const fmtDate = v => { if (!v) return ''; const [y, m, d] = v.split('-'); return `${d}.${m}.${y}`; };
function qrMatrix(text) {
  if (typeof qrcode !== 'function') return null;
  qrcode.stringToBytes = s => Array.from(new TextEncoder().encode(s));
  const q = qrcode(0, 'L'); q.addData(text, 'Byte'); q.make(); return q;
}
function qrSvg(text, px) {
  const q = qrMatrix(text); if (!q) return null;
  const n = q.getModuleCount(), pad = 2, s = n + pad * 2; let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + pad},${y + pad}h1v1h-1z`;
  return { n, svg: `<svg width="${px}" height="${px}" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#111314"/></svg>` };
}

/* ---------- пример карточки ---------- */
const PRESETS = ['epi', 'dia', 'syn', 'heart'], PBLOOD = { epi: 'A(II) Rh+', dia: 'O(I) Rh+', syn: 'B(III) Rh−', heart: 'AB(IV) Rh+' };
let preset = 'epi';
const sampleUrl = k => baseUrl() + '#card-demo' + k;
const sampleCard = k => ['1', lang, t('sampleName'), '1992-03-14', PBLOOD[k], t('p_' + k + '_a'), t('p_' + k + '_m'), t('p_' + k + '_d'), '+7 701 123-45-67', '1', ''];
const chips = PRESETS.map(k => `<button type="button" class="chip" data-p="${k}"></button>`).join('');
$('presets').innerHTML = chips; $('aidTabs').innerHTML = chips;
function markChips(box, key) { box.querySelectorAll('.chip').forEach(c => { c.textContent = t('p_' + c.dataset.p + '_n'); c.setAttribute('aria-pressed', String(c.dataset.p === key)); }); }
function fillPreset() {
  markChips($('presets'), preset);
  $('pvCond').textContent = t('p_' + preset + '_d'); $('pvAid').textContent = t('p_' + preset + '_a'); $('pvMeds').textContent = t('p_' + preset + '_m'); $('sampleBlood').textContent = PBLOOD[preset];
  const r = qrSvg(sampleUrl(preset), 148); $('demoQr').innerHTML = r ? r.svg : ''; $('openSample').href = '#card-demo' + preset;
}
$('presets').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { preset = b.dataset.p; fillPreset(); } });

/* ---------- язык ---------- */
function applyLang() {
  root.lang = lang; document.title = t('pageTitle'); applySos();
  const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  document.querySelectorAll('[data-i]').forEach(el => put(el, t(el.dataset.i)));
  document.querySelectorAll('[data-i-ph]').forEach(el => { el.placeholder = t(el.dataset.iPh); });
  document.querySelectorAll('[data-i-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.iAria)));
  document.querySelectorAll('[data-i-title]').forEach(el => { el.title = t(el.dataset.iTitle); });
  document.querySelectorAll('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.querySelectorAll('.err').forEach(e => { if (e.dataset.k) e.textContent = t(e.dataset.k); });
  fillPreset(); fillAid(); updateMeter(); render(false); aidTimer.render(); openLabel(); fillCardView();
}
document.querySelector('.lang').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.lang === lang) return;
  lang = b.dataset.lang; store.set('hn_lang', lang); applyLang();
});

/* ---------- проверка форм ---------- */
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const rules = { regName: v => v.trim().length >= 2 ? '' : 'eName', regEmail: v => emailOk(v) ? '' : 'eEmail', regPass: v => v.length >= 6 ? '' : 'ePass', logEmail: v => emailOk(v) ? '' : 'eEmail', logPass: v => v.length ? '' : 'ePassLogin' };
function setErr(id, key) {
  const e = $(id + 'Err'), i = $(id); e.dataset.k = key || ''; e.textContent = key ? t(key) : '';
  i.closest('.field').classList.toggle('invalid', !!key); i.setAttribute('aria-invalid', key ? 'true' : 'false');
  if (key) i.setAttribute('aria-describedby', id + 'Err'); else i.removeAttribute('aria-describedby');
}
Object.keys(rules).forEach(id => {
  const el = $(id);
  el.addEventListener('blur', () => { if (el.value) setErr(id, rules[id](el.value)); });
  el.addEventListener('input', () => { if ($(id + 'Err').dataset.k && !rules[id](el.value)) setErr(id, ''); });
});
function validate(ids) { let first = null; ids.forEach(id => { const k = rules[id]($(id).value); setErr(id, k); if (k && !first) first = $(id); }); if (first) first.focus(); return !first; }
function updateMeter() {
  const v = $('regPass').value; let s = 0; if (v.length >= 6) s++; if (v.length >= 10) s++; if (/[A-ZА-ЯӘҒҚҢӨҰҮҺІ]/.test(v) && /[0-9]/.test(v)) s++; if (/[^\wа-яё]/i.test(v)) s++;
  const lvl = !v ? 0 : s <= 1 ? 1 : s === 2 ? 2 : 3;
  $('meter').dataset.level = lvl; $('passHint').textContent = t(['fPassHint', 'pwWeak', 'pwOk', 'pwStrong'][lvl]);
}
$('regPass').addEventListener('input', updateMeter);
document.querySelectorAll('.eye').forEach(b => b.addEventListener('click', () => { const i = $(b.dataset.for), show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', String(show)); }));
async function hash(s) {
  try { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hn:' + s)); return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h; }
}

/* ---------- вход и регистрация ---------- */
function showTab(login) {
  $('tabReg').setAttribute('aria-selected', String(!login)); $('tabLogin').setAttribute('aria-selected', String(login));
  $('tabReg').tabIndex = login ? -1 : 0; $('tabLogin').tabIndex = login ? 0 : -1;
  $('regForm').hidden = login; $('loginForm').hidden = !login;
}
$('tabReg').onclick = () => showTab(false); $('tabLogin').onclick = () => showTab(true);
$('tabs').addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const login = !$('loginForm').hidden; showTab(!login); $(login ? 'tabReg' : 'tabLogin').focus(); });

/* Дата редакции privacy.html. Сохраняется вместе с согласием; меняйте её вместе с текстом политики. */
const PRIVACY_VERSION = '2026-12-30';
function consentOk() {
  const box = $('regConsent'), e = $('regConsentErr'), key = box.checked ? '' : 'eConsent';
  e.dataset.k = key; e.textContent = key ? t(key) : ''; box.setAttribute('aria-invalid', String(!!key));
  return box.checked;
}
$('regConsent').addEventListener('change', () => { if ($('regConsentErr').dataset.k) consentOk(); });
$('regForm').addEventListener('submit', async e => {
  e.preventDefault();
  const fields = validate(['regName', 'regEmail', 'regPass']), agreed = consentOk();
  if (!fields || !agreed) { if (fields) $('regConsent').focus(); return; }
  if (CLOUD) { cloudRegister(); return; }
  const email = $('regEmail').value.trim().toLowerCase();
  if (users[email]) { setErr('regEmail', 'eExists'); $('regEmail').focus(); return; }
  const name = $('regName').value.trim();
  users[email] = { name, pass: await hash($('regPass').value), card: { name }, consentAt: new Date().toISOString(), privacy: PRIVACY_VERSION };
  store.set('hn_users', users); session = email; store.set('hn_session', session);
  $('regForm').reset(); updateMeter(); render(true); toast(t('tCreated'));
});
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!validate(['logEmail', 'logPass'])) return;
  if (CLOUD) { cloudLogin(); return; }
  const email = $('logEmail').value.trim().toLowerCase(), u = users[email];
  if (!u) { setErr('logEmail', 'eNotFound'); $('logEmail').focus(); return; }
  if (u.pass !== await hash($('logPass').value)) { setErr('logPass', 'eWrong'); $('logPass').focus(); return; }
  session = email; store.set('hn_session', session); $('loginForm').reset(); render(true); toast(t('tLogin'));
});
$('logoutBtn').onclick = async () => {
  if (CLOUD) { if (sb) { try { await sb.auth.signOut(); } catch (err) {} } authUid = null; users = {}; session = null; }
  else { session = null; store.del('hn_session'); }
  render(true); toast(t('tLogout'));
};

/* ---------- аккаунты на сервере (Supabase) ---------- */
let sb = null, authUid = null, authToast = null, sbLoad = null;
const AUTH_HASH = /(^#|&)(access_token|error_description|error_code)=/.test(location.hash) ? location.hash : '';
/* библиотека сервера весит больше всего сайта, поэтому загружается, только когда нужна: открыт кабинет или человек уже входил */
function cloudStart() {
  if (!CLOUD) return Promise.resolve(null);
  return sbLoad || (sbLoad = new Promise(done => {
    const s = document.createElement('script'); s.src = 'vendor/supabase.min.js';
    s.onerror = () => { s.remove(); sbLoad = null; done(null); };
    s.onload = () => {
      try { sb = supabase.createClient(CLOUD.url, CLOUD.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'hn_auth' } }); }
      catch (err) { sb = null; done(null); return; }
      // внутри этого обработчика нельзя ждать другие вызовы Supabase, поэтому работа переносится на следующий такт
      sb.auth.onAuthStateChange((ev, s) => { setTimeout(() => onAuth(ev, s), 0); });
      if (/error_code=|error_description=/.test(AUTH_HASH)) setTimeout(() => toast(t('eLink')), 600);
      done(sb);
    };
    document.head.appendChild(s);
  }));
}
async function persistCard(card) {
  if (!CLOUD) return store.set('hn_users', users);
  const u = me(); if (!sb || !u || !u.cardId) return false;
  try { const { error } = await sb.from('cards').update({ card, public: cardFields(card), updated_at: new Date().toISOString() }).eq('id', u.cardId); return !error; }
  catch (err) { return false; }
}
/* строка карты создаётся при первом входе, поэтому QR-код постоянный с самого начала */
async function cloudLoad(user) {
  const name = ((user.user_metadata && user.user_metadata.name) || user.email.split('@')[0]).slice(0, 40);
  let { data, error } = await sb.from('cards').select('id,card').eq('owner', user.id).maybeSingle();
  if (error) throw error;
  if (!data) {
    const card = { name, show: Object.keys(F) };
    const r = await sb.from('cards').insert({ card, public: cardFields(card) }).select('id,card').single();
    if (r.error) throw r.error; data = r.data;
  }
  users = { [user.email]: { name, card: data.card || { name }, cardId: data.id, consentAt: (user.user_metadata && user.user_metadata.consent_at) || null } }; session = user.email;
}
async function onAuth(ev, s) {
  if (ev === 'PASSWORD_RECOVERY') {
    const p = prompt(t('newPassPrompt'));
    if (p && p.length >= 6) { const { error } = await sb.auth.updateUser({ password: p }); toast(t(error ? 'eCloud' : 'tPassChanged')); }
  }
  const user = s && s.user;
  if (!user) { const had = authUid || $('headerCta').dataset.i === 'ctaMine'; authUid = null; users = {}; session = null; if (had) render(true); return; }
  if (user.id === authUid) return;   // обновился только токен
  authUid = user.id;
  try { await cloudLoad(user); }
  catch (err) { authUid = null; users = {}; session = null; render(true); toast(t('eCloud')); return; }
  $('authNote').hidden = true; render(true);
  if (authToast) { toast(t(authToast)); authToast = null; }
  if (AUTH_HASH && (location.hash === '' || location.hash === AUTH_HASH)) location.hash = 'account';
}
function authErr(error) {
  const m = ((error && (error.code || '') + ' ' + (error.message || '')) || '').toLowerCase();
  if (/rate|too many|429/.test(m)) return 'eRate';
  if (/not.?confirmed/.test(m)) return 'eConfirm';
  if (/already|registered|exists/.test(m)) return 'eExists';
  if (/weak|password/.test(m)) return 'ePassWeak';
  if (/invalid.*(credential|login|grant)/.test(m)) return 'eWrongCloud';
  return 'eCloud';
}
async function busy(form, work) { const b = form.querySelector('button[type=submit]'); b.disabled = true; try { return await work(); } catch (err) { return { error: err }; } finally { b.disabled = false; } }
async function cloudRegister() {
  const email = $('regEmail').value.trim().toLowerCase(), name = $('regName').value.trim(), password = $('regPass').value;
  const res = await busy($('regForm'), async () => { if (!await cloudStart()) throw new Error('offline'); return sb.auth.signUp({ email, password, options: { data: { name, consent_at: new Date().toISOString(), privacy_version: PRIVACY_VERSION }, emailRedirectTo: baseUrl() } }); });
  const { data, error } = res;
  if (error) {
    const k = authErr(error);
    if (k === 'eExists') { setErr('regEmail', k); $('regEmail').focus(); } else if (k === 'ePassWeak') { setErr('regPass', k); $('regPass').focus(); } else toast(t(k));
    return;
  }
  // если почта занята, сервер с подтверждением почты возвращает пользователя без identities
  if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) { setErr('regEmail', 'eExists'); $('regEmail').focus(); return; }
  $('regForm').reset(); updateMeter(); apSync();
  if (data.session) { authToast = 'tCreated'; return; }   // вход выполнен сразу: карту нарисует onAuth
  showTab(true); $('logEmail').value = email;
  $('authNote').textContent = t('confirmSent').replace('{email}', email); $('authNote').hidden = false;
}
async function cloudLogin() {
  const email = $('logEmail').value.trim().toLowerCase(), password = $('logPass').value;
  authToast = 'tLogin';
  const res = await busy($('loginForm'), async () => { if (!await cloudStart()) throw new Error('offline'); return sb.auth.signInWithPassword({ email, password }); });
  if (res.error) {
    authToast = null; const k = authErr(res.error);
    if (k === 'eConfirm') { setErr('logEmail', k); $('logEmail').focus(); } else if (k === 'eWrongCloud') { setErr('logPass', k); $('logPass').focus(); } else toast(t(k));
    return;
  }
  $('loginForm').reset();
}
$('forgotBtn').addEventListener('click', async () => {
  const email = $('logEmail').value.trim().toLowerCase();
  if (!emailOk(email)) { setErr('logEmail', 'eEmail'); $('logEmail').focus(); return; }
  if (!await cloudStart()) { toast(t('eCloud')); return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: baseUrl() }).catch(err => ({ error: err }));
  toast(error ? t(authErr(error)) : t('tResetSent').replace('{email}', email));
});
/* карточка по номеру: серверная функция отдаёт только поля, которые владелец разрешил показывать.
   На слабой связи страница не должна зависать: попытка длится не больше 8 секунд и повторяется один раз.
   Если на телефоне есть сохранённая копия, ждём меньше и показываем её. */
async function fetchPublicCard(id, haveCopy) {
  const h = { apikey: CLOUD.key, 'Content-Type': 'application/json' };
  if (/^eyJ/.test(CLOUD.key)) h.Authorization = 'Bearer ' + CLOUD.key;
  let r = null;
  for (let i = 0; i < (haveCopy ? 1 : 2) && !r; i++) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), haveCopy ? 4000 : 8000);
    try { r = await fetch(CLOUD.url + '/rest/v1/rpc/get_card', { method: 'POST', headers: h, body: JSON.stringify({ card_id: id }), signal: ac.signal, cache: 'no-store' }); if (r.status >= 500) r = null; }
    catch (err) { r = null; }
    finally { clearTimeout(timer); }
  }
  const j = r && r.ok ? await r.json().catch(() => undefined) : undefined;
  if (j === undefined) throw Object.assign(new Error('net'), { kind: 'cvErrNet' });
  if (!Array.isArray(j)) { seenDel(id); throw Object.assign(new Error('gone'), { kind: 'cvErrGone' }); }
  const v = j.map(x => x == null ? '' : String(x)); seenPut(id, v); return v;
}
/* последние открытые карточки остаются на телефоне и открываются без интернета: не больше 5 штук и не дольше 30 дней (об этом сказано в privacy.html) */
const SEEN_KEY = 'hn_cards_seen', SEEN_MAX = 5, SEEN_MS = 30 * 864e5;
const seenAll = () => { const a = store.get(SEEN_KEY); return Array.isArray(a) ? a.filter(x => x && x.at > Date.now() - SEEN_MS) : []; };
const seenGet = id => seenAll().find(x => x.id === id) || null;
const seenSave = a => { if (a.length) store.set(SEEN_KEY, a.slice(0, SEEN_MAX)); else store.del(SEEN_KEY); };
const seenPut = (id, v) => seenSave([{ id, v, at: Date.now() }, ...seenAll().filter(x => x.id !== id)]);
const seenDel = id => seenSave(seenAll().filter(x => x.id !== id));
if (store.has(SEEN_KEY)) seenSave(seenAll());   // старые копии стираются при каждом открытии сайта

/* ---------- данные и аккаунт: сменить код, скачать данные, удалить аккаунт ---------- */
/* одно окно для всех необратимых действий: на кнопке написано, что произойдёт; Escape и «Отмена» ничего не меняют */
function confirmAction(title, text, ok) {
  const d = $('confirmDlg'); $('confirmH').textContent = t(title); $('confirmP').textContent = t(text); $('confirmOk').textContent = t(ok);
  return new Promise(done => { d.returnValue = ''; d.addEventListener('close', () => done(d.returnValue === 'ok'), { once: true }); d.showModal(); });
}
async function serverCall(btn, fn) {
  btn.disabled = true;
  try { const c = await cloudStart(); return c ? await c.rpc(fn) : { error: true }; } catch (err) { return { error: err }; } finally { btn.disabled = false; }
}
$('regenBtn').addEventListener('click', async () => {
  if (!await confirmAction('regenH', 'regenP', 'regenOk')) return;
  const { data, error } = await serverCall($('regenBtn'), 'regenerate_card_id'), u = me();
  if (error || !data || !u) { toast(t('eCloud')); return; }
  u.cardId = String(data); await drawQr(); toast(t('tRegen'));
});
$('exportBtn').addEventListener('click', () => {
  const u = me(); if (!u) return;
  const data = { app: 'HealthNote', exported_at: new Date().toISOString(), email: session, name: u.name, card: u.card, card_id: u.cardId || null, qr_link: lastText || null, consent_at: u.consentAt || null };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'healthnote-data.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(t('tExport'));
});
$('deleteBtn').addEventListener('click', async () => {
  if (!session || !await confirmAction('delH', CLOUD ? 'delP' : 'delPLocal', 'delOk')) return;
  if (CLOUD) {
    if ((await serverCall($('deleteBtn'), 'delete_my_account')).error) { toast(t('eCloud')); return; }
    try { await sb.auth.signOut({ scope: 'local' }); } catch (err) {}
    store.del('hn_auth'); authUid = null; users = {};
  } else { delete users[session]; store.set('hn_users', users); store.del('hn_session'); }
  session = null; setImport(null); render(true); scrollTo({ top: 0, behavior: 'instant' }); toast(t('tDeleted'));
});

/* ---------- медкарта ---------- */
const F = { name: 'mName', birth: 'mBirth', blood: 'mBlood', allergy: 'mAllergy', allergies: 'mAllergies', meds: 'mMeds', cond: 'mCond', phone: 'mPhone' };
let frame = 'var(--jade)';
function setFrame(f) { frame = f; $('qrFrame').style.setProperty('--frame', f); document.querySelectorAll('.swatch').forEach(s => s.setAttribute('aria-pressed', String(s.dataset.frame === f))); }
document.querySelectorAll('.swatch').forEach(s => s.addEventListener('click', () => { setFrame(s.dataset.frame); $('savedNote').textContent = ''; }));
function readCard() { const c = {}; for (const k in F) c[k] = $(F[k]).value.trim(); c.show = [...document.querySelectorAll('#qrFields input:checked')].map(i => i.value); c.frame = frame; return c; }
function fillCard(c) {
  for (const k in F) $(F[k]).value = c[k] || '';
  const show = c.show ? (c.show.includes('allergies') || c.allergies !== undefined ? c.show : c.show.concat('allergies')) : Object.keys(F);
  document.querySelectorAll('#qrFields input').forEach(i => { i.checked = show.includes(i.value); }); setFrame(c.frame || 'var(--jade)');
}
function cardFields(c) {
  const show = c.show || Object.keys(F), v = k => show.includes(k) && c[k] ? String(c[k]).replace(/\s+/g, ' ') : '';
  const f = ['1', lang, v('name'), v('birth'), v('blood'), v('allergy'), v('meds'), v('cond'), v('phone'), '', v('allergies')];   // аллергии в конце, чтобы читались старые ссылки
  if (!f[10]) f.pop();
  return f;
}
const cloudId = () => (CLOUD && me() && me().cardId) || '';

let lastText = '', drawSeq = 0;
async function drawQr() {
  const seq = ++drawSeq, c = readCard(), id = cloudId(), code = id ? 'c-' + id : 'card-' + await encodeCard(cardFields(c)); if (seq !== drawSeq) return;
  const text = baseUrl() + '#' + code, px = +$('qrSize').value;
  $('openCard').href = '#' + code; $('qrSizeVal').textContent = px + ' px';
  const keys = Object.keys(F), pct = Math.round(keys.filter(k => c[k]).length / keys.length * 100);
  $('completeVal').textContent = pct + '%'; $('completeBar').style.transform = `scaleX(${pct / 100})`;
  const r = qrSvg(text, px); $('qrFrame').innerHTML = r ? r.svg : '';
  $('qrMeta').textContent = !r ? t('qrFail') : id ? t('qrPermanent') : `${text.length} ${t('chars')}`;
  lastText = r ? text : ''; syncModelQr();
}
let deb; const live = () => { $('savedNote').textContent = ''; clearTimeout(deb); deb = setTimeout(drawQr, 300); };
$('medForm').addEventListener('input', live);
$('qrSize').addEventListener('input', drawQr);
$('medForm').addEventListener('submit', async e => {
  e.preventDefault(); const u = me(); if (!u) return;
  u.card = readCard();
  const ok = await busy($('medForm'), () => persistCard(u.card)) === true;
  $('savedNote').textContent = t(CLOUD ? (ok ? 'savedCloud' : 'savedCloudFail') : (ok ? 'saved' : 'savedFail'));
  $('savedNote').classList.toggle('bad', !ok); drawQr();
});
$('copyBtn').addEventListener('click', () => {
  navigator.clipboard.writeText(lastText).then(() => toast(t('tCopied')), () => {
    const ta = document.createElement('textarea'); ta.value = lastText; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (err) {} ta.remove(); toast(t(ok ? 'tCopied' : 'tCopyManual'));
  });
});

/* PNG с подписью и карточка для кошелька */
$('dlBtn').addEventListener('click', () => {
  const q = lastText && qrMatrix(lastText); if (!q) { toast(t('qrFail')); return; }
  const c = readCard(), n = q.getModuleCount(), m = Math.floor(900 / (n + 8)), pad = m * 4, W = n * m + pad * 2, capH = Math.round(W * .2);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = W + capH; const g = cv.getContext('2d'), font = (w, k) => { g.font = `${w} ${Math.round(capH * k)}px Geologica, Arial, sans-serif`; };
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(pad + x * m, pad + y * m, m, m);
  g.textAlign = 'center'; g.fillStyle = '#C4161C'; font(700, .24); g.fillText(t('cvBadge'), W / 2, W + capH * .22, W - pad * 2);
  g.fillStyle = '#000'; font(600, .24); if (c.show.includes('name') && c.name) g.fillText(c.name, W / 2, W + capH * .56, W - pad * 2);
  g.fillStyle = '#444'; font(400, .15); g.fillText(t('printScan'), W / 2, W + capH * .84, W - pad);
  cv.toBlob(b => { if (!b) { toast(t('qrFail')); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'healthnote-qr.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(t('qrSaved')); }, 'image/png');
});
$('printBtn').addEventListener('click', () => {
  const r = lastText && qrSvg(lastText, 136); if (!r) { toast(t('qrFail')); return; }
  const c = readCard(), esc = v => String(v).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const name = c.show.includes('name') && c.name ? `<div class="pc-n">${esc(c.name)}</div>` : '';
  $('printSheet').innerHTML = `<p class="pc-hint">${esc(t('printHint'))}</p><div class="pc">${r.svg}<div class="pc-body"><div class="pc-k"><i></i>${esc(t('cvBadge'))}</div>${name}<div class="pc-s">${esc(t('printScan'))}</div><div class="pc-103">${esc(t('printCall'))}</div></div></div>`;
  window.print();
});

function apSync() {
  $('apName').textContent = $('regName').value.trim() || t('sampleName');
  if (!$('apQr').firstChild) { const r = qrSvg(sampleUrl('epi'), 104); if (r) $('apQr').innerHTML = r.svg; }
}
$('regName').addEventListener('input', apSync);

function render(fresh) {
  const u = me(), known = !!u || (CLOUD && !sb && store.has('hn_auth'));   // пока сервер отвечает, кнопка уже подписана правильно
  $('authView').hidden = $('authPreview').hidden = !!u; $('workspace').hidden = !u; if (!u) apSync();
  $('headerCta').dataset.i = known ? 'ctaMine' : 'ctaCreate'; $('headerCta').textContent = t($('headerCta').dataset.i);
  $('accountTitle').textContent = t(u ? 'accUserH' : 'accGuestH');
  $('accountLead').textContent = t(u ? (CLOUD ? 'accUserPCloud' : 'accUserP') : 'accGuestP');
  if (u) { $('helloName').textContent = t('hello') + u.name.split(' ')[0]; if (fresh) fillCard(u.card || { name: u.name }); drawQr(); }
  else { lastText = ''; if (fresh) { fillCard({}); $('qrFrame').textContent = ''; } syncModelQr(); }
  applyImport();
}

/* ---------- таймеры ---------- */
/* limit() секунд до сигнала; show() обновляет подписи. Кольцо и цифры меняются 4 раза в секунду, лишних кадров нет */
function makeTimer(ids, limit, show) {
  const s = { t0: 0, acc: 0, run: false, h: 0, buzzed: false };
  function render() {
    const sec = (s.acc + (s.run ? performance.now() - s.t0 : 0)) / 1000, lim = limit(), over = lim > 0 && sec >= lim;
    $(ids.val).textContent = Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
    $(ids.arc).style.strokeDashoffset = String(1 - (lim ? Math.min(1, sec / lim) : (sec % 60) / 60));
    $(ids.box).classList.toggle('alert', over); $(ids.go).textContent = t(s.run ? 'tStop' : 'tStart');
    const msg = show({ sec, lim, over, run: s.run }); if ($(ids.state).textContent !== msg) $(ids.state).textContent = msg;
    if (over && s.run && !s.buzzed) { s.buzzed = true; try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch (e) {} }
  }
  function set(run) {
    if (run === s.run) return; if (run) { s.t0 = performance.now(); s.h = setInterval(render, 250); } else { s.acc += performance.now() - s.t0; clearInterval(s.h); }
    s.run = run; wake(run); render();
  }
  $(ids.go).addEventListener('click', () => set(!s.run));
  $(ids.reset).addEventListener('click', () => { set(false); s.acc = 0; s.buzzed = false; render(); });
  return { render, get run() { return s.run; } };
}
let lock = null;   // экран не гаснет, пока идёт отсчёт
async function wake(on) {
  try {
    if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    else if (!on && lock) { await lock.release(); lock = null; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && (aidTimer.run || cvTimer.run)) wake(true); });

/* ---------- первая помощь ---------- */
let aidKey = 'epi';
function fillSteps(ol, key) { ol.replaceChildren(...[1, 2, 3].map(i => { const li = document.createElement('li'); li.textContent = t('a_' + key + '_' + i); return li; })); }
function fillAid() { markChips($('aidTabs'), aidKey); fillSteps($('aidSteps'), aidKey); $('aidDont').textContent = t('a_' + aidKey + '_x'); $('aidCall').textContent = t('a_' + aidKey + '_c'); }
$('aidTabs').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { aidKey = b.dataset.p; fillAid(); } });
const aidTimer = makeTimer({ box: 'timer', val: 'timerVal', arc: 'timerArc', go: 'timerGo', reset: 'timerReset', state: 'timerState' }, () => 300, s => t(s.over ? 'tAlert' : s.run ? 'tRun' : 'tIdle'));

/* ---------- отсканированная карточка ---------- */
let viewing = null, viewingId = '', copyAt = 0, cvKey = 'gen';
const phoneNum = ph => ((ph || '').match(/\+?\d[\d\s()‑-]{5,}\d/) || [''])[0].replace(/[^\d+]/g, '');
const HELP_RX = { epi: /эпилеп|судорог|ұстама|epilep|seizure/i, dia: /диабет|гипогл|инсулин|қант|diabet|hypogly|insulin/i,
  heart: /сердц|аритм|кардио|инфаркт|стенокард|жүрек|heart|cardi|arrhythm|pacemaker/i, syn: /обморок|синкоп|талма|тал(у|ып)|faint|syncope/i };
const HELP_LIMIT = { epi: 300, syn: 60, dia: 900, heart: 0, gen: 0 };
const cvTimer = makeTimer({ box: 'cvTimer', val: 'cvTimerVal', arc: 'cvTimerArc', go: 'cvTimerGo', reset: 'cvTimerReset', state: 'cvTimerState' }, () => HELP_LIMIT[cvKey] || 0,
  s => s.over ? t('cvTAlert') : s.run ? t('tRun') : (s.sec > 0 || !s.lim ? '' : t('cvTNo').replace('{n}', s.lim / 60)));
function fillCardView() {
  if (!viewing) return;
  const [, , name, birth, blood, allergy, meds, cond, phone, sample, allergies] = viewing, own = sample !== '1';
  $('cvOffline').hidden = !copyAt;
  if (copyAt) $('cvOffline').textContent = t('cvOffline').replace('{date}', new Date(copyAt).toLocaleString({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-GB' }[lang], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }));
  $('cvSample').hidden = own; $('cvName').textContent = name || t('cvNoName');
  $('cvAge').hidden = !birth;
  if (birth) {
    const b = new Date(birth + 'T00:00:00'), n = new Date(); let age = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) age--;
    $('cvAge').textContent = `${t('cvBirth')}: ${fmtDate(birth)}` + (age >= 0 && age < 130 ? ` (${age} ${t('cvYears')})` : '');
  }
  $('cvBlood').textContent = blood || t('cvNone');
  $('cvAllergy').textContent = allergy || t('cvNone');
  $('cvMeds').textContent = meds; $('cvMedsRow').hidden = !meds;
  $('cvAllergies').textContent = allergies; $('cvAllergiesRow').hidden = !allergies;
  $('cvCond').textContent = cond; $('cvCondRow').hidden = !cond;
  $('cvPhone').textContent = phone || t('cvNone');
  const num = phoneNum(phone); $('cvCall').hidden = $('cvSms').hidden = !num; if (num) $('cvCall').href = 'tel:' + num;
  $('cvEdit').hidden = $('cvEditNote').hidden = !own;
  $('cvEditNote').dataset.i = viewingId ? 'cvEditNoteCloud' : 'cvEditNote'; $('cvEditNote').textContent = t($('cvEditNote').dataset.i);
  const txt = cond + ' ' + allergy; cvKey = ['epi', 'dia', 'heart', 'syn'].find(k => HELP_RX[k].test(txt)) || 'gen';
  $('cvHelpFor').textContent = cvKey === 'gen' ? t('cvGen') : t('p_' + cvKey + '_n');
  fillSteps($('cvSteps'), cvKey); $('cvDont').textContent = t('a_' + cvKey + '_x'); $('cvCallIf').textContent = t('a_' + cvKey + '_c'); cvTimer.render();
}
$('cvSms').addEventListener('click', () => {
  const num = phoneNum(viewing && viewing[8]); if (!num) return;
  const btn = $('cvSms'), name = viewing[2] || t('cvNoName');
  const send = pos => {
    let body = t('cvSmsBody').replace('{name}', name);
    if (pos) body += ' ' + t('cvSmsWhere') + ' https://maps.google.com/?q=' + pos.coords.latitude.toFixed(5) + ',' + pos.coords.longitude.toFixed(5);
    btn.disabled = false; btn.textContent = t('cvSms'); location.href = 'sms:' + num + '?&body=' + encodeURIComponent(body);
  };
  if (!('geolocation' in navigator)) { send(null); return; }
  btn.disabled = true; btn.textContent = t('cvLocating');
  navigator.geolocation.getCurrentPosition(send, () => { toast(t('cvGeoFail')); send(null); }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
});

/* в старых ссылках записаны все данные, поэтому владелец может загрузить их в редактор на любом устройстве */
const IMPORT_KEY = 'hn_import';
const getImport = () => { try { return JSON.parse(sessionStorage.getItem(IMPORT_KEY)); } catch (e) { return null; } };
const setImport = v => { try { v ? sessionStorage.setItem(IMPORT_KEY, JSON.stringify(v)) : sessionStorage.removeItem(IMPORT_KEY); } catch (e) {} };
$('cvEdit').addEventListener('click', () => {
  if (!viewing) return;
  if (!viewingId) { const [, , name, birth, blood, allergy, meds, cond, phone, , allergies] = viewing; setImport({ name, birth, blood, allergy, meds, cond, phone, allergies: allergies || '', show: Object.keys(F) }); }
  location.hash = 'account';
});
function applyImport() {
  const c = getImport(), u = me(), note = $('importNote'); note.hidden = !c || !!u; if (!c) return;
  if (!u) { note.textContent = t('importGuest').replace('{name}', c.name || t('cvNoName')); return; }
  if (view !== 'account') return;
  const cur = u.card || {}, has = Object.keys(F).some(k => k !== 'name' && cur[k]); setImport(null);
  if (has && !confirm(t('importAsk').replace('{name}', c.name || t('cvNoName')))) return;
  c.frame = cur.frame; u.card = c; fillCard(c); drawQr();
  persistCard(c).then?.(ok => toast(t(ok ? 'importDone' : 'savedCloudFail')));
}

/* ---------- экраны: главная, кабинет, карточка ---------- */
let view = '', routeSeq = 0;
function setView(v) {
  const changed = v !== view; view = v; root.dataset.view = v;
  $('landing').hidden = v !== 'landing'; $('account').hidden = v !== 'account'; $('cardView').hidden = v !== 'card';
  if (v === 'landing') loadModel(); if (v === 'account') cloudStart();
  return changed;
}
async function route() {
  const seq = ++routeSeq, m = /^#(card|c)-([0-9a-z]+)$/.exec(location.hash);
  closeMenu();
  if (!m) {
    viewing = null; viewingId = ''; copyAt = 0; const id = location.hash.slice(1), first = !view;
    if (setView(id === 'account' ? 'account' : 'landing')) {
      const el = view === 'landing' && id && id !== 'top' && !AUTH_HASH && $(id);
      if (el) el.scrollIntoView({ behavior: 'instant' }); else if (!first) scrollTo({ top: 0, behavior: 'instant' });
    }
    if (view === 'account') applyImport();
    return;
  }
  setView('card'); scrollTo({ top: 0, behavior: 'instant' });
  const cloud = m[1] === 'c', demo = !cloud && /^demo(epi|dia|syn|heart)$/.exec(m[2]); viewingId = cloud ? m[2] : ''; copyAt = 0;
  $('cvNote').dataset.i = cloud || demo ? 'cvNoteCloud' : 'cvNote'; $('cvNote').textContent = t($('cvNote').dataset.i);
  $('cvError').hidden = true;
  try {
    if (demo) viewing = sampleCard(demo[1]);
    else if (cloud) {
      if (!CLOUD) throw Object.assign(new Error('off'), { kind: 'cvErrNet' });
      viewing = null; $('ecard').hidden = true; $('cvLoading').hidden = false; $('cvEdit').hidden = $('cvEditNote').hidden = true;
      const copy = seenGet(m[2]); let v;
      try { v = await fetchPublicCard(m[2], !!copy); if (seq !== routeSeq) return; }
      catch (err) { if (seq !== routeSeq) return; if (!copy || err.kind !== 'cvErrNet') throw err; v = [...copy.v]; copyAt = copy.at; }
      viewing = v;
    } else { const v = await decodeCard(m[2]); if (seq !== routeSeq) return; viewing = v; }
    while (viewing.length < 11) viewing.push('');
    $('cvLoading').hidden = true; $('ecard').hidden = false;
    if (!store.has('hn_lang') && T[viewing[1]] && viewing[1] !== lang) { lang = viewing[1]; applyLang(); } else fillCardView();
  } catch (err) {
    if (seq !== routeSeq) return;
    viewing = null; $('cvLoading').hidden = true; $('ecard').hidden = true; $('cvError').hidden = false; $('cvEdit').hidden = $('cvEditNote').hidden = true;
    $('cvErrP').dataset.i = err.kind || 'cvErrP'; $('cvErrP').textContent = t($('cvErrP').dataset.i); $('cvRetryBox').hidden = err.kind !== 'cvErrNet';
  }
}
$('cvRetry').addEventListener('click', route);
/* связь вернулась, а на экране ошибка или копия: загружаем карточку заново */
addEventListener('online', () => { if (viewingId && (copyAt || !$('cvError').hidden)) route(); });
$('cvCountry').addEventListener('change', e => { country = e.target.value; store.set('hn_country', country); applyLang(); });
addEventListener('hashchange', () => { if (!/access_token=|error_code=/.test(location.hash)) route(); });
/* карточка-пример открывается с актуальными текстами и при смене языка или страны */
const refreshSample = () => { const m = /^#card-demo(epi|dia|syn|heart)$/.exec(location.hash); if (m && viewing) { viewing = sampleCard(m[1]); fillCardView(); } };
document.querySelector('.lang').addEventListener('click', refreshSample); $('cvCountry').addEventListener('change', refreshSample);

/* ---------- меню на телефоне ---------- */
const menuBtn = $('menuBtn'), mobileNav = $('mobileNav');
function setMenu(open) { mobileNav.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); }
function closeMenu() { if (!mobileNav.hidden) setMenu(false); }
menuBtn.addEventListener('click', () => setMenu(mobileNav.hidden));
mobileNav.addEventListener('click', e => { if (e.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !mobileNav.hidden) { closeMenu(); menuBtn.focus(); } });
document.addEventListener('click', e => { if (!mobileNav.hidden && !$('siteHeader').contains(e.target)) closeMenu(); });
matchMedia('(min-width:961px)').addEventListener('change', closeMenu);

/* ---------- 3D ---------- */
let engine = null, modelLoad = null, heroV = null, brV = null, part = 'qr', open = false;
function syncModelQr() { if (engine) engine.setQr((me() && lastText) || sampleUrl('epi')); }
function openLabel() { $('brOpen').querySelector('span').textContent = t(open ? 'brClose' : 'brOpen'); $('brOpen').setAttribute('aria-pressed', String(open)); }
function selectPart(name) {
  part = name; open = name === 'accel' || name === 'open';
  document.querySelectorAll('.part').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.part === name)));
  openLabel(); if (brV) brV.go(name, name);
}
document.querySelectorAll('.part').forEach(b => b.addEventListener('click', () => selectPart(b.dataset.part)));
$('brOpen').addEventListener('click', () => selectPart(open ? 'home' : 'open'));
$('brReset').addEventListener('click', () => selectPart('home'));
function loadModel() {
  if (modelLoad) return;
  const start = () => import('./bracelet.js').then(m => m.createEngine({ calm })).then(e => {
    engine = e; heroV = e.view($('heroCanvas'), 'hero'); brV = e.view($('brCanvas'), part, part);
    syncModelQr(); heroMotion();
  }).catch(() => { root.classList.add('no3d'); });   // без WebGL остаётся картинка
  // сначала текст и картинка, потом тяжёлая 3D-библиотека
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 1200 }) : setTimeout(start, 200));
  modelLoad = true; if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
}
/* модель на первом экране слегка поворачивается за мышью. Во время прокрутки 3D не рисуется: странице нужна плавность */
function heroMotion() {
  if (calm || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const hero = $('hero'); let scrolled = 0;
  const look = (x, y) => { if (performance.now() - scrolled < 200) return; heroV.add.ry = x * .22; heroV.add.rx = y * .12; heroV.kick(); };
  addEventListener('scroll', () => { scrolled = performance.now(); heroV.hold(); }, { passive: true });
  hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(); look((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5); }, { passive: true });
  hero.addEventListener('pointerleave', () => look(0, 0));
}

/* ---------- запуск ---------- */
if (CLOUD) { $('noteLocal').dataset.i = 'noteCloud'; document.querySelectorAll('[data-cloud]').forEach(el => { el.hidden = false; }); }
else document.querySelectorAll('[data-local]').forEach(el => { el.dataset.i = el.dataset.local; });
render(true); applyLang(); route();
if (CLOUD && view !== 'card' && (AUTH_HASH || store.has('hn_auth'))) cloudStart();
/* работа без интернета: sw.js хранит копию сайта. На карточке сохраняется только то, что уже загружено для неё самой */
if ('serviceWorker' in navigator) {
  const reg = () => setTimeout(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => { if (view !== 'card') r.active.postMessage('site'); }).catch(() => {}), 1500);
  if (document.readyState === 'complete') reg(); else addEventListener('load', reg, { once: true });
}
})();
