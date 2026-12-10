// ---------- Utilities ----------
'use strict';
const U = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const dist2 = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  const ang = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgb2hex(r, g, b) { return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
  // amt -1..1 : darken/lighten
  function shade(h, amt) { const [r, g, b] = hex2rgb(h); if (amt < 0) { const k = 1 + amt; return rgb2hex(r * k, g * k, b * k); } return rgb2hex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt); }
  function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
  function rgba(h, a) { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; }
  // value noise
  function makeNoise(seed) {
    const r = mulberry(seed), P = new Float32Array(256 * 256);
    for (let i = 0; i < P.length; i++) P[i] = r();
    const g = (x, y) => P[((y & 255) << 8) | (x & 255)];
    const sm = t => t * t * (3 - 2 * t);
    function n(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1); const u = sm(xf), v = sm(yf); return lerp(lerp(a, b, u), lerp(c, d, u), v); }
    return function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += n(x * f, y * f) * a; t += a; a *= 0.5; f *= 2; } return s / t; };
  }
  function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy || 1; let t = ((px - ax) * dx + (py - ay) * dy) / l2; t = clamp(t, 0, 1); return Math.hypot(px - (ax + dx * t), py - (ay + dy * t)); }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function fmtTime(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  const store = {
    get(k, d) { try { const v = localStorage.getItem('ironveil_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ironveil_' + k, JSON.stringify(v)); } catch (e) { } }
  };
  // Binary heap for A*
  class Heap {
    constructor(n) { this.k = new Int32Array(n); this.p = new Float32Array(n); this.n = 0; }
    push(k, p) { let i = this.n++; this.k[i] = k; this.p[i] = p; while (i > 0) { const pa = (i - 1) >> 1; if (this.p[pa] <= this.p[i]) break; this.sw(i, pa); i = pa; } }
    pop() { const r = this.k[0]; this.n--; if (this.n > 0) { this.k[0] = this.k[this.n]; this.p[0] = this.p[this.n]; let i = 0; for (; ;) { const l = i * 2 + 1, rr = l + 1; let m = i; if (l < this.n && this.p[l] < this.p[m]) m = l; if (rr < this.n && this.p[rr] < this.p[m]) m = rr; if (m === i) break; this.sw(i, m); i = m; } } return r; }
    sw(a, b) { const tk = this.k[a], tp = this.p[a]; this.k[a] = this.k[b]; this.p[a] = this.p[b]; this.k[b] = tk; this.p[b] = tp; }
  }
  return { clamp, lerp, rand, randi, pick, dist, dist2, ang, angDiff, mulberry, hex2rgb, rgb2hex, shade, mix, rgba, makeNoise, segDist, canvas, fmtTime, store, Heap };
})();
