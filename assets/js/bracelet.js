/* 3D-модель браслета HealthNote.
   Один WebGL-рендерер обслуживает все сцены на странице: кадр рисуется в общий буфер и копируется в нужный canvas.
   Кадры рисуются только тогда, когда что-то движется. В покое модель не нагружает ни процессор, ни видеокарту. */
import * as THREE from '../../vendor/three.min.js';

const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

/* Размеры в сантиметрах: корпус 4 × 4 × 1,25 */
const CASE = 4, TRAY = .95, LID = .3, TOP = TRAY + LID;
const CENTER = [0, 0, -1.55];

/* ракурсы: rx/ry/rz поворот, zoom приближение, focus точка модели в центре кадра, open насколько корпус разобран */
export const POSES = {
  hero:   { rx: -.12, ry: -.58, rz: .12, zoom: 1.2, focus: [0, 0, -1.35], open: 0 },
  home:   { rx: -.16, ry: -.66, rz: .1,  zoom: 1,    focus: CENTER, open: 0 },
  open:   { rx: .52,  ry: -.82, rz: .1,  zoom: .84,  focus: [0, 0, .5], open: 1 },
  qr:     { rx: -.05, ry: -.14, rz: 0,   zoom: 1.62, focus: [0, 0, TOP], open: 0 },
  power:  { rx: .02,  ry: -1.12, rz: 0,  zoom: 2.15, focus: [2, .45, .5], open: 0 },
  sound:  { rx: .02,  ry: -1.12, rz: 0,  zoom: 2.15, focus: [2, -.45, .5], open: 0 },
  accel:  { rx: .62,  ry: -.5,  rz: .06, zoom: .98, focus: [0, .35, 1.7], open: 1 },
  usb:    { rx: .06,  ry: 1.02, rz: 0,   zoom: 1.5,  focus: [-2.6, 0, .4], open: 0 },
  strap:  { rx: .1,   ry: 2.62, rz: .06, zoom: 1.12, focus: [0, 0, -2.2], open: 0 },
};

