// Character v7: smooth skinned body, fitted clothes, fabrics, hair locks, face expressions, hats.
// Used for custom characters. Hats and head covers are also used by the preset characters.
import { RUN } from './mocap.js';
import * as THREE from './three.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const shadeHex = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();
const mixHex = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hashStr = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- curves ----------
const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
function curveAt(keys, y) {
  const n = keys.length;
  if (y <= keys[0][0]) return keys[0].slice(1);
  if (y >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0; while (i < n - 2 && y > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const t = (y - k1[0]) / (k2[0] - k1[0]), out = [];
  for (let v = 1; v < k1.length; v++) out.push(cr(k0[v], k1[v], k2[v], k3[v], t));
  return out;
}

// ---------- geometry builders ----------
function own(g) { g.userData.own = true; return g; }
// loft: rings of ellipses along y. angle a=0 is the front (-z). rings: [{y,rx,rz,cx,cz}]
function loftGeo(rings, seg, o = {}) {
  const a0 = o.a0 === undefined ? 0 : o.a0, a1 = o.a1 === undefined ? TAU : o.a1, full = !o.arange && Math.abs((a1 - a0) - TAU) < 1e-6;
  const R = rings.length, W = seg + 1, pos = new Float32Array(R * W * 3), uv = new Float32Array(R * W * 2);
  const si = o.sk ? new Uint16Array(R * W * 4) : null, sw = o.sk ? new Float32Array(R * W * 4) : null;
  const tile = o.tile || 0.1;
  const r0 = rings[0], circ = TAU * 0.5 * ((r0.rx + r0.rz) || 0.2) * ((a1 - a0) / TAU);
  const uRep = o.uRep || Math.max(1, Math.round(circ / tile));
  for (let k = 0; k < R; k++) {
    const r = rings[k], ar = o.arange ? o.arange(r.y, k) : [a0, a1];
    for (let j = 0; j < W; j++) {
      const f = j / seg, a = ar[0] + (ar[1] - ar[0]) * f, sa = Math.sin(a), ca = Math.cos(a);
      const fo = o.fold ? o.fold(a, r.y, k) : 0, rx = Math.max(0.001, r.rx + fo), rz = Math.max(0.001, r.rz + fo);
      let x = (r.cx || 0) + rx * sa, z = (r.cz || 0) - rz * ca, y = r.y;
      if (o.warp) { const w = o.warp(x, y, z, a, k, f); x = w[0]; y = w[1]; z = w[2]; }
      const p = (k * W + j) * 3; pos[p] = x; pos[p + 1] = y; pos[p + 2] = z;
      const q = (k * W + j) * 2; uv[q] = f * uRep; uv[q + 1] = (o.vOff || 0) + y / tile;
      if (si) { const w1 = o.sk(r.y); const s4 = (k * W + j) * 4; si[s4] = 0; si[s4 + 1] = 1; sw[s4] = 1 - w1; sw[s4 + 1] = w1; }
    }
  }
  const idx = [];
  for (let k = 0; k < R - 1; k++) for (let j = 0; j < seg; j++) { const a = k * W + j, b = a + 1, c = (k + 1) * W + j, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  g.setIndex(idx);
  // make sure faces point outward
  let sum = 0; const ix = g.index.array;
  for (let t = 0; t < ix.length; t += 3) {
    const A = ix[t] * 3, B = ix[t + 1] * 3, C = ix[t + 2] * 3;
    const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, k = Math.floor(ix[t] / W), rr = rings[k];
    sum += nx * (pos[A] - (rr.cx || 0)) + nz * (pos[A + 2] - (rr.cz || 0));
  }
  if (sum < 0) for (let t = 0; t < ix.length; t += 3) { const tmp = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = tmp; }
  g.computeVertexNormals();
  if (full) { const n = g.attributes.normal.array; for (let k = 0; k < R; k++) { const a = (k * W) * 3, b = (k * W + seg) * 3; for (let c = 0; c < 3; c++) { const m = (n[a + c] + n[b + c]) / 2; n[a + c] = n[b + c] = m; } } }
  return own(g);
}
// tapered tube along points
function strandGeo(pts, r0, r1, radial = 5, tub = 6) {
  const curve = new THREE.CatmullRomCurve3(pts), N = tub + 1, W = radial + 1;
  const pos = [], nor = [], uvs = [], idx = [];
  let prevN = null;
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1), c = curve.getPoint(t), tg = curve.getTangent(t).normalize();
    let nn = prevN ? prevN.clone().sub(tg.clone().multiplyScalar(prevN.dot(tg))) : (Math.abs(tg.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0)).cross(tg);
    if (nn.lengthSq() < 1e-6) nn = V3(1, 0, 0).cross(tg); nn.normalize(); prevN = nn;
    const bn = tg.clone().cross(nn).normalize(), rad = lerp(r0, r1, Math.pow(t, 0.85)) * (k === N - 1 ? 0.35 : 1);
    for (let j = 0; j < W; j++) {
      const a = (j / radial) * TAU, dx = Math.cos(a), dy = Math.sin(a);
      const nx = nn.x * dx + bn.x * dy, ny = nn.y * dx + bn.y * dy, nz = nn.z * dx + bn.z * dy;
      pos.push(c.x + nx * rad, c.y + ny * rad, c.z + nz * rad); nor.push(nx, ny, nz); uvs.push(j / radial, t);
    }
  }
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < radial; j++) { const a = k * W + j, b = a + 1, c = (k + 1) * W + j, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  return g;
}
// transform a primitive geometry (clone), optional vertex colour
function xf(geo, o = {}) {
  const g = geo.clone(), p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s || [1, 1, 1];
  g.applyMatrix4(new THREE.Matrix4().compose(V3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')), V3(s[0], s[1], s[2])));
  if (o.c) { const c = new THREE.Color(o.c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
  return g;
}
function colorize(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function mergeG(list) {
  list = list.filter(Boolean); if (!list.length) return null;
  const anyC = list.some((g) => g.attributes.color); let nv = 0, ni = 0;
  list.forEach((g) => { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = anyC ? new Float32Array(nv * 3).fill(1) : null, I = new Uint32Array(ni);
  let vo = 0, io = 0;
  list.forEach((g) => {
    const c = g.attributes.position.count; P.set(g.attributes.position.array, vo * 3);
    if (g.attributes.normal) N.set(g.attributes.normal.array, vo * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, vo * 2);
    if (C && g.attributes.color) C.set(g.attributes.color.array, vo * 3);
    if (g.index) for (let i = 0; i < g.index.count; i++) I[io + i] = g.index.array[i] + vo; else for (let i = 0; i < c; i++) I[io + i] = vo + i;
    io += g.index ? g.index.count : c; vo += c;
  });
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) m.setAttribute('color', new THREE.BufferAttribute(C, 3)); m.setIndex(new THREE.BufferAttribute(I, 1));
  return own(m);
}
const SPH = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const CAPS = (r, l, s = 4, rs = 8) => new THREE.CapsuleGeometry(r, l, s, rs);
const BOXG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CYLG = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const TORG = (r, t, a = 6, b = 16, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);

// ---------- materials ----------
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([70, 125, 185, 235, 255]), 5, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
function injectRim(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
    'float rimK = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.4);\n outgoingLight += vec3(0.20, 0.17, 0.15) * rimK;\n #include <opaque_fragment>');
}
function mat7(color, o = {}) {
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: GRAD, map: o.map || null, side: o.side || THREE.FrontSide, vertexColors: !!o.vc, transparent: !!o.transparent, opacity: o.opacity === undefined ? 1 : o.opacity });
  if (o.emissive) m.emissive = new THREE.Color(o.emissive);
  m.onBeforeCompile = injectRim; m.customProgramCacheKey = () => 'rim7'; m.userData.own = true; return m;
}
const OUTS = {};
function outMat(w) {
  const k = String(w); if (OUTS[k]) return OUTS[k];
  const m = new THREE.MeshBasicMaterial({ color: 0x1a1022, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normalize(normal) * ' + w.toFixed(4) + ';'); };
  m.customProgramCacheKey = () => 'out7_' + k; return (OUTS[k] = m);
}

// ---------- fabric textures ----------
const TEXC = new Map();
export function fabricTex(kind, hex) {
  const key = kind + hex; if (TEXC.has(key)) { const t = TEXC.get(key); TEXC.delete(key); TEXC.set(key, t); return t; }
  while (TEXC.size >= 28) { const k0 = TEXC.keys().next().value; TEXC.get(k0).dispose(); TEXC.delete(k0); }
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), R = rng(hashStr(key));
  x.fillStyle = hex; x.fillRect(0, 0, N, N);
  const lines = (a, step, col, vertical, w = 1) => { x.fillStyle = col; for (let i = 0; i < N; i += step) vertical ? x.fillRect(i, 0, w, N) : x.fillRect(0, i, N, w); };
  if (kind === 'linen') {
    lines(0, 2, 'rgba(0,0,0,0.05)', false); lines(0, 2, 'rgba(255,255,255,0.05)', true);
    for (let i = 0; i < 340; i++) { const h = R() < 0.5, l = 5 + R() * 16, px = R() * N, py = R() * N; x.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.11)'; h ? x.fillRect(px, py, l, 1) : x.fillRect(px, py, 1, l); x.fillRect(px - N, py, l, 1); x.fillRect(px, py - N, 1, l); }
  } else if (kind === 'denim') {
    for (let i = -N; i < N; i += 3) { x.strokeStyle = 'rgba(255,255,255,0.10)'; x.lineWidth = 1; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + N, N); x.stroke(); }
    for (let i = 0; i < 500; i++) { x.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'; x.fillRect(R() * N, R() * N, 1, 1 + R() * 2); }
    x.fillStyle = 'rgba(0,0,0,0.20)'; x.fillRect(0, 0, 3, N); x.fillRect(N - 3, 0, 3, N);
  } else if (kind === 'checks') {
    x.fillStyle = 'rgba(255,255,255,0.30)'; x.fillRect(0, 0, N, 20); x.fillRect(0, 64, N, 20); x.fillRect(0, 0, 20, N); x.fillRect(64, 0, 20, N);
    x.fillStyle = 'rgba(0,0,0,0.20)'; [0, 64].forEach((a) => [0, 64].forEach((b) => x.fillRect(a, b, 20, 20)));
    lines(0, 2, 'rgba(0,0,0,0.06)', false); lines(0, 2, 'rgba(0,0,0,0.05)', true);
  } else if (kind === 'stripes') {
    for (let i = 0; i < N; i += 32) { x.fillStyle = 'rgba(255,255,255,0.34)'; x.fillRect(i + 6, 0, 8, N); x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(i + 22, 0, 3, N); }
    lines(0, 2, 'rgba(0,0,0,0.05)', false);
  } else if (kind === 'straw') {
    for (let i = 0; i < N; i += 4) { x.fillStyle = i % 8 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)'; x.fillRect(i, 0, 2, N); }
    for (let i = 0; i < N; i += 8) { x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, i, N, 1); }
  } else { // cloth
    lines(0, 2, 'rgba(0,0,0,0.07)', false); lines(0, 2, 'rgba(255,255,255,0.05)', true);
    for (let i = 0; i < 120; i++) { x.fillStyle = 'rgba(0,0,0,0.05)'; x.fillRect(R() * N, R() * N, 2, 1); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; TEXC.set(key, t); return t;
}
const fabMat = (kind, hex, o = {}) => mat7('#ffffff', Object.assign({ map: fabricTex(kind, hex) }, o));

// ---------- generic grid surface ----------
function gridGeo(nu, nv, fn, center) {
  const W = nu + 1, pos = new Float32Array((nv + 1) * W * 3), uv = new Float32Array((nv + 1) * W * 2);
  for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) { const p = fn(u / nu, v / nv), i = v * W + u; pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; uv[i * 2] = u / nu; uv[i * 2 + 1] = 1 - v / nv; }
  const idx = []; for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = v * W + u, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  let sum = 0; for (let t = 0; t < idx.length; t += 3) {
    const A = idx[t] * 3, B = idx[t + 1] * 3, C = idx[t + 2] * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; sum += nx * (pos[A] - center[0]) + ny * (pos[A + 1] - center[1]) + nz * (pos[A + 2] - center[2]);
  }
  if (sum < 0) for (let t = 0; t < idx.length; t += 3) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
  g.setIndex(idx); g.computeVertexNormals(); return own(g);
}

// ---------- head ----------
const HW = 0.245, HH = 0.27, HD = 0.255;
function headDims(girl) { return girl ? { w: 0.236, h: 0.268, d: 0.25, jaw: 0.4 } : { w: HW, h: HH, d: HD, jaw: 0.33 }; }
function headPt(D, ux, uy, uz, k = 1) { const jw = Math.pow(clamp(-uy, 0, 1), 1.5); return [ux * D.w * (1 - D.jaw * jw) * k, uy * D.h * k, uz * D.d * (1 - 0.1 * jw) * k]; }
function headGeo(D, seg) {
  return gridGeo(seg, Math.round(seg * 0.75), (u, v) => { const th = v * PI, ph = u * TAU; return headPt(D, Math.sin(th) * Math.sin(ph), Math.cos(th), -Math.sin(th) * Math.cos(ph)); }, [0, 0, 0]);
}
const FACE_PH = 0.98, FACE_T0 = PI / 2 - 0.78, FACE_T1 = PI / 2 + 0.80;
function faceDecalGeo(D) {
  return gridGeo(26, 20, (u, v) => { const ph = PI * 1.5 - FACE_PH + u * FACE_PH * 2, th = lerp(FACE_T0, FACE_T1, v); return headPt(D, -Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th), 1.006); }, [0, 0, 0]);
}
const FACEC = new Map();
function faceTexture(def, look, expr, girl, hairC) {
  const key = [expr, def.skin, look.eye, girl, hairC].join('|'); if (FACEC.has(key)) { const t = FACEC.get(key); FACEC.delete(key); FACEC.set(key, t); return t; }
  while (FACEC.size >= 24) { const k0 = FACEC.keys().next().value; FACEC.get(k0).dispose(); FACEC.delete(k0); }
  const W = 512, Hh = 320, c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d');
  const skin = def.skin || '#d9a06b', lid = shadeHex(skin, 0.9), lipC = mixHex(skin, '#c2403a', 0.55), brC = shadeHex(hairC, 0.7) === '#000000' ? '#1a1010' : shadeHex(hairC, 0.65), dark = '#241210';
  const E = { run: { open: 1, pup: 1, brow: -0.16, lift: 0, mouth: 'run' }, blink: { open: 0.02, pup: 1, brow: -0.1, lift: 0, mouth: 'run' }, happy: { open: 0.92, pup: 1.05, brow: 0.12, lift: -4, mouth: 'happy' }, scared: { open: 1.12, pup: 0.5, brow: 0.5, lift: -10, mouth: 'scared' } }[expr] || { open: 1, pup: 1, brow: 0, lift: 0, mouth: 'run' };
  const ex = [W * 0.5 - 108, W * 0.5 + 108], ey = Hh * 0.43, rx = girl ? 40 : 38, ry = (girl ? 37 : 35) * Math.min(1.1, E.open + 0.05);
  // cheeks
  [-1, 1].forEach((s) => { const g = x.createRadialGradient(W / 2 + s * 150, Hh * 0.66, 2, W / 2 + s * 150, Hh * 0.66, 46); g.addColorStop(0, expr === 'happy' ? 'rgba(235,90,90,0.38)' : 'rgba(235,100,100,0.18)'); g.addColorStop(1, 'rgba(235,100,100,0)'); x.fillStyle = g; x.fillRect(0, 0, W, Hh); });
  const eyeC = look.eye || '#2a1608';
  ex.forEach((cx, side) => {
    const dirn = side === 0 ? -1 : 1, cy = ey;
    if (E.open < 0.15) { x.strokeStyle = dark; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - rx, cy + 2); x.quadraticCurveTo(cx, cy + 14, cx + rx, cy + 2); x.stroke(); }
    else {
      x.save(); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, TAU); x.clip();
      const sg = x.createLinearGradient(0, cy - ry, 0, cy + ry); sg.addColorStop(0, '#d9d4cf'); sg.addColorStop(0.25, '#ffffff'); sg.addColorStop(1, '#f1ece8'); x.fillStyle = sg; x.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      const ir = ry * 0.82, ix = cx + dirn * -2, iy = cy + 2, ig = x.createRadialGradient(ix, iy + ir * 0.35, ir * 0.1, ix, iy, ir);
      ig.addColorStop(0, shadeHex(eyeC, 1.9)); ig.addColorStop(0.55, eyeC); ig.addColorStop(1, shadeHex(eyeC, 0.45));
      x.fillStyle = ig; x.beginPath(); x.arc(ix, iy, ir, 0, TAU); x.fill();
      x.fillStyle = '#0c0606'; x.beginPath(); x.arc(ix, iy, ir * 0.46 * E.pup, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.arc(ix - ir * 0.3, iy - ir * 0.36, ir * 0.24, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.arc(ix + ir * 0.34, iy + ir * 0.34, ir * 0.1, 0, TAU); x.fill();
      const sh = x.createLinearGradient(0, cy - ry, 0, cy - ry * 0.2); sh.addColorStop(0, 'rgba(60,30,20,0.55)'); sh.addColorStop(1, 'rgba(60,30,20,0)'); x.fillStyle = sh; x.fillRect(cx - rx, cy - ry, rx * 2, ry);
      if (E.open < 0.97) { x.fillStyle = lid; x.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 * (1 - E.open) + 4); }
      x.restore();
      x.strokeStyle = dark; x.lineWidth = 3; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0.1, PI - 0.1); x.stroke();
      x.lineWidth = girl ? 9 : 7; x.lineCap = 'round'; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, PI + 0.12, TAU - 0.12); x.stroke();
      if (girl) { x.lineWidth = 4; [[-1, -0.1], [0.0, -0.26]].forEach(([a, b]) => { x.beginPath(); x.moveTo(cx + dirn * rx * 0.95, cy - ry * 0.55); x.lineTo(cx + dirn * (rx + 12 + a * 4), cy - ry * 0.9 + b * 30); x.stroke(); }); }
    }
    // brow
    const by = ey - ry - 34 + E.lift, tilt = E.brow * 22 * dirn * -1;
    x.strokeStyle = brC; x.lineWidth = girl ? 8 : 12; x.lineCap = 'round'; x.beginPath();
    x.moveTo(cx - rx * 0.95 * dirn * -1 * -1 - 0, by + tilt * 0.0);
    const inner = [cx - dirn * rx * 1.0, by - E.brow * 14 * -1], outer = [cx + dirn * rx * 1.05, by + E.brow * 4 + (girl ? 2 : 0)];
    x.beginPath(); x.moveTo(inner[0], inner[1] + (E.brow < 0 ? 8 : -E.brow * 10)); x.quadraticCurveTo(cx, by - 12 - E.brow * 6, outer[0], outer[1] + (E.brow < 0 ? -2 : 4)); x.stroke();
  });
  // nose hint
  x.fillStyle = 'rgba(120,50,30,0.22)'; [-1, 1].forEach((s) => { x.beginPath(); x.ellipse(W / 2 + s * 11, Hh * 0.6, 5, 3.5, 0, 0, TAU); x.fill(); });
  // mouth
  const mx = W / 2, my = Hh * (E.mouth === 'scared' ? 0.8 : 0.755);
  const tongue = (cx, cy, rr) => { x.fillStyle = '#e0626f'; x.beginPath(); x.ellipse(cx, cy, rr, rr * 0.55, 0, 0, TAU); x.fill(); };
  if (E.mouth === 'happy') {
    x.save(); x.beginPath(); x.moveTo(mx - 52, my - 8); x.quadraticCurveTo(mx, my + 2, mx + 52, my - 8); x.quadraticCurveTo(mx + 40, my + 52, mx, my + 54); x.quadraticCurveTo(mx - 40, my + 52, mx - 52, my - 8); x.closePath(); x.clip();
    x.fillStyle = '#5a1620'; x.fillRect(mx - 60, my - 12, 120, 70); x.fillStyle = '#fff'; x.fillRect(mx - 60, my - 12, 120, 17); tongue(mx, my + 46, 30); x.restore();
    x.strokeStyle = dark; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); x.moveTo(mx - 52, my - 8); x.quadraticCurveTo(mx, my + 2, mx + 52, my - 8); x.quadraticCurveTo(mx + 40, my + 52, mx, my + 54); x.quadraticCurveTo(mx - 40, my + 52, mx - 52, my - 8); x.closePath(); x.stroke();
  } else if (E.mouth === 'scared') {
    x.save(); x.beginPath(); x.ellipse(mx, my, 27, 36, 0, 0, TAU); x.clip(); x.fillStyle = '#4a1018'; x.fillRect(mx - 30, my - 40, 60, 80); x.fillStyle = '#fff'; x.fillRect(mx - 30, my - 40, 60, 13); tongue(mx, my + 28, 20); x.restore();
    x.strokeStyle = dark; x.lineWidth = 4; x.beginPath(); x.ellipse(mx, my, 27, 36, 0, 0, TAU); x.stroke();
    x.fillStyle = 'rgba(120,200,255,0.9)'; x.strokeStyle = 'rgba(40,110,170,0.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(W * 0.84, 56); x.quadraticCurveTo(W * 0.84 + 17, 92, W * 0.84, 100); x.quadraticCurveTo(W * 0.84 - 17, 92, W * 0.84, 56); x.fill(); x.stroke();
  } else {
    x.save(); x.beginPath(); x.moveTo(mx - 38, my - 4); x.quadraticCurveTo(mx, my + 6, mx + 38, my - 4); x.quadraticCurveTo(mx + 28, my + 30, mx, my + 31); x.quadraticCurveTo(mx - 28, my + 30, mx - 38, my - 4); x.closePath(); x.clip();
    x.fillStyle = '#5a1620'; x.fillRect(mx - 50, my - 8, 100, 50); x.fillStyle = '#fff'; x.fillRect(mx - 50, my - 8, 100, 11); tongue(mx, my + 28, 20); x.restore();
    x.strokeStyle = dark; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); x.moveTo(mx - 38, my - 4); x.quadraticCurveTo(mx, my + 6, mx + 38, my - 4); x.quadraticCurveTo(mx + 28, my + 30, mx, my + 31); x.quadraticCurveTo(mx - 28, my + 30, mx - 38, my - 4); x.closePath(); x.stroke();
  }
  if (girl) { x.fillStyle = lipC; x.globalAlpha = 0.55; x.fillRect(mx - 30, my - 9, 60, 6); x.globalAlpha = 1; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; FACEC.set(key, t); return t;
}

