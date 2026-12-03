// Character creator + animals for Sekket El-Salama.
// Everything here is pure data + builders. game.js passes in its own mesh helpers (H) so the
// toon materials / outlines stay identical to the rest of the game.

export const MAX_PHRASES = 8;
export const MAX_CUSTOM = 12;
export const CUSTOM_IDS = Array.from({ length: MAX_CUSTOM }, (_, i) => 'c' + (i + 1));

// ---------- option lists (value, Arabic label) ----------
export const HEIGHTS = [['short', 'قصير'], ['normal', 'معتدل'], ['tall', 'طويل']];
export const BUILDS = [['thin', 'نحيف'], ['normal', 'عادي'], ['fat', 'تخين'], ['belly', 'كرش'], ['muscle', 'عضلات']];
export const GENDERS = [['b', 'ولد'], ['g', 'بنت']];
export const HAIRSTYLES = [['short', 'قصير'], ['long', 'طويل'], ['afro', 'أفرو'], ['bald', 'أصلع'], ['ponytail', 'ذيل حصان'], ['braid', 'ضفيرة']];
export const OUTFITS = [
  ['youth', 'شبابي', 'bg'], ['girl_dress', 'فستان', 'g'], ['girl_skirt', 'بلوزة وجيبة', 'g'], ['galabeya', 'جلابية رجالي', 'b'],
  ['abaya', 'جلابية وعباية', 'g'], ['suit', 'بدلة', 'b'], ['sport', 'رياضي', 'bg'], ['mech', 'أفرول ميكانيكي', 'b'], ['farmer', 'فلاح', 'b'],
];
export const FABRICS = [['cloth', 'قماش'], ['linen', 'كتان'], ['checks', 'كاروهات'], ['stripes', 'مخطط'], ['denim', 'جينز']];
export const PFABRICS = [['cloth', 'قماش'], ['jeans', 'جينز'], ['linen', 'كتان'], ['checks', 'كاروهات']];
export const SHOES = [['sneaker', 'كوتشي'], ['boot', 'بوت'], ['slipper', 'شبشب'], ['sandal', 'صندل']];
export const GLASSES = [[0, 'بدون'], [1, 'دايرة'], [2, 'مربعة'], [3, 'شمس']];
export const MUSTACHES = [[0, 'بدون'], [1, 'عريض'], [2, 'مبروم'], [3, 'رفيع']];
export const COLORS_TOP = ['#f4c20d', '#2f9e8f', '#e85d9a', '#2f6fb3', '#c0392b', '#6a2c70', '#e9e3d3', '#3b3b46', '#7ed957', '#e87a1e'];
export const COLORS_BOTTOM = ['#2c4a8a', '#3b3b46', '#1a1a1a', '#6b4423', '#c7c7c7', '#7a4bd1', '#a8461f', '#e9e3d3'];
export const COLORS_SHOE = ['#e8e8e8', '#1a1a1a', '#e63946', '#2f6fb3', '#7ed957', '#6b4423', '#ffd23f'];
export const COLORS_EYE = ['#2a1608', '#6b4423', '#2f6fb3', '#2f9e8f', '#5aa84a', '#8a8a8a', '#7a4bd1'];
export const VOICES = [['normal', 'عادي', { pitch: 1, rate: 1 }], ['deep', 'تقيل', { pitch: 0.55, rate: 0.9 }], ['high', 'رفيع', { pitch: 1.5, rate: 1.1 }], ['fast', 'سريع', { pitch: 1.05, rate: 1.3 }]];
export const voiceOf = (k) => (VOICES.find((v) => v[0] === k) || VOICES[0])[2];
export const FURS = ['#e8a24a', '#8a8a8a', '#3b3b46', '#f1e6cf', '#8a5a2b', '#d9d9d9', '#c0612a'];

const pickOf = (list, v, d) => (list.some((x) => x[0] === v) ? v : d);
const colorOr = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);