/* ---------- геометрия ---------- */
function rrect(w, h, r, P = THREE.Shape) {
  const s = new P(), x = w / 2, y = h / 2, q = Math.PI / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -q, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, q, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, q, 2 * q, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, 2 * q, 3 * q, false);
  return s;
}
/* плавные нормали на скруглениях, чёткие рёбра на изломах больше 40° */
function smooth(g) {
  const P = g.attributes.position.array, n = P.length / 9, F = new Float32Array(n * 3), U = new Float32Array(n * 3), map = new Map(), N = g.attributes.normal.array;
  const key = i => Math.round(P[i] * 2e3) + '_' + Math.round(P[i + 1] * 2e3) + '_' + Math.round(P[i + 2] * 2e3);
  for (let f = 0; f < n; f++) {
    const o = f * 9, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    F.set([x, y, z], f * 3); U.set([x / l, y / l, z / l], f * 3);
    for (let v = 0; v < 3; v++) { const k = key(o + v * 3); (map.get(k) || map.set(k, []).get(k)).push(f); }
  }
  for (let f = 0; f < n; f++) for (let v = 0; v < 3; v++) {
    const o = f * 9 + v * 3, a = f * 3; let x = 0, y = 0, z = 0;
    for (const q of map.get(key(o))) { const b = q * 3; if (U[a] * U[b] + U[a + 1] * U[b + 1] + U[a + 2] * U[b + 2] > .766) { x += F[b]; y += F[b + 1]; z += F[b + 2]; } }
    const l = Math.hypot(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
  }
  return g;
}
/* скруглённая плита: низ на z = 0, верх на z = d */
function slab(w, h, d, r, b = .04, hole) {
  const s = rrect(w - 2 * b, h - 2 * b, Math.max(.01, r - b));
  if (hole) s.holes.push(rrect(hole[0] + 2 * b, hole[1] + 2 * b, hole[2] + b, THREE.Path));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, b); return smooth(g);
}
/* плоская фигура с нормальными UV 0..1 */
function decal(w, h, r) {
  const g = new THREE.ShapeGeometry(rrect(w, h, r), 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
  return g;
}
/* лента со скруглённым сечением вдоль кривой, лежащей в плоскости YZ */
function ribbon(curve, n, width, thick) {
  const prof = [], cr = thick * .42, pos = [], idx = [];
  for (let c = 0; c < 4; c++) for (let i = 0; i <= 4; i++) prof.push([c, (c + i / 4) * Math.PI / 2]);
  const m = prof.length, X = new V3(1, 0, 0), N = new V3(), p = new V3(), t = new V3();
  for (let i = 0; i <= n; i++) {
    const u = i / n; curve.getPointAt(u, p); curve.getTangentAt(u, t); N.crossVectors(X, t).normalize();
    const hw = width(u) / 2, hh = thick / 2;
    for (const [c, a] of prof) {
      const sx = (c === 0 || c === 3) ? 1 : -1, sy = c < 2 ? 1 : -1;
      const x = sx * (hw - cr) + Math.cos(a) * cr, y = sy * (hh - cr) + Math.sin(a) * cr;
      pos.push(p.x + x, p.y + N.y * y, p.z + N.z * y);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, b, c, b, d, c);
  }
  for (const [row, flip] of [[0, 0], [n, 1]]) {
    const o = pos.length / 3, s = row * m; let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < m; j++) { cx += pos[(s + j) * 3]; cy += pos[(s + j) * 3 + 1]; cz += pos[(s + j) * 3 + 2]; }
    pos.push(cx / m, cy / m, cz / m);
    for (let j = 0; j < m; j++) { const a = s + j, b = s + (j + 1) % m; flip ? idx.push(o, a, b) : idx.push(o, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/* ---------- текстуры ---------- */
function canvasTex(w, h, draw, renderer) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
function drawIcon(kind) {
  return (g, w) => {
    const s = w / 24; g.scale(s, s); g.lineWidth = 2.1; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff';
    if (kind === 'power') g.stroke(new Path2D('M12 3.5v8M6.8 6.6a7.6 7.6 0 1 0 10.4 0'));
    else g.stroke(new Path2D('M11 5.5 6.6 9H3.5v6h3.1L11 18.5zM15.5 9.5l5 5M20.5 9.5l-5 5'));
  };
}
/* маленькая фотостудия из световых панелей: металлу и стеклу есть что отражать */
function studio(renderer) {
  const s = new THREE.Scene(), g = new THREE.BoxGeometry(1, 1, 1);
  const add = (c, k, p, sz, side) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: side || 0 })); m.position.set(...p); m.scale.set(...sz); s.add(m); };
  add(0xc9ced2, .55, [0, 0, 0], [24, 24, 24], THREE.BackSide);
  add(0xffffff, 7, [0, 11, 3], [11, .2, 8]);
  add(0xffffff, 5, [-11, 2, 4], [.2, 9, 5]);
  add(0xffffff, 6, [11, 3, 0], [.2, 7, 5]);
  add(0x202427, 1, [4, -4, 11], [6, 8, .2]);
  add(0xffffff, 2.4, [-5, 6, 11], [6, 3, .2]);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, .03).texture; pm.dispose(); g.dispose(); return t;
}

