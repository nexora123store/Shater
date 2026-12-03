// Themed per-world props. Each builder decorates one track segment (length SEG).
// H: helpers from game.js. Everything added to g gets merged by bake().
export function worldExtras(H, g, W, SEG) {
  const f = BUILDERS[W.extras];
  if (f) f(H, g, W, SEG);
}

function fanousLamp(H, x, y, z, col) {
  const { T, cyl, cone, sph, add } = H;
  const g = new H.THREE.Group(); g.position.set(x, y, z);
  add(g, T(cone(0.16, 0.14, 6), '#c8952a', 0, 0.28, 0, false), T(cyl(0.13, 0.2, 0.36, 6), col, 0, 0, 0, false, { emissive: col }),
    T(cone(0.22, 0.16, 6), '#c8952a', 0, -0.26, 0, false), T(sph(0.05, 5, 4), '#fff1a0', 0, -0.38, 0, false, { emissive: '#ffe070' }));
  return g;
}

const BUILDERS = {
  // حارة شعبية بالليل: فوانيس على الحيطان، بلكونات، سلوك غسيل، أبواب مقوسة
  hara(H, g, W, SEG) {
    const { T, box, cyl, sph, add, rnd, pick, PI } = H;
    const N = H.detail() < 0.5 ? 1 : 3;
    for (let k = 0; k < N; k++) {
      const z = -SEG / 2 + 4 + k * (SEG / 3);
      [-1, 1].forEach((s) => {
        g.add(fanousLamp(H, s * 6.75, 3.1, z + rnd(-1, 1), pick(['#ff9a3d', '#d84a5a', '#3dc4a8', '#ffd24a'])));
        if (Math.random() < 0.5) { // clothesline across balconies
          const z2 = z + rnd(-3, 3);
          g.add(T(box(0.03, 0.03, 2.6), '#888', s * 6.2, 4.6, z2, false));
          for (let i = 0; i < 3; i++) g.add(T(box(0.03, 0.5, 0.4), pick(['#e84a5f', '#ffd23f', '#4adfff', '#fff']), s * 6.2, 4.3, z2 - 0.8 + i * 0.8, false));
        }
      });
      // string of small bulbs across the street
      g.add(T(box(13.2, 0.03, 0.03), '#333', 0, 5.6, z, false));
      for (let i = 0; i < 11; i++) { const bc = W.awnings[i % W.awnings.length]; g.add(T(sph(0.07, 5, 4), bc, -6 + i * 1.2, 5.5 - 0.3 * Math.sin((i / 10) * PI), z, false, { emissive: bc })); }
    }
  },

  // سوق الجمعة: عربات خضار، صناديق، ترابيزات وباعة، براميل
  goma(H, g, W, SEG) {
    const { T, box, cyl, sph, cone, add, rnd, pick, PI } = H;
    const cart = (x, z) => {
      const c = new H.THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rnd(-0.2, 0.2);
      add(c, T(box(1.5, 0.12, 2.2), '#8a5a2b', 0, 0.8, 0, false), T(box(0.08, 0.35, 2.2), '#6b4220', -0.72, 0.95, 0, false), T(box(0.08, 0.35, 2.2), '#6b4220', 0.72, 0.95, 0, false),
        T(cyl(0.34, 0.34, 0.1, 10), '#3a3a3a', -0.78, 0.34, 0.5, false), T(cyl(0.34, 0.34, 0.1, 10), '#3a3a3a', 0.78, 0.34, 0.5, false),
        T(box(0.06, 0.06, 1.2), '#6b4220', -0.5, 0.6, -1.5, false), T(box(0.06, 0.06, 1.2), '#6b4220', 0.5, 0.6, -1.5, false));
      c.children[1].rotation.z = PI / 2; c.children[2].rotation.z = PI / 2;
      const veg = pick([['#e8532b', 12], ['#7bd34a', 12], ['#f7b32b', 12], ['#9a3aa8', 10], ['#3a9a4a', 12]]);
      for (let i = 0; i < veg[1]; i++) c.add(T(sph(0.12, 6, 5), veg[0], rnd(-0.55, 0.55), 0.95, rnd(-0.9, 0.9), false));
      return c;
    };
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, z = -SEG / 2 + 5 + k * (SEG / 2) + rnd(-2, 2);
      g.add(cart(s * 5.9, z));
      // stall: poles + tarp + crates
      const st = new H.THREE.Group(); st.position.set(s * 6.6, 0, z + rnd(3, 5));
      const tarp = pick(W.awnings);
      add(st, T(box(0.07, 2.3, 0.07), '#7a5a3a', -0.8, 1.15, -1.2, false), T(box(0.07, 2.1, 0.07), '#7a5a3a', 0.8, 1.05, -1.2, false),
        T(box(0.07, 2.3, 0.07), '#7a5a3a', -0.8, 1.15, 1.2, false), T(box(0.07, 2.1, 0.07), '#7a5a3a', 0.8, 1.05, 1.2, false));
      const roof = T(box(1.9, 0.06, 2.8), tarp, 0, 2.25, 0, false); roof.rotation.z = -s * 0.12; st.add(roof);
      for (let i = 0; i < 3; i++) st.add(T(box(0.6, 0.35, 0.5), pick(['#9a6a3a', '#8a5a2a']), rnd(-0.4, 0.4), 0.2 + i * 0.34, rnd(-0.8, 0.8), false));
      g.add(st);
    }
    // weighing scale + sacks
    const z2 = rnd(-8, 8), s2 = pick([-1, 1]);
    add(g, T(cyl(0.3, 0.36, 0.7, 8), '#c8b090', s2 * 4.6, 0.35, z2, false), T(sph(0.28, 8, 6, 0, PI * 2, 0, PI * 0.5), '#b09a78', s2 * 4.6, 0.7, z2, false),
      T(cyl(0.28, 0.34, 0.6, 8), '#c8b090', s2 * 4.6, 0.3, z2 + 0.7, false));
  },

  // الصعيد: حقول خضرا، نخل كتير، برج حمام، ترعة
  saeed(H, g, W, SEG) {
    const { T, box, cyl, sph, cone, add, rnd, pick, PI, labelPlane } = H;
    [-1, 1].forEach((s) => {
      // green field strip beyond sidewalk
      const fld = T(box(11, 0.12, SEG), '#4a8a3a', s * 12, 0.02, 0, false); g.add(fld);
      for (let i = 0; i < 6; i++) g.add(T(box(10.4, 0.05, 0.5), '#3a6e2e', s * 12, 0.1, -SEG / 2 + 2 + i * 3.4, false));
      // pigeon tower
      if (Math.random() < 0.5) {
        const z = rnd(-8, 8);
        add(g, T(cyl(0.9, 1.3, 3.6, 10), '#b08454', s * 5.9, 1.8, z, false), T(cone(1.0, 0.8, 10), '#8a6a42', s * 5.9, 4.0, z, false));
        for (let i = 0; i < 5; i++) g.add(T(cyl(0.07, 0.07, 0.3, 5), '#6a4e30', s * 5.9 + rnd(-0.7, 0.7), 2.6 + rnd(0, 0.9), z + rnd(-0.7, 0.7), false));
      }
      // extra palm cluster
      for (let i = 0; i < 2; i++) {
        const x = s * rnd(8, 11), z = rnd(-9, 9);
        g.add(T(cyl(0.12, 0.2, 4.6, 7), '#8a6a3a', x, 2.3, z, false));
        for (let l = 0; l < 6; l++) { const p = new H.THREE.Group(); p.rotation.y = (l / 6) * PI * 2; p.position.set(x, 4.6, z); const lf = T(box(0.24, 0.05, 2.2), '#3a8a44', 0, 0, -1.0, false); lf.rotation.x = 0.5; p.add(lf); g.add(p); }
      }
      // hay pile
      if (Math.random() < 0.6) g.add(T(cone(0.9, 1.3, 8), '#d8b85a', s * 6.1, 0.65, rnd(-8, 8), false));
    });
    // canal strip on one side sometimes
    if (Math.random() < 0.5) { const s = pick([-1, 1]); g.add(T(box(2.2, 0.06, SEG), '#3a7a9a', s * 12, 0.05, 0, false)); }
  },

  // إسكندرية: بحر على اليمين، سور كورنيش، ترام، أعمدة نور مزدوجة
  alex(H, g, W, SEG) {
    const { T, box, cyl, sph, cone, add, rnd, pick, PI } = H;
    const s = W.openSide || 1;
    // sea
    const sea = T(box(60, 0.1, SEG + 4), '#2a6a9a', s * 40, -0.15, 0, false, { emissive: '#123a5a' }); g.add(sea);
    for (let i = 0; i < 3; i++) g.add(T(box(40, 0.04, 0.5), '#e8f4f8', s * rnd(20, 45), -0.08, -SEG / 2 + 4 + i * 8, false)); // foam lines
    // corniche railing
    for (let i = 0; i < 9; i++) g.add(T(box(0.09, 0.8, 0.09), '#e8e8e2', s * 6.9, 0.5, -SEG / 2 + 1.5 + i * 2.4, false));
    g.add(T(box(0.12, 0.1, SEG), '#f0f0ea', s * 6.9, 0.95, 0, false), T(box(0.09, 0.08, SEG), '#d8d8d2', s * 6.9, 0.55, 0, false));
    // tram on the land side
    const z = rnd(-4, 4), col = pick(['#e8c83a', '#2a9d8f']);
    const tr = new H.THREE.Group(); tr.position.set(-s * 4.7, 0, z); tr.rotation.y = PI / 2;
    add(tr, T(box(2.2, 1.1, 7.5), col, 0, 1.0, 0, false), T(box(2.0, 0.9, 7.2), col, 0, 2.0, 0, false),
      T(box(2.06, 0.7, 6.6), '#cfe8f4', 0, 2.0, 0, false), T(box(2.24, 0.14, 7.6), '#f0f0e8', 0, 1.55, 0, false),
      T(box(0.1, 0.9, 0.1), '#444', 0, 2.9, 0, false), T(box(1.0, 0.08, 0.08), '#444', 0, 3.35, 0, false));
    g.add(tr);
    for (let i = 0; i < 2; i++) g.add(T(box(0.14, 0.03, SEG), '#777', -s * (4.2 + i * 0.9), 0.02, 0, false)); // rails
    // double-arm lamps
    [-SEG / 4, SEG / 4].forEach((zz) => {
      add(g, T(cyl(0.07, 0.1, 4.6, 8), '#3a4a5a', s * 5.4, 2.3, zz, false), T(box(1.6, 0.07, 0.07), '#3a4a5a', s * 5.4, 4.5, zz, false),
        T(sph(0.16, 7, 5), '#fff2b0', s * 5.4 - 0.8, 4.35, zz, false, { emissive: '#ffe08a' }), T(sph(0.16, 7, 5), '#fff2b0', s * 5.4 + 0.8, 4.35, zz, false, { emissive: '#ffe08a' }));
    });
  },

  // القاهرة الفاطمية: مشربيات، بوابات قديمة، لمبات نحاس
  fatimid(H, g, W, SEG) {
    const { T, box, cyl, sph, cone, add, rnd, pick, PI, labelPlane } = H;
    [-1, 1].forEach((s) => {
      // mashrabiya boxes on facades
      for (let i = 0; i < 3; i++) {
        const z = -SEG / 2 + 3 + i * (SEG / 3) + rnd(-1, 1), y = rnd(2.6, 4.4);
        add(g, T(box(0.7, 1.0, 1.4), '#7a5a34', s * 6.55, y, z, false), T(box(0.74, 0.08, 1.44), '#5a4020', s * 6.55, y + 0.54, z, false), T(box(0.74, 0.08, 1.44), '#5a4020', s * 6.55, y - 0.54, z, false));
        for (let k = 0; k < 3; k++) g.add(T(box(0.74, 0.04, 0.04), '#5a4020', s * 6.55, y - 0.3 + k * 0.3, z + rnd(-0.5, 0.5), false));
      }
      // copper lamp
      g.add(T(cyl(0.05, 0.05, 0.7, 6), '#8a6a34', s * 6.8, 3.4, rnd(-6, 6), false));
      g.add(fanousLamp(H, s * 6.8, 2.9, rnd(-6, 6), pick(['#ffb35a', '#ffd24a'])));
    });
    // old gate arch occasionally
    if (Math.random() < 0.55) {
      const z = rnd(-4, 4);
      add(g, T(box(1.2, 6.2, 1.6), '#c9b285', -4.9, 3.1, z, false), T(box(1.2, 6.2, 1.6), '#c9b285', 4.9, 3.1, z, false),
        T(box(11, 1.5, 1.7), '#d8c49a', 0, 6.9, z, false), T(box(11.4, 0.5, 1.9), '#b8a070', 0, 7.8, z, false));
      for (let i = 0; i < 5; i++) g.add(T(box(0.9, 0.7, 1.8), i % 2 ? '#c9b285' : '#d8c49a', -4 + i * 2, 6.0, z, false)); // stepped arch hint
    }
  },

  // المصنع: ماكينات، سير ناقل، مداخن، براميل، مواسير
  masnaa(H, g, W, SEG) {
    const { T, box, cyl, sph, cone, add, rnd, pick, PI, labelPlane } = H;
    [-1, 1].forEach((s) => {
      const z = rnd(-6, 6);
      // machine: body + drum + pipes
      const m = new H.THREE.Group(); m.position.set(s * 7.4, 0, z);
      add(m, T(box(2.0, 1.4, 2.4), '#6a7078', 0, 0.9, 0, false), T(cyl(0.5, 0.5, 1.8, 10), '#8a9298', 0, 1.9, 0, false),
        T(box(0.5, 0.5, 0.4), '#c83a2a', -0.6, 1.1, -1.25, false), T(cyl(0.08, 0.08, 2.6, 6), '#4a5560', 0.8, 1.3, 0.9, false));
      m.children[1].rotation.z = PI / 2;
      g.add(m);
      // barrels
      for (let i = 0; i < 3; i++) g.add(T(cyl(0.34, 0.34, 0.9, 9), pick(['#3a6ea8', '#c83a2a', '#7a848c']), s * rnd(5.6, 6.4), 0.45, z + rnd(2, 4), false));
      // chimney
      if (Math.random() < 0.6) add(g, T(cyl(0.5, 0.8, 9, 9), '#9a5a42', s * rnd(10, 14), 4.5, rnd(-8, 8), false), T(cyl(0.6, 0.55, 0.4, 9), '#7a4632', s * rnd(10, 14), 9.0, rnd(-8, 8), false));
    });
    // overhead conveyor across the street
    const zc = rnd(-6, 6);
    add(g, T(box(15, 0.5, 1.2), '#5a6268', 0, 5.6, zc, false), T(box(15.2, 0.14, 1.4), '#3a4248', 0, 5.9, zc, false));
    for (let i = 0; i < 9; i++) g.add(T(cyl(0.1, 0.1, 1.3, 6), '#8a9298', -6 + i * 1.5, 5.6, zc, false));
    g.children[g.children.length - 1].rotation.x = 0; // rollers axis along z already
    // warning sign
    const sg = labelPlane('خطر - منطقة شغل', '#e8c83a', '#222', 3.2, 0.8); sg.position.set(-6.9, 3.2, rnd(-4, 4)); sg.rotation.y = PI / 2; g.add(sg);
  },

  // المترو: حيطان نفق، أعمدة، سقف، قطار، لافتات محطة
  metro(H, g, W, SEG) {
    const { T, box, cyl, sph, add, rnd, pick, PI, labelPlane } = H;
    [-1, 1].forEach((s) => {
      // tunnel wall with tile bands
      add(g, T(box(1.2, 7.5, SEG), '#26262e', s * 7.6, 3.4, 0, false),
        T(box(0.1, 1.1, SEG), '#3a6ea8', s * 6.95, 2.6, 0, false), T(box(0.1, 0.35, SEG), '#e8e8e2', s * 6.95, 3.4, 0, false));
      // columns
      for (let i = 0; i < 3; i++) g.add(T(cyl(0.22, 0.26, 6.4, 8), '#48484f', s * 5.6, 3.2, -SEG / 2 + 4 + i * (SEG / 3), false));
      // wall lights
      for (let i = 0; i < 4; i++) g.add(T(box(0.15, 0.3, 0.6), '#fff6c8', s * 6.9, 4.6, -SEG / 2 + 3 + i * 6, false, { emissive: '#ffedb0' }));
    });
    // ceiling
    g.add(T(box(17, 0.6, SEG), '#1c1c22', 0, 7.2, 0, false));
    for (let i = 0; i < 4; i++) g.add(T(box(0.3, 0.12, 1.8), '#fff6c8', 0, 6.9, -SEG / 2 + 3 + i * 6, false, { emissive: '#fff0b0' }));
    // train parked on one side
    const s = pick([-1, 1]);
    const tr = new H.THREE.Group(); tr.position.set(s * 5.9, 0, 0);
    add(tr, T(box(1.6, 2.2, SEG - 3), '#b8bcc4', 0, 1.6, 0, false), T(box(1.65, 0.5, SEG - 3), '#c83a2a', 0, 0.9, 0, false),
      T(box(1.66, 0.7, SEG - 3.4), '#2a2a33', 0, 2.1, 0, false, { emissive: '#4a4a3a' }));
    for (let i = 0; i < 7; i++) { const d = T(box(0.06, 1.3, 0.9), '#8a8e96', -s * 0.82, 1.55, -SEG / 2 + 3 + i * 3.4, false); tr.add(d); }
    g.add(tr);
    // station sign
    const sg = labelPlane('محطة سكة السلامة', '#1c4f8a', '#fff', 3.4, 0.85); sg.position.set(0, 5.4, rnd(-6, 6)); g.add(sg);
    const sg2 = labelPlane('← الخروج', '#2a2a33', '#ffd24a', 2.2, 0.7); sg2.position.set(-s * 6.8, 4.0, rnd(-4, 4)); sg2.rotation.y = PI / 2; g.add(sg2);
  },

  // فرح بلدي: المسرح والفرقة، كراسي، سماعات، أضواء ملونة
  farah(H, g, W, SEG) {
    const { T, box, cyl, sph, cone, add, rnd, pick, PI, labelPlane } = H;
    const low = H.detail() < 0.5;
    const s = pick([-1, 1]), z = rnd(-2, 2);
    // stage
    const st = new H.THREE.Group(); st.position.set(s * 8.6, 0, z);
    add(st, T(box(4.6, 0.5, 5), '#5a2a4a', 0, 0.25, 0, false), T(box(4.6, 3.2, 0.3), '#7a3a6a', 0, 2.1, 2.35, false),
      T(box(4.8, 0.4, 0.4), '#ffd24a', 0, 3.9, 2.3, false, { emissive: '#a8842a' }));
    // band: 3 figures (drummer + 2 with instruments)
    for (let i = 0; i < 3; i++) {
      const fx = -1.4 + i * 1.4, fig = new H.THREE.Group(); fig.position.set(fx, 0.5, 1.2);
      const robe = pick(['#2a6ea8', '#c83a5a', '#e8a33d']);
      add(fig, T(cyl(0.2, 0.34, 1.1, 9), robe, 0, 0.75, 0, false), T(sph(0.19, 9, 7), '#d9a06b', 0, 1.55, 0, false), T(cyl(0.19, 0.21, 0.14, 9), '#f0f0e8', 0, 1.72, 0, false));
      if (i === 1) add(fig, T(cyl(0.3, 0.3, 0.5, 9), '#b06a3a', 0, 0.75, -0.45, false), T(sph(0.3, 9, 5, 0, PI * 2, 0, PI * 0.5), '#e8d8b8', 0, 1.0, -0.45, false));
      else { const inst = T(box(0.12, 0.7, 0.12), '#8a5a2b', 0.25, 1.1, -0.3, false); inst.rotation.z = 0.7; fig.add(inst); }
      st.add(fig);
    }
    // speakers
    [-1, 1].forEach((k) => add(st, T(box(0.8, 1.5, 0.7), '#1a1a1e', k * 2.6, 0.95, -1.6, false), T(cyl(0.22, 0.22, 0.1, 9), '#333', k * 2.6, 1.2, -1.95, false), T(cyl(0.14, 0.14, 0.1, 9), '#333', k * 2.6, 0.6, -1.95, false)));
    g.add(st);
    // chair rows on the other side
    for (let r = 0; r < (low ? 1 : 2); r++) for (let i = 0; i < (low ? 3 : 5); i++)
      add(g, T(box(0.45, 0.08, 0.45), '#c8a83a', -s * (5.4 + r * 0.9), 0.45, -6 + i * 2.6, false), T(box(0.45, 0.5, 0.08), '#c8a83a', -s * (5.4 + r * 0.9), 0.75, -6.2 + i * 2.6, false), T(box(0.07, 0.45, 0.07), '#8a6a20', -s * (5.4 + r * 0.9), 0.22, -6 + i * 2.6, false));
    // criss-cross light strings
    for (let k = 0; k < (low ? 2 : 4); k++) {
      const zz = -SEG / 2 + 3 + k * (SEG / 4);
      g.add(T(box(13.2, 0.03, 0.03), '#333', 0, 6.2, zz, false));
      for (let i = 0; i < 10; i++) { const bc = W.awnings[i % W.awnings.length]; g.add(T(sph(0.08, 5, 4), bc, -5.8 + i * 1.3, 6.1 - 0.35 * Math.sin((i / 9) * PI), zz, false, { emissive: bc })); }
    }
    // colored spot beams
    [-1, 1].forEach((k) => { const sc = ['#ff5e8a', '#4adfff'][k > 0 ? 1 : 0]; const bm = T(cone(1.4, 4.5, 8), sc, k * 4, 4.4, z + 2, false, { transparent: true, opacity: 0.16, emissive: sc }); bm.rotation.x = PI; g.add(bm); });
    const bn = labelPlane('فرح عمر و سلمى', '#7a3a6a', '#ffd24a', 4.2, 0.9); bn.position.set(0, 7.2, z + 2.2); g.add(bn);
  },
};
