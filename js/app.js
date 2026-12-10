function __boot(){
(function(){
const T=window.HN_T;

/* ---------- card link codec ---------- */
// Адрес, на который ведёт QR-код. После размещения сайта впишите сюда его адрес, например "https://healthnote.kz/".
const PUBLIC_URL = "https://arsenchulanov1-code.github.io/healthnote/";
const ARTIFACT_URL = "https://claude.ai/artifact/726TYgEkY6PuLhYzBCYgma";
function baseUrl(){
  if(PUBLIC_URL) return PUBLIC_URL.replace(/#.*$/,'');
  let framed; try{ framed = window.top!==window.self; }catch(e){ framed=true; }
  if(framed || !/^https?:$/.test(location.protocol)) return ARTIFACT_URL;
  return location.origin+location.pathname;
}
const b36enc = bytes=>{ let n=1n; for(const b of bytes) n=(n<<8n)|BigInt(b); return n.toString(36); };
const b36dec = str=>{ let n=0n; for(const ch of str){ const d=parseInt(ch,36); if(Number.isNaN(d)) throw new Error('bad'); n=n*36n+BigInt(d); }
  const out=[]; while(n>1n){ out.push(Number(n&255n)); n>>=8n; } if(n!==1n) throw new Error('bad'); return new Uint8Array(out.reverse()); };
async function pipe(bytes, Stream){ const st=new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw')); return new Uint8Array(await new Response(st).arrayBuffer()); }
const codeCache=new Map();
async function encodeCard(fields){
  const str=fields.join('\u001f'); if(codeCache.has(str)) return codeCache.get(str);
  const raw=new TextEncoder().encode(str); let code='u'+b36enc(raw);
  if('CompressionStream' in window){ try{ const z=await pipe(raw,CompressionStream); if(z.length<raw.length) code='z'+b36enc(z); }catch(e){} }
  codeCache.set(str,code); return code;
}
async function decodeCard(code){
  const kind=code[0], bytes=b36dec(code.slice(1));
  const raw = kind==='z' ? await pipe(bytes,DecompressionStream) : kind==='u' ? bytes : null;
  if(!raw) throw new Error('bad');
  return new TextDecoder().decode(raw).split('\u001f');
}
/* fields: [version, lang, name, birth, blood, aid (stored as "allergy"), meds, cond, phone, sample, allergies] */

const $ = id => document.getElementById(id);
// every piece of text that goes into innerHTML passes through esc(); the card itself is filled with textContent only.
// tests/static.test.mjs fails on an innerHTML line without a "safe-html" note explaining why it is safe
const esc = v => String(v).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const root = document.documentElement;
// animations are on unless the visitor switched them off in the footer (stored on this device)
const osCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;   // the system setting counts unless the footer switch was used
const reduced = (()=>{ try{ const m=JSON.parse(localStorage.getItem('hn_motion')); return m==='off' || (m==null && osCalm); }catch(e){ return osCalm; } })();
if(reduced) document.documentElement.classList.add('calm');
const store = {
  get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } },
  del(k){ try{ localStorage.removeItem(k); }catch(e){} }
};
let lang = store.get('hn_lang') || 'ru'; if(!T[lang]) lang='ru';
/* ---------- emergency number: by the country of the phone that opened the page ---------- */
// [ambulance, general emergency]. The texts are written with 103 (Kazakhstan); t() puts the right number in
const SOS={KZ:['103','112'],RU:['103','112'],KG:['103','112'],UZ:['103','112'],TJ:['103','112'],TM:['003','112'],BY:['103','112'],UA:['103','112'],
  AZ:['103','112'],AM:['103','112'],GE:['112'],TR:['112'],MN:['103','105'],CN:['120'],KR:['119'],JP:['119'],IN:['108','112'],AE:['998','999'],
  DE:['112'],FR:['15','112'],IT:['118','112'],ES:['112'],PL:['999','112'],GB:['999','112'],US:['911'],CA:['911'],EU:['112']};
const TZ_COUNTRY={Almaty:'KZ',Qostanay:'KZ',Aqtobe:'KZ',Aqtau:'KZ',Atyrau:'KZ',Oral:'KZ',Qyzylorda:'KZ',Bishkek:'KG',Tashkent:'UZ',Samarkand:'UZ',
  Dushanbe:'TJ',Ashgabat:'TM',Minsk:'BY',Kyiv:'UA',Kiev:'UA',Baku:'AZ',Yerevan:'AM',Tbilisi:'GE',Istanbul:'TR',Ulaanbaatar:'MN',Shanghai:'CN',
  Seoul:'KR',Tokyo:'JP',Kolkata:'IN',Calcutta:'IN',Dubai:'AE',Berlin:'DE',Paris:'FR',Rome:'IT',Madrid:'ES',Warsaw:'PL',London:'GB',
  Toronto:'CA',Vancouver:'CA',Edmonton:'CA',Winnipeg:'CA',Halifax:'CA',Regina:'CA',St_Johns:'CA'};
function guessCountry(){
  const saved=store.get('hn_country'); if(saved && SOS[saved]) return saved;
  let tz=''; try{ tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''; }catch(e){}
  const [area,city='']=tz.split('/');
  if(TZ_COUNTRY[city]) return TZ_COUNTRY[city];
  if(area==='Europe' && /Moscow|Kaliningrad|Samara|Volgograd|Saratov|Ulyanovsk|Astrakhan|Kirov/.test(city)) return 'RU';
  if(area==='Asia' && /Yekaterinburg|Omsk|Novosibirsk|Barnaul|Tomsk|Novokuznetsk|Krasnoyarsk|Irkutsk|Chita|Yakutsk|Khandyga|Vladivostok|Ust-Nera|Magadan|Sakhalin|Srednekolymsk|Kamchatka|Anadyr/.test(city)) return 'RU';
  if(area==='America') return 'US';
  const region=(navigator.languages||[navigator.language||'']).map(l=>(l.split('-')[1]||'').toUpperCase()).find(r=>SOS[r]);
  if(region) return region;
  if(area==='Europe') return 'EU';
  return 'KZ';
}
let country=guessCountry();
const sosNum=()=>SOS[country][0];
// Kazakh puts a case ending after the number, and the ending follows the last spoken word: 103‑ке, 112‑ге, 999‑ға
const KK_DAT={'103':'ке','112':'ге','911':'ге','999':'ға','120':'ға','119':'ға','118':'ге','15':'ке','108':'ге','998':'ге','003':'ке'};
const withSos=v=>{
  const n=sosNum(); if(n==='103') return v;
  if(Array.isArray(v)) return v.map(withSos);
  return typeof v==='string' ? v.replace(/(?<!\d)103(?!\d)(‑(?:ке|ге))?/g,(m,suf)=>suf ? n+'‑'+(KK_DAT[n]||'ге') : n) : v;
};
const t = k => withSos(T[lang][k] ?? T.ru[k] ?? k);
/* accounts: on the HealthNote server (Supabase) when it is set up in HN_CLOUD, otherwise only in this browser */
const CLOUD = (window.HN_CLOUD && HN_CLOUD.url && HN_CLOUD.key) ? {url:HN_CLOUD.url.replace(/\/+$/,''), key:HN_CLOUD.key} : null;
let users = CLOUD ? {} : (store.get('hn_users') || {});
let session = CLOUD ? null : store.get('hn_session');

/* ---------- theme ---------- */
const savedTheme = store.get('hn_theme'); if(savedTheme) root.dataset.theme = savedTheme;
$('themeBtn').onclick = ()=>{
  const dark = root.dataset.theme ? root.dataset.theme==='dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark'; store.set('hn_theme', root.dataset.theme);
};

/* ---------- toast & confetti ---------- */
function toast(msg){ const el=$('toast'); el.textContent=msg; el.classList.add('show'); clearTimeout(el._h); el._h=setTimeout(()=>el.classList.remove('show'),2400); }
const cv=$('confetti'), cx=cv.getContext('2d'); let parts=[], raf=0;
function confetti(x,y){
  if(reduced) return;
  cv.width=innerWidth*devicePixelRatio; cv.height=innerHeight*devicePixelRatio; cx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
  const cs=getComputedStyle(root), cols=['--jade','--pink','--sun','--lilac'].map(v=>cs.getPropertyValue(v).trim());
  for(let i=0;i<90;i++){ const a=Math.random()*Math.PI*2, s=4+Math.random()*7; parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-5,r:Math.random()*6,w:6+Math.random()*6,h:4+Math.random()*4,c:cols[i%4],life:70+Math.random()*30}); }
  if(!raf) raf=requestAnimationFrame(tick);
}
function tick(){
  cx.clearRect(0,0,innerWidth,innerHeight);
  parts=parts.filter(p=>p.life-->0);
  for(const p of parts){ p.vy+=.25; p.vx*=.98; p.x+=p.vx; p.y+=p.vy; p.r+=.15; cx.save(); cx.translate(p.x,p.y); cx.rotate(p.r); cx.globalAlpha=Math.min(1,p.life/30); cx.fillStyle=p.c; cx.fillRect(-p.w/2,-p.h/2,p.w,p.h); cx.restore(); }
  raf = parts.length ? requestAnimationFrame(tick) : 0;
  if(!raf) cx.clearRect(0,0,innerWidth,innerHeight);
}
const burstFrom = () => {}; // no confetti: this is a medical product

/* ---------- QR ---------- */
function qrSvg(text, px){
  if (typeof qrcode !== 'function') return null;
  qrcode.stringToBytes = s => Array.from(new TextEncoder().encode(s));
  const q = qrcode(0,'L'); q.addData(text,'Byte'); q.make();
  const n=q.getModuleCount(), pad=2; let d='';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(q.isDark(y,x)) d+=`M${x+pad},${y+pad}h1v1h-1z`;
  const s=n+pad*2;
  return { n, svg:`<svg width="${px}" height="${px}" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${s}" height="${s}" fill="var(--qr-bg)"/><path d="${d}" fill="var(--qr-fg)"/></svg>` };
}

/* ---------- demo card: pick a situation ---------- */
const PRESETS=['epi','dia','syn','heart'], PBLOOD={epi:'A(II) Rh+',dia:'O(I) Rh+',syn:'B(III) Rh−',heart:'AB(IV) Rh+'};
let preset='epi', sampleBlood=PBLOOD[preset];
$('presets').innerHTML=/* safe-html: fixed keys */PRESETS.map(k=>`<button type="button" class="chip" data-p="${k}" aria-pressed="${k===preset}"></button>`).join('');
function fillPreset(anim){
  $('presets').querySelectorAll('.chip').forEach(c=>{ c.textContent=t('p_'+c.dataset.p+'_n'); c.setAttribute('aria-pressed',String(c.dataset.p===preset)); });
  [['pvCond',t('p_'+preset+'_d')],['pvAid',t('p_'+preset+'_a')],['pvMeds',t('p_'+preset+'_m')],['sampleBlood',sampleBlood]].forEach(([id,v],i)=>{
    const el=$(id); el.textContent=v;
    if(anim && !reduced) el.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:460,delay:i*70,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'});
  });
}
$('presets').addEventListener('click',e=>{
  const b=e.target.closest('.chip'); if(!b||b.dataset.p===preset) return;
  preset=b.dataset.p; sampleBlood=PBLOOD[preset]; drawHeroQr(true);
});
async function drawHeroQr(anim){
  fillPreset(anim);
  const code=await encodeCard(['1',lang,t('sampleName'),'1992-03-14',sampleBlood,t('p_'+preset+'_a'),t('p_'+preset+'_m'),t('p_'+preset+'_d'),'+7 701 123-45-67','1']);
  heroUrl=baseUrl()+'#card-'+code; updatePlate(); if(!(session&&users[session])) apSync();
  const r=qrSvg(heroUrl,100), box=$('heroQr');
  if(!r){ box.hidden=true; return; }
  box.innerHTML=r.svg; // safe-html: SVG built from QR module coordinates
  if(anim && !reduced){ box.classList.remove('scan'); void box.offsetWidth; box.classList.add('scan'); }
}
const fine = matchMedia('(pointer:fine)').matches;

/* ---------- typed rotator ---------- */
let wi=0, ci=0, del=false, typer;
let typeGen=0;
function typeLoop(){ // calm phrase rotator: one phrase slides out, the next slides in
  const words=t('words'), el=$('typedWord'), my=++typeGen;
  el.textContent=words[wi%words.length];
  if(reduced) return;
  typer=setTimeout(()=>{
    if(my!==typeGen) return;
    const out=el.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-35%)'}],{duration:300,easing:'cubic-bezier(.5,0,.9,.5)'});
    out.onfinish=()=>{ if(my!==typeGen) return; wi++; el.textContent=words[wi%words.length];
      el.animate([{opacity:0,transform:'translateY(35%)'},{opacity:1,transform:'none'}],{duration:560,easing:'cubic-bezier(.2,.7,.2,1)'}); typeLoop(); };
  },2800);
}

/* ---------- marquee ---------- */
function buildMarquee(){ if(!$('track')) return; const items=t('marquee'); const html=items.map(s=>`<span>${esc(s)}</span>`).join(''); $('track').innerHTML=/* safe-html: escaped */html+html+html+html; }

/* ---------- count-up & steps ---------- */
const io=new IntersectionObserver(es=>es.forEach(en=>{
  if(!en.isIntersecting) return; io.unobserve(en.target);
  if(reduced) return;
  const el=en.target, end=+el.dataset.count, t0=performance.now();
  (function f(now){ const p=Math.min(1,(now-t0)/1100), e=1-Math.pow(1-p,3); el.textContent=Math.round(end*e); if(p<1) requestAnimationFrame(f); })(t0);
}),{threshold:.6});
document.querySelectorAll('[data-count]').forEach(el=>io.observe(el));

const steps=$('steps'), stepEls=[...steps.children];
function onScroll(){
  const h=document.documentElement; $('progress').style.setProperty('--p',(h.scrollTop/(h.scrollHeight-h.clientHeight||1)).toFixed(4));
  if(reduced) return;
  const r=steps.getBoundingClientRect(), vh=innerHeight;
  const p=Math.max(0,Math.min(1,(vh*.85-r.top)/(r.height+vh*.3)));
  steps.style.setProperty('--sp',p.toFixed(3));
  stepEls.forEach((s,i)=>s.classList.toggle('lit', p >= i/(stepEls.length-1)*.9 + .02));
}
addEventListener('scroll',onScroll,{passive:true}); onScroll();