/* ---------- сама модель ---------- */
function build(renderer) {
  const M = (color, roughness, metalness = 0, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const root = new THREE.Group(), glow = {};
  const mesh = (g, m, parent, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); parent.add(o); return o; };

  const grey = M('#989b9e', .5, .22), greyIn = M('#6f757a', .7, .2), rubber = M('#1b1d1f', .6), rubberIn = M('#0b0c0d', .9);
  const steel = M('#c3c7ca', .28, .9), dark = M('#0b0c0d', .34, 0), gold = M('#d8b25c', .35, .9);

  /* корпус-чаша */
  const tray = new THREE.Group(); root.add(tray);
  mesh(slab(CASE, CASE, TRAY, .78, .07, [3.5, 3.5, .58]), grey, tray);
  mesh(slab(3.62, 3.62, .12, .6, .02), greyIn, tray, [0, 0, .02]);
  const seam = mesh(slab(CASE - .06, CASE - .06, .05, .76, .005, [3.5, 3.5, .58]), rubberIn, tray, [0, 0, TRAY - .025]);
  /* ушки под ремешок */
  for (const s of [1, -1]) mesh(slab(2.76, .5, .5, .12, .09), grey, tray, [0, s * 2.02, .2], [-s * .42, 0, 0]);

  /* крышка с QR-кодом */
  const lid = new THREE.Group(); root.add(lid);
  mesh(slab(CASE, CASE, LID, .78, .1), grey, lid);
  mesh(slab(3.42, 3.42, .06, .5, .025), dark, lid, [0, 0, LID - .035]);
  const qrC = document.createElement('canvas'); qrC.width = qrC.height = 1024;
  const qrT = new THREE.CanvasTexture(qrC); qrT.colorSpace = THREE.SRGBColorSpace; qrT.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const qrM = M('#ffffff', .55, 0, { map: qrT, emissive: '#ffffff', emissiveMap: qrT, emissiveIntensity: .18 });
  mesh(decal(2.92, 2.92, .2), qrM, lid, [0, 0, LID + .029]);
  glow.qr = [qrM, .18, true];

  /* кнопки на правой грани */
  const side = new THREE.Group(); root.add(side);
  const btn = (kind, y, len) => {
    const b = new THREE.Group(); b.position.set(CASE / 2, y, .48); b.rotation.set(Math.PI / 2, 0, Math.PI / 2, 'ZXY'); b.rotation.set(0, Math.PI / 2, 0); side.add(b);
    const m = M('#34393d', .5, .15);
    mesh(slab(.74, len + .1, .02, .37, .005), rubberIn, b, [0, 0, -.005]);
    mesh(slab(.64, len, .2, .32, .06), m, b, [0, 0, -.04]);
    const t = canvasTex(256, 256, drawIcon(kind), renderer), im = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false });
    mesh(new THREE.PlaneGeometry(.42, .42), im, b, [0, 0, .165], [0, 0, 0]);
    glow[kind === 'power' ? 'power' : 'sound'] = [m, 0]; return b;
  };
  const bPower = btn('power', .72, .64), bMute = btn('mute', -.6, 1.02);

  /* разъём USB на левой грани */
  const usb = new THREE.Group(); usb.position.set(-CASE / 2, 0, .48); usb.rotation.set(0, -Math.PI / 2, 0); root.add(usb);
  const usbM = M('#b9bec2', .3, .9);
  mesh(slab(.42, 1.06, .05, .21, .015, [.3, .94, .15]), usbM, usb, [0, 0, -.02]);
  mesh(decal(.32, .96, .16), new THREE.MeshBasicMaterial({ color: '#050606' }), usb, [0, 0, .004]);
  mesh(slab(.07, .7, .016, .03, .004), greyIn, usb, [0, 0, .004]);
  glow.usb = [usbM, 0];
  /* кабель: подъезжает, когда выбрана зарядка */
  const cable = new THREE.Group(); cable.position.copy(usb.position); cable.rotation.copy(usb.rotation); cable.visible = false; root.add(cable);
  mesh(slab(.28, .9, .7, .14, .02), steel, cable, [0, 0, -.6]);
  mesh(slab(.56, 1.24, 1.5, .26, .08), rubber, cable, [0, 0, .1]);
  mesh(new THREE.CylinderGeometry(.13, .19, .5, 20), rubber, cable, [0, 0, 1.8], [Math.PI / 2, 0, 0]);
  const cc = new THREE.CatmullRomCurve3([[0, 0, 2], [0, 0, 3], [0, -.4, 4.4], [0, -1.8, 6], [0, -4.6, 7]].map(p => new V3(...p)));
  mesh(ribbon(cc, 40, () => .24, .24), rubber, cable);

  /* плата: акселерометр, модуль связи, зуммер */
  const pcb = new THREE.Group(); root.add(pcb);
  const board = M('#0f3d2e', .55, .1), chip = M('#1b1e20', .45), accM = M('#1b1e20', .4);
  mesh(slab(3.36, 3.36, .1, .52, .015), board, pcb);
  mesh(slab(1.15, 1.35, .16, .05, .02), steel, pcb, [-.85, .75, .1]);
  mesh(new THREE.CylinderGeometry(.46, .46, .3, 36), chip, pcb, [.85, -.8, .25], [Math.PI / 2, 0, 0]);
  mesh(new THREE.CylinderGeometry(.09, .09, .02, 16), rubberIn, pcb, [.85, -.8, .405], [Math.PI / 2, 0, 0]);
  mesh(slab(.62, .62, .1, .04, .015), chip, pcb, [-.75, -.75, .1]);
  mesh(slab(.5, .95, .24, .06, .02), steel, pcb, [-1.42, 0, .04]);
  for (const y of [.72, -.6]) mesh(slab(.3, .5, .2, .03, .02), steel, pcb, [1.5, y, .1]);
  const small = new THREE.BoxGeometry(.09, .16, .06);
  [[-.1, 1.3], [.1, 1.3], [.3, 1.3], [-.1, -.35], [.1, -.35], [-1.2, -1.25], [-.98, -1.25], [-.2, -1.2], [0, -1.2], [1.15, 1.25], [1.32, 1.25], [.75, 1.2]].forEach(([x, y], i) => mesh(small, i % 3 ? gold : chip, pcb, [x, y, .13]));
  mesh(slab(.84, .84, .012, .06, .003), gold, pcb, [.5, .45, .1]);
  mesh(slab(.62, .62, .18, .05, .02), accM, pcb, [.5, .45, .11]);
  glow.accel = [accM, 0];
  /* оси X, Y, Z над акселерометром */
  const axes = new THREE.Group(); axes.position.set(.5, .45, .3); axes.visible = false; pcb.add(axes);
  const axM = new THREE.MeshBasicMaterial({ color: '#00a870' });
  [[0, 0, -Math.PI / 2], [0, 0, 0], [Math.PI / 2, 0, 0]].forEach(r => {
    const a = new THREE.Group(); a.rotation.set(...r); axes.add(a);
    mesh(new THREE.CylinderGeometry(.022, .022, .8, 10), axM, a, [0, .4, 0]); mesh(new THREE.CylinderGeometry(0, .075, .2, 16), axM, a, [0, .88, 0]);
  });

  /* аккумулятор */
  const battery = new THREE.Group(); root.add(battery);
  mesh(slab(2.7, 2.3, .34, .16, .09), M('#b4babe', .34, .65), battery);
  mesh(slab(2.7, .3, .1, .04, .02), M('#d9a437', .6), battery, [0, 1.22, .12]);

  /* ремешок: длинная часть с отверстиями, короткая с пряжкой */
  const strap = new THREE.Group(); root.add(strap);
  const strapM = M('#1e2022', .58), holeM = M('#060707', 1);
  const line = a => new THREE.CatmullRomCurve3(a.map(([y, z]) => new V3(0, y, z)), false, 'centripetal');
  const taper = u => 2.5 - .34 * ease(u * 1.9);
  const tip = u => u < .955 ? taper(u) : taper(u) * (.45 + .55 * Math.sqrt(Math.max(0, 1 - ((u - .955) / .045) ** 2)));   // скруглённый кончик
  const long = line([[1.98, .52], [2.42, .34], [2.95, -.5], [3.1, -1.65], [2.78, -2.85], [1.95, -3.75], [.75, -4.2], [-.35, -4.38], [-1.2, -4.33], [-2.1, -3.95], [-2.85, -3.15]]);
  const short = line([[-1.98, .52], [-2.42, .34], [-2.93, -.5], [-3.08, -1.65], [-2.7, -2.75], [-1.9, -3.58], [-.8, -4.0], [-.3, -4.08]]);
  mesh(ribbon(long, 150, tip, .27), strapM, strap);
  mesh(ribbon(short, 90, taper, .27), strapM, strap);
  const at = (curve, u, off) => { const p = curve.getPointAt(u), t = curve.getTangentAt(u), n = new V3().crossVectors(new V3(1, 0, 0), t).normalize(); return { p: p.addScaledVector(n, off), a: Math.atan2(t.z, t.y) }; };
  const side1 = Math.sign(at(long, .5, 1).p.z - at(long, .5, 0).p.z) < 0 ? 1 : -1;   // наружная сторона
  for (let i = 0; i < 9; i++) { const q = at(long, .5 + i * .049, side1 * .13); if (i === 5) continue; mesh(new THREE.CylinderGeometry(.085, .085, .02, 18), holeM, strap, q.p.toArray(), [q.a + Math.PI / 2, 0, 0]); }
  { const q = at(long, .735, side1 * .06), b = new THREE.Group(); b.position.copy(q.p); b.rotation.set(q.a, 0, 0); strap.add(b);
    const o = at(long, .735, side1 * 1.06).p.sub(q.p), out = Math.sign(-Math.sin(q.a) * o.y + Math.cos(q.a) * o.z);   // куда смотрит наружная сторона
    mesh(slab(2.74, 1.16, .2, .24, .06, [2.3, .74, .1]), steel, b, [0, 0, out * .02 - .1]);
    mesh(new THREE.CylinderGeometry(.055, .055, 1, 14), steel, b, [0, 0, out * .13]);
  }
  for (const u of [.83, .93]) { const q = at(long, u, -side1 * .13), k = new THREE.Group(); k.position.copy(q.p); k.rotation.set(q.a + Math.PI / 2, 0, 0); strap.add(k);
    mesh(slab(2.4, .74, .3, .16, .04, [2.2, .56, .1]), M('#1f2224', .6), k, [0, 0, -.15]); if (u > .9) k.visible = false; }

  root.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) o.castShadow = o.receiveShadow = true; });
  seam.castShadow = false; qrT.needsUpdate = true;

  let last = null;
  function setQr(text) {
    if (text === last || typeof qrcode !== 'function') return false; last = text;
    const g = qrC.getContext('2d'), S = 1024; g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    if (text) {
      qrcode.stringToBytes = s => Array.from(new TextEncoder().encode(s));
      const q = qrcode(0, 'L'); q.addData(text, 'Byte'); q.make();
      const n = q.getModuleCount(), m = Math.floor((S - 96) / n), o = Math.floor((S - n * m) / 2); g.fillStyle = '#111314';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(o + x * m, o + y * m, m, m);
    }
    qrT.needsUpdate = true; return true;
  }
  const green = new THREE.Color('#00a870');
  function pose(open, hot) {
    const e = (a, b) => ease((open - a) / (b - a));
    lid.position.z = TRAY + 3.1 * e(0, .8); pcb.position.z = .5 + 1.35 * e(.12, .9); battery.position.z = .14 + .75 * e(.2, 1);
    side.position.x = .55 * e(.1, .8);
    axes.visible = hot.accel > .02; axes.scale.setScalar(Math.max(.001, hot.accel));
    cable.visible = hot.usb > .01; cable.position.x = -CASE / 2 - .02 - 3.4 * (1 - ease(hot.usb));
    bPower.position.x = CASE / 2 - .05 * hot.power; bMute.position.x = CASE / 2 - .05 * hot.sound;
    for (const k in glow) { const [m, base, isQr] = glow[k]; if (isQr) continue; m.emissive.copy(green); m.emissiveIntensity = base + .55 * hot[k]; }
  }
  return { root, setQr, pose };
}

