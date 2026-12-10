// ---------- Sprite sheets rendered in Blender (21 frames: walk 0-7, idle 8-11, attack 12-15, death 16-20) ----------
'use strict';
const Sprites = (() => {
  const WPPM = 30; // world pixels per metre
  const cache = {};
  let loaded = 0, total = 0;
  const FR = { walk: [0, 8], idle: [8, 4], attack: [12, 4], death: [16, 5] };
  function key(def) { return def.faction + '_' + def.id; }
  function get(def) {
    const k = key(def); if (cache[k]) return cache[k];
    const m = (typeof SPRITE_META !== 'undefined') && SPRITE_META[k];
    const S = { key: k, ok: false, fw: 40, fh: 50, ox: 20, oy: 46, s: 1, cols: 8, img: null, def };
    if (m) {
      Object.assign(S, m); S.s = WPPM / m.ppm; const img = new Image(); total++;
      img.onload = () => { S.ok = true; loaded++; }; img.onerror = () => { loaded++; console.warn('sprite failed', k); };
      img.src = 'sprites/' + k + '.webp'; S.img = img;
    }
    // world-space footprint (used by HUD, selection, combat offsets)
    S.w = S.fw * S.s; S.h = S.fh * S.s; S.headY = S.oy * S.s * 0.85;
    cache[k] = S; return S;
  }
  function preload(defs) { for (const d of defs) get(d); }
  function progress() { return total ? loaded / total : 1; }
  // draw frame with feet anchored at (x,y)
  function draw(c, S, frame, x, y, face = 1, alpha = 1, scale = 1) {
    if (!S.ok) { // placeholder silhouette while loading
      c.fillStyle = U.rgba(S.def && FACTIONS[S.def.faction] ? FACTIONS[S.def.faction].color : '#888', 0.6); c.beginPath(); c.ellipse(x, y - (S.def ? S.def.size : 8), (S.def ? S.def.size : 8) * 0.7, (S.def ? S.def.size : 8), 0, 0, 7); c.fill(); return;
    }
    const f = Math.max(0, Math.min(S.n - 1, frame | 0)); const sx = (f % S.cols) * S.fw, sy = Math.floor(f / S.cols) * S.fh;
    const s = S.s * scale; const dw = S.fw * s, dh = S.fh * s;
    if (alpha !== 1) c.globalAlpha *= alpha;
    if (face < 0) { c.save(); c.translate(x, y); c.scale(-1, 1); c.drawImage(S.img, sx, sy, S.fw, S.fh, -S.ox * s, -S.oy * s, dw, dh); c.restore(); }
    else c.drawImage(S.img, sx, sy, S.fw, S.fh, x - S.ox * s, y - S.oy * s, dw, dh);
    if (alpha !== 1) c.globalAlpha /= alpha;
  }
  // unit animation state -> frame index
  function unitFrame(u, time) {
    if (u.atkT > 0) { const p = 1 - u.atkT / 0.42; return 12 + Math.min(3, Math.floor(p * 4)); }
    if (u.moving || (u.mode === 1 && u.def.fly && !u.def.static)) return (Math.floor(u.walkT * 1.0) % 8);
    return 8 + (Math.floor(time * 3 + u.id * 0.7) % 4);
  }
  return { get, preload, progress, draw, unitFrame, FR, WPPM };
})();
