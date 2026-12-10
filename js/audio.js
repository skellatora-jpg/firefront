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
  // ---------- Music ----------
  const Music = (() => {
    let timer = null, step = 0, cfg = null, intensity = 0.2, nextT = 0, drone = null;
    const SC = { minor: [0, 2, 3, 5, 7, 8, 10], phryg: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harm: [0, 2, 3, 5, 7, 8, 11], whole: [0, 2, 4, 6, 8, 10], penta: [0, 3, 5, 7, 10], lydian: [0, 2, 4, 6, 7, 9, 11] };
    function start(m) {
      if (!ctx) return; stop(); cfg = m; step = 0; nextT = T() + 0.1;
      const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.06, T() + 3); g.connect(musG);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; f.connect(g);
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'sawtooth';
      const root = 440 * Math.pow(2, (m.root - 69) / 12) / 4; o1.frequency.value = root; o2.frequency.value = root * 1.5 * 1.003;
      o1.connect(f); o2.connect(f); o1.start(); o2.start();
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 250; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      drone = { g, nodes: [o1, o2, lfo] };
      timer = setInterval(tick, 60);
    }
    function stop() { if (timer) clearInterval(timer); timer = null; if (drone) { const d = drone; d.g.gain.linearRampToValueAtTime(0, T() + 1); setTimeout(() => d.nodes.forEach(n => { try { n.stop(); } catch (e) { } }), 1200); drone = null; } }
    function note(n) { return 440 * Math.pow(2, (n - 69) / 12); }
    function tick() {
      if (!cfg || !ctx) return;
      const bpm = cfg.bpm || 84, sp = 60 / bpm / 2;
      while (nextT < T() + 0.25) {
        const s = step % 32, sc = SC[cfg.scale] || SC.minor;
        // pad / arp
        if (s % 4 === 0 || (intensity > 0.5 && s % 2 === 0)) {
          if (Math.random() < 0.55 + intensity * 0.3) {
            const deg = sc[Math.floor(Math.random() * sc.length)], oct = Math.random() < 0.3 ? 12 : 0;
            const f = note(cfg.root + deg + oct);
            const g = ctx.createGain(), o = ctx.createOscillator(), fl = ctx.createBiquadFilter(); o.type = cfg.wave || 'triangle'; o.frequency.value = f;
            fl.type = 'lowpass'; fl.frequency.value = 1400; env(g, nextT, 0.04, 0.05, sp * 3.5); o.connect(fl); fl.connect(g); g.connect(musG); o.start(nextT); o.stop(nextT + sp * 4);
          }
        }
        // drums by intensity
        if (cfg.drums !== false) {
          if (s % 8 === 0) { kick(nextT, 0.5 + intensity * 0.3); }
          if (intensity > 0.35 && s % 8 === 4) kick(nextT, 0.35);
          if (intensity > 0.55 && (s % 4 === 2)) { const g = ctx.createGain(); g.connect(musG); noise(0.06, 0.06 * intensity, g, 'highpass', 6000, 8000, 1, nextT); }
          if (intensity > 0.7 && s % 16 === 12) { const g = ctx.createGain(); g.connect(musG); noise(0.25, 0.12, g, 'bandpass', 900, 400, 1, nextT); }
        }
        step++; nextT += sp;
      }
    }
    function kick(t, v) { const g = ctx.createGain(); g.connect(musG); osc('sine', 110, 38, 0.3, v * 0.5, g, t); }
    function setIntensity(v) { intensity = U.lerp(intensity, U.clamp(v, 0, 1), 0.08); }
    return { start, stop, setIntensity };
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
    // speak(text, voiceCfg, cbStart, cbEnd, priority)
    function say(text, vc, onStart, onEnd, prio = 1) {
      if (!settings.voice || !synth) { onStart && onStart(); setTimeout(() => onEnd && onEnd(), 900 + text.length * 55); return; }
      if (speaking && prio <= (cur ? cur.prio : 0)) { if (queue.length < 2) queue.push([text, vc, onStart, onEnd, prio]); return; }
      if (speaking) { try { synth.cancel(); } catch (e) { } if (cur && cur.onEnd) cur.onEnd(); }
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice(vc.g); if (v) u.voice = v;
      u.pitch = vc.pitch; u.rate = vc.rate; u.volume = settings.voiceVol * settings.master;
      cur = { prio, onEnd }; speaking = true;
      let ended = false; const fin = () => { if (ended) return; ended = true; speaking = false; cur = null; onEnd && onEnd(); const n = queue.shift(); if (n) setTimeout(() => say(...n), 250); };
      u.onstart = () => onStart && onStart(); u.onend = fin; u.onerror = fin;
      setTimeout(fin, 2500 + text.length * 110); // safety
      try { synth.speak(u); } catch (e) { fin(); }
    }
    function cancel() { queue = []; try { synth && synth.cancel(); } catch (e) { } speaking = false; cur = null; }
    return { say, cancel, get busy() { return speaking; } };
  })();
  return { init, play, setListener, settings, save, Music, Voice, get ready() { return !!ctx; } };
})();