export function defaultLook() {
  return { gender: 'b', height: 'normal', build: 'normal', hair: 'short', outfit: 'youth', top: '#2f9e8f', bottom: '#2c4a8a', shoe: '#e8e8e8', mustache: 0, beard: 0, goatee: 0, glasses: 0, chain: 0, eye: '#2a1608', fabric: 'cloth', pfab: 'jeans', shoeType: 'sneaker' };
}
const fabDefault = (o) => (o === 'galabeya' || o === 'farmer' ? ['linen', 'cloth'] : o === 'youth' ? ['cloth', 'jeans'] : ['cloth', 'cloth']);
export function sanitizeLook(l) {
  const d = defaultLook(); l = l && typeof l === 'object' ? l : {};
  const gender = pickOf(GENDERS, l.gender, d.gender);
  let outfit = OUTFITS.some((o) => o[0] === l.outfit) ? l.outfit : d.outfit;
  const od = OUTFITS.find((o) => o[0] === outfit); if (!od[2].includes(gender === 'g' ? 'g' : 'b')) outfit = 'youth';
  return {
    gender, height: pickOf(HEIGHTS, l.height, d.height), build: pickOf(BUILDS, l.build, d.build), hair: pickOf(HAIRSTYLES, l.hair, d.hair), outfit,
    top: colorOr(l.top, d.top), bottom: colorOr(l.bottom, d.bottom), shoe: colorOr(l.shoe, d.shoe),
    mustache: [0, 1, 2, 3].includes(+l.mustache) ? +l.mustache : 0, beard: l.beard ? 1 : 0, goatee: l.goatee ? 1 : 0, glasses: l.glasses === true ? 1 : ([1, 2, 3].includes(+l.glasses) ? +l.glasses : 0), chain: l.chain ? 1 : 0, eye: colorOr(l.eye, d.eye),
    fabric: pickOf(FABRICS, l.fabric, fabDefault(outfit)[0]), pfab: pickOf(PFABRICS, l.pfab, fabDefault(outfit)[1]), shoeType: pickOf(SHOES, l.shoeType, 'sneaker'),
  };
}
export const cleanPhrases = (arr) => (Array.isArray(arr) ? arr : []).map((s) => String(s == null ? '' : s).trim().slice(0, 40)).filter(Boolean).slice(0, MAX_PHRASES);

const pk = (a) => a[Math.floor(Math.random() * a.length)];
export function randomLook() {
  const gender = pk(['b', 'g']);
  const outs = OUTFITS.filter((o) => o[2].includes(gender === 'g' ? 'g' : 'b')).map((o) => o[0]);
  return sanitizeLook({
    gender, height: pk(['short', 'normal', 'tall']), build: pk(['thin', 'normal', 'fat', 'belly', 'muscle']), hair: pk(['short', 'long', 'afro', 'bald', 'ponytail', 'braid']),
    outfit: pk(outs), top: pk(COLORS_TOP), bottom: pk(COLORS_BOTTOM), shoe: pk(COLORS_SHOE), eye: pk(COLORS_EYE),
    mustache: gender === 'b' && Math.random() < 0.4 ? pk([1, 2, 3]) : 0, beard: gender === 'b' && Math.random() < 0.2 ? 1 : 0, goatee: gender === 'b' && Math.random() < 0.2 ? 1 : 0,
    glasses: Math.random() < 0.3 ? pk([1, 2, 3]) : 0, shoeType: pk(['sneaker', 'boot', 'slipper', 'sandal']), fabric: pk(['cloth', 'linen', 'checks', 'stripes', 'denim']), pfab: pk(['cloth', 'jeans', 'linen']), chain: Math.random() < 0.3 ? 1 : 0,
  });
}