// ---------- hair ----------
function hairSurf(D, th, ph, lift) { return V3(Math.sin(th) * Math.sin(ph) * (D.w + lift), Math.cos(th) * (D.h + lift), -Math.sin(th) * Math.cos(ph) * (D.d + lift)); }
const hairLine = (ph) => lerp(1.0, 2.0, sstep(0.2, 2.6, Math.abs(((ph + PI) % TAU) - PI)) ) ; // polar angle where the scalp ends
function buildHair(style, hairC, D, seedKey, hasCap) {
  const R = rng(hashStr(seedKey + style)), main = [], tail = [], mc = new THREE.Color(hairC);
  const shadeC = (f) => '#' + mc.clone().multiplyScalar(f).getHexString();
  const dome = (lift, thF, col) => {
    const g = gridGeo(28, 12, (u, v) => { const ph = u * TAU, th = v * thF(ph); return hairSurf(D, th, ph, lift).toArray(); }, [0, 0, 0]); return colorize(g, col);
  };
  const strand = (th0, ph0, th1, ph1, lift0, lift1, r0, r1, col, drop = 0, steps = 5) => {
    const pts = []; for (let k = 0; k <= steps; k++) { const t = k / steps; pts.push(hairSurf(D, lerp(th0, th1, t), lerp(ph0, ph1, t), lerp(lift0, lift1, Math.sin(t * PI * 0.5)))); }
    if (drop > 0) { const e = pts[pts.length - 1].clone(); for (let k = 1; k <= 3; k++) { const q = e.clone(); q.y -= drop * k / 3; q.z += 0.03 * k + Math.sin(k + ph0 * 3) * 0.012; q.x += Math.sin(ph0) * 0.02 * k + Math.sin(k * 2 + ph0 * 5) * 0.012; pts.push(q); } }
    return colorize(strandGeo(pts, r0, r1, 4, pts.length + 1), col);
  };
  const frontCut = (ph) => lerp(0.8, 1.95, sstep(0.4, 1.9, Math.abs(((ph + PI) % TAU) - PI)));
  if (style === 'afro') {
    main.push(dome(0.035, () => 1.95, shadeC(0.9)));
    for (let i = 0; i < 140; i++) {
      const th = Math.acos(1 - R() * 1.85), ph = R() * TAU, lim = frontCut(ph); if (th > lim + 0.15) continue;
      const rr = 0.05 + R() * 0.045, p = hairSurf(D, th, ph, 0.06 + R() * 0.045);
      main.push(xf(SPH(rr, 7, 5), { p: [p.x, p.y, p.z], c: shadeC(0.75 + R() * 0.5) }));
    }
  } else if (style !== 'bald') {
    const lift = style === 'short' ? 0.022 : 0.026;
    main.push(dome(lift, (ph) => frontCut(ph) + (style === 'short' ? 0.0 : 0.05), shadeC(0.88)));
    const n = style === 'short' ? 70 : 90;
    for (let i = 0; i < n; i++) {
      const ph = R() * TAU, front = Math.abs(((ph + PI) % TAU) - PI) < 0.9, th0 = 0.05 + R() * 0.5, lim = frontCut(ph) + 0.03;
      let ph1 = ph + (R() - 0.5) * 0.3; if (front) ph1 = ph * 0.6 + 0.35 * (R() < 0.5 ? 1 : 1); // sweep to the side
      main.push(strand(th0, ph, lim - (front ? 0.08 : 0), ph1, 0.04, 0.05 + R() * 0.02, 0.016, 0.005, shadeC(0.7 + R() * 0.6), 0, 4));
    }
    if (style === 'short') for (let i = 0; i < 9; i++) { const ph = (i - 4) * 0.2 + 0.08, th0 = 0.28; main.push(strand(th0, ph, 1.05, ph + 0.35, 0.05, 0.075, 0.02, 0.004, shadeC(0.85 + R() * 0.4), 0, 4)); }
    if (style === 'long') {
      for (let i = 0; i < 70; i++) {
        let ph = PI + (R() * 2 - 1) * 2.35 + (R() < 0.15 ? 0.0 : 0); const th0 = 0.8 + R() * 0.7, thE = 1.95 + R() * 0.25;
        tail.push(strand(th0, ph, thE, ph, 0.05, 0.07, 0.02, 0.006, shadeC(0.7 + R() * 0.6), 0.32 + R() * 0.3, 5));
      }
    } else if (style === 'ponytail') {
      const tie = V3(0, 0.1, D.d + 0.045);
      for (let i = 0; i < 26; i++) { const ox = (R() - 0.5) * 0.07, oy = (R() - 0.5) * 0.05, L = 0.34 + R() * 0.16; const pts = [V3(ox * 0.5, tie.y + oy * 0.5, tie.z - 0.02), V3(ox, tie.y - 0.05 + oy, tie.z + 0.05), V3(ox * 1.5, tie.y - 0.17 + oy, tie.z + 0.1), V3(ox * 1.6 + (R() - 0.5) * 0.04, tie.y - L, tie.z + 0.08)]; tail.push(colorize(strandGeo(pts, 0.024, 0.006, 4, 6), shadeC(0.7 + R() * 0.6))); }
      tail.push(xf(TORG(0.045, 0.014, 6, 12), { p: [0, tie.y + 0.0, tie.z + 0.005], r: [PI / 2 + 0.5, 0, 0], c: '#e85d9a' }));
      for (let i = 0; i < 24; i++) { const ph = PI + (R() - 0.5) * 2.0, th0 = 0.3 + R() * 0.4; main.push(strand(th0, ph, 1.15, PI + (R() - 0.5) * 0.4, 0.04, 0.07, 0.016, 0.01, shadeC(0.7 + R() * 0.6), 0, 4)); }
    } else if (style === 'braid') {
      let y = -0.05, z = D.d + 0.02;
      for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, rr = lerp(0.04, 0.026, i / 16); tail.push(xf(SPH(rr, 7, 5), { p: [s * 0.016, y, z + i * 0.012], r: [0, 0, s * 0.5], s: [1.2, 1.25, 1], c: shadeC(0.8 + (i % 3) * 0.12) })); y -= 0.044; }
      tail.push(xf(SPH(0.034, 7, 5), { p: [0, y - 0.01, z + 0.2], c: '#e85d9a' }));
    }
  }
  return { main: mergeG(main), tail: tail.length ? mergeG(tail) : null, pivot: style === 'ponytail' ? [0, 0.1, D.d + 0.045] : style === 'braid' ? [0, -0.05, D.d + 0.03] : [0, -0.12, D.d * 0.5] };
}

