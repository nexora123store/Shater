// Minimal Radiance .hdr (RLE RGBE) loader
import * as THREE from './three.js';
export async function loadHDR(url) {
  const res = await fetch(url); if (!res.ok) throw new Error('hdr ' + res.status);
  const b = new Uint8Array(await res.arrayBuffer());
  let i = 0;
  const line = () => { let s = ''; while (b[i] !== 10) s += String.fromCharCode(b[i++]); i++; return s; };
  while (line() !== '');
  const m = /-Y (\d+) \+X (\d+)/.exec(line()), h = +m[1], w = +m[2];
  const out = new Float32Array(w * h * 4), row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    i += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) {
      let n = b[i++];
      if (n > 128) { n -= 128; const v = b[i++]; while (n--) row[c * w + x++] = v; }
      else while (n--) row[c * w + x++] = b[i++];
    }
    for (let x = 0; x < w; x++) {
      const f = Math.pow(2, row[3 * w + x] - 136), o = (y * w + x) * 4;
      out[o] = row[x] * f; out[o + 1] = row[w + x] * f; out[o + 2] = row[2 * w + x] * f; out[o + 3] = 1;
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.flipY = true;
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