// ---------- share code: SKC1-<base64 json> ----------
const b64e = (s) => btoa(unescape(encodeURIComponent(s)));
const b64d = (s) => decodeURIComponent(escape(atob(s)));
export function encodeChar(rec) {
  const o = { n: rec.name, p: rec.perk, s: rec.skin, h: rec.hairColor, c: rec.cover, cc: rec.coverColor, l: sanitizeLook(rec.look), f: cleanPhrases(rec.phrases), v: rec.voice || 'normal' };
  return 'SKC1-' + b64e(JSON.stringify(o));
}
export function decodeChar(txt) {
  try {
    const m = /SKC1-([A-Za-z0-9+/=]+)/.exec(String(txt || '')); if (!m) return null;
    const o = JSON.parse(b64d(m[1])); if (!o || typeof o !== 'object') return null;
    return {
      name: String(o.n || 'شخصية صاحبي').slice(0, 14), perk: ['magnet', 'shield', 'boots', 'score', 'slide', 'start'].includes(o.p) ? o.p : 'magnet',
      skin: colorOr(o.s, '#d9a06b'), hairColor: colorOr(o.h, '#2a1a12'), cover: ['none', 'cap', 'tarha', 'turban'].includes(o.c) ? o.c : 'none', coverColor: colorOr(o.cc, '#c0392b'),
      look: sanitizeLook(o.l), phrases: cleanPhrases(o.f), voice: VOICES.some((v) => v[0] === o.v) ? o.v : 'normal', face: false,
    };
  } catch (e) { return null; }
}

// ---------- texture painting (Kenney skin canvas, 512x512) ----------
const EYES = [[143, 109.5], [178, 109.5]];
export function protectedPx(x, y) {
  if (x > 148 && x < 176 && y > 125 && y < 150) return true; // mouth
  for (const [ex, ey] of EYES) if ((x - ex) * (x - ex) + (y - ey) * (y - ey) < 64) return true;
  return false;
}
export function paintEyes(ctx, look, female) {
  const pts = female ? [EYES[0]] : EYES;
  pts.forEach(([x, y]) => {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 6.2, 0, 6.3); ctx.fill();
    ctx.fillStyle = look.eye; ctx.beginPath(); ctx.arc(x, y, 4.6, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#120a06'; ctx.beginPath(); ctx.arc(x, y, 2.3, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 1.5, y - 1.6, 1, 0, 6.3); ctx.fill();
  });
}

// ---------- body ----------
const BODY = {
  thin: { hx: 0.84, hz: 0.82, cx: 1, cz: 1, arm: 0.82, leg: 0.84 },
  normal: { hx: 1, hz: 1, cx: 1, cz: 1, arm: 1, leg: 1 },
  fat: { hx: 1.3, hz: 1.32, cx: 1.04, cz: 1.04, arm: 1.22, leg: 1.28 },
  belly: { hx: 1.08, hz: 1.12, cx: 1.1, cz: 1.28, arm: 1.05, leg: 1.08 },
  muscle: { hx: 0.96, hz: 0.96, cx: 1.32, cz: 1.16, arm: 1.34, leg: 1.12 },
};
const HEIGHT = { short: { s: 0.86, head: 1.14 }, normal: { s: 1, head: 1 }, tall: { s: 1.14, head: 0.95 } };
export function bodyScale(look) {
  const b = Object.assign({}, BODY[look.build] || BODY.normal), h = HEIGHT[look.height] || HEIGHT.normal;
  if (look.gender === 'g') { b.cx *= 0.93; b.hx *= 1.05; b.arm *= 0.92; }
  return { b, h };
}
// Applied every frame after the mixer runs (animation clips may rewrite bone scales).
export function applyBody(rig) {
  const bn = rig.bones, bs = rig.bodyS; if (!bs) return;
  const { b, h } = bs;
  bn.Hips.scale.set(b.hx, 1, b.hz);
  bn.Spine.scale.set(b.cx, 1, b.cz);
  const tx = b.hx * b.cx, tz = b.hz * b.cz;
  bn.Head.scale.set(h.head / tx, h.head, h.head / tz);
  ['Left', 'Right'].forEach((s) => {
    bn[s + 'UpLeg'].scale.set(b.leg / b.hx, 1, b.leg / b.hz);
    bn[s + 'Arm'].scale.set(b.arm / tx, 1, b.arm / tz);
  });
}

// ---------- body overlays (outfits, mustache, hair extras) ----------