// ---------- body shape ----------
const HSCALE = { short: 0.88, normal: 1, tall: 1.12 };
function bodyParams(look) {
  const P = { tw: 1, dep: 1, waistW: 1, waistD: 1, chestW: 1, chestD: 1, shW: 1, hipW: 1, belly: 0, bust: 0, arm: 1, leg: 1, muscle: 0 };
  const b = look.build;
  if (b === 'thin') Object.assign(P, { tw: 0.86, dep: 0.86, arm: 0.84, leg: 0.84 });
  else if (b === 'fat') Object.assign(P, { tw: 1.12, dep: 1.3, waistW: 1.22, waistD: 1.2, hipW: 1.1, chestD: 1.1, arm: 1.4, leg: 1.38 });
  else if (b === 'belly') Object.assign(P, { waistW: 1.1, waistD: 1.5, belly: 0.06, arm: 1.05, leg: 1.1, hipW: 1.05 });
  else if (b === 'muscle') Object.assign(P, { shW: 1.2, chestW: 1.22, chestD: 1.14, waistW: 0.9, waistD: 0.95, arm: 1.5, leg: 1.2, muscle: 1 });
  if (look.gender === 'g') { P.shW *= 0.86; P.chestW *= 0.92; P.waistW *= 0.84; P.hipW *= 1.12; P.arm *= 0.84; P.leg *= 0.94; P.bust = 0.02; }
  return P;
}
function torsoKeys(P) {
  const k = (y, rx, rz, cz) => [y, rx, rz, cz || 0];
  return [
    k(0.78, 0.165 * P.hipW * P.tw, 0.118 * P.dep), k(0.9, 0.19 * P.hipW * P.tw, 0.126 * P.dep, -P.belly * 0.15),
    k(1.02, 0.172 * P.waistW * P.tw, 0.118 * P.waistD * P.dep, -P.belly), k(1.13, 0.16 * P.waistW * P.tw, 0.112 * P.waistD * P.dep, -P.belly * 0.9),
    k(1.27, 0.178 * P.chestW * P.tw, 0.12 * P.chestD * P.dep, -P.belly * 0.3 - P.bust), k(1.38, 0.198 * P.chestW * P.tw, 0.126 * P.chestD * P.dep, -P.bust * 1.4),
    k(1.47, 0.205 * P.shW * P.tw, 0.108 * P.dep), k(1.535, 0.115, 0.088), k(1.58, 0.064, 0.062), k(1.72, 0.06, 0.06),
  ];
}
function armKeys(P) { const a = P.arm, m = P.muscle * 0.014; return [[0, 0.064 * a], [0.12, 0.062 * a + m], [0.2, 0.054 * a + m * 0.8], [0.3, 0.045 * a], [0.38, 0.05 * a + m * 0.3], [0.5, 0.04 * a], [0.57, 0.034 * a]]; }
function legKeys(P) { const l = P.leg; return [[0, 0.1 * l], [0.1, 0.1 * l], [0.26, 0.078 * l], [0.45, 0.06 * l], [0.53, 0.066 * l], [0.68, 0.048 * l], [0.81, 0.04 * l]]; }
const ARM_L1 = 0.3, ARM_L2 = 0.27, LEG_L1 = 0.45, LEG_L2 = 0.36;