/* ---------- i18n ---------- */
function applySos(){
  const n=sosNum();
  document.querySelectorAll('.sos-num').forEach(el=>el.textContent=n);
  document.querySelectorAll('.sos-link').forEach(el=>el.href='tel:'+n);
  const sel=$('cvCountry'); if(!sel) return;
  let names=null; try{ names=new Intl.DisplayNames([lang==='kk'?'kk':lang],{type:'region'}); }catch(e){}
  const label=c=>(c==='EU' ? t('cvCountryOther') : (names&&names.of(c))||c)+' — '+SOS[c].join(', ');
  const codes=Object.keys(SOS).sort((a,b)=>a==='EU'?1:b==='EU'?-1:label(a).localeCompare(label(b)));
  sel.replaceChildren(...codes.map(c=>{ const o=document.createElement('option'); o.value=c; o.textContent=label(c); o.selected=c===country; return o; }));
}
let applyLang=function(animate){
  root.lang=lang; applySos();
  document.querySelectorAll('[data-i]').forEach(el=>{ el.textContent=t(el.dataset.i); if(animate && !reduced){ el.classList.remove('i18n-swap'); void el.offsetWidth; el.classList.add('i18n-swap'); } });
  document.querySelectorAll('[data-i-ph]').forEach(el=>el.placeholder=t(el.dataset.iPh));
  document.querySelectorAll('[data-i-aria]').forEach(el=>el.setAttribute('aria-label',t(el.dataset.iAria)));
  document.querySelectorAll('[data-i-title]').forEach(el=>el.title=t(el.dataset.iTitle));
  document.querySelectorAll('.lang button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
  document.querySelectorAll('.err').forEach(e=>{ if(e.dataset.k) e.textContent=t(e.dataset.k); });
  buildMarquee(); drawHeroQr(false); updateMeter(); render(false);
  clearTimeout(typer); ci=0; del=false; typeLoop();
};
document.querySelector('.lang').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b||b.dataset.lang===lang) return;
  lang=b.dataset.lang; store.set('hn_lang',lang); applyLang(true);
});

/* ---------- validation ---------- */
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const rules={ regName:v=>v.trim().length>=2?'':'eName', regEmail:v=>emailOk(v)?'':'eEmail', regPass:v=>v.length>=6?'':'ePass', logEmail:v=>emailOk(v)?'':'eEmail', logPass:v=>v.length?'':'ePassLogin', regConsent:v=>v?'':'eConsent' };
const val=id=>{ const el=$(id); return el.type==='checkbox' ? el.checked : el.value; };
function setErr(id,key){
  const e=$(id+'Err'), f=$(id).closest('.field');
  e.dataset.k=key||''; e.textContent=key?t(key):'';
  f.classList.remove('invalid'); if(key){ void f.offsetWidth; f.classList.add('invalid'); }
  $(id).setAttribute('aria-invalid',key?'true':'false'); if(key) $(id).setAttribute('aria-describedby',id+'Err');
}
Object.keys(rules).forEach(id=>{ const el=$(id);
  if(el.type!=='checkbox') el.addEventListener('blur',()=>{ if(el.value) setErr(id,rules[id](el.value)); });
  el.addEventListener(el.type==='checkbox'?'change':'input',()=>{ if($(id+'Err').dataset.k && !rules[id](val(id))) setErr(id,''); });
});
function validate(ids){ let first=null; ids.forEach(id=>{ const k=rules[id](val(id)); setErr(id,k); if(k&&!first) first=$(id); }); if(first) first.focus(); return !first; }

function updateMeter(){
  const v=$('regPass').value; let s=0; if(v.length>=6)s++; if(v.length>=10)s++; if(/[A-ZА-ЯӘҒҚҢӨҰҮҺІ]/.test(v)&&/[0-9]/.test(v))s++; if(/[^\wа-яё]/i.test(v))s++;
  const m=$('meter'), lvl=!v?0:s<=1?1:s===2?2:3;
  m.style.setProperty('--w',[0,33,66,100][lvl]+'%'); m.style.setProperty('--mc',['var(--line)','var(--danger)','var(--sun)','var(--jade)'][lvl]);
  $('passHint').textContent = lvl ? t(['','pwWeak','pwOk','pwStrong'][lvl]) : t('fPassHint');
}
$('regPass').addEventListener('input',updateMeter);
document.querySelectorAll('.eye').forEach(b=>b.addEventListener('click',()=>{ const i=$(b.dataset.for); i.type=i.type==='password'?'text':'password'; }));

async function hash(s){
  try{ const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('hn:'+s)); return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join(''); }
  catch(e){ let h=0; for(const c of s) h=(h*31+c.charCodeAt(0))|0; return 'x'+h; }
}

/* ---------- auth ---------- */
function showTab(login){
  $('tabs').dataset.login=String(login);
  $('tabReg').setAttribute('aria-selected',String(!login)); $('tabLogin').setAttribute('aria-selected',String(login));
  $('regForm').hidden=login; $('loginForm').hidden=!login;
  const f=login?$('loginForm'):$('regForm'); f.classList.remove('enter'); void f.offsetWidth; f.classList.add('enter');
}
$('tabReg').onclick=()=>showTab(false); $('tabLogin').onclick=()=>showTab(true);

$('regForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!validate(['regName','regEmail','regPass','regConsent'])) return;
  if(CLOUD){ cloudRegister(e); return; }
  const email=$('regEmail').value.trim().toLowerCase();
  if(users[email]){ setErr('regEmail','eExists'); $('regEmail').focus(); return; }
  const name=$('regName').value.trim(), btn=e.submitter||$('regForm').querySelector('button[type=submit]');
  users[email]={name,pass:await hash($('regPass').value),card:{name},consentAt:new Date().toISOString(),privacy:PRIVACY_VERSION};
  store.set('hn_users',users); session=email; store.set('hn_session',session);
  burstFrom(btn); $('regForm').reset(); updateMeter();
  render(true); toast(t('tCreated'));
});
$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!validate(['logEmail','logPass'])) return;
  if(CLOUD){ cloudLogin(e); return; }
  const email=$('logEmail').value.trim().toLowerCase(), u=users[email];
  if(!u){ setErr('logEmail','eNotFound'); $('logEmail').focus(); return; }
  if(u.pass!==await hash($('logPass').value)){ setErr('logPass','eWrong'); $('logPass').focus(); return; }
  session=email; store.set('hn_session',session); $('loginForm').reset(); render(true); toast(t('tLogin'));
});
$('logoutBtn').onclick=async ()=>{
  if(CLOUD){ if(sb){ try{ await sb.auth.signOut(); }catch(err){} } authUid=null; users={}; session=null; render(true); toast(t('tLogout')); return; }
  session=null; store.del('hn_session'); render(true); toast(t('tLogout'));
};

/* ---------- accounts on the server (Supabase) ---------- */
let sb=null, authUid=null, authToast=null;
// the version of privacy.html the person agreed to when signing up (stored with the account)
const PRIVACY_VERSION='2026-12-10';
const AUTH_HASH=/(^#|&)(access_token|error_description|error_code)=/.test(location.hash) ? location.hash : '';
async function persistCard(card){
  if(!CLOUD) return store.set('hn_users',users);
  const u=session&&users[session]; if(!sb||!u||!u.cardId) return false;
  try{
    const {error}=await sb.from('cards').update({card, public:cardFields(card), updated_at:new Date().toISOString()}).eq('id',u.cardId);
    return !error;
  }catch(err){ return false; }
}
// the user's card row: created on first sign-in, so the QR code is permanent from the very start
async function cloudLoad(user){
  const name=((user.user_metadata&&user.user_metadata.name)||user.email.split('@')[0]).slice(0,40);
  let {data,error}=await sb.from('cards').select('id,card').eq('owner',user.id).maybeSingle();
  if(error) throw error;
  if(!data){
    const card={name, show:Object.keys(F)};
    const r=await sb.from('cards').insert({card, public:cardFields(card)}).select('id,card').single();
    if(r.error) throw r.error; data=r.data;
  }
  users={[user.email]:{name, card:data.card||{name}, cardId:data.id}}; session=user.email;
}
async function onAuth(ev,s){
  if(ev==='PASSWORD_RECOVERY'){
    const p=prompt(t('newPassPrompt'));
    if(p && p.length>=6){ const {error}=await sb.auth.updateUser({password:p}); toast(t(error?'eCloud':'tPassChanged')); }
  }
  const user=s&&s.user;
  if(!user){ if(authUid){ authUid=null; users={}; session=null; render(true); } return; }
  if(user.id===authUid) return;  // a token refresh, nothing to reload
  authUid=user.id;
  try{ await cloudLoad(user); }
  catch(err){ authUid=null; users={}; session=null; render(true); toast(t('eCloud')); return; }
  $('authNote').hidden=true; render(true);
  if(authToast){ toast(t(authToast)); authToast=null; }
  if(AUTH_HASH && (location.hash==='' || location.hash===AUTH_HASH)) location.hash='account';
}
// the Supabase library downloads after the page starts: a quick click waits for it instead of failing
async function sbReady(){ if(!sb && CLOUD && window.__libsLoaded) await HN_lib('supabase'); return sb; }
function cloudLabels(){ $('noteLocal').dataset.i='noteCloud'; $('forgotBtn').hidden=false; $('cvNote').dataset.i='cvNoteCloud'; }
function cloudInit(){
  if(typeof supabase==='undefined' || !supabase.createClient) return;
  try{
    sb=supabase.createClient(CLOUD.url,CLOUD.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit',storageKey:'hn_auth'}});
  }catch(err){ sb=null; return; }
  // the docs ask not to await other Supabase calls inside this callback, so the work runs on the next tick
  sb.auth.onAuthStateChange((ev,s)=>{ setTimeout(()=>onAuth(ev,s),0); });
  if(/error_code=|error_description=/.test(AUTH_HASH)) setTimeout(()=>toast(t('eLink')),600);
}
function authErr(error){
  const m=((error&&(error.code||'')+' '+(error.message||''))||'').toLowerCase();
  if(/rate|too many|429/.test(m)) return 'eRate';
  if(/not.?confirmed/.test(m)) return 'eConfirm';
  if(/already|registered|exists/.test(m)) return 'eExists';
  if(/weak|password/.test(m)) return 'ePassWeak';
  if(/invalid.*(credential|login|grant)/.test(m)) return 'eWrongCloud';
  return 'eCloud';
}
async function cloudRegister(e){
  const btn=e.submitter||$('regForm').querySelector('button[type=submit]');
  if(!(await sbReady())){ toast(t('eCloud')); return; }
  const email=$('regEmail').value.trim().toLowerCase(), name=$('regName').value.trim(), password=$('regPass').value;
  btn.disabled=true; let res;
  try{ res=await sb.auth.signUp({email,password,options:{data:{name,consent_at:new Date().toISOString(),privacy_version:PRIVACY_VERSION},emailRedirectTo:baseUrl()}}); }catch(err){ res={error:err}; }
  btn.disabled=false;
  const {data,error}=res;
  if(error){ const k=authErr(error); if(k==='eExists') { setErr('regEmail','eExists'); $('regEmail').focus(); } else if(k==='ePassWeak'){ setErr('regPass','ePassWeak'); $('regPass').focus(); } else toast(t(k)); return; }
  // with email confirmation on, an address that is already taken comes back as a user with no identities
  if(data.user && Array.isArray(data.user.identities) && !data.user.identities.length){ setErr('regEmail','eExists'); $('regEmail').focus(); return; }
  burstFrom(btn); $('regForm').reset(); updateMeter(); apSync();
  if(data.session){ authToast='tCreated'; return; }   // signed in right away: onAuth draws the card
  showTab(true); $('logEmail').value=email;
  $('authNote').textContent=t('confirmSent').replace('{email}',email); $('authNote').hidden=false;
}
async function cloudLogin(e){
  const btn=e.submitter||$('loginForm').querySelector('button[type=submit]');
  if(!(await sbReady())){ toast(t('eCloud')); return; }
  const email=$('logEmail').value.trim().toLowerCase();
  btn.disabled=true; let res;
  try{ res=await sb.auth.signInWithPassword({email,password:$('logPass').value}); }catch(err){ res={error:err}; }
  btn.disabled=false;
  if(res.error){ const k=authErr(res.error);
    if(k==='eConfirm'){ setErr('logEmail','eConfirm'); $('logEmail').focus(); }
    else if(k==='eWrongCloud'){ setErr('logPass','eWrongCloud'); $('logPass').focus(); }
    else toast(t(k));
    return; }
  authToast='tLogin'; $('loginForm').reset();
}
$('forgotBtn').addEventListener('click',async ()=>{
  if(!(await sbReady())){ toast(t('eCloud')); return; }
  const email=$('logEmail').value.trim().toLowerCase();
  if(!emailOk(email)){ setErr('logEmail','eEmail'); $('logEmail').focus(); return; }
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:baseUrl()}).catch(err=>({error:err}));
  toast(error ? t(authErr(error)) : t('tResetSent').replace('{email}',email));
});
// the card someone scans: read through a server function that returns only the fields its owner chose to show
async function fetchPublicCard(id){
  const h={'apikey':CLOUD.key,'Content-Type':'application/json'};
  if(/^eyJ/.test(CLOUD.key)) h.Authorization='Bearer '+CLOUD.key;   // legacy anon keys are JWTs; new publishable keys go in apikey only
  // a weak mobile signal must not leave the page hanging: each try waits at most 8 seconds, and a failed try is repeated once
  let r=null;
  for(let attempt=0; attempt<2 && !r; attempt++){
    const ac=new AbortController(), timer=setTimeout(()=>ac.abort(),8000);
    try{ r=await fetch(CLOUD.url+'/rest/v1/rpc/get_card',{method:'POST',headers:h,body:JSON.stringify({card_id:id}),signal:ac.signal,cache:'no-store'}); if(r.status>=500){ r=null; } }
    catch(err){ r=null; }
    finally{ clearTimeout(timer); }
  }
  if(!r||!r.ok) throw Object.assign(new Error('net'),{kind:'cvErrNet'});
  const j=await r.json().catch(()=>null);
  if(!Array.isArray(j)){ cardCacheDel(id); throw Object.assign(new Error('gone'),{kind:'cvErrGone'}); }
  const v=j.map(v=>v==null?'':String(v));
  cardCachePut(id,v);
  return v;
}
/* the last opened cards are kept on this phone: if the network drops, the card still opens, marked with the date it was saved */
const CC_KEY='hn_cards_seen', CC_MAX=5, CC_DAYS=30;   // at most 5 cards, each forgotten after 30 days (see privacy.html)
function cardCacheAll(){ const a=store.get(CC_KEY), old=Date.now()-CC_DAYS*864e5; return Array.isArray(a)?a.filter(x=>x&&x.at>old):[]; }
function cardCachePut(id,v){ const a=cardCacheAll().filter(x=>x.id!==id); a.unshift({id,v,at:Date.now()}); store.set(CC_KEY,a.slice(0,CC_MAX)); }
function cardCacheGet(id){ return cardCacheAll().find(x=>x.id===id)||null; }
function cardCacheDel(id){ store.set(CC_KEY,cardCacheAll().filter(x=>x.id!==id)); }