export function dressBody(rig, look, def, H) {
  const { THREE, T, box, cyl, sph, cone, torus, cap, shade, PI } = H;
  const KW = 0.54, bn = rig.bones;
  const mk = (bone) => { const g = new THREE.Group(); g.scale.setScalar(1 / KW); g.rotation.y = PI; bone.add(g); return g; };
  const hips = mk(bn.Hips), chest = mk(bn.Chest), spine = mk(bn.Spine);
  const o = look.outfit, top = look.top, bot = look.bottom;
  const rb = (r0, r1, len, y, col, open) => { const m = T(cyl(r0, r1, len, 20), col, 0, y, 0); return m; };
  if (o === 'girl_dress') {
    hips.add(rb(0.22, 0.4, 0.46, -0.1, top));
    const hem = T(torus(0.4, 0.022, 6, 22), shade(top, 0.8), 0, -0.33, 0, false); hem.rotation.x = PI / 2; hips.add(hem);
    const belt = T(torus(0.22, 0.03, 6, 18), bot, 0, 0.1, 0, false); belt.rotation.x = PI / 2; hips.add(belt);
  } else if (o === 'girl_skirt') {
    hips.add(rb(0.24, 0.38, 0.34, -0.02, bot));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; hips.add(T(box(0.012, 0.3, 0.012), shade(bot, 0.78), Math.sin(a) * 0.35, -0.03, -Math.cos(a) * 0.35, false)); }
    const bw = T(box(0.12, 0.06, 0.03), shade(top, 0.8), 0, 0.5, -0.2, false); chest.add(bw);
  } else if (o === 'galabeya' || o === 'farmer') {
    const len = o === 'farmer' ? 0.62 : 0.82, y = o === 'farmer' ? -0.1 : -0.2;
    hips.add(rb(0.25, 0.37, len, y, top));
    const slit = T(box(0.03, 0.34, 0.02), shade(top, 0.7), 0, 0.2, -0.215, false); chest.add(slit);
    [0, 1, 2].forEach((k) => chest.add(T(sph(0.016, 5, 4), '#f3f3f3', 0, 0.3 - k * 0.1, -0.222, false)));
    if (o === 'farmer') {
      const sash = T(torus(0.255, 0.04, 6, 18), '#b3171a', 0, 0.12, 0, false); sash.rotation.x = PI / 2; hips.add(sash);
      const pt = T(box(0.2, 0.18, 0.04), shade(top, 0.82), 0, 0.42, -0.23, false); chest.add(pt);
    }
  } else if (o === 'abaya') {
    // inner galabeya (top colour) + open black-ish abaya (bottom colour) with a front opening
    hips.add(rb(0.25, 0.4, 0.8, -0.2, top));
    const ab = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.82, 22, 1, true, PI * 0.5 + 0.6, PI * 2 - 1.2), H.mat(bot, true));
    ab.position.y = -0.2; hips.add(ab);
    const abu = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.3, 0.55, 22, 1, true, PI * 0.5 + 0.6, PI * 2 - 1.2), H.mat(bot, true)); abu.position.y = 0.5; chest.add(abu);
    const tr = T(box(0.03, 0.7, 0.02), shade(top, 1.15), 0, 0.2, -0.2, false); hips.add(tr);
  } else if (o === 'suit') {
    chest.add(T(box(0.16, 0.46, 0.03), '#f4f4f4', 0, 0.28, -0.205, false));
    chest.add(T(box(0.05, 0.34, 0.035), '#b3171a', 0, 0.22, -0.215, false));
    [-1, 1].forEach((s) => { const l = T(box(0.07, 0.4, 0.03), shade(top, 0.85), s * 0.085, 0.3, -0.21, false); l.rotation.z = s * -0.22; chest.add(l); });
    [0, 1].forEach((k) => chest.add(T(sph(0.016, 5, 4), '#1a1a1a', 0.0, 0.08 - k * 0.1, -0.225, false)));
  } else if (o === 'sport') {
    [-1, 1].forEach((s) => chest.add(T(box(0.022, 0.62, 0.03), '#ffffff', s * 0.12, 0.22, -0.21, false)));
    const nb = T(torus(0.12, 0.022, 5, 14), '#ffffff', 0, 0.55, 0, false); nb.rotation.x = PI / 2; chest.add(nb);
    hips.add(T(box(0.34, 0.022, 0.02), '#ffffff', 0, -0.02, -0.215, false));
  } else if (o === 'mech') {
    chest.add(T(box(0.2, 0.2, 0.04), shade(top, 0.8), 0.09, 0.3, -0.215, false));
    chest.add(T(box(0.025, 0.14, 0.03), '#c9c9c9', 0.06, 0.38, -0.245, false));
    [-1, 1].forEach((s) => chest.add(T(box(0.05, 0.5, 0.04), shade(top, 0.78), s * 0.11, 0.3, -0.21, false)));
    [[-0.1, -0.05], [0.12, 0.1]].forEach(([x, y]) => chest.add(T(sph(0.045, 6, 5), '#2a2a2a', x, 0.1 + y, -0.22, false)));
    hips.add(T(box(0.22, 0.12, 0.03), '#e87a1e', 0, 0.05, -0.215, false));
  }
  // belly overlay (tinted like the top)
  if (look.build === 'belly') {
    const bl = T(sph(0.27, 16, 12), o === 'abaya' ? bot : top, 0, -0.02, -0.1, false); bl.scale.set(1.0, 0.85, 0.7); spine.add(bl);
  }
  // mustache + hair extras live on the head (see dressHead)
}

