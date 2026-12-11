// ---------- Audio: synthesized SFX, generative music, speech ----------
'use strict';
const Audio = (() => {
  let ctx = null, master, sfxG, musG, noiseBuf, comp;
  const settings = U.store.get('audio', { master: 0.7, sfx: 0.8, music: 0.45, voice: true, voiceVol: 1 });
  const last = {};
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.connect(ctx.destination);
    master = ctx.createGain(); master.connect(comp);
    sfxG = ctx.createGain(); sfxG.connect(master);
    musG = ctx.createGain(); musG.connect(master);
    applyVol();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    try { Music.resume(); } catch (e) { }
  }
  function applyVol() { if (!ctx) return; master.gain.value = settings.master; sfxG.gain.value = settings.sfx; musG.gain.value = settings.music; }
  function save() { U.store.set('audio', settings); applyVol(); }
  const T = () => ctx.currentTime;
  function env(g, t, a, peak, d, sus = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d); }
  function osc(type, f0, f1, dur, vol, out, t = T(), a = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    env(g, t, a, vol, dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dur + 0.05); return o;
  }
  function noise(dur, vol, out, fType = 'lowpass', f0 = 2000, f1 = 300, q = 1, t = T(), a = 0.004) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = U.rand(0.8, 1.2);
    const f = ctx.createBiquadFilter(); f.type = fType; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); env(g, t, a, vol, dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + a + 0.05);
  }
  function fm(car, mod, idx, dur, vol, out, t = T(), cEnd) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.frequency.setValueAtTime(car, t); if (cEnd) c.frequency.exponentialRampToValueAtTime(cEnd, t + dur);
    m.frequency.value = mod; mg.gain.value = idx; m.connect(mg); mg.connect(c.frequency); env(g, t, 0.005, vol, dur);
    c.connect(g); g.connect(out); c.start(t); m.start(t); c.stop(t + dur + 0.1); m.stop(t + dur + 0.1);
  }
  // spatial panner output
  function out(vol, pan) { const g = ctx.createGain(); g.gain.value = vol; let node = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = U.clamp(pan, -1, 1); g.connect(p); p.connect(sfxG); } else g.connect(sfxG); return node; }
  const R = {
    las: o => { osc('sawtooth', 1800, 300, 0.12, 0.25, o); osc('square', 900, 200, 0.08, 0.1, o); },
    hellgun: o => { osc('sawtooth', 2200, 200, 0.16, 0.3, o); noise(0.08, 0.2, o, 'highpass', 3000, 1500); },
    autocannon: o => { noise(0.25, 0.7, o, 'lowpass', 1800, 200); osc('square', 120, 40, 0.2, 0.4, o); },
    rocket: o => { noise(0.6, 0.5, o, 'bandpass', 600, 2400, 2); osc('sawtooth', 200, 600, 0.5, 0.08, o); },
    flame: o => { noise(0.45, 0.45, o, 'bandpass', 500, 900, 0.7, T(), 0.05); },
    shell: o => { noise(0.5, 0.9, o, 'lowpass', 1200, 60); osc('sine', 90, 30, 0.5, 0.8, o); },
    shuriken: o => { osc('triangle', 3200, 2400, 0.09, 0.18, o); osc('sine', 5200, 4000, 0.05, 0.08, o); },
    bow: o => { osc('sine', 600, 2400, 0.18, 0.2, o); noise(0.1, 0.15, o, 'highpass', 4000, 6000); },
    lance: o => { fm(900, 1800, 900, 0.35, 0.3, o, T(), 300); },
    psy: o => { fm(300, 90, 400, 0.5, 0.25, o, T(), 900); },
    acid: o => { noise(0.25, 0.4, o, 'bandpass', 400, 200, 4); osc('sine', 300, 90, 0.2, 0.25, o); },
    splat: o => { noise(0.18, 0.5, o, 'lowpass', 900, 120, 3); osc('sine', 180, 60, 0.15, 0.3, o); },
    zap: o => { noise(0.2, 0.5, o, 'highpass', 2000, 6000); fm(120, 60, 600, 0.2, 0.2, o); },
    fireball: o => { noise(0.4, 0.5, o, 'lowpass', 1500, 300, 1, T(), 0.03); osc('sawtooth', 110, 60, 0.35, 0.2, o); },
    firebolt: o => { noise(0.2, 0.35, o, 'bandpass', 1400, 600, 2); },
    whip: o => { noise(0.08, 0.5, o, 'highpass', 3000, 8000); osc('triangle', 1400, 300, 0.06, 0.15, o); },
    roar: o => { fm(80, 37, 160, 0.8, 0.6, o, T(), 50); noise(0.8, 0.3, o, 'lowpass', 600, 150, 2, T(), 0.1); },
    spear: o => { noise(0.15, 0.3, o, 'highpass', 1500, 400); },
    dart: o => { noise(0.07, 0.25, o, 'highpass', 5000, 7000); osc('sine', 1500, 2500, 0.05, 0.08, o); },
    sunbeam: o => { fm(600, 1200, 300, 0.5, 0.25, o, T(), 1200); osc('sine', 1800, 1800, 0.5, 0.1, o); },
    stone: o => { noise(0.3, 0.6, o, 'lowpass', 500, 80); },
    grotgun: o => { noise(0.12, 0.6, o, 'lowpass', 3000, 400, 1); osc('square', 220, 80, 0.08, 0.2, o); },
    shotgun: o => { noise(0.3, 0.9, o, 'lowpass', 4000, 200); osc('square', 90, 40, 0.15, 0.4, o); },
    junkcannon: o => { noise(0.5, 1, o, 'lowpass', 2000, 60); osc('sawtooth', 80, 25, 0.5, 0.5, o); },
    wail: o => { const t = T(); const c = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(); c.type = 'sine'; c.frequency.setValueAtTime(700, t); c.frequency.linearRampToValueAtTime(1300, t + 0.3); c.frequency.linearRampToValueAtTime(500, t + 0.9); l.frequency.value = 9; lg.gain.value = 40; l.connect(lg); lg.connect(c.frequency); env(g, t, 0.08, 0.25, 0.9); c.connect(g); g.connect(o); c.start(t); l.start(t); c.stop(t + 1.1); l.stop(t + 1.1); noise(0.9, 0.08, o, 'bandpass', 1500, 900, 6, t, 0.1); },
    soul: o => { fm(500, 7, 80, 0.35, 0.2, o, T(), 250); },
    scythe: o => { noise(0.2, 0.4, o, 'bandpass', 2500, 900, 3); fm(200, 5, 50, 0.4, 0.15, o, T(), 100); },
    plasma: o => { fm(400, 200, 800, 0.25, 0.3, o, T(), 120); noise(0.1, 0.2, o, 'highpass', 2000, 5000); },
    laser: o => { osc('sine', 2600, 1800, 0.1, 0.15, o); osc('square', 1300, 900, 0.1, 0.05, o); },
    deathray: o => { fm(150, 75, 300, 0.9, 0.4, o, T(), 70); osc('sawtooth', 600, 400, 0.9, 0.1, o); },
    blade: o => { noise(0.12, 0.4, o, 'highpass', 2500, 6000); osc('triangle', 2400, 1800, 0.08, 0.06, o); },
    claw: o => { noise(0.14, 0.45, o, 'bandpass', 1200, 500, 2); },
    smash: o => { noise(0.25, 0.8, o, 'lowpass', 800, 80); osc('sine', 100, 40, 0.2, 0.5, o); },
    explosion: o => { noise(1.0, 1.0, o, 'lowpass', 2400, 50, 1); osc('sine', 70, 25, 0.8, 0.8, o); },
    bigexplosion: o => { noise(1.8, 1.2, o, 'lowpass', 2000, 30, 1); osc('sine', 55, 18, 1.5, 1, o); noise(0.6, 0.5, o, 'highpass', 3000, 800, 1, T() + 0.05); },
    hitmetal: o => { osc('square', 1800 + Math.random() * 800, 900, 0.06, 0.08, o); },
    hitflesh: o => { noise(0.07, 0.25, o, 'lowpass', 900, 200, 2); },
    die_human: o => { const t = T(); osc('sawtooth', U.rand(180, 260), 90, 0.5, 0.12, o, t, 0.02); noise(0.3, 0.1, o, 'bandpass', 900, 500, 4, t); },
    die_elf: o => { osc('triangle', U.rand(500, 650), 250, 0.6, 0.12, o, T(), 0.02); },
    die_slime: o => { noise(0.4, 0.5, o, 'lowpass', 700, 80, 6); osc('sine', 220, 50, 0.4, 0.3, o); },
    die_demon: o => { fm(110, 55, 200, 0.7, 0.3, o, T(), 40); },
    die_reptile: o => { noise(0.5, 0.35, o, 'highpass', 2500, 900, 1, T(), 0.05); osc('sawtooth', 160, 70, 0.4, 0.1, o); },
    die_goblin: o => { osc('square', U.rand(500, 700), 200, 0.4, 0.12, o, T(), 0.01); },
    die_spirit: o => { fm(900, 6, 120, 1.0, 0.15, o, T(), 200); },
    die_alien: o => { fm(1200, 300, 900, 0.5, 0.12, o, T(), 300); },
    die_vehicle: o => { R.explosion(o); noise(1.4, 0.4, o, 'bandpass', 400, 100, 1); },
    spawn: o => { osc('triangle', 300, 600, 0.15, 0.15, o); osc('triangle', 450, 900, 0.2, 0.12, o, T() + 0.08); },
    capture: o => { [523, 659, 784].forEach((f, i) => osc('triangle', f, f, 0.35, 0.18, o, T() + i * 0.1)); },
    lost: o => { [392, 311, 233].forEach((f, i) => osc('sawtooth', f, f, 0.35, 0.1, o, T() + i * 0.12)); },
    alarm: o => { for (let i = 0; i < 3; i++) { osc('square', 880, 660, 0.18, 0.12, o, T() + i * 0.25); } },
    power: o => { fm(200, 100, 500, 1.2, 0.4, o, T(), 800); noise(1.2, 0.2, o, 'bandpass', 300, 3000, 3); },
    whistle: o => { osc('sine', 2400, 500, 1.4, 0.15, o, T(), 0.2); },
    thunder: o => { noise(2.5, 0.9, o, 'lowpass', 900, 40, 1, T(), 0.02); },
    collapse: o => { noise(2.0, 0.9, o, 'lowpass', 600, 40, 1, T(), 0.05); for (let i = 0; i < 5; i++) noise(0.3, 0.4, o, 'bandpass', U.rand(300, 1200), 200, 2, T() + i * 0.25); },
    click: o => { osc('triangle', 1200, 900, 0.05, 0.12, o); },
    hover: o => { osc('sine', 1800, 1700, 0.03, 0.04, o); },
    research: o => { [392, 523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, f, 0.3, 0.12, o, T() + i * 0.07)); },
    supply: o => { osc('triangle', 700, 1400, 0.2, 0.15, o); osc('triangle', 1050, 2100, 0.2, 0.1, o, T() + 0.1); },
    charm: o => { fm(600, 4, 120, 0.6, 0.15, o, T(), 900); },
    teleport: o => { fm(200, 400, 1200, 0.3, 0.2, o, T(), 2000); },
    // ----- melee impacts (Combat melee hit -> 'mhit_' + weapon snd) -----
    mhit_blade: o => { const f = U.rand(2400, 3200); osc('square', f, f * 0.92, 0.09, 0.07, o); osc('triangle', f * 1.47, f * 1.4, 0.16, 0.06, o); noise(0.06, 0.3, o, 'highpass', 4000, 7000); },
    mhit_claw: o => { noise(0.13, 0.4, o, 'bandpass', 2600, 700, 3); noise(0.08, 0.2, o, 'lowpass', 900, 200, 2, T() + 0.03); },
    mhit_smash: o => { osc('sine', 120, 40, 0.18, 0.55, o); noise(0.16, 0.6, o, 'lowpass', 700, 90, 1); },
    mhit_splat: o => { noise(0.14, 0.45, o, 'bandpass', 600, 180, 5); osc('sine', 240, 80, 0.12, 0.25, o); },
    mhit_whip: o => { noise(0.05, 0.6, o, 'highpass', 5000, 9000); osc('triangle', 2600, 600, 0.04, 0.12, o); },
    mhit_scythe: o => { noise(0.18, 0.35, o, 'bandpass', 3200, 900, 4); osc('sine', 160, 70, 0.14, 0.3, o, T() + 0.06); },
    grenade: o => { const t = T(); [0, 0.11, 0.18].forEach((d, i) => osc('triangle', 2100 - i * 260, 1500, 0.035, 0.09 - i * 0.02, o, t + d)); noise(0.9, 1, o, 'lowpass', 2600, 50, 1, t + 0.3); osc('sine', 80, 26, 0.6, 0.7, o, t + 0.3); noise(0.3, 0.3, o, 'highpass', 3000, 900, 1, t + 0.32); },
    // ----- movement (Audio.ambient picks these for moving squads near the listener) -----
    mv_march: o => { const t = T(); for (let i = 0; i < 4; i++) { const d = i * 0.12 + Math.random() * 0.03; noise(0.05, 0.16, o, 'lowpass', 520, 140, 1, t + d); if (i % 2) noise(0.03, 0.03, o, 'highpass', 5000, 6000, 1, t + d + 0.01); } },
    mv_patter: o => { const t = T(); for (let i = 0; i < 6; i++) noise(0.03, 0.09, o, 'bandpass', U.rand(900, 1500), 500, 1.5, t + i * 0.055 + Math.random() * 0.02); },
    mv_squelch: o => { const t = T(); noise(0.22, 0.22, o, 'bandpass', 280, 900, 7, t, 0.03); osc('sine', 140, 260, 0.14, 0.12, o, t + 0.04, 0.02); osc('sine', 330, 180, 0.08, 0.06, o, t + 0.2); },
    mv_stomp: o => { const t = T(); osc('sine', 68, 28, 0.32, 0.6, o, t); noise(0.25, 0.4, o, 'lowpass', 380, 50, 1, t); noise(0.15, 0.06, o, 'bandpass', 1500, 700, 2, t + 0.08); },
    mv_engine: o => { const t = T(), f = U.rand(44, 52); const s = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f, t); s.frequency.linearRampToValueAtTime(f * 1.06, t + 0.4); fl.type = 'lowpass'; fl.frequency.value = 260; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.15); g.gain.linearRampToValueAtTime(0.0001, t + 0.7); s.connect(fl); fl.connect(g); g.connect(o); s.start(t); s.stop(t + 0.75); noise(0.6, 0.12, o, 'lowpass', 300, 160, 1, t, 0.15); noise(0.1, 0.05, o, 'bandpass', 2400, 1800, 6, t + 0.3); },
    mv_rotor: o => { const t = T(); for (let i = 0; i < 4; i++) noise(0.07, 0.22, o, 'lowpass', 520, 160, 2, t + i * 0.095); osc('sine', 1650, 1700, 0.38, 0.015, o, t, 0.08); },
    mv_hover: o => { const t = T(); const s = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(); s.type = 'triangle'; s.frequency.value = U.rand(105, 115); l.frequency.value = 6; lg.gain.value = 5; l.connect(lg); lg.connect(s.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.2); g.gain.linearRampToValueAtTime(0.0001, t + 0.8); s.connect(g); g.connect(o); s.start(t); l.start(t); s.stop(t + 0.85); l.stop(t + 0.85); osc('sine', 880, 900, 0.6, 0.012, o, t, 0.2); },
    mv_drone: o => { const t = T(); osc('sine', 620, 640, 0.45, 0.03, o, t, 0.1); osc('sine', 626, 646, 0.45, 0.03, o, t, 0.1); },
    mv_float: o => { const t = T(); for (let i = 0; i < 3; i++) osc('sine', U.rand(300, 500), U.rand(700, 1000), 0.07, 0.05, o, t + i * 0.13 + Math.random() * 0.05); },
    mv_ghost: o => { const t = T(); noise(1.0, 0.1, o, 'bandpass', U.rand(600, 900), U.rand(1200, 1800), 9, t, 0.35); osc('sine', U.rand(380, 420), U.rand(300, 340), 0.9, 0.012, o, t, 0.3); },
    mv_wings: o => { const t = T(); for (let i = 0; i < 2; i++) noise(0.13, 0.22, o, 'lowpass', 900, 160, 1.5, t + i * 0.19, 0.03); },
  };
  let listener = { x: 0, y: 0, w: 1200, zoom: 1 };
  function setListener(x, y, w, zoom) { listener.x = x; listener.y = y; listener.w = w; listener.zoom = zoom; }
  // play(name, worldX, worldY, vol)
  function play(name, x, y, vol = 1) {
    if (!ctx || !R[name]) return;
    const now = performance.now(); const key = name;
    if (last[key] && now - last[key] < 45) return; last[key] = now;
    let v = vol, pan = 0;
    if (x !== undefined) {
      const dx = x - listener.x, dy = y - listener.y; const d = Math.hypot(dx, dy * 1.4);
      const hear = listener.w * 0.9 / listener.zoom + 300;
      v *= U.clamp(1 - d / hear, 0, 1) ** 1.6; if (v < 0.03) return;
      pan = dx / (listener.w / listener.zoom * 0.6);
    }
    try { R[name](out(v, pan)); } catch (e) { }
  }
  // ---------- movement ambience: footsteps / engines / wings for moving squads near the listener ----------
  const MOVE = { march: [0.5, 0.55], patter: [0.36, 0.5], squelch: [0.5, 0.6], stomp: [0.8, 0.9], engine: [0.5, 0.75], rotor: [0.38, 0.7], hover: [0.62, 0.7], drone: [0.55, 0.5], float: [0.7, 0.5], ghost: [1.3, 0.6], wings: [0.42, 0.6] };
  function moveKind(d) {
    const k = d.art && d.art.kind;
    if (d.fly) return k === 'gunship' ? 'rotor' : k === 'skimmer' || k === 'saucer' ? 'hover' : k === 'drone' ? 'drone' : k === 'jelly' ? 'float' : d.faction === 'spirit' ? 'ghost' : 'wings';
    if (d.vehicle) return 'engine';
    if (d.faction === 'slime') return 'squelch';
    if (d.walker || d.size >= 18) return 'stomp';
    if (d.faction === 'spirit') return 'ghost';
    return d.size <= 5 ? 'patter' : 'march';
  }
  const mvNext = new WeakMap(); let ambT = 0;
  function ambient(g, dt) {
    if (!ctx || !g || !g.squads) return; ambT -= dt; if (ambT > 0) return; ambT = 0.2;
    const hear = listener.w * 0.55 + 200, now = T(), c = [];
    for (const sq of g.squads) {
      if (!sq.alive) continue; let mv = 0, L = null; for (const u of sq.units) if (u.alive && u.moving) { mv++; L = L || u; } if (!mv) continue;
      const d = Math.hypot(L.x - listener.x, (L.y - listener.y) * 1.4); if (d < hear) c.push([d, sq, L, mv]);
    }
    c.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(4, c.length); i++) {
      const [, sq, L, mv] = c[i]; if ((mvNext.get(sq) || 0) > now) continue; const k = moveKind(sq.def), M = MOVE[k];
      mvNext.set(sq, now + M[0] * U.rand(0.85, 1.2)); play('mv_' + k, L.x, L.y, M[1] * Math.min(1, 0.45 + mv * 0.1));
    }
  }
  // ---------- Music: streamed per-faction score (assets/music/*.ogg, made with ACE-Step 1.5) with a layered
  // generative fallback (bass + pad + motif + arp + drums) used when a track can't be fetched or decoded ----------
  const Music = (() => {
    const SC = { minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harm: [0, 2, 3, 5, 7, 8, 11], whole: [0, 2, 4, 6, 8, 10], penta: [0, 2, 4, 7, 9], mpenta: [0, 3, 5, 7, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10] };
    // voice presets: w = osc types, det = detune cents spread, cut/cut2 = filter sweep, a = attack, pad = sustained envelope, vib = [rate, cents]
    const V = {
      brass: { w: ['sawtooth', 'sawtooth'], det: 10, cut: 500, cut2: 1800, ct: 0.15, a: 0.05, pad: 1 },
      strings: { w: ['sawtooth', 'sawtooth', 'sawtooth'], det: 14, cut: 1400, a: 0.5, pad: 1, rel: 0.8 },
      saw: { w: ['sawtooth'], cut: 900, q: 1 },
      bassSaw: { w: ['sawtooth', 'square'], det: 6, cut: 700, cut2: 180, ct: 0.25 },
      harp: { w: ['triangle'], cut: 3000, cut2: 900, ct: 0.4 },
      glass: { w: ['sine', 'sine'], mul: [1, 2.005], a: 0.7, pad: 1, rel: 1.2 },
      flute: { w: ['sine', 'triangle'], mul: [1, 1], a: 0.08, pad: 1, vib: [5, 14] },
      acid: { w: ['sawtooth'], cut: 1900, cut2: 140, ct: 0.18, q: 11 },
      wobble: { w: ['triangle', 'triangle'], det: 25, a: 0.4, pad: 1, vib: [0.7, 40] },
      blip: { w: ['sine'], from: 2, glide: 0.06 },
      organ: { w: ['square', 'sawtooth'], det: 18, cut: 1100, a: 0.25, pad: 1, rel: 0.6 },
      hellBass: { w: ['sawtooth', 'sawtooth'], mul: [1, 0.5], det: 12, cut: 380, q: 3 },
      wail: { w: ['sawtooth'], cut: 1300, q: 4, a: 0.12, pad: 1, vib: [6, 30] },
      marimba: { w: ['sine', 'sine'], mul: [1, 4.01], cut: 2400, cut2: 600, ct: 0.15 },
      panflute: { w: ['sine', 'triangle'], mul: [1, 2], a: 0.04, pad: 1, vib: [4.5, 10] },
      drone: { w: ['sawtooth', 'sawtooth'], det: 9, cut: 320, a: 1.2, pad: 1, rel: 1.5 },
      tuba: { w: ['square'], cut: 520, cut2: 260, ct: 0.15, a: 0.02 },
      stab: { w: ['square', 'sawtooth'], det: 12, cut: 1600, cut2: 500, ct: 0.12 },
      kazoo: { w: ['sawtooth'], cut: 1500, q: 6, ft: 'bandpass', a: 0.02, pad: 1, vib: [11, 25] },
      choir: { w: ['sawtooth', 'sawtooth', 'triangle'], det: 16, cut: 900, q: 5, ft: 'bandpass', a: 1.0, pad: 1, rel: 1.4, vib: [4.8, 9] },
      theremin: { w: ['sine'], a: 0.25, pad: 1, vib: [5.5, 35], from: 0.96, glide: 0.25 },
      sub: { w: ['sine'], a: 0.05, pad: 1 },
      pulse: { w: ['square'], cut: 900, cut2: 300, ct: 0.08 },
      fmpad: { w: ['sine', 'sine', 'triangle'], mul: [1, 1.5, 3.01], a: 0.6, pad: 1, rel: 1, vib: [0.3, 12] },
      arpSq: { w: ['square'], cut: 2600, cut2: 700, ct: 0.1 },
      bleep: { w: ['sine', 'square'], mul: [1, 2], cut: 3000 }
    };
    // drum rows: [instrument, 16- or 32-step pattern (x full, o mid, g ghost), min intensity, volume]
    const STY = {
      menu: { bpm: 68, root: 45, scale: 'minor', prog: [0, 5, 2, 6], fixedI: 0.4,
        bass: { pat: 'x...............', len: 14, v: V.drone, vol: 0.05, oct: -12 }, pad: { v: V.strings, vol: 0.022, oct: 12 },
        lead: { v: V.brass, vol: 0.03, oct: 12, minI: 0.2, motif: [[0, 4, 6], [6, 3, 2], [8, 2, 8], [16, 0, 4], [20, 2, 4], [24, 4, 4], [28, 7, 4]] },
        arp: { v: V.harp, vol: 0.018, oct: 12, rate: 4, seq: [0, 2, 4, 7], minI: 0.35 },
        drums: [['taiko', 'x...............x.....x.........', 0, 0.8], ['tom', '..............go', 0.3, 0.4], ['crash', 'x' + '.'.repeat(63), 0.3, 0.25]] },
      human: { bpm: 84, root: 45, scale: 'minor', prog: [0, 5, 6, 4],
        bass: { pat: 'x.x.x.x.x.x.x.xx', len: 1.6, v: V.bassSaw, vol: 0.05, oct: -12 }, pad: { v: V.brass, vol: 0.02, oct: 0, extra: [7] },
        lead: { v: V.brass, vol: 0.032, oct: 12, minI: 0.3, motif: [[0, 0, 3], [3, 0, 1], [4, 4, 4], [8, 3, 2], [10, 2, 2], [12, 4, 4], [16, 7, 6], [22, 6, 2], [24, 4, 8]], answer: -2 },
        drums: [['kick', 'x.......x.......', 0, 0.9], ['snare', '....x.......x...', 0.25, 0.6], ['snare', 'g.gg..g.g.gg.gxg', 0.5, 0.35], ['hat', '..x...x...x...x.', 0.4, 0.5], ['crash', 'x' + '.'.repeat(63), 0.6, 0.3]] },
      elf: { bpm: 72, root: 50, scale: 'lydian', prog: [0, 4, 1, 5],
        bass: { pat: 'x.......x.......', len: 7, v: V.sub, vol: 0.06, oct: -12 }, pad: { v: V.glass, vol: 0.02, oct: 12 },
        arp: { v: V.harp, vol: 0.03, oct: 12, rate: 2, seq: [0, 2, 4, 7, 9, 7, 4, 2], minI: 0 },
        lead: { v: V.flute, vol: 0.026, oct: 24, minI: 0.25, motif: [[0, 4, 6], [6, 6, 2], [8, 7, 8], [18, 9, 2], [20, 7, 2], [22, 6, 2], [24, 4, 8]], answer: 1 },
        drums: [['frame', 'x.........x.....', 0.15, 0.5], ['shaker', '..g...g...g...gg', 0.4, 0.35], ['bell', '............x...', 0.6, 0.2]] },
      slime: { bpm: 96, root: 38, scale: 'whole', prog: [0, 1, 0, 4],
        bass: { pat: 'x..x.x..x..x..x.', len: 1.5, v: V.acid, vol: 0.055, oct: 0, glide: 1 }, pad: { v: V.wobble, vol: 0.016, oct: 12 },
        lead: { v: V.blip, vol: 0.04, oct: 24, minI: 0.3, motif: [[0, 0, 1], [3, 2, 1], [6, 4, 2], [10, 1, 1], [12, 3, 1], [16, 5, 1], [19, 4, 1], [22, 2, 2], [26, 0, 1], [28, 1, 2]], answer: 3 },
        drums: [['bloop', 'x.....x...x.....', 0, 0.9], ['squelch', '....x.......x..g', 0.3, 0.55], ['drip', '..x..x..g.x..x.g', 0.5, 0.4]] },
      demon: { bpm: 92, root: 40, scale: 'phryg', prog: [0, 1, 0, 6],
        bass: { pat: 'x...x.x.x...x.xx', len: 1.3, v: V.hellBass, vol: 0.045, oct: -12 }, pad: { v: V.organ, vol: 0.018, oct: 0, extra: [1], semi: [6] },
        lead: { v: V.wail, vol: 0.026, oct: 12, minI: 0.35, motif: [[0, 4, 6], [6, 5, 2], [8, 4, 4], [12, 1, 4], [16, 0, 8], [26, 1, 2], [28, -1, 4]], answer: 0 },
        drums: [['taiko', 'x..x..x.x..x..x.', 0, 1], ['kick', 'x.x.x.x.x.x.x.x.', 0.65, 0.6], ['anvil', '....x.......x...', 0.35, 0.4], ['crash', 'x' + '.'.repeat(31), 0.55, 0.3]] },
      reptile: { bpm: 100, root: 43, scale: 'penta', prog: [0, 3, 2, 0],
        bass: { pat: 'x..x..x...x.x...', len: 1.2, v: V.marimba, vol: 0.06, oct: 0 }, pad: { v: V.drone, vol: 0.018, oct: -12, extra: [] },
        lead: { v: V.panflute, vol: 0.03, oct: 24, minI: 0.25, motif: [[0, 2, 2], [2, 3, 2], [4, 4, 4], [8, 3, 2], [10, 2, 2], [12, 0, 4], [16, 4, 3], [19, 5, 1], [20, 4, 4], [24, 2, 8]], answer: -1 },
        drums: [['tomlo', 'x.....x...x.....', 0, 0.8], ['tom', '...x.....x....x.', 0.2, 0.55], ['tomhi', '.x...x.x...x.x.x', 0.45, 0.4], ['shaker', 'gogogogogogogogo', 0.35, 0.3], ['click', 'x..x..x...x..x..', 0.6, 0.3]] },
      goblin: { bpm: 112, root: 47, scale: 'dorian', prog: [0, 3, 0, 4],
        bass: { pat: 'x...x...x...x...', len: 2, v: V.tuba, vol: 0.06, oct: -12, alt: [0, 4] }, pad: { v: V.stab, vol: 0.02, oct: 12, pat: '..x...x...x...x.' },
        lead: { v: V.kazoo, vol: 0.026, oct: 12, minI: 0.25, motif: [[0, 0, 1], [2, 2, 1], [4, 4, 2], [6, 2, 1], [8, 4, 1], [10, 5, 1], [12, 7, 3], [16, 6, 1], [18, 4, 1], [20, 2, 2], [24, 0, 1], [26, 1, 1], [28, 2, 3]], answer: 3 },
        drums: [['kick', 'x...x...x...x...', 0, 0.8], ['snare', '....x.......x...', 0.2, 0.55], ['metal', '..x...x...x..xx.', 0.45, 0.35], ['cowbell', 'x.....x.x.....x.', 0.65, 0.25]] },
      spirit: { bpm: 60, root: 42, scale: 'harm', prog: [0, 5, 3, 4],
        bass: { pat: 'x...............', len: 15, v: V.sub, vol: 0.06, oct: -12 }, pad: { v: V.choir, vol: 0.02, oct: 12, extra: [7] },
        lead: { v: V.theremin, vol: 0.022, oct: 24, minI: 0.2, motif: [[0, 4, 8], [8, 6, 4], [12, 5, 4], [16, 4, 12], [28, 2, 4]], answer: -3 },
        arp: { v: V.glass, vol: 0.012, oct: 24, rate: 8, seq: [0, 4, 2, 6], minI: 0.5 },
        drums: [['heart', 'x..x............', 0, 0.8], ['gong', 'x' + '.'.repeat(63), 0, 0.35], ['tomlo', '........x.x.x.xx', 0.6, 0.45], ['bell', '........x.......', 0.35, 0.18]] },
      alien: { bpm: 120, root: 48, scale: 'whole', prog: [0, 2, 4, 1],
        bass: { pat: 'xoxoxoxoxoxoxoxo', len: 0.8, v: V.pulse, vol: 0.04, oct: -12 }, pad: { v: V.fmpad, vol: 0.016, oct: 0 },
        arp: { v: V.arpSq, vol: 0.016, oct: 12, rate: 1, seq: [0, 2, 4, 6, 4, 2, 0, -2], minI: 0.15 },
        lead: { v: V.bleep, vol: 0.02, oct: 24, minI: 0.45, motif: [[0, 0, 1], [1, 3, 1], [4, 5, 2], [8, 2, 1], [9, 4, 1], [12, 6, 4], [20, 1, 1], [22, 3, 1], [24, 5, 4]], answer: 2 },
        drums: [['ekick', 'x.....x...x.....', 0, 0.9], ['zap', '....x.......x...', 0.3, 0.45], ['click', 'xxxxxxxxxxxxxxxx', 0.45, 0.2], ['drip', '..x.....x.x...x.', 0.6, 0.3]] }
    };
    let S = null, timer = null, step = 0, nextT = 0, intensity = 0.2, floor = 0, bus = null, tone = null, want = null, bassPrev = 0, altI = 0;
    const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
    function deg(d) { const sc = SC[S.scale] || SC.minor, n = sc.length; return S.root + sc[((d % n) + n) % n] + 12 * Math.floor(d / n); }
    // procedural fallback score
    function pStart(m) {
      if (!ctx || !m) return; pStop();
      const st = STY[m.style] || STY[m.key] || STY.human; S = Object.assign({}, st); if (m.root) S.root = m.root; if (m.scale && SC[m.scale]) S.scale = m.scale; if (m.bpm) S.bpm = m.bpm;
      step = 0; floor = 0; nextT = T() + 0.15;
      bus = ctx.createGain(); bus.gain.setValueAtTime(0.0001, T()); bus.gain.linearRampToValueAtTime(1, T() + 2.5); bus.connect(musG);
      tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2200; tone.connect(bus);
      timer = setInterval(tick, 50);
    }
    function pStop() { if (timer) clearInterval(timer); timer = null; if (bus) { const b = bus; try { b.gain.cancelScheduledValues(T()); b.gain.setValueAtTime(b.gain.value, T()); b.gain.linearRampToValueAtTime(0.0001, T() + 1.2); } catch (e) { } setTimeout(() => { try { b.disconnect(); } catch (e) { } }, 1500); } bus = tone = null; S = null; }
    // one synth note into the music bus
    function vn(t, f, dur, vol, o) {
      const g = ctx.createGain(), a = Math.min(o.a || 0.006, dur * 0.5), end = t + dur;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
      if (o.pad) { g.gain.setValueAtTime(vol, Math.max(t + a, end - Math.min(o.rel || dur * 0.4, dur * 0.6))); g.gain.linearRampToValueAtTime(0.0001, end); } else g.gain.exponentialRampToValueAtTime(0.0001, end);
      let dst = g; if (o.cut) { const fl = ctx.createBiquadFilter(); fl.type = o.ft || 'lowpass'; fl.Q.value = o.q || 0.7; fl.frequency.setValueAtTime(o.ft === 'bandpass' ? Math.max(o.cut, f * 2) : o.cut, t); if (o.cut2) fl.frequency.exponentialRampToValueAtTime(o.cut2, t + Math.min(dur, o.ct || dur)); fl.connect(g); dst = fl; }
      const ws = o.w || ['sawtooth'], os = [];
      ws.forEach((w, i) => { const s = ctx.createOscillator(); s.type = w; const ff = f * (o.mul ? o.mul[i] || 1 : 1); if (o.from) { s.frequency.setValueAtTime(ff * o.from, t); s.frequency.exponentialRampToValueAtTime(ff, t + (o.glide || 0.06)); } else s.frequency.setValueAtTime(ff, t); s.detune.value = (i - (ws.length - 1) / 2) * (o.det || 0); s.connect(dst); os.push(s); });
      if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); for (const s of os) lg.connect(s.detune); l.start(t); l.stop(end + 0.05); }
      g.connect(tone); for (const s of os) { s.start(t); s.stop(end + 0.05); }
    }
    function dr(n, t, v) {
      const o = tone; switch (n) {
        case 'kick': osc('sine', 120, 40, 0.28, v * 0.5, o, t); break;
        case 'ekick': osc('sine', 160, 35, 0.22, v * 0.5, o, t); osc('square', 900, 200, 0.012, v * 0.05, o, t); break;
        case 'taiko': osc('sine', 85, 42, 0.5, v * 0.55, o, t); noise(0.18, v * 0.18, o, 'lowpass', 500, 90, 1, t); break;
        case 'snare': noise(0.13, v * 0.22, o, 'bandpass', 2200, 1200, 0.8, t); osc('triangle', 210, 160, 0.06, v * 0.12, o, t); break;
        case 'hat': noise(0.035, v * 0.09, o, 'highpass', 7000, 9000, 1, t); break;
        case 'shaker': noise(0.06, v * 0.08, o, 'highpass', 5000, 6000, 1, t, 0.015); break;
        case 'click': osc('square', 3200, 2800, 0.012, v * 0.04, o, t); break;
        case 'crash': noise(1.2, v * 0.12, o, 'highpass', 5000, 3000, 0.7, t); break;
        case 'tomlo': osc('sine', 110, 70, 0.3, v * 0.4, o, t); noise(0.05, v * 0.08, o, 'lowpass', 900, 300, 1, t); break;
        case 'tom': osc('sine', 170, 110, 0.22, v * 0.35, o, t); noise(0.04, v * 0.06, o, 'lowpass', 1200, 400, 1, t); break;
        case 'tomhi': osc('sine', 260, 180, 0.15, v * 0.28, o, t); break;
        case 'frame': osc('sine', 140, 90, 0.35, v * 0.3, o, t); noise(0.08, v * 0.06, o, 'bandpass', 1400, 700, 1, t); break;
        case 'bell': fm(mtof(S.root + 36), mtof(S.root + 36) * 3.5, 400, 1.6, v * 0.12, o, t); break;
        case 'gong': fm(mtof(S.root), mtof(S.root) * 1.41, 120, 3.5, v * 0.25, o, t); noise(2.5, v * 0.04, o, 'bandpass', 600, 300, 3, t, 0.1); break;
        case 'heart': osc('sine', 70, 40, 0.22, v * 0.45, o, t); break;
        case 'anvil': osc('square', 1500, 1450, 0.12, v * 0.05, o, t); osc('square', 2230, 2200, 0.1, v * 0.04, o, t); noise(0.05, v * 0.1, o, 'highpass', 3000, 5000, 1, t); break;
        case 'metal': osc('square', U.rand(1700, 2100), 1500, 0.06, v * 0.04, o, t); noise(0.04, v * 0.08, o, 'bandpass', 3500, 2500, 3, t); break;
        case 'cowbell': osc('square', 800, 790, 0.12, v * 0.04, o, t); osc('square', 540, 535, 0.12, v * 0.04, o, t); break;
        case 'bloop': osc('sine', 220, 45, 0.2, v * 0.5, o, t); break;
        case 'squelch': noise(0.14, v * 0.25, o, 'bandpass', 400, 1300, 8, t); osc('sine', 300, 120, 0.08, v * 0.12, o, t); break;
        case 'drip': osc('sine', U.rand(1100, 1500), 2400, 0.05, v * 0.08, o, t); break;
        case 'zap': fm(300, 150, 900, 0.12, v * 0.1, o, t, 80); noise(0.08, v * 0.12, o, 'highpass', 3000, 6000, 1, t); break;
      }
    }
    function tick() {
      if (!S || !ctx || !tone) return;
      const sp = 60 / S.bpm / 4, I = S.fixedI !== undefined ? S.fixedI : Math.max(intensity, floor);
      try { tone.frequency.setTargetAtTime(900 + I * 5200, T(), 0.5); } catch (e) { }
      while (nextT < T() + 0.22) {
        const t = nextT, s = step % 64, bar = Math.floor(s / 16), b16 = s % 16, ch = S.prog[bar % S.prog.length], phrase = Math.floor(step / 64);
        // pad: sustained chord per bar, or rhythmic stabs
        const P = S.pad; if (P) { const notes = [0, 2, 4].concat(P.extra || []);
          if (P.pat) { if (P.pat[b16] !== '.' && I > 0.15) for (const n of notes) vn(t, mtof(deg(ch + n) + P.oct), sp * 1.6, P.vol, P.v); }
          else if (b16 === 0) { for (const n of notes) vn(t, mtof(deg(ch + n) + P.oct), sp * 16.5, P.vol * (0.8 + I * 0.4), P.v); for (const n of P.semi || []) if (I > 0.4) vn(t, mtof(deg(ch) + P.oct + n), sp * 16.5, P.vol * 0.6, P.v); } }
        // bass
        const B = S.bass; if (B && B.pat[b16] !== '.' && (I > 0.12 || b16 % 8 === 0)) {
          let d = ch; if (B.alt) d += B.alt[altI++ % B.alt.length]; const f = mtof(deg(d) + B.oct); const o = B.glide && bassPrev ? Object.assign({}, B.v, { from: bassPrev / f, glide: 0.05 }) : B.v;
          vn(t, f, sp * B.len, B.vol * (B.pat[b16] === 'o' ? 0.6 : 1) * (0.75 + I * 0.4), o); bassPrev = f; }
        // arpeggio
        const A = S.arp; if (A && I >= A.minI && s % A.rate === 0) { const k = Math.floor(s / A.rate) % A.seq.length; vn(t, mtof(deg(ch + A.seq[k]) + A.oct), sp * A.rate * 1.8, A.vol * (0.6 + I * 0.6), A.v); }
        // lead motif (2 bars), answered a few degrees off in the second half of the phrase; rests on calm odd phrases
        const L = S.lead; if (L && I >= L.minI && !(I < 0.5 && phrase % 2)) { const half = s >= 32, ms = s % 32; for (const [at, dg, len] of L.motif) if (at === ms) vn(t, mtof(deg(dg + (half ? L.answer || 0 : 0)) + L.oct), sp * len, L.vol * (0.7 + I * 0.5), L.v); }
        // percussion
        for (const [n, pat, minI, vol] of S.drums || []) { if (I < minI) continue; const c = pat[step % pat.length]; if (c !== '.') dr(n, t, vol * (c === 'x' ? 1 : c === 'o' ? 0.6 : 0.3) * (0.7 + I * 0.4)); }
        step++; nextT += sp;
      }
    }
    // ---- streamed tracks ----
    // One looping AudioBufferSource per track -> its own fade gain -> shared lowpass (opens with intensity) -> level gain -> music bus.
    const DIR = 'assets/music/', KEEP = new Set(['menu', 'victory', 'defeat']);
    const cache = new Map(); // name -> Promise<AudioBuffer|null>
    let lp = null, lvl = null, cur = null, token = 0, shaped = -1;
    function trackName(m) { return m.track || (STY[m.style] ? m.style : m.key) || 'human'; }
    function load(name) {
      if (!ctx) return Promise.resolve(null);
      if (!cache.has(name)) cache.set(name, fetch(DIR + name + '.ogg').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(ab => new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }))
        .catch(e => { console.warn('[music] ' + name + ' unavailable, using generative fallback', e && e.message || e); return null; }));
      return cache.get(name);
    }
    function chain() {
      if (lp) return; lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 18000;
      lvl = ctx.createGain(); lvl.gain.value = 1; lp.connect(lvl); lvl.connect(musG);
    }
    // intensity -> brightness + level: calm moments are darker and a little quieter, big fights open fully
    function shape(force) {
      if (!lp) return; const I = cur && cur.fixed !== undefined ? cur.fixed : Math.max(intensity, floor);
      if (!force && Math.abs(I - shaped) < 0.01) return; shaped = I;
      try { lp.frequency.setTargetAtTime(1100 * Math.pow(17, I), T(), 0.6); lvl.gain.setTargetAtTime(0.72 + 0.28 * I, T(), 0.6); } catch (e) { }
    }
    function fadeOut(c, sec) {
      if (!c) return; try { c.g.gain.cancelScheduledValues(T()); c.g.gain.setValueAtTime(c.g.gain.value, T()); c.g.gain.linearRampToValueAtTime(0.0001, T() + sec); c.src.stop(T() + sec + 0.05); } catch (e) { }
      setTimeout(() => { try { c.g.disconnect(); } catch (e) { } }, sec * 1000 + 300);
    }
    function sStop(sec = 1.2) { const c = cur; cur = null; fadeOut(c, sec); }
    function playLoop(name, buf, m) {
      chain(); const fade = cur || timer ? 3 : 2.5; sStop(fade); pStop();
      const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.loop = true;
      g.gain.setValueAtTime(0.0001, T()); g.gain.linearRampToValueAtTime(1, T() + fade); src.connect(g); g.connect(lp); src.start(T() + 0.05);
      cur = { name, src, g, fixed: m.style === 'menu' || m.fixedI !== undefined ? (m.fixedI !== undefined ? m.fixedI : 1) : undefined };
      for (const k of cache.keys()) if (k !== name && !KEEP.has(k)) cache.delete(k); // keep decoded memory bounded
      shape(true);
    }
    function playOnce(buf) {
      const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = 1; src.connect(g); g.connect(musG); src.start(T() + 0.05);
      src.onended = () => { try { g.disconnect(); } catch (e) { } };
    }
    function start(m) {
      want = m; if (!ctx || !m) return; const name = trackName(m), my = ++token;
      if (cur && cur.name === name) return;
      load(name).then(buf => {
        if (my !== token || want !== m) return;
        if (buf) playLoop(name, buf, m); else { sStop(1.5); pStart(m); }
        if (name !== 'menu') { load('victory'); load('defeat'); }
      });
    }
    function stop() { token++; sStop(1.2); pStop(); }
    function resume() { if (want && !timer && !cur) start(want); }
    function setIntensity(v) { intensity = U.lerp(intensity, U.clamp(v, 0, 1), 0.08); shape(); }
    function cue(c) { if (c === 'boss' || c === 'battle') floor = c === 'boss' ? 0.85 : 0.6; else if (c === 'calm') floor = 0; else if (c === 'victory' || c === 'defeat') stinger(c === 'victory'); shape(); }
    // short end-of-battle fanfare / lament
    function stinger(win) {
      if (!ctx) return; const name = win ? 'victory' : 'defeat';
      load(name).then(buf => { if (buf) playOnce(buf); else pStinger(win); });
    }
    function pStinger(win) {
      if (!ctx) return; const t = T() + 0.1, g = ctx.createGain(); g.gain.value = 1; g.connect(musG); const r = 57, seq = win ? [0, 4, 7, 12] : [0, 3, 6, -1];
      seq.forEach((n, i) => { const o = ctx.createOscillator(), e = ctx.createGain(), fl = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = mtof(r + n); fl.type = 'lowpass'; fl.frequency.value = 1600; e.gain.setValueAtTime(0.0001, t + i * 0.22); e.gain.linearRampToValueAtTime(0.06, t + i * 0.22 + 0.05); e.gain.linearRampToValueAtTime(0.0001, t + 2.6); o.connect(fl); fl.connect(e); e.connect(g); o.start(t + i * 0.22); o.stop(t + 2.7); });
      osc('sine', 90, 40, 0.8, 0.4, g, t);
    }
    return { start, stop, resume, setIntensity, cue, stinger, styles: STY, get playing() { return !!timer || !!cur; }, get track() { return cur ? cur.name : timer ? 'procedural' : null; } };
  })();
  // ---------- Voice ----------
  const Voice = (() => {
    let voices = [], speaking = false, queue = [], cur = null;
    const synth = window.speechSynthesis;
    function load() { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } }
    if (synth) { load(); synth.onvoiceschanged = load; }
    function pickVoice(pref) {
      if (!voices.length) load();
      const en = voices.filter(v => /^en/i.test(v.lang)); const pool = en.length ? en : voices;
      if (!pool.length) return null;
      const fem = pool.filter(v => /female|zira|susan|samantha|victoria|karen|moira|tessa|fiona|libby|sonia|hazel|aria|jenny|google uk english female/i.test(v.name));
      const mal = pool.filter(v => /male|david|mark|daniel|alex|fred|george|ryan|guy|google uk english male/i.test(v.name) && !/female/i.test(v.name));
      if (pref === 'f' && fem.length) return fem[0];
      if (pref === 'm' && mal.length) return mal[0];
      return pool[0];
    }
    // pre-rendered voice files (see js/vo_manifest.js and tools/vo/README.md); browser speech is only the fallback
    const bufs = {}, VODIR = 'assets/vo/';
    function voFile(text, vc) { const M = window.VO_MANIFEST; return M && vc && vc.key ? M[vc.key + '|' + text] || null : null; }
    function voLoad(f) { if (!bufs[f]) bufs[f] = fetch(VODIR + f).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).catch(() => null); return bufs[f]; }
    let vsrc = null;
    function playFile(f, prio, onStart, fin, tok) {
      voLoad(f).then(buf => { if (!buf || curTok !== tok) { if (!buf) fin(true); return; } const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = settings.voiceVol * 1.25; s.connect(g); g.connect(master); vsrc = s;
        if (prio >= 1 && musG) { const t = ctx.currentTime; musG.gain.cancelScheduledValues(t); musG.gain.setTargetAtTime(settings.music * 0.45, t, 0.08); musG.gain.setTargetAtTime(settings.music, t + buf.duration, 0.4); }
        s.onended = () => { if (vsrc === s) vsrc = null; fin(); }; onStart && onStart(); s.start(); });
    }
    let curTok = null;
    // speak(text, voiceCfg, cbStart, cbEnd, priority)
    function say(text, vc, onStart, onEnd, prio = 1) {
      const vf = ctx && settings.voice ? voFile(text, vc) : null;
      if (vf) {
        if (speaking && prio <= (cur ? cur.prio : 0)) { if (queue.length < 2) queue.push([text, vc, onStart, onEnd, prio]); return; }
        if (speaking) { stopCur(); if (cur && cur.onEnd) cur.onEnd(); }
        const tok = cur = curTok = { prio, onEnd }; speaking = true; let ended = false;
        const fin = (failed) => { if (ended) return; ended = true; if (cur === tok) { speaking = false; cur = null; } if (failed && synth) { say2(text, vc, onStart, onEnd, prio); return; } onEnd && onEnd(); const n = queue.shift(); if (n) setTimeout(() => say(...n), 200); };
        setTimeout(() => fin(), 9000); playFile(vf, prio, onStart, fin, tok); return;
      }
      say2(text, vc, onStart, onEnd, prio);
    }
    function stopCur() { if (vsrc) { try { vsrc.onended = null; vsrc.stop(); } catch (e) { } vsrc = null; } try { synth && synth.cancel(); } catch (e) { } }
    function say2(text, vc, onStart, onEnd, prio = 1) {
      if (!settings.voice || !synth) { onStart && onStart(); setTimeout(() => onEnd && onEnd(), 900 + text.length * 55); return; }
      if (speaking && prio <= (cur ? cur.prio : 0)) { if (queue.length < 2) queue.push([text, vc, onStart, onEnd, prio]); return; }
      if (speaking) { stopCur(); if (cur && cur.onEnd) cur.onEnd(); }
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice(vc.g); if (v) u.voice = v;
      u.pitch = vc.pitch; u.rate = vc.rate; u.volume = settings.voiceVol * settings.master;
      cur = { prio, onEnd }; speaking = true;
      let ended = false; const fin = () => { if (ended) return; ended = true; speaking = false; cur = null; onEnd && onEnd(); const n = queue.shift(); if (n) setTimeout(() => say(...n), 250); };
      u.onstart = () => onStart && onStart(); u.onend = fin; u.onerror = fin;
      setTimeout(fin, 2500 + text.length * 110); // safety
      try { synth.speak(u); } catch (e) { fin(); }
    }
    // unit bark: low priority, never queued; dropped if anything is already speaking
    function bark(text, vc) { if (!settings.voice || speaking || (!synth && !voFile(text, vc))) return false; say(text, vc, null, null, 0.5); return true; }
    function cancel() { queue = []; stopCur(); speaking = false; cur = null; }
    function preload(keys) { if (!ctx || !window.VO_MANIFEST) return; const M = window.VO_MANIFEST; for (const k in M) if (keys.some(p => k.startsWith(p + '|'))) voLoad(M[k]); }
    return { say, bark, cancel, preload, get busy() { return speaking; } };
  })();
  return { init, play, setListener, ambient, moveKind, has: n => !!R[n], settings, save, Music, Voice, get ready() { return !!ctx; } };
})();