/* ---------- data and account: change the QR code, download the data, delete the account ---------- */
// one confirmation dialog for every irreversible action: it names the action on its button, Escape or "Cancel" keep everything as it was
function confirmAction(titleKey,textKey,okKey){
  const d=$('confirmDlg'); $('confirmH').textContent=t(titleKey); $('confirmP').textContent=t(textKey); $('confirmOk').textContent=t(okKey);
  if(typeof d.showModal!=='function') return Promise.resolve(confirm(t(titleKey)+'\n\n'+t(textKey)));
  return new Promise(done=>{ d.returnValue=''; d.addEventListener('close',()=>done(d.returnValue==='ok'),{once:true}); d.showModal(); d.querySelector('button[value=cancel]').focus(); });
}
$('regenBtn').addEventListener('click',async ()=>{
  if(!CLOUD || !(await confirmAction('regenH','regenP','regenOk'))) return;
  const btn=$('regenBtn'); btn.disabled=true;
  let res; try{ res=(await sbReady()) ? await sb.rpc('regenerate_card_id') : {error:true}; }catch(err){ res={error:err}; }
  btn.disabled=false;
  const u=session&&users[session];
  if(res.error || !res.data || !u){ toast(t('eCloud')); return; }
  u.cardId=String(res.data); lastText=''; drawQr(true); toast(t('tRegen'));
});
$('exportBtn').addEventListener('click',()=>{
  const u=session&&users[session]; if(!u) return;
  const data={app:'HealthNote', exported_at:new Date().toISOString(), email:session, name:u.name, card:readCard(),
    card_id:u.cardId||null, qr_link:lastText||null, consent_at:u.consentAt||null};
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download='healthnote-data.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast(t('tExport'));
});
$('deleteBtn').addEventListener('click',async ()=>{
  if(!session || !(await confirmAction('delH',CLOUD?'delP':'delPLocal','delOk'))) return;
  if(CLOUD){
    const btn=$('deleteBtn'); btn.disabled=true;
    let res; try{ res=(await sbReady()) ? await sb.rpc('delete_my_account') : {error:true}; }catch(err){ res={error:err}; }
    btn.disabled=false;
    if(res.error){ toast(t('eCloud')); return; }
    try{ await sb.auth.signOut({scope:'local'}); }catch(err){}
    authUid=null;
  } else { delete users[session]; store.set('hn_users',users); store.del('hn_session'); }
  users=CLOUD?{}:users; session=null; setImport(null); render(true); toast(t('tDeleted'));
});

/* ---------- medical card ---------- */
const F={name:'mName',birth:'mBirth',blood:'mBlood',allergy:'mAllergy',allergies:'mAllergies',meds:'mMeds',cond:'mCond',phone:'mPhone'};
const QL={birth:'qBirth',blood:'qBlood',allergy:'qAllergy',meds:'qMeds',cond:'qCond',phone:'qPhone'};
function readCard(){ const c={}; for(const k in F) c[k]=$(F[k]).value.trim(); c.show=[...document.querySelectorAll('#qrFields input:checked')].map(i=>i.value); c.frame=frame; return c; }
function fillCard(c){ for(const k in F) $(F[k]).value=c[k]||''; const show=c.show ? (c.show.includes('allergies')||c.allergies!==undefined ? c.show : c.show.concat('allergies')) : Object.keys(F); document.querySelectorAll('#qrFields input').forEach(i=>i.checked=show.includes(i.value)); setFrame(c.frame||'var(--jade)'); }
const fmtDate=v=>{ if(!v) return ''; const [y,m,d]=v.split('-'); return `${d}.${m}.${y}`; };
function cardFields(c){
  const show=c.show||Object.keys(F), v=k=>show.includes(k)&&c[k] ? String(c[k]).replace(/\s+/g,' ') : '';
  const f=['1',lang,v('name'),v('birth'),v('blood'),v('allergy'),v('meds'),v('cond'),v('phone'),'',v('allergies')];  // allergies were added last so older links still decode
  if(!f[10]) f.pop();
  return f;
}
async function cardCode(c){ return encodeCard(cardFields(c)); }
// the link in the QR code: with the server it holds only the card number, so the printed code never changes
function cloudId(){ const u=CLOUD&&session&&users[session]; return u&&u.cardId||''; }
async function cardUrl(c){ return baseUrl()+'#card-'+await cardCode(c); }
let frame='var(--jade)';
function setFrame(f){ frame=f; $('qrFrame').style.setProperty('--frame',f); document.querySelectorAll('.swatch').forEach(s=>s.setAttribute('aria-pressed',String(s.dataset.frame===f))); }
document.querySelectorAll('.swatch').forEach(s=>s.addEventListener('click',()=>{ setFrame(s.dataset.frame); $('savedNote').textContent=''; }));

let lastText='', drawSeq=0;
async function drawQr(animate){
  const seq=++drawSeq, c=readCard(), id=cloudId(), code=id ? 'c-'+id : 'card-'+await cardCode(c); if(seq!==drawSeq) return;
  const text=baseUrl()+'#'+code, px=+$('qrSize').value;
  $('openCard').href='#'+code;
  $('qrSizeVal').textContent=px+' px';
  const filled=Object.keys(F).filter(k=>c[k]).length, pct=Math.round(filled/Object.keys(F).length*100);
  $('completeVal').textContent=pct+'%'; $('completeBar').style.setProperty('--w',pct+'%');
  const r=qrSvg(text,px), fr=$('qrFrame');
  if(!r){ fr.textContent=''; $('qrMeta').textContent=t('qrFail'); return; }
  fr.innerHTML=r.svg; // safe-html: SVG built from QR module coordinates
  $('qrMeta').textContent= id ? `${t('qrPermanent')} · ${r.n}×${r.n} ${t('dots')}` : `${text.length} ${t('chars')} · ${r.n}×${r.n} ${t('dots')}`;
  if(animate&&text!==lastText){ fr.classList.remove('scan'); void fr.offsetWidth; fr.classList.add('scan'); }
  lastText=text; updatePlate();
}
let deb; const live=()=>{ $('savedNote').textContent=''; clearTimeout(deb); deb=setTimeout(()=>drawQr(true),350); };
$('medForm').addEventListener('input',live); $('medForm').addEventListener('change',live);
$('qrSize').addEventListener('input',()=>drawQr(false));
$('medForm').addEventListener('submit',async e=>{
  e.preventDefault(); if(!session||!users[session]) return;
  const btn=e.submitter||$('medForm').querySelector('button[type=submit]');
  users[session].card=readCard();
  if(CLOUD) btn.disabled=true;
  const ok=await persistCard(users[session].card);
  btn.disabled=false;
  $('savedNote').textContent=t(CLOUD ? (ok?'savedCloud':'savedCloudFail') : (ok?'saved':'savedFail')); drawQr(true);
  if(ok) burstFrom($('qrFrame'));
});
$('copyBtn').addEventListener('click',()=>{
  const text=lastText;
  navigator.clipboard.writeText(text).then(()=>toast(t('tCopied')),()=>{
    const ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); toast(t('tCopied')); }catch(err){ toast(t('tCopyManual')); } ta.remove();
  });
});

/* ---------- QR out: PNG download and a printable wallet card ---------- */
function qrMatrix(text){ if(typeof qrcode!=='function') return null; qrcode.stringToBytes=s=>Array.from(new TextEncoder().encode(s)); const q=qrcode(0,'L'); q.addData(text,'Byte'); q.make(); return q; }
$('dlBtn').addEventListener('click',()=>{
  const q=lastText && qrMatrix(lastText); if(!q){ toast(t('qrFail')); return; }
  const c=readCard(), n=q.getModuleCount(), m=Math.floor(900/(n+8)), pad=m*4, W=n*m+pad*2, capH=Math.round(W*.2);
  const cv=document.createElement('canvas'); cv.width=W; cv.height=W+capH; const g=cv.getContext('2d');
  g.fillStyle='#fff'; g.fillRect(0,0,cv.width,cv.height); g.fillStyle='#000';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(q.isDark(y,x)) g.fillRect(pad+x*m,pad+y*m,m,m);
  g.textAlign='center'; g.fillStyle='#C62828'; g.font=`800 ${Math.round(capH*.26)}px Onest, Arial, sans-serif`;
  g.fillText(t('cvBadge').toUpperCase(),W/2,W+capH*.22);
  g.fillStyle='#000'; g.font=`700 ${Math.round(capH*.24)}px Onest, Arial, sans-serif`;
  if(c.show.includes('name') && c.name) g.fillText(c.name,W/2,W+capH*.56,W-pad*2);
  g.fillStyle='#444'; g.font=`500 ${Math.round(capH*.15)}px Onest, Arial, sans-serif`; g.fillText(t('printScan'),W/2,W+capH*.84,W-pad);
  cv.toBlob(b=>{ if(!b){ toast(t('qrFail')); return; } const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='healthnote-qr.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); toast(t('qrSaved')); },'image/png');
});
$('printBtn').addEventListener('click',()=>{
  const r=lastText && qrSvg(lastText,136); if(!r){ toast(t('qrFail')); return; }
  const c=readCard();
  const svg=r.svg.replace('fill="var(--qr-bg)"','fill="#fff"').replace('fill="var(--qr-fg)"','fill="#000"');
  const name=c.show.includes('name')&&c.name ? `<div class="pc-n">${esc(c.name)}</div>` : '';
  $('printSheet').innerHTML=/* safe-html: every value escaped */`<p class="pc-hint">${esc(t('printHint'))}</p><div class="pc">${svg}<div class="pc-body"><div class="pc-k"><i></i>${esc(t('cvBadge'))}</div>${name}<div class="pc-s">${esc(t('printScan'))}</div><div class="pc-103">${esc(t('printCall'))}</div></div></div>`;
  window.print();
});

function apSync(){
  const v=$('regName').value.trim(); $('apName').textContent = v || t('sampleName');
  const q=$('apQr'); if(heroUrl && q.dataset.u!==heroUrl){ const r=qrSvg(heroUrl,112); if(r){ q.innerHTML=r.svg; /* safe-html: QR SVG */ q.dataset.u=heroUrl; } }
}
$('regName').addEventListener('input',apSync);

function render(fresh){
  const u=session&&users[session]; if(fresh) updatePlate();
  $('authView').hidden=!!u; $('workspace').hidden=!u; $('authPreview').hidden=!!u; if(!u) apSync();
  $('headerCta').textContent=t(u?'ctaMine':'ctaCreate');
  $('accountTitle').textContent=t(u?'accUserH':'accGuestH');
  $('accountLead').textContent=t(u?(CLOUD?'accUserPCloud':'accUserP'):'accGuestP');
  if(u){
    $('helloName').textContent=t('hello')+u.name.split(' ')[0]; $('regenRow').hidden=!CLOUD;
    if(fresh){ fillCard(u.card||{name:u.name}); lastText=''; }
    drawQr(fresh);
  }
  if(typeof applyImport==='function') applyImport();
}
/* ---------- 3D bracelet ---------- */
// three.js since r155 uses physical light units: the old intensities are multiplied by π to keep the same look,
// and colours stay as they were written (no automatic sRGB conversion, as in r128)
const LX=Math.PI;
// an emergency card opened from a QR code never downloads the 3D library
const loadThree=()=>(window.__libsLoaded ? HN_lib('three') : Promise.resolve());
function threeSetup(){ if(window.THREE && THREE.ColorManagement) THREE.ColorManagement.enabled=false; }
let heroUrl='', plateDirty=true;
function plateData(){
  const u=session&&users[session];
  const name = u ? u.name : t('sampleName');
  const blood = u ? (u.card&&u.card.blood) || '' : sampleBlood;
  return { name, blood, url: (u && lastText) || heroUrl };
}
function updatePlate(){ plateDirty=true; }

// a tiny procedural photo studio (soft boxes on dark walls) baked into an environment map, so clearcoat, glass and steel have something to reflect
function studioEnv(renderer){
  const sc=new THREE.Scene(), g=new THREE.BoxGeometry(1,1,1);
  const room=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x05070d,side:THREE.BackSide})); room.scale.setScalar(24); sc.add(room);
  const box=(c,k,x,y,z,sx,sy,sz)=>{ const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k)})); m.position.set(x,y,z); m.scale.set(sx,sy,sz); sc.add(m); };
  box(0xffffff,7, 0,9,2, 9,.2,7);      // overhead soft box
  box(0x2f6bff,9, -10,1,-2, .2,7,9);   // blue wall
  box(0x35d0ff,5, 10,-1,3, .2,4,6);    // cyan strip
  box(0xffffff,2.5, 0,1,10.5, 6,3,.2); // front fill
  box(0x6a4dff,3, 3,-9,-3, 6,.2,5);    // violet floor bounce
  const pm=new THREE.PMREMGenerator(renderer), tex=pm.fromScene(sc,.035).texture; pm.dispose(); g.dispose(); return tex;
}
/* ---------- one bracelet model, shared by the hero and the configurator ---------- */
function buildBraceletModel(renderer){
  const lin=c=>new THREE.Color(c).convertSRGBToLinear();
  function rbox(w,h,d,r,b){
    const s=new THREE.Shape(), x=-w/2+b, y=-h/2+b, W=w-2*b, H=h-2*b, R=Math.max(.001,r-b);
    s.moveTo(x+R,y); s.lineTo(x+W-R,y); s.quadraticCurveTo(x+W,y,x+W,y+R); s.lineTo(x+W,y+H-R); s.quadraticCurveTo(x+W,y+H,x+W-R,y+H);
    s.lineTo(x+R,y+H); s.quadraticCurveTo(x,y+H,x,y+H-R); s.lineTo(x,y+R); s.quadraticCurveTo(x,y,x+R,y);
    const g=new THREE.ExtrudeGeometry(s,{depth:Math.max(.001,d-2*b),bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:4,curveSegments:10}); g.center(); return g;
  }
  function texCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=renderer.capabilities.getMaxAnisotropy(); return {c,t}; }

  const model=new THREE.Group();
  const ro=1.5, ri=1.34, bh=.27;

  // band + case
  const band=new THREE.Group(); model.add(band);
  const pts=[], cr=.06, corner=(cx,cy,a0)=>{ for(let i=0;i<=6;i++){ const a=a0+i/6*Math.PI/2; pts.push(new THREE.Vector2(cx+Math.cos(a)*cr, cy+Math.sin(a)*cr)); } };
  corner(ro-cr,-bh+cr,-Math.PI/2); corner(ro-cr,bh-cr,0); corner(ri+cr,bh-cr,Math.PI/2); corner(ri+cr,-bh+cr,Math.PI); pts.push(pts[0].clone());
  const bandMat=new THREE.MeshPhysicalMaterial({color:lin('#2459F5'),roughness:.46,clearcoat:.7,clearcoatRoughness:.28,envMapIntensity:.45});
  band.add(new THREE.Mesh(new THREE.LatheGeometry(pts,180),bandMat));
  for(let k=0;k<2;k++){ const r=new THREE.Mesh(new THREE.TorusGeometry(ro+.004,.01,8,180),bandMat); r.rotation.x=Math.PI/2; r.position.y=k?.19:-.19; band.add(r); }
  const caseMat=new THREE.MeshPhysicalMaterial({color:lin('#18231F'),roughness:.32,metalness:.4,clearcoat:.7,clearcoatRoughness:.2});
  const cw=1.3, ch=.86, cd=.3;
  const cas=new THREE.Mesh(rbox(cw,ch,cd,.2,.05),caseMat); cas.position.z=ro+.02; band.add(cas);
  const zTop=ro+.02+cd/2;
  // charging pins on the case side
  const pinMat=new THREE.MeshStandardMaterial({color:lin('#D9B45A'),metalness:.9,roughness:.25});
  [-.12,.12].forEach(y=>{ const pin=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.02,16),pinMat); pin.rotation.z=Math.PI/2; pin.position.set(cw/2+.005,y,ro+.03); band.add(pin); });

  // battery
  const battery=new THREE.Group(); model.add(battery);
  const batMat=new THREE.MeshStandardMaterial({color:lin('#C9D2CE'),metalness:.75,roughness:.28});
  battery.add(new THREE.Mesh(rbox(.98,.6,.1,.08,.03),batMat));
  const bt=texCanvas(512,256);
  (function(){ const c=bt.c.getContext('2d'); c.fillStyle='#9DBBFF'; c.fillRect(0,0,512,256); c.fillStyle='#0B1430';
    c.font='800 54px Onest, Arial, sans-serif'; c.fillText('Li‑Po 3.7V',36,96); c.font='700 40px Onest, Arial, sans-serif'; c.fillText('180 mAh · HN‑B1',36,160);
    c.fillRect(36,196,440,6); bt.t.needsUpdate=true; })();
  const bl=new THREE.Mesh(new THREE.PlaneGeometry(.8,.4),new THREE.MeshStandardMaterial({map:bt.t,roughness:.6})); bl.position.z=.052; battery.add(bl);
  const wireMat=new THREE.MeshStandardMaterial({color:lin('#22C8FF'),roughness:.5});
  const tab=new THREE.Mesh(new THREE.BoxGeometry(.16,.06,.02),pinMat); tab.position.set(.38,.33,0); battery.add(tab);
  const wire=new THREE.Mesh(new THREE.BoxGeometry(.04,.12,.02),wireMat); wire.position.set(.3,.38,0); battery.add(wire);
  const batZ0=ro+.06;

  // display module
  const display=new THREE.Group(); model.add(display);
  display.add(new THREE.Mesh(rbox(1.2,.78,.07,.16,.03),new THREE.MeshPhysicalMaterial({color:lin('#0D1513'),roughness:.15,metalness:.2,clearcoat:1,clearcoatRoughness:.05})));
  const sc=texCanvas(640,400);
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(1.04,.65),new THREE.MeshStandardMaterial({map:sc.t,roughness:.75,emissive:lin('#ffffff'),emissiveMap:sc.t,emissiveIntensity:.45}));
  screen.position.z=.037; display.add(screen);
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(1.1,.72),new THREE.MeshPhysicalMaterial({color:0xffffff,transparent:true,opacity:.08,roughness:.05,clearcoat:1})); glass.position.z=.04; display.add(glass);
  const dispZ0=zTop+.035;
  let lastKey='';
  function drawScreen(force){
    const d=(typeof plateData==='function')?plateData():{url:'',name:'',blood:''}, k=d.url;
    if(k===lastKey && !force) return; lastKey=k;
    const c=sc.c.getContext('2d'), W=640, H=400;
    c.fillStyle='#E7ECE8'; c.fillRect(0,0,W,H);
    const q=H-48, qx=(W-q)/2, qy=24;
    c.fillStyle='#F6F8F6'; c.fillRect(qx,qy,q,q);
    if(typeof qrcode==='function' && d.url){
      qrcode.stringToBytes=s=>Array.from(new TextEncoder().encode(s));
      const qr=qrcode(0,'L'); qr.addData(d.url,'Byte'); qr.make();
      const n=qr.getModuleCount(), m=(q-20)/n; c.fillStyle='#1A201E';
      for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(qr.isDark(y,x)) c.fillRect(qx+10+x*m,qy+10+y*m,Math.ceil(m),Math.ceil(m));
    }
    sc.t.needsUpdate=true;
  }

  // button
  const button=new THREE.Group(); model.add(button);
  const btnMat=new THREE.MeshPhysicalMaterial({color:lin('#22C8FF'),roughness:.35,clearcoat:.8});
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.09,32),btnMat); cap.rotation.z=Math.PI/2; button.add(cap);
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.12,16),pinMat); stem.rotation.z=Math.PI/2; stem.position.x=.09; button.add(stem);
  const btnX0=cw/2+.03;

  // assembled pose
  display.position.set(0,0,dispZ0); battery.position.set(0,0,batZ0); button.position.set(-btnX0,.12,ro+.04);
  return {model,band,battery,display,button,bandMat,glass,dispZ0,batZ0,btnX0,ro,drawScreen};
}