export function dressHead(hg, look, hairC, H) {
  const { T, box, sph, cone, torus, cap, shade, PI, THREE } = H;
  const mc = shade(hairC, 0.55) === '#000000' ? '#1a1010' : shade(hairC, 0.6);
  if (look.mustache === 1) hg.add(T(box(0.2, 0.045, 0.05), mc, 0, -0.058, -0.232, false));
  else if (look.mustache === 2) {
    hg.add(T(box(0.14, 0.035, 0.05), mc, 0, -0.058, -0.232, false));
    [-1, 1].forEach((s) => { const w = T(box(0.09, 0.028, 0.04), mc, s * 0.1, -0.045, -0.222, false); w.rotation.z = s * 0.7; hg.add(w); });
  } else if (look.mustache === 3) hg.add(T(box(0.13, 0.016, 0.03), mc, 0, -0.057, -0.236, false));
  if (look.hair === 'ponytail') {
    hg.add(T(sph(0.045, 8, 6), '#e85d9a', 0, 0.12, 0.23, false));
    const t = T(cap(0.06, 0.2), hairC, 0, -0.04, 0.3, false); t.rotation.x = -0.35; hg.add(t);
    hg.add(T(sph(0.07, 8, 6), hairC, 0, -0.2, 0.34, false));
  } else if (look.hair === 'braid') {
    for (let i = 0; i < 6; i++) hg.add(T(sph(0.055 - i * 0.004, 8, 6), hairC, (i % 2 ? 0.018 : -0.018), 0.05 - i * 0.085, 0.27 + i * 0.012, false));
    hg.add(T(sph(0.04, 6, 5), '#e85d9a', 0, -0.47, 0.33, false));
  }
}

// gear() flags for a look (game.js feeds this to its existing gear())
export function gearFlags(look, cover) {
  const f = { noHair: false };
  if (!cover || cover === 'none') {
    if (look.hair === 'afro') f.afro = true; else if (look.hair === 'bald') f.bald = true; else if (look.hair === 'long') f.longHair = true;
  }
  if (look.goatee) f.goatee = true; if (look.beard) f.beard = true; if (look.chain) f.necklace = '#e0b43a';
  if (look.outfit === 'farmer') f.hat = 'straw';
  return f;
}