// ---------- feet / shoes ----------
function footGeo(type, shoeC, skinC) {
  const dark = shadeHex(shoeC, 0.62), light = shadeHex(shoeC, 1.25), sole = type === 'sneaker' ? '#f4f1ea' : (type === 'boot' ? shadeHex(shoeC, 0.45) : shadeHex(shoeC, 0.5)), L = [];
  const S = (r, p, s, c, rot) => xf(SPH(r, 14, 10), { p, s, c, r: rot });
  if (type === 'sneaker') {
    L.push(S(1, [0, -0.074, -0.05], [0.092, 0.02, 0.2], sole), S(1, [0, -0.03, -0.045], [0.083, 0.058, 0.17], shoeC), S(1, [0, -0.038, -0.145], [0.08, 0.05, 0.075], light), S(1, [0, -0.025, 0.045], [0.075, 0.06, 0.06], dark));
    L.push(xf(TORG(0.058, 0.014, 6, 14), { p: [0, 0.0, 0.0], r: [PI / 2, 0, 0], c: dark }));
    for (let i = 0; i < 3; i++) L.push(xf(BOXG(0.07, 0.01, 0.013), { p: [0, 0.018 - i * 0.003, -0.05 - i * 0.035], r: [0.45, 0, 0], c: '#ffffff' }));
    L.push(xf(BOXG(0.006, 0.02, 0.09), { p: [0.085, -0.04, -0.03], c: '#ffffff' }), xf(BOXG(0.006, 0.02, 0.09), { p: [-0.085, -0.04, -0.03], c: '#ffffff' }));
  } else if (type === 'boot') {
    L.push(S(1, [0, -0.074, -0.04], [0.095, 0.022, 0.2], sole), S(1, [0, -0.03, -0.05], [0.086, 0.06, 0.18], shoeC), S(1, [0, -0.036, -0.145], [0.082, 0.05, 0.07], shadeHex(shoeC, 1.12)));
    L.push(xf(CYLG(0.068, 0.075, 0.2, 14), { p: [0, 0.07, 0.005], c: shoeC }), xf(TORG(0.07, 0.012, 6, 14), { p: [0, 0.17, 0.005], r: [PI / 2, 0, 0], c: dark }));
    L.push(xf(BOXG(0.07, 0.03, 0.06), { p: [0, -0.07, 0.065], c: sole }));
    for (let i = 0; i < 4; i++) L.push(xf(BOXG(0.04, 0.006, 0.006), { p: [0, 0.14 - i * 0.04, -0.062], c: '#e6d3a0' }));
  } else if (type === 'slipper') {
    L.push(S(1, [0, -0.08, -0.03], [0.09, 0.012, 0.215], shoeC), S(1, [0, -0.055, -0.115], [0.078, 0.036, 0.1], light), S(1, [0, -0.07, -0.2], [0.04, 0.03, 0.05], light, [0.0, 0, 0]));
    L.push(xf(CAPS(0.011, 0.14), { p: [0.07, -0.075, 0.07], r: [PI / 2, 0, 0], c: dark }), xf(CAPS(0.011, 0.14), { p: [-0.07, -0.075, 0.07], r: [PI / 2, 0, 0], c: dark }));
    L.push(S(1, [0, -0.045, 0.03], [0.07, 0.04, 0.09], skinC), S(1, [0, -0.03, -0.07], [0.068, 0.04, 0.12], skinC));
  } else { // sandal
    L.push(S(1, [0, -0.08, -0.03], [0.09, 0.014, 0.215], sole), S(1, [0, -0.062, -0.03], [0.085, 0.02, 0.205], shoeC));
    L.push(S(1, [0, -0.045, 0.03], [0.065, 0.04, 0.09], skinC), S(1, [0, -0.034, -0.075], [0.07, 0.034, 0.13], skinC));
    for (let i = 0; i < 5; i++) L.push(S(0.017 - i * 0.0012, [0.04 - i * 0.02, -0.04, -0.2 + Math.abs(i - 2) * 0.01], [1, 0.9, 1.2], skinC));
    [-0.03, -0.11].forEach((z) => L.push(xf(TORG(0.07, 0.009, 5, 14, PI), { p: [0, -0.052, z], r: [0, PI / 2, 0], s: [1, 1, 1.2], c: shadeHex(shoeC, 0.85) })));
    L.push(xf(TORG(0.06, 0.009, 5, 12, PI), { p: [0, -0.06, 0.07], r: [0, PI / 2, 0], c: shadeHex(shoeC, 0.85) }));
  }
  return mergeG(L);
}

// ---------- hands ----------
function capBetween(a, b, r) {
  const d = b.clone().sub(a), len = d.length(), g = CAPS(r, Math.max(0.001, len - 2 * r), 3, 6), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V3(1, 1, 1))); return g;
}
function handGeo(s, skinC, fist) {
  const L = [xf(SPH(1, 10, 8), { p: [0, -0.045, 0], s: [0.02, 0.05, 0.036] })];
  const zs = [-0.024, -0.008, 0.008, 0.024], lens = [0.036, 0.042, 0.04, 0.032];
  zs.forEach((z, i) => {
    let p = V3(0, -0.085, z); const c1 = fist ? 1.2 : 0.38 + i * 0.04, c2 = fist ? 1.9 : 0.95 + i * 0.05;
    [[c1, lens[i] * 0.55], [c2, lens[i] * 0.45]].forEach(([c, ln]) => { const dir = V3(-s * Math.sin(c), -Math.cos(c), 0), e = p.clone().add(dir.multiplyScalar(ln)); L.push(capBetween(p, e, 0.0105 - i * 0.0004)); p = e; });
  });
  let p = V3(-s * 0.004, -0.04, -0.03);
  [[V3(-s * 0.012, -0.5, -0.8), 0.03], [V3(-s * 0.1, -0.6, -0.6), 0.026]].forEach(([d, ln]) => { const e = p.clone().add(d.clone().normalize().multiplyScalar(ln)); L.push(capBetween(p, e, 0.0115)); p = e; });
  const g = mergeG(L); return g;
}

// ---------- head covers and hats (head radius about 0.25, top at y 0.26) ----------
const TOP = 0.27;
function lathe(profile, seg = 24) { const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg); g.computeVertexNormals(); return own(g); }
function meshOf(geo, mat, ow, parent) { const m = new THREE.Mesh(geo, mat); parent.add(m); if (ow) m.add(new THREE.Mesh(geo, outMat(ow))); return m; }
export function buildCover(kind, cc, hr = 1) {
  const g = new THREE.Group(), cl = fabMat('cloth', cc, { side: THREE.DoubleSide });
  if (kind === 'cap') {
    const R = 0.272 * hr;
    const dome = gridGeo(28, 12, (u, v) => { const ph = u * TAU, th = v * 1.5; return [Math.sin(th) * Math.sin(ph) * R * 0.99, Math.cos(th) * R * 1.0 + 0.012, -Math.sin(th) * Math.cos(ph) * R * 1.02]; }, [0, 0, 0]);
    meshOf(dome, mat7('#ffffff', { map: fabricTex('cloth', cc), side: THREE.DoubleSide }), 0.007, g);
    const seams = []; for (let i = 0; i < 6; i++) { const ph = (i / 6) * TAU, pts = []; for (let k = 0; k <= 7; k++) { const th = (k / 7) * 1.45; pts.push(V3(Math.sin(th) * Math.sin(ph) * R * 1.006, Math.cos(th) * R * 1.012 + 0.012, -Math.sin(th) * Math.cos(ph) * R * 1.026)); } seams.push(strandGeo(pts, 0.0045, 0.0045, 4, 7)); }
    const sm = mergeG(seams); meshOf(sm, mat7(shadeHex(cc, 0.7)), 0, g);
    const vis = new THREE.Shape(); vis.moveTo(-0.17, 0); vis.quadraticCurveTo(-0.2, -0.17, 0, -0.2); vis.quadraticCurveTo(0.2, -0.17, 0.17, 0); vis.lineTo(-0.17, 0);
    const vg = new THREE.ExtrudeGeometry(vis, { depth: 0.014, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 8 }); own(vg);
    const v = meshOf(vg, mat7(shadeHex(cc, 0.85)), 0.006, g); v.rotation.x = PI / 2 - 0.3; v.position.set(0, 0.078 * hr, -R * 0.94); v.rotation.order = 'YXZ';
    const btn = meshOf(xf(SPH(0.02, 8, 6), {}), mat7(shadeHex(cc, 0.8)), 0, g); btn.position.set(0, R + 0.014, 0);
  } else if (kind === 'turban') {
    const wraps = [];
    for (let i = 0; i < 7; i++) { const y = 0.1 + i * 0.03, rr = (0.248 - Math.abs(i - 1.5) * 0.006) * hr + 0.035, t = xf(TORG(rr, 0.044, 8, 26), { p: [0, y, 0.0], r: [PI / 2 + (i % 2 ? 0.2 : -0.2), 0, (i % 3 - 1) * 0.12], s: [1, 1.04, 1] }); wraps.push(t); }
    wraps.push(xf(SPH(0.235 * hr, 20, 10, 0, TAU, 0, PI * 0.5), { p: [0, 0.2, 0], s: [1, 0.85, 1] }));
    const fk = [V3(-0.02, 0.17, -0.26 * hr), V3(0.04, 0.26, -0.27 * hr), V3(0.08, 0.2, -0.25 * hr)]; wraps.push(strandGeo(fk, 0.05, 0.03, 6, 8));
    const wg = mergeG(wraps); meshOf(wg, mat7('#ffffff', { map: fabricTex('linen', cc), side: THREE.DoubleSide }), 0.007, g);
    g.userData.hr = 1.0;
  } else if (kind === 'tarha') {
    const gapAt = (y) => lerp(0, 1.12, sstep(0.14, -0.06, y)) * (1 - sstep(-0.2, -0.36, y)) + 0.0 + 0.42 * sstep(-0.2, -0.36, y) * (1 - sstep(-0.38, -0.52, y));
    const Ys = []; for (let i = 0; i < 26; i++) Ys.push(lerp(0.3, -0.62, i / 25));
    const rings = Ys.map((y) => { const hh = Math.max(0, 1 - Math.pow(y / 0.29, 2)); const headR = Math.sqrt(Math.max(0.0004, hh)) * 0.268 * hr + 0.012; const sh = sstep(-0.2, -0.55, y); return { y, rx: lerp(Math.max(headR, 0.03), 0.3, sh) + (y < -0.1 ? 0.01 : 0), rz: lerp(Math.max(headR * 0.96, 0.03), 0.2, sh) + (y < -0.1 ? 0.01 : 0), cz: lerp(0.0, 0.03, sh) }; });
    const geo = loftGeo(rings, 26, { arange: (y) => { const gp = gapAt(y); return [gp, TAU - gp]; }, fold: (a, y) => 0.012 * Math.sin(a * 6 + y * 8) * sstep(0.0, -0.4, y) + 0.004 * Math.sin(a * 11) });
    meshOf(geo, mat7('#ffffff', { map: fabricTex('cloth', cc), side: THREE.DoubleSide }), 0.006, g);
    const fr = strandGeo([V3(-0.2, 0.0, -0.17), V3(-0.19, 0.12, -0.21), V3(0, 0.215, -0.235 * hr), V3(0.19, 0.12, -0.21), V3(0.2, 0.0, -0.17)], 0.012, 0.012, 5, 10); meshOf(fr, mat7(shadeHex(cc, 0.8)), 0, g);
    g.userData.hr = 1.0;
  }
  return g;
}
export function buildHat(kind, hr = 1, col) {
  const g = new THREE.Group(), cc = col;
  if (kind === 'party') {
    const cones = [], cols = ['#e85d9a', '#ffd23f', '#2f9e8f']; const bands = 3;
    for (let i = 0; i < bands; i++) { const y0 = i / bands, y1 = (i + 1) / bands, r0 = 0.17 * (1 - y0), r1 = 0.17 * (1 - y1); cones.push(xf(CYLG(r1 + 0.001, r0, 0.36 / bands, 18), { p: [0, TOP + (y0 + y1) * 0.18, 0], c: cols[i] })); }
    for (let i = 0; i < 16; i++) cones.push(xf(SPH(0.03, 6, 5), { p: [Math.sin(i * 2.4) * 0.03, TOP + 0.37 + Math.cos(i * 1.7) * 0.03, Math.cos(i * 2.4) * 0.03], c: '#ffffff' }));
    const gg = mergeG(cones); const m = meshOf(gg, mat7('#ffffff', { vc: true }), 0.006, g); m.scale.setScalar(hr);
  } else if (kind === 'fez') {
    const f = lathe([[0.001, 0.0], [0.14, 0.0], [0.16, 0.02], [0.135, 0.19], [0.12, 0.215], [0.001, 0.22]], 22), m = meshOf(f, fabMat('cloth', '#b3171a'), 0.006, g); m.position.y = TOP - 0.05; m.scale.setScalar(hr);
    const rim = meshOf(xf(TORG(0.155, 0.012, 6, 22), { r: [PI / 2, 0, 0] }), mat7('#2a1a12'), 0, g); rim.position.y = TOP - 0.035;
    const tas = [V3(0.0, TOP + 0.175, 0), V3(0.09, TOP + 0.19, 0.02), V3(0.16, TOP + 0.12, 0.03), V3(0.17, TOP + 0.02, 0.03)]; meshOf(strandGeo(tas, 0.007, 0.006, 4, 8), mat7('#1a1a1a'), 0, g);
    const tb = meshOf(xf(CAPS(0.014, 0.05), { p: [0, 0, 0] }), mat7('#1a1a1a'), 0, g); tb.position.set(0.17, TOP - 0.03, 0.03);
  } else if (kind === 'helmet') {
    const d = gridGeo(26, 12, (u, v) => { const ph = u * TAU, th = v * 1.55, R = 0.285 * hr; return [Math.sin(th) * Math.sin(ph) * R, Math.cos(th) * R * 0.95, -Math.sin(th) * Math.cos(ph) * R]; }, [0, 0, 0]);
    const m = meshOf(d, mat7('#f2c200'), 0.007, g); m.position.y = 0.02;
    const br = new THREE.Shape(); br.moveTo(-0.2, 0); br.quadraticCurveTo(-0.22, -0.2, 0, -0.23); br.quadraticCurveTo(0.22, -0.2, 0.2, 0);
    const bg = new THREE.ExtrudeGeometry(br, { depth: 0.014, bevelEnabled: false }); own(bg); const b = meshOf(bg, mat7('#d9a800'), 0.006, g); b.rotation.x = PI / 2 - 0.12; b.position.set(0, 0.07, -0.2);
    meshOf(xf(BOXG(0.05, 0.05, 0.36), { p: [0, 0.3 * hr, 0] }), mat7('#e04a1a'), 0.004, g);
    meshOf(xf(CYLG(0.05, 0.055, 0.04, 12), { p: [0, 0.15, -0.28 * hr], r: [PI / 2, 0, 0] }), mat7('#fff6b0', { emissive: '#aa8800' }), 0, g);
  } else if (kind === 'cowboy') {
    const prof = [[0.001, 0.2], [0.1, 0.205], [0.15, 0.17], [0.17, 0.08], [0.175, 0.0], [0.26, -0.012], [0.36, -0.005], [0.43, 0.035], [0.45, 0.065], [0.445, 0.058], [0.36, -0.018], [0.26, -0.026], [0.175, -0.014]];
    const lg = lathe(prof, 26), m = meshOf(lg, mat7('#9a6a35', { side: THREE.DoubleSide }), 0.006, g); m.position.y = TOP - 0.06; m.scale.set(hr, 1, hr);
    const bd = meshOf(xf(TORG(0.172, 0.014, 6, 24), { r: [PI / 2, 0, 0] }), mat7('#3a2410'), 0, g); bd.position.y = TOP - 0.01; bd.scale.set(hr, 1, hr);
  } else if (kind === 'straw') {
    const prof = [[0.001, 0.19], [0.12, 0.2], [0.17, 0.16], [0.19, 0.0], [0.3, -0.01], [0.42, 0.005], [0.45, 0.02], [0.44, 0.012], [0.3, -0.03], [0.19, -0.02]];
    const lg = lathe(prof, 28), m = meshOf(lg, mat7('#ffffff', { map: fabricTex('straw', '#e0bd62'), side: THREE.DoubleSide }), 0.006, g); m.position.y = TOP - 0.08; m.scale.set(hr, 1, hr);
    const bd = meshOf(xf(TORG(0.19, 0.016, 6, 24), { r: [PI / 2, 0, 0] }), mat7('#b3171a'), 0, g); bd.position.y = TOP - 0.065; bd.scale.set(hr, 1, hr);
  } else if (kind === 'crown') {
    const parts = [xf(CYLG(0.19, 0.185, 0.1, 24), { p: [0, 0.0, 0], c: '#ffc400' })];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; parts.push(xf(new THREE.ConeGeometry(0.04, 0.15, 6), { p: [Math.sin(a) * 0.18, 0.12, Math.cos(a) * 0.18], c: '#ffd84a' }), xf(SPH(0.026, 8, 6), { p: [Math.sin(a) * 0.18, 0.2, Math.cos(a) * 0.18], c: ['#e63946', '#2a9d8f', '#3b6fd6'][i % 3] })); }
    parts.push(xf(TORG(0.188, 0.014, 6, 24), { p: [0, -0.04, 0], r: [PI / 2, 0, 0], c: '#e0a800' }));
    for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; parts.push(xf(SPH(0.02, 8, 6), { p: [Math.sin(a) * 0.19, 0.0, Math.cos(a) * 0.19], c: ['#3b6fd6', '#e63946', '#2a9d8f'][i % 3] })); }
    const m = meshOf(mergeG(parts), mat7('#ffffff', { vc: true, emissive: '#3a2a00' }), 0.005, g); m.position.y = TOP + 0.0; m.scale.set(hr, 1, hr);
  }
  return g;
}