let brReady=false;
function bracelet(){
  if(brReady) return; brReady=true; threeSetup();
  const canvas=$('brCanvas'), stage=$('brStage');
  if(typeof THREE==='undefined'){ $('brFallback').hidden=false; canvas.hidden=true; return; }
  let renderer;
  try{ renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true}); }catch(e){ $('brFallback').hidden=false; canvas.hidden=true; return; }
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.02;
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(32,1,.1,100);
  camera.position.set(0,.4,7.2); camera.lookAt(0,0,0);
  try{ scene.environment=studioEnv(renderer); }catch(e){}
  scene.add(new THREE.HemisphereLight(0xffffff,0x1a1d22,LX*(scene.environment?.28:.9)));
  const key=new THREE.DirectionalLight(0xffffff,LX*1.1); key.position.set(3,5,6); scene.add(key);
  const rim=new THREE.DirectionalLight(0x3d7bff,LX*.8); rim.position.set(-5,-2,-4); scene.add(rim);
  const fill=new THREE.PointLight(0x22c8ff,LX*.5,20,0); fill.position.set(-4,2,4); scene.add(fill);

  const group=new THREE.Group(); scene.add(group);
  const inner=new THREE.Group(); group.add(inner);

  // the same bracelet as on the home page, assembled
  const BM=buildBraceletModel(renderer), bandMat=BM.bandMat;
  BM.model.position.z=-.1; inner.add(BM.model);
  const drawPlate=()=>{ BM.drawScreen(true); plateDirty=false; };

  // interaction
  const base={x:.3,y:-.2}; let rx=base.x, ry=base.y, vx=0, vy=0, drag=null, auto=!reduced, scale=1, scaleT=1;
  const targetColor=new THREE.Color('#2F6BFF').convertSRGBToLinear();
  $('brAuto').setAttribute('aria-pressed',String(auto));
  canvas.addEventListener('pointerdown',e=>{ drag={x:e.clientX,y:e.clientY,t:performance.now()}; canvas.setPointerCapture(e.pointerId); vx=vy=0; });
  canvas.addEventListener('pointermove',e=>{ if(!drag) return; const dx=e.clientX-drag.x, dy=e.clientY-drag.y; drag.x=e.clientX; drag.y=e.clientY;
    vy=dx*.008; vx=e.pointerType==='touch'?0:dy*.006; ry+=vy; rx=Math.max(-1.1,Math.min(1.2,rx+vx)); });
  const end=()=>{ drag=null; }; canvas.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end);
  canvas.addEventListener('dblclick',()=>{ vy+=.45; });
  canvas.addEventListener('keydown',e=>{ const k={ArrowLeft:[0,-.25],ArrowRight:[0,.25],ArrowUp:[-.2,0],ArrowDown:[.2,0]}[e.key]; if(!k) return; e.preventDefault(); rx=Math.max(-1.1,Math.min(1.2,rx+k[0])); ry+=k[1]; });
  $('brSpin').onclick=()=>{ vy+=.5; };
  $('brAuto').onclick=()=>{ auto=!auto; $('brAuto').setAttribute('aria-pressed',String(auto)); };
  $('brReset').onclick=()=>{ rx=base.x; ry=base.y; vx=vy=0; };
  $('brColors').addEventListener('click',e=>{ const b=e.target.closest('.swatch'); if(!b) return; targetColor.set(b.dataset.color).convertSRGBToLinear(); $('brColors').querySelectorAll('.swatch').forEach(s=>s.setAttribute('aria-pressed',String(s===b))); if(!reduced) vy+=.12; });
  $('brSizes').addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(!b) return; scaleT=+b.dataset.size; $('brSizes').querySelectorAll('.chip').forEach(s=>s.setAttribute('aria-pressed',String(s===b))); });

  function resize(){ const w=stage.clientWidth, h=stage.clientHeight; if(!w||!h) return; renderer.setSize(w,h,false); camera.aspect=w/h; const dist=2.25/Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/Math.min(1,w/h); camera.position.set(0,dist*.06,dist); camera.lookAt(0,0,0); camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(stage); resize();

  let visible=true, t0=performance.now();
  new IntersectionObserver(es=>{ visible=es[0].isIntersecting; if(visible) requestAnimationFrame(loop); }).observe(stage);
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(updatePlate);
  function loop(now){
    if(!visible) return;
    if(plateDirty) drawPlate();
    if(!drag){ ry+=vy; rx=Math.max(-1.1,Math.min(1.2,rx+vx)); vy*=.95; vx*=.9; if(auto) ry+=.004; rx+=(base.x-rx)*.01; }
    scale+=(scaleT-scale)*.12; bandMat.color.lerp(targetColor,.12);
    group.rotation.set(rx,ry,0); group.scale.setScalar(scale);
    group.position.y = reduced?0:Math.sin((now-t0)/900)*.08;
    inner.rotation.z = reduced?0:Math.sin((now-t0)/1300)*.05;
    renderer.render(scene,camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
// lazy: the configurator's WebGL context is only created when its page is opened
const braceletWhenReady=()=>loadThree().then(bracelet);
if('IntersectionObserver' in window){ const bo=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)){ bo.disconnect(); braceletWhenReady(); } },{rootMargin:'300px'}); bo.observe($('brStage')); } else braceletWhenReady();