// ---------- animals ----------
export function buildAnimal(def, H) {
  const { THREE, T, box, cyl, sph, cone, torus, cap, shade, PI } = H;
  const kind = def.animal, fur = def.skin || (kind === 'cat' ? '#e8a24a' : '#8a5a2b');
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const S = kind === 'dog' ? 1.5 : 1.45; body.scale.setScalar(S);
  const belly = shade(fur, 1.25), dark = shade(fur, 0.7);
  const torso = T(cap(kind === 'dog' ? 0.19 : 0.17, kind === 'dog' ? 0.5 : 0.42), fur, 0, 0.52, 0); torso.rotation.x = PI / 2; body.add(torso);
  const bel = T(sph(0.16, 10, 8), belly, 0, 0.46, -0.02, false); bel.scale.set(1, 0.75, 1.8); body.add(bel);
  const head = new THREE.Group(); head.position.set(0, 0.72, -0.4); body.add(head);
  head.add(T(sph(kind === 'dog' ? 0.17 : 0.165, 14, 10), fur, 0, 0, 0));
  [-1, 1].forEach((s) => {
    head.add(T(sph(0.04, 8, 6), '#ffffff', s * 0.075, 0.03, -0.14, false));
    head.add(T(sph(0.026, 8, 6), kind === 'cat' ? '#58c25a' : '#3a2410', s * 0.075, 0.03, -0.172, false));
    head.add(T(sph(0.012, 5, 4), '#111', s * 0.075, 0.03, -0.192, false));
  });
  if (kind === 'cat') {
    [-1, 1].forEach((s) => { const e = T(cone(0.065, 0.15, 4), fur, s * 0.1, 0.17, 0.0); e.rotation.z = -s * 0.2; head.add(e); const ie = T(cone(0.035, 0.09, 4), '#f2a0b0', s * 0.1, 0.16, -0.03, false); ie.rotation.z = -s * 0.2; head.add(ie); });
    head.add(T(sph(0.03, 6, 5), '#f2808f', 0, -0.02, -0.165, false));
    [-1, 1].forEach((s) => [0, 1].forEach((k) => { const w = T(box(0.12, 0.006, 0.006), '#f0f0f0', s * 0.12, -0.03 - k * 0.025, -0.14, false); w.rotation.z = s * (0.12 - k * 0.24); head.add(w); }));
    head.add(T(sph(0.05, 8, 6), belly, 0, -0.06, -0.12, false)).scale.set(1.2, 0.7, 0.8);
    [-1, 1].forEach((s) => [0, 1].forEach((k) => { const st = T(box(0.02, 0.1, 0.01), dark, s * (0.04 + k * 0.05), 0.14, -0.13, false); head.add(st); }));
  } else {
    const sn = T(box(0.14, 0.11, 0.18), belly, 0, -0.045, -0.17); head.add(sn);
    head.add(T(sph(0.035, 6, 5), '#1a1a1a', 0, -0.0, -0.265, false));
    const tg = T(box(0.05, 0.015, 0.1), '#ee6f8a', 0, -0.105, -0.19, false); tg.rotation.x = 0.25; head.add(tg);
    [-1, 1].forEach((s) => { const e = T(cap(0.05, 0.12), dark, s * 0.16, 0.06, 0.02, false); e.rotation.z = s * 0.55; head.add(e); });
    head.add(T(sph(0.07, 8, 6), dark, -0.05, 0.1, -0.08, false)).scale.set(1, 0.6, 1);
  }
  const mkLeg = (x, z, big) => {
    const p = new THREE.Group(); p.position.set(x, 0.5, z);
    p.add(T(cap(0.055, 0.22), fur, 0, -0.17, 0), T(sph(0.07, 8, 6), belly, 0, -0.36, -0.02, false));
    body.add(p); return p;
  };
  const legs = [mkLeg(-0.11, -0.22), mkLeg(0.11, -0.22), mkLeg(-0.11, 0.23), mkLeg(0.11, 0.23)];
  const tail = new THREE.Group(); tail.position.set(0, kind === 'cat' ? 0.58 : 0.6, 0.3); body.add(tail);
  if (kind === 'cat') {
    for (let i = 0; i < 5; i++) { const sg = T(cap(0.04 - i * 0.002, 0.12), i === 4 ? dark : fur, 0, 0.05 + i * 0.1, 0.09 + i * 0.045 - i * i * 0.005, false); sg.rotation.x = 0.55 - i * 0.12; tail.add(sg); }
  } else {
    const t = T(cap(0.04, 0.26), fur, 0, 0.14, 0.08, false); t.rotation.x = 0.7; tail.add(t);
  }
  const rig = { root, body, head, legs, tail, animal: true, def, S };
  root.userData.rig = rig;
  return rig;
}

