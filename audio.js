// Generated sound: SFX + oriental (Hijaz) music, all synthesized with WebAudio.
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const ROOT = 146.83; // D3
let ROOT_SHIFT = 0; // semitones, set per world

function noteFreq(deg, oct = 0) {
  const n = ((deg % 7) + 7) % 7;
  const o = Math.floor(deg / 7) + oct;
  return ROOT * Math.pow(2, (HIJAZ[n] + 12 * o + ROOT_SHIFT) / 12);
}

export function createAudio(store) {
  let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  let muted = store.get('muted', '0') === '1';
  let musicOn = false, nextT = 0, step = 0, timer = null, bar = 0, phrase = [], energy = 0;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ctx = null; }
  }

  function tone(type, f0, f1, t, dur, vol, bus = sfxBus, attack = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, f0, f1, type = 'bandpass', bus = sfxBus) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); f.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.05);
  }

  const sfx = {
    jump(t) { tone('sine', 280, 720, t, 0.18, 0.5); tone('triangle', 560, 1100, t, 0.12, 0.15); },
    slide(t) { noise(t, 0.28, 0.5, 3000, 400, 'bandpass'); },
    lane(t) { noise(t, 0.09, 0.25, 1800, 700, 'bandpass'); },
    coin(t) { tone('square', 988, 988, t, 0.07, 0.18); tone('square', 1319, 1319, t + 0.06, 0.14, 0.18); },
    hit(t) { noise(t, 0.45, 0.9, 1200, 80, 'lowpass'); tone('sawtooth', 220, 45, t, 0.5, 0.5); },
      fall(t) { noise(t, 0.7, 0.35, 2600, 320, 'bandpass'); },
    smash(t) { noise(t, 0.3, 0.7, 2500, 200, 'bandpass'); tone('square', 330, 110, t, 0.2, 0.3); },
    power(t) { [0, 4, 7, 12].forEach((s, i) => tone('triangle', 330 * Math.pow(2, s / 12), 330 * Math.pow(2, s / 12), t + i * 0.07, 0.18, 0.35)); },
    click(t) { tone('square', 700, 500, t, 0.06, 0.2); },
    world(t) { [0, 5, 9, 14].forEach((s, i) => tone('sawtooth', 220 * Math.pow(2, s / 12), 220 * Math.pow(2, s / 12), t + i * 0.1, 0.35, 0.18)); },
    over(t) { [7, 5, 1, 0].forEach((s, i) => tone('triangle', 330 * Math.pow(2, -s / 12), 300 * Math.pow(2, -s / 12), t + i * 0.16, 0.3, 0.35)); },
  };
  function play(name) {
    if (!ctx || muted || !sfx[name]) return;
    try { sfx[name](ctx.currentTime + 0.001); } catch (e) { /* ignore */ }
  }

  // --- music: maqsum rhythm, drone, oud-like melody on maqam Hijaz ---
  function pluck(f, t, dur, vol) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.003;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function dum(t) { tone('sine', 150, 50, t, 0.22, 0.9, musicBus); }
  function tek(t) { noise(t, 0.07, 0.35, 5000, 3000, 'highpass', musicBus); tone('triangle', 900, 600, t, 0.05, 0.12, musicBus); }
  function newPhrase() {
    const p = []; let d = 4;
    for (let i = 0; i < 8; i++) {
      d += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
      d = Math.max(0, Math.min(10, d)); p.push(d);
    }
    p[7] = [0, 4, 7][Math.floor(Math.random() * 3)];
    return p;
  }
  const MAQSUM = ['D', 'T', '-', 'T', 'D', '-', 'T', '-'];
  const SAIDI = ['D', 'T', '-', 'D', 'T', '-', '-', '-'];
  const MALFOUF = ['D', 'T', 'T', '-', 'D', 'T', 'T', '-'];
  const TICK = ['D', '-', 'T', '-', 'D', '-', 'T', '-'];
  // per-world music + ambience flavor
  const WORLD_MUS = {
    saidi:   { rhythm: SAIDI, bpm: 120, root: -5 },
    farah:   { rhythm: MALFOUF, bpm: 132, root: 2 },
    sea:     { bpm: 92 },
    night:   { bpm: 96, root: -3 },
    crowd:   { bpm: 116 },
    factory: { bpm: 100, root: -7, sparse: 1 },
    metro:   { rhythm: TICK, bpm: 118, root: -2 },
  };
  let worldKey = null, ambNodes = null;
  function startAmb() {
    stopAmb(); if (!ctx || !worldKey) return;
    const ns = []; const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const mk = (type, f, q, vol) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; if (q) fl.Q.value = q; const gg = ctx.createGain(); gg.gain.value = vol; s.connect(fl); fl.connect(gg); gg.connect(g); s.start(); ns.push(s); return fl; };
    if (worldKey === 'sea') { const fl = mk('bandpass', 480, 0.8, 0.5); const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 260; lfo.connect(lg); lg.connect(fl.frequency); lfo.start(); ns.push(lfo); g.gain.value = 0.10; }
    else if (worldKey === 'factory') { mk('lowpass', 130, 0, 0.6); const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'square'; o.frequency.value = 55; og.gain.value = 0.05; o.connect(og); og.connect(g); o.start(); ns.push(o); g.gain.value = 0.08; }
    else if (worldKey === 'metro') { mk('lowpass', 95, 0, 0.8); g.gain.value = 0.12; }
    else if (worldKey === 'crowd') { mk('bandpass', 850, 2.2, 0.5); g.gain.value = 0.06; }
    else if (worldKey === 'night') { mk('bandpass', 380, 1.4, 0.4); g.gain.value = 0.04; }
    else if (worldKey === 'farah' || worldKey === 'saidi') { mk('bandpass', 750, 2.0, 0.5); g.gain.value = 0.05; }
    if (!ns.length) { g.disconnect(); return; }
    ambNodes = { g, ns };
  }
  function stopAmb() { if (ambNodes) { ambNodes.ns.forEach((n) => { try { n.stop(); } catch (e) { /* ignore */ } }); try { ambNodes.g.disconnect(); } catch (e) { /* ignore */ } ambNodes = null; } }
  function schedule() {
    if (!musicOn || !ctx) return;
    const cfg = WORLD_MUS[worldKey] || {};
    const rhythm = cfg.rhythm || MAQSUM;
    ROOT_SHIFT = cfg.root || 0;
    const bpm = (cfg.bpm || 112) + energy * 18, eighth = 60 / bpm / 2;
    while (nextT < ctx.currentTime + 0.25) {
      const s = step % 8;
      if (s === 0) { bar++; if (bar % 2 === 1) phrase = newPhrase(); }
      const m = rhythm[s];
      if (m === 'D') dum(nextT); else if (m === 'T') tek(nextT);
      if (s === 0 || s === 4) pluck(noteFreq(0, -1), nextT, 0.5, cfg.sparse ? 0.22 : 0.35);
      const mel = phrase[(step % 16) % 8];
      if (!cfg.sparse && (s !== 2 && s !== 5 || bar % 4 === 0)) pluck(noteFreq(mel, 1), nextT, eighth * 1.8, 0.2);
      if (cfg.sparse && (s === 2 || s === 6) && bar % 2 === 0) pluck(noteFreq(mel, 1), nextT, eighth * 1.6, 0.16);
      if (bar % 4 === 3 && s === 6) pluck(noteFreq(mel + 1, 1), nextT, eighth, 0.15);
      nextT += eighth; step++;
    }
  }
  function startGen() {
    init(); if (!ctx || musicOn) return;
    musicOn = true; nextT = ctx.currentTime + 0.05; step = 0; bar = 0; phrase = newPhrase();
    timer = setInterval(schedule, 80);
  }
  function stopGen() { musicOn = false; if (timer) clearInterval(timer); timer = null; }
  // --- user songs (session only): playlist of local audio files ---
  const tracks = []; let cur = -1, mode = 'gen', want = false, shuffle = false, fileVol = 0.8, el = null, fileBus = null, onChange = () => {}, playing = false;
  function ensureEl() {
    init(); if (!ctx || el) return !!el;
    el = new Audio(); el.preload = 'auto';
    try { const src = ctx.createMediaElementSource(el); fileBus = ctx.createGain(); fileBus.gain.value = fileVol; src.connect(fileBus); fileBus.connect(master); } catch (e) { el.volume = fileVol; }
    el.addEventListener('ended', () => next(1));
    el.addEventListener('error', () => { if (tracks.length > 1 && cur >= 0) { const bad = cur; tracks.splice(bad, 1); cur = Math.min(bad, tracks.length - 1); onChange('error'); playCur(); } else { onChange('error'); } });
    return true;
  }
  function playCur() {
    if (!ensureEl() || cur < 0 || !tracks[cur]) { playing = false; onChange(); return; }
    if (el.src !== tracks[cur].url) el.src = tracks[cur].url;
    const pr = el.play(); playing = true; if (pr && pr.catch) pr.catch(() => { playing = false; onChange(); });
    onChange();
  }
  function pauseEl() { if (el) try { el.pause(); } catch (e) { /* ignore */ } playing = false; }
  function applyMode() {
    if (!want) return;
    if (mode === 'files' && tracks.length) { stopGen(); if (cur < 0) cur = 0; playCur(); }
    else { pauseEl(); startGen(); }
  }
  function next(dir) {
    if (!tracks.length) return;
    if (shuffle && tracks.length > 1 && dir > 0) { let n; do { n = Math.floor(Math.random() * tracks.length); } while (n === cur); cur = n; }
    else cur = (cur + dir + tracks.length) % tracks.length;
    if (mode === 'files' && want) playCur(); else onChange();
  }
  function startMusic() { want = true; init(); if (ctx) { applyMode(); startAmb(); } }
  function stopMusic() { want = false; stopGen(); pauseEl(); stopAmb(); }
  function addFiles(list) {
    let n = 0;
    for (const f of Array.from(list || [])) {
      if (f.type && !/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)) continue;
      tracks.push({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) }); n++;
    }
    if (n) { mode = 'files'; if (cur < 0) cur = 0; want = true; init(); applyMode(); onChange(); }
    return n;
  }
  function removeTrack(i) {
    if (!tracks[i]) return; const wasCur = i === cur; try { URL.revokeObjectURL(tracks[i].url); } catch (e) { /* ignore */ }
    tracks.splice(i, 1);
    if (!tracks.length) { cur = -1; pauseEl(); if (el) el.removeAttribute('src'); mode = 'gen'; if (want) applyMode(); }
    else { if (i < cur) cur--; else if (wasCur) { cur = Math.min(cur, tracks.length - 1); if (mode === 'files' && want) playCur(); } }
    onChange();
  }
  function setMuted(m) {
    muted = m; store.set('muted', m ? '1' : '0');
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.02);
  }
  return {
    init, play, startMusic, stopMusic, setMuted, addFiles, removeTrack, next, playIdx(i) {
      cur = i; mode = 'files'; want = true; init(); applyMode(); onChange();
    },
    setWorld(k) { if (k === worldKey) return; worldKey = k; if (ctx && want) startAmb(); },
    setMode(m) { mode = m; if (want) applyMode(); onChange(); },
    togglePlay() { if (mode === 'files' && tracks.length) { if (playing) { pauseEl(); want = false; } else { want = true; playCur(); } } else { if (musicOn) { stopMusic(); } else startMusic(); } onChange(); },
    setShuffle(b) { shuffle = b; onChange(); }, setVolume(v) { fileVol = v; if (fileBus) fileBus.gain.value = v; else if (el) el.volume = v; if (musicBus) musicBus.gain.value = 0.32 * (0.4 + v); },
    onChange(f) { onChange = f; },
    get state() { return { tracks: tracks.map((t) => t.name), cur, mode, shuffle, vol: fileVol, playing: playing || musicOn }; },
    get muted() { return muted; },
    setEnergy(e) { energy = e; },
    suspend() { if (el && playing) { try { el.pause(); } catch (e) { /* ignore */ } el._wasPlaying = true; } if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); if (el && el._wasPlaying) { el._wasPlaying = false; if (want && mode === 'files') { const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); } } },
  };
}