/* ---------- hero: exploded bracelet ---------- */
function heroExplode(){
  threeSetup();
  const hero=$('hero'), scroller=$('heroScroll'), canvas=$('heroCanvas'), vis=$('heroVisual'), svg=$('heroLines');
  const PARTS=['display','battery','button','band'];
  const COL={display:'#DCE6FF',battery:'#9DBBFF',button:'#22C8FF',band:'#3D7BFF'};
  const labels={}, chips={};
  document.querySelectorAll('#heroLabels .xlabel').forEach(el=>labels[el.dataset.part]=el);
  document.querySelectorAll('#heroParts .pchip[data-part]').forEach(el=>chips[el.dataset.part]=el);
  if(typeof THREE==='undefined'){ hero.classList.add('no3d'); return; }
  let renderer;
  try{ renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true}); }catch(e){ hero.classList.add('no3d'); return; }
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio||1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.12;
  const rich=fine && innerWidth>880;   // real shadows and denser dust only where there is GPU headroom
  if(rich){ renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFShadowMap; }
  const NS='http://www.w3.org/2000/svg', lines={};
  PARTS.forEach(p=>{ const l=document.createElementNS(NS,'line'), c=document.createElementNS(NS,'circle'); c.setAttribute('r','4'); c.style.stroke=COL[p]; svg.append(l,c); lines[p]={l,c}; });

  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(30,1,.1,100);
  camera.position.set(0,0,12); camera.lookAt(0,0,0);
  try{ scene.environment=studioEnv(renderer); }catch(e){}
  scene.add(new THREE.HemisphereLight(0xe8eeff,0x08090b,LX*(scene.environment?.3:.7)));
  const key=new THREE.DirectionalLight(0xffffff,LX*1.15); key.position.set(4,6,9); scene.add(key);
  if(rich){ key.castShadow=true; key.shadow.mapSize.set(1024,1024); key.shadow.bias=-.0006; key.shadow.radius=5;
    const c=key.shadow.camera; c.left=c.bottom=-5; c.right=c.top=5; c.near=1; c.far=30; c.updateProjectionMatrix(); }
  const rimG=new THREE.DirectionalLight(0x3d7bff,LX*1.4); rimG.position.set(-7,3,-5); scene.add(rimG);
  const rimP=new THREE.DirectionalLight(0x22c8ff,LX*.6); rimP.position.set(6,-4,-4); scene.add(rimP);
  const lin=c=>new THREE.Color(c).convertSRGBToLinear();

  const rig=new THREE.Group(); scene.add(rig);
  const BM=buildBraceletModel(renderer), {model,band,battery,display,button,bandMat,glass,dispZ0,batZ0,btnX0,ro}=BM, drawScreen=()=>BM.drawScreen();
  rig.add(model);
  if(rich) model.traverse(o=>{ if(o.isMesh && o!==glass){ o.castShadow=true; o.receiveShadow=true; } });
  // dust hanging in the light: real depth in front of and behind the bracelet
  const DN=rich?420:150, dpos=new Float32Array(DN*3);
  for(let i=0;i<DN;i++){ dpos[i*3]=(Math.random()-.5)*18; dpos[i*3+1]=(Math.random()-.5)*10; dpos[i*3+2]=(Math.random()-.5)*12-1; }
  const dgeo=new THREE.BufferGeometry(); dgeo.setAttribute('position',new THREE.BufferAttribute(dpos,3));
  const dsp=document.createElement('canvas'); dsp.width=dsp.height=64;
  (function(){ const c=dsp.getContext('2d'), g=c.createRadialGradient(32,32,0,32,32,32); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.35,'rgba(255,255,255,.45)'); g.addColorStop(1,'rgba(255,255,255,0)'); c.fillStyle=g; c.fillRect(0,0,64,64); })();
  const dust=new THREE.Points(dgeo,new THREE.PointsMaterial({size:.085,map:new THREE.CanvasTexture(dsp),transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending,color:0xa9c2ff,sizeAttenuation:true}));
  scene.add(dust);

  const parts={display,battery,button,band};
  const anchors={display:new THREE.Vector3(.5,.1,.04),battery:new THREE.Vector3(.44,0,.05),button:new THREE.Vector3(-.05,0,0),band:new THREE.Vector3(ro*.97,.27,-.3)};

  // state
  let W=1,H=1,s=1,visR=null,comp=null, mx=0,my=0, smx=0,smy=0, E=0, sp=0, active=null, stickTop=0, range=0, pinW=0, vh=innerHeight;
  scroller.classList.add('pinned');
  function pin(){ // hero sticks while the page scrolls through `range` px
    // phones change innerHeight while the address bar slides; only re-measure when the width changes
    if(innerWidth!==pinW){ pinW=innerWidth; vh=innerHeight; }
    const headH=document.querySelector('header.top').offsetHeight;
    hero.style.setProperty('--head-h',headH+'px');
    const heroH=hero.offsetHeight;
    stickTop=Math.min(headH, vh-heroH);
    range=0;   // the bracelet comes apart on click, not on scroll
    hero.style.top=stickTop+'px'; scroller.style.height=(heroH+range)+'px';
  }
  var posA=[0,0], posB=[0,0], sA=1, sB=1; const bigQ=matchMedia('(min-width:881px) and (min-height:561px)');
  const lsize={};
  function measureLabels(){ PARTS.forEach(p=>{ lsize[p]=[labels[p].offsetWidth,labels[p].offsetHeight]; }); }
  function layout(){
    W=hero.clientWidth; H=hero.clientHeight; if(!W||!H) return;
    pin(); measureLabels();
    narrowMode = vis.getBoundingClientRect().width < 520;
    renderer.setSize(W,H,false); camera.aspect=W/H; camera.updateProjectionMatrix();
    const hr=hero.getBoundingClientRect(), vr=vis.getBoundingClientRect(), chipsH=$('heroParts').offsetHeight+18;
    visR={x:vr.left-hr.left,y:vr.top-hr.top,w:vr.width,h:vr.height-chipsH};
    const nar=narrow(), colW=nar?0:Math.min(240,visR.w*.36), topRes=nar?118:0;
    comp={x:visR.x,y:visR.y+topRes,w:visR.w-colW,h:visR.h-topRes};
    const halfH=camera.position.z*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)), halfW=halfH*camera.aspect;
    let cx=comp.x+comp.w/2, cy=comp.y+comp.h/2;
    const pxPerUnit=H/(2*halfH);
    posB=[(cx/W*2-1)*halfW, -(cy/H*2-1)*halfH];
    sB=Math.min(comp.w/(3.7*pxPerUnit), comp.h/(4.9*pxPerUnit));
    if(!bigQ.matches && nar){ // phones: the assembled bracelet fills its box; it only shrinks while it comes apart
      cx=visR.x+visR.w/2; cy=visR.y+visR.h*.5; posA=[(cx/W*2-1)*halfW, -(cy/H*2-1)*halfH];
      sA=Math.min(visR.w/(3.25*pxPerUnit), visR.h/(3.6*pxPerUnit)); }
    else if(!bigQ.matches){ posA=posB; sA=sB; }
    else { // keep the assembled bracelet below the headline so no word is hidden behind it
      const tr=hero.querySelector('.hero-title').getBoundingClientRect(), top=Math.max(visR.y, tr.bottom-hr.top+8), hh=visR.y+visR.h-top;
      sA=Math.min(visR.w/(3.5*pxPerUnit), visR.h/(4.35*pxPerUnit), hh/(2.9*pxPerUnit));
      cx=visR.x+visR.w*.54; cy=Math.max(visR.y+visR.h*.72, top+sA*pxPerUnit*1.45); posA=[(cx/W*2-1)*halfW, -(cy/H*2-1)*halfH]; }
    s=sA; rig.position.set(posA[0],posA[1],0);
    rig.scale.setScalar(s);
    const ob=$('heroOrbit'), od=s*pxPerUnit*4.3; ob.style.width=ob.style.height=od.toFixed(0)+'px'; ob.style.left=(cx-od/2).toFixed(0)+'px'; ob.style.top=(cy-od/2).toFixed(0)+'px';
  }
  let narrowMode=false; const narrow=()=>narrowMode;
  new ResizeObserver(layout).observe(hero); addEventListener('resize',layout); layout();
  const lro=new ResizeObserver(measureLabels); PARTS.forEach(p=>lro.observe(labels[p]));

  const clamp=x=>Math.max(0,Math.min(1,x)), smoother=x=>x*x*x*(x*(x*6-15)+10);
  const damp=(cur,to,tau,dt)=>cur+(to-cur)*(1-Math.exp(-dt/tau)); // frame-rate independent easing
  // scroll progress 0..1 across the pinned stretch
  function progress(){ if(!range) return 0; return clamp((stickTop-scroller.getBoundingClientRect().top)/range); }
  const P0=.03, P1=.4, STEP=(1-P1)/4;
  const center=i=>P1+(i+.5)*STEP;
  // apart = target state (0 assembled, 1 apart); sel = the part the visitor picked
  let apart=0, sel=null;
  function setApart(on){ apart=on?1:0; if(!on) sel=null; else if(!sel && narrow()) sel='display'; vis.classList.toggle('open',!!on); const hs=hint.querySelector('[data-i]'); hs.dataset.i=on?'tapHintClose':'tapHint'; hs.textContent=t(hs.dataset.i); }
  PARTS.forEach((p,i)=>chips[p].addEventListener('click',()=>{
    if(!apart){ setApart(true); sel=p; } else sel=(sel===p && !narrow())?null:p;
  }));
  hero.addEventListener('pointermove',e=>{ const r=hero.getBoundingClientRect(); mx=(e.clientX-r.left)/r.width-.5; my=(e.clientY-r.top)/r.height-.5; });
  hero.addEventListener('pointerleave',()=>{ mx=my=0; });
  // grab the bracelet and spin it; it coasts, then settles back to its pose
  let spin=0, spinV=0, grab=null;
  let down=null;
  vis.addEventListener('pointerdown',e=>{ if(e.target.closest('button,a')) return; grab=e.clientX; down={x:e.clientX,y:e.clientY,moved:0}; spinV=0; try{ vis.setPointerCapture(e.pointerId); }catch(err){} });
  vis.addEventListener('pointermove',e=>{ if(grab===null) return; const d=(e.clientX-grab)*.011; grab=e.clientX; spin+=d; spinV=d; if(down) down.moved=Math.max(down.moved,Math.hypot(e.clientX-down.x,e.clientY-down.y)); });
  vis.addEventListener('pointerup',e=>{ const wasTap=down && down.moved<8 && !e.target.closest('button,a'); grab=null; down=null; if(wasTap) setApart(!apart); });
  vis.addEventListener('pointercancel',()=>{ grab=null; down=null; });
  // keyboard and screen readers use the part buttons below the bracelet: the stage itself holds them, so it can't be a button too
  let lastActive='-';
  function sync(){ PARTS.forEach(p=>chips[p].setAttribute('aria-pressed',String(active===p))); }

  const v=new THREE.Vector3(), focus={display:0,battery:0,button:0,band:0};
  function project(p){ v.copy(anchors[p]); parts[p].localToWorld(v); v.project(camera); return [(v.x+1)/2*W,(1-v.y)/2*H]; }
  function placeLabels(alpha){
    const nar=narrow(), items=[];
    PARTS.forEach(p=>{
      const el=labels[p], ln=lines[p], f=focus[p];
      const o=nar ? alpha*smoother(clamp((f-.5)*2)) : alpha*(.45+.55*f);
      el.classList.toggle('on',f>.5);
      if(o<.01){ el.style.opacity='0'; el.style.visibility='hidden'; ln.l.style.opacity=ln.c.style.opacity='0'; return; }
      el.style.visibility='visible';
      const [ax,ay]=project(p), [lw,lh]=lsize[p]||[220,90]; items.push({p,el,ln,o,f,ax,ay,lw,lh});
    });
    if(nar){ // labels share the strip above the bracelet and cross-fade
      items.forEach(it=>{ const lx=Math.max(12,visR.x), ly=visR.y+4; it.lx=lx; it.ly=ly+(1-it.f)*8; it.ex=Math.min(Math.max(it.ax,lx+20),lx+it.lw-20); it.ey=it.ly+it.lh; });
    } else { // callout column on the right, ordered by height, no overlaps
      const lx=visR.x+visR.w-Math.max(...PARTS.map(p=>(lsize[p]||[220])[0]));
      items.sort((a,b)=>a.ay-b.ay);
      let y=visR.y; items.forEach(it=>{ it.ly=Math.max(y,it.ay-it.lh/2); y=it.ly+it.lh+10; });
      const over=y-10-(visR.y+visR.h); if(over>0) items.forEach(it=>it.ly-=over);
      items.forEach(it=>{ it.lx=lx+(1-alpha)*16; it.ex=it.lx; it.ey=it.ly+Math.min(it.lh-10,Math.max(10,it.ay-it.ly)); });
    }
    items.forEach(it=>{
      it.el.style.transform=`translate3d(${it.lx.toFixed(1)}px,${it.ly.toFixed(1)}px,0)`;
      it.el.style.opacity=it.o.toFixed(3);
      const L=it.ln.l; L.setAttribute('x1',it.ax.toFixed(1)); L.setAttribute('y1',it.ay.toFixed(1)); L.setAttribute('x2',it.ex.toFixed(1)); L.setAttribute('y2',it.ey.toFixed(1));
      it.ln.c.setAttribute('cx',it.ax.toFixed(1)); it.ln.c.setAttribute('cy',it.ay.toFixed(1));
      const lo=(it.o*(nar?1:.6+.4*it.f)).toFixed(3); L.style.opacity=lo; it.ln.c.style.opacity=lo; L.style.stroke=it.f>.5?COL[it.p]:'';
    });
  }

  let running=true, last=performance.now(); const hint=$('scrollHint');
  new IntersectionObserver(es=>{ const was=running; running=es[0].isIntersecting; if(running&&!was){ last=performance.now(); requestAnimationFrame(loop); } }).observe(hero);
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>{ BM.drawScreen(true); layout(); });
  let frame=0, t0=0, lastPct=-1, slow=0, tier=0;
  sp=progress();
  function loop(now){
    if(!running) return;
    if(!visR){ layout(); if(!visR){ requestAnimationFrame(loop); return; } }   // the hero is hidden (another page is open): measure once it shows
    const raw=(now-last)/1000, dt=Math.min(.05,raw); last=now; if(!t0 || root.classList.contains('preloading')) t0=now;
    // adaptive quality: if frames stay slow, drop shadows and resolution instead of stuttering
    if(now-t0>2600 && tier<2){ slow=raw>.042?slow+1:Math.max(0,slow-2);
      if(slow>36){ slow=0; tier++;
        if(tier===1){ renderer.shadowMap.enabled=false; key.castShadow=false; scene.traverse(o=>{ if(o.material) o.material.needsUpdate=true; }); renderer.setPixelRatio(1); }
        else { renderer.setPixelRatio(.7); dust.visible=false; }
        renderer.setSize(W,H,false); } }
    const intro=reduced?1:smoother(clamp((now-t0-150)/1700));
    sp=reduced?apart:damp(sp,apart,.32,dt);       // 0 assembled → 1 apart, eased
    smx=damp(smx,mx,.35,dt); smy=damp(smy,my,.35,dt);
    E=smoother(clamp(sp));
    // the part the visitor picked is in focus
    PARTS.forEach(pp=>{ const w=(E>.9 && sel===pp)?1:0; focus[pp]=reduced?w:damp(focus[pp],w,.12,dt); });
    active=E>.9?sel:null;
    const k=active||'-'; if(k!==lastActive){ lastActive=k; sync(); }
    const pct=Math.round(E*100); if(pct!==lastPct){ lastPct=pct; $('hudVal').textContent=pct+'%'; $('hudBar').style.transform=`scaleX(${(E).toFixed(3)})`; hero.style.setProperty('--e',E.toFixed(3)); }
    if(frame++%30===0) drawScreen();
    // per-part explode, overlapping windows so the motion reads as one continuous move
    const e=i=>smoother(clamp((E-i*.13)/.61));
    const eD=e(0), eB=e(1), eBt=e(2), eBand=e(3);
    display.position.set(0,0,dispZ0+2.3*eD);
    display.rotation.set(.6*eD,-.12*eD,.04*eD);
    battery.position.set(0,0,batZ0+1.25*eB);
    battery.rotation.set(.45*eB,.08*eB,-.05*eB);
    button.position.set(-btnX0-.9*eBt,.12,ro+.04+.55*eBt);
    button.rotation.set(0,0,-.5*eBt);
    band.position.set(0,0,-.3*eBand);
    PARTS.forEach(pp=>parts[pp].scale.setScalar(1+.06*focus[pp]));
    model.position.z=-.1-1.0*E;
    const t=now/1000, sway=reduced?0:Math.sin(t*.38)*.1, bob=reduced?0:Math.sin(t*.6)*.04;
    if(grab===null){ spin+=spinV; spinV*=.95; if(Math.abs(spinV)<.004) spin=damp(spin,Math.round(spin/6.2832)*6.2832,.5,dt); }
    rig.rotation.set(-1.0+.3*(1-E)+smy*.2-(1-intro)*.5, .32+.12*(1-E)+sway+smx*.4-(1-intro)*1.6+spin, 0);
    rig.position.set(posA[0]+(posB[0]-posA[0])*E, posA[1]+(posB[1]-posA[1])*E, 0);
    rig.scale.setScalar((sA+(sB-sA)*E)*(.78+.22*intro));
    if(!reduced){ dust.rotation.y=t*.018+smx*.22; dust.rotation.x=smy*.14; dust.position.y=sp*2.2; }
    model.position.y=bob;
    renderer.render(scene,camera);
    rig.updateMatrixWorld(true);
    placeLabels(smoother(clamp((E-.7)/.3)));
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
// three.js is the heaviest library: it downloads alongside the page and the hero waits for it alone
loadThree().then(heroExplode);


/* ---------- navigation: mobile menu, current page, back to top ---------- */
const pages=[...document.querySelectorAll('.page')], PAGE_OF={top:'home'};
pages.forEach(pg=>pg.querySelectorAll('[id]').forEach(el=>{ PAGE_OF[el.id]=pg.dataset.page; }));
let curPage=null;
const navLinks=[...document.querySelectorAll('nav.links a, .mnav a[href^="#"]:not(.btn), .foot-nav a')];
function markNav(){ setTimeout(()=>navPillSync(),0); navLinks.forEach(a=>{ const pg=PAGE_OF[a.getAttribute('href').slice(1)]; if(pg===curPage && !(pg==='home'&&a.closest('.foot-nav'))) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); }); }
(function nav(){
  const header=$('siteHeader'), btn=$('menuBtn'), panel=$('mobileNav'), toTop=$('toTop');
  const setMenu=open=>{ panel.hidden=!open; btn.setAttribute('aria-expanded',String(open)); header.classList.toggle('menu-open',open); };
  btn.addEventListener('click',()=>setMenu(panel.hidden));
  panel.addEventListener('click',e=>{ if(e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && !panel.hidden){ setMenu(false); btn.focus(); } });
  document.addEventListener('click',e=>{ if(!panel.hidden && !header.contains(e.target)) setMenu(false); });
  addEventListener('resize',()=>{ if(innerWidth>1180 && !panel.hidden) setMenu(false); });
  function onScroll(){ header.classList.toggle('scrolled',scrollY>8); toTop.hidden = scrollY < innerHeight*1.2; }
  addEventListener('scroll',onScroll,{passive:true}); onScroll();
  toTop.addEventListener('click',e=>{ e.preventDefault(); jump(0,!reduced); });
})();