// ---------- the character ----------
export function buildV7(def, H) {
  const look = def.look, girl = look.gender === 'g', P = bodyParams(look), skin = def.skin || '#d9a06b', hairC = def.hairColor || '#2a1a12';
  const OUT = H && H.outline ? H.outline() : true, low = !!(H && H.low && H.low()), SEG = low ? 16 : 24;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(HSCALE[look.height] || 1);
  const lower = new THREE.Group(), upper = new THREE.Group(), ub = new THREE.Group(); upper.position.y = 0.95; ub.position.y = -0.95; body.add(lower, upper); upper.add(ub);
  const rig = { root, body, upper, lower, def, k7: true, skirts: [], tails: [], ph: 0, t: 0, cur: {}, faceTex: {} };
  const keys = torsoKeys(P), prof = (y) => { const v = curveAt(keys, y); return { rx: v[0], rz: v[1], cz: v[2] }; };
  const ringsFor = (y0, y1, n, off = 0) => { const r = []; for (let i = 0; i < n; i++) { const y = lerp(y0, y1, i / (n - 1)), p = prof(y); r.push({ y, rx: p.rx + off, rz: p.rz + off, cz: p.cz }); } return r; };
  const put = (parent, geo, mat, ow) => { const m = new THREE.Mesh(geo, mat); parent.add(m); if (OUT && ow) m.add(new THREE.Mesh(geo, outMat(ow))); return m; };
  const skinMat = mat7(skin), outfit = look.outfit, top = look.top, bot = look.bottom;
  const fabT = look.fabric, fabB = look.pfab === 'jeans' ? 'denim' : look.pfab;
  const mTop = (o) => fabMat(fabT, top, o), mBot = (o) => fabMat(fabB, bot, o), D2 = { side: THREE.DoubleSide };
  const frontZ = (y, off) => { const p = prof(y); return p.cz - p.rz - off; };

  // ---- torso + neck (skin) ----
  put(ub, loftGeo(ringsFor(0.78, 1.72, 30), SEG + 6, { tile: 0.2 }), skinMat, 0);
  // ---- limbs ----
  const makeLimb = (parent, pos, L1, L2) => { const grp = new THREE.Group(); grp.position.set(pos[0], pos[1], pos[2]); parent.add(grp); const b0 = new THREE.Bone(), b1 = new THREE.Bone(); b1.position.y = -L1; b0.add(b1); grp.add(b0); return { grp, b0, b1, L1, L2, skel: null }; };
  const skinned = (limb, geo, mat, ow) => {
    root.updateMatrixWorld(true); limb.skel = limb.skel || new THREE.Skeleton([limb.b0, limb.b1]);
    const mk = (mt) => { const m = new THREE.SkinnedMesh(geo, mt); m.frustumCulled = false; limb.grp.add(m); m.updateMatrixWorld(true); m.bind(limb.skel); return m; };
    const m = mk(mat); if (OUT && ow) mk(outMat(ow)); return m;
  };
  const sx = prof(1.46).rx * 0.93 + 0.01, hx = Math.max(0.085, prof(0.9).rx * 0.5);
  const arms = [-1, 1].map((s) => makeLimb(ub, [s * sx, 1.445, 0], ARM_L1, ARM_L2));
  const legs = [-1, 1].map((s) => makeLimb(lower, [s * hx, 0.9, 0], LEG_L1, LEG_L2));
  rig.arms = arms; rig.legs = legs;
  const aK = armKeys(P), lK = legKeys(P);
  const tubeRings = (K, d0, d1, n, off, flareFn, capLen) => {
    const r = []; if (d0 <= 0 && capLen) { r.push({ y: capLen, rx: curveAt(K, 0)[0] * 0.5 + off * 0.5, rz: curveAt(K, 0)[0] * 0.5 + off * 0.5 }); r.push({ y: capLen * 0.35, rx: curveAt(K, 0)[0] * 0.9 + off, rz: curveAt(K, 0)[0] * 0.9 + off }); }
    for (let i = 0; i < n; i++) { const d = lerp(Math.max(0, d0), d1, i / (n - 1)), rr = curveAt(K, d)[0] + off + (flareFn ? flareFn(d) : 0); r.push({ y: -d, rx: rr, rz: rr }); } return r;
  };
  const skFn = (L1) => (y) => sstep(L1 - 0.06, L1 + 0.06, -y);
  // skin tubes
  arms.forEach((a, i) => skinned(a, loftGeo(tubeRings(aK, 0, ARM_L1 + ARM_L2 + 0.01, 18, 0, null, 0.035), 12, { sk: skFn(ARM_L1), tile: 0.2 }), skinMat, 0.007));
  legs.forEach((l) => skinned(l, loftGeo(tubeRings(lK, 0, LEG_L1 + LEG_L2 + 0.01, 22, 0, null, 0.03), 14, { sk: skFn(LEG_L1), tile: 0.2 }), skinMat, 0.008));
  // hands
  const handG = [handGeo(-1, skin, true), handGeo(1, skin, true)];
  arms.forEach((a, i) => { const h = put(a.b1, handG[i], skinMat, 0.004); h.position.y = -ARM_L2 - 0.005; });
  // shoes
  const sType = look.shoeType || 'sneaker', fg = [footGeo(sType, look.shoe, skin), footGeo(sType, look.shoe, skin)];
  legs.forEach((l, i) => { const f = put(l.b1, fg[i], mat7('#ffffff', { vc: true }), 0.007); f.position.y = -LEG_L2; });

  // ---- clothes helpers ----
  const garment = (y0, y1, off, mat, o = {}) => {
    const n = o.n || 14; return put(ub, loftGeo(ringsFor(y0, y1, n, off), SEG + 6, Object.assign({ tile: 0.1 }, o)), mat, o.ow === undefined ? 0.008 : o.ow);
  };
  const foldWaist = (amp) => (a, y) => amp * Math.sin(y * 95) * Math.exp(-Math.pow((y - 1.08) / 0.14, 2)) * sstep(-0.2, 0.7, Math.cos(a));
  const sleeve = (limb, s, len, off, mat, flare = 0, stripe) => {
    const wr = (d) => 0.0042 * Math.sin(d * 78) * Math.exp(-Math.pow((d - ARM_L1) / 0.085, 2));
    const rings = tubeRings(aK, 0, len, Math.max(8, Math.round(len * 40)), off, (d) => flare * sstep(0.08, len, d) * (1 - 0.5 * sstep(len - 0.1, len, d)), 0.042);
    const opt = { sk: skFn(ARM_L1), tile: 0.1, fold: (a, y) => wr(-y) * (0.5 + 0.5 * Math.cos(a - PI)) };
    if (stripe) { opt.a0 = s * PI / 2 - 0.2 - (s > 0 ? 0 : 0); opt.a1 = s * PI / 2 + 0.2; if (s < 0) { opt.a0 = -PI / 2 - 0.2; opt.a1 = -PI / 2 + 0.2; } }
    return skinned(limb, loftGeo(rings, 16, opt), mat, stripe ? 0 : 0.008);
  };
  const cuff = (limb, d, off, mat) => skinned(limb, loftGeo(tubeRings(aK, d - 0.03, d + 0.01, 3, off, null, 0), 16, { sk: skFn(ARM_L1), tile: 0.1 }), mat, 0.005);
  const legTube = (limb, s, len, off, mat, flare = 0, stripe) => {
    const wr = (d) => 0.005 * Math.sin(d * 70) * Math.exp(-Math.pow((d - LEG_L1) / 0.1, 2));
    const rings = tubeRings(lK, 0, len, Math.round(len * 30), off, (d) => flare * sstep(0.1, len, d), 0.032);
    const opt = { sk: skFn(LEG_L1), tile: 0.1, fold: (a, y) => wr(-y) * (0.5 + 0.5 * Math.cos(a)) };
    if (stripe) { opt.a0 = s * PI / 2 - 0.22; opt.a1 = s * PI / 2 + 0.22; if (s < 0) { opt.a0 = -PI / 2 - 0.22; opt.a1 = -PI / 2 + 0.22; } }
    return skinned(limb, loftGeo(rings, 16, opt), mat, stripe ? 0 : 0.009);
  };
  const buttons = (y0, y1, n, off, col, r = 0.0095) => { const L = []; for (let i = 0; i < n; i++) { const y = lerp(y0, y1, n === 1 ? 0 : i / (n - 1)); L.push(xf(SPH(r, 7, 5), { p: [0, y, frontZ(y, off) - 0.002], s: [1, 1, 0.55] })); } put(ub, mergeG(L), mat7(col), 0); };
  const pocket = (x, y, w, h, off, mat, flap) => {
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, h / 2); sh.lineTo(w / 2, h / 2); sh.lineTo(w / 2, -h / 2 + 0.012); sh.lineTo(0, -h / 2 - 0.008); sh.lineTo(-w / 2, -h / 2 + 0.012); sh.lineTo(-w / 2, h / 2);
    const g = own(new THREE.ShapeGeometry(sh)); const m = put(ub, g, mat, 0); m.rotation.y = PI; m.position.set(x, y, frontZ(y, off) - 0.004);
    if (flap) { const f = put(ub, xf(BOXG(w + 0.006, 0.02, 0.008), {}), mat7(shadeHex(top, 0.8)), 0); f.position.set(x, y + h / 2 - 0.006, frontZ(y, off) - 0.007); }
    // stitch
    const st = put(ub, xf(BOXG(w - 0.01, 0.003, 0.002), {}), mat7(shadeHex(top, 0.7)), 0); st.position.set(x, y + h / 2 - 0.016, frontZ(y, off) - 0.0055);
  };
  const collarBand = (y0, y1, off, mat, o) => { const rr = []; for (let i = 0; i < 4; i++) { const y = lerp(y0, y1, i / 3); rr.push({ y, rx: 0.066 + off + (i / 3) * (o && o.flare || 0), rz: 0.064 + off + (i / 3) * (o && o.flare || 0), cz: -0.004 }); } return put(ub, loftGeo(rr, 18, { tile: 0.05 }), mat, 0.005); };
  const flaps = (y, off, mat, size = 1, drop = 0.06) => [-1, 1].forEach((s) => { const sh = new THREE.Shape(); sh.moveTo(0, 0.012 * size); sh.lineTo(s * 0.085 * size, 0.03 * size); sh.lineTo(s * 0.055 * size, -drop * size); sh.lineTo(0, 0.012 * size); const g = own(new THREE.ShapeGeometry(sh)); const m = put(ub, g, mat, 0); m.rotation.set(-0.28, PI, 0); m.rotation.order = 'YXZ'; m.position.set(0, y, frontZ(y, off) - 0.016); });
  const beltBand = (y, col, off) => { garment(y - 0.018, y + 0.018, off, mat7(col), { n: 3 }); const b = put(ub, xf(BOXG(0.05, 0.036, 0.012), {}), mat7('#d9b34a'), 0); b.position.set(0, y, frontZ(y, off) - 0.006); };

  // ---- animated skirts ----
  const makeSkirt = (yTop, yBot, off0, flare, mat, o = {}) => {
    const R = 11, rings = [];
    for (let i = 0; i < R; i++) { const t = i / (R - 1), y = lerp(yTop, yBot, t), p = prof(Math.min(yTop, 1.0) - 0.0); const rr = flare * Math.pow(t, o.curve || 1.15); rings.push({ y, rx: p.rx + off0 + rr * (o.xk || 1), rz: p.rz + off0 + rr * (o.zk || 0.95), cz: p.cz * (1 - t * 0.7) }); }
    const geo = loftGeo(rings, o.seg || (low ? 22 : 30), { tile: 0.1, fold: o.fold, arange: o.arange }), m = put(lower, geo, mat, 0.008);
    const sk = { geo, mesh: m, base: geo.attributes.position.array.slice(), R, W: (o.seg || (low ? 22 : 30)) + 1, yTop, yBot, amp: o.amp || 1 }; rig.skirts.push(sk); return sk;
  };

  // ---- outfits ----
  const hemY = { galabeya: 0.13, abaya: 0.1, farmer: 0.36, girl_dress: 0.42, girl_skirt: 0.55 };
  const neckBand = (mat, flare) => collarBand(1.54, 1.605, 0.022, mat, { flare });
  const addSleeves = (mat, len, flare, cuffMat, stripeCol) => arms.forEach((a, i) => { const s = i ? 1 : -1; sleeve(a, s, len, 0.017, mat, flare); if (cuffMat) cuff(a, len, 0.026, cuffMat); if (stripeCol) sleeve(a, s, len, 0.021, mat7(stripeCol), flare, true); });
  const legsPants = (mat, len, off, flare, stripeCol) => legs.forEach((l, i) => { const s = i ? 1 : -1; legTube(l, s, len, off, mat, flare); if (stripeCol) legTube(l, s, len, off + 0.004, mat7(stripeCol), flare, true); });
  if (outfit === 'youth') {
    legsPants(mBot(), 0.8, 0.014, 0, null); garment(0.78, 1.02, 0.014, mBot(), { fold: foldWaist(0.004), n: 6 });
    beltBand(1.0, '#2b2118', 0.03);
    const m = mTop(); garment(0.9, 1.56, 0.022, m, { fold: foldWaist(0.006), n: 18 });
    addSleeves(m, 0.5, 0.0, mTop(), null); neckBand(m, 0.0); flaps(1.54, 0.022, m); buttons(1.5, 1.0, 5, 0.022, '#f3f3f3'); pocket(0.1, 1.34, 0.075, 0.085, 0.022, mTop(), true);
  } else if (outfit === 'suit') {
    legsPants(mBot(), 0.8, 0.014, 0.012); garment(0.78, 1.04, 0.014, mBot(), { n: 6 }); beltBand(1.01, '#1a1410', 0.03);
    garment(0.97, 1.56, 0.012, mat7('#f4f4f4'), { n: 14 });
    const j = mTop(); garment(0.9, 1.52, 0.04, j, { fold: foldWaist(0.005), n: 18 }); addSleeves(j, 0.54, 0.0, null);
    arms.forEach((a, i) => cuff(a, 0.54, 0.03, mat7('#f4f4f4')));
    collarBand(1.54, 1.6, 0.024, mat7('#f4f4f4'));
    [-1, 1].forEach((s) => { const sh = new THREE.Shape(); sh.moveTo(0, 0.04); sh.lineTo(s * 0.11, 0.035); sh.lineTo(s * 0.145, -0.07); sh.lineTo(s * 0.05, -0.27); sh.lineTo(0.0, -0.27); sh.lineTo(0, 0.04); const g = own(new THREE.ShapeGeometry(sh)); const m = put(ub, g, fabMat(fabT, shadeHex(top, 0.8), D2), 0); m.rotation.y = PI; m.position.set(0, 1.5, frontZ(1.45, 0.04) - 0.006); });
    const vsh = new THREE.Shape(); vsh.moveTo(-0.05, 0.04); vsh.lineTo(0.05, 0.04); vsh.lineTo(0, -0.24); const vg = own(new THREE.ShapeGeometry(vsh)); const vm = put(ub, vg, mat7('#f8f8f8', D2), 0); vm.rotation.y = PI; vm.position.set(0, 1.5, frontZ(1.45, 0.012) - 0.003);
    const tie = new THREE.Shape(); tie.moveTo(-0.018, 0); tie.lineTo(0.018, 0); tie.lineTo(0.03, -0.2); tie.lineTo(0, -0.24); tie.lineTo(-0.03, -0.2); tie.lineTo(-0.018, 0); const tg = own(new THREE.ShapeGeometry(tie)); const tm = put(ub, tg, mat7('#b3171a', D2), 0); tm.rotation.y = PI; tm.position.set(0, 1.5, frontZ(1.4, 0.04) - 0.011);
    const kn = put(ub, xf(SPH(0.026, 8, 6), { s: [1, 0.8, 0.8] }), mat7('#b3171a'), 0); kn.position.set(0, 1.505, frontZ(1.5, 0.012) - 0.01);
    buttons(1.2, 1.05, 2, 0.04, '#1a1a1a', 0.012); pocket(-0.1, 1.15, 0.07, 0.03, 0.04, mat7(shadeHex(top, 0.85)), false); pocket(0.12, 1.02, 0.08, 0.035, 0.04, mat7(shadeHex(top, 0.85)), false);
  } else if (outfit === 'sport') {
    legsPants(mBot(), 0.8, 0.016, 0.0, '#ffffff'); garment(0.78, 1.03, 0.016, mBot(), { n: 6 });
    const m = mTop(); garment(0.88, 1.56, 0.026, m, { fold: foldWaist(0.006), n: 18 }); addSleeves(m, 0.57, 0.0, mat7(shadeHex(top, 0.8)), '#ffffff');
    garment(0.88, 0.92, 0.032, mat7(shadeHex(top, 0.75)), { n: 3 }); collarBand(1.54, 1.64, 0.026, m, { flare: 0.012 });
    const z = put(ub, xf(BOXG(0.01, 0.66, 0.006), {}), mat7('#cfcfcf'), 0); z.position.set(0, 1.23, frontZ(1.23, 0.026) - 0.002); const zp = put(ub, xf(BOXG(0.022, 0.04, 0.01), {}), mat7('#e63946'), 0); zp.position.set(0, 1.5, frontZ(1.5, 0.026) - 0.004);
    [-1, 1].forEach((s) => put(ub, xf(BOXG(0.02, 0.6, 0.006), {}), mat7('#ffffff'), 0).position.set(s * 0.1, 1.2, frontZ(1.2, 0.026) - 0.002));
  } else if (outfit === 'mech') {
    const shirtC = mixHex(top, '#ffffff', 0.55), sm = fabMat('cloth', shirtC);
    garment(0.9, 1.56, 0.02, sm, { n: 16 }); addSleeves(sm, 0.52, 0, mat7(shadeHex(shirtC, 0.85)), null); neckBand(sm, 0.0); flaps(1.54, 0.02, sm, 0.9);
    const ov = mTop(); legsPants(ov, 0.8, 0.02, 0.006); garment(0.78, 1.18, 0.034, ov, { n: 8, fold: foldWaist(0.005) });
    garment(1.1, 1.4, 0.04, ov, { n: 8, a0: -1.15, a1: 1.15, ow: 0.007 });
    [-1, 1].forEach((s) => garment(1.3, 1.54, 0.036, ov, { n: 5, a0: s * 0.7 - 0.12, a1: s * 0.7 + 0.12, ow: 0.005 }));
    [-1, 1].forEach((s) => { const b = put(ub, xf(SPH(0.016, 8, 6), { s: [1, 1, 0.6] }), mat7('#d9b34a'), 0); b.position.set(s * 0.1, 1.37, frontZ(1.37, 0.04) - 0.003); });
    pocket(0.0, 1.24, 0.12, 0.09, 0.04, mat7(shadeHex(top, 0.85)), false); const zz = put(ub, xf(BOXG(0.012, 0.1, 0.006), {}), mat7('#c9c9c9'), 0); zz.position.set(0.07, 1.08, frontZ(1.08, 0.034) - 0.003);
    const lg = put(ub, xf(BOXG(0.07, 0.04, 0.008), {}), mat7('#e87a1e'), 0); lg.position.set(-0.1, 1.28, frontZ(1.28, 0.04) - 0.006);
  } else if (outfit === 'galabeya' || outfit === 'farmer' || outfit === 'abaya') {
    const ab = outfit === 'abaya', hem = hemY[outfit], m = mTop(D2);
    if (outfit === 'farmer') { legsPants(mBot(), 0.8, 0.045, 0.03); }
    garment(0.9, 1.57, 0.022, m, { fold: foldWaist(0.005), n: 18 });
    addSleeves(m, ab ? 0.54 : 0.6, ab ? 0.0 : 0.012, ab ? null : mTop(), null); neckBand(m, 0.0);
    const pl = put(ub, xf(BOXG(0.014, 0.3, 0.004), {}), mat7(shadeHex(top, 0.78)), 0); pl.position.set(0, 1.42, frontZ(1.4, 0.022) - 0.001); buttons(1.54, 1.3, 3, 0.022, '#f3f3f3', 0.0085);
    if (!ab) pocket(0.11, 1.3, 0.075, 0.09, 0.022, mTop(), false);
    makeSkirt(1.0, hem, 0.022, ab ? 0.2 : 0.17, m, { fold: (a, y) => 0.012 * Math.sin(a * 7 + y * 6) * sstep(0.95, 0.5, y) + 0.004 * Math.sin(a * 13), amp: 1 });
    if (outfit === 'farmer') { beltBand(1.04, '#b3171a', 0.036); const sash = put(ub, xf(CAPS(0.02, 0.2), { r: [0, 0, 0.5] }), mat7('#b3171a'), 0); sash.position.set(0.13, 0.9, frontZ(0.95, 0.04)); }
    if (ab) {
      const bm = mat7('#ffffff', { map: fabricTex('cloth', bot), side: THREE.DoubleSide });
      garment(1.0, 1.58, 0.06, bm, { n: 12, arange: (y) => [0.5, TAU - 0.5], ow: 0.007 });
      makeSkirt(1.0, 0.08, 0.06, 0.22, bm, { arange: (y) => [0.5, TAU - 0.5], fold: (a, yy) => 0.016 * Math.sin(a * 8 + yy * 5) * sstep(0.95, 0.5, yy), amp: 1.3 });
      arms.forEach((a, i) => { sleeve(a, i ? 1 : -1, 0.46, 0.032, bm, 0.03); });
    }
  } else if (outfit === 'girl_dress') {
    const m = mTop(D2); garment(0.94, 1.54, 0.014, m, { n: 16 });
    arms.forEach((a, i) => sleeve(a, i ? 1 : -1, 0.12, 0.022, m, 0.03));
    beltBand(1.06, bot, 0.03); const bow = put(ub, mergeG([xf(new THREE.ConeGeometry(0.03, 0.06, 6), { p: [0.035, 0, 0], r: [0, 0, -PI / 2] }), xf(new THREE.ConeGeometry(0.03, 0.06, 6), { p: [-0.035, 0, 0], r: [0, 0, PI / 2] }), xf(SPH(0.016, 6, 5), {})]), mat7(bot), 0.004); bow.position.set(0.0, 1.06, frontZ(1.06, 0.03) - 0.02);
    makeSkirt(1.05, hemY.girl_dress, 0.014, 0.24, m, { fold: (a, y) => 0.007 * Math.sin(a * 10), amp: 1.3 });
    neckBand(mat7(shadeHex(top, 0.9)), 0.0);
  } else if (outfit === 'girl_skirt') {
    const m = mTop(); garment(0.94, 1.54, 0.014, m, { n: 16 }); arms.forEach((a, i) => sleeve(a, i ? 1 : -1, 0.15, 0.02, m, 0.025));
    neckBand(m, 0.0); flaps(1.54, 0.014, m, 0.85, 0.05);
    const bw = put(ub, mergeG([xf(new THREE.ConeGeometry(0.03, 0.07, 6), { p: [0.04, 0, 0], r: [0, 0, -PI / 2] }), xf(new THREE.ConeGeometry(0.03, 0.07, 6), { p: [-0.04, 0, 0], r: [0, 0, PI / 2] }), xf(SPH(0.018, 6, 5), {})]), mat7(shadeHex(top, 0.78)), 0.004); bw.position.set(0, 1.46, frontZ(1.46, 0.014) - 0.02);
    buttons(1.4, 1.1, 4, 0.014, '#f3f3f3', 0.008);
    makeSkirt(1.06, hemY.girl_skirt, 0.016, 0.2, mBot(D2), { fold: (a, y) => 0.012 * Math.sin(a * 14), amp: 1.2, seg: low ? 28 : 42 });
  }
  if (look.build === 'belly' && false) { /* belly is part of the body profile */ }

  // ---- chain ----
  if (look.chain) {
    const L = []; const N = 70;
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, c = 0.5 + 0.5 * Math.cos(a), y = 1.56 - 0.2 * c * c, p = prof(y), off = 0.052, x = Math.sin(a) * (p.rx + off) * (0.55 + 0.45 * c) * 0.7, z = p.cz - Math.cos(a) * (p.rz + off) * (0.72 + 0.1 * c); L.push(xf(TORG(0.0085, 0.0028, 5, 8), { p: [x, y, z], r: [(i % 2) * PI / 2, a, 0] })); }
    const pend = prof(1.36); L.push(xf(CYLG(0.026, 0.026, 0.006, 12), { p: [0, 1.363, frontZ(1.363, 0.058)], r: [PI / 2, 0, 0] }));
    put(ub, mergeG(L), mat7('#e0b43a', { emissive: '#4a3500' }), 0);
  }

  // ---- head ----
  const D = headDims(girl), hd = new THREE.Group(); hd.position.set(0, 1.9, 0); ub.add(hd); rig.head = hd;
  put(hd, headGeo(D, low ? 24 : 36), skinMat, 0.009);
  const photo = H && H.faceTexCache && def.faceKey && H.faceTexCache[def.faceKey];
  rig.faceMat = mat7('#ffffff', { map: null, transparent: true, side: THREE.FrontSide }); rig.faceMat.depthWrite = false; rig.faceMat.polygonOffset = true; rig.faceMat.polygonOffsetFactor = -2; rig.faceMat.polygonOffsetUnits = -2;
  if (photo) {
    const pg = gridGeo(26, 22, (u, v) => { const ph = PI * 1.5 - 1.05 + u * 2.1, th = PI / 2 - 0.95 + v * 1.9; return headPt(D, -Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th), 1.008); }, [0, 0, 0]);
    rig.faceMat.map = photo; put(hd, pg, rig.faceMat, 0);
  } else {
    ['run', 'happy', 'scared'].forEach((e) => { rig.faceTex[e] = faceTexture(def, look, e, girl, hairC); });
    rig.faceMat.map = rig.faceTex.run; put(hd, faceDecalGeo(D), rig.faceMat, 0);
  }
  rig.faceArgs = [def, look, girl, hairC];
  [-1, 1].forEach((s) => { const e = put(hd, xf(SPH(1, 10, 8), { p: [s * (D.w + 0.004), -0.012, 0.02], s: [0.022, 0.05, 0.036] }), skinMat, 0.005); });
  put(hd, xf(SPH(1, 10, 8), { p: [0, -0.045, -D.d - 0.004], s: [0.026, 0.034, 0.03] }), mat7(mixHex(skin, '#e08a7a', 0.15)), 0);
  const cover = def.cover && def.cover !== 'none' ? def.cover : null, hs = look.hair;
  const hairBox = new THREE.Group(); hd.add(hairBox);
  if (!(cover === 'tarha' || cover === 'turban') && hs !== 'bald') {
    const hr = buildHair(hs, hairC, D, (def.id || 'x') + look.gender, !!cover), hm = mat7('#ffffff', { vc: true });
    if (hr.main) put(hairBox, hr.main, hm, 0.006);
    if (hr.tail) { const tg = new THREE.Group(); tg.position.set(hr.pivot[0], hr.pivot[1], hr.pivot[2]); hairBox.add(tg); const m = put(tg, hr.tail, hm, 0.006); m.position.set(-hr.pivot[0], -hr.pivot[1], -hr.pivot[2]); rig.tails.push(tg); }
  }
  const hairBig = hs === 'afro' && !cover ? 1.24 : (hs === 'bald' ? 0.97 : 1.03);
  if (cover) { const cvr = buildCover(cover, def.coverColor || '#c0392b', hairBig); cvr.position.y = cover === 'cap' ? -0.002 : 0.0; hd.add(cvr); }
  const hatKind = def.hat && def.hat !== 'shades' ? def.hat : (look.outfit === 'farmer' && !cover ? 'straw' : null);
  if (hatKind) { const hh = buildHat(hatKind, hairBig * (cover ? 1.15 : 1)); hh.position.y = cover === 'turban' ? 0.12 : (cover === 'tarha' ? 0.04 : (cover === 'cap' ? 0.05 : 0)); hd.add(hh); }
  // facial hair
  const faceZ = (x, y) => { const uy = y / D.h, jw = Math.pow(clamp(-uy, 0, 1), 1.5), xw = D.w * (1 - D.jaw * jw), ux = x / xw, u2 = Math.max(0, 1 - ux * ux - uy * uy); return -D.d * (1 - 0.1 * jw) * Math.sqrt(u2); };
  const hairMatV = mat7('#ffffff', { vc: true });
  const beardShell = (phMax, yTopFn, yBot, k) => gridGeo(26, 12, (u, v) => { const ph = (u - 0.5) * 2 * phMax, yt = yTopFn(ph), y = lerp(yt, yBot, v), uy = y / D.h, rho = Math.sqrt(Math.max(0, 1 - uy * uy)), p = headPt(D, rho * Math.sin(ph), uy, -rho * Math.cos(ph), k); p[2] -= 0.026 * sstep(-0.05, -0.22, y) * Math.max(0, Math.cos(ph)); p[1] -= 0.012 * Math.max(0, Math.cos(ph)) * v * 2; return p; }, [0, -0.05, 0]);
  const shBeard = (g0) => { const n = g0.attributes.position.count, a = new Float32Array(n * 3), rr = rng(7), bc = new THREE.Color(shadeHex(hairC, 0.55) === '#000000' ? '#1a1110' : shadeHex(hairC, 0.6)); for (let i = 0; i < n; i++) { const f = 0.85 + rr() * 0.3; a[i * 3] = bc.r * f; a[i * 3 + 1] = bc.g * f; a[i * 3 + 2] = bc.b * f; } g0.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g0; };
  if (look.beard && !girl) put(hd, shBeard(beardShell(1.5, (ph) => lerp(-0.125, -0.02, sstep(0.4, 1.5, Math.abs(ph))), -0.245, 1.04)), hairMatV, 0.005);
  if (look.goatee && !girl) put(hd, shBeard(beardShell(0.45, () => -0.125, -0.26, 1.04)), hairMatV, 0.005);
  if (look.mustache && !girl) {
    const mc = shadeHex(hairC, 0.6) === '#000000' ? '#1a1110' : shadeHex(hairC, 0.6), L = [], zf = (x, y) => faceZ(x, y) - 0.012;
    [-1, 1].forEach((s) => {
      let pts, r0 = 0.02, r1 = 0.008;
      if (look.mustache === 1) pts = [[0, -0.056], [0.04, -0.06], [0.085, -0.078], [0.115, -0.1]], r0 = 0.021;
      else if (look.mustache === 2) { pts = [[0, -0.055], [0.05, -0.058], [0.1, -0.066], [0.135, -0.05], [0.14, -0.022]]; r0 = 0.017; r1 = 0.006; }
      else { pts = [[0, -0.056], [0.04, -0.058], [0.085, -0.062]]; r0 = 0.009; r1 = 0.005; }
      L.push(strandGeo(pts.map((p) => V3(s * p[0], p[1], zf(s * p[0], p[1]))), r0, r1, 6, 8));
    });
    L.push(xf(SPH(1, 8, 6), { p: [0, -0.056, zf(0, -0.056)], s: [look.mustache === 3 ? 0.02 : 0.045, look.mustache === 3 ? 0.008 : 0.016, 0.02] }));
    put(hd, mergeG(L), mat7(mc), 0.003);
  }
  const gl = def.glasses || look.glasses || def.hat === 'shades';
  if (gl) {
    const style = def.hat === 'shades' ? 3 : (look.glasses === true ? 1 : (+look.glasses || 1)), L = [], lens = [], gz = -D.d - 0.012;
    [-1, 1].forEach((s) => {
      const cx = s * 0.1, cy = 0.03, z = faceZ(cx, cy) - 0.014;
      if (style === 1) L.push(xf(TORG(0.065, 0.0075, 6, 22), { p: [cx, cy, z], c: '#d9b34a' }));
      else if (style === 2) L.push(xf(BOXG(0.15, 0.007, 0.012), { p: [cx, cy + 0.045, z] }), xf(BOXG(0.15, 0.007, 0.012), { p: [cx, cy - 0.045, z] }), xf(BOXG(0.007, 0.09, 0.012), { p: [cx - 0.0745, cy, z] }), xf(BOXG(0.007, 0.09, 0.012), { p: [cx + 0.0745, cy, z] }));
      else L.push(xf(TORG(0.07, 0.01, 6, 22), { p: [cx, cy, z], c: '#111111', s: [1.1, 0.85, 1] }));
      const lg = style === 2 ? BOXG(0.145, 0.088, 0.003) : new THREE.CircleGeometry(0.064, 20); lens.push(xf(lg, { p: [cx, cy, z], s: style === 3 ? [1.1, 0.85, 1] : [1, 1, 1], r: [0, PI, 0] }));
      const ex = s * (D.w + 0.0), tz = faceZ(s * 0.2, 0.03); L.push(strandGeo([V3(s * 0.165, cy, z + 0.002), V3(s * 0.21, cy, z + 0.06), V3(s * (D.w + 0.012), cy - 0.005, 0.0)], 0.0045, 0.0045, 4, 5));
    });
    L.push(xf(TORG(0.02, 0.005, 4, 10, PI), { p: [0, 0.04, faceZ(0, 0.04) - 0.016], r: [0, 0, 0] }));
    const fc = style === 1 ? '#d9b34a' : '#111111'; L.forEach((g0) => colorize(g0, fc));
    put(hd, mergeG(L), mat7('#ffffff', { vc: true }), 0.0);
    const lm = mat7(style === 3 ? '#0b0b0b' : '#bfe3f5', { transparent: true, opacity: style === 3 ? 0.92 : 0.22, side: THREE.DoubleSide }); lm.depthWrite = false; put(hd, mergeG(lens), lm, 0);
  }
  root.userData.rig = rig; rig.skin = skin;
  rig.dispose = () => disposeTree(root);
  return rig;
}
export function disposeTree(root) {
  root.traverse((o) => { if (o.geometry && o.geometry.userData && o.geometry.userData.own) { o.geometry.dispose(); o.geometry.userData.own = false; } const m = o.material; if (m && m.userData && m.userData.own) { m.dispose(); m.userData.own = false; } });
}