export function animateAnimal(rig, fac, mode, style, dt) {
  const { legs, tail, body, head } = rig, tg = {};
  if (dt === undefined) rig.ph = fac * 3; else if (mode === 'run') rig.ph = (rig.ph || 0) + dt * 15 * fac;
  const ph = rig.ph || 0, sn = Math.sin(ph), cs = Math.cos(ph), S = rig.S;
  if (mode === 'run') {
    tg.l0 = sn * 0.95; tg.l1 = Math.sin(ph + 0.5) * 0.95; tg.l2 = -Math.sin(ph + 0.3) * 0.95; tg.l3 = -Math.sin(ph + 0.8) * 0.95;
    tg.by = Math.abs(sn) * 0.07; tg.bx = sn * 0.07 - 0.02; tg.ty = Math.sin(ph * 0.5) * 0.5; tg.tx = 0.5 + cs * 0.15; tg.hx = -sn * 0.06; tg.sy = 1; tg.sz = 1;
  } else if (mode === 'jump') {
    tg.l0 = 1.0; tg.l1 = 0.9; tg.l2 = -1.0; tg.l3 = -0.9; tg.by = 0; tg.bx = 0.1; tg.ty = 0; tg.tx = 0.9; tg.hx = -0.1; tg.sy = 1; tg.sz = 1.08;
  } else if (mode === 'slide') {
    tg.l0 = 1.3; tg.l1 = 1.3; tg.l2 = -1.3; tg.l3 = -1.3; tg.by = -0.18; tg.bx = 0; tg.ty = 0; tg.tx = 0.2; tg.hx = 0.1; tg.sy = 0.6; tg.sz = 1.18;
  } else {
    tg.l0 = 0.6; tg.l1 = -0.6; tg.l2 = 0.5; tg.l3 = -0.7; tg.by = 0.02; tg.bx = -1.3; tg.ty = 0.6; tg.tx = 1; tg.hx = 0.5; tg.sy = 1; tg.sz = 1;
  }
  const k = dt === undefined || !rig.init ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * (mode === 'run' ? 30 : 16));
  const c = rig.cur || (rig.cur = {});
  for (const n in tg) c[n] = c[n] === undefined ? tg[n] : c[n] + (tg[n] - c[n]) * k;
  rig.init = dt !== undefined;
  legs.forEach((l, i) => { l.rotation.x = c['l' + i]; });
  body.position.y = c.by * S; body.rotation.x = c.bx; body.scale.set(S, S * c.sy, S * c.sz);
  tail.rotation.y = c.ty; tail.rotation.x = c.tx; head.rotation.x = c.hx;
}

export const ANIMALS = [
  { id: 'cat', name: 'قطة', animal: 'cat', cost: 0, perk: 'slide', perkText: 'رشيقة: انزلاقة أطول وقفزة أعلى', skin: '#e8a24a', shirt: '#e8a24a', pants: '#e8a24a', shoe: '#ffffff',
    style: { cadence: 12, leg: 1, arm: 1, bounce: 0.1, lean: 0, sway: 0, armOut: 0 }, quotes: ['ميااو!', 'مياو مياو'], phrases: ['ميااو!', 'مياو مياو', 'أنا قطة سكة السلامة'], voice: { pitch: 1.7, rate: 1.15 } },
  { id: 'dog', name: 'كلب', animal: 'dog', cost: 0, perk: 'magnet', perkText: 'شمّام: بيسحب اللحاليح من بعيد', skin: '#8a5a2b', shirt: '#8a5a2b', pants: '#8a5a2b', shoe: '#ffffff',
    style: { cadence: 12, leg: 1, arm: 1, bounce: 0.1, lean: 0, sway: 0, armOut: 0 }, quotes: ['هو هو!', 'هاو هاو'], phrases: ['هو هو!', 'هاو هاو', 'أنا كلب شاطر'], voice: { pitch: 0.6, rate: 1.1 } },
];