/* ---------- FAQ: smooth open and close ---------- */
document.querySelectorAll('.faq details').forEach(d=>{
  const sum=d.querySelector('summary'), body=d.querySelector('p'); let anim=null;
  sum.addEventListener('click',e=>{
    if(reduced) return; e.preventDefault(); if(anim) anim.cancel();
    const ease='cubic-bezier(.2,.7,.2,1)';
    if(d.open){
      const h=body.offsetHeight; d.classList.add('closing'); body.style.overflow='hidden';
      anim=body.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0,paddingBottom:'0px'}],{duration:280,easing:ease});
      anim.onfinish=()=>{ d.open=false; d.classList.remove('closing'); body.style.overflow=''; anim=null; };
    } else {
      d.open=true; const h=body.offsetHeight; body.style.overflow='hidden';
      anim=body.animate([{height:'0px',opacity:0,paddingBottom:'0px'},{height:h+'px',opacity:1}],{duration:380,easing:ease});
      anim.onfinish=()=>{ body.style.overflow=''; anim=null; };
    }
  });
});

/* ---------- motion system ---------- */
if(!reduced) root.classList.add('fx');
$('motionToggle').setAttribute('aria-pressed',String(!reduced));
$('motionToggle').addEventListener('click',()=>{ store.set('hn_motion',reduced?'on':'off'); location.reload(); });
// headings: every word rises out of its own mask
function splitAll(){
  document.querySelectorAll('.split').forEach(h=>{
    const words=h.textContent.trim().split(/\s+/); h.textContent='';
    words.forEach((w,i)=>{ const o=document.createElement('span'), n=document.createElement('span'); o.className='sw'; n.style.setProperty('--i',i); n.textContent=w; o.appendChild(n); h.appendChild(o); h.appendChild(document.createTextNode(' ')); });
  });
}
// line icons draw themselves
document.querySelectorAll('.ico svg *, .ex-go svg *, .np-go svg *').forEach(el=>el.setAttribute('pathLength','1'));
const RSEL=['.block-head > *','.demo .stage','.br-stage','.br-controls','.specs > div','.br-side > .btn','.stats','.about-card','.quote','.feature','.step','.faq details','#account .panel','.ex','.aid-main > *','.timer','.aid-note','.marquee','.nextpage'].join(',');
let rio=null; const owners=new Map();
function armReveals(scope){
  if(reduced || !('IntersectionObserver' in window)){ scope.querySelectorAll('.split').forEach(h=>h.classList.add('on')); return; }
  if(rio) rio.disconnect(); owners.clear();
  rio=new IntersectionObserver(es=>es.forEach(en=>{
    if(!en.isIntersecting) return; rio.unobserve(en.target);
    (owners.get(en.target)||[]).forEach(el=>{
      el.classList.add('seen');
      if(el.classList.contains('split')){ el.classList.add('on'); return; }
      el.classList.add('in');
      const done=e=>{ if(e.target!==el||e.propertyName!=='opacity') return; el.classList.remove('rv','in'); el.style.removeProperty('--rd'); el.removeEventListener('transitionend',done); };
      el.addEventListener('transitionend',done);
    });
  }),{rootMargin:'0px 0px -6% 0px',threshold:0});
  const els=[...scope.querySelectorAll(RSEL)];
  els.forEach(el=>{
    const split=el.classList.contains('split'), trg=split?el.parentElement:el;
    el.classList.remove('in','on','seen');
    if(!split){ const sib=[...el.parentElement.children].filter(c=>els.includes(c)); el.style.setProperty('--rd',(Math.max(0,sib.indexOf(el))%5)*90+'ms'); el.classList.add('rv'); }
    if(!owners.has(trg)){ owners.set(trg,[]); rio.observe(trg); } owners.get(trg).push(el);
  });
}

/* ---------- pages ---------- */
function swapTo(name,id){
  pages.forEach(pg=>{ pg.hidden = pg.dataset.page!==name; });
  curPage=name; document.body.dataset.page=name; markNav(); preSwap();
  const pg=pages.find(x=>x.dataset.page===name), el=id && id!=='top' && $(id);
  const y = el && el!==pg.firstElementChild && !el.contains(pg.firstElementChild) ? el.getBoundingClientRect().top+scrollY-84 : 0;
  jump(Math.max(0,y),false);
  armReveals(pg); dispatchEvent(new Event('resize')); dispatchEvent(new Event('scroll')); afterSwap(pg,el);
}
function showPage(name,id){
  if(name===curPage){ const el=id && id!=='top' && $(id); jump(el?el.getBoundingClientRect().top+scrollY-84:0,!reduced); return; }
  const c=$('curtain');
  if(curPage===null || reduced || !c.animate){ swapTo(name,id); return; }
  if(c._busy){ c._next=[name,id]; return; }   // a click mid-transition waits for the wipe to finish
  c._busy=true; c.hidden=false;
  const ease='cubic-bezier(.76,0,.24,1)', out='cubic-bezier(.2,.7,.2,1)';
  const cols=[...c.querySelectorAll('.cur-cols i')], mid=c.querySelector('.cur-mid');
  const link=document.querySelector(`nav.links a[href="#${name}"]`);
  $('curTitle').textContent = name==='home' ? 'HealthNote' : name==='account' ? t('ctaCreate') : (link ? link.textContent : name);
  $('curK').textContent = String(pages.findIndex(p=>p.dataset.page===name)).padStart(2,'0')+' / '+String(pages.length-1).padStart(2,'0');
  const covers=cols.map((el,i)=>el.animate([{transform:'scaleY(0)',transformOrigin:'50% 100%'},{transform:'scaleY(1)',transformOrigin:'50% 100%'}],{duration:560,delay:i*60,easing:ease,fill:'forwards'}));
  mid.animate([{opacity:0,transform:'translateY(50px)'},{opacity:1,transform:'none'}],{duration:620,delay:300,easing:out,fill:'forwards'});
  document.querySelector('main').animate([{opacity:1,transform:'none'},{opacity:.25,transform:'translateY(-40px) scale(.985)'}],{duration:640,easing:ease});
  covers[covers.length-1].finished.then(()=>{
    swapTo(name,id);
    setTimeout(()=>{
      const pg=pages.find(p=>p.dataset.page===name);
      pg.animate([{opacity:0,transform:'translateY(80px)'},{opacity:1,transform:'none'}],{duration:1000,delay:120,easing:out,fill:'backwards'});
      mid.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-50px)'}],{duration:420,easing:ease,fill:'forwards'});
      const opens=cols.map((el,i)=>el.animate([{transform:'scaleY(1)',transformOrigin:'50% 0%'},{transform:'scaleY(0)',transformOrigin:'50% 0%'}],{duration:640,delay:80+i*60,easing:ease,fill:'forwards'}));
      opens[opens.length-1].finished.then(()=>{
        c.hidden=true; c._busy=false;
        [...cols,mid].forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
        const nx=c._next; c._next=null; if(nx && nx[0]!==curPage) showPage(nx[0],nx[1]);
      });
    },260);
  });
}