// ---------- animation ----------
export function animateV7(rig, fac, mode, style, dt) {
  const snap = dt === undefined, cad = (style && style.cadence) || 12;
  if (snap) rig.ph = fac * cad; else if (mode === 'run') rig.ph = (rig.ph || 0) + dt * cad * fac;
  rig.t += dt || 0; const ph = rig.ph, tg = {}, amp = 0.55 + 0.45 * Math.min(1.2, fac);
  const [aL, aR] = rig.arms, [lL, lR] = rig.legs;
  if (mode === 'run') {
    [['L', 0], ['R', PI]].forEach(([n, o]) => {
      const p = ph + o; tg['th' + n] = Math.sin(p) * 0.95 * amp + 0.12; tg['kn' + n] = -(0.18 + 1.05 * Math.max(0, Math.cos(p)) * amp);
      tg['sh' + n] = -Math.sin(p) * 0.9 * amp; tg['el' + n] = 1.25 + 0.35 * Math.sin(p + 0.8) * amp;
    });
    tg.lean = -0.15; tg.twist = Math.sin(ph) * 0.16; tg.bob = Math.abs(Math.sin(ph)) * 0.07 - 0.02; tg.hx = 0.13 + Math.sin(ph * 2) * 0.03; tg.armOut = 0.08;
  } else if (mode === 'jump') {
    Object.assign(tg, { thL: 1.15, knL: -1.1, thR: -0.15, knR: -1.35, shL: 2.7, shR: 2.5, elL: 0.35, elR: 0.45, lean: -0.05, twist: 0, bob: 0, hx: -0.05, armOut: 0.25 });
  } else if (mode === 'slide') {
    Object.assign(tg, { thL: 1.5, knL: -0.12, thR: 1.35, knR: -0.4, shL: 1.2, shR: 1.1, elL: 0.7, elR: 0.8, lean: 0.0, twist: 0, bob: 0, hx: 0.3, armOut: 0.3 });
  } else {
    Object.assign(tg, { thL: 0.6, knL: -0.5, thR: -0.5, knR: -0.4, shL: 2.4, shR: 2.2, elL: 0.3, elR: 0.5, lean: 0.1, twist: 0.3, bob: 0, hx: -0.2, armOut: 0.5 });
  }
  if (mode === 'run') { // recorded motion capture replaces the hand-made run cycle
    const u = (((ph / (2 * PI)) % 1) + 1) % 1 * 32, a = u | 0, f = u - a;
    for (const n in RUN) tg[n] = RUN[n][a % 32] * (1 - f) + RUN[n][(a + 1) % 32] * f;
  }
  const k = snap || !rig.init ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * (mode === 'run' ? 34 : 16)), c = rig.cur;
  for (const n in tg) c[n] = c[n] === undefined ? tg[n] : c[n] + (tg[n] - c[n]) * k;
  rig.init = !snap;
  lL.b0.rotation.x = c.thL; lR.b0.rotation.x = c.thR; lL.b1.rotation.x = c.knL; lR.b1.rotation.x = c.knR;
  aL.b0.rotation.x = c.shL; aR.b0.rotation.x = c.shR; aL.b1.rotation.x = c.elL; aR.b1.rotation.x = c.elR;
  aL.b0.rotation.z = -c.armOut; aR.b0.rotation.z = c.armOut;
  rig.upper.rotation.x = c.lean; rig.upper.rotation.y = c.twist; rig.lower.rotation.y = -c.twist * 0.6; rig.head.rotation.x = c.hx - c.lean * 0.5; rig.head.rotation.y = -c.twist * 0.4;
  const tb = rig.tb || (rig.tb = { bx: 0, by: 0 });
  tb.bx = mode === 'slide' ? 1.0 : mode === 'hit' ? -1.3 : 0; tb.by = mode === 'slide' ? 0.3 : mode === 'hit' ? 0.2 : 0;
  const kk = snap ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 16);
  rig.cbx = (rig.cbx || 0) + (tb.bx - (rig.cbx || 0)) * kk; rig.cby = (rig.cby || 0) + (tb.by - (rig.cby || 0)) * kk;
  rig.body.rotation.x = rig.cbx; rig.body.position.y = rig.cby + c.bob;
  // hair tails swing
  rig.tails.forEach((g) => { g.rotation.x = 0.1 + Math.sin(ph - 0.8) * 0.16 * Math.min(1, fac) + (mode === 'jump' ? 0.3 : 0); g.rotation.z = Math.sin(ph * 0.5) * 0.06; });
  // skirts
  if (rig.skirts.length) skirtUpdate(rig, mode === 'run' ? Math.min(1.3, fac) : 0.25, c);
  // face
  let ex = (rig.hintT > 0 && rig.hint) || (mode === 'hit' ? 'scared' : (rig.faceDefault || (mode === 'jump' ? 'happy' : 'run')));
  if (rig.hintT > 0) rig.hintT -= dt || 0;
  if (ex !== 'scared' && ((rig.t + 2.0) % 3.6) < 0.13) ex = 'blink';
  if (ex !== rig.curExpr && rig.faceTex && rig.faceMat && !rig.faceMat.map.userData.photo && Object.keys(rig.faceTex).length) { rig.faceTex[ex] = rig.faceTex[ex] || faceTexture(rig.faceArgs[0], rig.faceArgs[1], ex, rig.faceArgs[2], rig.faceArgs[3]); rig.faceMat.map = rig.faceTex[ex]; rig.curExpr = ex; }
}
function skirtUpdate(rig, fac, c) {
  const t = rig.t, thL = c.thL, thR = c.thR;
  rig.skirts.forEach((sk) => {
    const pos = sk.geo.attributes.position, b = sk.base, W = sk.W, R = sk.R;
    for (let k = 0; k < R; k++) {
      const tt = k / (R - 1), t1 = Math.pow(tt, 1.2);
      for (let j = 0; j < W; j++) {
        const i = (k * W + j) * 3, bx = b[i], by = b[i + 1], bz = b[i + 2], front = clamp(-bz / 0.25, -1, 1) * 0.5 + 0.5;
        let dz = 0, dy = 0, sc = 1;
        dz += 0.11 * fac * t1 * sk.amp * (1 - front * 0.55);
        [[-0.09, thL], [0.09, thR]].forEach(([lx, th]) => { const g = Math.exp(-Math.pow((bx - lx) / 0.2, 2)); if (th > 0) dz -= th * 0.2 * t1 * g * front * sk.amp; else dz += -th * 0.14 * t1 * g * (1 - front) * sk.amp; });
        dz += Math.sin(t * 9 - tt * 4 + j * 0.45) * 0.014 * t1 * (0.3 + fac) * sk.amp;
        sc += 0.035 * Math.sin(t * 7 + j * 0.6 - tt * 3) * t1 * (0.3 + fac);
        dy = -0.02 * Math.abs(Math.sin(rig.ph)) * t1 * fac;
        pos.array[i] = bx * sc; pos.array[i + 1] = by + dy; pos.array[i + 2] = bz * sc + dz;
      }
    }
    pos.needsUpdate = true; sk.geo.computeVertexNormals();
  });
}