/* ---------- движок ---------- */
export async function createEngine({ calm = false } = {}) {
  const buf = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: buf, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 80);
  scene.environment = studio(renderer); scene.environmentIntensity = .72;
  const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(-5, 9, 10); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4; key.shadow.normalBias = .03; key.shadow.bias = -.0004;
  const rim = new THREE.DirectionalLight(0xffffff, 1.5); rim.position.set(9, 5, -7); scene.add(rim);
  Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 2, far: 28 }); scene.add(key);
  const model = build(renderer), rig = new THREE.Group(); rig.rotation.order = 'ZXY'; rig.add(model.root); scene.add(rig);

  const views = [], off = new V3(); let raf = 0, last = 0, dprCap = 1.75, slow = 0, ready = false;
  const PARTS = ['qr', 'power', 'sound', 'accel', 'usb', 'strap'];

  function view(canvas, start, part = null) {
    const p = POSES[start], v = {
      canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, on: false, dirty: true, scale: 1,
      cur: { rx: p.rx, ry: p.ry, rz: p.rz, zoom: p.zoom, open: p.open, f: [...p.focus] }, to: { ...p, f: [...p.focus] },
      hot: Object.fromEntries(PARTS.map(k => [k, k === part ? 1 : 0])), part, mid: 0, add: { rx: 0, ry: 0 }, tau: .22,
    };
    v.go = (name, part = null) => {
      const q = POSES[name]; let ry = q.ry; const two = Math.PI * 2; v.add.rx = v.add.ry = 0;
      ry += Math.round((v.cur.ry - ry) / two) * two;            // кратчайший путь поворота
      Object.assign(v.to, { rx: q.rx, ry, rz: q.rz, zoom: q.zoom, open: q.open, f: [...q.focus] }); v.part = part; v.kick();
    };
    v.kick = () => { v.dirty = true; if (!raf && ready) { last = 0; raf = requestAnimationFrame(tick); } };
    v.hold = () => { v.add.rx = v.cur.rx - v.to.rx; v.add.ry = v.cur.ry - v.to.ry; };              // замереть на месте
    v.turn = (dx, dy) => { v.to.ry += dx; v.to.rx = clamp(v.to.rx + dy, -.9, 1); v.kick(); };
    new ResizeObserver(() => { v.w = canvas.clientWidth; v.h = canvas.clientHeight; v.kick(); }).observe(canvas);
    new IntersectionObserver(es => { v.on = es[es.length - 1].isIntersecting; if (v.on && (v.dirty || v.mid || !v.shown)) v.kick(); }).observe(canvas);
    v.w = canvas.clientWidth; v.h = canvas.clientHeight;
    /* перетаскивание: мышь вращает по двум осям, палец по одной, вертикальный жест листает страницу */
    let drag = null;
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab'); });
    canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; v.turn(dx * .009, e.pointerType === 'touch' ? 0 : dy * .006); });
    const end = () => { drag = null; canvas.classList.remove('grab'); }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.3, 0], ArrowRight: [.3, 0], ArrowUp: [0, -.18], ArrowDown: [0, .18] }[e.key]; if (k) { e.preventDefault(); v.turn(...k); } });
    views.push(v); return v;
  }

  function step(v, dt) {
    const k = calm ? 1 : 1 - Math.exp(-dt / v.tau), c = v.cur, t = v.to; let rest = 0;
    const m = (o, key, goal) => { const d = goal - o[key]; if (Math.abs(d) < .0006) o[key] = goal; else { o[key] += d * k; rest = 1; } };
    m(c, 'rx', t.rx + v.add.rx); m(c, 'ry', t.ry + v.add.ry); m(c, 'rz', t.rz); m(c, 'zoom', t.zoom); m(c, 'open', t.open);
    for (let i = 0; i < 3; i++) m(c.f, i, t.f[i]);
    for (const p of PARTS) m(v.hot, p, v.part === p ? 1 : 0);
    return rest;
  }
  function draw(v) {
    const dpr = Math.min(dprCap, devicePixelRatio || 1), w = Math.round(v.w * dpr), h = Math.round(v.h * dpr); if (!w || !h) return;
    if (buf.width !== w || buf.height !== h) renderer.setSize(w, h, false);
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
    const c = v.cur; model.pose(c.open, v.hot);
    rig.rotation.set(c.rx, c.ry, c.rz); off.set(...c.f).applyEuler(rig.rotation); rig.position.copy(off).negate();
    const a = w / h, half = Math.tan(camera.fov * Math.PI / 360), span = 8.9 / v.scale / c.zoom;       // столько единиц помещается по меньшей стороне
    camera.aspect = a; camera.position.set(0, 0, span / 2 / half / Math.min(1, a) + 2); camera.far = camera.position.z + 20; camera.updateProjectionMatrix();
    renderer.render(scene, camera); v.ctx.clearRect(0, 0, w, h); v.ctx.drawImage(buf, 0, 0);
    if (!v.shown) { v.shown = true; v.canvas.classList.add('live'); }
  }
  function tick(now) {
    raf = 0; const gap = last ? now - last : 16, dt = Math.min(.05, gap / 1000); last = now; let more = 0;
    /* слабая видеокарта: сначала меньше точек, потом без теней */
    if (gap > 34 && gap < 400) { if (++slow > 14) { slow = 0; if (dprCap > 1) dprCap = Math.max(1, dprCap - .5); else if (key.castShadow) key.castShadow = false; } } else if (slow) slow--;
    for (const v of views) { if (!v.w || (!v.on && !v.dirty && v.shown)) continue; const moving = v.mid = step(v, dt); if (moving || v.dirty) { v.dirty = false; draw(v); } if (moving && v.on) more = 1; }
    if (more) raf = requestAnimationFrame(tick);
  }
  buf.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; views.forEach(v => { v.shown = false; v.canvas.classList.remove('live'); }); });
  buf.addEventListener('webglcontextrestored', () => { scene.environment = studio(renderer); ready = true; views.forEach(v => v.kick()); });

  rig.position.set(0, 0, 0); camera.position.set(0, 0, 24);
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* соберутся при первом кадре */ }
  ready = true;
  return { view, setQr: t => { if (model.setQr(t)) views.forEach(v => v.kick()); }, draw };
}