/* ---------- first aid page ---------- */
let aidKey='epi';
$('aidTabs').innerHTML=/* safe-html: fixed keys */PRESETS.map(k=>`<button type="button" class="chip" data-p="${k}"></button>`).join('');
function fillAid(anim){
  $('aidTabs').querySelectorAll('.chip').forEach(c=>{ c.textContent=t('p_'+c.dataset.p+'_n'); c.setAttribute('aria-pressed',String(c.dataset.p===aidKey)); });
  const ol=$('aidSteps'); ol.textContent='';
  [1,2,3].forEach(i=>{ const li=document.createElement('li'); li.textContent=t('a_'+aidKey+'_'+i); ol.appendChild(li); });
  $('aidDont').textContent=t('a_'+aidKey+'_x'); $('aidCall').textContent=t('a_'+aidKey+'_c');
  if(anim && !reduced) [...ol.children,$('aidDont').parentElement,$('aidCall').closest('.aid-call')].forEach((el,i)=>el.animate([{opacity:0,transform:'translateX(-14px)'},{opacity:1,transform:'none'}],{duration:520,delay:i*80,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'}));
}
$('aidTabs').addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(!b||b.dataset.p===aidKey) return; aidKey=b.dataset.p; fillAid(true); });
const tm={t0:0,acc:0,run:false,raf:0};
function tmRender(){
  const sec=(tm.acc+(tm.run?performance.now()-tm.t0:0))/1000, m=Math.floor(sec/60), ss=Math.floor(sec%60), over=sec>=300;
  $('timerVal').textContent=m+':'+String(ss).padStart(2,'0');
  $('timerArc').style.strokeDashoffset=String(1-Math.min(1,sec/300));
  $('timer').classList.toggle('alert',over); $('timer').classList.toggle('running',tm.run);
  $('timerState').textContent=t(over?'tAlert':tm.run?'tRun':'tIdle'); $('timerGo').textContent=t(tm.run?'tStop':'tStart');
  if(tm.run) tm.raf=requestAnimationFrame(tmRender);
}
$('timerGo').addEventListener('click',()=>{ if(tm.run){ tm.acc+=performance.now()-tm.t0; tm.run=false; cancelAnimationFrame(tm.raf); } else { tm.t0=performance.now(); tm.run=true; } tmRender(); });
$('timerReset').addEventListener('click',()=>{ tm.acc=0; tm.run=false; cancelAnimationFrame(tm.raf); tmRender(); });

/* ---------- features: arrows and counter for the phone swipe ---------- */
(function featSwipe(){
  const tr=document.querySelector('.features'), cards=[...tr.children], prev=$('featPrev'), next=$('featNext'), cnt=$('featCount');
  const idx=()=>{ const x=tr.scrollLeft; let best=0,bd=1e9; cards.forEach((c,i)=>{ const d=Math.abs(c.offsetLeft-tr.offsetLeft-16-x); if(d<bd){bd=d;best=i;} }); return best; };
  function sync(){ const i=idx(), end=tr.scrollLeft+tr.clientWidth>=tr.scrollWidth-4; prev.disabled=i===0&&tr.scrollLeft<4; next.disabled=end; cnt.textContent=(end?cards.length:i+1)+' / '+cards.length; }
  function go(d){ const i=Math.max(0,Math.min(cards.length-1,idx()+d)); tr.scrollTo({left:cards[i].offsetLeft-tr.offsetLeft-16,behavior:reduced?'auto':'smooth'}); }
  prev.addEventListener('click',()=>go(-1)); next.addEventListener('click',()=>go(1));
  let raf=0; tr.addEventListener('scroll',()=>{ if(!raf) raf=requestAnimationFrame(()=>{ raf=0; sync(); }); },{passive:true});
  addEventListener('resize',sync); sync();
})();

/* ---------- pointer effects (mouse only) ---------- */
if(fine && !reduced){
  // buttons: the fill circle starts where the pointer came in and leaves where it went out
  document.addEventListener('pointerover',e=>{ const b=e.target.closest && e.target.closest('.btn'); if(!b || b.contains(e.relatedTarget)) return; const r=b.getBoundingClientRect();
    b.style.setProperty('--fx',((e.clientX-r.left)/r.width*100).toFixed(1)+'%'); b.style.setProperty('--fy',((e.clientY-r.top)/r.height*100).toFixed(1)+'%'); });
  document.addEventListener('pointerout',e=>{ const b=e.target.closest && e.target.closest('.btn'); if(!b || b.contains(e.relatedTarget)) return; const r=b.getBoundingClientRect();
    b.style.setProperty('--fx',((e.clientX-r.left)/r.width*100).toFixed(1)+'%'); b.style.setProperty('--fy',((e.clientY-r.top)/r.height*100).toFixed(1)+'%'); });
  // small round controls are magnetic too
  document.querySelectorAll('.icon-btn,.np-go,.to-top,.swatch').forEach(b=>{
    b.addEventListener('pointermove',e=>{ const r=b.getBoundingClientRect(); b.style.translate=`${((e.clientX-r.left-r.width/2)*.3).toFixed(1)}px ${((e.clientY-r.top-r.height/2)*.3).toFixed(1)}px`; });
    b.addEventListener('pointerleave',()=>{ b.style.translate=''; });
  });
  // tilt + glare
  document.querySelectorAll('.tilt, .feature, .about-card, .medcard').forEach(el=>{
    el.classList.add('tilt'); if(!el.querySelector(':scope > .edge')){ const g=document.createElement('i'); g.className='edge'; g.setAttribute('aria-hidden','true'); el.appendChild(g); }
    el.addEventListener('pointermove',e=>{ const r=el.getBoundingClientRect(), px=(e.clientX-r.left)/r.width, py=(e.clientY-r.top)/r.height;
      el.style.transform=`perspective(1000px) rotateX(${((.5-py)*7).toFixed(2)}deg) rotateY(${((px-.5)*9).toFixed(2)}deg)`;
      el.style.setProperty('--gx',(px*100).toFixed(1)+'%'); el.style.setProperty('--gy',(py*100).toFixed(1)+'%'); });
    el.addEventListener('pointerleave',()=>{ el.style.transform=''; });
  });
  // buttons lean toward the pointer
  document.querySelectorAll('.btn').forEach(b=>{
    b.addEventListener('pointermove',e=>{ const r=b.getBoundingClientRect(); b.style.translate=`${((e.clientX-r.left-r.width/2)*.14).toFixed(1)}px ${((e.clientY-r.top-r.height/2)*.22).toFixed(1)}px`; });
    b.addEventListener('pointerleave',()=>{ b.style.translate=''; });
  });
}

/* ---------- ambient background: switched off in v6 (the hero's own light and dust replace it) ---------- */
$('bgfx').hidden=true;

/* ---------- scroll velocity leans the big ticker ---------- */
(function vel(){
  if(reduced) return; const mq=document.querySelector('.marquee'); if(!mq) return;
  let ly=scrollY, v=0, raf=0;
  function step(){ v*=.88; mq.style.setProperty('--sk',v.toFixed(2)); raf = Math.abs(v)>.05 ? requestAnimationFrame(step) : 0; if(!raf) mq.style.setProperty('--sk','0'); }
  addEventListener('scroll',()=>{ const d=scrollY-ly; ly=scrollY; v=Math.max(-9,Math.min(9,v+d*.05)); if(!raf) raf=requestAnimationFrame(step); },{passive:true});
})();

/* ---------- card view routing ---------- */
let viewing=null, viewingId='';
function fillCardView(){
  if(!viewing) return;
  const [ver,lng,name,birth,blood,allergy,meds,cond,phone,sample,allergies]=viewing;
  $('cvSample').hidden = sample!=='1';
  $('cvName').textContent = name || t('cvNoName');
  if(birth){ const b=new Date(birth+'T00:00:00'), n=new Date(); let age=n.getFullYear()-b.getFullYear(); if(n<new Date(n.getFullYear(),b.getMonth(),b.getDate())) age--;
    $('cvAge').textContent=`${t('cvBirth')}: ${fmtDate(birth)}`+(age>=0&&age<130?` (${age} ${t('cvYears')})`:''); $('cvAge').hidden=false; } else $('cvAge').hidden=true;
  $('cvBlood').textContent = blood || t('cvNone');
  $('cvAllergy').textContent = allergy || t('cvNone'); $('cvAllergyBox').classList.toggle('none',!allergy);
  $('cvMeds').textContent=meds; $('cvMedsRow').hidden=!meds;
  $('cvAllergies').textContent=allergies; $('cvAllergiesRow').hidden=!allergies;
  $('cvCond').textContent=cond; $('cvCondRow').hidden=!cond;
  $('cvPhone').textContent = phone || t('cvNone');
  const num=(phone.match(/\+?\d[\d\s()‑-]{5,}\d/)||[''])[0].replace(/[^\d+]/g,'');
  $('cvCall').hidden=!num; if(num) $('cvCall').href='tel:'+num;
  $('cvSms').hidden=!num;
  $('cvEdit').hidden = sample==='1'; $('cvEditNote').hidden = sample==='1';
  $('cvEditNote').dataset.i = viewingId ? 'cvEditNoteCloud' : 'cvEditNote'; $('cvEditNote').textContent=t($('cvEditNote').dataset.i);
  fillHelp();
}
/* first aid inside the scanned card: pick instructions from the diagnosis, a timer, and an SMS with the location */
const HELP_RX={epi:/эпилеп|судорог|ұстама|epilep|seizure/i, dia:/диабет|гипогл|инсулин|қант|diabet|hypogly|insulin/i,
  heart:/сердц|аритм|кардио|инфаркт|стенокард|жүрек|heart|cardi|arrhythm|pacemaker/i, syn:/обморок|синкоп|талма|тал(у|ып)|faint|syncope/i};
const HELP_LIMIT={epi:300,syn:60,dia:900,heart:0,gen:0};
let cvKey='gen';
function helpKey(){ const txt=viewing ? [viewing[7],viewing[5]].join(' ') : ''; for(const k of ['epi','dia','heart','syn']) if(HELP_RX[k].test(txt)) return k; return 'gen'; }
function fillHelp(){
  cvKey=helpKey();
  $('cvHelpFor').textContent = cvKey==='gen' ? t('cvGen') : t('p_'+cvKey+'_n');
  const ol=$('cvSteps'); ol.textContent='';
  [1,2,3].forEach(i=>{ const li=document.createElement('li'); li.textContent=t('a_'+cvKey+'_'+i); ol.appendChild(li); });
  $('cvDont').textContent=t('a_'+cvKey+'_x'); $('cvCallIf').textContent=t('a_'+cvKey+'_c');
  cvtRender();
}
const cvt={t0:0,acc:0,run:false,raf:0,buzzed:false,lock:null};
function cvtRender(){
  const sec=(cvt.acc+(cvt.run?performance.now()-cvt.t0:0))/1000, lim=HELP_LIMIT[cvKey]||0, m=Math.floor(sec/60), ss=Math.floor(sec%60), over=lim>0&&sec>=lim;
  $('cvTimerVal').textContent=m+':'+String(ss).padStart(2,'0');
  $('cvTimerArc').style.strokeDashoffset=String(lim ? 1-Math.min(1,sec/lim) : 1-((sec%60)/60));
  $('cvTimer').classList.toggle('alert',over);
  const st = over ? t('cvTAlert') : cvt.run ? t('tRun') : (sec>0||!lim ? '' : t('cvTNo').replace('{n}',lim/60));
  if($('cvTimerState').textContent!==st) $('cvTimerState').textContent=st;
  $('cvTimerGo').textContent=t(cvt.run?'tStop':'tStart');
  if(over && !cvt.buzzed){ cvt.buzzed=true; try{ navigator.vibrate && navigator.vibrate([400,200,400,200,400]); }catch(e){} }
  if(cvt.run) cvt.raf=requestAnimationFrame(cvtRender);
}
async function cvtLock(on){
  try{ if(on && 'wakeLock' in navigator && !cvt.lock){ cvt.lock=await navigator.wakeLock.request('screen'); cvt.lock.addEventListener('release',()=>{ cvt.lock=null; }); }
       else if(!on && cvt.lock){ await cvt.lock.release(); cvt.lock=null; } }catch(e){}
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden && cvt.run) cvtLock(true); });
$('cvTimerGo').addEventListener('click',()=>{
  if(cvt.run){ cvt.acc+=performance.now()-cvt.t0; cvt.run=false; cancelAnimationFrame(cvt.raf); cvtLock(false); }
  else { cvt.t0=performance.now(); cvt.run=true; cvtLock(true); }
  cvtRender();
});
$('cvTimerReset').addEventListener('click',()=>{ cvt.acc=0; cvt.run=false; cvt.buzzed=false; cancelAnimationFrame(cvt.raf); cvtLock(false); cvtRender(); });
function contactNum(){ const ph=(viewing&&viewing[8])||''; return (ph.match(/\+?\d[\d\s()‑-]{5,}\d/)||[''])[0].replace(/[^\d+]/g,''); }
$('cvSms').addEventListener('click',()=>{
  const num=contactNum(); if(!num) return;
  const btn=$('cvSms'), name=(viewing&&viewing[2])||t('cvNoName');
  const send=pos=>{
    let body=t('cvSmsBody').replace('{name}',name);
    if(pos) body+=' '+t('cvSmsWhere')+' https://maps.google.com/?q='+pos.coords.latitude.toFixed(5)+','+pos.coords.longitude.toFixed(5);
    btn.disabled=false; btn.textContent=t('cvSms');
    location.href='sms:'+num+'?&body='+encodeURIComponent(body);
  };
  if(!('geolocation' in navigator)){ send(null); return; }
  btn.disabled=true; btn.textContent=t('cvLocating');
  navigator.geolocation.getCurrentPosition(send,()=>{ toast(t('cvGeoFail')); send(null); },{enableHighAccuracy:true,timeout:8000,maximumAge:60000});
});
/* restore: the card link holds all the data, so its owner can load it into the editor on any device */
const IMPORT_KEY='hn_import';
function getImport(){ try{ return JSON.parse(sessionStorage.getItem(IMPORT_KEY)); }catch(e){ return null; } }
function setImport(v){ try{ v ? sessionStorage.setItem(IMPORT_KEY,JSON.stringify(v)) : sessionStorage.removeItem(IMPORT_KEY); }catch(e){} }
$('cvEdit').addEventListener('click',()=>{
  if(!viewing) return;
  if(viewingId){ location.hash='account'; return; }   // a server card is edited in the account, its QR code stays the same
  const [,,name,birth,blood,allergy,meds,cond,phone,,allergies]=viewing;
  const c={name,birth,blood,allergy,meds,cond,phone,allergies:allergies||''};
  c.show=Object.keys(F);
  setImport(c); location.hash='account';
});
function applyImport(){
  const c=getImport(); if(!c){ $('importNote').hidden=true; return; }
  const u=session&&users[session];
  if(!u){ $('importNote').textContent=t('importGuest').replace('{name}',c.name||t('cvNoName')); $('importNote').hidden=false; return; }
  $('importNote').hidden=true;
  const cur=u.card||{}, has=Object.keys(F).some(k=>k!=='name' && cur[k]);
  if(has && !confirm(t('importAsk').replace('{name}',c.name||t('cvNoName')))){ setImport(null); return; }
  c.frame=cur.frame; u.card=c; persistCard(c); setImport(null);
  fillCard(c); lastText=''; drawQr(true); toast(t('importDone'));
}
let routeSeq=0;
async function route(){
  const seq=++routeSeq;
  const m=/^#(card|c)-([0-9a-z]+)$/.exec(location.hash);
  if(!m){
    viewingId='';
    const was=document.body.classList.contains('card-mode');
    document.body.classList.remove('card-mode'); $('cardView').hidden=true; viewing=null;
    if(was && !window.__libsLoaded){ location.reload(); return; }  // the card opened without the heavy libraries: load the full site
    const id=(location.hash||'').slice(1); if(was) curPage=null;
    showPage(PAGE_OF[id]||'home', id);
    if((PAGE_OF[id]||'home')==='account') applyImport();
    return;
  }
  document.body.classList.add('card-mode'); $('cardView').hidden=false; jump(0,false);
  const cloudCard=m[1]==='c';
  viewingId = cloudCard ? m[2] : '';
  $('cvNote').dataset.i = cloudCard ? 'cvNoteCloud' : 'cvNote'; $('cvNote').textContent=t($('cvNote').dataset.i);
  try{
    if(cloudCard){
      if(!CLOUD) throw Object.assign(new Error('off'),{kind:'cvErrNet'});
      $('ecard').hidden=true; $('cvError').hidden=true; $('cvLoading').hidden=false; $('cvEdit').hidden=true; $('cvEditNote').hidden=true;
      let v, saved=null;
      try{ v=await fetchPublicCard(m[2]); }
      catch(err){ saved=err.kind==='cvErrNet' && cardCacheGet(m[2]); if(!saved) throw err; v=saved.v; }
      if(seq!==routeSeq) return;
      viewing=v; showOffline(saved);
    } else { viewing=await decodeCard(m[2]); showOffline(null); }
    $('cvLoading').hidden=true;
    while(viewing.length<11) viewing.push('');
    $('ecard').hidden=false; $('cvError').hidden=true; $('cvPrint').hidden=false;
    let userLang=null; try{ userLang=localStorage.getItem('hn_lang'); }catch(e){}
    if(!userLang && T[viewing[1]] && viewing[1]!==lang){ lang=viewing[1]; applyLang(false); }
    fillCardView();
    const e=$('ecard'); e.style.animation='none'; void e.offsetWidth; e.style.animation='';
  }catch(err){
    if(seq!==routeSeq) return;
    viewing=null; $('cvLoading').hidden=true; $('ecard').hidden=true; $('cvError').hidden=false; $('cvEdit').hidden=true; $('cvEditNote').hidden=true;
    $('cvErrP').dataset.i=err.kind||'cvErrP'; $('cvErrP').textContent=t($('cvErrP').dataset.i);
    $('cvRetry').hidden=err.kind!=='cvErrNet'; $('cvPrint').hidden=true;
  }
}
addEventListener('hashchange',route);
// the offline note on a saved copy, with the date it was saved
function showOffline(saved){
  const el=$('cvOffline'); el.hidden=!saved;
  if(saved){ const d=new Date(saved.at); el.textContent=t('cvOffline').replace('{date}',d.toLocaleDateString(lang==='kk'?'kk-KZ':lang==='en'?'en-GB':'ru-RU')+' '+d.toLocaleTimeString(lang==='kk'?'kk-KZ':lang==='en'?'en-GB':'ru-RU',{hour:'2-digit',minute:'2-digit'})); }
}
$('cvRetry').addEventListener('click',()=>route());
// print the card or save it as PDF (the browser's print dialog has "Save as PDF")
$('cvPrint').addEventListener('click',()=>{ document.body.classList.add('print-card'); window.print(); });
addEventListener('afterprint',()=>document.body.classList.remove('print-card'));
// the person helping can pick another country: every number on the page follows
$('cvCountry').addEventListener('change',e=>{ country=e.target.value; store.set('hn_country',country); applyLang(false); });
// the connection came back while the error or a saved copy is on screen: load the card again
addEventListener('online',()=>{ if(viewingId && (!$('cvError').hidden || !$('cvOffline').hidden)) route(); });
const _apply=applyLang; applyLang=function(a){ _apply(a); fillCardView(); updatePlate(); splitAll(); fillAid(false); tmRender(); };

/* ================= v5: awwwards layer ================= */
const clamp01=v=>v<0?0:v>1?1:v;

/* hero title: every character rises out of its own word mask */
function splitHero(){
  const h=document.querySelector('.hero h1'); if(!h) return;
  h.setAttribute('aria-label',[...h.querySelectorAll(':scope > span')].map(s=>s.textContent.trim()).join(' '));
  h.querySelectorAll(':scope > span').forEach(sp=>{
    const words=sp.textContent.trim().split(/\s+/); sp.textContent=''; sp.setAttribute('aria-hidden','true'); let c=0;
    words.forEach((w,wi)=>{ const cw=document.createElement('span'); cw.className='cw';
      [...w].forEach(ch=>{ const s=document.createElement('span'); s.className='ch'; s.style.setProperty('--c',c++); s.textContent=ch; cw.appendChild(s); });
      sp.appendChild(cw); if(wi<words.length-1) sp.appendChild(document.createTextNode(' ')); });
  });
}

/* big quote: split into words that light up as it scrolls through */
const quoteEl=document.querySelector('.quote');
function splitQuote(){
  if(!quoteEl) return; const words=quoteEl.textContent.trim().split(/\s+/); quoteEl.textContent='';
  quoteEl.style.setProperty('--qn',words.length);
  words.forEach((w,i)=>{ const s=document.createElement('span'); s.className='qw'; s.style.setProperty('--qi',i); s.textContent=w; quoteEl.appendChild(s); quoteEl.appendChild(document.createTextNode(' ')); });
}

/* kickers decode themselves from noise the first time they are seen */
const scr=new Set(), GL='#%&*+=/<>0123456789ABCDEFGHKMNPRSTXZ';
function scramble(el){
  const fin=el.textContent; if(!fin || el._s===fin) return; el._s=fin; let f=0;
  const id=setInterval(()=>{ f++; const n=Math.floor(f/1.6);
    el.textContent=[...fin].map((ch,i)=> i<n||ch===' ' ? ch : GL[Math.random()*GL.length|0]).join('');
    if(n>=fin.length){ clearInterval(id); scr.delete(id); el.textContent=fin; } },30);
  scr.add(id);
}

