import * as THREE from './three.js';
import { loadHDR } from './hdr.js';
import { createFX, rim } from './fx.js';
import { FONT_B64 } from './font.js';
import { createAudio } from './audio.js';
import { mergeGeometries } from './geomutils.js';
import { TEX } from './tex.js';
import { ARCH } from './archtex.js';
import { ATLAS, CELLS } from './facadeatlas.js';
import { KA } from './assets.js';
import { KB } from './assets2.js';
import { GLTFLoader, skeletonClone } from './loaders.js';
import * as CR from './creator.js';
import * as C7 from './char7.js';
import { WORLDS, WORLD_LEN, CHARACTERS, OBSTACLE_META, TEXT, SIGN_TEXTS, SHOP_TEXTS } from './data.js';
import { worldExtras } from './worlds.js';

const PI = Math.PI;
// ===== VFX stages (mockups only): 0 = original look, 1 = PBR materials + env light + soft shadows, 2 = + dynamic reflections =====
const FXQ = (() => { try { return new URLSearchParams(location.search).get('fx') || ''; } catch (e) { return ''; } })();
const FX = new Set(FXQ.split(',').map((s) => s.trim()).filter(Boolean));
const FX_DEFAULT = ['arch', 'photo'];
const fxOn = (k) => (FX.size ? FX.has(k) : FX_DEFAULT.indexOf(k) >= 0);
const VFX = (() => { try { const q = new URLSearchParams(location.search).get('vfx'); const v = q === null ? (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 1 : 2) : parseInt(q, 10); return isNaN(v) ? 1 : Math.max(0, Math.min(2, v)); } catch (e) { return 1; } })();
const REFL = [];
// Sobel normal map from any canvas: no extra files, works offline
function normalMapFromCanvas(src, strength, repX, repY) {
  const w = src.width, h = src.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  const out = x.createImageData(w, h), o = out.data;
  const lum = (i) => (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = (y * w + xx) * 4;
    const xl = xx > 0 ? xx - 1 : xx, xr = xx < w - 1 ? xx + 1 : xx;
    const yu = y > 0 ? y - 1 : y, yd = y < h - 1 ? y + 1 : y;
    const gx = lum((y * w + xr) * 4) - lum((y * w + xl) * 4);
    const gy = lum((yd * w + xx) * 4) - lum((yu * w + xx) * 4);
    const nx = -gx * strength, ny = -gy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz) || 1;
    o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (nz / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repX !== undefined) t.repeat.set(repX, repY);
  t.anisotropy = 4;
  return t;
}
function imageToCanvas(img, maxW) {
  const iw = img.width || 256, ih = img.height || iw;
  const w = Math.min(maxW || 256, iw), h = Math.max(1, Math.round(w * ih / iw));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return c;
}
// metallic flake normal map for clearcoat paint
const flakeMap = (() => { let t = null; return () => {
  if (t) return t;
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), im = x.createImageData(N, N), d = im.data;
  let s = 20260101;
  for (let i = 0; i < N * N; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const nx = (s / 0x7fffffff - 0.5) * 1.6;
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const ny = (s / 0x7fffffff - 0.5) * 1.6;
    const l = Math.hypot(nx, ny, 1);
    d[i * 4] = (nx / l * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; d[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 8);
  return t;
}; })();
const noRandom = (fn) => { const r = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = r; } };
const SVG = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="#fff">${d}</svg>`;
const SPK_ON = SVG('<path d="M3 9v6h4l5 4V5L7 9H3z"/><path d="M15 8.5a5 5 0 010 7M17.5 6a8.5 8.5 0 010 12" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>');
const SPK_OFF = SVG('<path d="M3 9v6h4l5 4V5L7 9H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>');
const LOCK = '<svg viewBox="0 0 24 24" width="30" height="30"><rect x="5" y="11" width="14" height="10" rx="2" fill="#ffd23f" stroke="#1b1030" stroke-width="1.5"/><path d="M8 11V8a4 4 0 018 0v3" fill="none" stroke="#ffd23f" stroke-width="2.5"/></svg>';
const SHOE = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M2 15l1-8 5 2 3 3h7a4 4 0 014 4v2H2z" fill="#e63946" stroke="#fff" stroke-width="1.2"/></svg>';
const LANES = [-2.1, 0, 2.1];
const SEG = 24, NSEG = 5;
const GEAR = SVG('<path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zm8.4 5.2l1.6 1.2-2 3.4-1.9-.7a7.600 7.600 0 01-1.600 1l-.3 2h-4l-.3-2a7.600 7.600 0 01-1.600-1l-1.900.7-2-3.400 1.600-1.200a7.800 7.800 0 010-2l-1.600-1.200 2-3.400 1.900.7a7.600 7.600 0 011.600-1l.3-2h4l.3 2a7.600 7.600 0 011.600 1l1.900-.7 2 3.400-1.600 1.200a7.800 7.800 0 010 2z"/>');
const POW = {
  boots: { base: 6, icon: '👟', name: 'جزمة سحرية' }, magnet: { base: 7, icon: '🧲', name: 'مغناطيس' }, mult: { base: 8, icon: '✖️٢', name: 'لحاليح ×٢' },
  jet: { base: 5, icon: '🚀', name: 'جيت باك' }, star: { base: 5, icon: '⭐', name: 'حماية' },
  luck: { base: 9, icon: '🍀', name: 'حظ سعيد' }, hjump: { base: 9, icon: '🦵', name: 'رجل زنبرك' },
};
const UPCOST = [100, 200, 350, 550, 800];
const TITLES = [
  { id: 'gold', icon: '🪙', name: 'جامع الدهب', desc: 'اجمع ٥٠٠ لحليح في جولة واحدة', test: (s) => s.runCoins >= 500 },
  { id: 'far', icon: '🛣️', name: 'مشوار طويل', desc: 'اجري ٢٠٠٠ متر في جولة واحدة', test: (s) => s.dist >= 2000 },
  { id: 'combo', icon: '🔥', name: 'ملك الكومبو', desc: 'وصّل كومبو ×٢٠', test: (s) => s.maxCombo >= 20 },
  { id: 'vend', icon: '🛒', name: 'صاحب البائعين', desc: 'خد جايزة من ٣ بائعين في جولة واحدة', test: (s) => s.vends >= 3 },
  { id: 'chase', icon: '🩴', name: 'هربان من الجار', desc: 'الجار يقرب منك جامد وتفلت', test: (s) => s.chaseMax >= 0.8 },
  { id: 'dawn', icon: '🌅', name: 'عداء الفجر', desc: 'اخلص جولة قبل الساعة ٦ الصبح', test: () => new Date().getHours() < 6 },
];
const SCENE_LINES = [
  'البطل بيجري والحارة كلها بتتفرج عليه',
  'لقطة بطيئة: لمبه يعدي من فوق الحفرة والجمهور يزقف',
  'مشهد حماسي: المطاردة مستمرة والبطل مش ناوي يقف',
  'لقطة جوية: الشارع ماشي بالعرض والبطل في النص',
  'مشهد درامي: البطل بص ورا.. اللي بيلحقه لسه موجود',
  'لقطة كوميدية: البائع بيبص للبطل ويهز راسه بإعجاب',
  'مشهد أكشن: القفزة دي هتتكرر في التتر النهائي',
  'لقطة نهائية: البطل ماشي وسط الشمس والموسيقى عالية',
  'لقطة مقربة: عين البطل فيها إصرار مش طبيعي',
  'مشهد مطاردة: الكاميرا بترجع ورا.. الجار لسه واقف يتفرج',
  'لقطة سريعة: البطل عدى من جنب البائع من غير ما يبص',
  'مشهد تاريخي: الحتة دي هتتحط في الفيديو كليب',
  'لقطة جانبية: قطة بتواكف البطل وتطلع فوق السور',
  'مشهد مؤثر: طفل صغير بيصقف للبطل من البلكونة',
  'لقطة رياضية: إعادة بطيئة للقفزة من ٣ زوايا',
  'مشهد ختامي: الشارع كله بيقول بصوت واحد: ياااااه',
];
const HATS = [{ id: 'party', name: 'قبعة حفلة', cost: 100 }, { id: 'shades', name: 'نضارة شمس', cost: 120 }, { id: 'fez', name: 'طربوش', cost: 150 }, { id: 'helmet', name: 'خوذة', cost: 200 }, { id: 'cowboy', name: 'كاوبوي', cost: 250 }, { id: 'crown', name: 'تاج', cost: 500 }];
const AD = (n) => String(Math.floor(n)).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------- storage (works even when localStorage is blocked) ----------------
function makeStore(ext) {
  const mem = {};
  if (ext) {
    let data = {}; try { data = JSON.parse(ext.get('sk.save.v1') || '{}') || {}; } catch (e) { data = {}; }
    return {
      get(k, d) { if (k.startsWith('face.')) { const v = ext.get('sk.' + k); return v ? v : d; } return k in data ? data[k] : d; },
      set(k, v) { if (k.startsWith('face.')) { ext.set('sk.' + k, v == null ? '' : String(v)); return; } data[k] = String(v); ext.set('sk.save.v1', JSON.stringify(data)); },
    };
  }
  return {
    get(k, d) { try { const v = window.localStorage.getItem('sk_' + k); if (v !== null) return v; } catch (e) { /* blocked */ } return k in mem ? mem[k] : d; },
    set(k, v) { mem[k] = String(v); try { window.localStorage.setItem('sk_' + k, String(v)); } catch (e) { /* blocked */ } },
  };
}

// ---------------- CSS ----------------
const CSS = `
@font-face{font-family:SKFont;font-weight:900;src:url(data:font/woff2;base64,${FONT_B64}) format('woff2');}
.sk-root{position:relative;width:100%;height:100%;overflow:hidden;background:#222;direction:rtl;font-family:SKFont,'Cairo','Tajawal','Noto Kufi Arabic','Noto Sans Arabic',system-ui,sans-serif;font-weight:900;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.sk-root canvas.sk-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.sk-root *{box-sizing:border-box}
.sk-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 55%,rgba(20,5,40,.4) 100%)}
.sk-layer{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none}
.sk-layer.sk-hidden{display:none}
.sk-btn{pointer-events:auto;cursor:pointer;border:0;font:inherit;font-weight:900;color:#fff;background:linear-gradient(#ff8a3d,#e8500f);border-radius:18px;padding:12px 26px;font-size:22px;box-shadow:0 5px 0 #8f2c05,0 9px 16px rgba(0,0,0,.35);text-shadow:0 2px 0 rgba(0,0,0,.3);transition:transform .08s}
.sk-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #8f2c05,0 3px 8px rgba(0,0,0,.35)}
.sk-btn.sk-green{background:linear-gradient(#52d36b,#1f9d3f);box-shadow:0 5px 0 #11662a,0 9px 16px rgba(0,0,0,.35)}
.sk-btn.sk-blue{background:linear-gradient(#5aa9ff,#2b6fd6);box-shadow:0 5px 0 #173f86,0 9px 16px rgba(0,0,0,.35)}
.sk-btn.sk-big{font-size:30px;padding:14px 44px;border-radius:24px}
.sk-icon{pointer-events:auto;width:46px;height:46px;border-radius:14px;border:0;background:rgba(20,16,40,.55);color:#fff;font:inherit;font-size:22px;display:flex;align-items:center;justify-content:center;cursor:pointer;backdrop-filter:blur(4px);border:2px solid rgba(255,255,255,.35)}
.sk-hud{padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 0;flex-direction:row;align-items:flex-start;justify-content:space-between;height:auto;bottom:auto}
.sk-hud.sk-hidden{display:none}
.sk-pill{background:rgba(20,16,40,.55);border:2px solid rgba(255,255,255,.3);border-radius:16px;padding:4px 14px;display:flex;align-items:center;gap:8px;font-size:24px;line-height:1.3;min-width:64px;justify-content:center}
.sk-score{font-size:34px;text-shadow:0 3px 0 rgba(0,0,0,.45);text-align:center;line-height:1}
.sk-score small{display:block;font-size:13px;opacity:.85;margin-top:2px}
.sk-coin{display:inline-block;width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff2a0,#ffc400 55%,#b27a00);border:2px solid #7a5200}
.sk-side{display:flex;gap:8px;flex-direction:column;align-items:flex-start}
.sk-row{display:flex;gap:8px}
.sk-bubble{position:absolute;pointer-events:none;transform:translate(-50%,-100%);background:#fff;color:#1b1030;border:3px solid #1b1030;border-radius:18px;padding:5px 14px;font-size:20px;white-space:nowrap;opacity:0;transition:opacity .15s;z-index:5}
.sk-bubble:after{content:'';position:absolute;left:50%;bottom:-11px;margin-left:-8px;border:8px solid transparent;border-top-color:#1b1030;border-bottom:0}
.sk-bubble.sk-on{opacity:1}
.sk-banner{position:absolute;left:0;right:0;top:26%;text-align:center;pointer-events:none;opacity:0;z-index:6}
.sk-scene{position:absolute;left:6%;right:6%;top:15%;background:#14141c;border:3px solid #ffd23f;border-radius:14px;padding:10px 12px;color:#fff;text-align:center;font-weight:700;pointer-events:none;opacity:0;transition:opacity .25s;z-index:7;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.sk-scene small{display:block;color:#ffd23f;font-weight:400;margin-top:2px}
.sk-scene.sk-on{opacity:1}
.sk-banner b{display:block;font-size:46px;text-shadow:0 4px 0 #000,0 0 22px rgba(255,200,80,.9);letter-spacing:0}
.sk-banner span{display:block;font-size:22px;text-shadow:0 2px 0 #000}
.sk-banner.sk-on{animation:skBan 2.6s ease-out forwards}
@keyframes skBan{0%{opacity:0;transform:scale(.3) rotate(-4deg)}12%{opacity:1;transform:scale(1.15)}22%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-30px)}}
.sk-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:4}
.sk-flash.sk-on{animation:skFl .9s ease-out}
@keyframes skFl{0%{opacity:.85}100%{opacity:0}}
.sk-menu{justify-content:space-between;padding:calc(env(safe-area-inset-top,0px) + 12px) 0 calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(rgba(10,6,30,.5),rgba(10,6,30,0) 28%,rgba(10,6,30,0) 46%,rgba(10,6,30,.78) 74%)}
.sk-title{text-align:center;line-height:1.05;margin-top:54px}
.sk-title h1{margin:0;font-size:52px;color:#ffd23f;text-shadow:0 4px 0 #b3430b,0 8px 0 #4a1c05,0 0 24px rgba(255,160,40,.6);font-weight:900}
.sk-title p{margin:6px 0 0;font-size:17px;text-shadow:0 2px 0 #000;opacity:.95}
.sk-bottom{display:flex;flex-direction:column;gap:10px;align-items:center;width:100%}
.sk-cname{font-size:30px;text-shadow:0 3px 0 #000;line-height:1}
.sk-perk{font-size:15px;opacity:.95;text-shadow:0 2px 0 #000;padding:0 18px;text-align:center;min-height:20px}
.sk-cards{pointer-events:auto;display:flex;gap:10px;overflow-x:auto;width:100%;padding:6px 14px 8px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;touch-action:pan-x}
.sk-cards::-webkit-scrollbar{display:none}
.sk-card{flex:0 0 104px;scroll-snap-align:center;background:rgba(30,22,60,.78);border:3px solid rgba(255,255,255,.28);border-radius:18px;padding:6px 4px 8px;text-align:center;position:relative;cursor:pointer}
.sk-card.sk-sel{border-color:#ffd23f;background:rgba(70,48,10,.85);box-shadow:0 0 18px rgba(255,210,63,.55)}
.sk-card img,.sk-card .sk-ph{width:72px;height:72px;display:block;margin:0 auto}
.sk-card .sk-nm{font-size:15px;line-height:1.2;margin-top:2px}
.sk-card .sk-st{font-size:13px;margin-top:2px;opacity:.95;display:flex;justify-content:center;align-items:center;gap:4px}
.sk-card.sk-locked img{filter:brightness(.25) saturate(.3)}
.sk-credit{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 2px);text-align:center;direction:ltr;font:600 11px/1.2 system-ui,sans-serif;letter-spacing:.4px;color:rgba(255,255,255,.72);pointer-events:none}
.sk-card img.sk-art{width:92px;height:84px;object-fit:cover;object-position:50% 14%;border-radius:12px}
.sk-lock{position:absolute;top:26px;left:50%;transform:translateX(-50%);font-size:30px;text-shadow:0 2px 6px #000}
.sk-meta{display:flex;gap:10px;justify-content:center}
.sk-mini{pointer-events:auto;cursor:pointer;border:2px solid rgba(255,255,255,.4);background:rgba(20,16,40,.6);color:#fff;font:inherit;font-weight:900;font-size:14px;border-radius:12px;padding:3px 12px;margin-top:-4px}
.sk-card.sk-add{border-style:dashed;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:116px}
.sk-plus{font-size:44px;line-height:1;color:#ffd23f}
.sk-sheet{pointer-events:auto;width:min(94%,430px);max-height:94%;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:linear-gradient(#2a1d57,#171033);border:3px solid rgba(255,255,255,.35);border-radius:22px;padding:14px 14px 16px;display:flex;flex-direction:column;gap:10px;box-shadow:0 10px 40px rgba(0,0,0,.6);user-select:text;-webkit-user-select:text}
.sk-sheet>*{flex-shrink:0}
.sk-sheet h3{margin:0;font-size:26px;text-align:center;color:#ffd23f;text-shadow:0 3px 0 #000}
.sk-sheet small{font-size:12.5px;opacity:.85;line-height:1.5;font-weight:700}
.sk-sheet label.sk-t{font-size:15px;opacity:.95;margin-bottom:-4px}
.sk-sheet input[type=text]{font:inherit;font-weight:900;font-size:20px;color:#fff;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.4);border-radius:12px;padding:8px 12px;width:100%;box-sizing:border-box;direction:rtl;outline:0}
.sk-sheet input[type=range]{width:100%;accent-color:#ffd23f}
.ed-top{display:flex;gap:10px;align-items:center}.ed-top img{width:116px;height:116px;flex:0 0 116px;background:rgba(255,255,255,.08);border-radius:16px}
.ed-pv{width:120px;height:144px;flex:0 0 120px;background:rgba(255,255,255,.08);border-radius:16px}.ed-tabs{padding-bottom:2px;border-bottom:2px solid rgba(255,255,255,.18)}
.ed-col{display:flex;flex-direction:column;gap:8px;flex:1}
.sk-sm{font-size:16px!important;padding:8px 14px!important;border-radius:14px!important;text-align:center}
.sk-chips{display:flex;flex-wrap:wrap;gap:6px}
.sk-chip{pointer-events:auto;cursor:pointer;font:inherit;font-weight:900;font-size:14px;color:#fff;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.3);border-radius:12px;padding:5px 11px}
.sk-chip.sk-on{background:#ffd23f;color:#3a2200;border-color:#fff}
.sk-sw{pointer-events:auto;cursor:pointer;width:34px;height:34px;border-radius:50%;border:3px solid rgba(255,255,255,.4);padding:0}
.sk-sw.sk-on{border-color:#fff;box-shadow:0 0 0 3px #ffd23f}
.sk-crop{position:relative;align-self:center;width:240px;height:240px;border-radius:16px;overflow:hidden;background:#000;touch-action:none}
.sk-crop canvas{width:240px;height:240px;display:block;touch-action:none;cursor:grab}
.sk-crop::after{content:'';position:absolute;inset:0;box-shadow:0 0 0 400px rgba(0,0,0,.5);border-radius:50%;pointer-events:none;margin:12px}
.sk-actions{display:flex;gap:8px;flex-wrap:wrap}.sk-actions .sk-btn{flex:1;font-size:18px;padding:9px 10px;border-radius:16px;min-width:92px}
.sk-red{background:linear-gradient(#ff6b6b,#d62b2b)!important;box-shadow:0 5px 0 #7d1313,0 9px 16px rgba(0,0,0,.35)!important}
.sk-trk{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border-radius:12px;padding:6px 10px;font-size:15px;cursor:pointer;pointer-events:auto}
.sk-trk.sk-on{background:rgba(255,210,63,.3);outline:2px solid #ffd23f}.sk-trk span{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.sk-trk b{color:#ff9a9a;font-size:18px;padding:0 4px}
.sk-hr{height:2px;background:rgba(255,255,255,.18);border:0;margin:2px 0;width:100%}
.sk-pow{font-size:20px;padding:2px 12px}
.sk-combo{position:absolute;top:calc(env(safe-area-inset-top,0px) + 78px);left:0;right:0;text-align:center;font-size:22px;color:#ffd23f;text-shadow:0 3px 0 #000;pointer-events:none}
.sk-pop{position:absolute;left:0;right:0;top:34%;text-align:center;font-size:30px;text-shadow:0 3px 0 #000,0 0 14px rgba(255,200,80,.9);pointer-events:none;opacity:0;z-index:6}
.sk-pop.sk-on{animation:skPop 1.4s ease-out forwards}
@keyframes skPop{0%{opacity:0;transform:translateY(14px) scale(.8)}15%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}
.sk-hubrow{display:flex;gap:6px;justify-content:center;margin-top:10px;pointer-events:auto;flex-wrap:wrap}
.sk-hubrow .sk-chip{font-size:15px;position:relative;background:rgba(20,16,40,.7)}
.sk-dot{position:absolute;top:-5px;right:-5px;width:14px;height:14px;border-radius:50%;background:#ff3b3b;border:2px solid #fff}
.sk-rowc{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border-radius:14px;padding:8px 10px;font-size:15px;line-height:1.35}
.sk-rowc>div{flex:1}.sk-rowc small{display:block}
.sk-bar{height:8px;background:rgba(255,255,255,.2);border-radius:5px;overflow:hidden;margin-top:4px}.sk-bar i{display:block;height:100%;background:#52d36b}
.sk-rowc .sk-chip{flex:0 0 auto;font-size:14px}.sk-rowc .sk-chip:disabled{opacity:.45}
.sk-bal{display:flex;gap:8px;align-items:center;justify-content:center;font-size:22px}
.sk-shareimg{width:100%;border-radius:14px;display:block}
.sk-modal{align-items:center;justify-content:center;gap:14px;background:rgba(8,4,24,.72);pointer-events:auto}
.sk-modal h2{margin:0;font-size:44px;text-shadow:0 4px 0 #000}
.sk-modal .sk-big-score{font-size:60px;color:#ffd23f;text-shadow:0 4px 0 #8a3a05;line-height:1}
.sk-modal .sk-line{font-size:20px;text-shadow:0 2px 0 #000}
.sk-toast{position:absolute;left:50%;bottom:30%;transform:translateX(-50%);background:rgba(20,16,40,.9);border:2px solid #ffd23f;padding:8px 18px;border-radius:14px;font-size:18px;opacity:0;pointer-events:none;transition:opacity .2s;z-index:9;white-space:nowrap}
.sk-toast.sk-on{opacity:1}
.sk-hint{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);text-align:center;font-size:18px;text-shadow:0 2px 0 #000;opacity:0;pointer-events:none;transition:opacity .4s}
.sk-hint.sk-on{opacity:.95}
`;

// ---------------- three.js helpers (toon look) ----------------
const gradient = (() => {
  const t = new THREE.DataTexture(new Uint8Array([85, 165, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
const matCache = new Map();
function toonMat(color, extra) {
  const key = 'v' + VFX + '|' + color + (extra ? JSON.stringify(extra) : '');
  let m = matCache.get(key);
  if (!m) {
    if (VFX >= 1) {
      const o = Object.assign({ color: new THREE.Color(color) }, extra || {});
      delete o.gradientMap;
      if (o.roughness === undefined) o.roughness = 0.8;
      if (o.metalness === undefined) o.metalness = 0.05;
      if (o.envMapIntensity === undefined) o.envMapIntensity = 0.5;
      m = new THREE.MeshStandardMaterial(o);
    } else {
      m = new THREE.MeshToonMaterial(Object.assign({ color: new THREE.Color(color), gradientMap: gradient }, extra || {}));
    }
    matCache.set(key, m);
  }
  return m;
}
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1022, side: THREE.BackSide });
const geoCache = {};
const G = (k, f) => geoCache[k] || (geoCache[k] = f());
const box = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, s = 12) => G(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const sph = (r, ws = 14, hs = 10, ps = 0, pl = PI * 2, ts = 0, tl = PI) => G(`s${r},${ws},${hs},${ps},${pl},${ts},${tl}`, () => new THREE.SphereGeometry(r, ws, hs, ps, pl, ts, tl));
const cap = (r, l) => G(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 8));
const cone = (r, h, s = 10) => G(`n${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
const torus = (r, t, a = 8, b = 16) => G(`t${r},${t},${a},${b}`, () => new THREE.TorusGeometry(r, t, a, b));

let OUTLINE = true, SHADOW_ON = false;
function T(geo, color, x = 0, y = 0, z = 0, outline = true, extra) {
  const m = new THREE.Mesh(geo, toonMat(color, extra));
  m.position.set(x, y, z);
  if (outline && OUTLINE) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(1.08); m.add(o); }
  if (outline && SHADOW_ON) m.castShadow = true;
  return m;
}
function add(parent, ...kids) { kids.forEach((k) => parent.add(k)); return parent; }

const labelCache = {};
function labelTex(text, bg, fg, w = 256, h = 64) {
  const k = text + bg + fg + w;
  if (labelCache[k]) return labelCache[k];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(5, 5, w - 10, h - 10);
  x.fillStyle = fg; x.font = `900 ${Math.floor(h * 0.56)}px SKFont, Cairo, sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
  if (text.length > 13 && text.includes(' ')) {
    const ws = text.split(' '); let best = 1, bd = 1e9; for (let i = 1; i < ws.length; i++) { const d = Math.abs(ws.slice(0, i).join(' ').length - ws.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
    x.font = `900 ${Math.floor(h * 0.36)}px SKFont, Cairo, sans-serif`;
    x.fillText(ws.slice(0, best).join(' '), w / 2, h * 0.32 + 3, w - 24); x.fillText(ws.slice(best).join(' '), w / 2, h * 0.7 + 3, w - 24);
  } else x.fillText(text, w / 2, h / 2 + 3, w - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (labelCache[k] = t);
}
const planeGeo = {}, labelMat = {};
function labelPlane(text, bg, fg, w, h) {
  const k = text + bg + fg + w + h;
  const g = planeGeo[`${w},${h}`] || (planeGeo[`${w},${h}`] = new THREE.PlaneGeometry(w, h));
  const m = labelMat[k] || (labelMat[k] = new THREE.MeshBasicMaterial({ map: labelTex(text, bg, fg, 256, Math.round(256 * h / w)) }));
  return new THREE.Mesh(g, m);
}

// ---------------- characters ----------------
const shade = (hex, f = 0.72) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();
const faceTexCache = {};
function gear(def, head, ft, G_, hairC, K_) {
  if (G_ && !K_) {
    [-1, 1].forEach((sd) => {
      head.add(T(sph(0.05, 8, 6), '#ee8f8f', sd * 0.13, -0.07, -0.2, false)).children.at(-1).scale.set(1, 0.7, 0.4);
      const hp = T(torus(0.035, 0.008, 5, 12), '#ffc400', sd * 0.238, -0.1, 0, false); hp.rotation.y = PI / 2; head.add(hp);
      head.add(T(torus(0.07, 0.009, 8, 18), '#d9b34a', sd * 0.085, 0.03, -0.256, false));
      const br2 = T(box(0.085, 0.02, 0.02), '#d8d8d8', sd * 0.088, 0.115, -0.22, false); br2.rotation.z = -sd * 0.2; head.add(br2);
    });
    head.add(T(box(0.04, 0.012, 0.012), '#d9b34a', 0, 0.035, -0.258, false));
    [0.14, 0.17, 0.2].forEach((y) => { const w = T(box(0.16 - (y - 0.14), 0.007, 0.01), '#a8744f', 0, y + 0.0, -0.205, false); head.add(w); });
    [-1, 1].forEach((sd) => [0, 1].forEach((k) => { const w = T(box(0.03, 0.007, 0.01), '#a8744f', sd * 0.16, 0.0 - k * 0.025, -0.19, false); w.rotation.z = sd * (0.5 + k * 0.3); head.add(w); }));
    head.add(T(sph(0.04, 8, 6), '#ffd23f', 0.022, -0.118, -0.228, false)).children.at(-1).scale.set(0.5, 0.7, 0.3);
    const dc = T(sph(0.12, 10, 8), shade(def.skin, 0.97), 0, -0.19, -0.1, false); dc.scale.set(1, 0.55, 0.8); head.add(dc);
  }
  const cc = def.coverColor;
  const cover = def.hat && def.hat !== 'shades' && (def.cover === 'cap' || def.cover === 'turban') ? 'none' : def.cover;
  const hairBack = () => { head.add(T(sph(0.248, 16, 10, 0, PI, PI * 0.12, PI * 0.55), hairC, 0, 0.0, 0.01, false)); };
  if (cover === 'cap') {
    hairBack();
    head.add(C7.buildCover('cap', cc, 1));
    if (def.hair) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2, c = T(cone(0.04, 0.2, 5), '#1a1010', Math.cos(a) * 0.25, 0.05 + Math.sin(i * 2) * 0.03, Math.sin(a) * 0.2, false);
      c.rotation.z = -Math.cos(a) * 1.2; c.rotation.x = Math.sin(a) * 1.2; head.add(c);
    }
  } else if (cover === 'granny') {
    const w = T(sph(0.272, 18, 14, 0, PI * 2, 0, PI * 0.62), cc, 0, 0.03, 0.04); w.scale.set(1.02, 1.0, 1.02); head.add(w);
    const nb = T(torus(0.205, 0.04, 6, 18), shade(cc, 0.85), 0, 0.09, -0.04, false); nb.rotation.x = PI / 2 - 0.35; head.add(nb);
    [-1, 1].forEach((sd) => { const k = T(cone(0.07, 0.2, 7), cc, sd * 0.07, 0.3, 0.2); k.rotation.z = -sd * 1.0; k.rotation.x = 0.4; head.add(k); });
    head.add(T(sph(0.06, 8, 6), shade(cc, 0.8), 0, 0.28, 0.2, false));
    for (let i = 0; i < 12; i++) { const a = i * 2.1, y = 0.08 + (i % 5) * 0.05; head.add(T(sph(0.025, 5, 4), ['#ffd23f', '#ff6f91', '#7ed957'][i % 3], Math.sin(a) * 0.272 * 0.95, 0.12 + (i % 4) * 0.045, -Math.cos(a) * 0.272 * 0.62 + 0.03, false)); }
    [-1, 1].forEach((sd) => { const gh = T(sph(0.06, 8, 6), '#e8e8e8', sd * 0.12, 0.13, -0.2, false); gh.scale.set(1.3, 0.6, 0.5); head.add(gh); });
  } else if (cover === 'tarha') {
    head.add(C7.buildCover('tarha', cc, 1));
  } else if (cover === 'turban') {
    hairBack(); head.add(C7.buildCover('turban', cc, 1));
  } else if (cover === 'taqiya') {
    hairBack(); head.add(T(sph(0.24, 14, 8, 0, PI * 2, 0, PI * 0.4), cc, 0, 0.06, 0));
  } else if (def.bald) {
    head.add(T(sph(0.254, 18, 12, 0, PI * 2, 0, PI * 0.5), def.skin, 0, 0.02, 0.0, false));
    head.add(T(sph(0.256, 16, 10, 0, PI, PI * 0.36, PI * 0.2), hairC, 0, 0.0, 0.01, false));
  } else if (def.afro) {
    head.add(T(sph(0.34, 18, 14), hairC, 0, 0.17, 0.12));
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, e = 0.15 + (i % 6) * 0.22, rr = 0.3, x = Math.sin(a) * Math.cos(e) * rr, y = 0.17 + Math.sin(e) * rr, z = 0.12 + Math.cos(a) * Math.cos(e) * rr;
      if (z < -0.04 && y < 0.2) continue;
      head.add(T(sph(0.12, 8, 6), hairC, x, y, z, false));
    }
  } else if (!def.noHair || def.hairShort) {
    head.add(T(sph(0.25, 18, 12, 0, PI * 2, 0, ft ? PI * 0.2 : PI * 0.46), hairC, 0, 0.02, 0.0));
    hairBack();
  }
  if (def.longHair) {
    head.add(T(box(0.5, 0.52, 0.1), hairC, 0, -0.14, 0.2, false));
    [-1, 1].forEach((sd) => { const lk = T(box(0.07, 0.42, 0.16), hairC, sd * 0.235, -0.06, 0.05, false); lk.rotation.z = sd * 0.08; head.add(lk); });
    for (let i = 0; i < 5; i++) { const w = T(cone(0.04, 0.16, 5), hairC, -0.2 + i * 0.1, 0.27 + (i % 2) * 0.03, -0.02, false); w.rotation.z = (i - 2) * 0.28; head.add(w); }
  }
  if (def.goatee && !ft) {
    head.add(T(box(0.2, 0.04, 0.05), '#1a1410', 0, -0.062, -0.232, false));
    head.add(T(box(0.1, 0.1, 0.05), '#1a1410', 0, -0.17, -0.2, false));
  }
  if (def.beard && !ft) {
    const bd = T(sph(0.19, 12, 8), '#17110e', 0, -0.15, -0.1, false); bd.scale.set(1.12, 0.62, 0.85); head.add(bd);
    head.add(T(box(0.2, 0.035, 0.05), '#17110e', 0, -0.062, -0.234, false));
    [-1, 1].forEach((sd) => head.add(T(box(0.04, 0.15, 0.09), '#17110e', sd * 0.205, -0.04, -0.09, false)));
  }
  if (def.scarf) {
    const sc = T(torus(0.2, 0.055, 6, 16), def.scarf, 0, -0.3, -0.02); sc.rotation.x = PI / 2; head.add(sc);
    [-1, 1].forEach((sd, k) => { const tl = T(box(0.1, 0.46, 0.035), def.scarf, sd * 0.09, -0.55 - k * 0.03, -0.2, false); tl.rotation.x = 0.06; head.add(tl); });
  }
  if (def.necklace || def.medal) {
    const nc = T(torus(0.17, 0.012, 5, 18), def.necklace || def.medal, 0, -0.34, -0.03, false); nc.rotation.x = PI / 2; head.add(nc);
    head.add(T(sph(def.medal ? 0.06 : 0.04, 8, 6), def.necklace || def.medal, 0, -0.5, -0.19, false));
  }
  if (def.hat) {
    const hy = (cover === 'tarha' || cover === 'granny' ? 0.33 : cover === 'turban' ? 0.38 : cover === 'cap' ? 0.3 : 0.26), H = def.hat, hg = new THREE.Group(); head.add(hg);
    if (H !== 'shades') { const hh = C7.buildHat(H, 1); hh.position.y = cover === 'turban' ? 0.12 : (cover === 'tarha' || cover === 'granny' ? 0.05 : (cover === 'cap' ? 0.05 : 0)); head.add(hh); }
    if (H === 'shades') { add(hg, T(box(0.2, 0.075, 0.03), '#111', -0.085, 0.03, -0.245, false), T(box(0.2, 0.075, 0.03), '#111', 0.085, 0.03, -0.245, false), T(box(0.5, 0.02, 0.03), '#111', 0, 0.045, -0.235, false)); }
  }
}


function buildCharacterProc(def) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const rig = { root, body, legs: [], arms: [], def };
  const hairC = def.hairColor || '#3a2418';
  const G_ = !!def.granny;
  rig.shins = []; rig.fore = [];
  [-1, 1].forEach((s) => {
    const p = new THREE.Group(); p.position.set(s * 0.13, 0.78, 0);
    const sh = new THREE.Group(); sh.position.set(0, -0.3, 0);
    add(p, T(cap(0.1, 0.22), def.pants, 0, -0.16, 0), T(sph(0.1, 10, 8), shade(def.pants, 0.92), 0, -0.3, 0, false), sh);
    add(sh, T(cap(0.088, 0.2), def.pants, 0, -0.13, 0), T(cyl(0.104, 0.104, 0.07, 10), shade(def.pants), 0, -0.26, 0),
      T(box(0.2, 0.1, 0.34), def.shoe, 0, -0.34, -0.05), T(sph(0.1, 8, 6), def.shoe, 0, -0.33, -0.2),
      T(box(0.215, 0.045, 0.4), '#f4f1ea', 0, -0.4, -0.07), T(box(0.12, 0.02, 0.08), '#ffffff', 0, -0.285, -0.16, false),
      T(box(0.1, 0.012, 0.07), '#ffffff', 0, -0.275, -0.07, false));
    body.add(p); rig.legs.push(p); rig.shins.push(sh);
  });
  if (def.robe) {
    rig.robe = T(G_ ? cyl(0.27, 0.46, 0.9, 18) : cyl(0.23, 0.37, 0.92, 16), def.robe, 0, G_ ? 0.87 : 0.86, 0); body.add(rig.robe);
    if (G_) {
      for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 0.5 + (i % 7) * 0.11, r = 0.27 + 0.19 * (1.32 - y) / 0.9 + 0.006; const fl = T(sph(0.032, 6, 5), ['#ffd23f', '#ff8fb1', '#9be37a'][i % 3], Math.sin(a) * r, y, -Math.cos(a) * r, false); rig.robe.add(fl); fl.position.y -= 0.87; }
      const ap = T(box(0.44, 0.46, 0.04), '#f2e7cf', 0, 0.78, -0.4); ap.rotation.x = -0.12; body.add(ap);
      body.add(T(box(0.2, 0.12, 0.05), '#d9c9a0', 0, 0.72, -0.43, false));
    }
  }
  const tw = def.tight ? 0.18 : (G_ ? 0.26 : 0.205);
  body.add(T(cap(tw, 0.4), def.shirt, 0, 1.2, 0));
  if (!def.robe) { const bt = T(torus(tw - 0.005, 0.028, 6, 16), '#2b2118', 0, 0.98, 0); bt.rotation.x = PI / 2; body.add(bt); body.add(T(box(0.07, 0.06, 0.03), '#d9b34a', 0, 0.98, -tw - 0.01, false)); }
  if (!def.robe) { body.add(T(box(0.06, 0.07, 0.02), shade(def.shirt, 0.82), tw * 0.55, 1.28, -tw - 0.005, false)); for (let k = 0; k < 3; k++) body.add(T(sph(0.012, 5, 4), '#f3f3f3', 0, 1.34 - k * 0.12, -tw - 0.01, false)); }
  if (def.stripe) [1.18, 1.3].forEach((y) => { const r = T(torus(tw + 0.005, 0.018, 5, 16), def.stripe, 0, y, 0, false); r.rotation.x = PI / 2; body.add(r); });
  body.add(T(cyl(0.07, 0.085, 0.14, 10), def.skin, 0, 1.6, 0));
  const col = T(torus(0.1, 0.03, 6, 14), shade(def.shirt), 0, 1.5, 0, false); col.rotation.x = PI / 2; body.add(col);
  [-1, 1].forEach((s) => {
    const p = new THREE.Group(); p.position.set(s * (G_ ? 0.34 : 0.28), 1.48, 0);
    const fo = new THREE.Group(); fo.position.set(0, -0.28, 0);
    const sc = def.robe || def.shirt;
    add(p, T(sph(0.1, 10, 8), sc, 0, 0, 0), T(cap(0.068, 0.14), sc, 0, -0.15, 0), T(sph(0.07, 8, 6), sc, 0, -0.28, 0, false), fo);
    const cuff = T(torus(0.066, 0.022, 6, 12), shade(sc, 0.8), 0, -0.19, 0, false); cuff.rotation.x = PI / 2;
    add(fo, T(cap(0.062, 0.14), sc, 0, -0.1, 0), cuff, T(sph(0.078, 10, 8), def.skin, 0, -0.29, 0), T(sph(0.035, 6, 5), def.skin, s * 0.055, -0.27, -0.04, false));
    body.add(p); rig.arms.push(p); rig.fore.push(fo);
  });
  if (G_) {
    const sl = new THREE.Group(); sl.position.set(0, -0.36, -0.02);
    add(sl, T(box(0.12, 0.32, 0.05), '#e0457b', 0, 0, 0), T(box(0.07, 0.04, 0.056), '#5b3a22', 0, 0.05, 0, false), T(box(0.1, 0.05, 0.056), '#fff1f5', 0, 0.12, 0, false), T(box(0.126, 0.01, 0.056), '#5b3a22', 0, 0.0, 0, false));
    rig.fore[0].add(sl);
  }
  if (def.bag) {
    const bag = new THREE.Group(); bag.position.set(0, -0.68, 0);
    add(bag, T(box(0.3, 0.22, 0.2), '#c0392b', 0, 0, 0), T(torus(0.12, 0.02, 6, 12), '#6b3a1a', 0, 0.14, 0), T(box(0.32, 0.05, 0.22), '#8a2a20', 0, 0.1, 0, false));
    rig.fore[1].add(bag); bag.position.set(0, -0.42, 0);
  }
  const head = new THREE.Group(); head.position.set(0, 1.84, 0); body.add(head); rig.head = head;
  head.add(T(sph(0.235, 20, 16), def.skin, 0, 0, 0));
  [-1, 1].forEach((s) => head.add(T(sph(0.045, 8, 6), def.skin, s * 0.232, -0.01, 0.0, false)));
  const ft = def.faceKey && faceTexCache[def.faceKey];
  if (ft) {
    const m = new THREE.Mesh(sph(0.238, 28, 22, 3 * PI / 2 - 1.05, 2.1, PI / 2 - 0.95, 1.9), new THREE.MeshToonMaterial({ map: ft, gradientMap: gradient, transparent: true, depthWrite: true, alphaTest: 0.02 }));
    head.add(m);
  } else {
    [-1, 1].forEach((s) => {
      head.add(T(sph(0.052, 10, 8), '#ffffff', s * 0.085, 0.03, -0.2, false));
      head.add(T(sph(0.03, 8, 6), def.eyeColor || '#2a1608', s * 0.085, 0.03, -0.242, false));
      head.add(T(sph(0.011, 5, 4), '#ffffff', s * 0.09, 0.04, -0.268, false));
      const br = T(box(0.075, 0.018, 0.02), '#1a1010', s * 0.088, 0.1, -0.215, false); br.rotation.z = -s * 0.15; head.add(br);
    });
    head.add(T(sph(0.03, 6, 5), shade(def.skin, 0.9), 0, -0.02, -0.235, false));
    const sm = T(torus(0.05, 0.011, 5, 12, PI), '#6a2a1a', 0, -0.075, -0.222, false); sm.rotation.z = PI; head.add(sm);
    if (def.teeth) head.add(T(box(0.07, 0.05, 0.02), '#fff', 0, -0.12, -0.226, false));
    if (def.mustache) head.add(T(box(0.18, 0.04, 0.05), '#1a1010', 0, -0.055, -0.226, false));
    if (def.glasses) [-1, 1].forEach((s) => head.add(T(torus(0.062, 0.012, 6, 14), '#111', s * 0.085, 0.03, -0.248, false)));
  }
  gear(def, head, ft, G_, hairC, false);
  root.userData.rig = rig;
  return rig;
}

// ---------------- Kenney rigged characters (CC0) ----------------
const K = { ready: false, gltf: null, img: {}, skinCache: {} };
async function loadK() {
  try {
    const bin = atob(KA.char), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    K.gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer, '', res, rej));
    await Promise.all(['m', 'f', 'c'].map((k) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { K.img[k] = i; res(); }; i.onerror = rej; i.src = KA[k]; })));
    K.ready = true;
  } catch (e) { K.ready = false; }
  try {
    const u8 = (b64) => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a.buffer; };
    const img = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const mkTex = (im) => { const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    K.tB = mkTex(await img(KB.cmB)); K.tC = mkTex(await img(KB.cmC)); K.bGeo = {}; K.cars = {}; K.bMats = {};
    const ld = new GLTFLoader(), parse = (b64) => new Promise((res, rej) => ld.parse(u8(b64), '', res, rej));
    for (const n in KB.bld) { const g = await parse(KB.bld[n]); let m = null; g.scene.traverse((o) => { if (o.isMesh && !m) m = o; }); m.updateWorldMatrix(true, false); const geo = m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); geo.deleteAttribute('tangent'); geo.computeBoundingBox(); const bb = geo.boundingBox.clone(); geo.translate(-(bb.max.x + bb.min.x) / 2, -bb.min.y, -(bb.max.z + bb.min.z) / 2); K.bGeo[n] = { geo, w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y, d: bb.max.z - bb.min.z }; }
    for (const n in KB.car) { const g = await parse(KB.car[n]); g.scene.traverse((o) => { if (o.isMesh) { o.geometry.deleteAttribute('tangent'); o.frustumCulled = false; } }); const bb = new THREE.Box3().setFromObject(g.scene); K.cars[n] = { scene: g.scene, w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y, d: bb.max.z - bb.min.z }; }
    K.bReady = true;
  } catch (e) { K.bReady = false; }
}
const KBASE = { lembi: 'm', atata: 'm', bouha: 'c', hassan: 'c', salma: 'f', salah: 'c', atata2: 'f', lembi2: 'm', hdabour: 'm' };
const KREF = { m: { shirt: 0.55, pants: 0.3 }, f: { shirt: 0.12, pants: 0.1 }, c: { shirt: 0.95, pants: 0.95 } };
const hexRGB = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
function kSkin(def) {
  const LK = def.look || null;
  const base = LK ? (LK.gender === 'g' ? 'f' : 'm') : (KBASE[def.id] || (def.female ? 'f' : 'm'));
  const key = [base, def.skin, def.shirt, def.pants, def.hairColor || '', LK ? [LK.shoe, LK.eye, LK.outfit].join(',') : ''].join('|');
  if (K.skinCache[key]) return K.skinCache[key];
  K.skinOrder = K.skinOrder || [];
  while (K.skinOrder.length >= 40) { const old = K.skinOrder.shift(); if (K.skinCache[old]) { K.skinCache[old].dispose(); delete K.skinCache[old]; } }
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.drawImage(K.img[base], 0, 0, N, N);
  const id = x.getImageData(0, 0, N, N), d = id.data, sk = hexRGB(def.skin || '#d9a06b'), sh = hexRGB(def.shirt || '#f4c20d'), pa = hexRGB(def.pants || '#2c4a8a'), hr = def.hairColor ? hexRGB(def.hairColor) : null, shoeC = LK ? hexRGB(LK.shoe) : null;
  const ref = KREF[base];
  for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) {
    const i = (yy * N + xx) * 4, r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), L = (0.3 * r + 0.59 * g + 0.11 * b) / 255, sat = mx ? (mx - mn) / mx : 0;
    let h = 0; if (mx !== mn) { const dd = mx - mn; h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60; if (h < 0) h += 360; }
    const fx = xx / N, fy = yy / N;
    if (h >= 12 && h <= 34 && sat > 0.3 && L > 0.38) { const k = L / 0.58, gy = (sk[0] + sk[1] + sk[2]) / 3; d[i] = Math.min(255, (sk[0] * 0.82 + gy * 0.18) * k); d[i + 1] = Math.min(255, (sk[1] * 0.82 + gy * 0.18) * k); d[i + 2] = Math.min(255, (sk[2] * 0.82 + gy * 0.18) * k); continue; }
    let tg = null, rf = 0;
    if (fx < 0.64 && fy > 0.48) { tg = sh; rf = ref.shirt; } else if (fx > 0.6 && fy > 0.74) { tg = pa; rf = ref.pants; } else if (hr && fx < 0.64 && fy < 0.31 && (L < 0.35 || (h > 140 && h < 200 && sat > 0.35)) && !(LK && CR.protectedPx(xx, yy))) { tg = hr; rf = 0.12; }
    else if (shoeC && fx > 0.63 && fx < 0.82 && fy > 0.12 && fy < 0.52 && sat > 0.3 && L < 0.85) { tg = shoeC; rf = 0.45; }
    if (tg) { const k = Math.max(0.15, Math.min(1.35, 1.0 + (L - rf) * 0.85)); d[i] = Math.min(255, tg[0] * k); d[i + 1] = Math.min(255, tg[1] * k); d[i + 2] = Math.min(255, tg[2] * k); }
  }
  x.putImageData(id, 0, 0);
  if (LK) CR.paintEyes(x, LK, base === 'f');
  if (def.granny) {
    x.strokeStyle = 'rgba(120,70,40,0.55)'; x.lineWidth = 1.3; x.lineCap = 'round';
    [[88, 140, 186], [93, 142, 184], [98, 146, 181]].forEach(([yy, a, b]) => { x.beginPath(); x.moveTo(a, yy); x.quadraticCurveTo((a + b) / 2, yy - 3, b, yy); x.stroke(); });
    [[133, 110, 126, 113], [133, 118, 126, 121], [196, 110, 203, 113], [196, 118, 203, 121], [160, 150, 150, 156], [173, 150, 183, 156]].forEach(([a, b, c2, d2]) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d2); x.stroke(); });
    x.fillStyle = 'rgba(235,110,110,0.35)'; [[139, 130], [192, 130]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 8, 0, 6.3); x.fill(); });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  K.skinOrder.push(key);
  return (K.skinCache[key] = t);
}
const kBMat = (col) => K.bMats[col] || (K.bMats[col] = new THREE.MeshToonMaterial({ map: K.tB, color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.45), gradientMap: gradient }));
let realCar = null; // photoreal car model (Khronos CarConcept), loaded in the background
new GLTFLoader().load('./realcar.glb', (gl) => {
  gl.scene.traverse((m) => { if (!m.isMesh) return; m.castShadow = true; const t = m.material; if (t.transmission) { t.transmission = 0; t.transparent = true; t.opacity = 0.45; } });
  realCar = gl.scene;
}, undefined, (e) => console.warn(e));
function kCar(name, tint, len) {
  if (realCar && VFX >= 1 && name === 'taxi') {
    const o = realCar.clone(true), box = new THREE.Box3().setFromObject(o), s = box.getSize(new THREE.Vector3()), c0 = box.getCenter(new THREE.Vector3()), k = len / s.z;
    o.position.set(-c0.x * k, -box.min.y * k, -c0.z * k); o.scale.setScalar(k);
    const g = new THREE.Group(); g.add(o); return { g, w: s.x * k, h: s.y * k, d: len };
  }
  const c = K.cars[name], o = c.scene.clone(true), sc = len / c.d;
  const coat = !FX.size || fxOn('flake') || fxOn('dyn') || VFX >= 2;
  const mat = VFX >= 1
    ? (coat
      ? new THREE.MeshPhysicalMaterial({ map: K.tC, color: new THREE.Color(tint || '#ffffff'), roughness: 0.28, metalness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, clearcoatNormalMap: flakeMap(), clearcoatNormalScale: new THREE.Vector2(fxOn('flake') ? 1.1 : 0.4, fxOn('flake') ? 1.1 : 0.4), envMapIntensity: 1.25 })
      : new THREE.MeshStandardMaterial({ map: K.tC, color: new THREE.Color(tint || '#ffffff'), roughness: 0.45, metalness: 0.25 }))
    : new THREE.MeshToonMaterial({ map: K.tC, color: new THREE.Color(tint || '#ffffff'), gradientMap: gradient });
  if (VFX >= 2 || fxOn('dyn')) REFL.push(mat);
  mat.userData.own = true; if (VFX >= 1) rim(mat); o.traverse((m) => { if (m.isMesh) m.material = mat; }); o.scale.setScalar(sc); o.rotation.y = PI;
  const g = new THREE.Group(); g.add(o); return { g, w: c.w * sc, h: c.h * sc, d: len };
}
const KW = 0.54; // world scale of Kenney bones
const CH = { outline: () => OUTLINE, low: () => !OUTLINE, faceTexCache, THREE, T, box, cyl, sph, cone, torus, cap, shade, PI, mat: (c, ds) => toonMat(c, ds ? { side: THREE.DoubleSide } : undefined) };
let H8 = null;
function buildK(def) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const G_ = !!def.granny, obj = skeletonClone(K.gltf.scene);
  const KS = 0.0054 * (def.look ? CR.bodyScale(def.look).h.s : 1); const WD = def.wide || 1; obj.scale.set(KS * (G_ ? 1.12 : WD), KS * (G_ ? 0.9 : (WD > 1 ? 0.96 : 1)), KS * (G_ ? 1.12 : WD)); obj.rotation.y = PI; body.add(obj);
  const mat = new THREE.MeshToonMaterial({ map: kSkin(def), gradientMap: gradient });
  const bones = {};
  obj.traverse((o) => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; } if (o.isBone) bones[o.name] = o; });
  const mixer = new THREE.AnimationMixer(obj), act = {};
  K.gltf.animations.forEach((c) => { const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(c.name === 'run' ? 1 : 0); act[c.name] = a; });
  const rig = { root, body, def, k: true, mixer, act, bones, w: { run: 1, jump: 0, idle: 0 }, airT: 0 };
  rig.head = bones.Head;
  // head gear (hats, scarf, caps, glasses) from the shared procedural parts
  const hg = new THREE.Group(); const KG = (typeof window !== 'undefined' && window.__KG) || { y: 0.3, z: 0, s: 1.0 }; hg.position.set(0, KG.y / KW, KG.z / KW); hg.rotation.y = PI; hg.scale.setScalar(KG.s / KW); bones.Head.add(hg);
  const hairC = def.hairColor || '#3a2418', ft = def.faceKey && faceTexCache[def.faceKey];
  if (def.look) { gear(Object.assign({}, def, CR.gearFlags(def.look, def.cover)), hg, ft, G_, hairC, true); CR.dressHead(hg, def.look, hairC, CH); }
  else gear(def, hg, ft, G_, hairC, true);
  if (def.look) { rig.bodyS = CR.bodyScale(def.look); CR.applyBody(rig); CR.dressBody(rig, def.look, def, CH); }
  if (ft) { const m = new THREE.Mesh(sph(0.262, 28, 22, 3 * PI / 2 - 0.95, 1.9, PI / 2 - 0.8, 1.6), new THREE.MeshToonMaterial({ map: ft, gradientMap: gradient, transparent: true, alphaTest: 0.02 })); m.position.set(0, -0.03, 0.02); hg.add(m); }
  if (def.glasses || G_) [-1, 1].forEach((s) => hg.add(T(torus(0.072, 0.012, 6, 14), G_ ? '#d9b34a' : '#111', s * 0.1, 0.02, -0.268, false)));
  // long dress / robe following the hips
  if (def.robe) {
    const rg = new THREE.Group(); rg.scale.setScalar(1 / KW); rg.rotation.y = PI; bones.Hips.add(rg);
    const R0 = G_ ? 0.25 : 0.27, R1 = G_ ? 0.4 : 0.4, RL = G_ ? 0.56 : 0.78;
    const rb = T(cyl(R0, R1, RL, 18), def.robe, 0, G_ ? -0.06 : -0.18, 0); rg.add(rb); rig.robe = rb;
    if (def.dots) for (let i = 0; i < 34; i++) { const a = i * 2.4, yy = -0.52 + (i % 11) * 0.058, r = R0 + (R1 - R0) * (0.21 - yy) / RL + 0.012; rg.add(T(sph(0.026, 6, 5), def.dots, Math.sin(a) * r, yy, -Math.cos(a) * r, false)); }
    if (def.sash) { const sh = T(torus(R0 + 0.03, 0.045, 6, 18), def.sash, 0, 0.1, 0); sh.rotation.x = PI / 2; rg.add(sh); }
    if (G_) {
      for (let i = 0; i < 18; i++) { const a = i * 2.4, yy = -0.3 + (i % 6) * 0.09, r = R0 + (R1 - R0) * (0.22 - yy) / RL + 0.012; rg.add(T(sph(0.034, 6, 5), ['#ffd23f', '#ff8fb1', '#9be37a'][i % 3], Math.sin(a) * r, yy, -Math.cos(a) * r, false)); }
      const ap = T(box(0.34, 0.4, 0.04), '#f2e7cf', 0, -0.12, -0.37); ap.rotation.x = -0.1; rg.add(ap); rg.add(T(box(0.18, 0.1, 0.05), '#d9c9a0', 0, -0.2, -0.4, false));
    }
  }
  if (G_) {
    const sl = new THREE.Group(); sl.position.set(0.3 / KW, 0.0, 0.02); sl.rotation.z = PI / 2; sl.scale.setScalar(1 / KW);
    add(sl, T(box(0.12, 0.32, 0.05), '#e0457b', 0, 0, 0), T(box(0.07, 0.04, 0.056), '#5b3a22', 0, 0.05, 0, false), T(box(0.1, 0.05, 0.056), '#fff1f5', 0, 0.12, 0, false), T(box(0.126, 0.01, 0.056), '#5b3a22', 0, 0, 0, false));
    bones.RightHand.add(sl); rig.slip = sl;
    const bag = new THREE.Group(); bag.position.set(0.22 / KW, 0, 0); bag.scale.setScalar(1 / KW);
    add(bag, T(box(0.3, 0.22, 0.2), '#c0392b', 0, 0, 0), T(torus(0.12, 0.02, 6, 12), '#6b3a1a', 0, 0.14, 0), T(box(0.32, 0.05, 0.22), '#8a2a20', 0, 0.1, 0, false));
    bones.LeftHand.add(bag);
  }
  root.userData.rig = rig;
  return rig;
}
function buildCharacter(def) {
  if (def.animal) return CR.buildAnimal(def, CH);
  if (def.look) { try { return C7.buildV7(def, CH); } catch (e) { console.error('v7 build failed, using old body', e); } }
  return K.ready ? buildK(def) : buildCharacterProc(def);
}
function killRig(r) { try { if (r && r.dispose) r.dispose(); else if (r && r.root) C7.disposeTree(r.root); } catch (e) { /* ignore */ } }
function animateK(rig, fac, mode, style, dt) {
  const w = rig.w, tgt = { run: 0, jump: 0, idle: 0 };
  tgt[mode === 'run' ? 'run' : mode === 'jump' ? 'jump' : mode === 'slide' ? 'jump' : 'idle'] = 1;
  const k = dt === undefined ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 14);
  let sum = 0; for (const n in w) { w[n] += (tgt[n] - w[n]) * k; sum += w[n]; }
  for (const n in w) rig.act[n].setEffectiveWeight(w[n] / (sum || 1));
  rig.act.run.timeScale = Math.max(0.5, style.cadence / 11) * fac * 1.1;
  if (mode === 'jump') rig.airT += dt || 0; else if (mode !== 'slide') rig.airT = 0;
  rig.act.jump.paused = true; rig.act.jump.time = Math.min(0.45, rig.airT * 1.2 + 0.05);
  if (mode === 'slide') rig.act.jump.time = 0.32;
  if (dt === undefined) { rig.act.run.time = 0.05 + fac * 0.3; rig.mixer.update(0); } else rig.mixer.update(dt);
  const tg = rig.tg || (rig.tg = { bx: 0, by: 0 });
  tg.bx = mode === 'slide' ? 1.15 : mode === 'hit' ? -1.3 : 0; tg.by = mode === 'slide' ? 0.35 : mode === 'hit' ? 0.2 : 0;
  const kk = dt === undefined ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 16);
  rig.cbx = (rig.cbx || 0) + (tg.bx - (rig.cbx || 0)) * kk; rig.cby = (rig.cby || 0) + (tg.by - (rig.cby || 0)) * kk;
  rig.body.rotation.x = rig.cbx; rig.body.position.y = rig.cby;
  if (rig.slip) {
    const tt = (rig.t = (rig.t || 0) + (dt || 0)), up = mode === 'run' || mode === 'jump' ? 1 : 0; rig.up = (rig.up || 0) + (up - (rig.up || 0)) * kk;
    const KG2 = (typeof window !== 'undefined' && window.__KA) || { a: 1.35, b: 0.7 };
    rig.bones.RightArm.rotateZ(KG2.a * rig.up); rig.bones.RightForeArm.rotateZ((KG2.b + Math.sin(tt * 14) * 0.25) * rig.up);
  }
  if (rig.bodyS) CR.applyBody(rig);
}

function animateChar(rig, fac, mode, style, dt) {
  if (rig.k7) return C7.animateV7(rig, fac, mode, style, dt);
  if (rig.animal) return CR.animateAnimal(rig, fac, mode, style, dt);
  if (rig.k) return animateK(rig, fac, mode, style, dt);
  const { legs, arms, body, shins, fore, head } = rig;
  const s = style, tg = rig.tg || (rig.tg = {});
  const gr = rig.def.granny;
  if (dt === undefined) { rig.ph = fac * s.cadence; } else if (mode === 'run') rig.ph = (rig.ph || 0) + dt * s.cadence * fac;
  const ph = rig.ph || 0;
  if (mode === 'run') {
    const sn = Math.sin(ph), cs = Math.cos(ph);
    const lA = s.leg, kf = (x) => (0.18 + 1.0 * Math.max(0, x)) * Math.min(1, lA + 0.2);
    tg.l0 = sn * lA; tg.l1 = -sn * lA; tg.s0 = -kf(cs); tg.s1 = -kf(-cs);
    tg.a0 = -sn * s.arm; tg.a1 = sn * s.arm;
    const ef = (x) => (0.45 + 0.7 * Math.max(0, x)) * Math.min(1, s.arm + 0.5);
    tg.f0 = ef(sn); tg.f1 = ef(-sn);
    tg.z0 = s.armOut * (0.6 + 0.4 * Math.sin(ph * 1.3)); tg.z1 = -s.armOut * (0.6 + 0.4 * Math.cos(ph * 1.3));
    tg.by = (0.5 + 0.5 * Math.cos(2 * ph)) * s.bounce;
    tg.bx = -s.lean + Math.sin(2 * ph) * 0.02; tg.bz = sn * s.sway; tg.by2 = sn * (0.1 + s.sway * 0.6);
    tg.hx = s.lean * 0.9 + Math.cos(2 * ph) * 0.03; tg.hz = -tg.bz * 0.7; tg.hy = -tg.by2 * 0.7;
    if (gr) { tg.a0 = 1.5 + 0.3 * Math.sin(ph * 2.0); tg.f0 = 1.1 + 0.4 * Math.sin(ph * 2.0 + 1); tg.z0 = 0.15; tg.hx = s.lean * 0.5 + 0.1; }
    if (rig.robe) rig.robe.rotation.z = sn * 0.07;
  } else if (mode === 'jump') {
    tg.l0 = 0.95; tg.l1 = -0.45; tg.s0 = -1.1; tg.s1 = -0.35; tg.a0 = -2.5; tg.a1 = -2.4; tg.f0 = 0.35; tg.f1 = 0.35; tg.z0 = 0.3; tg.z1 = -0.3;
    tg.by = 0; tg.bx = -0.12; tg.bz = 0; tg.by2 = 0; tg.hx = 0.15; tg.hz = 0; tg.hy = 0;
    if (gr) { tg.a0 = 2.4; tg.f0 = 0.5; }
  } else if (mode === 'slide') {
    tg.l0 = -1.5; tg.l1 = -1.45; tg.s0 = -0.2; tg.s1 = -0.3; tg.a0 = -2.2; tg.a1 = -2.2; tg.f0 = 0.3; tg.f1 = 0.3; tg.z0 = 0; tg.z1 = 0;
    tg.bx = 1.25; tg.by = 0.55; tg.bz = 0; tg.by2 = 0; tg.hx = -1.0; tg.hz = 0; tg.hy = 0;
  } else if (mode === 'hit') {
    tg.l0 = 0.6; tg.l1 = -0.6; tg.s0 = -0.4; tg.s1 = -0.7; tg.a0 = 1.0; tg.a1 = -1.0; tg.f0 = 0.3; tg.f1 = 0.2; tg.z0 = 0.8; tg.z1 = -0.8;
    tg.bx = -1.35; tg.by = 0.2; tg.bz = 0; tg.by2 = 0; tg.hx = 0.4; tg.hz = 0.2; tg.hy = 0;
  }
  const k = dt === undefined || !rig.init ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * (mode === 'run' ? 30 : 16));
  const c = rig.cur || (rig.cur = {});
  for (const n in tg) c[n] = c[n] === undefined ? tg[n] : c[n] + (tg[n] - c[n]) * k;
  rig.init = dt !== undefined;
  legs[0].rotation.x = c.l0; legs[1].rotation.x = c.l1; shins[0].rotation.x = c.s0; shins[1].rotation.x = c.s1;
  arms[0].rotation.x = c.a0; arms[1].rotation.x = c.a1; fore[0].rotation.x = c.f0; fore[1].rotation.x = c.f1;
  arms[0].rotation.z = c.z0; arms[1].rotation.z = c.z1;
  body.position.y = c.by; body.rotation.x = c.bx; body.rotation.z = c.bz; body.rotation.y = c.by2;
  head.rotation.x = c.hx; head.rotation.z = c.hz; head.rotation.y = c.hy;
}

// ---------------- obstacles ----------------
function wheel(r, w, x, y, z) { const m = T(cyl(r, r, w, 12), '#1a1a1a', x, y, z); m.rotation.z = PI / 2; return m; }

const OBSTACLE_BUILD = {
  tuktuk() {
    const g = new THREE.Group(), c = pick(['#2e8b57', '#e8b923', '#2d6fb3', '#d1495b']);
    add(g, T(box(1.1, 0.65, 1.7), c, 0, 0.6, 0.1), T(box(0.8, 0.45, 0.5), c, 0, 0.55, -0.85),
      T(box(1.2, 0.1, 1.5), '#222', 0, 1.42, 0.2), T(box(1.05, 0.75, 0.06), '#9fd8ee', 0, 1.0, -0.45),
      wheel(0.28, 0.18, 0, 0.28, -1.0), wheel(0.28, 0.2, -0.55, 0.28, 0.55), wheel(0.28, 0.2, 0.55, 0.28, 0.55),
      T(sph(0.1, 8, 6), '#fff6a0', 0, 0.7, -1.12, false, { emissive: '#ffe35a' }));
    [-1, 1].forEach((s) => g.add(T(box(0.06, 0.8, 0.06), '#222', s * 0.58, 1.0, -0.4), T(box(0.06, 0.8, 0.06), '#222', s * 0.58, 1.0, 0.9)));
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.3, d: 2.2, h: 1.35, b: 0 }] };
  },
  microbus() {
    if (K.bReady) {
      const nm = pick(['van', 'van', 'delivery', 'taxi']), len = nm === 'delivery' ? 4.3 : 4.1, k = kCar(nm, nm === 'taxi' ? '#ffffff' : pick(['#ffffff', '#f3e7c4', '#cfe3f5']), len);
      return { g: k.g, boxes: [{ dx: 0, dz: 0, w: k.w + 0.1, d: len + 0.2, h: k.h, b: 0 }] };
    }
    const g = new THREE.Group(), c = pick(['#f2f2f2', '#e8e1c5', '#d8e6f2']);
    add(g, T(box(1.8, 1.0, 4.2), c, 0, 0.8, 0), T(box(1.7, 0.6, 3.9), c, 0, 1.55, 0.1),
      T(box(1.84, 0.5, 3.3), '#27374a', 0, 1.5, 0.2), T(box(1.86, 0.18, 4.22), '#e0a31b', 0, 0.9, 0),
      T(box(1.6, 0.12, 3.4), '#cfcfcf', 0, 1.9, 0.1), T(box(1.5, 0.3, 1.5), '#6b4a2a', 0, 2.1, 0.3),
      wheel(0.38, 0.26, -0.9, 0.38, -1.3), wheel(0.38, 0.26, 0.9, 0.38, -1.3), wheel(0.38, 0.26, -0.9, 0.38, 1.3), wheel(0.38, 0.26, 0.9, 0.38, 1.3),
      T(sph(0.12, 8, 6), '#fff6a0', -0.6, 0.85, -2.12, false, { emissive: '#ffe35a' }), T(sph(0.12, 8, 6), '#fff6a0', 0.6, 0.85, -2.12, false, { emissive: '#ffe35a' }));
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.9, d: 4.4, h: 2.3, b: 0 }] };
  },
  karo() {
    const g = new THREE.Group();
    add(g, T(box(1.3, 0.14, 2.3), '#8a5a2b', 0, 0.75, 0.9), T(box(0.1, 0.4, 2.3), '#6b4220', -0.65, 0.95, 0.9), T(box(0.1, 0.4, 2.3), '#6b4220', 0.65, 0.95, 0.9),
      T(box(1.3, 0.4, 0.1), '#6b4220', 0, 0.95, 2.0), wheel(0.5, 0.12, -0.72, 0.5, 1.0), wheel(0.5, 0.12, 0.72, 0.5, 1.0),
      T(box(0.9, 0.35, 0.9), '#e8c25b', 0, 1.1, 1.3), T(box(0.8, 0.3, 0.7), '#7fb04a', 0.1, 1.4, 1.1));
    const d = new THREE.Group(); d.position.set(0, 0, -1.6);
    add(d, T(box(0.55, 0.65, 1.1), '#8a8a92', 0, 1.0, 0), T(box(0.35, 0.4, 0.5), '#7a7a82', 0, 1.35, -0.7), T(box(0.2, 0.2, 0.25), '#c9c0b0', 0, 1.25, -1.0),
      T(cone(0.07, 0.3, 5), '#6a6a72', -0.1, 1.68, -0.65), T(cone(0.07, 0.3, 5), '#6a6a72', 0.1, 1.68, -0.65));
    [[-0.2, -0.4], [0.2, -0.4], [-0.2, 0.4], [0.2, 0.4]].forEach(([x, z]) => d.add(T(box(0.12, 0.7, 0.12), '#6a6a72', x, 0.35, z)));
    g.add(d);
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.5, d: 4.8, h: 1.2, b: 0 }] };
  },
  kebda() {
    const g = new THREE.Group();
    add(g, T(box(1.3, 0.8, 1.8), '#3b6fb6', 0, 0.8, 0), T(box(1.2, 0.5, 1.6), '#bfe6f4', 0, 1.45, 0, true, { transparent: true, opacity: 0.8 }),
      T(box(1.35, 0.08, 1.9), '#e8e8e8', 0, 1.22, 0), wheel(0.4, 0.1, -0.7, 0.4, 0.3), wheel(0.4, 0.1, 0.7, 0.4, 0.3),
      T(cyl(0.04, 0.04, 1.3, 6), '#555', 0.5, 2.1, 0.6), T(cone(1.2, 0.5, 12), '#e84a5f', 0.5, 2.9, 0.6), T(box(0.5, 0.25, 0.5), '#7a2c2c', 0, 1.4, 0, false));
    const l = labelPlane('كبدة', '#ffffff', '#b3171a', 1.1, 0.4); l.position.set(0, 0.85, -0.91); l.rotation.y = PI; g.add(l);
    const l2 = labelPlane('كبدة', '#ffffff', '#b3171a', 1.1, 0.4); l2.position.set(0, 0.85, 0.91); g.add(l2);
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.4, d: 2.0, h: 1.35, b: 0 }] };
  },
  barrier() {
    const g = new THREE.Group();
    add(g, T(box(0.1, 0.9, 0.5), '#555', -0.8, 0.45, 0), T(box(0.1, 0.9, 0.5), '#555', 0.8, 0.45, 0));
    for (let i = 0; i < 4; i++) g.add(T(box(0.45, 0.3, 0.12), i % 2 ? '#ffffff' : '#d62828', -0.68 + i * 0.45, 0.78, 0));
    g.add(T(sph(0.1, 8, 6), '#ffb300', -0.8, 1.0, 0, false, { emissive: '#ff9900' }), T(sph(0.1, 8, 6), '#ffb300', 0.8, 1.0, 0, false, { emissive: '#ff9900' }));
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.9, d: 0.6, h: 0.95, b: 0 }] };
  },
  pit() {
    const g = new THREE.Group();
    const hole = new THREE.Mesh(box(2.1, 0.06, 2.4), new THREE.MeshBasicMaterial({ color: 0x0a0806 })); hole.material.userData.own = true; hole.position.y = 0.04; g.add(hole);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; g.add(T(box(0.5, 0.14, 0.4), '#7a6a58', Math.cos(a) * 1.15, 0.07, Math.sin(a) * 1.3, false)); }
    g.add(T(cone(0.12, 0.35, 6), '#ff7a00', -1.2, 0.2, -1.4, false), T(cone(0.12, 0.35, 6), '#ff7a00', 1.2, 0.2, -1.4, false));
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.9, d: 2.0, h: 1.2, b: -1 }] };
  },
  sign() {
    const g = new THREE.Group();
    [-1.3, 1.3].forEach((x) => g.add(T(cyl(0.07, 0.07, 2.2, 8), '#555', x, 1.1, 0)));
    g.add(T(box(2.8, 0.95, 0.16), '#1c4f8a', 0, 1.55, 0));
    const t = pick(SIGN_TEXTS);
    const a = labelPlane(t, '#1c4f8a', '#ffffff', 2.6, 0.78); a.position.set(0, 1.55, 0.09); g.add(a);
    const b = labelPlane(t, '#1c4f8a', '#ffffff', 2.6, 0.78); b.position.set(0, 1.55, -0.09); b.rotation.y = PI; g.add(b);
    return { g, boxes: [{ dx: 0, dz: 0, w: 2.7, d: 0.5, h: 0.9, b: 1.1 }] };
  },
  dog() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const c = pick(['#8a6a4a', '#5a5a5e', '#c8a06a', '#3a3a3e']);
    const wl = [];
    add(inner, T(box(0.42, 0.42, 0.95), c, 0, 0.58, 0), T(box(0.32, 0.3, 0.32), c, 0, 0.88, -0.6),
      T(box(0.14, 0.12, 0.22), shade(c, 0.7), 0, 0.8, -0.82), T(box(0.08, 0.3, 0.08), shade(c, 0.8), 0, 0.8, 0.55));
    inner.children[3].rotation.x = -0.6;
    [-1, 1].forEach((s) => { const e = T(cone(0.07, 0.16, 4), c, s * 0.1, 1.1, -0.6); e.rotation.x = -0.2; inner.add(e); });
    [[-0.14, -0.32], [0.14, -0.32], [-0.14, 0.32], [0.14, 0.32]].forEach(([x, z]) => { const l = T(box(0.09, 0.55, 0.09), shade(c, 0.85), x, 0.28, z); inner.add(l); wl.push(l); });
    inner.rotation.y = -PI / 2;
    return { g, inner, wl, boxes: [{ dx: 0, dz: 0, w: 0.55, d: 1.0, h: 0.9, b: 0 }], cross: { sp: 4.6, sw: 13 } };
  },
  goat() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const c = pick(['#e8e8e2', '#c8c0b0', '#8a8a92']);
    const wl = [];
    add(inner, T(box(0.46, 0.5, 1.0), c, 0, 0.72, 0), T(box(0.28, 0.28, 0.36), c, 0, 1.1, -0.6),
      T(box(0.1, 0.14, 0.1), shade(c, 0.75), 0, 0.92, -0.68), T(box(0.07, 0.22, 0.07), shade(c, 0.8), 0, 0.95, 0.55));
    inner.children[3].rotation.x = 0.5;
    [-1, 1].forEach((s) => { const h = T(cyl(0.03, 0.05, 0.24, 5), '#6a5a48', s * 0.08, 1.32, -0.6); h.rotation.x = -0.5; inner.add(h); });
    [[-0.15, -0.34], [0.15, -0.34], [-0.15, 0.34], [0.15, 0.34]].forEach(([x, z]) => { const l = T(box(0.09, 0.6, 0.09), shade(c, 0.85), x, 0.3, z); inner.add(l); wl.push(l); });
    inner.rotation.y = -PI / 2;
    return { g, inner, wl, boxes: [{ dx: 0, dz: 0, w: 0.6, d: 1.05, h: 1.05, b: 0 }], cross: { sp: 2.8, sw: 9 }, wobble: 1 };
  },
  cat() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const c = pick(['#e8862b', '#5a5a5e', '#e8e8e2', '#8a6a4a']);
    const wl = [];
    add(inner, T(box(0.3, 0.3, 0.66), c, 0, 0.38, 0), T(sph(0.17, 8, 6), c, 0, 0.6, -0.42),
      T(box(0.05, 0.4, 0.05), shade(c, 0.85), 0, 0.62, 0.4));
    inner.children[2].rotation.x = 0.9;
    [-1, 1].forEach((s) => { const e = T(cone(0.05, 0.1, 4), c, s * 0.07, 0.76, -0.42); inner.add(e); });
    [[-0.09, -0.22], [0.09, -0.22], [-0.09, 0.22], [0.09, 0.22]].forEach(([x, z]) => { const l = T(box(0.06, 0.34, 0.06), shade(c, 0.85), x, 0.17, z); inner.add(l); wl.push(l); });
    inner.rotation.y = -PI / 2;
    return { g, inner, wl, boxes: [{ dx: 0, dz: 0, w: 0.4, d: 0.7, h: 0.55, b: 0 }], cross: { sp: 6.4, sw: 17 } };
  },
  moto() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const c = pick(['#c0392b', '#2a6ea8', '#3a3a42']);
    const w1 = T(torus(0.3, 0.1, 6, 12), '#1a1a1e', 0, 0.3, -0.75), w2 = T(torus(0.3, 0.1, 6, 12), '#1a1a1e', 0, 0.3, 0.75);
    add(inner, w1, w2, T(box(0.34, 0.3, 1.2), c, 0, 0.62, 0.1), T(box(0.3, 0.16, 0.5), '#2a2a30', 0, 0.82, 0.35),
      T(box(0.5, 0.06, 0.06), '#8a8e96', 0, 1.0, -0.62), T(sph(0.1, 7, 5), '#fff6a0', 0, 0.72, -0.95, false, { emissive: '#ffe35a' }));
    // rider
    add(inner, T(cap(0.16, 0.4), '#2a4a6a', 0, 1.2, 0.15), T(sph(0.17, 9, 7), '#d9a06b', 0, 1.62, 0.05), T(sph(0.18, 9, 7, 0, PI * 2, 0, PI * 0.5), '#c0392b', 0, 1.66, 0.05));
    const aR = T(cap(0.05, 0.3), '#2a4a6a', 0.22, 1.25, -0.3); aR.rotation.x = -1.1; inner.add(aR);
    const aL = T(cap(0.05, 0.3), '#2a4a6a', -0.22, 1.25, -0.3); aL.rotation.x = -1.1; inner.add(aL);
    inner.rotation.y = -PI / 2;
    return { g, inner, boxes: [{ dx: 0, dz: 0, w: 0.8, d: 2.1, h: 1.5, b: 0 }], cross: { sp: 8.5, sw: 0 }, lean: 1 };
  },
  manhole() {
    const g = new THREE.Group();
    const hole = new THREE.Mesh(cyl(0.85, 0.85, 0.06, 14), new THREE.MeshBasicMaterial({ color: 0x0a0806 })); hole.material.userData.own = true; hole.position.y = 0.05; g.add(hole);
    g.add(T(torus(0.85, 0.08, 6, 14), '#6a6a62', 0, 0.08, 0, false));
    const cov = T(cyl(0.7, 0.7, 0.06, 12), '#7a7a72', 1.3, 0.3, 0.4); cov.rotation.z = 1.25; g.add(cov);
    g.add(T(cone(0.12, 0.35, 6), '#ff7a00', -1.1, 0.2, -1.1, false));
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.5, d: 1.5, h: 1.2, b: -1 }] };
  },
  puddle() {
    const g = new THREE.Group();
    g.add(T(cyl(1.15, 1.15, 0.04, 14), '#3a7a9a', 0, 0.04, 0, false, { emissive: '#123a4a' }));
    g.add(T(torus(0.6, 0.03, 5, 12), '#6ab0d0', 0.2, 0.07, 0.1, false), T(torus(0.85, 0.03, 5, 12), '#5a9ac0', -0.3, 0.07, -0.2, false));
    g.children[1].rotation.x = PI / 2; g.children[2].rotation.x = PI / 2;
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.9, d: 1.9, h: 1.2, b: -1 }] };
  },
  scaffold() {
    const g = new THREE.Group();
    [-1.1, 1.1].forEach((x) => {
      add(g, T(box(0.09, 2.3, 0.09), '#b08030', x, 1.15, -0.7), T(box(0.09, 2.3, 0.09), '#b08030', x, 1.15, 0.7),
        T(box(0.07, 2.0, 0.07), '#b08030', x, 1.0, 0, false));
      g.children[g.children.length - 1].rotation.x = 0.78;
    });
    add(g, T(box(2.5, 0.12, 1.7), '#8a6a3a', 0, 2.05, 0), T(box(2.5, 0.5, 0.08), '#b08030', 0, 1.75, -0.8), T(box(2.5, 0.5, 0.08), '#b08030', 0, 1.75, 0.8));
    const p1 = T(cyl(0.07, 0.07, 2.4, 6), '#7a848c', 0, 2.3, 0.3); p1.rotation.z = PI / 2; g.add(p1);
    const bk = T(box(0.5, 0.3, 0.4), '#9a5a42', 0.6, 2.26, -0.3, false); g.add(bk);
    return { g, boxes: [{ dx: 0, dz: 0, w: 2.4, d: 1.7, h: 1.0, b: 1.05 }] };
  },
  walls() {
    const g = new THREE.Group(), c = pick(['#b0907a', '#9a7a68', '#c0a088']);
    [-1, 1].forEach((s) => {
      add(g, T(box(2.0, 2.3, 0.5), c, s * 1.75, 1.15, 0), T(box(2.04, 0.3, 0.54), shade(c, 0.75), s * 1.75, 2.4, 0));
      for (let i = 0; i < 3; i++) g.add(T(box(2.02, 0.06, 0.52), shade(c, 0.85), s * 1.75, 0.6 + i * 0.6, 0, false));
    });
    g.add(T(box(0.5, 0.9, 0.14), '#5a3a22', -0.55, 0.45, -0.2, false));
    return { g, boxes: [{ dx: -1.75, dz: 0, w: 2.0, d: 0.6, h: 2.3, b: 0 }, { dx: 1.75, dz: 0, w: 2.0, d: 0.6, h: 2.3, b: 0 }] };
  },
  dropper() {
    const g = new THREE.Group(), kind = pick(['basin', 'laundry', 'bread']), it = new THREE.Group();
    if (kind === 'basin') add(it, T(cyl(0.42, 0.34, 0.22, 12), '#8a9ab0', 0, 0, 0), T(cyl(0.36, 0.36, 0.05, 12), '#6ab0d8', 0, 0.1, 0, false));
    else if (kind === 'laundry') { const cl = pick(['#e84a5f', '#4adfff', '#ffd23f', '#7bd389']); add(it, T(box(0.7, 0.8, 0.06), cl, 0, 0, 0), T(box(0.5, 0.6, 0.06), pick(['#ffffff', '#ffd23f']), 0.1, -0.1, 0.05, false)); }
    else add(it, T(cyl(0.3, 0.3, 0.08, 10), '#d8a860', 0, 0, 0), T(cyl(0.28, 0.28, 0.04, 10), '#c08a48', 0, 0.06, 0, false));
    it.position.y = 5.4; g.add(it);
    const marker = new THREE.Mesh(cyl(0.6, 0.6, 0.03, 12), new THREE.MeshBasicMaterial({ color: 0x1a0a0a, transparent: true, opacity: 0.45 }));
    marker.material.userData.own = true; marker.position.y = 0.05; marker.scale.setScalar(0.4); g.add(marker);
    return { g, dropping: { kind, it, marker, state: 'wait', vy: 0 }, boxes: [{ dx: 0, dz: 0, w: 0.8, d: 0.8, h: 0.6, b: 9 }] };
  },
  doorman() {
    const chars = [
      { n: 'الزعيم', robe: '#8a8a92', hat: 'none', hair: '#d8d8dc', line: 'الله ينور عليك يا بطل!' },
      { n: 'الأسطى', robe: '#4a5568', hat: 'none', hair: '#2a2a2e', line: 'هات الجبت يا وحش!' },
      { n: 'المعلم', robe: '#6a4a2a', hat: 'taq', hair: null, line: 'بالهنا والشفا!' },
      { n: 'ست البيت', robe: '#a03a5a', hat: 'tarha', hair: null, line: 'انت جريت تاني يا شقي!' },
      { n: 'الدكتور', robe: '#3a4a6a', hat: 'none', hair: '#4a4a52', line: 'ياااه! ده أنا شفت الحركة دي في كتاب!' },
      { n: 'العمدة', robe: '#5a4a2a', hat: 'taq', hair: null, line: 'يا ابني انت مش من البلد دي!' },
      { n: 'البلطجي الطيب', robe: '#2a2a32', hat: 'none', hair: '#1a1a1e', line: 'معلش يا بطل.. عدّي انت بس!' },
      { n: 'الطفل الشقي', robe: '#e84a5f', hat: 'none', hair: '#3a2418', line: 'هوهوهووو انت هتوقع!' },
      { n: 'العم صابر', robe: '#6a7a5a', hat: 'taq', hair: null, line: 'ربنا يخليك يا ابني.. جري العاد!' },
    ];
    const ch = pick(chars), g = new THREE.Group();
    add(g, T(box(1.3, 2.6, 0.24), pick(['#c8a878', '#a88a68', '#9a8a7a']), 0, 1.3, 0), T(box(0.95, 2.2, 0.3), '#1a1208', 0, 1.1, 0.02, false));
    const fig = new THREE.Group();
    add(fig, T(cyl(0.24, 0.46, 1.4, 12), ch.robe, 0, 0.85, 0), T(sph(0.23, 12, 10), '#c98d5a', 0, 1.85, 0));
    if (ch.hat === 'taq') fig.add(T(cyl(0.2, 0.22, 0.15, 10), '#f0ead8', 0, 2.04, 0));
    else if (ch.hat === 'tarha') fig.add(T(sph(0.27, 12, 10, 0, PI * 2, 0, PI * 0.55), '#f0e8dc', 0, 1.92, 0.02));
    else if (ch.hair) fig.add(T(sph(0.25, 12, 10, 0, PI * 2, 0, PI * 0.5), ch.hair, 0, 1.9, 0.03));
    fig.add(T(box(0.2, 0.05, 0.04), '#1a0f08', 0, 1.78, -0.2, false));
    const wave = T(cap(0.07, 0.4), ch.robe, 0.32, 1.5, 0); wave.rotation.z = 0.9; fig.add(wave);
    fig.position.set(0, 0, 0.08); g.add(fig);
    return { g, deco: { fig, wave, line: ch.line, name: ch.n, said: false, t: 0 }, boxes: [] };
  },
  door() {
    const g = new THREE.Group(), c = pick(['#2f7d5b', '#7a4a2a', '#3b6fb6']);
    add(g, T(box(0.24, 2.4, 0.4), '#c9b285', -0.85, 1.2, 0), T(box(0.24, 2.4, 0.4), '#c9b285', 0.85, 1.2, 0), T(box(1.95, 0.35, 0.42), '#d8c49a', 0, 2.5, 0));
    const panel = new THREE.Group(); panel.position.set(-0.72, 0, 0);
    const pm = T(box(1.44, 2.2, 0.14), c, 0.72, 1.1, 0); panel.add(pm);
    panel.add(T(box(0.5, 0.5, 0.16), shade(c, 0.7), 0.72, 1.5, 0, false), T(sph(0.06, 6, 5), '#e8c25b', 1.3, 1.1, 0.12, false));
    g.add(panel);
    const lamp = T(sph(0.09, 6, 5), '#ff5e3d', 0, 2.85, 0, false, { emissive: '#ff3a2a' }); g.add(lamp);
    return { g, door: true, doorPanel: panel, doorLamp: lamp, doorDx: 0, boxes: [{ dx: 0, dz: 0, w: 1.5, d: 0.4, h: 2.2, b: 0 }] };
  },
  crates() {
    const g = new THREE.Group(), cols = ['#9a6a3a', '#8a5a2a', '#7a4e24'];
    [[-0.5, 0.3, 0], [0.45, 0.3, 0.1], [0, 0.3, -0.6], [-0.1, 0.9, -0.1], [0.6, 0.9, -0.4], [0.2, 1.5, -0.2]].forEach(([x, y, z], i) => g.add(T(box(0.85, 0.55, 0.8), cols[i % 3], x, y, z)));
    for (let i = 0; i < 5; i++) g.add(T(sph(0.11, 6, 5), pick(['#e8532b', '#f7b32b', '#7bd34a']), 0.2 + rnd(-0.3, 0.3), 1.85, -0.2 + rnd(-0.3, 0.3), false));
    return { g, boxes: [{ dx: 0, dz: 0, w: 1.7, d: 1.7, h: 1.55, b: 0 }] };
  },
  gate() {
    const g = new THREE.Group();
    [-1.3, 1.3].forEach((x) => g.add(T(box(0.2, 2.1, 0.5), '#8a8e96', x, 1.05, 0)));
    add(g, T(box(2.9, 0.9, 0.3), '#b8bcc4', 0, 1.6, 0), T(box(2.7, 0.5, 0.06), '#2a9d8f', 0, 1.6, 0.16, false, { emissive: '#143a34' }));
    const t = labelPlane('التذاكر', '#2a9d8f', '#ffffff', 2.4, 0.42); t.position.set(0, 1.6, 0.2); g.add(t);
    const t2 = labelPlane('التذاكر', '#2a9d8f', '#ffffff', 2.4, 0.42); t2.position.set(0, 1.6, -0.2); t2.rotation.y = PI; g.add(t2);
    return { g, boxes: [{ dx: 0, dz: 0, w: 2.9, d: 0.6, h: 0.95, b: 1.15 }] };
  },
  pipes() {
    const g = new THREE.Group();
    [-1.25, 1.25].forEach((x) => g.add(T(box(0.22, 1.9, 0.22), '#5a6268', x, 0.95, 0)));
    const p1 = T(cyl(0.22, 0.22, 2.7, 10), '#c84a2a', 0, 1.45, 0); p1.rotation.z = PI / 2; g.add(p1);
    const p2 = T(cyl(0.16, 0.16, 2.7, 10), '#e8a33d', 0, 1.8, 0); p2.rotation.z = PI / 2; g.add(p2);
    [-0.6, 0.6].forEach((x) => g.add(T(cyl(0.26, 0.26, 0.14, 10), '#8a4a2a', x, 1.45, 0, false)));
    g.children.slice(-2).forEach((m) => { m.rotation.z = PI / 2; });
    return { g, boxes: [{ dx: 0, dz: 0, w: 2.7, d: 0.6, h: 0.9, b: 1.1 }] };
  },
  mother() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const w = new THREE.Group();
    add(w, T(cyl(0.2, 0.42, 1.1, 12), '#161616', 0, 0.75, 0), T(sph(0.22, 12, 10), '#e0b088', 0, 1.5, 0), T(sph(0.26, 12, 10), '#161616', 0, 1.52, 0.05), T(cap(0.07, 0.4), '#161616', -0.3, 1.1, -0.25));
    const aR = T(cap(0.07, 0.4), '#161616', 0.3, 1.1, -0.25); w.add(aR);
    w.children.slice(-2).forEach((a) => { a.rotation.x = -1.2; });
    const wl = [-1, 1].map((s) => { const l = T(cap(0.08, 0.5), '#222', s * 0.12, 0.3, 0); w.add(l); return l; });
    const slp = new THREE.Group(); slp.position.set(0.3, 1.3, -0.62); const sl1 = T(sph(0.2, 10, 8), '#2a8f4a', 0, 0, 0, false); sl1.scale.set(0.55, 0.16, 1.1); const sl2 = T(sph(0.12, 8, 6), '#f4e4c0', 0, 0.03, -0.05, false); sl2.scale.set(0.8, 0.3, 0.9); slp.add(sl1, sl2); slp.rotation.x = -0.2; w.add(slp);
    inner.add(w);
    const ch = new THREE.Group(); ch.position.set(0, 0, -2.2);
    add(ch, T(cap(0.14, 0.26), '#ff8a3d', 0, 0.7, 0), T(sph(0.19, 10, 8), '#fbfbf6', 0, 0.42, 0), T(box(0.3, 0.05, 0.22), '#8fd0ff', 0, 0.5, 0), T(sph(0.16, 10, 8), '#e0b088', 0, 0.98, 0), T(sph(0.17, 10, 8, 0, PI * 2, 0, PI * 0.5), '#2a2a2a', 0, 1.0, 0));
    const cl = [-1, 1].map((s) => { const l = T(cap(0.05, 0.2), '#e0b088', s * 0.08, 0.14, 0); ch.add(l); return l; });
    inner.add(ch);
    inner.rotation.y = -PI / 2; // runs along +x by default; flipped by dir
    const o = { g, inner, w, ch, wl, cl, slp, boxes: null };
    o.boxes = [{ dx: 0, dz: 0, w: 0.9, d: 0.9, h: 1.75, b: 0 }, { dx: 2.2, dz: 0, w: 0.6, d: 0.6, h: 0.95, b: 0 }];
    return o;
  },
  driver() {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const w = new THREE.Group();
    add(w, T(cap(0.22, 0.6), '#3d6fa8', 0, 0.95, 0), T(sph(0.22, 12, 10), '#c68b5a', 0, 1.62, 0), T(sph(0.24, 12, 10, 0, PI * 2, 0, PI * 0.5), '#222', 0, 1.66, 0), T(box(0.2, 0.05, 0.06), '#222', 0, 1.55, -0.2));
    const aR = T(cap(0.07, 0.4), '#3d6fa8', 0.3, 1.35, -0.2); aR.rotation.x = -2.2; w.add(aR);
    const sd = new THREE.Group(); sd.position.set(0.3, 1.45, -0.55); sd.rotation.x = -0.3;
    sd.add(T(cyl(0.04, 0.04, 0.18, 8), '#e63946', 0, 0, 0, false), T(cyl(0.014, 0.014, 0.3, 6), '#cfd4da', 0, 0.24, 0, false)); w.add(sd);
    const aL = T(cap(0.07, 0.4), '#3d6fa8', -0.3, 1.1, -0.1); aL.rotation.x = -0.8; w.add(aL);
    const wl = [-1, 1].map((s) => { const l = T(cap(0.08, 0.5), '#2a2a3a', s * 0.12, 0.3, 0); w.add(l); return l; });
    inner.add(w);
    const ch = new THREE.Group(); ch.position.set(0, 0, -2.4);
    add(ch, T(cap(0.2, 0.55), '#e9c46a', 0, 0.9, 0), T(sph(0.21, 12, 10), '#d19a6a', 0, 1.55, 0), T(cyl(0.2, 0.22, 0.1, 10), '#2a2a2a', 0, 1.75, 0), T(box(0.34, 0.26, 0.14), '#2a9d8f', 0, 0.75, -0.2));
    [-1, 1].forEach((s) => { const a = T(cap(0.07, 0.38), '#e9c46a', s * 0.3, 1.45, 0); a.rotation.z = s * 0.5; a.rotation.x = -0.3; ch.add(a); });
    const cl = [-1, 1].map((s) => { const l = T(cap(0.08, 0.5), '#5a4a3a', s * 0.12, 0.3, 0); ch.add(l); return l; });
    inner.add(ch);
    inner.rotation.y = -PI / 2;
    return { g, inner, w, ch, wl, cl, sd, boxes: [{ dx: 0, dz: 0, w: 0.9, d: 0.9, h: 1.8, b: 0 }, { dx: 2.4, dz: 0, w: 0.9, d: 0.9, h: 1.8, b: 0 }] };
  },
};

// ---------------- the game ----------------
export async function startGame(root, opts = {}) {
  const store = makeStore(opts.storage);
  const audio = createAudio(store);
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  root.classList.add('sk-root');
  try { await document.fonts.load('900 32px SKFont', 'سكة السلامة'); } catch (e) { /* ignore */ }
  const prog = (t) => { try { if (opts.progress) opts.progress(t); } catch (e) { /* ignore */ } };
  prog('جاري تحميل الشخصيات والمباني… ٢٠٪');
  await loadK();
  const ARCH_IMG = {};
  if (fxOn('arch')) await Promise.all(['facade', 'plaster', 'brick', 'tiles'].map((k) => new Promise((res) => { const im = new Image(); im.onload = () => { ARCH_IMG[k] = im; res(); }; im.onerror = () => res(); im.src = ARCH[k]; })));
  prog('جاري التجهيز… ٥٠٪');

  const canvas = document.createElement('canvas'); canvas.className = 'sk-gl'; root.appendChild(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); }
  catch (e) {
    root.insertAdjacentHTML('beforeend', '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:30px;font-size:22px">المتصفح ده مش بيدعم الرسوم ثلاثية الأبعاد (WebGL). جرّب متصفح تاني.</div>');
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  if (VFX >= 1) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.outputColorSpace = THREE.SRGBColorSpace; }
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#ffd', 20, 110);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);

  const hemi = new THREE.HemisphereLight('#fff', '#888', 1.5); scene.add(hemi);
  const dir = new THREE.DirectionalLight('#fff', 2.2); dir.position.set(-6, 12, 4); scene.add(dir);

  // ---------- quality ----------
  const QS = {
    high: { pr: 1.5, shadow: VFX >= 1 ? ((!FX.size || fxOn('shd')) ? 2048 : 0) : 1024, outline: false, detail: 1, grade: true },
    med: { pr: 1.0, shadow: VFX >= 1 ? ((!FX.size || fxOn('shd')) ? 1024 : 0) : 0, outline: false, detail: 0.6, grade: true },
    low: { pr: 0.85, shadow: 0, outline: false, detail: 0.2, grade: false },
  };
  const mobileUA = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  const autoQ = !mobileUA ? 'high' : ((navigator.deviceMemory || 4) >= 8 && (navigator.hardwareConcurrency || 4) >= 8 ? 'high' : (navigator.deviceMemory || 4) >= 3 ? 'med' : 'low');
  let qName = store.get('quality', autoQ); if (!QS[qName]) qName = autoQ;
  let QC = QS[qName];
  dir.shadow.camera.left = -20; dir.shadow.camera.right = 20; dir.shadow.camera.top = 30; dir.shadow.camera.bottom = -30; dir.shadow.camera.near = 1; dir.shadow.camera.far = 95;
  dir.shadow.camera.updateProjectionMatrix();
  dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.03;
  dir.position.set(-8, 16, -4); dir.target.position.set(0, 0, -10); scene.add(dir.target);
  if (VFX >= 1) { dir.position.set(13, 15, 5); dir.target.position.set(-1, 0, -11); dir.target.updateMatrixWorld(); }
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const vig = document.createElement('div'); vig.className = 'sk-vig'; root.appendChild(vig);
  let blob = null;
  const PR_CAP = 1.5; let dynRes = 1, glLost = false;
  function applyRes(doResize) { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QC.pr, PR_CAP) * dynRes); if (doResize) resize(); }
  function applyQuality(name, rebuild) {
    qName = name; QC = QS[name]; OUTLINE = QC.outline; SHADOW_ON = QC.shadow > 0; store.set('quality', name);
    applyRes(false);
    renderer.shadowMap.enabled = SHADOW_ON; dir.castShadow = SHADOW_ON;
    if (SHADOW_ON) { dir.shadow.mapSize.set(QC.shadow, QC.shadow); if (dir.shadow.map) { dir.shadow.map.dispose(); dir.shadow.map = null; } }
    matCache.forEach((m) => { m.needsUpdate = true; });
    canvas.style.filter = QC.grade ? 'contrast(1.03)' : ''; vig.style.display = QC.grade ? 'block' : 'none';
    if (blob) blob.visible = !SHADOW_ON;
    if (rebuild) { segs.forEach((sg) => buildSegment(sg)); setCharacter(S.charId); resize(); }
  }
  applyQuality(qName, false);
  // WebGL context loss (phone switches app, GPU reset): pause, then rebuild everything when it comes back
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glLost = true; try { if (S.mode === 'playing') setPause(true); } catch (er) { /* ignore */ } showToast('الصورة وقفت لحظة... بحاول أرجّعها'); }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    glLost = false; try { applyQuality(qName, true); makePortraits(); } catch (er) { console.error(er); }
    showToast('رجّعت الصورة. كمّل لعب'); resize();
  }, false);

  // sky
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 bot;varying vec3 vP;void main(){float t=smoothstep(-0.02,0.55,vP.y);gl_FragColor=vec4(mix(bot,top,t),1.0);}',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 12), skyMat); sky.renderOrder = -2; scene.add(sky);
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(14, 28), new THREE.MeshBasicMaterial({ color: '#fff', fog: false, depthWrite: false }));
  sunDisc.position.set(0, 20, -250); scene.add(sunDisc);
  const starPos = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) { const a = Math.random() * PI * 2, e = rnd(0.12, 1.2); starPos[i * 3] = Math.cos(a) * Math.cos(e) * 280; starPos[i * 3 + 1] = Math.sin(e) * 280; starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 280; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#fff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(stars);

  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, fog: false, depthWrite: false });
  const clouds = new THREE.Group(); scene.add(clouds);
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Group(), a = -PI / 2 + rnd(-1.3, 1.3);
    for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(rnd(9, 16), 8, 6), cloudMat); m.position.set(k * 12 - 24 + rnd(-3, 3), rnd(-3, 4), rnd(-5, 5)); m.scale.y = 0.45; c.add(m); }
    c.position.set(Math.cos(a) * 230, rnd(45, 100), Math.sin(a) * 230); c.rotation.y = -a + PI / 2; clouds.add(c);
  }
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
  sunGlow.scale.set(170, 170, 1); scene.add(sunGlow);

  // environment blending
  const C = (h) => new THREE.Color(h);
  const env = { skyTop: C('#ff9a5a'), skyBot: C('#ffe2a8'), fog: C('#f6cf94'), sun: C('#fff'), hemiSky: C('#fff'), hemiGround: C('#888'), dirColor: C('#fff'), fogNear: 25, fogFar: 125, hemiI: 1.5, dirI: 2.3, sunY: 16, stars: 0 };
  let envWorld = 0;
  function snapEnv(w) {
    const W = WORLDS[w];
    ['skyTop', 'skyBot', 'fog', 'sun', 'hemiSky', 'hemiGround', 'dirColor'].forEach((k) => env[k].set(W[k]));
    ['fogNear', 'fogFar', 'hemiI', 'dirI', 'sunY'].forEach((k) => { env[k] = W[k]; });
    env.stars = W.stars; envWorld = w;
    buildEnvRT(W);
  }
  function lerpEnv(dt) {
    const W = WORLDS[envWorld], k = 1 - Math.exp(-dt * 1.4);
    ['skyTop', 'skyBot', 'fog', 'sun', 'hemiSky', 'hemiGround', 'dirColor'].forEach((n) => env[n].lerp(C(W[n]), k));
    ['fogNear', 'fogFar', 'hemiI', 'dirI', 'sunY'].forEach((n) => { env[n] += (W[n] - env[n]) * k; });
    env.stars += (W.stars - env.stars) * k;
    skyMat.uniforms.top.value.copy(env.skyTop); skyMat.uniforms.bot.value.copy(env.skyBot);
    scene.fog.color.copy(env.fog); scene.fog.near = env.fogNear; scene.fog.far = env.fogFar;
    hemi.color.copy(env.hemiSky); hemi.groundColor.copy(env.hemiGround); hemi.intensity = env.hemiI * (VFX >= 1 ? 0.72 : 1);
    dir.color.copy(env.dirColor); dir.intensity = env.dirI * (VFX >= 1 ? 1.28 : 1);
    sunDisc.material.color.copy(env.sun); sunDisc.position.y = env.sunY * 2;
    stars.material.opacity = env.stars;
    cloudMat.color.copy(env.skyBot).lerp(C('#ffffff'), 0.5); cloudMat.opacity = 0.8 - env.stars * 0.55; clouds.rotation.y += dt * 0.004;
    sunGlow.material.color.copy(env.sun); sunGlow.position.copy(sunDisc.position); sunGlow.material.opacity = 0.55;
    if (photoMat) {
      const b = Math.min(1.18, 0.45 * (env.hemiI * (VFX >= 1 ? 0.72 : 1) / 1.08) + 0.55 * (env.dirI * (VFX >= 1 ? 1.28 : 1) / 2.94));
      photoMat.color.copy(env.dirColor).lerp(env.hemiSky, 0.42).multiplyScalar(Math.max(0.19, b * 0.96));
      photoMat.emissiveIntensity = 0.04 + env.stars * 0.34;
      photoMat.envMapIntensity = 0.16 + 0.4 * b;
    }
  }
  // ---------- image-based lighting: generated equirect environment -> PMREM (no download, follows the world palette) ----------
  const pmrem = VFX >= 1 ? noRandom(() => new THREE.PMREMGenerator(renderer)) : null;
  if (pmrem) noRandom(() => pmrem.compileEquirectangularShader());
  let envRT = null, hdrEnv = null;
  function buildEnvRT(W) {
    if (!pmrem) return;
    if (FX.size && !(fxOn('sky') || fxOn('refl') || fxOn('dyn'))) return;
    noRandom(() => {
    const cw = 512, chh = 256;
    const c = document.createElement('canvas'); c.width = cw; c.height = chh;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, chh);
    gr.addColorStop(0, W.skyTop); gr.addColorStop(0.40, W.skyBot); gr.addColorStop(0.50, W.fog);
    gr.addColorStop(0.56, W.hemiGround); gr.addColorStop(1, W.hemiGround);
    x.fillStyle = gr; x.fillRect(0, 0, cw, chh);
    const sy = chh * Math.max(0.06, Math.min(0.46, 0.5 - (W.sunY || 16) / 140));
    x.globalCompositeOperation = 'lighter';
    const rg = x.createRadialGradient(cw * 0.5, sy, 0, cw * 0.5, sy, chh * 0.42);
    rg.addColorStop(0, W.sun); rg.addColorStop(0.18, W.sun); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, cw, chh);
    x.globalCompositeOperation = 'source-over';
    if (W.stars > 0.4) {
      x.fillStyle = 'rgba(255,255,255,0.8)';
      let s = 987654321;
      for (let i = 0; i < 260; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const px = s % cw; const py = (s >> 9) % Math.round(chh * 0.44); x.fillRect(px, py, 1.5, 1.5); }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const rt = pmrem.fromEquirectangular(tex);
    tex.dispose();
    if (envRT) envRT.dispose();
    envRT = rt; if (!hdrEnv) scene.environment = rt.texture;
    });
  }
  // ---------- dynamic reflections: two cube cameras ping-pong so a material never samples the target being rendered ----------
  let cubeRTa = null, cubeRTb = null, cubeCamA = null, cubeCamB = null, cubeUseA = true, cubeTick = 0;
  if (VFX >= 2 || fxOn('dyn')) noRandom(() => {
    cubeRTa = new THREE.WebGLCubeRenderTarget(128); cubeRTb = new THREE.WebGLCubeRenderTarget(128);
    cubeCamA = new THREE.CubeCamera(0.4, 150, cubeRTa); cubeCamB = new THREE.CubeCamera(0.4, 150, cubeRTb);
    scene.add(cubeCamA); scene.add(cubeCamB);
  });
  function updateReflections() {
    if (!(VFX >= 2 || fxOn('dyn')) || !cubeCamA) return;
    const every = qName === 'high' ? 8 : 20;
    if (cubeTick !== 0 && (cubeTick % every) !== 0) { cubeTick++; return; }
    cubeTick++;
    const cam = cubeUseA ? cubeCamB : cubeCamA;
    cam.position.set(camera.position.x * 0.6, 1.5, -2.5);
    cam.update(renderer, scene);
    const rt = cubeUseA ? cubeRTb : cubeRTa;
    for (let i = 0; i < REFL.length; i++) REFL[i].envMap = rt.texture;
    cubeUseA = !cubeUseA;
  }
  snapEnv(0);
  if (VFX >= 1) loadHDR('./sky.hdr').then((t) => {
    const g = new THREE.PMREMGenerator(renderer);
    hdrEnv = g.fromEquirectangular(t).texture; scene.environment = hdrEnv; scene.environmentIntensity = 0.7;
    t.dispose(); g.dispose();
  }).catch((e) => console.warn(e));

  // ---------- facade textures & materials ----------
  const facadeBase = {};
  const facadeCanvas = {};
  const facadeNrmCache = {};
  function facadeTex(style, lit, emissive) {
    const key = style + lit + emissive;
    if (facadeBase[key]) return facadeBase[key];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = emissive ? '#000' : '#ffffff'; x.fillRect(0, 0, 128, 128);
    if (!emissive) {
      for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(110,90,70,0.07)' : 'rgba(255,255,255,0.35)'; x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      const dg = x.createLinearGradient(0, 70, 0, 128); dg.addColorStop(0, 'rgba(90,70,50,0)'); dg.addColorStop(1, 'rgba(90,70,50,0.22)'); x.fillStyle = dg; x.fillRect(0, 70, 128, 58);
      const tg = x.createLinearGradient(0, 0, 0, 24); tg.addColorStop(0, 'rgba(90,70,50,0.18)'); tg.addColorStop(1, 'rgba(90,70,50,0)'); x.fillStyle = tg; x.fillRect(0, 0, 128, 24);
    }
    const win = (px, py, w, h, arch, on) => {
      if (emissive && !on) return;
      x.fillStyle = emissive ? '#ffd35a' : (on ? '#ffe9a0' : '#2f3d52');
      if (arch) { x.beginPath(); x.moveTo(px, py + h); x.lineTo(px, py + w / 2); x.arc(px + w / 2, py + w / 2, w / 2, PI, 0); x.lineTo(px + w, py + h); x.closePath(); x.fill(); }
      else x.fillRect(px, py, w, h);
      if (!emissive) {
        x.strokeStyle = '#4a3b2c'; x.lineWidth = 3.5;
        if (arch) { x.beginPath(); x.moveTo(px, py + h); x.lineTo(px, py + w / 2); x.arc(px + w / 2, py + w / 2, w / 2, PI, 0); x.lineTo(px + w, py + h); x.stroke(); }
        else x.strokeRect(px, py, w, h);
        x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(px + 4, py + (arch ? w / 2 : 4), w * 0.28, h * 0.5);
        x.fillStyle = '#4a3b2c'; x.fillRect(px + w / 2 - 1.5, py + (arch ? w / 2 : 0), 3, h - (arch ? w / 2 : 0));
        x.fillStyle = '#d2c3a8'; x.fillRect(px - 5, py + h, w + 10, 6); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(px - 5, py + h + 6, w + 10, 3);
      }
    };
    if (style === 'arched') { if (!emissive) { x.fillStyle = '#e4e4e4'; x.fillRect(0, 108, 128, 20); x.fillStyle = '#d4d4d4'; x.fillRect(0, 0, 128, 8); } win(40, 26, 48, 74, true, false); }
    else if (style === 'modern') { if (!emissive) { x.fillStyle = '#dcdcdc'; x.fillRect(0, 104, 128, 24); } win(16, 28, 96, 56, false, false); }
    else { if (!emissive) { x.fillStyle = '#c8c8d8'; x.fillRect(0, 108, 128, 20); } win(14, 28, 44, 62, false, lit); win(70, 28, 44, 62, false, false); if (emissive) { x.fillStyle = '#ffd35a'; x.fillRect(70, 28, 44, 62); x.globalCompositeOperation = 'destination-out'; } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    facadeCanvas[key] = c;
    return (facadeBase[key] = t);
  }
  const facadeMats = {}, facadeOrder = [];
  function facadeNormal(style, lit, emissive, cols, floors) {
    const k = style + lit + emissive;
    if (!facadeCanvas[k]) return null;
    const ck = k + '|' + cols + 'x' + floors;
    if (facadeNrmCache[ck]) return facadeNrmCache[ck];
    return (facadeNrmCache[ck] = normalMapFromCanvas(facadeCanvas[k], 2.4, cols, floors));
  }
  // ---------- realistic facade compositor (real CC0 wall photo + drawn architecture) ----------
  const archMats = {}, archOrder = [];
  function archFacadeTex(color, floors, cols, variant) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const x = cv.getContext('2d');
    const keys = ['plaster', 'facade', 'brick', 'tiles'];
    const img = ARCH_IMG[keys[variant % keys.length]] || ARCH_IMG.plaster;
    // 1) real wall photo, tiled 2x2 with a per-variant offset so seams do not line up
    if (img) {
      const tw = 512, th = 512;
      x.save();
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) x.drawImage(img, i * tw + (variant % 3) * 37, j * th + ((variant * 7) % 53), tw, th);
      x.restore();
      x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.38;
      x.fillStyle = color; x.fillRect(0, 0, 512, 512);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      const vg = x.createLinearGradient(0, 0, 0, 512);
      vg.addColorStop(0, 'rgba(255,255,255,0.10)'); vg.addColorStop(0.55, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,14,10,0.35)');
      x.fillStyle = vg; x.fillRect(0, 0, 512, 512);
    } else { x.fillStyle = color; x.fillRect(0, 0, 512, 512); }
    // 2) grime streaks
    for (let i = 0; i < 14; i++) {
      const gx = ((i * 97 + variant * 41) % 512);
      const gr = x.createLinearGradient(gx, 0, gx, 512);
      gr.addColorStop(0, 'rgba(60,45,30,0.16)'); gr.addColorStop(1, 'rgba(60,45,30,0)');
      x.fillStyle = gr; x.fillRect(gx, 0, 6 + (i % 4) * 3, 512);
    }
    // 3) architecture grid
    const nF = Math.max(2, floors), nC = Math.max(2, cols);
    const groundH = 512 * 0.24;
    const fh = (512 - groundH) / nF, cw = 512 / nC;
    const perFloor = 1;                          // one wide window per column cell reads better at gameplay distance
    const balconyEvery = 1 + (variant % 3);      // balcony on every N floors
    for (let f = 0; f < nF; f++) {
      const y0 = 512 - groundH - (f + 1) * fh;
      // floor slab shadow
      x.fillStyle = 'rgba(25,18,12,0.42)'; x.fillRect(0, y0 + fh - 4, 512, 4);
      x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, y0, 512, 2);
      for (let c = 0; c < nC; c++) {
        for (let w = 0; w < perFloor; w++) {
          const cellW = cw / perFloor;
          const wx = c * cw + w * cellW + cellW * 0.18;
          const ww = cellW * 0.66, wh = fh * 0.62;
          const wy = y0 + fh * 0.18;
          // recess shadow
          x.fillStyle = 'rgba(18,13,9,0.75)'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 10);
          // glass
          const gg = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
          gg.addColorStop(0, '#101a24'); gg.addColorStop(0.42, '#33506b'); gg.addColorStop(0.44, '#0d151d'); gg.addColorStop(1, '#22303d');
          x.fillStyle = gg; x.fillRect(wx, wy, ww, wh);
          // frame + mullion
          x.strokeStyle = '#e8e2d6'; x.lineWidth = 2.5; x.strokeRect(wx, wy, ww, wh);
          x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke();
          // sill
          x.fillStyle = 'rgba(240,235,225,0.9)'; x.fillRect(wx - 4, wy + wh, ww + 8, 4);
          x.fillStyle = 'rgba(40,30,20,0.3)'; x.fillRect(wx - 4, wy + wh + 4, ww + 8, 3);
          // balcony
          if (f % balconyEvery === 0 && f > 0) {
            x.fillStyle = 'rgba(215,208,196,0.95)'; x.fillRect(wx - 10, wy + wh + 6, ww + 20, 6);
            x.fillStyle = 'rgba(90,85,78,0.85)';
            for (let b = 0; b <= 8; b++) x.fillRect(wx - 10 + b * ((ww + 20) / 8), wy + wh + 12, 2, 14);
            x.fillRect(wx - 10, wy + wh + 24, ww + 20, 3);
            // laundry line
            if ((variant + c + f) % 4 === 0) { x.strokeStyle = 'rgba(230,230,230,0.8)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(wx - 8, wy + wh + 14); x.lineTo(wx + ww + 8, wy + wh + 16); x.stroke();
              const cl = ['#d24b4b', '#3f6fb5', '#e8c34a', '#ffffff'][(variant + f) % 4];
              x.fillStyle = cl; x.fillRect(wx + ww * 0.2, wy + wh + 14, 10, 14); x.fillRect(wx + ww * 0.6, wy + wh + 15, 9, 12); }
          }
          // window AC box on some windows
          if ((variant + c * 3 + f * 5) % 7 === 0) {
            x.fillStyle = '#cfd2d4'; x.fillRect(wx + ww * 0.55, wy + wh + 6, 16, 10);
            x.strokeStyle = 'rgba(70,70,70,0.7)'; x.lineWidth = 1; x.strokeRect(wx + ww * 0.55, wy + wh + 6, 16, 10);
          }
        }
      }
    }
    // 4) ground floor: shutters, shopfront, sign band
    x.fillStyle = 'rgba(35,30,26,0.92)'; x.fillRect(0, 512 - groundH, 512, groundH);
    const shops = 2 + (variant % 2);
    for (let i = 0; i < shops; i++) {
      const sx = (512 / shops) * i + 10, sw = (512 / shops) - 20;
      const sg = x.createLinearGradient(0, 512 - groundH + 14, 0, 512);
      sg.addColorStop(0, '#6f7378'); sg.addColorStop(1, '#3d4044');
      x.fillStyle = sg; x.fillRect(sx, 512 - groundH + 16, sw, groundH - 18);
      x.strokeStyle = 'rgba(20,20,20,0.6)'; x.lineWidth = 1;
      for (let k = 0; k < sw; k += 6) { x.beginPath(); x.moveTo(sx + k, 512 - groundH + 16); x.lineTo(sx + k, 508); x.stroke(); }
      const signC = ['#c0392b', '#e8a33d', '#2f7d5b', '#3b6fb6'][(variant + i) % 4];
      x.fillStyle = signC; x.fillRect(sx - 4, 512 - groundH - 2, sw + 8, 18);
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(sx + 8, 512 - groundH + 4, sw * 0.5, 5);
    }
    return cv;
  }
  function archFacadeMat(color, floors, cols, variant) {
    const key = 'a|' + color + '|' + floors + '|' + cols + '|' + (variant % 12);
    if (archMats[key]) return archMats[key];
    const cv = archFacadeTex(color, floors, cols, variant);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const opt = { color: new THREE.Color('#ffffff'), map: tex, roughness: 0.82, metalness: 0.05, envMapIntensity: 0.5 };
    const nrm = normalMapFromCanvas(cv, 4.5, 1, 1);
    opt.normalMap = nrm; opt.normalScale = new THREE.Vector2(1.7, 1.7);
    archOrder.push(key);
    while (archOrder.length > 26) { const ok = archOrder.shift(), om = archMats[ok]; delete archMats[ok]; if (om) { if (om.map) om.map.dispose(); if (om.normalMap) om.normalMap.dispose(); om.dispose(); } }
    return (archMats[key] = new THREE.MeshStandardMaterial(opt));
  }
  function facadeMat(W, color, floors, cols, variant) {
    if (fxOn('arch')) return archFacadeMat(color, floors, cols, (variant || 0) | 0);
    const key = 'v' + VFX + '|' + `${W.id}|${color}|${floors}|${cols}`;
    if (facadeMats[key]) return facadeMats[key];
    const map = facadeTex(W.style, W.lit, false).clone(); map.repeat.set(cols, floors); map.needsUpdate = true;
    const opt = VFX >= 1
      ? { color: new THREE.Color(color), map, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.5 }
      : { color: new THREE.Color(color), map, gradientMap: gradient };
    if (VFX >= 1 && (!FX.size || fxOn('nrm'))) { const nrm = facadeNormal(W.style, W.lit, false, cols, floors); if (nrm) { opt.normalMap = nrm; const ns = FX.size ? 1.7 : 0.65; opt.normalScale = new THREE.Vector2(ns, ns); } }
    if (W.lit) { const em = facadeTex(W.style, true, true).clone(); em.repeat.set(cols, floors); em.needsUpdate = true; opt.emissiveMap = em; opt.emissive = new THREE.Color('#ffffff'); opt.emissiveIntensity = VFX >= 1 ? 1.15 : 0.95; }
    facadeOrder.push(key);
    while (facadeOrder.length > 40) { const ok = facadeOrder.shift(), om = facadeMats[ok]; delete facadeMats[ok]; if (om) { if (om.map) om.map.dispose(); if (om.emissiveMap) om.emissiveMap.dispose(); om.dispose(); } }
    return (facadeMats[key] = VFX >= 1 ? new THREE.MeshStandardMaterial(opt) : new THREE.MeshToonMaterial(opt));
  }

  // ---------- real textures (Poly Haven CC0) for road and pavement ----------
  const texLoader = new THREE.TextureLoader();
  const loadTex = (url, rx, ry, onLoad) => { const t = texLoader.load(url, (tt) => { if (onLoad) onLoad(tt); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  // ---------- real photo facades (one shared atlas material -> merges with bake) ----------
  const photoTex = (() => { const t = texLoader.load(ATLAS); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })();
  const photoMat = new THREE.MeshStandardMaterial({ map: photoTex, color: new THREE.Color('#ffffff'), roughness: 0.82, metalness: 0.03, envMapIntensity: 0.5, emissiveMap: photoTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 });
  photoMat.userData.photo = true;
  let photoCount = 0;
  const texMats = new Map();
  let roadNrm = null, walkNrm = null;
  function refreshTexNormals() { texMats.forEach((m) => { if (!m.userData || !m.userData.nrmKind) return; const n = m.userData.nrmKind === 'road' ? roadNrm : walkNrm; if (!n) return; m.normalMap = n; const ns = FX.size ? 1.9 : 0.8; m.normalScale.set(ns, ns); m.needsUpdate = true; }); }
  const NRM_STR = FX.size ? (fxOn('nrm') ? 5.5 : 2.6) : 2.6;
  const roadTex = loadTex(TEX.road, 1.5, SEG / 4, (t) => { if (VFX >= 1 && t.image) { roadNrm = normalMapFromCanvas(imageToCanvas(t.image, 256), NRM_STR, t.repeat.x, t.repeat.y); refreshTexNormals(); } });
  const walkTex = loadTex(TEX.walk, 1.2, SEG / 3, (t) => { if (VFX >= 1 && t.image) { walkNrm = normalMapFromCanvas(imageToCanvas(t.image, 256), NRM_STR * 0.85, t.repeat.x, t.repeat.y); refreshTexNormals(); } });
  function texMat(color, tex, mult, wet) {
    const k = 'v' + VFX + '|' + color + '|' + tex.uuid + (wet ? '|w' : '');
    let m = texMats.get(k);
    if (!m) {
      if (VFX >= 1) {
        const wetOn = wet && (!FX.size || fxOn('refl') || fxOn('dyn'));
        m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(mult), map: tex, roughness: wetOn ? 0.6 : 0.92, metalness: wetOn ? 0.22 : 0.03, envMapIntensity: wetOn ? 0.55 : 0.5 });
        m.userData.nrmKind = tex === roadTex ? 'road' : (tex === walkTex ? 'walk' : null);
        m.userData.ground = true;
        const wantNrm = !FX.size || fxOn('nrm');
        const n0 = wantNrm ? (m.userData.nrmKind === 'road' ? roadNrm : walkNrm) : null;
        if (n0) { m.normalMap = n0; m.normalScale.set(FX.size ? 1.9 : 0.8, FX.size ? 1.9 : 0.8); }
        if (wetOn && cubeRTa) { m.envMap = cubeRTa.texture; REFL.push(m); }
      } else {
        m = new THREE.MeshToonMaterial({ color: new THREE.Color(color).multiplyScalar(mult), map: tex, gradientMap: gradient });
      }
      texMats.set(k, m);
    }
    return m;
  }
  const texMesh = (geo, color, tex, mult, x, y, z, wet) => { const m = new THREE.Mesh(geo, texMat(color, tex, mult, wet)); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; return m; };

  H8 = { THREE, T, box, cyl, sph, cone, torus, add, rnd, pick, PI, labelPlane, detail: () => QC.detail };
  // ---------- street life NPCs (visual) ----------
  const LIFE_BUILDERS = {
    cafe() {
      const g = new THREE.Group();
      add(g, T(cyl(0.4, 0.4, 0.05, 10), '#8a5a3a', 0, 0.65, 0), T(cyl(0.05, 0.05, 0.65, 6), '#5a4a3a', 0, 0.32, 0));
      [-1, 1].forEach((s) => {
        const man = new THREE.Group(), robe = pick(['#7a4a2a', '#3a5a8a', '#6a6a72']);
        add(man, T(cyl(0.22, 0.4, 1.2, 10), robe, 0, 0.75, 0), T(sph(0.2, 10, 8), pick(['#c98d5a', '#a06844']), 0, 1.55, 0), T(cyl(0.17, 0.19, 0.12, 8), '#f0ead8', 0, 1.72, 0));
        man.position.set(s * 0.7, 0, 0.3); man.rotation.y = s * -0.8; g.add(man);
      });
      g.add(T(cyl(0.06, 0.06, 0.12, 6), '#e8e8e2', 0.15, 0.72, 0, false));
      return g;
    },
    kids() {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const kid = new THREE.Group(), sh = pick(['#e84a5f', '#4adfff', '#7bd389', '#ffd23f']);
        add(kid, T(box(0.3, 0.4, 0.2), sh, 0, 0.75, 0), T(sph(0.16, 10, 8), pick(['#c98d5a', '#8a5a3a']), 0, 1.1, 0),
          T(cap(0.05, 0.3), '#3a3a46', -0.09, 0.3, 0), T(cap(0.05, 0.3), '#3a3a46', 0.09, 0.3, 0),
          T(cap(0.045, 0.26), sh, -0.2, 0.85, 0), T(cap(0.045, 0.26), sh, 0.2, 0.85, 0));
        kid.position.set(-0.7 + i * 0.7, 0, (i % 2) * 0.8 - 0.4); kid.rotation.y = rnd(0, PI * 2); g.add(kid);
      }
      g.add(T(sph(0.14, 8, 6), '#e8e8e2', 0.3, 0.14, 0.2));
      return g;
    },
    laundry() {
      const g = new THREE.Group(), robe = pick(['#a03a5a', '#3a6a8a', '#8a6a2a']);
      add(g, T(cyl(0.22, 0.42, 1.3, 10), robe, 0, 0.8, 0), T(sph(0.2, 10, 8), '#c98d5a', 0, 1.6, 0), T(sph(0.23, 10, 8, 0, PI * 2, 0, PI * 0.55), '#f0e8dc', 0, 1.66, 0.02));
      const arm = T(cap(0.06, 0.35), robe, 0.3, 1.4, -0.1); arm.rotation.x = -1.6; g.add(arm);
      g.add(T(box(0.5, 0.6, 0.05), pick(['#e84a5f', '#4adfff', '#ffffff']), 0.45, 1.75, -0.35, false));
      return g;
    },
  };
  function lifeProp() {
    const kind = pick(Object.keys(LIFE_BUILDERS));
    const g = LIFE_BUILDERS[kind]();
    g.position.set(pick([-1, 1]) * rnd(4.6, 5.6), 0, rnd(-SEG * 0.42, SEG * 0.42));
    g.rotation.y = g.position.x > 0 ? -PI / 2 + rnd(-0.3, 0.3) : PI / 2 + rnd(-0.3, 0.3);
    return g;
  }

  // ---------- track segments ----------
  const segGroup = new THREE.Group(); scene.add(segGroup);
  const segs = [];
  let nextSegD = 0;
  const SEASON = (() => {
    try {
      const q = new URLSearchParams(location.search).get('season'); if (q === 'ramadan' || q === 'eid') return q;
      const pt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' }).formatToParts(new Date());
      const mo = +pt.find((x) => x.type === 'month').value, dy = +pt.find((x) => x.type === 'day').value;
      if (mo === 9) return 'ramadan'; if ((mo === 10 && dy <= 4) || (mo === 12 && dy >= 9 && dy <= 13)) return 'eid';
    } catch (e) { /* no calendar support */ }
    return '';
  })();
  const WOFF = SEASON ? Math.max(0, WORLDS.findIndex((w) => w.ramadan)) : 0;
  if (SEASON === 'eid') { const rw = WORLDS[WOFF]; rw.name = 'عيد سعيد'; rw.sub = 'زينة وبهجة وكحك'; }
  let worldOv = -1;
  const worldAt = (d) => {
    if (worldOv >= 0) return worldOv;
    const sel = +(store.get('worldSel', '-1'));
    if (sel >= 0 && sel < WORLDS.length) return sel;
    return (Math.floor(Math.max(0, d) / WORLD_LEN) + WOFF) % WORLDS.length;
  };
  snapEnv(worldAt(55));

  function lampPost(side, z) {
    const g = new THREE.Group(); g.position.set(side * 3.75, 0, z);
    add(g, T(cyl(0.07, 0.1, 4.2, 8), '#3a3a42', 0, 2.1, 0, false), T(box(0.9, 0.08, 0.08), '#3a3a42', -side * 0.4, 4.2, 0, false), T(sph(0.2, 8, 6), '#fff2b0', -side * 0.8, 4.05, 0, false, { emissive: '#ffe08a' }));
    return g;
  }
  function palm(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(T(cyl(0.12, 0.2, 4.2, 8), '#8a6a3a', 0, 2.1, 0, false));
    for (let i = 0; i < 7; i++) { const l = T(box(0.25, 0.06, 2.4), '#2f8f4a', 0, 4.25, 0, false); l.geometry = l.geometry; const p = new THREE.Group(); p.rotation.y = (i / 7) * PI * 2; l.position.set(0, 0, -1.1); l.rotation.x = 0.5; p.position.y = 4.2; p.add(l); g.add(p); }
    return g;
  }
  function minaret(x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    add(g, T(box(1.3, 0.7, 1.3), '#e9dcc0', 0, 0.35, 0, false), T(cyl(0.45, 0.55, 6.5, 10), '#eadfc6', 0, 3.9, 0, false), T(cyl(0.8, 0.8, 0.25, 10), '#c9b48a', 0, 5.2, 0, false),
      T(cyl(0.34, 0.4, 2.0, 10), '#eadfc6', 0, 6.4, 0, false), T(cone(0.5, 1.4, 10), '#2f7a62', 0, 8.1, 0, false), T(sph(0.12, 6, 5), '#e8c25b', 0, 9.0, 0, false));
    return g;
  }
  function dome(x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    add(g, T(cyl(1.6, 1.8, 1.4, 12), '#e9dcc0', 0, 0.7, 0, false), T(sph(1.8, 14, 10, 0, PI * 2, 0, PI * 0.5), '#3a8a7a', 0, 1.4, 0, false), T(sph(0.14, 6, 5), '#e8c25b', 0, 3.3, 0, false));
    return g;
  }
  function tower(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    add(g, T(cyl(1.5, 2.6, 26, 10), '#9aa6c0', 0, 13, 0, false), T(cyl(2.8, 1.5, 3, 10), '#7e8ab0', 0, 27, 0, false), T(sph(1.4, 8, 6), '#fff0a0', 0, 29.6, 0, false, { emissive: '#ffd860' }));
    return g;
  }

  function bake(seg) {
    const g = seg.g;
    if (seg.merged) seg.merged.forEach((m) => m.geometry.dispose());
    g.position.set(0, 0, 0); g.updateMatrixWorld(true);
    const byMat = new Map();
    const keep = [];
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData && o.userData.noMerge) { keep.push(o); return; }
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      Object.keys(geo.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k); });
      const arr = byMat.get(o.material) || []; arr.push(geo); byMat.set(o.material, arr);
    });
    g.clear(); seg.merged = [];
    keep.forEach((o) => g.add(o));
    byMat.forEach((geos, mat) => {
      const mg = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!mg) { geos.forEach((gg) => { const m = new THREE.Mesh(gg, mat); g.add(m); seg.merged.push(m); }); return; }
      if (geos.length > 1) geos.forEach((gg) => gg.dispose());
      const m = new THREE.Mesh(mg, mat); m.receiveShadow = true; m.castShadow = !(mat.userData && mat.userData.ground); g.add(m); seg.merged.push(m);
    });
  }
  function details(g, W, s, z, d, w, fl, cols) {
    const dtl = QC.detail;
    // balconies, AC units, laundry
    for (let f = 1; f < fl; f++) for (let i = 0; i < cols; i++) {
      const zz = z - d / 2 + (i + 0.5) * d / cols, by = f * 1.55 + 0.1, r = Math.random();
      if (r < 0.22 * dtl) {
        const wood = pick(['#5a3a22', '#3f6b4a', '#7a4a2a']);
        add(g, T(box(0.95, 0.1, 1.7), '#8f8a80', s * 6.4, by, zz, false), T(box(0.06, 0.55, 1.7), wood, s * 6.05, by + 0.32, zz, false),
          T(box(0.95, 0.55, 0.06), wood, s * 6.4, by + 0.32, zz - 0.85, false), T(box(0.95, 0.55, 0.06), wood, s * 6.4, by + 0.32, zz + 0.85, false));
      } else if (r < 0.34 * dtl) {
        add(g, T(box(0.42, 0.38, 0.5), '#c8c8c8', s * 6.66, by + 0.35, zz, false), T(box(0.04, 0.3, 0.4), '#555', s * 6.5, by + 0.35, zz, false));
      } else if (r < 0.42 * dtl) {
        const cl = pick(['#e84a5f', '#ffd23f', '#4adfff', '#ffffff', '#7bd389']);
        add(g, T(box(0.02, 0.02, 1.9), '#444', s * 6.87, by + 0.9, zz, false), T(box(0.04, 0.5, 0.4), cl, s * 6.84, by + 0.62, zz - 0.5, false), T(box(0.04, 0.45, 0.35), pick(['#e84a5f', '#ffd23f', '#4adfff']), s * 6.84, by + 0.65, zz + 0.3, false));
      }
    }
    // sidewalk clutter: crates with fruit, plants
    if (Math.random() < 0.7 * dtl) {
      const zz = z + rnd(-3, 3), cx = s * 6.2;
      add(g, T(box(0.7, 0.4, 0.6), '#9a6a3a', cx, 0.42, zz, false), T(box(0.7, 0.4, 0.6), '#8a5a2a', cx, 0.82, zz, false));
      for (let i = 0; i < 4; i++) g.add(T(sph(0.13, 6, 5), pick(['#e8532b', '#f7b32b', '#7bd34a']), cx + rnd(-0.22, 0.22), 1.1, zz + rnd(-0.2, 0.2), false));
    }
    if (Math.random() < 0.5 * dtl) { const zz = z + rnd(-4, 4); add(g, T(cyl(0.2, 0.15, 0.4, 8), '#b5542f', s * 4.2, 0.4, zz, false), T(sph(0.32, 8, 6), '#2f8f4a', s * 4.2, 0.78, zz, false)); }
  }
  function bunting(g, W) {
    const z0 = rnd(-9, 9), lit = W.lit;
    if (W.ramadan || W.fanous) {
      for (let k = 0; k < 3; k++) {
        const zz = -SEG / 2 + 3 + k * (SEG / 3) + rnd(-1, 1);
        g.add(T(box(13.4, 0.04, 0.04), '#2a2a2a', 0, 6.7 - k * 0.15, zz, false));
        for (let i = 0; i < 8; i++) {
          const x = -6 + i * 1.7, y = 6.6 - 0.35 * Math.sin((i / 7) * PI) - k * 0.15, col = pick(W.awnings);
          g.add(T(cyl(0.11, 0.15, 0.3, 6), col, x, y - 0.3, zz, false, { emissive: col }));
          g.add(T(cone(0.13, 0.12, 6), '#ffd24a', x, y - 0.09, zz, false, { emissive: '#ffb400' }));
          g.add(T(sph(0.07, 5, 4), '#fff1a0', x, y - 0.5, zz, false, { emissive: '#ffe070' }));
        }
      }
      return;
    }
    for (const sd of [-1, 1]) {
      g.add(T(box(0.05, 0.03, 9.6), '#2a2a2a', sd * 6.88, 6.35, z0, false));
      for (let i = 0; i < 11; i++) {
        const zz = z0 - 4.5 + i * 0.9, y = 6.3 - 0.28 * Math.sin((i / 10) * PI);
        if (lit) g.add(T(sph(0.09, 6, 5), pick(W.awnings), sd * 6.84, y - 0.1, zz, false, { emissive: pick(W.awnings) }));
        else { const f = T(box(0.03, 0.22, 0.22), W.awnings[i % W.awnings.length], sd * 6.84, y - 0.16, zz, false); f.rotation.x = PI / 4; g.add(f); }
      }
    }
  }

  function buildSegment(seg) {
    const W = WORLDS[worldAt(seg.d)];
    seg.world = worldAt(seg.d);
    const g = seg.g; g.clear();
    add(g, texMesh(box(7, 0.1, SEG), W.road, roadTex, 1.9, 0, -0.05, 0, !!W.lit), T(box(120, 0.2, SEG), W.sidewalk, 0, -0.2, 0, false));
    [-1, 1].forEach((s) => {
      g.add(texMesh(box(3.0, 0.22, SEG), W.sidewalk, walkTex, 2.1, s * 5.0, 0.11, 0), T(box(0.3, 0.28, SEG), W.curb, s * 3.65, 0.14, 0, false));
    });
    [-1.05, 1.05].forEach((x) => { for (let i = 0; i < 3; i++) g.add(T(box(0.14, 0.02, 2.6), W.line, x, 0.01, -8 + i * 8, false)); });
    [-1, 1].forEach((s) => {
      const land = !W.noBuildings && W.openSide !== s;
      if (land) for (let k = 0; k < 2; k++) {
        if (W.sparse && Math.random() < W.sparse) continue;
        let d = 11, w = rnd(6, 8.5), fl = Math.round(rnd(W.floors[0], W.floors[1])), h = fl * 1.55 + 1.6;
        const col = pick(W.buildings), cols = Math.max(2, Math.round(d / 2.4));
        const z = -SEG / 2 + d / 2 + k * (d + 1);
        let kb = null;
        if (K.bReady && QC.detail >= 0.5) {
          const bn = pick(['a', 'e', 'f', 'g', 'a', 'f']), B = K.bGeo[bn], hT = Math.max(8.5, h * 1.2), sw = (d - 0.5) / B.w, sy = hT / B.h, sd = w / B.d;
          const bm = new THREE.Mesh(B.geo, kBMat(col)); bm.rotation.y = -s * PI / 2; bm.scale.set(sw, sy, sd);
          bm.position.set(s * (6.9 + w / 2), 0, z); g.add(bm); kb = { h: hT };
        }
        const isPhotoSpot = false;
        let m;
        m = new THREE.Mesh(box(1, 1, 1), facadeMat(W, col, fl, cols, Math.round(z * 3 + s * 7)));
        if (!kb) {
          if (fxOn('proc')) {
            const shape = Math.floor((Math.abs(Math.sin(z * 0.37 + s * 1.7)) * 4) % 4);
            if (shape === 1) {
              const h1 = h * 0.6;
              m.scale.set(w, h1, d); m.position.set(s * (6.9 + w / 2), h1 / 2, z); g.add(m);
              const up = new THREE.Mesh(box(1, 1, 1), facadeMat(W, col, fl, cols, Math.round(z * 5 + s))); up.scale.set(w * 0.62, h - h1, d * 0.75); up.position.set(s * (6.9 + w / 2), h1 + (h - h1) / 2, z); g.add(up);
              g.add(T(box(w * 0.62 + 0.3, 0.3, d * 0.75 + 0.3), '#cfc3ad', s * (6.9 + w / 2), h + 0.15, z, false));
            } else if (shape === 2) {
              m.scale.set(w, h * 0.8, d); m.position.set(s * (6.9 + w / 2), h * 0.4, z); g.add(m);
              const t2 = new THREE.Mesh(box(1, 1, 1), facadeMat(W, col, fl, cols, Math.round(z * 7 + s * 3))); t2.scale.set(w * 0.5, h * 0.45, d * 0.5); t2.position.set(s * (6.9 + w / 2), h * 0.8 + h * 0.225, z); g.add(t2);
            } else if (shape === 3) {
              m.scale.set(w * 1.08, h * 1.15, d); m.position.set(s * (6.9 + w / 2), h * 0.575, z); g.add(m);
              g.add(T(box(w * 1.08 + 0.4, 0.4, d + 0.4), '#c7bba4', s * (6.9 + w / 2), h * 1.15 + 0.2, z, false));
              g.add(T(cyl(0.45, 0.45, 0.9, 10), '#8a8f99', s * (6.9 + w * 0.75), h * 1.15 + 0.85, z + 1.2, false));
            } else {
              m.scale.set(w, h, d); m.position.set(s * (6.9 + w / 2), h / 2, z); g.add(m);
              g.add(T(box(w + 0.25, 0.3, d + 0.25), '#cfc3ad', s * (6.9 + w / 2), h + 0.15, z, false));
              g.add(T(cyl(0.4, 0.4, 0.8, 10), '#9aa0a8', s * (6.9 + w * 0.25), h + 0.75, z - 1.4, false));
            }
          } else { m.scale.set(w, h, d); m.position.set(s * (6.9 + w / 2), h / 2, z); g.add(m); }
        }
        // ground floor: awning + shop sign
        {
          const aw = pick(W.awnings);
          const awn = T(box(1.5, 0.12, d - 2.5), aw, s * 6.3, 2.5, z, false); awn.rotation.z = s * 0.35; g.add(awn);
          const sg = labelPlane(pick(SHOP_TEXTS), aw, '#ffffff', 3.6, 0.9); sg.position.set(s * 6.88, 3.35, z); sg.rotation.y = -s * PI / 2; g.add(sg);
          g.add(T(box(0.2, 2.2, 2.6), '#2a2a36', s * 6.85, 1.1, z + 1.5, false));
        }
        if (fxOn('photo') && land) {
          const cs = String(col), cell = CELLS[(Math.abs(Math.round(z * 11 + s * 5)) + cs.charCodeAt(1) + cs.charCodeAt(3)) % CELLS.length];
          const pg = new THREE.PlaneGeometry(d, h);
          const uva = pg.attributes.uv;
          for (let ui = 0; ui < uva.count; ui++) uva.setXY(ui, cell.u0 + uva.getX(ui) * (cell.u1 - cell.u0), cell.v0 + uva.getY(ui) * (cell.v1 - cell.v0));
          uva.needsUpdate = true;
          const pm = new THREE.Mesh(pg, photoMat);
          pm.position.set(s * 6.885, h / 2, z); pm.rotation.y = -s * PI / 2;
          g.add(pm); photoCount++;
        }
        const hh = kb ? kb.h : h;
        if (QC.detail > 0 && !kb) details(g, W, s, z, d, w, fl, cols);
        if (Math.random() < W.minaret / 2 * 1.5) g.add(minaret(s * (7.4 + w * 0.2), hh, z + rnd(-2, 2)));
        else if (Math.random() < W.dome) g.add(dome(s * (7.4 + w / 2), hh, z));
        else if (Math.random() < 0.4) g.add(T(box(1.2, 0.9, 1.2), '#8a8f99', s * (7.6 + w * 0.3), hh + 0.45, z, false));
      }
      // far skyline row
      if (land) for (let k = 0; k < 2; k++) {
        const h = rnd(14, 30), w = rnd(7, 12);
        if (K.bReady && QC.detail >= 0.5) {
          const B = K.bGeo[pick(['skyscraper-a', 'skyscraper-b'])], bm = new THREE.Mesh(B.geo, kBMat(pick(W.buildings))); bm.scale.set(w / B.w, h / B.h, 9 / B.d); bm.position.set(s * rnd(19, 30), 0, -SEG / 2 + 6 + k * 12); g.add(bm);
        } else {
        const m = T(box(w, h, 10), pick(W.buildings), s * rnd(19, 30), h / 2, -SEG / 2 + 6 + k * 12, false); m.material = facadeMat(W, pick(W.buildings), Math.round(h / 1.6), 4, Math.round(h)); g.add(m);
        }
      }
      if (land && Math.random() < W.tower) g.add(tower(s * 34, rnd(-8, 8)));
      if (!W.interior) { g.add(lampPost(s, -6)); g.add(lampPost(s, 6)); }
      if (!W.interior && Math.random() < W.palm * 2) g.add(palm(s * 5.6, rnd(-9, 9)));
    });
    if (W.extras) worldExtras(H8, g, W, SEG);
    if (!W.interior && QC.detail > 0.4 && Math.random() < 0.7) bunting(g, W);
    if (!W.interior && QC.detail > 0 && Math.random() < 0.55) g.add(lifeProp());
    bake(seg);
    if (fxOn('arch')) {
      const pts = [];
      for (let k = 0; k < 2; k++) {
        const zc = -SEG / 2 + 6 + k * 12, y0 = 5.4 + k * 0.6;
        for (let i = 0; i < 14; i++) {
          const t0 = i / 14, t1 = (i + 1) / 14;
          pts.push(-8 + 16 * t0, y0 - Math.sin(t0 * PI) * 0.85, zc, -8 + 16 * t1, y0 - Math.sin(t1 * PI) * 0.85, zc);
        }
      }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: '#1f1f22', transparent: true, opacity: 0.8 })));
      for (let i = 0; i < 4; i++) {
        const s2 = i % 2 ? 1 : -1, zz = -SEG / 2 + 4 + i * 5.5;
        const dy = 4.6 + (i % 2) * 1.5;
        const dish = T(sph(0.32, 10, 8, 0, PI * 2, 0, PI * 0.5), '#e4e1d8', s2 * 6.74, dy, zz, false);
        dish.rotation.z = s2 * -1.2; g.add(dish);
        g.add(T(box(0.3, 0.05, 0.05), '#8a8a8a', s2 * 6.82, dy - 0.26, zz, false));
      }
    }
  }

  for (let i = 0; i < NSEG; i++) {
    const g = new THREE.Group(); segGroup.add(g);
    const seg = { g, d: -SEG + i * SEG }; buildSegment(seg); segs.push(seg); nextSegD = seg.d + SEG;
  }

  const fx = createFX(scene, root);
  // ---------- particles & speed lines ----------
  const parts = [];
  const pGeo = new THREE.SphereGeometry(0.12, 6, 5);
  for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true })); m.visible = false; scene.add(m); parts.push({ m, life: 0, max: 1, v: new THREE.Vector3(), g: 0, s0: 1 }); }
  let pIdx = 0;
  function emit(x, y, z, color, n, spread, up, size, life, grav = 9, vz = 0) {
    n = Math.max(1, Math.round(n * (0.35 + QC.detail * 0.65)));
    for (let i = 0; i < n; i++) {
      const p = parts[pIdx++ % parts.length];
      p.m.visible = true; p.m.position.set(x + rnd(-0.1, 0.1), y, z + rnd(-0.1, 0.1)); p.m.material.color.set(color); p.m.material.opacity = 1;
      p.v.set(rnd(-spread, spread), rnd(up * 0.4, up), rnd(-spread, spread) + vz); p.life = p.max = life * rnd(0.7, 1.2); p.g = grav; p.s0 = size * rnd(0.7, 1.3);
      p.m.scale.setScalar(p.s0);
    }
  }
  function updateParts(dt) {
    parts.forEach((p) => {
      if (p.life <= 0) return;
      p.life -= dt; if (p.life <= 0) { p.m.visible = false; return; }
      p.v.y -= p.g * dt; p.m.position.addScaledVector(p.v, dt);
      const k = p.life / p.max; p.m.material.opacity = Math.min(1, k * 1.6); p.m.scale.setScalar(p.s0 * (0.4 + k * 0.6));
      if (p.m.position.y < 0.05 && p.v.y < 0) { p.m.position.y = 0.05; p.v.y *= -0.3; }
    });
  }
  const lines = [];
  const lGeo = new THREE.BoxGeometry(0.035, 0.035, 4.5);
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(lGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, fog: false }));
    const a = rnd(0, PI * 2), r = rnd(2.2, 5);
    m.position.set(Math.cos(a) * r, 1.6 + Math.sin(a) * r * 0.7, rnd(-30, 6)); scene.add(m); lines.push(m);
  }
  let lineAmt = 0;

  // ---------- DOM UI ----------
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const hud = el('div', 'sk-layer sk-hud sk-hidden');
  const pauseBtn = el('button', 'sk-icon', SVG('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>')); const muteBtn = el('button', 'sk-icon', SPK_ON);
  const hudSide = el('div', 'sk-side'); const hudRow = el('div', 'sk-row'); hudRow.append(pauseBtn, muteBtn); hudSide.append(hudRow);
  const scoreBox = el('div', 'sk-score', '<span id="v">٠</span><small>النقاط</small>');
  const coinPill = el('div', 'sk-pill', '<span class="sk-coin"></span><span id="c">٠</span>');
  const bootPill = el('div', 'sk-pill', SHOE + ' <span id="b">٠</span>'); bootPill.style.visibility = 'hidden';
  const hudR = el('div', 'sk-side'); hudR.style.alignItems = 'flex-end'; hudR.append(coinPill, bootPill);
  hud.append(hudR, scoreBox, hudSide);
  const scoreV = scoreBox.querySelector('#v'), coinV = coinPill.querySelector('#c'), bootV = bootPill.querySelector('#b');

  const menu = el('div', 'sk-layer sk-menu');
  const title = el('div', 'sk-title', '<h1>سكة السلامة</h1><p>اجري في شوارع مصر… وفادي العقبات</p>');
  const menuTop = el('div', 'sk-row'); menuTop.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 12px);left:12px';
  const muteBtn2 = el('button', 'sk-icon', SPK_ON); const gearBtn = el('button', 'sk-icon', GEAR); menuTop.append(muteBtn2, gearBtn);
  const FS_ICON = SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>');
  if (document.fullscreenEnabled !== false && (root.requestFullscreen || root.webkitRequestFullscreen)) {
    const fsBtn = el('button', 'sk-icon', FS_ICON); menuTop.append(fsBtn);
    fsBtn.addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else (root.requestFullscreen || root.webkitRequestFullscreen).call(root); } catch (e) { /* blocked */ } });
  }
  const bank = el('div', 'sk-pill', '<span class="sk-coin"></span><span id="bank">٠</span>'); bank.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 12px);right:12px';
  const cName = el('div', 'sk-cname'); const editBtn = el('button', 'sk-mini', '✎ عدّل الشكل والاسم'); const cPerk = el('div', 'sk-perk');
  const cards = el('div', 'sk-cards');
  const playBtn = el('button', 'sk-btn sk-green sk-big', 'يلا نجري');
  const bestLine = el('div', 'sk-perk'); 
  const bonusBtn = el('button', 'sk-btn sk-blue', '🎁 جولة البونص');
  const bottom = el('div', 'sk-bottom'); bottom.append(cName, editBtn, cPerk, cards, playBtn, bonusBtn, bestLine);
  menu.append(title, bottom); menu.append(menuTop, bank); menu.append(el('div', 'sk-credit', 'created by mahmoud Mohamed'));

  const pause = el('div', 'sk-layer sk-modal sk-hidden');
  const resumeBtn = el('button', 'sk-btn sk-green sk-big', 'كمّل'); const quitBtn = el('button', 'sk-btn sk-blue', 'القائمة');
  const gearBtn2 = el('button', 'sk-btn sk-blue', '⚙ الإعدادات'); pause.append(el('h2', '', 'واقفين شوية'), resumeBtn, gearBtn2, quitBtn);
  const over = el('div', 'sk-layer sk-modal sk-hidden');
  const overTitle = el('h2', '', 'يا نهار أسود!'); const overScore = el('div', 'sk-big-score', '٠'); const overLines = el('div', 'sk-line');
  const againBtn = el('button', 'sk-btn sk-green sk-big', 'العب تاني'); const menuBtn = el('button', 'sk-btn sk-blue', 'القائمة');
  over.append(overTitle, overScore, overLines, againBtn, menuBtn);
  const bubble = el('div', 'sk-bubble'); const banner = el('div', 'sk-banner'); const sceneEl = el('div', 'sk-scene'); const flash = el('div', 'sk-flash'); const toast = el('div', 'sk-toast'); const hint = el('div', 'sk-hint', 'اسحب ← → للحارات، ↑ للقفز، ↓ للانزلاق');
  root.append(hud, menu, pause, over, bubble, banner, sceneEl, flash, toast, hint);

  let toastT = 0;
  function showToast(t) { toast.textContent = t; toast.classList.add('sk-on'); toastT = 2; }
  let bubbleT = 0, lastBubble = 0;
  function speakPhrase(txt, cd) {
    try {
      if (audio.muted || !window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(txt.replace(/G/g, 'جي').replace(/D/g, 'دي'));
      u.lang = 'ar-EG'; u.pitch = (cd.voice && cd.voice.pitch) || 1; u.rate = (cd.voice && cd.voice.rate) || 1;
      const v = (speechSynthesis.getVoices() || []).find((x) => /^ar/i.test(x.lang)); if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* voice optional */ }
  }
  function say(list, force, voiceDef) {
    const now = performance.now();
    if (!force && now - lastBubble < 2200) return;
    lastBubble = now; const arr = Array.isArray(list) ? list : TEXT[list];
    bubble.textContent = pick(arr); bubble.classList.add('sk-on'); bubbleT = 1.7; if (voiceDef) speakPhrase(bubble.textContent, voiceDef);
  }
  let sceneTO = null;
  function showScene() {
    sceneEl.innerHTML = '🎬 ' + pick(SCENE_LINES) + '<small>مشهد من فيلم سكة السلامة</small>';
    sceneEl.classList.add('sk-on'); audio.play('world');
    clearTimeout(sceneTO); sceneTO = setTimeout(() => sceneEl.classList.remove('sk-on'), 2400);
  }
  function showBanner(W) {
    banner.innerHTML = `<b>${W.name}</b><span>${W.sub}</span>`; banner.classList.remove('sk-on'); void banner.offsetWidth; banner.classList.add('sk-on');
    flash.classList.remove('sk-on'); void flash.offsetWidth; flash.classList.add('sk-on');
  }

  // ---------- state ----------
  const S = {
    mode: 'menu', t: 0, dist: 0, speed: 0, coins: 0, runCoins: 0, lane: 1, x: 0, y: 0, vy: 0, slide: 0, inv: 0, boots: 0, shield: 0,
    hitT: 0, shake: 0, mag: 0, mult: 0, jet: 0, rush: 0, luck: 0, hjump: 0, vends: 0, chaseMax: 0, bonusT: 0, nextSceneD: 420, combo: 0, comboT: 0, bonus: 0, maxCombo: 0, revived: false, banked: 0, nextRushD: 520, charId: store.get('char', 'lembi'), best: Number(store.get('best', 0)), bank: Number(store.get('bank', 0)),
    unlocked: new Set((store.get('unlocked', 'lembi') || 'lembi').split(',')), world: 0, nextObsD: 0, nextCoinD: 0, nextBootD: 400, streak: 0,
    camPos: new THREE.Vector3(5.7, 1.9, -2.2), camLook: new THREE.Vector3(0, 1.0, -0.3), lookNow: new THREE.Vector3(0, 1, 0), dust: 0, firstRun: store.get('played', '0') !== '1',
  };
  // ---- character profile: renames, photo looks, custom characters (all on this device) ----
  const PERKS = [['magnet', 'مغناطيس'], ['shield', 'درع'], ['boots', 'جزمة سحرية'], ['score', 'نقط زيادة'], ['slide', 'انزلاق'], ['start', 'بداية سريعة']];
  const profile = { names: {}, looks: {}, customs: [], phr: {}, voices: {} };
  try { const pj = JSON.parse(store.get('profile', '{}')); if (pj && typeof pj === 'object') { profile.names = pj.names || {}; profile.looks = pj.looks || {}; profile.customs = Array.isArray(pj.customs) ? pj.customs : []; profile.phr = pj.phr && typeof pj.phr === 'object' ? pj.phr : {}; profile.voices = pj.voices && typeof pj.voices === 'object' ? pj.voices : {}; } } catch (e) { /* fresh */ }
  const saveProfile = () => store.set('profile', JSON.stringify(profile));
  // ---- meta progress: upgrades, hats, missions, streak, leaderboard ----
  const meta = { up: {}, hats: { own: [], eq: {} }, m: { day: -1, list: [] }, streak: { n: 0, last: -1, claimed: -1 }, board: [], vib: 1, wk: { w: -1, prog: 0, claimed: false }, pname: '', friends: [], titles: [] };
  try { const mj = JSON.parse(store.get('meta', '{}')); if (mj && typeof mj === 'object') { if (mj.up) meta.up = mj.up; if (mj.hats) meta.hats = Object.assign(meta.hats, mj.hats); if (mj.m) meta.m = mj.m; if (mj.streak) meta.streak = mj.streak; if (Array.isArray(mj.board)) meta.board = mj.board; if (Array.isArray(mj.titles)) meta.titles = mj.titles; if (mj.vib === 0) meta.vib = 0; if (mj.wk) meta.wk = mj.wk; if (typeof mj.pname === 'string') meta.pname = mj.pname; if (Array.isArray(mj.friends)) meta.friends = mj.friends; } } catch (e) { /* fresh */ }
  const saveMeta = () => store.set('meta', JSON.stringify(meta));
  const dayNum = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const buzz = (ms) => { if (meta.vib && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* ignore */ } } };
  const durOf = (t) => POW[t].base * (1 + 0.18 * (meta.up[t] || 0));
  const MPOOL = [
    { k: 'coins', t: (n) => `اجمع ${AD(n)} لحلوح`, g: [60, 120, 200], r: [30, 50, 80] },
    { k: 'dist', t: (n) => `اجري ${AD(n)} متر في جري واحد`, g: [800, 1500, 2600], r: [30, 55, 90], max: true },
    { k: 'jump', t: (n) => `اقفز ${AD(n)} مرة`, g: [20, 40, 70], r: [25, 40, 65] },
    { k: 'slide', t: (n) => `انزلق ${AD(n)} مرة`, g: [15, 30, 50], r: [25, 40, 65] },
    { k: 'pow', t: (n) => `خد ${AD(n)} قدرات من الشارع`, g: [3, 5, 8], r: [30, 50, 80] },
    { k: 'near', t: (n) => `عدّي ${AD(n)} عقبات من قريب`, g: [3, 6, 10], r: [30, 50, 80] },
    { k: 'combo', t: (n) => `كومبو ${AD(n)} في جري واحد`, g: [8, 14, 24], r: [30, 50, 85], max: true },
  ];
  const WK_GOAL = 6000, WK_REW = 300;
  function ensureDaily() {
    const dn = dayNum(); const wn = Math.floor((dn + 3) / 7); if (meta.wk.w !== wn) meta.wk = { w: wn, prog: 0, claimed: false };
    if (meta.m.day !== dn) {
      let seed = dn * 2654435761 % 4294967296; const rnd2 = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
      const idx = MPOOL.map((_, i) => i).sort(() => rnd2() - 0.5).slice(0, 3);
      meta.m = { day: dn, list: idx.map((i, j) => ({ i, lvl: j, prog: 0, done: false, claimed: false })) };
    }
    if (meta.streak.last !== dn) { meta.streak.n = meta.streak.last === dn - 1 ? meta.streak.n + 1 : 1; meta.streak.last = dn; }
    saveMeta();
  }
  ensureDaily();
  function mp(kind, n, isMax) {
    let hit = false;
    meta.m.list.forEach((m) => {
      const def = MPOOL[m.i]; if (def.k !== kind || m.done) return;
      m.prog = isMax ? Math.max(m.prog, n) : m.prog + n;
      if (m.prog >= def.g[m.lvl]) { m.prog = def.g[m.lvl]; m.done = true; hit = true; }
    });
    if (hit) { showToast('🎯 خلّصت مهمة! خدها من المهام'); saveMeta(); }
  }
  const MAXC = CR.MAX_CUSTOM;
  profile.customs.forEach((c) => S.unlocked.add(c.id));
  CR.ANIMALS.forEach((a) => S.unlocked.add(a.id));
  function pantsFor(L) { return L.outfit === 'girl_dress' || L.outfit === 'girl_skirt' ? '#d9a06b' : (L.outfit === 'mech' ? L.top : L.bottom); }
  function customDef(c) {
    const base = CHARACTERS.find((x) => x.perk === c.perk) || CHARACTERS[0];
    const L = CR.sanitizeLook(c.look || { top: c.shirt || '#2f9e8f' });
    const vk = CR.VOICES.some((v) => v[0] === c.voice) ? c.voice : 'normal';
    const pants = (L.outfit === 'girl_dress' || L.outfit === 'girl_skirt') ? c.skin : pantsFor(L);
    return { id: c.id, custom: true, name: c.name, cost: 0, perk: c.perk, perkText: base.perkText, skin: c.skin, shirt: L.outfit === 'abaya' ? L.bottom : L.top, pants, shoe: L.shoe, hair: false, look: L, female: L.gender === 'g', glasses: !!L.glasses,
      cover: c.cover, coverColor: c.coverColor, hairColor: c.hairColor, style: base.style, quotes: ['يلا بينا!', 'أنا جاي!', 'سكة السلامة!'], phrases: CR.cleanPhrases(c.phrases), voice: CR.voiceOf(vk), voiceKey: vk, faceKey: c.face ? c.id : undefined, hat: meta.hats.eq[c.id] };
  }
  function builtDef(b) {
    const o = profile.looks[b.id] || {}; const d = Object.assign({}, b, o.skin ? { skin: o.skin } : {}, o.shirt ? { shirt: o.shirt } : {}, o.hairColor ? { hairColor: o.hairColor } : {});
    if (o.cover) { d.cover = o.cover; if (o.coverColor) d.coverColor = o.coverColor; }
    if (o.face || (b.faceImg && faceTexCache[b.id])) d.faceKey = b.id;
    if (profile.names[b.id]) d.name = profile.names[b.id];
    if (Array.isArray(profile.phr[b.id])) d.phrases = CR.cleanPhrases(profile.phr[b.id]);
    if (profile.voices[b.id]) d.voice = CR.voiceOf(profile.voices[b.id]);
    d.edited = !!(profile.looks[b.id] || profile.names[b.id] || profile.phr[b.id] || profile.voices[b.id]); d.hat = meta.hats.eq[b.id]; return d;
  }
  let draftDef = null;
  const allDefs = () => CHARACTERS.concat(CR.ANIMALS).map(builtDef).concat(profile.customs.map(customDef)).concat(draftDef ? [draftDef] : []);
  const getDef = (id) => allDefs().find((c) => c.id === id);
  if (!getDef(S.charId) || !S.unlocked.has(S.charId)) S.charId = 'lembi';
  const charDef = () => getDef(S.charId);

  // player
  let rig = null;
  const playerHolder = new THREE.Group(); scene.add(playerHolder);
  blob = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3 }));
  blob.rotation.x = -PI / 2; blob.position.y = 0.03; blob.visible = !SHADOW_ON; scene.add(blob);
  function setCharacter(id) {
    S.charId = id; store.set('char', id);
    if (rig) { playerHolder.remove(rig.root); killRig(rig); }
    rig = buildCharacter(charDef()); playerHolder.add(rig.root); fx.bind(rig, playerHolder);
    if (VFX >= 1 && SHADOW_ON) rig.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  // entities
  const obstacles = [], coinsE = [], boots = [];
  const coinGeo = cyl(0.34, 0.34, 0.09, 16), coinMat = new THREE.MeshToonMaterial({ color: '#ffc400', emissive: '#7a5200', gradientMap: gradient });
  function makeCoin() {
    const g = new THREE.Group(); const c = new THREE.Mesh(coinGeo, coinMat); c.rotation.x = PI / 2; g.add(c);
    const r = new THREE.Mesh(torus(0.34, 0.035, 5, 16), toonMat('#fff3a0')); g.add(r); return g;
  }
  function makeBoots() {
    const g = new THREE.Group();
    add(g, T(box(0.5, 0.34, 0.9), '#e63946', 0, 0, 0), T(box(0.5, 0.12, 0.98), '#fff', 0, -0.2, 0), T(box(0.46, 0.5, 0.4), '#e63946', 0, 0.3, 0.2));
    [-1, 1].forEach((s) => { const w = T(box(0.5, 0.08, 0.3), '#ffd23f', s * 0.5, 0.35, 0.2, false); w.rotation.z = s * 0.4; g.add(w); });
    return g;
  }
  function makePow(type) {
    const g = new THREE.Group();
    if (type === 'boots') return makeBoots();
    const col = { magnet: '#d62828', mult: '#22a559', jet: '#3b82f6', star: '#ffc400', luck: '#2ecc71', hjump: '#ff8c42' }[type];
    const orb = new THREE.Mesh(sph(0.5, 14, 10), new THREE.MeshToonMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, gradientMap: gradient, transparent: true, opacity: 0.55 })); orb.material.userData.own = true; g.add(orb);
    if (type === 'magnet') { const u = T(torus(0.24, 0.09, 6, 14, PI), '#d62828', 0, -0.05, 0); u.rotation.z = 0; g.add(u); g.add(T(box(0.18, 0.2, 0.18), '#e8e8e8', -0.24, -0.15, 0, false)); g.add(T(box(0.18, 0.2, 0.18), '#e8e8e8', 0.24, -0.15, 0, false)); }
    else if (type === 'mult') { const l = labelPlane('×٢', '#22a559', '#ffffff', 0.8, 0.5); l.position.z = -0.52; g.add(l); const l2 = labelPlane('×٢', '#22a559', '#ffffff', 0.8, 0.5); l2.position.z = 0.52; l2.rotation.y = PI; g.add(l2); }
    else if (type === 'jet') { g.add(T(cyl(0.11, 0.11, 0.5, 8), '#e8e8e8', -0.14, 0, 0, false), T(cyl(0.11, 0.11, 0.5, 8), '#e8e8e8', 0.14, 0, 0, false), T(cone(0.1, 0.2, 8), '#ff7a2a', -0.14, -0.33, 0, false), T(cone(0.1, 0.2, 8), '#ff7a2a', 0.14, -0.33, 0, false)); }
    else if (type === 'luck') { [[-0.13, 0.13], [0.13, 0.13], [-0.13, -0.13], [0.13, -0.13]].forEach(([px, py]) => g.add(T(sph(0.15, 8, 6), '#7dffc4', px, py, -0.02, false, { emissive: '#1a8c4a' }))); g.add(T(cyl(0.04, 0.04, 0.3, 6), '#1a8c4a', 0.1, -0.24, 0, false)); }
    else if (type === 'hjump') { for (let i = 0; i < 3; i++) { const t2 = T(torus(0.2 - i * 0.03, 0.045, 6, 12), '#ffd0a8', 0, -0.18 + i * 0.18, 0, false); t2.rotation.x = PI / 2; g.add(t2); } }
    else if (type === 'star') { const st = T(new THREE.OctahedronGeometry(0.28), '#fff1a0', 0, 0, 0, false, { emissive: '#ffb400' }); st.scale.set(1, 1, 0.5); st.geometry.userData.own = true; g.add(st); }
    return g;
  }
  function pickPow() { const W = [['boots', 2], ['magnet', 2], ['mult', 2], ['jet', 1.4], ['star', 1.6], ['luck', 1.4], ['hjump', 1.4]]; let r = Math.random() * 11.8; for (const [k, w] of W) { r -= w; if (r <= 0) return k; } return 'boots'; }
  // free per-instance GPU resources (cached shared geometry/materials are left alone)
  function drop(g) {
    scene.remove(g);
    g.traverse((m) => { if (m.geometry && m.geometry.userData.own) { m.geometry.dispose(); m.geometry.userData.own = false; } const mt = m.material; if (mt && mt.userData && mt.userData.own) { mt.dispose(); mt.userData.own = false; } });
  }
  const vendors = []; let chaser = null;
  function clearEntities() {
    [obstacles, coinsE, boots, vendors].forEach((arr) => { arr.forEach((o) => drop(o.g)); arr.length = 0; });
    if (chaser) chaser.g.visible = false;
  }
  function pickObstacle() {
    const Wi = WORLDS[S.world] || {};
    const Wo = Wi.obsW;
    const avail = Object.entries(OBSTACLE_META).filter(([, m]) => S.dist >= m.minD)
      .map(([k, m]) => [k, Wo && Wo[k] !== undefined ? Wo[k] : m.weight]).filter(([k, w]) => w > 0 && !((k === 'dropper' || k === 'doorman') && (Wi.interior || Wi.noBuildings)));
    if (!avail.length) return 'barrier';
    const total = avail.reduce((s, [, w]) => s + w, 0); let r = Math.random() * total;
    for (const [k, w] of avail) { r -= w; if (r <= 0) return k; }
    return avail[0][0];
  }
  function spawnObstacle(type, lane, d) {
    const b = OBSTACLE_BUILD[type](); const meta = OBSTACLE_META[type];
    const o = Object.assign({ type, meta, d, x: LANES[lane], lane, active: false, dir: Math.random() < 0.5 ? -1 : 1, t: Math.random() * 5 }, b);
    if (type === 'mother' || type === 'driver') { const gp = type === 'driver' ? 2.4 : 2.2; o.gp = gp; o.x = -o.dir * 5.2; o.inner.rotation.y = o.dir > 0 ? -PI / 2 : PI / 2; o.boxes[1].dx = o.dir * gp; }
    if (o.cross) { o.x = -o.dir * 5.8; if (o.inner) o.inner.rotation.y = o.dir > 0 ? -PI / 2 : PI / 2; }
    if (o.door) o.t = Math.random() * 2.6;
    scene.add(o.g); obstacles.push(o); return o;
  }
  function spawnRow() {
    if (S.bonusT > 0) { const ln = Math.floor(S.nextObsD / 18) % 3; for (let i = 0; i < 7; i++) spawnCoin(LANES[ln], 0.7, S.nextObsD - i * 2.4); S.nextObsD += 18; return; }
    const free = Math.floor(Math.random() * 3), d = S.nextObsD; const used = [];
    const n = S.dist < 80 ? 1 : (S.rush > 0 ? 2 : (Math.random() < 0.5 ? 1 : 2));
    const lanes = [0, 1, 2].filter((l) => l !== free).sort(() => Math.random() - 0.5).slice(0, n);
    lanes.forEach((l) => {
      let type = pickObstacle();
      const MOV = ['mother', 'driver', 'dog', 'goat', 'cat', 'moto'];
      if (MOV.includes(type) && (n > 1 || used.includes('mv'))) type = 'tuktuk';
      if (lanes.length > 1 && OBSTACLE_META[type].kind === 'block' && used.includes('block')) type = 'barrier';
      used.push(MOV.includes(type) ? 'mv' : OBSTACLE_META[type].kind);
      spawnObstacle(type, MOV.includes(type) ? 1 : l, d);
    });
    // coin line in the free lane, arcs when obstacles are low
    if (Math.random() < 0.8) {
      const cl = free, cnt = 5;
      for (let i = 0; i < cnt; i++) spawnCoin(LANES[cl], 0.9, d - 6 + i * 2.2);
    }
    // coins on top of jump obstacles as an arc (rewards jumping)
    lanes.forEach((l) => { const o = obstacles[obstacles.length - 1]; if (o && o.meta.kind === 'jump' && Math.random() < 0.5) for (let i = 0; i < 5; i++) spawnCoin(LANES[l], 1.0 + Math.sin((i / 4) * PI) * 1.5, d - 4.4 + i * 2.2); });
    if (S.dist > 60 && S.dist >= S.nextBootD) { S.nextBootD = S.dist + rnd(300, 460); const type = pickPow(); const g = makePow(type); const lane = free; scene.add(g); boots.push({ g, type, d: d - 12, x: LANES[lane], y: 0.9 }); }
    if (S.dist > 140 && S.dist >= S.nextVendD) { S.nextVendD = S.dist + rnd(300, 500); const vt = pick(Object.keys(VENDORS)); const v = VENDORS[vt].build(); const lane = free; scene.add(v.g); vendors.push(Object.assign({ type: vt, d: d - 16, x: LANES[lane] }, v)); }
    const diffG = store.get('diff', 'normal');
    const gap = (clamp(40 - S.speed * 0.75, 17, 36) + rnd(0, 6)) * (S.rush > 0 ? 0.72 : 1) * (diffG === 'easy' ? 1.18 : diffG === 'hard' ? 0.85 : 1);
    if (S.rush > 0) for (let i = 0; i < 6; i++) spawnCoin(LANES[free], 0.9, d - 8 + i * 2.2);
    S.nextObsD = d + gap;
  }
  function spawnCoin(x, y, d) { const g = makeCoin(); scene.add(g); coinsE.push({ g, d, x, y, got: false }); }

  // ---------- street vendors (touch = reward) ----------
  function vendMan(robe, skin) {
    const m = new THREE.Group();
    add(m, T(cyl(0.24, 0.44, 1.35, 12), robe, 0, 0.9, 0), T(sph(0.22, 12, 10), skin || '#c98d5a', 0, 1.82, 0), T(cyl(0.2, 0.22, 0.14, 10), '#f0ead8', 0, 2.0, 0));
    const arm = T(cap(0.06, 0.35), robe, 0.32, 1.3, -0.1); arm.rotation.x = -1.0; m.add(arm);
    return m;
  }
  const VENDORS = {
    soos: { phrase: 'عرقسوس يا رايق!', build() {
      const g = new THREE.Group(); const m = vendMan('#7a4a8a'); g.add(m);
      add(g, T(cyl(0.3, 0.3, 0.7, 10), '#d8b84a', 0, 1.25, 0.42, false, { transparent: true, opacity: 0.85, emissive: '#5a4a10' }), T(cyl(0.32, 0.32, 0.08, 10), '#b08a2a', 0, 1.62, 0.42, false));
      g.add(T(cyl(0.06, 0.06, 0.14, 6), '#e8e8e2', 0.34, 1.35, -0.25, false));
      return { g };
    } },
    batata: { phrase: 'بطاطا سخنة!', build() {
      const g = new THREE.Group();
      add(g, T(box(1.1, 0.7, 1.5), '#8a3a2a', 0, 0.6, 0), T(box(1.14, 0.1, 1.54), '#d8b85a', 0, 1.0, 0, false),
        T(cyl(0.08, 0.08, 0.5, 6), '#5a5a5e', 0.4, 1.3, 0.5), T(sph(0.14, 6, 5), '#9a9a9e', 0.4, 1.62, 0.5, false),
        T(cyl(0.24, 0.24, 0.12, 8), '#3a3a3e', -0.62, 0.24, 0), T(cyl(0.24, 0.24, 0.12, 8), '#3a3a3e', 0.62, 0.24, 0));
      g.children[4].rotation.z = PI / 2; g.children[5].rotation.z = PI / 2;
      for (let i = 0; i < 5; i++) g.add(T(sph(0.09, 6, 5), '#e8862b', rnd(-0.3, 0.3), 1.1, rnd(-0.5, 0.5), false));
      const m = vendMan('#3a5a3a'); m.position.set(0, 0, 1.1); m.rotation.y = PI; g.add(m);
      return { g };
    } },
    foul: { phrase: 'فول يا فول!', build() {
      const g = new THREE.Group();
      add(g, T(box(1.0, 0.6, 1.3), '#2a5a8a', 0, 0.55, 0), T(cyl(0.42, 0.36, 0.55, 12), '#b8bcc4', 0, 1.1, 0), T(cyl(0.44, 0.44, 0.08, 12), '#8a8e96', 0, 1.4, 0, false),
        T(cyl(0.24, 0.24, 0.12, 8), '#3a3a3e', -0.56, 0.24, 0), T(cyl(0.24, 0.24, 0.12, 8), '#3a3a3e', 0.56, 0.24, 0));
      g.children[3].rotation.z = PI / 2; g.children[4].rotation.z = PI / 2;
      const m = vendMan('#6a3a2a'); m.position.set(0, 0, 1.0); m.rotation.y = PI; g.add(m);
      return { g };
    } },
  };

  // ---------- the chaser: angry neighbor who closes in when you stumble ----------
  function makeChaser() {
    const g = new THREE.Group(), wl = [], robe = pick(['#7a4a2a', '#3a5a8a', '#5a3a6a']);
    add(g, T(cyl(0.26, 0.5, 1.5, 12), robe, 0, 0.95, 0), T(sph(0.24, 12, 10), '#c98d5a', 0, 1.95, 0),
      T(cyl(0.2, 0.22, 0.16, 10), '#f0ead8', 0, 2.16, 0), T(box(0.22, 0.05, 0.05), '#1a0f08', 0, 1.86, -0.22, false));
    const b1 = T(box(0.12, 0.04, 0.03), '#1a0f08', -0.09, 2.04, -0.2, false); b1.rotation.z = 0.4; g.add(b1);
    const b2 = T(box(0.12, 0.04, 0.03), '#1a0f08', 0.09, 2.04, -0.2, false); b2.rotation.z = -0.4; g.add(b2);
    [-1, 1].forEach((s) => { const l = T(cap(0.09, 0.5), '#3a3a46', s * 0.13, 0.3, 0); g.add(l); wl.push(l); });
    const ra = new THREE.Group(); ra.position.set(0.34, 1.6, 0);
    ra.add(T(cap(0.07, 0.45), robe, 0, 0.22, 0), T(box(0.14, 0.05, 0.3), '#c0392b', 0, 0.55, -0.05, false));
    ra.rotation.x = -2.4; g.add(ra);
    const la = T(cap(0.07, 0.4), robe, -0.34, 1.5, 0); la.rotation.x = -0.8; g.add(la);
    g.visible = false;
    return { g, wl, ra, t: 0, warn1: 0, warn2: 0 };
  }

  // ---------- control ----------
  function setLane(l) { if (l < 0 || l > 2 || l === S.lane) return; S.lane = l; audio.play('lane'); }
  function jump() {
    if (S.mode !== 'playing' || S.jet > 0) return;
    mp('jump', 1);
    if (S.y <= 0.02 && S.hitT <= 0) { S.vy = (charDef().perk === 'slide' ? 15.6 : 14) * (S.hjump > 0 ? 1.32 : 1); S.slide = 0; audio.play('jump'); emit(S.x, 0.1, 0, '#d8c9a8', 6, 1.4, 2, 0.5, 0.5, 6, S.speed * 0.8); say('jump'); }
  }
  function slide() {
    if (S.mode !== 'playing' || S.hitT > 0 || S.jet > 0) return;
    if (S.y > 0.05) { S.vy = -20; return; }
    if (S.slide <= 0) { mp('slide', 1); S.slide = charDef().perk === 'slide' ? 1.05 : 0.8; audio.play('slide'); say('slide'); }
  }
  let tx = 0, ty = 0, tid = null;
  canvas.addEventListener('pointerdown', (e) => { audio.init(); tx = e.clientX; ty = e.clientY; tid = e.pointerId; });
  canvas.addEventListener('pointermove', (e) => {
    if (tid !== e.pointerId) return;
    const dx = e.clientX - tx, dy = e.clientY - ty;
    if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
    if (Math.abs(dx) > Math.abs(dy)) setLane(S.lane + (dx > 0 ? 1 : -1)); else if (dy < 0) jump(); else slide();
    tid = null;
  });
  const endPt = (e) => { if (tid === e.pointerId) { tid = null; } };
  canvas.addEventListener('pointerup', endPt); canvas.addEventListener('pointercancel', endPt);
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a') setLane(S.lane - 1); else if (k === 'ArrowRight' || k === 'd') setLane(S.lane + 1);
    else if (k === 'ArrowUp' || k === 'w' || k === ' ') jump(); else if (k === 'ArrowDown' || k === 's') slide();
    else if (k === 'p' || k === 'Escape') { if (S.mode === 'playing') setPause(true); else if (S.mode === 'paused') setPause(false); }
    else return; e.preventDefault();
  });

  // ---------- flow ----------
  function setMute() { const m = !audio.muted; audio.setMuted(m); muteBtn.innerHTML = muteBtn2.innerHTML = m ? SPK_OFF : SPK_ON; }
  muteBtn.innerHTML = muteBtn2.innerHTML = audio.muted ? SPK_OFF : SPK_ON;
  [muteBtn, muteBtn2].forEach((b) => b.addEventListener('click', () => { audio.init(); setMute(); audio.play('click'); }));
  function show(layer, on) { layer.classList.toggle('sk-hidden', !on); }

  function renderCards() {
    cards.innerHTML = '';
    allDefs().forEach((c) => {
      const locked = !S.unlocked.has(c.id);
      const card = el('div', 'sk-card' + (c.id === S.charId ? ' sk-sel' : '') + (locked ? ' sk-locked' : ''));
      const img = c.art ? `<img class="sk-art" src="${c.art}" alt="">` : (portraits[c.id] ? `<img src="${portraits[c.id]}" alt="">` : '<div class="sk-ph"></div>');
      card.innerHTML = `${img}${locked ? `<div class="sk-lock">${LOCK}</div>` : ''}<div class="sk-nm">${c.name}</div><div class="sk-st">${locked ? `<span class="sk-coin" style="width:14px;height:14px"></span>${AD(c.cost)}` : (c.id === S.charId ? 'مختار ✓' : 'متاح')}</div>`;
      card.addEventListener('click', () => { audio.init(); chooseChar(c.id); });
      cards.appendChild(card);
    });
    if (profile.customs.length < MAXC) {
      const add = el('div', 'sk-card sk-add', '<div class="sk-plus">+</div><div class="sk-nm">اعمل شخصيتك</div>');
      add.addEventListener('click', () => { audio.init(); audio.play('click'); openEditor(null); }); cards.appendChild(add);
    }
    const c = charDef(); cName.textContent = c.name; cPerk.textContent = c.perkText; editBtn.style.display = S.unlocked.has(c.id) ? '' : 'none';
    bank.querySelector('#bank').textContent = AD(S.bank);
    bestLine.textContent = S.best ? `أعلى نتيجة: ${AD(S.best)}` : 'اسحب الكروت واختار شخصيتك';
  }
  function chooseChar(id) {
    const c = getDef(id);
    if (!S.unlocked.has(id)) {
      if (S.bank >= c.cost) { S.bank -= c.cost; store.set('bank', S.bank); S.unlocked.add(id); store.set('unlocked', [...S.unlocked].join(',')); audio.play('power'); showToast(`فتحت ${c.name}!`); }
      else { audio.play('hit'); showToast(`محتاج ${AD(c.cost - S.bank)} لحلوح كمان`); return; }
    } else audio.play('click');
    setCharacter(id); renderCards();
    const sel = cards.children[allDefs().findIndex((x) => x.id === id)]; if (sel && sel.scrollIntoView) { try { sel.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) { /* ignore */ } }
  }

  const portraits = {}; let draftPortrait = '';
  function makePortraits(onlyId) {
    try {
      const size = 160, rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
      const ps = new THREE.Scene(); ps.add(new THREE.HemisphereLight('#ffffff', '#9a8a7a', 1.8)); const dl = new THREE.DirectionalLight('#fff', 2.4); dl.position.set(-3, 5, -6); ps.add(dl);
      const pc = new THREE.PerspectiveCamera(30, 1, 0.1, 50); pc.position.set(0.7, 1.35, -4.3); pc.lookAt(0, 1.05, 0);
      const buf = new Uint8Array(size * size * 4), cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d');
      const prev = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
      allDefs().filter((c) => !onlyId || c.id === onlyId).forEach((c) => {
        const r = buildCharacter(c); animateChar(r, 0.2, 'run', c.style); ps.add(r.root); r.root.rotation.y = 0.35;
        renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(ps, pc);
        renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf); renderer.setRenderTarget(null);
        const id = cx.createImageData(size, size);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const si = ((size - 1 - y) * size + x) * 4, di = (y * size + x) * 4; id.data[di] = buf[si]; id.data[di + 1] = buf[si + 1]; id.data[di + 2] = buf[si + 2]; id.data[di + 3] = buf[si + 3]; }
        cx.putImageData(id, 0, 0); portraits[c.id] = cv.toDataURL('image/png'); ps.remove(r.root); killRig(r);
        if (onlyId && onlyId === '__draft') draftPortrait = portraits[c.id];
      });
      renderer.setClearColor(prev, prevA); rt.dispose();
    } catch (e) { /* portraits optional */ }
  }

  function resetRun() {
    clearEntities();
    Object.assign(S, { t: 0, phraseT: 4, dist: 0, coins: 0, runCoins: 0, lane: 1, x: 0, y: 0, vy: 0, slide: 0, inv: 0, boots: 0, mag: 0, mult: 0, jet: 0, rush: 0, combo: 0, comboT: 0, bonus: 0, maxCombo: 0, revived: false, banked: 0, nextRushD: 520, hitT: 0, shake: 0, nextObsD: 70, nextBootD: 420, nextVendD: 300, streak: 0, speed: 0, chase: 0, luck: 0, hjump: 0, vends: 0, chaseMax: 0, bonusT: 0, nextSceneD: 420 });
    hidePows();
    const perk = charDef().perk;
    S.shield = perk === 'shield' ? 1 : perk === 'shield2' ? 2 : 0;
    if (perk === 'start') S.boots = 5;
    if (perk === 'startmag') S.mag = 8;
    if (perk === 'startmult') S.mult = 8;
    S.world = worldAt(55); snapEnv(S.world); audio.setWorld(WORLDS[S.world].amb);
    segs.forEach((s, i) => { s.d = -SEG + i * SEG; buildSegment(s); }); nextSegD = segs[segs.length - 1].d + SEG;
    if (chaser) { chaser.g.visible = false; chaser.warn1 = chaser.warn2 = 0; }
    scoreV.textContent = AD(0); coinV.textContent = AD(0);
  }
  function startRun() {
    audio.init(); audio.resume(); audio.startMusic(); audio.play('click');
    clearInterval(rvTimer); show(reviveL, false); resetRun(); S.mode = 'playing'; show(menu, false); show(over, false); show(pause, false); show(hud, true);
    hint.classList.toggle('sk-on', S.firstRun); if (S.firstRun) setTimeout(() => hint.classList.remove('sk-on'), 4500); S.firstRun = false; store.set('played', '1');
    setTimeout(() => say('start', true), 400);
  }
  function toMenu() { refreshBonusBtn();
    clearInterval(rvTimer); show(reviveL, false); S.mode = 'menu'; clearEntities(); resetRun(); S.mode = 'menu'; ensureDaily(); try { updateDot(); } catch (e) { /* not ready */ }
    show(menu, true); show(over, false); show(pause, false); show(hud, false); bubble.classList.remove('sk-on'); renderCards(); setCharacter(S.charId);
  }
  function setPause(on) {
    if (on && S.mode === 'playing') { S.mode = 'paused'; show(pause, true); audio.suspend(); }
    else if (!on && S.mode === 'paused') { S.mode = 'playing'; show(pause, false); audio.resume(); }
  }
  function scoreNow() { const m = charDef().perk === 'score' ? 1.25 : 1; return Math.floor((S.dist * 0.5 + S.runCoins * 10 + S.bonus) * m); }
  const REVIVE_COST = 100;
  const reviveL = el('div', 'sk-layer sk-modal sk-hidden'); const rvTitle = el('h2', '', 'كمّل الجري؟'); const rvInfo = el('div', 'sk-line'); const rvCount = el('div', 'sk-big-score', '٦');
  const rvYes = el('button', 'sk-btn sk-green sk-big', 'كمّل'); const rvNo = el('button', 'sk-btn sk-blue', 'لأ كفاية'); reviveL.append(rvTitle, rvInfo, rvCount, rvYes, rvNo);
  let rvT = 0, rvTimer = 0;
  function bankNow() { const dlt = S.runCoins - S.banked; if (dlt > 0) { S.bank += dlt; S.banked = S.runCoins; store.set('bank', S.bank); } }
  function gameOver() {
    S.mode = 'over'; S.hitT = 1; S.stop = 0.14; S.ramp = 0.9; fx.sparks(S.x, 1, -0.4, 40); audio.play('hit'); S.shake = 1; buzz(220);
    bankNow(); hidePows(); S.combo = 0;
    say('hit', true);
    setTimeout(() => {
      if (S.mode !== 'over') return;
      if (!S.revived && S.bank >= REVIVE_COST && S.dist > 60) showRevive(); else finalOver();
    }, 1200);
  }
  function showRevive() {
    rvInfo.innerHTML = `تدفع ${AD(REVIVE_COST)} لحلوح وتكمل من مكانك<br>معاك ${AD(S.bank)}`; rvT = 6; rvCount.textContent = AD(6); show(hud, false); show(over, false); show(reviveL, true);
    clearInterval(rvTimer); rvTimer = setInterval(() => { rvT -= 0.25; rvCount.textContent = AD(Math.max(0, Math.ceil(rvT))); if (rvT <= 0) { clearInterval(rvTimer); if (S.mode === 'over' && !reviveL.classList.contains('sk-hidden')) { show(reviveL, false); finalOver(); } } }, 250);
  }
  rvYes.addEventListener('click', () => {
    if (S.mode !== 'over' || S.bank < REVIVE_COST) return; clearInterval(rvTimer);
    S.bank -= REVIVE_COST; store.set('bank', S.bank); S.revived = true; audio.play('power'); buzz(40);
    for (let i = obstacles.length - 1; i >= 0; i--) { const z = S.dist - obstacles[i].d; if (z > -40 && z < 12) { drop(obstacles[i].g); obstacles.splice(i, 1); } }
    S.hitT = 0; S.inv = 3.2; S.mode = 'playing'; S.speed = 8; S.y = 0; S.vy = 0; show(reviveL, false); show(hud, true); say(['كمّلنا!', 'مين قال إني خلصت'], true);
  });
  rvNo.addEventListener('click', () => { clearInterval(rvTimer); show(reviveL, false); finalOver(); });
  function finalOver() {
    const sc = scoreNow(); const rec = sc > S.best; if (rec) { S.best = sc; store.set('best', sc); }
    const newT = TITLES.filter((t) => !meta.titles.includes(t.id) && t.test(S));
    newT.forEach((t) => meta.titles.push(t.id));
    meta.board.push({ s: sc, c: charDef().name, d: dayNum(), m: Math.floor(S.dist) }); meta.board.sort((a, b) => b.s - a.s); meta.board = meta.board.slice(0, 5);
    mp('dist', Math.floor(S.dist), true); mp('coins', S.runCoins); ensureDaily(); meta.wk.prog += Math.floor(S.dist); saveMeta();
    audio.play('over'); show(hud, false); show(reviveL, false); clearInterval(rvTimer); lastShare = { sc, dist: Math.floor(S.dist), coins: S.runCoins, rec };
    overTitle.textContent = rec ? 'رقم جديد!' : pick(['يا نهار أسود!', 'خبطة!', 'الشارع غلبك']);
    overScore.textContent = AD(sc);
    overLines.innerHTML = `اللحاليح: ${AD(S.runCoins)} &nbsp;•&nbsp; المسافة: ${AD(S.dist)} متر<br>أعلى نتيجة: ${AD(S.best)}`;
    if (newT.length) { overLines.innerHTML += '<br>' + newT.map((t) => `🏅 لقب جديد: <b>${t.name}</b>`).join(' • '); audio.play('world'); }
    show(over, true);
  }
  let lastShare = null;
  const BONUS_CD = 6 * 3600 * 1000;
  function startBonus() {
    audio.init();
    const last = +(store.get('bonusTs', '0'));
    if (Date.now() - last < BONUS_CD) { showToast('البونص لسه بيتحمّل'); return; }
    store.set('bonusTs', String(Date.now()));
    startRun(); worldOv = 13; S.bonusT = 25; S.inv = 2;
    segs.forEach((sg) => buildSegment(sg)); snapEnv(worldAt(55)); S.world = worldAt(55); audio.setWorld(WORLDS[S.world].amb); showBanner(WORLDS[S.world]);
    popText('🎁 جولة البونص: ٢٥ ثانية لحاليح من غير عوائق!');
    refreshBonusBtn();
  }
  function endBonus() {
    S.bonusT = 0; worldOv = -1; S.mode = 'over'; bankNow();
    const extra = S.runCoins; S.bank += extra; store.set('bank', S.bank);
    popText('🎁 البونص ضاعف لحاليحك! +' + AD(extra)); audio.play('power'); buzz(60);
    refreshBonusBtn(); finalOver();
  }
  function refreshBonusBtn() {
    const left = BONUS_CD - (Date.now() - +(store.get('bonusTs', '0')));
    bonusBtn.disabled = left > 0;
    bonusBtn.textContent = left > 0 ? `🎁 البونص بعد ${AD(Math.ceil(left / 3600000))} ساعة` : '🎁 جولة البونص';
  }
  bonusBtn.addEventListener('click', startBonus);
  playBtn.addEventListener('click', startRun); againBtn.addEventListener('click', startRun);
  pauseBtn.addEventListener('click', () => { audio.init(); setPause(true); }); resumeBtn.addEventListener('click', () => setPause(false));
  quitBtn.addEventListener('click', () => { audio.play('click'); toMenu(); }); menuBtn.addEventListener('click', () => { audio.play('click'); toMenu(); });
  const autoPause = () => { if (S.mode === 'playing') setPause(true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { autoPause(); audio.suspend(); } else if (S.mode !== 'paused') audio.resume(); });
  window.addEventListener('blur', autoPause); window.addEventListener('pagehide', autoPause);

  // ---------- power-ups, combo, popups ----------
  const popEl = el('div', 'sk-pop'); const comboEl = el('div', 'sk-combo');
  function popText(t) { popEl.textContent = t; popEl.classList.remove('sk-on'); void popEl.offsetWidth; popEl.classList.add('sk-on'); }
  function bumpCombo(n) { S.combo += n; S.comboT = 2.6; if (S.combo > S.maxCombo) { S.maxCombo = S.combo; mp('combo', S.maxCombo, true); } }
  function activatePow(ty, perk) {
    audio.play('power'); buzz(35); mp('pow', 1); const d = durOf(ty);
    if (ty === 'boots') { S.boots = d * (perk === 'boots' ? 1.5 : 1); say('boots', true); }
    else if (ty === 'magnet') { S.mag = d; say(['مغناطيس!', 'تعالوا يا لحاليح'], true); }
    else if (ty === 'mult') { S.mult = d; say(['لحاليح بالضعف!', 'كده نبقى أغنية'], true); }
    else if (ty === 'star') { S.inv = Math.max(S.inv, d); say(['مفيش حاجة تلمسني!', 'أنا حديد!'], true); }
    else if (ty === 'luck') { S.luck = d; say(['الحظ معايا النهاردة!', 'يا بخت من فهم حالي'], true); }
    else if (ty === 'hjump') { S.hjump = d; say(['رجليا زنبرك!', 'هطير فوق الكل!'], true); }
    else if (ty === 'jet') { S.jet = d; S.slide = 0; S.vy = 0; for (let i = 0; i < Math.floor(d * S.speed / 2.4); i++) spawnCoin(LANES[S.lane], 3.6, S.dist + 8 + i * 2.4); say(['طيارة يا باشا!', 'وصّلني السما'], true); }
    popText(POW[ty].icon + ' ' + POW[ty].name);
  }
  const powPills = {};
  const hudAttach = () => { Object.values(powPills).forEach((p2) => hudR.append(p2)); hud.append(comboEl); root.append(popEl); };
  Object.keys(POW).filter((k) => k !== 'boots').concat(['rush', 'bonus']).forEach((k) => { const pl = el('div', 'sk-pill sk-pow', (k === 'rush' ? '🚦' : k === 'bonus' ? '🎁' : POW[k].icon) + ' <span></span>'); pl.style.display = 'none'; powPills[k] = pl; });
  hudAttach();
  function hidePows() { Object.values(powPills).forEach((p2) => { p2.style.display = 'none'; }); }
  function updatePows() {
    const vals = { magnet: S.mag, mult: S.mult, jet: S.jet, star: S.inv > 2 ? S.inv : 0, rush: S.rush, luck: S.luck, hjump: S.hjump, bonus: S.bonusT };
    for (const k in powPills) { const v = vals[k] || 0; const pl = powPills[k]; const on = v > 0 && S.mode !== 'menu'; if (on) { pl.style.display = ''; pl.lastChild.textContent = AD(Math.ceil(v)); } else if (pl.style.display !== 'none') pl.style.display = 'none'; }
    const ct = S.combo >= 3 && S.mode === 'playing' ? `🔥 كومبو ×${AD(S.combo)}` : ''; if (comboEl.textContent !== ct) comboEl.textContent = ct;
  }

  // ---------- update ----------
  function collide(o) {
    const pz = 0, pw = 0.32, pd = 0.3, ph = S.slide > 0 ? 0.7 : 1.7;
    const oz = S.dist - o.d;
    for (const b of o.boxes) {
      if (Math.abs(S.x - (o.x + b.dx)) < pw + b.w / 2 && Math.abs(pz - (oz + b.dz)) < pd + b.d / 2 && S.y < b.b + b.h && S.y + ph > b.b) return true;
    }
    return false;
  }
  function update(dt) {
    const perk = charDef().perk;
    S.t += dt;
    const diff = store.get('diff', 'normal');
    const base = Math.min(31, (15 + S.dist * 0.0055) * (diff === 'easy' ? 0.85 : diff === 'hard' ? 1.15 : 1));
    const target = S.mode === 'over' ? 0 : base * (S.boots > 0 ? 1.4 : 1);
    S.speed += (target - S.speed) * Math.min(1, dt * (S.mode === 'over' ? 4 : 2.2));
    S.dist += S.speed * dt;
    audio.setEnergy(clamp(S.speed / 30, 0, 1));

    // player
    S.x += (LANES[S.lane] - S.x) * Math.min(1, dt * 14);
    if (S.jet > 0) { if (S.mode === 'playing') S.jet -= dt; S.vy = 0; S.y += (3.3 - S.y) * Math.min(1, dt * 3.5); S.slide = 0; if (S.jet <= 0) { S.jet = 0; S.inv = Math.max(S.inv, 1.8); } if (Math.random() < 0.7) emit(S.x + rnd(-0.12, 0.12), S.y + 0.55, 0.3, '#ffb02a', 1, 0.25, -2, 0.3, 0.35, 0, S.speed * 0.9); }
    else if (S.y > 0 || S.vy > 0) { S.vy -= 38 * dt; S.y += S.vy * dt; if (S.y <= 0) { S.y = 0; if (S.vy < -4) emit(S.x, 0.1, 0, '#d8c9a8', 7, 1.4, 2, 0.5, 0.5, 6, S.speed * 0.8); S.vy = 0; } }
    if (S.slide > 0) S.slide -= dt;
    if (S.inv > 0) S.inv -= dt;
    if (S.boots > 0) { S.boots -= dt; if (S.boots <= 0) { S.boots = 0; } }
    if (S.mode === 'playing') {
      if (S.mag > 0) S.mag = Math.max(0, S.mag - dt); if (S.mult > 0) S.mult = Math.max(0, S.mult - dt);
      if (S.luck > 0) S.luck = Math.max(0, S.luck - dt); if (S.hjump > 0) S.hjump = Math.max(0, S.hjump - dt);
      if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
      if (S.rush > 0) { S.rush -= dt; if (S.rush <= 0) { S.rush = 0; S.bonus += 100; popText('عدّيت الزحمة! +١٠٠'); audio.play('power'); } }
      else if (S.dist >= S.nextRushD && S.jet <= 0 && S.dist > 100) { S.rush = 14; S.nextRushD = S.dist + rnd(750, 950); showBanner({ name: 'ساعة الزحمة!', sub: 'لحاليح ×٢ والشارع زحمة' }); audio.play('world'); buzz(60); }
    }
    if (S.hitT > 0 && S.mode === 'playing') S.hitT -= dt;

    segs.forEach((sg) => { sg.g.position.z = S.dist - sg.d; });
    // spawn world
    segs.forEach((s) => { if (S.dist - s.d - SEG / 2 > 14) { s.d = nextSegD; nextSegD += SEG; buildSegment(s); } });
    const wNow = worldAt(S.dist + 55);
    if (wNow !== S.world) { S.world = wNow; envWorld = wNow; audio.setWorld(WORLDS[wNow].amb); if (S.mode === 'playing') { showBanner(WORLDS[wNow]); audio.play('world'); } }
    if (S.mode === 'playing') while (S.nextObsD < S.dist + 120) spawnRow();

    // obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i]; const z = S.dist - o.d;
      if (o.dropping) {
        const D = o.dropping;
        if (D.state === 'wait' && z > -14) { D.state = 'fall'; audio.play('fall'); }
        if (D.state === 'fall') {
          D.vy += 22 * dt; D.it.position.y -= D.vy * dt; D.it.rotation.x += dt * 3;
          D.marker.scale.setScalar(0.4 + (1 - D.it.position.y / 5.4) * 0.7);
          o.boxes[0].b = D.it.position.y - 0.3; o.boxes[0].h = 0.6;
          if (D.it.position.y <= 0.12) { emit(o.x, 0.4, z, '#c8c8d8', 14, 3, 4, 0.4, 0.7, 10); audio.play('smash'); drop(o.g); obstacles.splice(i, 1); continue; }
        }
      }
      if (o.deco) {
        const D = o.deco;
        if (z > -30 && D.t < 1) { D.t = Math.min(1, D.t + dt * 1.4); D.fig.position.z = 0.08 + D.t * 0.55; D.fig.rotation.y = Math.sin(D.t * PI) * -0.3; D.wave.rotation.z = 0.9 + Math.sin(S.t * 7) * 0.3; }
        if (!D.said && z > -3 && z < 4) { D.said = true; say([D.line], true); if (rig && rig.k7) { rig.hint = 'happy'; rig.hintT = 0.8; } }
      }
      if (o.type === 'mother' || o.type === 'driver') {
        o.t += dt;
        if (!o.active && z > -36) o.active = true;
        if (o.active) { const sp = o.type === 'driver' ? 4.2 : 3.6; o.x += o.dir * sp * dt; if (Math.abs(o.x) > 5.6) { o.dir *= -1; o.inner.rotation.y = o.dir > 0 ? -PI / 2 : PI / 2; o.boxes[1].dx = o.dir * o.gp; } }
        const sw = Math.sin(o.t * 14) * 0.9; o.wl[0].rotation.x = sw; o.wl[1].rotation.x = -sw; o.cl[0].rotation.x = -sw; o.cl[1].rotation.x = sw;
        o.ch.position.y = Math.abs(Math.sin(o.t * 14)) * 0.08;
        const sw2 = Math.sin(o.t * 9); if (o.slp) o.slp.rotation.x = -0.2 + sw2 * 0.5; if (o.sd) o.sd.rotation.x = -0.3 + sw2 * 0.4;
      }
      if (o.cross) {
        o.t += dt;
        if (!o.active && z > -36) o.active = true;
        if (o.active) o.x += o.dir * o.cross.sp * dt;
        if (o.wl) { const sw = Math.sin(o.t * o.cross.sw) * 0.8; o.wl[0].rotation.x = sw; o.wl[1].rotation.x = -sw; o.wl[2].rotation.x = -sw; o.wl[3].rotation.x = sw; }
        if (o.lean) o.inner.rotation.z = Math.sin(o.t * 5) * 0.08;
        if (o.wobble) o.inner.rotation.z = Math.sin(o.t * 3) * 0.07;
      }
      if (o.door) {
        o.t += dt; const ph = o.t % 2.6, open = ph < 1.5;
        o.doorPanel.rotation.y = open ? -1.85 : 0;
        o.boxes[0].dx = open ? 99 : o.doorDx;
        if (o.doorLamp) o.doorLamp.material = open ? o.doorLamp.userData.g || (o.doorLamp.userData.g = toonMat('#3dc46a', { emissive: '#1a7a3a' })) : o.doorLamp.userData.r || (o.doorLamp.userData.r = toonMat('#ff5e3d', { emissive: '#c02a1a' }));
      }
      o.g.position.set(o.x, 0, z);
      if (z > 18 || (o.cross && Math.abs(o.x) > 7.2)) { drop(o.g); obstacles.splice(i, 1); continue; }
      if (S.mode === 'playing' && !o.passed && z > 2.2) { o.passed = true; const near = Math.abs(S.x - o.x) < 1.9 && o.meta.kind === 'block' && S.y <= 0.01; if (near && Math.abs(S.x - o.x) > 1.1) { S.ramp = 0.35; say('near'); S.bonus += 50; bumpCombo(2); popText('قريبة! +٥٠'); mp('near', 1); } }
      if (S.mode === 'playing' && S.jet <= 0 && z > -4 && z < 4 && collide(o)) {
        if (S.inv > 0 || S.boots > 0) {
          if (S.boots > 0) { S.stop = 0.05; fx.sparks(o.x, 1, -0.4); emit(o.x, 1, z, '#ffd23f', 18, 5, 6, 0.6, 0.9, 12, S.speed * 0.3); audio.play('smash'); S.shake = Math.max(S.shake, 0.35); say('smash'); drop(o.g); obstacles.splice(i, 1); }
        } else if (S.shield > 0) {
          S.shield--; S.inv = 1.2; S.stop = 0.09; S.ramp = 0.45; fx.sparks(o.x, 1, -0.4); S.shake = 0.8; audio.play('smash'); emit(o.x, 1, z, '#ff5a3d', 22, 5, 7, 0.6, 1, 12); say('shield', true); drop(o.g); obstacles.splice(i, 1); S.chase = Math.min(1, (S.chase || 0) + 0.4);
        } else { gameOver(); }
      }
    }
    if (S.mode === 'playing' && S.dist >= S.nextSceneD) { S.nextSceneD = S.dist + rnd(550, 800); showScene(); }
    if (S.mode === 'playing' && S.bonusT > 0) { S.bonusT -= dt; if (S.bonusT <= 0) endBonus(); }
    // vendors: touch for a reward
    for (let i = vendors.length - 1; i >= 0; i--) {
      const v = vendors[i], z = S.dist - v.d;
      v.g.position.set(v.x, Math.abs(Math.sin(S.t * 6 + v.d)) * 0.05, z);
      if (S.mode === 'playing' && Math.abs(v.x - S.x) < 1.1 && Math.abs(z) < 1.3 && S.y < 1.6) {
        const gain = (25 + Math.floor(S.combo / 2)) * (S.luck > 0 ? 2 : 1);
        S.runCoins += gain; S.vends++; bumpCombo(2); popText(VENDORS[v.type].phrase + ' +' + AD(gain)); audio.play('power'); buzz(40);
        emit(v.x, 1.2, z, '#ffd23f', 16, 3, 5, 0.5, 0.9, 8); if (rig && rig.k7) { rig.hint = 'happy'; rig.hintT = 0.9; }
        coinV.textContent = AD(S.runCoins); drop(v.g); vendors.splice(i, 1); continue;
      }
      if (z > 12) { drop(v.g); vendors.splice(i, 1); }
    }
    // chaser
    if (S.mode === 'playing') {
      if (!chaser) { chaser = makeChaser(); scene.add(chaser.g); }
      if (S.chase >= 1) { popText('مسكك!'); emit(S.x, 1.2, 2, '#ff5a3d', 20, 4, 5, 0.5, 0.8, 10); S.chase = 0; gameOver(); }
      else if (S.chase > 0.02) {
        S.chase = Math.max(0, S.chase - dt * (S.boots > 0 ? 0.09 : 0.026));
        chaser.t += dt * (0.8 + S.chase * 0.6); chaser.g.visible = true;
        const cz = 0.9 + (1 - S.chase) * 3.6;
        chaser.g.position.set(chaser.g.position.x + (S.x * 0.7 - chaser.g.position.x) * Math.min(1, dt * 3), Math.abs(Math.sin(chaser.t * 13)) * 0.12, cz);
        const sw = Math.sin(chaser.t * 13) * 0.9;
        chaser.wl[0].rotation.x = sw; chaser.wl[1].rotation.x = -sw; chaser.ra.rotation.x = -2.4 + Math.sin(chaser.t * 13) * 0.35;
        S.chaseMax = Math.max(S.chaseMax, S.chase);
        if (S.chase > 0.55 && !chaser.warn1) { chaser.warn1 = 1; popText('حاسب! اللي وراك بيقرب!'); buzz(90); }
        if (S.chase > 0.82 && !chaser.warn2) { chaser.warn2 = 1; popText('اجرييي! هيمسكك!'); say('near', true); buzz(150); }
        if (S.chase < 0.3) { chaser.warn1 = 0; chaser.warn2 = 0; }
      } else if (chaser) chaser.g.visible = false;
    }
    // coins
    const magnet = perk === 'magnet' || S.mag > 0;
    for (let i = coinsE.length - 1; i >= 0; i--) {
      const c = coinsE[i]; const z = S.dist - c.d;
      if (magnet && z > -9 && z < 1 && Math.abs(c.x - S.x) < 5) { c.x += (S.x - c.x) * Math.min(1, dt * 7); c.y += (0.9 + S.y - c.y) * Math.min(1, dt * 7); c.d += (S.dist - c.d) * Math.min(1, dt * 7); }
      c.g.position.set(c.x, c.y + Math.sin(S.t * 5 + c.d) * 0.06, S.dist - c.d); c.g.rotation.y = S.t * 4 + c.d;
      const dx = c.x - S.x, dy = c.y - (S.y + 0.9), dz = S.dist - c.d;
      if (S.mode === 'playing' && dx * dx + dy * dy * 0.5 + dz * dz < (magnet ? 1.4 : 1.1)) {
        const cv = (S.mult > 0 ? 2 : 1) * (S.rush > 0 ? 2 : 1) * (S.luck > 0 ? 2 : 1); S.runCoins += cv; S.streak++; bumpCombo(1); if (rig && rig.k7) { rig.hint = 'happy'; rig.hintT = 0.9; } S.bonus += Math.floor(S.combo / 3); audio.play('coin'); emit(c.x, c.y, dz, '#ffe14d', 7, 2.2, 4, 0.35, 0.5, 8);
        drop(c.g); coinsE.splice(i, 1); coinV.textContent = AD(S.runCoins);
        if (S.streak % 12 === 0) say('coin'); continue;
      }
      if (dz > 12) { drop(c.g); coinsE.splice(i, 1); }
    }
    for (let i = boots.length - 1; i >= 0; i--) {
      const b = boots[i]; const z = S.dist - b.d;
      b.g.position.set(b.x, 0.9 + Math.sin(S.t * 4) * 0.12, z); b.g.rotation.y = S.t * 2.5;
      if (S.mode === 'playing' && S.jet > 0) { /* flying over */ }
      if (S.mode === 'playing' && Math.abs(b.x - S.x) < 0.9 && Math.abs(z) < 1.1 && S.y < 1.8) {
        const ty = b.type || 'boots'; activatePow(ty, perk); emit(b.x, 1, z, '#ff7a3d', 24, 4, 6, 0.5, 0.8, 5);
        drop(b.g); boots.splice(i, 1); continue;
      }
      if (z > 12) { drop(b.g); boots.splice(i, 1); }
    }

    // character
    const mode = S.mode === 'over' || S.hitT > 0.0001 && S.mode === 'over' ? 'hit' : (S.y > 0.05 ? 'jump' : (S.slide > 0 ? 'slide' : 'run'));
    const cd = charDef();
    if (rig.k7) {
      rig.faceDefault = S.mode === 'menu' ? 'happy' : null;
      if (S.mode === 'playing') {
        const near = obstacles.some((o) => { const z = S.dist - o.d; return z < 0.5 && z > -6.5 && o.meta.kind !== 'jump' && o.boxes.some((b) => Math.abs(S.x - (o.x + b.dx)) < 0.32 + b.w / 2 + 0.2); });
        if (near && !(rig.hintT > 0 && rig.hint === 'happy')) { rig.hint = 'scared'; rig.hintT = 0.25; }
      }
    }
    animateChar(rig, S.mode === 'menu' ? 1 : 0.6 + S.speed / 30 * 0.6, mode, cd.style, Math.min(dt || 0.016, 0.1));
    playerHolder.position.set(S.mode === 'menu' ? 0 : S.x, S.y, 0);
    playerHolder.rotation.z = (LANES[S.lane] - S.x) * -0.05;
    playerHolder.rotation.y += ((S.mode === 'menu' ? -0.95 : 0) - playerHolder.rotation.y) * Math.min(1, (dt || 0.016) * 6);
    playerHolder.visible = true;
    blob.position.set(playerHolder.position.x, 0.04, 0); blob.scale.setScalar(Math.max(0.4, 1 - S.y * 0.2));
    // invincibility flicker
    rig.root.visible = !(S.inv > 0 && S.inv < 5 && Math.floor(S.t * 20) % 2 === 0);
    // dust
    if (S.mode === 'playing' && S.y <= 0.02) { S.dust -= dt; if (S.dust <= 0) { S.dust = S.slide > 0 ? 0.03 : 0.07; emit(S.x + rnd(-0.15, 0.15), 0.08, 0.2, S.slide > 0 ? '#ffd9a0' : '#cdbfa0', S.slide > 0 ? 2 : 1, 0.5, 1.2, S.slide > 0 ? 0.35 : 0.3, 0.55, 3, S.speed * 0.9); } }
    if (S.mode === 'menu') { S.dust -= dt; if (S.dust <= 0) { S.dust = 0.09; emit(0, 0.08, 0.2, '#cdbfa0', 1, 0.4, 1, 0.3, 0.5, 3, 8); } }
    // boots HUD + speed lines
    bootPill.style.visibility = S.boots > 0 && S.mode !== 'menu' ? 'visible' : 'hidden'; if (S.boots > 0) bootV.textContent = AD(Math.ceil(S.boots));
    lineAmt += ((S.boots > 0 && S.mode === 'playing' ? 0.55 : 0) - lineAmt) * Math.min(1, dt * 6);
    lines.forEach((m) => { m.position.z += S.speed * 2.4 * dt; if (m.position.z > 8) { m.position.z = rnd(-36, -20); const a = rnd(0, PI * 2), r = rnd(2.3, 5.2); m.position.x = Math.cos(a) * r; m.position.y = 1.6 + Math.sin(a) * r * 0.7; } m.material.opacity = lineAmt * rnd(0.6, 1); });
    updateParts(dt); lerpEnv(dt);
    updatePows();
    // score text
    if (S.mode === 'playing') { const t = AD(scoreNow()); if (scoreV.textContent !== t) scoreV.textContent = t; }
    // character catchphrases
    { const cd = charDef(); if (S.mode === 'playing' && cd && cd.phrases) { S.phraseT = (S.phraseT === undefined ? 5 : S.phraseT) - dt; if (S.phraseT <= 0) { S.phraseT = 7 + Math.random() * 5; say(cd.phrases, false, cd); } } }
    // bubble
    if (bubbleT > 0) { bubbleT -= dt; if (bubbleT <= 0) bubble.classList.remove('sk-on'); }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) toast.classList.remove('sk-on'); }
  }

  const v3 = new THREE.Vector3();
  function updateCamera(dt) {
    const menuMode = S.mode === 'menu';
    const aspect = camera.aspect, portrait = aspect < 0.9;
    const want = menuMode ? new THREE.Vector3(5.7, 1.9, -2.2) : new THREE.Vector3(S.x * 0.45, portrait ? 3.9 : 3.4, portrait ? 6.6 : 6);
    const look = menuMode ? new THREE.Vector3(0, 0.78, -0.2) : new THREE.Vector3(S.x * 0.3, 1.2, -9);
    const k = 1 - Math.exp(-dt * (menuMode ? 4 : 5));
    if (!S.camInit) { S.camPos.copy(want); S.lookNow.copy(look); S.camInit = true; } S.camPos.lerp(want, k); S.lookNow.lerp(look, k);
    camera.position.copy(S.camPos);
    fx.turn(camera.position, S.mode);
    if (S.shake > 0) { S.shake = Math.max(0, S.shake - dt * 2.2); camera.position.x += rnd(-1, 1) * S.shake * 0.35; camera.position.y += rnd(-1, 1) * S.shake * 0.3; }
    camera.lookAt(S.lookNow);
    sky.position.copy(camera.position); sunDisc.position.x = camera.position.x; stars.position.copy(camera.position); clouds.position.copy(camera.position); sunGlow.position.set(sunDisc.position.x, sunDisc.position.y, sunDisc.position.z + 1);
    camera.fov = menuMode ? 54 : (portrait ? 68 : 58); camera.updateProjectionMatrix();
    // bubble follows head
    v3.set(playerHolder.position.x, playerHolder.position.y + 2.5, 0).project(camera);
    const r = root.getBoundingClientRect();
    bubble.style.left = `${clamp((v3.x * 0.5 + 0.5) * r.width, 70, r.width - 70)}px`; bubble.style.top = `${(-v3.y * 0.5 + 0.5) * r.height}px`;
  }

  function resize() {
    const r = root.getBoundingClientRect(); const w = Math.max(200, r.width), h = Math.max(200, r.height);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(root); window.addEventListener('resize', resize); resize();

  const unlock = () => { audio.init(); audio.resume(); audio.startMusic(); root.removeEventListener('pointerdown', unlock, true); };
  root.addEventListener('pointerdown', unlock, true);

  // ---------- photo faces ----------
  function faceTexFrom(src) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.drawImage(src, 0, 0, 128, 128);
    x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(64, 64, 30, 64, 64, 62); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
  }
  const loadImg = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  async function loadFace(id) { const d = store.get('face.' + id, ''); if (!d) return; try { faceTexCache[id] = faceTexFrom(await loadImg(d)); } catch (e) { /* ignore */ } }
  async function loadBuiltinFaces() {
    for (const c of CHARACTERS) { if (!c.faceImg || (store.get('face.' + c.id, '') || '')) continue; try { faceTexCache[c.id] = faceTexFrom(await loadImg(c.faceImg)); } catch (e) { /* ignore */ } }
  }
  const faceIds = () => CHARACTERS.map((c) => c.id).concat(CR.CUSTOM_IDS);
  const faceBytes = (except) => faceIds().reduce((n, id) => n + (id === except ? 0 : (store.get('face.' + id, '') || '').length), 0);

  // ---------- character creator ----------
  const editor = el('div', 'sk-layer sk-modal sk-hidden'); const sheet = el('div', 'sk-sheet'); editor.append(sheet);
  const pvc = el('canvas', 'ed-pv'); pvc.width = 200; pvc.height = 240;
  const nameIn = el('input'); nameIn.type = 'text'; nameIn.maxLength = 14; nameIn.placeholder = 'اسم الشخصية';
  const photoIn = el('input'); photoIn.type = 'file'; photoIn.accept = 'image/*'; photoIn.style.display = 'none';
  const photoBtn = el('label', 'sk-btn sk-blue sk-sm', '📷 صورة وشّك'); photoBtn.append(photoIn);
  const edNote = el('small', '', 'الصورة بتتحوّل لوش كرتون على موبايلك بس. مش بتتبعت ولا بتترفع لأي حد.');
  const randBtn = el('button', 'sk-chip', '🎲 عشوائي'); const codeBtn = el('button', 'sk-chip', '📤 كود الشخصية'); const impBtn = el('button', 'sk-chip', '📥 من كود');
  const toolRow = el('div', 'sk-chips'); toolRow.append(randBtn, codeBtn, impBtn);
  const topRow = el('div', 'ed-top'); const colA = el('div', 'ed-col'); colA.append(nameIn, photoBtn, toolRow); topRow.append(pvc, colA);
  const codeIn = el('input'); codeIn.type = 'text'; codeIn.placeholder = 'الصق كود الشخصية هنا (SKC1-...)'; codeIn.style.display = 'none'; codeIn.dir = 'ltr';
  const tabsBox = el('div', 'sk-chips ed-tabs');
  const cropBox = el('div', 'sk-crop'); cropBox.style.display = 'none'; const cropCv = el('canvas'); cropCv.width = cropCv.height = 240; cropBox.append(cropCv);
  const zoomIn = el('input'); zoomIn.type = 'range'; zoomIn.min = 1; zoomIn.max = 3.5; zoomIn.step = 0.01; zoomIn.value = 1; zoomIn.style.display = 'none';
  const cropHint = el('small', '', 'حرّك الصورة وكبّرها لحد ما الوش يبقى جوه الدايرة'); cropHint.style.display = 'none'; cropHint.style.textAlign = 'center';
  const useBtn = el('button', 'sk-btn sk-green sk-sm', 'استخدم الصورة'); useBtn.style.display = 'none';
  const rowsBox = el('div'); rowsBox.style.cssText = 'display:flex;flex-direction:column;gap:10px';
  const saveBtn = el('button', 'sk-btn sk-green', 'حفظ'); const resetBtn = el('button', 'sk-btn sk-red', 'رجّع الأصل'); const cancelBtn = el('button', 'sk-btn sk-blue', 'إلغاء');
  const actions = el('div', 'sk-actions'); actions.append(saveBtn, resetBtn, cancelBtn);
  sheet.append(el('h3', '', 'شخصيتك'), topRow, codeIn, edNote, tabsBox, cropBox, cropHint, zoomIn, useBtn, rowsBox, actions);
  const SKINS = ['#f1c9a0', '#e3b08a', '#d9a06b', '#c98d5a', '#b97a4a', '#8d5a3a'], HAIRS = ['#1a1010', '#3a2418', '#6b4423', '#a0662a', '#d8b46a', '#8a8a8a', '#c0392b', '#7a4bd1'];
  const COVERC = ['#c0392b', '#1f1f2a', '#e87a1e', '#f3e6c8', '#7a4bd1', '#2f6fb3', '#1f9d8b', '#e85d9a'];
  const COVERS = [['none', 'بدون'], ['cap', 'كاب'], ['tarha', 'طرحة'], ['turban', 'عمة']];
  let D = null, CRP = null, pvT = 0, armT = 0, pvTimer = 0;
  const unlockPv = () => {};
  // draft helpers ---------------------------------------------------------
  const recOf = () => ({ id: D.id, name: D.name, perk: D.perk, skin: D.skin, shirt: D.look ? D.look.top : D.shirt, cover: D.cover, coverColor: D.coverColor, hairColor: D.hair, face: D.face !== 'none', look: D.look ? CR.sanitizeLook(D.look) : undefined, phrases: CR.cleanPhrases(D.phrases), voice: D.voice === 'orig' ? 'normal' : D.voice });
  const draftDefOf = () => {
    let base;
    if (D.kind === 'custom') base = customDef(recOf());
    else {
      const raw = CHARACTERS.concat(CR.ANIMALS).find((c) => c.id === D.id);
      base = Object.assign({}, builtDef(raw), { skin: D.skin, shirt: D.shirt, hairColor: D.hair, cover: D.cover, coverColor: D.coverColor });
    }
    base.id = '__draft'; base.faceKey = D.face === 'new' ? '__draft' : (D.face === 'keep' ? D.id : undefined); return base;
  };
  // live rotating 3D preview (second scene rendered by the same renderer into a small target) ----
  let pv = null;
  function pvInit() {
    if (pv) return; const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#ffffff', '#b0a090', 2.4)); const dl = new THREE.DirectionalLight('#fff', 2.6); dl.position.set(-3, 5, -6); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 200 / 240, 0.1, 50); cam.position.set(0, 1.15, -5.6); cam.lookAt(0, 1.0, 0);
    pv = { sc, cam, rt: new THREE.WebGLRenderTarget(200, 240, { samples: 4 }), buf: new Uint8Array(200 * 240 * 4), img: pvc.getContext('2d').createImageData(200, 240), rig: null, ang: 0.5 };
  }
  function pvRebuild() {
    if (!D) return; pvInit(); if (pv.rig) { pv.sc.remove(pv.rig.root); killRig(pv.rig); }
    try { pv.rig = buildCharacter(draftDefOf()); pv.sc.add(pv.rig.root); animateChar(pv.rig, 0.6, 'run', pv.rig.def.style, 0.016); } catch (e) { console.error(e); }
  }
  function pvDraw() {
    if (!pv || !pv.rig || glLost) return;
    pv.ang += 0.05; pv.rig.root.rotation.y = pv.ang; animateChar(pv.rig, 1, 'run', pv.rig.def.style, 0.05);
    const prev = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    renderer.setRenderTarget(pv.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(pv.sc, pv.cam);
    renderer.readRenderTargetPixels(pv.rt, 0, 0, 200, 240, pv.buf); renderer.setRenderTarget(null); renderer.setClearColor(prev, prevA);
    const d = pv.img.data, W = 200, Hh = 240;
    for (let y = 0; y < Hh; y++) { const so = (Hh - 1 - y) * W * 4, dO = y * W * 4; for (let i = 0; i < W * 4; i++) d[dO + i] = pv.buf[so + i]; }
    pvc.getContext('2d').putImageData(pv.img, 0, 0);
  }
  const pvStart = () => { clearInterval(pvTimer); pvTimer = setInterval(pvDraw, 90); };
  const pvStop = () => { clearInterval(pvTimer); pvTimer = 0; if (pv && pv.rig) { pv.sc.remove(pv.rig.root); killRig(pv.rig); pv.rig = null; } };
  function refreshPreview() { clearTimeout(pvT); pvT = setTimeout(pvRebuild, 40); }
  const closeEditor = () => { show(editor, false); pvStop(); delete faceTexCache.__draft; };
  // option rows -----------------------------------------------------------
  const touch = () => { D.touched = true; renderEd(); };
  function swRow(title, colors, o, key) {
    const w = el('div'); w.append(el('label', 'sk-t', title)); const r = el('div', 'sk-chips'); r.style.marginTop = '6px';
    colors.forEach((c) => { const b = el('button', 'sk-sw' + (o[key] === c ? ' sk-on' : '')); b.style.background = c; b.addEventListener('click', () => { o[key] = c; touch(); }); r.append(b); }); w.append(r); return w;
  }
  function chipRow(title, list, o, key, after) {
    const w = el('div'); w.append(el('label', 'sk-t', title)); const r = el('div', 'sk-chips'); r.style.marginTop = '6px';
    list.forEach(([v, t]) => { const b = el('button', 'sk-chip' + (o[key] === v ? ' sk-on' : ''), t); b.addEventListener('click', () => { o[key] = v; if (after) after(); touch(); }); r.append(b); }); w.append(r); return w;
  }
  function toggleRow(title, o, key) {
    const b = el('button', 'sk-chip' + (o[key] ? ' sk-on' : ''), title + (o[key] ? ' ✓' : '')); b.addEventListener('click', () => { o[key] = o[key] ? 0 : 1; touch(); }); return b;
  }
  function talkRows() {
    const w = el('div'); w.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    w.append(el('label', 'sk-t', `جُمل الشخصية (${AD(D.phrases.length)} من ${AD(CR.MAX_PHRASES)})`));
    w.append(el('small', '', 'الشخصية بتقول واحدة منهم عشوائي وهي بتجري.'));
    D.phrases.forEach((p, i) => {
      const r = el('div', 'sk-trk'); const sp = el('span'); sp.textContent = p; const x = el('b', '', '✕');
      x.addEventListener('click', () => { D.phrases.splice(i, 1); D.touched = true; D.phr = true; renderEd(); }); r.append(sp, x); w.append(r);
    });
    if (D.phrases.length < CR.MAX_PHRASES) {
      const inp = el('input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = 'اكتب جملة جديدة'; const add = el('button', 'sk-chip sk-on', '＋ ضيف');
      const doAdd = () => { const t = inp.value.trim(); if (!t) return; D.phrases.push(t.slice(0, 40)); D.touched = true; D.phr = true; renderEd(); };
      add.addEventListener('click', doAdd); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });
      const r = el('div', 'sk-chips'); r.style.alignItems = 'center'; inp.style.flex = '1'; r.append(inp, add); w.append(r);
    } else w.append(el('small', '', 'وصلت للحد الأقصى. امسح جملة عشان تضيف غيرها.'));
    const vl = CR.VOICES.map(([v, t]) => [v, t]); if (D.hasOrigVoice) vl.unshift(['orig', 'الأصلي']);
    w.append(chipRow('نبرة الصوت', vl, D, 'voice', () => { D.voiceT = true; }));
    const tst = el('button', 'sk-chip', '🔊 جرّب الصوت'); tst.addEventListener('click', () => { const dd = draftDefOf(); speakPhrase(D.phrases[0] || 'يلا بينا يا باشا', { voice: D.voice === 'orig' ? (dd.voice || CR.voiceOf('normal')) : CR.voiceOf(D.voice) }); }); w.append(tst);
    return w;
  }
  const TABS = { custom: [['body', 'الجسم'], ['hair', 'الشعر'], ['clothes', 'الهدوم'], ['acc', 'إكسسوارات'], ['talk', 'كلام'], ['gen', 'عام']], built: [['look', 'الشكل'], ['talk', 'كلام']], animal: [['look', 'اللون'], ['talk', 'كلام']] };
  function renderEd() {
    tabsBox.innerHTML = ''; rowsBox.innerHTML = '';
    TABS[D.kind].forEach(([k, t]) => { const b = el('button', 'sk-chip' + (D.tab === k ? ' sk-on' : ''), t); b.addEventListener('click', () => { D.tab = k; renderEd(); }); tabsBox.append(b); });
    const L = D.look, tab = D.tab, girl = L && L.gender === 'g';
    if (D.kind === 'custom') {
      if (tab === 'body') {
        rowsBox.append(chipRow('النوع', CR.GENDERS, L, 'gender', () => { if (!CR.OUTFITS.find((o) => o[0] === L.outfit)[2].includes(L.gender === 'g' ? 'g' : 'b')) L.outfit = 'youth'; if (L.gender === 'g') { L.mustache = 0; L.beard = 0; L.goatee = 0; } }));
        rowsBox.append(chipRow('الطول', CR.HEIGHTS, L, 'height'), chipRow('الجسم', CR.BUILDS, L, 'build'), swRow('لون البشرة', SKINS, D, 'skin'));
      } else if (tab === 'hair') {
        rowsBox.append(chipRow('الشعر', CR.HAIRSTYLES, L, 'hair'), swRow('لون الشعر', HAIRS, D, 'hair'));
        if (D.cover !== 'none') rowsBox.append(el('small', '', 'الغطا اللي على راسك مغطي الشعر. غيّره من تبويب "عام".'));
      } else if (tab === 'clothes') {
        rowsBox.append(chipRow('الهدوم', CR.OUTFITS.filter((o) => o[2].includes(girl ? 'g' : 'b')).map((o) => [o[0], o[1]]), L, 'outfit'));
        const bl = { girl_dress: 'لون الحزام', girl_skirt: 'لون الجيبة', abaya: 'لون العباية', galabeya: 'لون السروال', farmer: 'لون السروال', mech: null }[L.outfit] || 'لون البنطلون';
        rowsBox.append(swRow(L.outfit === 'abaya' ? 'لون الجلابية' : (L.outfit === 'mech' ? 'لون الأفرول' : (L.outfit === 'galabeya' || L.outfit === 'farmer' ? 'لون الجلابية' : 'لون الجزء الفوقاني')), CR.COLORS_TOP, L, 'top'));
        if (bl) rowsBox.append(swRow(bl, CR.COLORS_BOTTOM, L, 'bottom'));
        rowsBox.append(chipRow('قماش الجزء الفوقاني', CR.FABRICS, L, 'fabric'));
        if (['youth', 'suit', 'sport', 'girl_skirt'].includes(L.outfit)) rowsBox.append(chipRow(L.outfit === 'girl_skirt' ? 'قماش الجيبة' : 'قماش البنطلون', CR.PFABRICS, L, 'pfab'));
        rowsBox.append(chipRow('نوع الحذاء', CR.SHOES, L, 'shoeType'), swRow('لون الحذاء', CR.COLORS_SHOE, L, 'shoe'));
      } else if (tab === 'acc') {
        if (!girl) { rowsBox.append(chipRow('الشنب', CR.MUSTACHES, L, 'mustache')); const r = el('div', 'sk-chips'); r.append(toggleRow('دقن', L, 'beard'), toggleRow('سكسوكة', L, 'goatee')); rowsBox.append(r); }
        const r2 = el('div', 'sk-chips'); r2.append(toggleRow('سلسلة دهب', L, 'chain')); rowsBox.append(chipRow('النضارة', CR.GLASSES, L, 'glasses'), r2, swRow('لون العينين', CR.COLORS_EYE, L, 'eye'));
      } else if (tab === 'talk') rowsBox.append(talkRows());
      else {
        rowsBox.append(chipRow('الغطا', COVERS, D, 'cover'));
        if (D.cover !== 'none') rowsBox.append(swRow('لون الغطا', COVERC, D, 'coverColor'));
        rowsBox.append(chipRow('القدرة الخاصة', PERKS, D, 'perk'));
        if (D.face !== 'none') { const b = el('button', 'sk-chip', 'شيل الصورة وارجع للوش الكرتون'); b.addEventListener('click', () => { D.face = 'none'; touch(); }); rowsBox.append(b); }
      }
    } else if (tab === 'talk') rowsBox.append(talkRows());
    else if (D.kind === 'animal') rowsBox.append(swRow('لون الفرو', CR.FURS, D, 'skin'));
    else {
      rowsBox.append(chipRow('الغطا', COVERS, D, 'cover'));
      if (D.cover !== 'none') rowsBox.append(swRow('لون الغطا', COVERC, D, 'coverColor'));
      rowsBox.append(swRow('لون القميص', ['#f4c20d', '#2f9e8f', '#e85d9a', '#2f6fb3', '#c0392b', '#6a2c70', '#e9e3d3', '#3b3b46'], D, 'shirt'), swRow('لون الشعر', HAIRS, D, 'hair'), swRow('لون البشرة', SKINS, D, 'skin'));
      if (D.face !== 'none') { const b = el('button', 'sk-chip', 'شيل الصورة وارجع للوش الكرتون'); b.addEventListener('click', () => { D.face = 'none'; touch(); }); rowsBox.append(b); }
    }
    const cu = D.kind === 'custom';
    photoBtn.style.display = D.kind === 'animal' ? 'none' : ''; edNote.style.display = D.kind === 'animal' ? 'none' : '';
    randBtn.style.display = cu ? '' : 'none'; codeBtn.style.display = cu && !D.isNew ? '' : 'none'; impBtn.style.display = cu && D.isNew ? '' : 'none';
    resetBtn.textContent = cu ? 'امسح الشخصية' : 'رجّع الأصل';
    resetBtn.style.display = (cu && D.isNew) || (!cu && !D.edited) ? 'none' : '';
    refreshPreview();
  }
  function openEditor(id) {
    const hadFace = (x) => !!faceTexCache[x];
    codeIn.style.display = 'none'; codeIn.value = '';
    if (id == null) {
      const used = new Set(profile.customs.map((c) => c.id)); const nid = CR.CUSTOM_IDS.find((x) => !used.has(x)); if (!nid) return;
      D = { id: nid, kind: 'custom', isNew: true, name: '', skin: '#d9a06b', hair: '#2a1a12', shirt: '#2f9e8f', cover: 'none', coverColor: '#c0392b', perk: 'magnet', face: 'none', look: CR.defaultLook(), phrases: [], voice: 'normal', tab: 'body' };
    } else {
      const d = getDef(id); if (!d) return;
      const raw = d.custom ? null : CHARACTERS.concat(CR.ANIMALS).find((c) => c.id === id);
      const kind = d.custom ? 'custom' : (d.animal ? 'animal' : 'built');
      const pr = profile.phr[id];
      D = { id, kind, isNew: false, edited: !!d.edited, name: d.name, skin: d.skin, hair: d.hairColor || '#3a2418', shirt: d.shirt, cover: d.cover || 'none', coverColor: d.coverColor || '#c0392b', perk: d.perk, face: d.faceKey && hadFace(id) ? 'keep' : 'none',
        look: d.custom ? CR.sanitizeLook(d.look) : null, phrases: d.custom ? CR.cleanPhrases(d.phrases) : (Array.isArray(pr) ? CR.cleanPhrases(pr) : CR.cleanPhrases(raw.phrases)),
        voice: d.custom ? (d.voiceKey || 'normal') : (profile.voices[id] || (raw.voice ? 'orig' : 'normal')), hasOrigVoice: !!(raw && raw.voice), tab: kind === 'custom' ? 'body' : 'look' };
    }
    nameIn.value = D.name; D.nameOrig = D.name; cropBox.style.display = zoomIn.style.display = cropHint.style.display = useBtn.style.display = 'none'; CRP = null;
    show(editor, true); renderEd(); pvStart();
  }
  nameIn.addEventListener('input', () => { D.name = nameIn.value; });
  cancelBtn.addEventListener('click', () => { audio.play('click'); closeEditor(); });
  randBtn.addEventListener('click', () => {
    audio.play('click'); D.look = CR.randomLook(); D.skin = pick(SKINS); D.hair = pick(HAIRS); D.touched = true; D.tab = 'body'; D.face = 'none'; renderEd();
  });
  codeBtn.addEventListener('click', () => { audio.play('click'); const c = CR.encodeChar(recOf()); copyText(c); codeIn.style.display = ''; codeIn.value = c; showToast('نسخت كود الشخصية. ابعته لصاحبك'); });
  impBtn.addEventListener('click', () => { audio.play('click'); codeIn.style.display = codeIn.style.display === 'none' ? '' : 'none'; });
  codeIn.addEventListener('input', () => {
    if (!D.isNew) return; const r = CR.decodeChar(codeIn.value); if (!r) return;
    D.name = r.name; nameIn.value = r.name; D.perk = r.perk; D.skin = r.skin; D.hair = r.hairColor; D.cover = r.cover; D.coverColor = r.coverColor; D.look = r.look; D.phrases = r.phrases; D.voice = r.voice; D.touched = true; D.tab = 'body';
    codeIn.style.display = 'none'; showToast('تمام، الشخصية اتحمّلت. دوس حفظ'); renderEd();
  });
  // cropper
  function drawCrop() {
    const x = cropCv.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, 240, 240); if (!CRP) return;
    const iw = CRP.img.naturalWidth, ih = CRP.img.naturalHeight, sc = Math.max(240 / iw, 240 / ih) * CRP.zoom, w = iw * sc, h = ih * sc;
    CRP.ox = Math.max(-(w - 240) / 2, Math.min((w - 240) / 2, CRP.ox)); CRP.oy = Math.max(-(h - 240) / 2, Math.min((h - 240) / 2, CRP.oy));
    x.drawImage(CRP.img, 120 - w / 2 + CRP.ox, 120 - h / 2 + CRP.oy, w, h);
  }
  photoIn.addEventListener('change', () => {
    const f = photoIn.files && photoIn.files[0]; if (!f) return;
    const fr = new FileReader();
    fr.onload = () => loadImg(fr.result).then((img) => { CRP = { img, ox: 0, oy: 0, zoom: 1 }; zoomIn.value = 1; cropBox.style.display = ''; zoomIn.style.display = ''; cropHint.style.display = ''; useBtn.style.display = ''; drawCrop(); }).catch(() => showToast('مقدرتش أفتح الصورة دي'));
    fr.onerror = () => showToast('مقدرتش أقرا الصورة'); fr.readAsDataURL(f); photoIn.value = '';
  });
  zoomIn.addEventListener('input', () => { if (CRP) { CRP.zoom = +zoomIn.value; drawCrop(); } });
  let dragP = null;
  cropCv.addEventListener('pointerdown', (e) => { if (!CRP) return; dragP = { x: e.clientX, y: e.clientY }; try { cropCv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
  cropCv.addEventListener('pointermove', (e) => { if (!dragP || !CRP) return; const k = 240 / cropCv.getBoundingClientRect().width; CRP.ox += (e.clientX - dragP.x) * k; CRP.oy += (e.clientY - dragP.y) * k; dragP = { x: e.clientX, y: e.clientY }; drawCrop(); });
  const endDrag = () => { dragP = null; }; cropCv.addEventListener('pointerup', endDrag); cropCv.addEventListener('pointercancel', endDrag);
  cropCv.addEventListener('wheel', (e) => { if (!CRP) return; e.preventDefault(); CRP.zoom = Math.max(1, Math.min(3.5, CRP.zoom - e.deltaY * 0.002)); zoomIn.value = CRP.zoom; drawCrop(); }, { passive: false });
  // turn the crop into a small cartoon face + pick colours from it
  function makeFaceCanvas() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 72; const x = cv.getContext('2d'); x.drawImage(cropCv, 0, 0, 72, 72);
    const im = x.getImageData(0, 0, 72, 72), d = im.data;
    const avg = (x0, y0, x1, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let xx = x0; xx < x1; xx++) { const i = (y * 72 + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
    const skin = avg(26, 30, 46, 48), hair = avg(22, 4, 50, 12);
    const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    const L = 7;
    for (let i = 0; i < d.length; i += 4) {
      const m = (d[i] + d[i + 1] + d[i + 2]) / 3;
      for (let k = 0; k < 3; k++) { let v = m + (d[i + k] - m) * 1.3; v = (v - 128) * 1.1 + 128; v = Math.max(0, Math.min(255, v)); d[i + k] = Math.round(v / 255 * (L - 1)) / (L - 1) * 255; }
    }
    x.putImageData(im, 0, 0);
    return { cv, skin: hex(skin), hair, hairLum: (hair[0] * 0.3 + hair[1] * 0.59 + hair[2] * 0.11) };
  }
  useBtn.addEventListener('click', () => {
    if (!CRP) return; audio.play('click');
    const r = makeFaceCanvas(); D.faceCanvas = r.cv; D.face = 'new'; D.skin = r.skin; if (r.hairLum < 120) D.hair = '#' + r.hair.map((v) => Math.round(v * 0.8).toString(16).padStart(2, '0')).join(''); D.touched = true;
    faceTexCache.__draft = faceTexFrom(r.cv); CRP = null; cropBox.style.display = zoomIn.style.display = cropHint.style.display = useBtn.style.display = 'none'; renderEd();
  });
  let armed = '';
  const arm = (what, btn, label) => { if (armed === what) { armed = ''; return true; } armed = what; btn.textContent = 'متأكد؟ دوس تاني'; clearTimeout(armT); armT = setTimeout(() => { armed = ''; btn.textContent = label; }, 3000); return false; };
  saveBtn.addEventListener('click', () => {
    audio.play('power'); const id = D.id, nm = (D.name || '').trim().slice(0, 14);
    let faceFlag = D.face !== 'none';
    if (D.face === 'new') {
      const url = D.faceCanvas.toDataURL('image/jpeg', 0.62);
      if (url.length > 15000 || faceBytes(id) + url.length > 46000) { showToast('مفيش مكان لصور أكتر. شيل صورة من شخصية تانية'); return; }
      store.set('face.' + id, url); faceTexCache[id] = faceTexFrom(D.faceCanvas);
    } else if (D.face === 'none') { store.set('face.' + id, ''); delete faceTexCache[id]; }
    delete faceTexCache.__draft;
    const phr = CR.cleanPhrases(D.phrases);
    if (D.kind === 'custom') {
      const rec = Object.assign(recOf(), { name: nm || 'شخصية جديدة', face: faceFlag });
      const i = profile.customs.findIndex((c) => c.id === id); if (i >= 0) profile.customs[i] = rec; else profile.customs.push(rec);
      S.unlocked.add(id); store.set('unlocked', [...S.unlocked].join(','));
    } else {
      const raw = CHARACTERS.concat(CR.ANIMALS).find((c) => c.id === id);
      if (nm && nm !== raw.name) profile.names[id] = nm; else delete profile.names[id];
      if (D.touched || D.face !== 'none') profile.looks[id] = { skin: D.skin, shirt: D.shirt, hairColor: D.hair, cover: D.cover, coverColor: D.coverColor, face: faceFlag };
      if (D.phr || (profile.phr[id] !== undefined)) { if (JSON.stringify(phr) === JSON.stringify(CR.cleanPhrases(raw.phrases)) && profile.phr[id] === undefined) { /* unchanged */ } else profile.phr[id] = phr; }
      if (D.voiceT) { if (D.voice === 'orig' || (D.voice === 'normal' && !raw.voice)) delete profile.voices[id]; else profile.voices[id] = D.voice; }
    }
    saveProfile(); closeEditor(); makePortraits(id); setCharacter(id); S.charId = id; store.set('char', id); renderCards();
    const sel = cards.children[allDefs().findIndex((x) => x.id === id)]; if (sel && sel.scrollIntoView) { try { sel.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* ignore */ } }
  });
  resetBtn.addEventListener('click', () => {
    const cu = D.kind === 'custom', label = cu ? 'امسح الشخصية' : 'رجّع الأصل'; if (!arm('reset', resetBtn, label)) return;
    const id = D.id; store.set('face.' + id, ''); delete faceTexCache[id]; delete faceTexCache.__draft;
    if (cu) { profile.customs = profile.customs.filter((c) => c.id !== id); S.unlocked.delete(id); store.set('unlocked', [...S.unlocked].join(',')); if (S.charId === id) { S.charId = 'lembi'; store.set('char', 'lembi'); } delete portraits[id]; }
    else { delete profile.looks[id]; delete profile.names[id]; delete profile.phr[id]; delete profile.voices[id]; }
    saveProfile(); closeEditor(); if (!cu) makePortraits(id); setCharacter(S.charId); renderCards();
  });
  editBtn.addEventListener('click', () => { audio.init(); audio.play('click'); openEditor(S.charId); });

  // ---------- settings: quality + songs ----------
  const settings = el('div', 'sk-layer sk-modal sk-hidden'); const sset = el('div', 'sk-sheet'); settings.append(sset);
  const songIn = el('input'); songIn.type = 'file'; songIn.accept = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg'; songIn.multiple = true; songIn.style.display = 'none';
  const QN = [['high', 'عالي'], ['med', 'متوسط'], ['low', 'منخفض']];
  function renderSettings() {
    sset.innerHTML = ''; sset.append(el('h3', '', 'الإعدادات'));
    sset.append(el('label', 'sk-t', 'جودة الرسوم'));
    const q = el('div', 'sk-chips'); QN.forEach(([v, t]) => { const b = el('button', 'sk-chip' + (qName === v ? ' sk-on' : ''), t); b.addEventListener('click', () => { audio.play('click'); applyQuality(v, true); renderSettings(); }); q.append(b); }); sset.append(q);
    sset.append(el('small', '', 'لو اللعبة تقيلة على موبايلك اختار متوسط أو منخفض.'));
    sset.append(el('label', 'sk-t', 'مستوى الصعوبة'));
    const dc = el('div', 'sk-chips'); [['easy', 'سهل'], ['normal', 'عادي'], ['hard', 'صعب']].forEach(([v, t]) => { const b = el('button', 'sk-chip' + (store.get('diff', 'normal') === v ? ' sk-on' : ''), t); b.addEventListener('click', () => { audio.play('click'); store.set('diff', v); renderSettings(); }); dc.append(b); }); sset.append(dc);
    sset.append(el('small', '', 'الصعب أسرع والمسافات بين العوائق أقرب.. والجايزة أكبر!'));
    const vb = el('button', 'sk-chip' + (meta.vib ? ' sk-on' : ''), meta.vib ? 'الاهتزاز شغّال' : 'الاهتزاز مقفول'); vb.addEventListener('click', () => { meta.vib = meta.vib ? 0 : 1; saveMeta(); if (meta.vib) buzz(40); renderSettings(); }); sset.append(vb, el('hr', 'sk-hr'));
    sset.append(el('label', 'sk-t', 'خامات الأسفلت والرصيف: Poly Haven (CC0). الشخصيات والمباني والعربيات: Kenney.nl (CC0)'));
    const st = audio.state; sset.append(el('label', 'sk-t', 'الموسيقى'));
    const m = el('div', 'sk-chips');
    [['gen', 'موسيقى اللعبة'], ['files', 'أغانيّ']].forEach(([v, t]) => { const b = el('button', 'sk-chip' + (st.mode === v ? ' sk-on' : ''), t); b.addEventListener('click', () => { if (v === 'files' && !st.tracks.length) { songIn.click(); return; } audio.init(); audio.setMode(v); audio.startMusic(); }); m.append(b); });
    sset.append(m);
    const add = el('button', 'sk-btn sk-blue sk-sm', '＋ ضيف أغاني من موبايلك'); add.addEventListener('click', () => { audio.init(); songIn.click(); }); sset.append(add);
    st.tracks.forEach((n, i) => {
      const r = el('div', 'sk-trk' + (st.mode === 'files' && i === st.cur ? ' sk-on' : '')); const sp = el('span'); sp.textContent = (st.mode === 'files' && i === st.cur && st.playing ? '▶ ' : '') + n; const x = el('b', '', '✕');
      r.append(sp, x); r.addEventListener('click', () => { audio.init(); audio.playIdx(i); }); x.addEventListener('click', (e) => { e.stopPropagation(); audio.removeTrack(i); }); sset.append(r);
    });
    if (st.tracks.length) {
      const tr = el('div', 'sk-chips'); tr.style.justifyContent = 'center';
      [['⏮', () => audio.next(-1)], [st.playing ? '⏸' : '▶', () => audio.togglePlay()], ['⏭', () => audio.next(1)], [st.shuffle ? '🔀 عشوائي ✓' : '🔀 عشوائي', () => audio.setShuffle(!st.shuffle)]].forEach(([t, f]) => { const b = el('button', 'sk-chip' + (t.includes('✓') ? ' sk-on' : ''), t); b.style.fontSize = '18px'; b.addEventListener('click', () => { audio.init(); f(); }); tr.append(b); });
      const vol = el('input'); vol.type = 'range'; vol.min = 0; vol.max = 1; vol.step = 0.05; vol.value = st.vol; vol.addEventListener('input', () => audio.setVolume(+vol.value));
      sset.append(tr, el('label', 'sk-t', 'الصوت'), vol);
    }
    sset.append(el('small', '', 'الأغاني بتتشغل واحدة ورا التانية وبتلف من الأول. بتفضل لحد ما تقفل الصفحة، ومبتتبعتش لأي مكان.'));
    const done = el('button', 'sk-btn sk-green sk-sm', 'تمام'); done.addEventListener('click', () => { audio.play('click'); show(settings, false); }); sset.append(done, songIn);
  }
  songIn.addEventListener('change', () => { audio.init(); const n = audio.addFiles(songIn.files); songIn.value = ''; showToast(n ? `ضفت ${AD(n)} أغنية` : 'مفيش ملفات صوت في اللي اخترته'); });
  audio.onChange(() => { if (!settings.classList.contains('sk-hidden')) renderSettings(); });
  const openSettings = () => { audio.init(); audio.play('click'); renderSettings(); show(settings, true); };
  gearBtn.addEventListener('click', openSettings); gearBtn2.addEventListener('click', openSettings);

  // ---------- hub: missions / shop / hats / leaderboard ----------
  const hub = el('div', 'sk-layer sk-modal sk-hidden'); const hubSheet = el('div', 'sk-sheet'); hub.append(hubSheet);
  let hubTab = 'missions';
  const claimable = () => meta.m.list.some((m) => m.done && !m.claimed) || meta.streak.claimed !== dayNum() || (meta.wk.prog >= WK_GOAL && !meta.wk.claimed);
  function updateDot() { const d = hubBtns.missions.querySelector('.sk-dot'); if (claimable()) { if (!d) hubBtns.missions.append(el('span', 'sk-dot')); } else if (d) d.remove(); }
  const hubBtns = {};
  function refreshAfterBank() { bank.querySelector('#bank').textContent = AD(S.bank); }
  function renderHub() {
    hubSheet.innerHTML = '';
    const tabs = el('div', 'sk-chips'); tabs.style.justifyContent = 'center';
    [['missions', '🎯 المهام'], ['shop', '🛒 الترقيات'], ['hats', '🎩 القبعات'], ['worlds', '🌍 العوالم'], ['board', '🏆 الأرقام']].forEach(([k, t]) => { const b = el('button', 'sk-chip' + (hubTab === k ? ' sk-on' : ''), t); b.addEventListener('click', () => { audio.play('click'); hubTab = k; renderHub(); }); tabs.append(b); });
    hubSheet.append(tabs, el('div', 'sk-bal', `<span class="sk-coin"></span> ${AD(S.bank)}`));
    if (hubTab === 'missions') {
      const dn = dayNum(), canLogin = meta.streak.claimed !== dn, rew = 20 * Math.min(meta.streak.n, 7);
      const lr = el('div', 'sk-rowc'); const ld = el('div', '', `مكافأة اليوم<small>اتفتحت ${AD(meta.streak.n)} يوم ورا بعض. كل يوم أحلى لحد ٧ أيام</small>`); const lb = el('button', 'sk-chip', canLogin ? `خد ${AD(rew)}` : 'اتاخدت ✓'); lb.disabled = !canLogin;
      lb.addEventListener('click', () => { if (meta.streak.claimed === dn) return; meta.streak.claimed = dn; S.bank += rew; store.set('bank', S.bank); saveMeta(); audio.play('power'); refreshAfterBank(); updateDot(); renderHub(); });
      lr.append(ld, lb); hubSheet.append(lr);
      meta.m.list.forEach((m) => {
        const def = MPOOL[m.i], goal = def.g[m.lvl], r = def.r[m.lvl]; const row = el('div', 'sk-rowc'); const info = el('div', '', `${def.t(goal)}<small>${AD(m.prog)} / ${AD(goal)}</small><div class="sk-bar"><i style="width:${Math.min(100, m.prog / goal * 100)}%"></i></div>`);
        const b = el('button', 'sk-chip', m.claimed ? 'اتاخدت ✓' : (m.done ? `خد ${AD(r)}` : `${AD(r)} 🪙`)); b.disabled = !m.done || m.claimed;
        b.addEventListener('click', () => { if (!m.done || m.claimed) return; m.claimed = true; S.bank += r; store.set('bank', S.bank); saveMeta(); audio.play('power'); refreshAfterBank(); updateDot(); renderHub(); });
        row.append(info, b); hubSheet.append(row);
      });
      const wr = el('div', 'sk-rowc'); const wdone = meta.wk.prog >= WK_GOAL;
      const winfo = el('div', '', `تحدي الأسبوع: اجري ${AD(WK_GOAL)} متر في مجموع جريّاتك<small>${AD(Math.min(meta.wk.prog, WK_GOAL))} / ${AD(WK_GOAL)}</small><div class="sk-bar"><i style="width:${Math.min(100, meta.wk.prog / WK_GOAL * 100)}%"></i></div>`);
      const wb = el('button', 'sk-chip', meta.wk.claimed ? 'اتاخدت ✓' : (wdone ? `خد ${AD(WK_REW)}` : `${AD(WK_REW)} 🪙`)); wb.disabled = !wdone || meta.wk.claimed;
      wb.addEventListener('click', () => { if (!wdone || meta.wk.claimed) return; meta.wk.claimed = true; S.bank += WK_REW; store.set('bank', S.bank); saveMeta(); audio.play('power'); refreshAfterBank(); updateDot(); renderHub(); });
      wr.append(winfo, wb); hubSheet.append(wr);
      hubSheet.append(el('small', '', 'المهام بتتغير كل يوم، وتحدي الأسبوع بيتجدد كل أسبوع.'));
    } else if (hubTab === 'shop') {
      hubSheet.append(el('small', '', 'كل ترقية بتزوّد مدة القدرة ١٨٪ في كل مستوى (لحد المستوى ٥).'));
      Object.keys(POW).forEach((k) => {
        const lvl = meta.up[k] || 0, row = el('div', 'sk-rowc'); const info = el('div', '', `${POW[k].icon} ${POW[k].name}<small>مستوى ${AD(lvl)} من ٥ • مدتها ${AD(Math.round(durOf(k) * 10) / 10)} ث</small>`);
        const b = el('button', 'sk-chip', lvl >= 5 ? 'أعلى مستوى' : `ترقية ${AD(UPCOST[lvl])} 🪙`); b.disabled = lvl >= 5 || S.bank < UPCOST[lvl];
        b.addEventListener('click', () => { if (lvl >= 5 || S.bank < UPCOST[lvl]) return; S.bank -= UPCOST[lvl]; meta.up[k] = lvl + 1; store.set('bank', S.bank); saveMeta(); audio.play('power'); refreshAfterBank(); renderHub(); });
        row.append(info, b); hubSheet.append(row);
      });
    } else if (hubTab === 'hats') {
      const cd = charDef(); hubSheet.append(el('small', '', `القبعة هتتلبس على: ${cd.name}. اختار شخصية من القائمة الأول لو عايز تغيّرها.`));
      const none = el('div', 'sk-rowc'); const nb = el('button', 'sk-chip' + (!meta.hats.eq[cd.id] ? ' sk-on' : ''), 'بدون قبعة'); nb.addEventListener('click', () => { delete meta.hats.eq[cd.id]; saveMeta(); makePortraits(cd.id); setCharacter(cd.id); renderCards(); renderHub(); }); none.append(nb); hubSheet.append(none);
      HATS.forEach((h) => {
        const own = meta.hats.own.includes(h.id), eq = meta.hats.eq[cd.id] === h.id; const row = el('div', 'sk-rowc'); const info = el('div', '', h.name + (own ? '<small>معاك</small>' : `<small>${AD(h.cost)} لحلوح</small>`));
        const b = el('button', 'sk-chip' + (eq ? ' sk-on' : ''), eq ? 'لابسها ✓' : (own ? 'البسها' : 'اشتري')); b.disabled = !own && S.bank < h.cost;
        b.addEventListener('click', () => {
          if (!own) { if (S.bank < h.cost) return; S.bank -= h.cost; store.set('bank', S.bank); meta.hats.own.push(h.id); refreshAfterBank(); }
          meta.hats.eq[cd.id] = h.id; saveMeta(); audio.play('power'); makePortraits(cd.id); setCharacter(cd.id); renderCards(); renderHub();
        });
        row.append(info, b); hubSheet.append(row);
      });
    } else if (hubTab === 'worlds') {
      const sel = +(store.get('worldSel', '-1'));
      hubSheet.append(el('small', '', 'اختار تجري فين: متتابعة يعني اللعبة بتنقلك من عالم للتاني كل ٦٥٠ متر، أو ثبّت عالم واحد تحبه.'));
      const mk = (v, t, sub, on) => {
        const row = el('div', 'sk-rowc'); const info = el('div', '', `${t}<small>${sub}</small>`);
        const b = el('button', 'sk-chip' + (on ? ' sk-on' : ''), on ? 'شغّال ✓' : 'اختار');
        b.addEventListener('click', () => {
          store.set('worldSel', String(v)); audio.play('click');
          segs.forEach((sg) => buildSegment(sg)); snapEnv(worldAt(55)); envWorld = worldAt(55); audio.setWorld(WORLDS[worldAt(55)].amb);
          renderHub();
        });
        row.append(info, b); hubSheet.append(row);
      };
      mk(-1, '🔀 متتابعة', 'بتنقلك بين العوالم كل شوية', sel < 0 || sel >= WORLDS.length);
      WORLDS.forEach((W, i) => mk(i, W.name, W.sub, sel === i));
    } else {
      hubSheet.append(el('h3', '', 'ترتيب الشلة'));
      const meName = meta.pname || 'أنا';
      const rows = meta.friends.map((f) => ({ n: f.n, s: f.s, m: f.m })).concat([{ n: meName + ' (أنا)', s: S.best, m: 0, me: true }]).sort((a, b) => b.s - a.s);
      rows.forEach((r, i) => hubSheet.append(el('div', 'sk-rowc' + (r.me ? ' sk-on' : ''), `<b>${AD(i + 1)}</b><div>${r.n}<small>${AD(r.s)} نقطة${r.m ? ' • ' + AD(r.m) + ' متر' : ''}</small></div>`)));
      if (!meta.friends.length) hubSheet.append(el('small', '', 'لسه مفيش أصحاب. اطلب من صاحبك كود نتيجته وحطه تحت.'));
      const nm = el('input'); nm.type = 'text'; nm.placeholder = 'اسمك'; nm.maxLength = 14; nm.value = meta.pname; nm.addEventListener('change', () => { meta.pname = nm.value.trim().slice(0, 14); saveMeta(); renderHub(); });
      hubSheet.append(el('label', 'sk-t', 'اسمك في الترتيب'), nm);
      const ci = el('input'); ci.type = 'text'; ci.placeholder = 'الصق كود صاحبك هنا'; ci.dir = 'ltr';
      const cb = el('button', 'sk-btn sk-blue sk-sm', 'ضيف صاحبي'); cb.addEventListener('click', () => { const f = decodeCode(ci.value); if (!f) { showToast('الكود ده مش مظبوط'); return; } const i = meta.friends.findIndex((x) => x.n === f.n); if (i >= 0) { if (f.s > meta.friends[i].s) meta.friends[i] = f; } else if (meta.friends.length < 20) meta.friends.push(f); saveMeta(); showToast('اتضاف ' + f.n); renderHub(); });
      hubSheet.append(el('label', 'sk-t', 'كود صاحبك'), ci, cb);
      const my = el('button', 'sk-btn sk-green sk-sm', '📋 انسخ كودي وابعته لصحابك'); my.addEventListener('click', () => { copyText(makeCode()); showToast('الكود اتنسخ'); }); hubSheet.append(my);
      hubSheet.append(el('label', 'sk-t', 'الألقاب'));
      TITLES.forEach((t) => {
        const got = meta.titles.includes(t.id);
        const row = el('div', 'sk-rowc'); row.style.opacity = got ? '1' : '0.55';
        row.append(el('div', '', `${got ? t.icon : '🔒'} ${t.name}<small>${t.desc}</small>`), el('button', 'sk-chip' + (got ? ' sk-on' : ''), got ? 'اتحقق ✓' : 'لسه'));
        hubSheet.append(row);
      });
      hubSheet.append(el('small', '', 'مفيش سيرفر. الترتيب بيتحدّث لما كل صاحب يبعتلك كود جديد بعد جري أحسن. الكود ممكن يتغيّر باليد، فالترتيب للمرح بين الأصحاب مش مسابقة رسمية.'));
    }
    const done = el('button', 'sk-btn sk-green sk-sm', 'تمام'); done.addEventListener('click', () => { audio.play('click'); show(hub, false); }); hubSheet.append(done);
  }
  const hubRow = el('div', 'sk-hubrow');
  [['missions', '🎯 المهام'], ['shop', '🛒 ترقيات'], ['hats', '🎩 قبعات'], ['board', '🏆 الأرقام']].forEach(([k, t]) => { const b = el('button', 'sk-chip', t); hubBtns[k] = b; b.addEventListener('click', () => { audio.init(); audio.play('click'); hubTab = k; renderHub(); show(hub, true); }); hubRow.append(b); });
  title.append(hubRow); updateDot();

  // ---------- friends code + share helpers ----------
  const b64e = (t) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = (t) => decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))));
  const chk = (t) => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 46656; return h.toString(36); };
  function makeCode() { const pl = b64e(`${meta.pname || 'صاحبك'}|${S.best}|${lastShare ? lastShare.dist : 0}`); return `SK-${pl}-${chk(pl)}`; }
  function decodeCode(t) {
    try { const m = /^SK-([A-Za-z0-9_-]+)-([0-9a-z]+)$/.exec(String(t).trim()); if (!m || chk(m[1]) !== m[2]) return null; const [n, sc, mm] = b64d(m[1]).split('|'); const s2 = +sc; if (!n || !(s2 >= 0) || s2 > 1e8) return null; return { n: n.slice(0, 14), s: s2, m: Math.max(0, +mm || 0) }; } catch (e) { return null; }
  }
  function copyText(t) { try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).catch(() => {}); return; } } catch (e) { /* fall through */ } const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); }
  // ---------- share card ----------
  const shareL = el('div', 'sk-layer sk-modal sk-hidden'); const shSheet = el('div', 'sk-sheet'); shareL.append(shSheet);
  const shareBtn = el('button', 'sk-btn sk-blue', '📤 شارك النتيجة'); over.insertBefore(shareBtn, menuBtn);
  shareBtn.addEventListener('click', async () => {
    audio.play('click'); const r = lastShare || { sc: scoreNow(), dist: Math.floor(S.dist), coins: S.runCoins };
    const cv = document.createElement('canvas'); cv.width = 540; cv.height = 720; const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, '#ff9a5a'); g.addColorStop(1, '#3a1d5c'); x.fillStyle = g; x.fillRect(0, 0, 540, 720);
    x.textAlign = 'center'; x.direction = 'rtl'; x.fillStyle = '#ffd23f'; x.font = '900 64px SKFont, Cairo, sans-serif'; x.strokeStyle = '#4a1c05'; x.lineWidth = 8; x.strokeText('سكة السلامة', 270, 100); x.fillText('سكة السلامة', 270, 100);
    try { const im = await loadImg(portraits[S.charId]); x.drawImage(im, 150, 130, 240, 240); } catch (e) { /* no portrait */ }
    x.fillStyle = '#fff'; x.font = '900 40px SKFont, Cairo, sans-serif'; x.fillText(charDef().name, 270, 410);
    x.fillStyle = '#ffd23f'; x.font = '900 110px SKFont, Cairo, sans-serif'; x.fillText(AD(r.sc), 270, 530);
    x.fillStyle = '#fff'; x.font = '900 32px SKFont, Cairo, sans-serif'; x.fillText(`${AD(r.dist)} متر • ${AD(r.coins)} لحلوح`, 270, 590);
    x.font = '900 40px SKFont, Cairo, sans-serif'; x.fillStyle = '#ff9a9a'; x.fillText('اللي يغلبني يقولي! 😎', 270, 670);
    shSheet.innerHTML = ''; const im2 = el('img', 'sk-shareimg'); im2.src = cv.toDataURL('image/png');
    const ok = el('button', 'sk-btn sk-green sk-sm', 'تمام'); ok.addEventListener('click', () => show(shareL, false));
    const line = pick([`جريت ${AD(r.dist)} متر وعطاطا لحقتني بالشبشب!`, `جبت ${AD(r.sc)} نقطة في سكة السلامة. اللي يغلبني يقولي!`, `جريت ${AD(r.dist)} متر في شوارع مصر وفضلت عايش!`]);
    const txt = `${line}\nتحداني: كودي ${makeCode()}\n(الصق الكود في سكة السلامة > الأرقام)`;
    const sb = el('button', 'sk-btn sk-blue sk-sm', '📤 ابعت لصحابك');
    sb.addEventListener('click', async () => {
      try {
        const blob = await new Promise((res) => cv.toBlob(res, 'image/png')); const file = new File([blob], 'sikka.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ text: txt, files: [file] }); return; }
        if (navigator.share) { await navigator.share({ text: txt }); return; }
        throw new Error('noshare');
      } catch (e) { if (e && e.name === 'AbortError') return; copyText(txt); showToast('النص اتنسخ. الصقه في واتساب'); }
    });
    const wa = el('a', 'sk-btn sk-green sk-sm', 'واتساب'); wa.href = 'https://wa.me/?text=' + encodeURIComponent(txt); wa.target = '_blank'; wa.rel = 'noopener'; wa.style.textDecoration = 'none'; wa.style.textAlign = 'center';
    shSheet.append(el('h3', '', 'كارت التحدي'), im2, sb, wa, el('small', '', 'لو الزر مفتحش، خد سكرين شوت للكارت. الصفحة مبتبعتش أي حاجة لوحدها، وإنت اللي بتختار تبعت لمين.'), ok); show(shareL, true);
  });
  bubble.before(editor, settings, reviveL, hub, shareL);

  // ---------- go ----------
  prog('جاري تحميل الوشوش والصور… ٧٠٪');
  await Promise.all(faceIds().map(loadFace));
  await loadBuiltinFaces();
  await Promise.all(CHARACTERS.filter((c) => c.art).map((c) => loadImg(c.art).catch(() => null)));
  prog('جاري تجهيز الشارع… ٩٠٪');
  // warm-up: build one of every obstacle / pickup and render once, so shaders and geometry are ready before the first run (no hitch when something first appears)
  (function warmUp() {
    const tmp = [];
    try {
      Object.keys(OBSTACLE_BUILD).forEach((k) => { try { const b = OBSTACLE_BUILD[k](); b.g.position.set(0, 0, -8); scene.add(b.g); tmp.push(b.g); } catch (e) { /* skip */ } });
      try { const c0 = makeCoin(); c0.position.set(0, 1, -6); scene.add(c0); tmp.push(c0); const b0 = makeBoots(); b0.position.set(1, 1, -6); scene.add(b0); tmp.push(b0); ['magnet', 'mult', 'jet', 'star'].forEach((t) => { const p0 = makePow(t); p0.position.set(-1, 1, -6); scene.add(p0); tmp.push(p0); }); } catch (e) { /* skip */ }
      renderer.compile(scene, camera); renderer.render(scene, camera);
    } catch (e) { /* warm-up is optional */ }
    tmp.forEach(drop);
  })();
  // ambient particles (dust motes + drifting leaves) — preview of the particles item
  const amb = { dust: null, leaves: [], pos: null, spd: null };
  if (fxOn('par')) {
    const N = 280, pos = new Float32Array(N * 3), spd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-9, 9); pos[i * 3 + 1] = rnd(0.2, 7); pos[i * 3 + 2] = rnd(-45, 6); spd[i] = rnd(0.5, 2.4); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dx = dc.getContext('2d');
    const rg3 = dx.createRadialGradient(16, 16, 0, 16, 16, 16); rg3.addColorStop(0, 'rgba(255,244,214,0.95)'); rg3.addColorStop(1, 'rgba(255,220,160,0)');
    dx.fillStyle = rg3; dx.fillRect(0, 0, 32, 32);
    const dtex = new THREE.CanvasTexture(dc);
    amb.dust = new THREE.Points(pg, new THREE.PointsMaterial({ map: dtex, size: 0.26, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    amb.dust.frustumCulled = false; scene.add(amb.dust);
    amb.pos = pos; amb.spd = spd;
    const lgeo = new THREE.PlaneGeometry(0.24, 0.15);
    const lmat = new THREE.MeshStandardMaterial({ color: '#d0983f', side: THREE.DoubleSide, roughness: 0.95 });
    for (let i = 0; i < 30; i++) { const lf = new THREE.Mesh(lgeo, lmat); lf.position.set(rnd(-8, 8), rnd(1, 6), rnd(-32, 4)); lf.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); scene.add(lf); amb.leaves.push({ m: lf, v: rnd(0.6, 1.6), ph: rnd(0, 6) }); }
  }
  function stepAmbient(dt) {
    if (!amb.dust) return;
    const pp = amb.pos;
    for (let i = 0; i < amb.spd.length; i++) {
      pp[i * 3] += Math.sin((pp[i * 3 + 1] + S.dist) * 0.6 + i) * dt * 0.6 + dt * 0.3;
      pp[i * 3 + 1] += dt * (0.2 + Math.sin(i * 1.7) * 0.25);
      pp[i * 3 + 2] += dt * amb.spd[i] * 1.8;
      if (pp[i * 3 + 2] > 6) { pp[i * 3 + 2] = -45; pp[i * 3] = rnd(-9, 9); pp[i * 3 + 1] = rnd(0.2, 7); }
      if (pp[i * 3 + 1] > 7.5) pp[i * 3 + 1] = 0.2;
    }
    amb.dust.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < amb.leaves.length; i++) { const L = amb.leaves[i]; L.m.position.z += dt * L.v * 2.4; L.m.position.x += Math.sin(S.dist * 0.5 + L.ph) * dt * 1.4; L.m.rotation.x += dt * 2.2; L.m.rotation.y += dt * 1.5; if (L.m.position.z > 5) { L.m.position.z = -32; L.m.position.x = rnd(-8, 8); L.m.position.y = rnd(1, 6); } }
  }
  makePortraits();
  setCharacter(S.charId); resetRun(); toMenu();
  let last = performance.now();
  function step(dt) {
    stepAmbient(dt);
    if (S.stop > 0 && S.mode !== 'paused') { S.stop -= dt; updateCamera(dt || 0.016); return; }
    let d = dt;
    if (S.ramp > 0 && S.mode !== 'paused') { S.ramp = Math.max(0, S.ramp - dt); d = dt * (1 - 0.7 * Math.min(1, S.ramp / 0.5)); }
    if (S.mode === 'menu') { S.speed = 9; S.dist += 9 * d; update(d); S.speed = 9; }
    else if (S.mode === 'playing' || S.mode === 'over') update(d);
    if (S.mode !== 'paused') fx.update(d, playerHolder, rig, S);
    updateCamera(dt || 0.016);
  }
  let slowAcc = 1 / 40, slowT = 0;
  // auto quality: first lower the render resolution, then the quality level, when the frame rate stays low
  function degrade() {
    if (dynRes > 0.55) { dynRes = Math.max(0.5, dynRes - 0.15); applyRes(true); showToast('نزّلت دقة الصورة شوية عشان اللعبة تمشي أسلس'); }
    else if (qName !== 'low') { const nq = qName === 'high' ? 'med' : 'low'; dynRes = 1; applyQuality(nq, true); showToast('نزّلت الجودة عشان اللعبة تمشي أسلس'); }
  }
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    if (glLost) { requestAnimationFrame(frame); return; }
    if (S.mode === 'playing' && raw < 0.5) { slowAcc = slowAcc * 0.97 + raw * 0.03; slowT += raw; if (slowT > 1.8 && slowAcc > 1 / 28) { slowT = -4; slowAcc = 1 / 40; degrade(); } }
    step(dt);
    updateReflections();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  if (!opts.manual) requestAnimationFrame(frame);

  // test/diagnostic helper: render any saved-character record (or built-in id) to an image
  function shotOf(rec, ang, mode) {
    pvInit(); const def = rec.animal || (typeof rec === 'string') ? getDef(rec.animal ? rec.id : rec) : customDef(Object.assign({ id: '__t', name: 't', perk: 'magnet', skin: '#d9a06b', cover: 'none', coverColor: '#c0392b', hairColor: '#2a1a12' }, rec));
    const r = buildCharacter(def); pv.sc.add(r.root); r.root.rotation.y = ang || 0; animateChar(r, 0.5, mode || 'run', def.style, 0.016); animateChar(r, 0.5, mode || 'run', def.style, 0.016);
    const prev = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    renderer.setRenderTarget(pv.rt); renderer.setClearColor(0x6a8fc0, 1); renderer.clear(); renderer.render(pv.sc, pv.cam);
    renderer.readRenderTargetPixels(pv.rt, 0, 0, 200, 240, pv.buf); renderer.setRenderTarget(null); renderer.setClearColor(prev, prevA); pv.sc.remove(r.root); killRig(r);
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 240; const cx = cv.getContext('2d'), im = cx.createImageData(200, 240);
    for (let y = 0; y < 240; y++) for (let i = 0; i < 800; i++) im.data[y * 800 + i] = pv.buf[(239 - y) * 800 + i];
    cx.putImageData(im, 0, 0); return cv.toDataURL('image/png');
  }
  const api = {
    shotOf, memory() { return JSON.stringify({ g: renderer.info.memory.geometries, t: renderer.info.memory.textures, p: renderer.info.programs ? renderer.info.programs.length : 0 }); },
    S, startRun, setPause, jump, slide, setLane, chooseChar, toMenu, openEditor, profile, activatePow, meta, gameOver, showRevive, finalOver, popText, camera, renderer, scene, THREE,
    setQuality(q) { applyQuality(q, true); },
    info() { return JSON.stringify(renderer.info.render); },
    advance(sec) { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) step(1 / 30); updateReflections(); renderer.render(scene, camera); },
    bot(sec) {
      const n = Math.round(sec * 30);
      for (let i = 0; i < n && S.mode === 'playing'; i++) {
        const ahead = obstacles.filter((o) => { const z = S.dist - o.d; return z < -1 && z > -22; });
        const inLane = (l) => ahead.filter((o) => o.boxes.some((b) => Math.abs(LANES[l] - (o.x + b.dx)) < 0.32 + b.w / 2 + 0.25));
        const mine = inLane(S.lane).sort((a, b) => (S.dist - b.d) - (S.dist - a.d))[0];
        if (mine) {
          const z = S.dist - mine.d;
          if (mine.meta.kind === 'block' && z > -20) { const alt = [0, 1, 2].filter((l) => inLane(l).length === 0).sort((a, b) => Math.abs(a - S.lane) - Math.abs(b - S.lane))[0]; if (alt !== undefined) setLane(S.lane + Math.sign(alt - S.lane)); }
          else if (mine.meta.kind === 'jump' && z > -S.speed * 0.3 && z < -S.speed * 0.2) jump();
          else if (mine.meta.kind === 'slide' && z > -S.speed * 0.3) slide();
        }
        step(1 / 30);
      }
      renderer.render(scene, camera);
    },
    spawn(type, lane, ahead) { return spawnObstacle(type, lane, S.dist + ahead); },
    forceWorld(i) { S.dist = i * WORLD_LEN - 56 + 0; },
    cheat(o) { Object.assign(S, o); },
    dbg() { return JSON.stringify({ vendors: vendors.map((v) => ({ t: v.type, x: v.x, z: S.dist - v.d })), chase: S.chase, chaseVis: chaser ? chaser.g.visible : false, chaseZ: chaser ? chaser.g.position.z : null, obs: obstacles.map((o) => ({ t: o.type, z: Math.round((S.dist - o.d) * 10) / 10, drop: o.dropping ? o.dropping.state : null, itY: o.dropping ? Math.round(o.dropping.it.position.y * 10) / 10 : null, deco: o.deco ? { t: o.deco.t, said: o.deco.said } : null })) }); },
  };
  window.__sk = api;
  return api;
}
