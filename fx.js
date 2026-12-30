// Extra effects: contact sparks, rim light, scarf cloth, follow-through, foot planting, orbit camera
import * as THREE from './three.js';

export function rim(m) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += vec3(0.55,0.7,1.0) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * 0.6;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'rimcar';
  return m;
}

export function createFX(scene, root) {
  // ---- sparks ----
  const geo = new THREE.BoxGeometry(0.025, 0.025, 0.3);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffb83d', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const sp = Array.from({ length: 60 }, () => { const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m); return { m, v: new THREE.Vector3(), t: 0 }; });
  let si = 0;
  const tmp = new THREE.Vector3();
  function sparks(x, y, z, n = 24) {
    for (let i = 0; i < n; i++) {
      const p = sp[si++ % sp.length];
      p.m.position.set(x, y, z); p.m.visible = true; p.t = 0.25 + Math.random() * 0.3;
      p.v.set((Math.random() - 0.5) * 10, Math.random() * 6, (Math.random() - 0.2) * 8);
    }
  }
  // ---- cloth (verlet scarf) ----
  const W = 4, H = 9, REST = 0.085;
  const cg = new THREE.PlaneGeometry(1, 1, W - 1, H - 1);
  const scarf = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: '#d7263d', side: THREE.DoubleSide, roughness: 0.9 }));
  scarf.frustumCulled = false; scarf.castShadow = true; scene.add(scarf);
  const pts = Array.from({ length: W * H }, () => ({ p: new THREE.Vector3(), o: new THREE.Vector3() }));
  const links = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (c < W - 1) links.push([r * W + c, r * W + c + 1]);
    if (r < H - 1) links.push([r * W + c, (r + 1) * W + c]);
  }
  let t = 0, live = false;
  const neck = new THREE.Vector3();
  function cloth(dt, holder, rig, speed) {
    scarf.visible = !rig.animal;
    if (!scarf.visible) return;
    if (rig.head) rig.head.getWorldPosition(neck); else neck.set(holder.position.x, holder.position.y + 1.4, holder.position.z);
    neck.z += 0.14;
    pts.forEach((q, i) => {
      const c = i % W, r = (i / W) | 0;
      if (!live || r === 0) { q.p.set(neck.x + (c - 1.5) * REST, neck.y - r * REST, neck.z); q.o.copy(q.p); return; }
      tmp.subVectors(q.p, q.o).multiplyScalar(0.93); q.o.copy(q.p); q.p.add(tmp);
      q.p.y -= 9 * dt * dt;
      q.p.z += speed * 0.9 * dt * dt;
      q.p.x += Math.sin(t * 9 + r * 0.8) * 4 * dt * dt;
    });
    live = true;
    for (let k = 0; k < 4; k++) for (const [a, b] of links) {
      const A = pts[a].p, B = pts[b].p;
      tmp.subVectors(B, A); const d = tmp.length() || 1; tmp.multiplyScalar((d - REST) / d / 2);
      if (a >= W) A.add(tmp);
      B.sub(tmp);
    }
    const pos = cg.attributes.position;
    pts.forEach((q, i) => { if (i >= W) q.p.z = Math.max(q.p.z, neck.z); pos.setXYZ(i, q.p.x, q.p.y, q.p.z); });
    pos.needsUpdate = true; cg.computeVertexNormals();
  }
  // ---- foot planting ----
  function footLow(rig, holder) {
    rig.root.updateMatrixWorld(true);
    return Math.min(...rig.legs.map((l) => l.b1.localToWorld(tmp.set(0, -Math.abs(l.b1.position.y), 0)).y)) - holder.position.y;
  }
  const bind = (rig, holder) => { live = false; if (rig.k7) rig.footRef = footLow(rig, holder); };
  // ---- follow-through: the head and hair lag behind the body, then overshoot ----
  let lastY = 0, off = 0, vel = 0, slideT = 0;
  function update(dt, holder, rig, S) {
    if (!rig || dt <= 0) return;
    t += dt;
    const running = S.mode === 'playing' || S.mode === 'menu';
    if (rig.k7 && running && S.y <= 0.01 && !(S.slide > 0)) {
      rig.body.position.y += THREE.MathUtils.clamp(rig.footRef - footLow(rig, holder), -0.12, 0.12);
    }
    const y = holder.position.y + (rig.body ? rig.body.position.y : 0);
    const kick = THREE.MathUtils.clamp((y - lastY) / dt, -4, 4); lastY = y;
    vel += (-off * 160 - vel * 11 + kick * 3) * dt; off += vel * dt;
    if (rig.k7) { rig.head.rotation.x += off; rig.tails.forEach((g) => { g.rotation.x += off * 2.5; }); }
    slideT -= dt;
    if (S.mode === 'playing' && S.slide > 0 && slideT <= 0) { slideT = 0.05; sparks(holder.position.x, 0.08, 0.3, 3); }
    for (const p of sp) {
      if (p.t <= 0) continue;
      p.t -= dt; p.v.y -= 18 * dt; p.m.position.addScaledVector(p.v, dt);
      p.m.lookAt(tmp.copy(p.m.position).add(p.v));
      if (p.t <= 0) p.m.visible = false;
    }
    cloth(Math.min(dt, 0.033), holder, rig, S.speed);
  }
  // ---- orbit camera: drag in the menu or while paused ----
  const orbit = { yaw: 0 };
  let px = null;
  root.addEventListener('pointerdown', (e) => { if (!e.target.closest('button,input,select,a')) px = e.clientX; });
  root.addEventListener('pointermove', (e) => { if (px !== null) { orbit.pending = e.clientX - px; px = e.clientX; } });
  const up = () => { px = null; };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  function turn(camPos, mode) {
    const can = mode === 'menu' || mode === 'paused';
    if (can) orbit.yaw -= (orbit.pending || 0) * 0.008; else orbit.yaw = 0;
    orbit.pending = 0;
    if (orbit.yaw) camPos.applyAxisAngle(THREE.Object3D.DEFAULT_UP, orbit.yaw);
  }
  return { sparks, update, bind, turn };
}