/* labels roll: a copy of the text waits underneath and slides up on hover (mouse only) */
if(fine && !reduced){
  const rollify=el=>{ if(el.children.length) return; const txt=el.textContent.trim(); if(!txt) return;
    el.textContent=''; const o=document.createElement('span'), i=document.createElement('span');
    o.className='roll'; i.className='roll-i'; i.dataset.t=txt; i.textContent=txt; o.appendChild(i); el.appendChild(o); };
  const mo=new MutationObserver(ms=>ms.forEach(m=>rollify(m.target)));
  document.querySelectorAll('.btn, nav.links a, .foot-nav a').forEach(el=>{ rollify(el); mo.observe(el,{childList:true}); });
}

/* section tones: the page background shifts colour as each section reaches the middle of the screen */
const TONES={hero:'',stats:'',about:'',explore:'night',how:'',demo:'indigo',bracelet:'',features:'abyss',aid:'alert',faq:'',account:'ink'};
if('IntersectionObserver' in window){
  const tio=new IntersectionObserver(es=>es.forEach(en=>{ if(en.isIntersecting) document.body.dataset.tone=en.target.dataset.tone; }),{rootMargin:'-48% 0px -48% 0px'});
  Object.entries(TONES).forEach(([id,tone])=>{ const el=$(id); if(el){ el.dataset.tone=tone; tio.observe(el); } });
  const mq=document.querySelector('.marquee'); if(mq){ mq.dataset.tone='night'; tio.observe(mq); }
  const ft=document.querySelector('footer'); ft.dataset.tone='ink'; tio.observe(ft);
}

/* hero: pointer parallax on three depths + a soft spotlight */
if(fine && !reduced){
  const hero=$('hero'); let tx=0,ty=0,x=0,y=0,raf=0;
  const step=()=>{ x+=(tx-x)*.07; y+=(ty-y)*.07; hero.style.setProperty('--hx',x.toFixed(4)); hero.style.setProperty('--hy',y.toFixed(4));
    raf=(Math.abs(tx-x)>.0005||Math.abs(ty-y)>.0005)?requestAnimationFrame(step):0; };
  hero.addEventListener('pointermove',e=>{ const r=hero.getBoundingClientRect(); tx=(e.clientX-r.left)/r.width-.5; ty=(e.clientY-r.top)/r.height-.5;
    hero.style.setProperty('--sx',(e.clientX-r.left).toFixed(0)+'px'); hero.style.setProperty('--sy',(e.clientY-r.top).toFixed(0)+'px'); hero.style.setProperty('--so','1');
    if(!raf) raf=requestAnimationFrame(step); });
  hero.addEventListener('pointerleave',()=>{ tx=ty=0; hero.style.setProperty('--so','0'); if(!raf) raf=requestAnimationFrame(step); });
}

/* scroll-driven: quote words, demo card swing, next-page titles and footer wordmark drift, marquee that follows scroll direction */
if(!reduced){
  const stage=$('stage'), nps=[...document.querySelectorAll('.nextpage')], fw=document.querySelector('.foot-word');
  const vis=r=>r.bottom>0 && r.top<innerHeight && r.height>0;
  function onScrollFx(){
    const vh=innerHeight;
    if(quoteEl){ const r=quoteEl.getBoundingClientRect(); if(vis(r)) quoteEl.style.setProperty('--q',clamp01((vh*.88-r.top)/(r.height+vh*.42)).toFixed(4)); }
    if(stage){ const r=stage.getBoundingClientRect(); if(vis(r)){ const p=clamp01((vh-r.top)/(vh*.75)), e=1-Math.pow(1-p,3);
      stage.style.setProperty('--dx',((1-e)*22).toFixed(2)+'deg'); stage.style.setProperty('--ds',(.88+.12*e).toFixed(4)); } }
    nps.forEach(n=>{ const r=n.getBoundingClientRect(); if(vis(r)) n.style.setProperty('--npx',((r.top+r.height/2-vh/2)*.18).toFixed(1)+'px'); });
    if(fw){ const r=fw.getBoundingClientRect(); if(vis(r)) fw.style.setProperty('--fwx',((r.top-vh)*.12).toFixed(1)+'px'); }
  }
  let sr=0; addEventListener('scroll',()=>{ if(!sr) sr=requestAnimationFrame(()=>{ sr=0; onScrollFx(); }); },{passive:true});
  addEventListener('resize',onScrollFx); addEventListener('hashchange',()=>setTimeout(onScrollFx,1200));
  onScrollFx();

  const track=$('track'), mqEl=document.querySelector('.marquee');
  if(track && mqEl){
    let x=0, dir=1, boost=0, ly=scrollY, on=false, raf=0, last=0;
    addEventListener('scroll',()=>{ const d=scrollY-ly; ly=scrollY; if(d) dir=d>0?1:-1; boost=Math.min(14,boost+Math.abs(d)*.08); },{passive:true});
    const loop=now=>{ const dt=Math.min(50,now-(last||now)); last=now; boost*=.93;
      const half=track.scrollWidth/2; x-=dir*(.045*dt+boost); if(half){ x%=half; if(x>0) x-=half; }
      track.style.transform=`translate3d(${x.toFixed(1)}px,0,0)`; raf=on&&!document.hidden?requestAnimationFrame(loop):0; };
    new IntersectionObserver(es=>{ on=es[0].isIntersecting; if(on && !raf){ last=0; raf=requestAnimationFrame(loop); } }).observe(mqEl);
    document.addEventListener('visibilitychange',()=>{ if(on && !document.hidden && !raf){ last=0; raf=requestAnimationFrame(loop); } });
  }
}

/* preloader: counts with real readiness (fonts + window load), never shorter than ~1.4 s, any click or key skips */
(function preload(){
  const pl=$('preloader');
  if(!root.classList.contains('preloading')){ root.classList.add('intro'); return; }
  const PM={ru:['Загружаем медкарту','Нажмите, чтобы пропустить'],en:['Loading medical ID','Click to skip'],kk:['Медкарта жүктелуде','Өткізу үшін басыңыз']};
  $('plMsg').textContent=(PM[lang]||PM.en)[0]; $('plSkip').textContent=(PM[lang]||PM.en)[1];
  const panel=pl.querySelector('.pl-panel'), num=$('plNum'); let p=0, ready=false, done=false; const t0=performance.now();
  const loaded=new Promise(r=>document.readyState==='complete'?r():addEventListener('load',r,{once:true}));
  Promise.race([Promise.all([loaded,document.fonts?document.fonts.ready:null]),new Promise(r=>setTimeout(r,4500))]).then(()=>{ ready=true; });
  const skip=()=>{ ready=true; p=Math.max(p,.97); };
  pl.addEventListener('click',skip); addEventListener('keydown',e=>{ if(!done && /^(Escape|Enter| )$/.test(e.key)) skip(); });
  function tick(now){
    const el=now-t0, goal=Math.min(ready?1:.9, el/1400);
    p+=(goal-p)*.09+(goal>p?.002:0); p=Math.min(p,goal);
    num.textContent=String(Math.round(p*100)).padStart(3,'0');
    panel.style.setProperty('--pl-o',(1-p).toFixed(4)); panel.style.setProperty('--pl-p',p.toFixed(4));
    if(p>=.999) finish(); else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  function finish(){
    if(done) return; done=true; num.textContent='100';
    const E='cubic-bezier(.76,0,.24,1)';
    panel.querySelector('.pl-mid').animate([{transform:'none',opacity:1},{transform:'translateY(-70px)',opacity:0}],{duration:520,delay:120,easing:E,fill:'forwards'});
    panel.animate([{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 0 100% 0)'}],{duration:900,delay:300,easing:E,fill:'forwards'});
    const b=pl.querySelector('.pl-bg').animate([{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 0 100% 0)'}],{duration:900,delay:470,easing:E,fill:'forwards'});
    setTimeout(()=>{ root.classList.remove('preloading'); root.classList.add('intro'); },820);
    b.finished.then(()=>{ pl.hidden=true; });
  }
})();

const _apply5=applyLang; applyLang=function(a){ scr.forEach(clearInterval); scr.clear(); _apply5(a); splitHero(); splitQuote(); if(a) document.querySelectorAll('.kicker,.np-k').forEach(k=>{ k._s=k.textContent; }); };

/*V6JS*/
/* ================= v6: smooth scroll, pinned scenes, nav pill, fitted headline ================= */
const G=window.gsap, ST=window.ScrollTrigger;
if(G && ST){ G.registerPlugin(ST); ST.config({ignoreMobileResize:true}); }

/* Lenis: inertial wheel scrolling for mouse users; touch keeps the native feel. Everything still runs on the real scroll position */
let lenis=null;
if(window.Lenis && fine && !reduced){
  try{ lenis=new Lenis({duration:1.05,smoothWheel:true}); }catch(e){ lenis=null; }
  if(lenis){
    if(G && ST){ lenis.on('scroll',ST.update); G.ticker.add(tm=>lenis.raf(tm*1000)); G.ticker.lagSmoothing(0); }
    else (function raf(tm){ lenis.raf(tm); requestAnimationFrame(raf); })(performance.now());
    if(root.classList.contains('preloading')) lenis.stop();
    document.querySelectorAll('.mnav,textarea,select').forEach(el=>el.setAttribute('data-lenis-prevent',''));
  }
}
function jump(y,smooth){ if(lenis){ lenis.resize(); lenis.scrollTo(y,{immediate:!smooth,force:true,duration:1.2}); } else scrollTo({top:y,behavior:smooth?'smooth':'instant'}); }
// pinned scenes are measured while their page is hidden; re-measure before the target position is read
function preSwap(){ fitTitle(); if(ST) ST.refresh(); }
// web fonts change heights after the first paint: land on the target again once things settle (unless the reader has already moved)
function afterSwap(pg,el){
  if(lenis) lenis.resize();
  if(!el || el===pg.firstElementChild || el.contains(pg.firstElementChild)) return;
  let moved=false; const mark=()=>{ moved=true; }; addEventListener('wheel',mark,{once:true,passive:true}); addEventListener('touchmove',mark,{once:true,passive:true}); addEventListener('keydown',mark,{once:true});
  const fix=()=>{ if(moved || curPage!==pg.dataset.page) return; const y=Math.max(0,el.getBoundingClientRect().top+scrollY-84); if(Math.abs(y-scrollY)>6) jump(y,false); };
  setTimeout(fix,350); if(document.fonts && document.fonts.status!=='loaded') document.fonts.ready.then(()=>setTimeout(fix,120));
}

/* in-page links: one path for every anchor, so smooth scrolling and page wipes never fight the browser's own jump */
document.addEventListener('click',e=>{
  const a=e.target.closest && e.target.closest('a[href^="#"]');
  if(!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.classList.contains('skip')) return;
  const h=a.getAttribute('href'); if(h==='#' || /^#c(ard)?-/.test(h)) return;
  e.preventDefault(); if(location.hash!==h) history.pushState(null,'',h); route();
});

/* hero headline: each line is set as large as the container allows (desktop); phones let it wrap */
const heroTitle=document.querySelector('.hero-title');
// one fixed size from the type scale, the same in every language
function fitTitle(){ if(heroTitle) heroTitle.style.removeProperty('--h1fs'); }
addEventListener('resize',fitTitle);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>{ fitTitle(); if(ST) ST.refresh(); });

/* once the intro has played, the question line drains to an outline; Lenis wakes up with the page */
(function afterIntro(){
  const go=()=>{ if(lenis) lenis.start(); setTimeout(()=>heroTitle && heroTitle.classList.add('drained'),reduced?0:1900); };
  if(!root.classList.contains('preloading')){ go(); return; }
  const mo=new MutationObserver(()=>{ if(!root.classList.contains('preloading')){ mo.disconnect(); go(); } });
  mo.observe(root,{attributes:true,attributeFilter:['class']});
})();

/* nav: one glass pill glides between links — to the one under the pointer, back to the current page */
let navPillSync=()=>{};
(function navPill(){
  const nav=document.querySelector('nav.links'), pill=nav && nav.querySelector('.nav-pill'); if(!pill) return;
  const to=a=>{ if(!a || !a.offsetWidth){ pill.style.setProperty('--po','0'); return; }
    pill.style.setProperty('--px',a.offsetLeft+'px'); pill.style.setProperty('--pw',a.offsetWidth+'px'); pill.style.setProperty('--po','1'); };
  const cur=()=>nav.querySelector('a[aria-current]');
  nav.addEventListener('pointerover',e=>{ const a=e.target.closest('a'); if(a) to(a); });
  nav.addEventListener('pointerleave',()=>to(cur()));
  nav.addEventListener('focusin',e=>{ const a=e.target.closest('a'); if(a) to(a); });
  nav.addEventListener('focusout',()=>to(cur()));
  navPillSync=()=>to(cur());
  addEventListener('resize',navPillSync);
})();

/* footer wordmark: letters stand up one after another */
const footWord=document.querySelector('.foot-word');
if(footWord){ const txt=footWord.textContent; footWord.textContent=''; [...txt].forEach(c=>{ const sp=document.createElement('span'); sp.className='fc'; sp.textContent=c; footWord.appendChild(sp); }); }

/* GSAP ScrollTrigger scenes */
if(G && ST && !reduced){
  // hero light drifts up as the bracelet comes apart
  G.to('.hero-aura',{yPercent:-12,ease:'none',scrollTrigger:{trigger:'#heroScroll',start:'top top',end:'bottom top',scrub:true}});
  // the wristband slides in and straightens
  G.fromTo('.stats',{xPercent:10,rotate:-1.8},{xPercent:0,rotate:0,ease:'none',scrollTrigger:{trigger:'#stats',start:'top bottom',end:'top 52%',scrub:.6}});
  // the white sheet grows out of the dark page
  document.querySelectorAll('.page[data-page="home"] .paper').forEach(p=>{
    G.fromTo(p,{scale:.9,y:80},{scale:1,y:0,ease:'none',scrollTrigger:{trigger:p,start:'top bottom',end:'top 50%',scrub:.5}});
  });
  if(footWord) G.from(footWord.children,{yPercent:108,duration:1.2,ease:'expo.out',stagger:.045,scrollTrigger:{trigger:footWord,start:'top 94%'}});
}

const _apply6=applyLang; applyLang=function(a){ _apply6(a); fitTitle(); navPillSync(); if(a && ST) ST.refresh(); };
/*V6JS-END*/

/* offline: the service worker saves the site on this device (see sw.js). A stranger scanning a QR code doesn't get it:
   their phone downloads only the card */
if('serviceWorker' in navigator && window.__libsLoaded && location.protocol!=='file:'){
  const reg=()=>navigator.serviceWorker.register('sw.js').catch(()=>{});
  if(document.readyState==='complete') setTimeout(reg,1500); else addEventListener('load',()=>setTimeout(reg,1500),{once:true});
}
if(CLOUD){ cloudLabels(); if(window.__libsLoaded) HN_lib('supabase').then(cloudInit); }  // accounts wake up as soon as their library arrives
render(true);
applyLang(false);
route();
})();
}
(window.__libs||Promise.resolve()).then(__boot);
