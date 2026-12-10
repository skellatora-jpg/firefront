// ---------- World: grid, pathfinding, LOS, terrain painting ----------
'use strict';
const CELL = 24;
const T = { GROUND: 0, WALL: 1, WATER: 2, SHALLOW: 3, TRENCH: 4, SANDBAG: 5, WIRE: 6, FLOOR: 7, RUBBLE: 8, LAVA: 9, ROAD: 10, BRUSH: 11, CRATER: 12, BRIDGE: 13, ICE: 14, MUD: 15, VOID: 16 };
// cost, cover, block(ground), blockLOS
const TP = [];
TP[T.GROUND] = [1, 0, 0, 0]; TP[T.WALL] = [0, 0.6, 1, 1]; TP[T.WATER] = [0, 0, 1, 0]; TP[T.SHALLOW] = [2.4, 0, 0, 0]; TP[T.TRENCH] = [1.25, 0.5, 0, 0];
TP[T.SANDBAG] = [1.8, 0.45, 0, 0]; TP[T.WIRE] = [4, 0, 0, 0]; TP[T.FLOOR] = [1, 0.25, 0, 0]; TP[T.RUBBLE] = [1.6, 0.35, 0, 0]; TP[T.LAVA] = [0, 0, 1, 0];
TP[T.ROAD] = [0.8, 0, 0, 0]; TP[T.BRUSH] = [1.3, 0.2, 0, 0]; TP[T.CRATER] = [1.4, 0.35, 0, 0]; TP[T.BRIDGE] = [1, 0, 0, 0]; TP[T.ICE] = [0.9, 0, 0, 0]; TP[T.MUD] = [2, 0.05, 0, 0]; TP[T.VOID] = [0, 0, 1, 0];
const SPEEDMUL = TP.map(p => p[0] ? U.clamp(1 / p[0], 0.35, 1.25) : 1);

const BIOMES = {
  mud: { g1: '#5a4a36', g2: '#3e3426', g3: '#6a5a40', detail: 'mud', tint: 'rgba(60,70,80,0.18)', water: '#3a4a40', wall: '#7a7268', earth: '#4a3a28', weather: 'rain', light: '#c8c0b0' },
  city: { g1: '#5a5854', g2: '#46443f', g3: '#6a6660', detail: 'city', tint: 'rgba(30,30,60,0.28)', water: '#2a3a48', wall: '#7a746a', earth: '#4a4640', weather: 'ash', light: '#a0a8c0' },
  forest: { g1: '#3a5a2a', g2: '#2a4a22', g3: '#4a6a32', detail: 'grass', tint: 'rgba(20,60,50,0.15)', water: '#2a6a7a', wall: '#8a8a78', earth: '#4a3a24', weather: 'fireflies', light: '#c0e0c0' },
  foundry: { g1: '#2e2826', g2: '#221e1c', g3: '#3e3632', detail: 'ash', tint: 'rgba(120,30,0,0.18)', water: '#2a2a2a', wall: '#5a5048', earth: '#2a2420', weather: 'embers', light: '#ffb080' },
  snow: { g1: '#d8e0e8', g2: '#b8c4d0', g3: '#e8f0f8', detail: 'snow', tint: 'rgba(80,120,180,0.15)', water: '#4a6a8a', wall: '#6a7078', earth: '#8a9098', weather: 'snow', light: '#e0f0ff' },
  desert: { g1: '#c8a870', g2: '#b09060', g3: '#d8b880', detail: 'sand', tint: 'rgba(160,100,40,0.12)', water: '#3a7a8a', wall: '#a89070', earth: '#9a7a50', weather: 'dust', light: '#ffe0b0' },
  breach: { g1: '#3a2a3e', g2: '#2a1e2e', g3: '#4a3a4e', detail: 'ash', tint: 'rgba(100,20,140,0.2)', water: '#1a0a2a', wall: '#5a4a5e', earth: '#2a1e2a', weather: 'embers', light: '#e0b0ff' }
};

class World {
  constructor(map) {
    this.map = map; this.biome = BIOMES[map.biome];
    this.pw = map.w || 3600; this.ph = map.h || 1536;
    this.W = Math.ceil(this.pw / CELL); this.H = Math.ceil(this.ph / CELL);
    this.t = new Uint8Array(this.W * this.H);
    this.elev = new Uint8Array(this.W * this.H); this.pcov = new Uint8Array(this.W * this.H);
    this.rev = 0; this.dirtyRects = []; this.decals = []; this.onDecal = null;
    this.rng = U.mulberry(map.seed || 7);
    for (const f of map.features) this.raster(f);
    this.trenchLines = map.features.filter(f => f.k === 'trench' && f.pts).map(f => f.pts);
    this.rev = 1;
    // border walls none; mark edges unwalkable
    this.heap = new U.Heap(this.W * this.H * 8);
    this.g = new Float32Array(this.W * this.H); this.from = new Int32Array(this.W * this.H); this.stamp = new Uint32Array(this.W * this.H); this.closed = new Uint32Array(this.W * this.H); this.cur = 1;
    this.TW = Math.ceil(this.W / 4); this.TH = Math.ceil(this.H / 4);
    this.threat = [new Float32Array(this.TW * this.TH), new Float32Array(this.TW * this.TH), new Float32Array(this.TW * this.TH)];
  }
  idx(cx, cy) { return cy * this.W + cx; }
  inb(cx, cy) { return cx >= 0 && cy >= 0 && cx < this.W && cy < this.H; }
  type(x, y) { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); if (!this.inb(cx, cy)) return T.WALL; return this.t[cy * this.W + cx]; }
  setCell(cx, cy, v) { if (this.inb(cx, cy) && this.t[cy * this.W + cx] !== v) { this.t[cy * this.W + cx] = v; this.touch(cx, cy, cx, cy); } }
  // point inside a (possibly rotated) rect feature {x,y,w,h,rot} with padding
  inRect(f, px, py, pad = 0) { const cx = f.x + f.w / 2, cy = f.y + f.h / 2; let dx = px - cx, dy = py - cy; if (f.rot) { const c = Math.cos(f.rot), s = Math.sin(f.rot); const lx = dx * c + dy * s, ly = -dx * s + dy * c; dx = lx; dy = ly; } return Math.abs(dx) <= f.w / 2 + pad && Math.abs(dy) <= f.h / 2 + pad; }
  rectBounds(f, pad = 0) { if (!f.rot) return [f.x - pad, f.y - pad, f.x + f.w + pad, f.y + f.h + pad]; const r = Math.hypot(f.w, f.h) / 2 + pad, cx = f.x + f.w / 2, cy = f.y + f.h / 2; return [cx - r, cy - r, cx + r, cy + r]; }
  static inPoly(poly, px, py) { let inside = false; for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) { const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside; } return inside; }
  // nudge a cover cell centre onto the real feature line so soldiers line a trench or wall instead of a grid
  snapCover(px, py, seed = 0) {
    const t = this.type(px, py); const j = ((seed * 9301 + 49297) % 233280) / 233280 - 0.5, j2 = ((seed * 4621 + 1337) % 9973) / 9973 - 0.5;
    if (t === T.TRENCH && this.trenchLines) { let bd = 40, bx = px, by = py; for (const L of this.trenchLines) for (let i = 0; i < L.length - 2; i += 2) { const ax = L[i], ay = L[i + 1], dx = L[i + 2] - ax, dy = L[i + 3] - ay; const l2 = dx * dx + dy * dy || 1; const f = U.clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1); const qx = ax + dx * f, qy = ay + dy * f; const d = Math.hypot(px - qx, py - qy); if (d < bd) { bd = d; bx = qx + dx / Math.sqrt(l2) * j * 14; by = qy + dy / Math.sqrt(l2) * j * 14; } } if (this.type(bx, by) === T.TRENCH) return [bx, by]; }
    const nx = px + j * 12, ny = py + j2 * 12; return this.walkAt(nx, ny, 0) && this.type(nx, ny) === t ? [nx, ny] : [px, py];
  }
  touch(cx0, cy0, cx1, cy1) { if (!this.rev) return; this.rev++; if (this.dirtyRects.length < 64) this.dirtyRects.push([cx0, cy0, cx1, cy1]); }
  elevAt(x, y) { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); if (!this.inb(cx, cy)) return 0; return this.elev[cy * this.W + cx]; }
  // directional cover for a target at (x,y) shot from (fx,fy). returns {v, kind, dir}
  coverFrom(x, y, fx, fy) {
    const t = this.type(x, y); const dx = fx - x, dy = fy - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const ft = this.type(fx, fy);
    let v = 0, kind = 'none', dir = null;
    if (t === T.FLOOR) { if (ft !== T.FLOOR && d > 40) { v = 0.6; kind = 'garrison'; } }
    else if (t === T.TRENCH) { if (!(ft === T.TRENCH && d < 150) && d > 60 && this.elevAt(fx, fy) <= this.elevAt(x, y) + 1) { v = 0.5; kind = 'trench'; } else { v = 0.1; kind = 'light'; } }
    else if (t === T.CRATER || t === T.RUBBLE) { v = 0.3; kind = 'light'; }
    else if (t === T.BRUSH) { v = 0.22; kind = 'light'; }
    else if (t === T.SANDBAG) { v = 0.3; kind = 'light'; }
    else if (t === T.ROAD || t === T.BRIDGE || t === T.ICE || t === T.SHALLOW) { v = -0.2; kind = 'open'; }
    // obstacle between us and the shooter, close to us
    if (v < 0.5 && d > 50) for (let k = 1; k <= 2; k++) {
      const sx = x + ux * CELL * 0.75 * k, sy = y + uy * CELL * 0.75 * k; const cx = Math.floor(sx / CELL), cy = Math.floor(sy / CELL); if (!this.inb(cx, cy)) break;
      const st = this.t[cy * this.W + cx], pc = this.pcov[cy * this.W + cx];
      let c = 0; if (st === T.WALL || st === T.SANDBAG) c = 0.5; else if (pc === 2) c = 0.5; else if (pc === 1 || st === T.RUBBLE) c = 0.3;
      if (c > v) { v = c; kind = c >= 0.5 ? 'heavy' : 'light'; dir = Math.atan2(uy, ux); }
    }
    return { v, kind, dir };
  }
  // is there any cover object adjacent (used to flag "flanked" when fire arrives from an uncovered side)
  hasCoverNear(x, y) { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = cx + dx, ny = cy + dy; if (!this.inb(nx, ny)) continue; const st = this.t[ny * this.W + nx]; if (st === T.WALL || st === T.SANDBAG || this.pcov[ny * this.W + nx]) return true; } return false; }
  forCells(test, v, bounds) {
    const [x0, y0, x1, y1] = bounds;
    for (let cy = Math.max(0, Math.floor(y0 / CELL)); cy <= Math.min(this.H - 1, Math.floor(y1 / CELL)); cy++)
      for (let cx = Math.max(0, Math.floor(x0 / CELL)); cx <= Math.min(this.W - 1, Math.floor(x1 / CELL)); cx++) {
        const px = cx * CELL + CELL / 2, py = cy * CELL + CELL / 2; if (test(px, py)) { const cur = this.t[cy * this.W + cx]; if (typeof v === 'function') this.t[cy * this.W + cx] = v(cur); else this.t[cy * this.W + cx] = v; }
      }
    this.touch(Math.max(0, Math.floor(x0 / CELL)), Math.max(0, Math.floor(y0 / CELL)), Math.min(this.W - 1, Math.floor(x1 / CELL)), Math.min(this.H - 1, Math.floor(y1 / CELL)));
  }
  polyTest(pts, w) { return (px, py) => { for (let i = 0; i < pts.length - 2; i += 2) if (U.segDist(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= w / 2) return true; return false; }; }
  polyBounds(pts, w) { let b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < pts.length; i += 2) { b[0] = Math.min(b[0], pts[i]); b[1] = Math.min(b[1], pts[i + 1]); b[2] = Math.max(b[2], pts[i]); b[3] = Math.max(b[3], pts[i + 1]); } return [b[0] - w, b[1] - w, b[2] + w, b[3] + w]; }
  raster(f) {
    const K = { river: T.WATER, trench: T.TRENCH, road: T.ROAD, wall: T.WALL, sandbag: T.SANDBAG, wire: T.WIRE, lava: T.LAVA, shallow: T.SHALLOW, mud: T.MUD, brush: T.BRUSH, crater: T.CRATER, ice: T.ICE, rubble: T.RUBBLE, bridge: T.BRIDGE, rock: T.WALL, void: T.VOID, floor: T.FLOOR };
    if (f.k === 'hill' || f.k === 'plateau') { // elevation only
      const h = f.h || 1; const set = (cx, cy, lv) => { if (this.inb(cx, cy) && lv > this.elev[cy * this.W + cx]) this.elev[cy * this.W + cx] = Math.min(3, lv); };
      if (f.poly) { let b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < f.poly.length; i += 2) { b[0] = Math.min(b[0], f.poly[i]); b[1] = Math.min(b[1], f.poly[i + 1]); b[2] = Math.max(b[2], f.poly[i]); b[3] = Math.max(b[3], f.poly[i + 1]); } for (let cy = Math.floor(b[1] / CELL); cy <= Math.floor(b[3] / CELL); cy++) for (let cx = Math.floor(b[0] / CELL); cx <= Math.floor(b[2] / CELL); cx++) if (World.inPoly(f.poly, cx * CELL + CELL / 2, cy * CELL + CELL / 2)) set(cx, cy, h); }
      else if (f.rect) { const R = { x: f.rect[0], y: f.rect[1], w: f.rect[2], h: f.rect[3], rot: f.rot || 0 }; const b = this.rectBounds(R); for (let cy = Math.floor(b[1] / CELL); cy <= Math.floor(b[3] / CELL); cy++) for (let cx = Math.floor(b[0] / CELL); cx <= Math.floor(b[2] / CELL); cx++) if (this.inRect(R, cx * CELL + CELL / 2, cy * CELL + CELL / 2)) set(cx, cy, h); }
      else if (f.pts) { const test = this.polyTest(f.pts, f.w), b = this.polyBounds(f.pts, f.w); for (let cy = Math.floor(b[1] / CELL); cy <= Math.floor(b[3] / CELL); cy++) for (let cx = Math.floor(b[0] / CELL); cx <= Math.floor(b[2] / CELL); cx++) if (test(cx * CELL + CELL / 2, cy * CELL + CELL / 2)) set(cx, cy, h); }
      else { const r = f.r; for (let cy = Math.floor((f.y - r) / CELL); cy <= Math.floor((f.y + r) / CELL); cy++) for (let cx = Math.floor((f.x - r) / CELL); cx <= Math.floor((f.x + r) / CELL); cx++) { const d = U.dist(cx * CELL + CELL / 2, cy * CELL + CELL / 2, f.x, f.y); if (d <= r) set(cx, cy, f.k === 'plateau' ? h : Math.max(1, Math.ceil(h * (1 - d / r) + 0.0001))); } }
      return;
    }
    if (f.pts) {
      const solid = f.k === 'wall' || f.k === 'rock'; const fw = solid ? Math.max(f.w || 0, 34) : f.w;
      const keepBridge = cur => (cur === T.BRIDGE ? cur : K[f.k]);
      this.forCells(this.polyTest(f.pts, fw), f.k === 'bridge' ? T.BRIDGE : (f.k === 'river' || f.k === 'lava' || f.k === 'void') ? keepBridge : K[f.k], this.polyBounds(f.pts, fw));
      if (f.k === 'river' && f.ford) for (const [fx, fy, fr] of f.ford) this.forCells((px, py) => U.dist(px, py, fx, fy) < fr && this.type(px, py) === T.WATER, T.SHALLOW, [fx - fr, fy - fr, fx + fr, fy + fr]);
      if (f.k === 'river' && f.banks) this.forCells((px, py) => { const d = this.polyTest(f.pts, f.w + f.banks * 2)(px, py); return d && this.type(px, py) !== T.WATER && this.type(px, py) !== T.BRIDGE; }, T.SHALLOW, this.polyBounds(f.pts, f.w + 60));
    } else if (f.r) {
      this.forCells((px, py) => U.dist(px, py, f.x, f.y) <= f.r * (f.sy ? 1 : 1), K[f.k], [f.x - f.r, f.y - f.r, f.x + f.r, f.y + f.r]);
    } else if (f.k === 'building' && f.rot) {
      const { w, h } = f; const doors = f.doors || []; const th = 34, c = Math.cos(f.rot), sn = Math.sin(f.rot), ox = f.x + w / 2, oy = f.y + h / 2; const b = this.rectBounds(f);
      const loc = (px, py) => { const dx = px - ox, dy = py - oy; return [dx * c + dy * sn, -dx * sn + dy * c]; };
      this.forCells((px, py) => this.inRect(f, px, py), T.FLOOR, b);
      const edge = (px, py) => { if (!this.inRect(f, px, py)) return false; const [lx, ly] = loc(px, py); const n = ly < -h / 2 + th, s = ly > h / 2 - th, wv = lx < -w / 2 + th, e = lx > w / 2 - th; if (!(n || s || wv || e)) return false;
        for (const [sd, t, dw = 64] of doors) { if ((sd === 'n' && n || sd === 's' && s) && Math.abs(lx - (-w / 2 + w * t)) < dw / 2 && !(wv || e)) return false; if ((sd === 'w' && wv || sd === 'e' && e) && Math.abs(ly - (-h / 2 + h * t)) < dw / 2 && !(n || s)) return false; } return true; };
      this.forCells(edge, f.ruined ? (cur => this.rng() < 0.22 ? T.RUBBLE : T.WALL) : T.WALL, b);
    } else if (f.k === 'building') {
      const { x, y, w, h } = f; const doors = f.doors || [];
      this.forCells(() => true, T.FLOOR, [x, y, x + w, y + h]);
      const isDoor = (px, py) => doors.some(([side, t, dw = 50]) => {
        if (side === 'n' || side === 's') { const dx = x + w * t; return Math.abs(px - dx) < dw / 2; }
        const dy = y + h * t; return Math.abs(py - dy) < dw / 2;
      });
      const edge = (px, py) => { const n = py < y + CELL, s = py > y + h - CELL, wv = px < x + CELL, e = px > x + w - CELL; if (!(n || s || wv || e)) return false; const side = n ? 'n' : s ? 's' : wv ? 'w' : 'e'; return !doors.some(([sd, t, dw = 50]) => sd === side && ((sd === 'n' || sd === 's') ? Math.abs(px - (x + w * t)) < dw / 2 : Math.abs(py - (y + h * t)) < dw / 2)); };
      this.forCells(edge, f.ruined ? (cur => this.rng() < 0.22 ? T.RUBBLE : T.WALL) : T.WALL, [x, y, x + w, y + h]);
    } else if (f.rect) {
      const [x, y, w, h] = f.rect; if (f.rot) { const R = { x, y, w, h, rot: f.rot }; this.forCells((px, py) => this.inRect(R, px, py), K[f.k], this.rectBounds(R)); } else this.forCells(() => true, K[f.k], [x, y, x + w, y + h]);
    }
  }
  walkable(cx, cy, mode) {
    if (!this.inb(cx, cy)) return false; const t = this.t[cy * this.W + cx];
    if (mode === 1) return true; if (mode === 2) return t !== T.VOID && t !== T.LAVA;
    return !TP[t][2];
  }
  walkAt(x, y, mode) { return this.walkable(Math.floor(x / CELL), Math.floor(y / CELL), mode); }
  coverAt(x, y) { return TP[this.type(x, y)][1]; }
  speedAt(x, y, mode) { if (mode === 1) return 1; const t = this.type(x, y); if (mode === 2 && TP[t][2]) return 0.6; return SPEEDMUL[t]; }
  // skipA / skipB: ignore walls within that many px of the start / end (garrisoned shooters and targets fire through their own walls)
  los(x0, y0, x1, y1, skipA = 0, skipB = 0) {
    const d = Math.hypot(x1 - x0, y1 - y0); const n = Math.ceil(d / (CELL * 0.5));
    for (let i = 1; i < n; i++) { const k = i / n; if (k * d < skipA || (1 - k) * d < skipB) continue; const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; const t = this.type(x, y); if (TP[t][3]) return false; }
    return true;
  }
  lineWalk(x0, y0, x1, y1, mode) { const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 8); for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (!this.walkAt(x, y, mode) || !this.walkAt(x + 5, y, mode) || !this.walkAt(x - 5, y, mode) || !this.walkAt(x, y + 5, mode) || !this.walkAt(x, y - 5, mode)) return false; } return true; }
  nearestWalkable(x, y, mode, maxR = 8) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); if (this.walkable(cx, cy, mode)) return [x, y];
    for (let r = 1; r <= maxR; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue; if (this.walkable(cx + dx, cy + dy, mode)) return [(cx + dx) * CELL + CELL / 2, (cy + dy) * CELL + CELL / 2]; }
    return [x, y];
  }
  threatAt(side, x, y) { const tx = Math.floor(x / CELL / 4), ty = Math.floor(y / CELL / 4); if (tx < 0 || ty < 0 || tx >= this.TW || ty >= this.TH) return 0; return this.threat[side][ty * this.TW + tx]; }
  // A* : returns array of points
  findPath(sx, sy, tx, ty, o = {}) {
    const mode = o.mode || 0, W = this.W, H = this.H;
    [sx, sy] = this.nearestWalkable(sx, sy, mode, 4); [tx, ty] = this.nearestWalkable(tx, ty, mode, 10);
    if (mode === 1) return [[tx, ty]];
    const s = this.idx(Math.floor(sx / CELL), Math.floor(sy / CELL)), g = this.idx(Math.floor(tx / CELL), Math.floor(ty / CELL));
    if (s === g) return [[tx, ty]];
    if (o.direct !== false && this.lineWalk(sx, sy, tx, ty, mode) && !o.threatW) return [[tx, ty]];
    const stamp = ++this.cur; const heap = this.heap; heap.n = 0;
    const gx = g % W, gy = (g / W) | 0;
    const thr = o.threat, tw = o.threatW || 0, TW = this.TW;
    const hfn = i => { const x = i % W, y = (i / W) | 0; const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return (dx + dy + (1.414 - 2) * Math.min(dx, dy)) * 0.85; };
    this.g[s] = 0; this.stamp[s] = stamp; this.from[s] = -1; heap.push(s, hfn(s));
    const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
    let found = false, iter = 0, best = s, bestH = 1e9;
    while (heap.n > 0 && iter++ < 14000) {
      const c = heap.pop(); if (this.closed[c] === stamp) continue; this.closed[c] = stamp;
      if (c === g) { found = true; break; }
      const cx = c % W, cy = (c / W) | 0; const hh = hfn(c); if (hh < bestH) { bestH = hh; best = c; }
      for (let d = 0; d < 8; d++) {
        const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (!this.walkable(nx, ny, mode)) continue;
        if (d >= 4 && (!this.walkable(cx + DX[d], cy, mode) || !this.walkable(cx, cy + DY[d], mode))) continue;
        const n = ny * W + nx; if (this.closed[n] === stamp) continue;
        const t = this.t[n]; let cc = mode === 2 && TP[t][2] ? 2.2 : (TP[t][0] || 1);
        if (o.heavy && t === T.WIRE) cc = 1.1;
        if (tw && thr) cc += thr[((ny >> 2) * TW) + (nx >> 2)] * tw;
        if (o.preferCover) cc -= TP[t][1] * 0.6;
        { const de = this.elev[n] - this.elev[c]; if (de > 0) cc += de * 0.8; }
        const ng = this.g[c] + DC[d] * Math.max(0.3, cc);
        if (this.stamp[n] !== stamp || ng < this.g[n]) { this.stamp[n] = stamp; this.g[n] = ng; this.from[n] = c; heap.push(n, ng + hfn(n)); }
      }
    }
    let end = found ? g : best; const cells = [];
    while (end !== -1 && cells.length < 3000) { cells.push(end); end = this.from[end]; if (end === s) { cells.push(s); break; } }
    cells.reverse();
    const pts = cells.map(i => [(i % W) * CELL + CELL / 2, ((i / W) | 0) * CELL + CELL / 2]);
    if (found) pts[pts.length - 1] = [tx, ty];
    // string pulling
    const out = []; let ax = sx, ay = sy, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1; const lim = Math.min(pts.length - 1, i + 24); j = lim;
      while (j > i && !this.lineWalk(ax, ay, pts[j][0], pts[j][1], mode)) j--;
      out.push(pts[j]); ax = pts[j][0]; ay = pts[j][1]; i = j + 1;
    }
    return out;
  }
  // ---------- painting ----------
  paint() {
    const B = this.biome, W = this.pw, H = this.ph;
    const cv = U.canvas(W, H), c = cv.getContext('2d');
    this.ground = cv; this.gctx = c;
    // noise base at 1/4 res
    const nz = U.makeNoise(this.map.seed || 3), q = 4, lw = Math.ceil(W / q), lh = Math.ceil(H / q);
    const small = U.canvas(lw, lh), sc = small.getContext('2d'), id = sc.createImageData(lw, lh);
    const c1 = U.hex2rgb(B.g1), c2 = U.hex2rgb(B.g2), c3 = U.hex2rgb(B.g3);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const n = nz(x / 40, y / 40, 5), m = nz(x / 9 + 100, y / 9, 3);
      const k = (y * lw + x) * 4; const t = U.clamp((n - 0.35) * 2.2, 0, 1);
      let r = U.lerp(c2[0], c1[0], t), g = U.lerp(c2[1], c1[1], t), b = U.lerp(c2[2], c1[2], t);
      const hi = U.clamp((m - 0.6) * 3, 0, 1); r = U.lerp(r, c3[0], hi); g = U.lerp(g, c3[1], hi); b = U.lerp(b, c3[2], hi);
      const grain = (Math.random() - 0.5) * 10; id.data[k] = r + grain; id.data[k + 1] = g + grain; id.data[k + 2] = b + grain; id.data[k + 3] = 255;
    }
    sc.putImageData(id, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(small, 0, 0, W, H);
    // speckle details
    const r = this.rng;
    for (let i = 0; i < W * H / 900; i++) {
      const x = r() * W, y = r() * H;
      if (B.detail === 'grass' || B.detail === 'mud') { if (B.detail === 'grass' || r() < 0.3) { c.strokeStyle = U.rgba(U.shade(B.g1, r() < 0.5 ? 0.25 : -0.3), 0.7); c.lineWidth = 1; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + k * 1.5, y); c.lineTo(x + k * 1.5 + (r() - 0.5) * 4, y - 3 - r() * 4); c.stroke(); } } else { c.fillStyle = U.rgba('#000', 0.12); c.beginPath(); c.ellipse(x, y, 3 + r() * 6, 2 + r() * 3, 0, 0, 7); c.fill(); } }
      else if (B.detail === 'city') { c.fillStyle = U.rgba(r() < 0.5 ? '#2a2a28' : '#8a8680', 0.25); c.fillRect(x, y, 2 + r() * 4, 2 + r() * 3); }
      else if (B.detail === 'snow') { c.fillStyle = U.rgba(r() < 0.5 ? '#ffffff' : '#9aaabc', 0.35); c.beginPath(); c.ellipse(x, y, 2 + r() * 8, 1 + r() * 3, 0, 0, 7); c.fill(); }
      else if (B.detail === 'sand') { c.strokeStyle = U.rgba('#8a6a40', 0.18); c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 10, y - 4, x + 22, y); c.stroke(); }
      else { c.fillStyle = U.rgba(r() < 0.3 ? '#ff6a20' : '#000', r() < 0.3 ? 0.15 : 0.18); c.beginPath(); c.arc(x, y, 1 + r() * 3, 0, 7); c.fill(); }
    }
    // pebbles
    for (let i = 0; i < W * H / 4000; i++) { const x = r() * W, y = r() * H, s = 1.5 + r() * 3; c.fillStyle = U.shade(B.g2, -0.3); c.beginPath(); c.ellipse(x + 1, y + 1, s, s * 0.7, 0, 0, 7); c.fill(); c.fillStyle = U.shade(B.g1, 0.2); c.beginPath(); c.ellipse(x, y, s, s * 0.7, 0, 0, 7); c.fill(); }
    // features in order
    const order = ['mud', 'brush', 'ice', 'crater', 'road', 'shallow', 'river', 'void', 'lava', 'floor', 'trench', 'rubble', 'bridge', 'wire', 'sandbag', 'rock', 'building', 'wall'];
    for (const k of order) for (const f of this.map.features) if (f.k === k) this.paintFeature(c, f);
    // auto decals
    for (let i = 0; i < 40; i++) this.decal('scorch', r() * W, r() * H, 10 + r() * 30, 0.35);
    this.overlays = this.map.features.filter(f => f.k === 'lava' || f.k === 'river' || f.k === 'void');
    return cv;
  }
  strokePts(c, pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); }
  paintFeature(c, f) {
    const B = this.biome, r = this.rng;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    switch (f.k) {
      case 'mud': case 'brush': case 'ice': case 'shallow': {
        const col = f.k === 'mud' ? '#3a2e20' : f.k === 'brush' ? U.shade(B.g1, -0.25) : f.k === 'ice' ? '#c8e4f4' : U.mix(B.water, B.g1, 0.4);
        const blob = (x, y, rr) => { for (let i = 0; i < 9; i++) { const a = r() * 7, d = r() * rr * 0.6; const g = c.createRadialGradient(x + Math.cos(a) * d, y + Math.sin(a) * d, 0, x + Math.cos(a) * d, y + Math.sin(a) * d, rr * 0.7); g.addColorStop(0, U.rgba(col, f.k === 'brush' ? 0.55 : 0.75)); g.addColorStop(1, U.rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr * 0.7, 0, 7); c.fill(); } };
        if (f.r) blob(f.x, f.y, f.r * 1.15); else if (f.pts) { this.strokePts(c, f.pts); c.strokeStyle = U.rgba(col, 0.7); c.lineWidth = f.w; c.stroke(); }
        else if (f.rect) { const [x, y, w, h] = f.rect; c.fillStyle = U.rgba(col, 0.8); c.fillRect(x, y, w, h); }
        if (f.k === 'mud') { const cx = f.x, cy = f.y; for (let i = 0; i < f.r / 6; i++) { c.fillStyle = U.rgba('#6a7a8a', 0.25); c.beginPath(); c.ellipse(cx + (r() - 0.5) * f.r, cy + (r() - 0.5) * f.r, 4 + r() * 10, 2 + r() * 4, 0, 0, 7); c.fill(); } }
        if (f.k === 'ice' && f.r) { c.strokeStyle = U.rgba('#ffffff', 0.6); c.lineWidth = 1; for (let i = 0; i < f.r / 10; i++) { const x = f.x + (r() - 0.5) * f.r * 1.4, y = f.y + (r() - 0.5) * f.r * 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 30); c.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 40); c.stroke(); } }
        if (f.k === 'brush') { const n = f.r ? f.r / 5 : 20; for (let i = 0; i < n; i++) { const x = (f.x || 0) + (r() - 0.5) * (f.r || 100) * 1.6, y = (f.y || 0) + (r() - 0.5) * (f.r || 100) * 1.6; for (let k = 0; k < 3; k++) { c.fillStyle = U.shade(B.g1, -0.35 + k * 0.15); c.beginPath(); c.arc(x + k * 3, y - k * 2, 7 - k * 1.5, 0, 7); c.fill(); } } }
        break; }
      case 'crater': { const { x, y } = f, rr = f.r; const g = c.createRadialGradient(x, y + rr * 0.1, 0, x, y, rr * 1.2); g.addColorStop(0, '#1a140e'); g.addColorStop(0.55, U.shade(B.earth, -0.3)); g.addColorStop(0.8, U.shade(B.earth, 0.25)); g.addColorStop(1, U.rgba(B.earth, 0)); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rr * 1.2, rr * 1.05, 0, 0, 7); c.fill(); if (B.detail === 'mud') { c.fillStyle = U.rgba('#4a5a5a', 0.5); c.beginPath(); c.ellipse(x, y + rr * 0.2, rr * 0.45, rr * 0.25, 0, 0, 7); c.fill(); } break; }
      case 'road': this.strokePts(c, f.pts); c.strokeStyle = U.shade(B.g2, -0.25); c.lineWidth = f.w + 6; c.stroke(); c.strokeStyle = B.detail === 'city' ? '#3a3a3c' : U.shade(B.g1, 0.12); c.lineWidth = f.w; c.stroke(); if (B.detail === 'city') { c.setLineDash([20, 18]); c.strokeStyle = U.rgba('#c8b040', 0.35); c.lineWidth = 2; c.stroke(); c.setLineDash([]); } for (let i = 0; i < 30; i++) { c.fillStyle = U.rgba('#000', 0.15); const k = Math.floor(r() * (f.pts.length / 2 - 1)) * 2; const t = r(); c.beginPath(); c.arc(U.lerp(f.pts[k], f.pts[k + 2], t) + (r() - 0.5) * f.w * 0.7, U.lerp(f.pts[k + 1], f.pts[k + 3], t) + (r() - 0.5) * f.w * 0.7, 2 + r() * 6, 0, 7); c.fill(); } break;
      case 'river': case 'void': case 'lava': {
        const lava = f.k === 'lava', vo = f.k === 'void';
        this.strokePts(c, f.pts); c.strokeStyle = lava ? '#1a100c' : vo ? '#0a0410' : U.shade(B.earth, -0.2); c.lineWidth = f.w + 18; c.stroke();
        c.strokeStyle = lava ? '#5a1a08' : vo ? '#1a0828' : U.mix(B.water, B.g1, 0.5); c.lineWidth = f.w + 6; c.stroke();
        c.strokeStyle = lava ? '#c83a08' : vo ? '#2a0a40' : B.water; c.lineWidth = f.w; c.stroke();
        c.strokeStyle = lava ? '#ff8a20' : vo ? '#6a20a0' : U.shade(B.water, -0.25); c.lineWidth = f.w * 0.5; c.stroke();
        if (lava) { c.strokeStyle = '#ffd060'; c.lineWidth = f.w * 0.12; c.stroke(); }
        if (vo) { for (let i = 0; i < 60; i++) { const k = Math.floor(r() * (f.pts.length / 2 - 1)) * 2, t = r(); Art.glowDot(c, U.lerp(f.pts[k], f.pts[k + 2], t) + (r() - 0.5) * f.w * 0.6, U.lerp(f.pts[k + 1], f.pts[k + 3], t) + (r() - 0.5) * f.w * 0.6, 2 + r() * 4, '#d080ff', 0.7); } }
        if (f.ford) for (const [fx, fy, fr] of f.ford) { const g = c.createRadialGradient(fx, fy, 0, fx, fy, fr); g.addColorStop(0, U.rgba(U.mix(B.water, B.g1, 0.55), 0.9)); g.addColorStop(1, U.rgba(B.water, 0)); c.fillStyle = g; c.beginPath(); c.arc(fx, fy, fr, 0, 7); c.fill(); for (let i = 0; i < 8; i++) { c.fillStyle = '#7a7670'; c.beginPath(); c.ellipse(fx + (r() - 0.5) * fr, fy + (r() - 0.5) * fr, 4 + r() * 4, 3, 0, 0, 7); c.fill(); } }
        break; }
      case 'floor': if (f.rect) { const [x, y, w, h] = f.rect; c.fillStyle = '#5a5248'; c.fillRect(x, y, w, h); } break;
      case 'trench': {
        this.strokePts(c, f.pts); c.strokeStyle = U.shade(B.earth, 0.18); c.lineWidth = f.w + 16; c.stroke();
        c.strokeStyle = U.shade(B.earth, -0.15); c.lineWidth = f.w + 4; c.stroke();
        c.strokeStyle = U.shade(B.earth, -0.5); c.lineWidth = f.w - 4; c.stroke();
        // duckboards
        for (let i = 0; i < f.pts.length - 2; i += 2) { const x0 = f.pts[i], y0 = f.pts[i + 1], x1 = f.pts[i + 2], y1 = f.pts[i + 3], L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); for (let d = 0; d < L; d += 9) { const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = r() < 0.1 ? '#3a2a1a' : '#6a5030'; c.fillRect(-3, -f.w * 0.28, 6, f.w * 0.56); c.restore(); }
          // sandbag lips
          if (f.bags !== false) for (let d = 0; d < L; d += 8) { const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; for (const s of [1, -1]) { const px = x - Math.sin(a) * (f.w / 2 + 4) * s, py = y + Math.cos(a) * (f.w / 2 + 4) * s; c.fillStyle = '#5a4a32'; c.beginPath(); c.ellipse(px + 1, py + 1.5, 5, 3.2, a, 0, 7); c.fill(); c.fillStyle = '#9a8660'; c.beginPath(); c.ellipse(px, py, 5, 3.2, a, 0, 7); c.fill(); } } }
        break; }
      case 'rubble': { const pts = f.pts; if (f.r) { for (let i = 0; i < f.r; i++) { const x = f.x + (r() - 0.5) * f.r * 1.8, y = f.y + (r() - 0.5) * f.r * 1.8; this.rubbleChunk(c, x, y, r); } } break; }
      case 'bridge': { this.strokePts(c, f.pts); c.lineCap = 'butt'; c.strokeStyle = '#2a2018'; c.lineWidth = f.w + 8; c.stroke(); c.strokeStyle = f.stone ? '#8a8478' : '#7a5a38'; c.lineWidth = f.w; c.stroke(); const x0 = f.pts[0], y0 = f.pts[1], x1 = f.pts[2], y1 = f.pts[3], L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); for (let d = 0; d < L; d += f.stone ? 14 : 8) { c.save(); c.translate(x0 + Math.cos(a) * d, y0 + Math.sin(a) * d); c.rotate(a); c.fillStyle = U.rgba('#000', 0.3); c.fillRect(0, -f.w / 2, 1.5, f.w); c.restore(); } for (const s of [1, -1]) { c.beginPath(); c.moveTo(x0 - Math.sin(a) * f.w / 2 * s, y0 + Math.cos(a) * f.w / 2 * s); c.lineTo(x1 - Math.sin(a) * f.w / 2 * s, y1 + Math.cos(a) * f.w / 2 * s); c.strokeStyle = f.stone ? '#a8a294' : '#4a3020'; c.lineWidth = 4; c.stroke(); } break; }
      case 'wire': { for (let i = 0; i < f.pts.length - 2; i += 2) { const x0 = f.pts[i], y0 = f.pts[i + 1], x1 = f.pts[i + 2], y1 = f.pts[i + 3], L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); c.strokeStyle = U.rgba('#2a2a2a', 0.85); c.lineWidth = 1; for (let d = 0; d < L; d += 5) { const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; c.beginPath(); c.ellipse(x, y, 4, 7, a, 0, 7); c.stroke(); } for (let d = 0; d < L; d += 40) { const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; c.strokeStyle = '#3a2a1a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 6, y + 6); c.lineTo(x + 4, y - 8); c.moveTo(x + 6, y + 6); c.lineTo(x - 4, y - 8); c.stroke(); } } break; }
      case 'sandbag': { for (let i = 0; i < f.pts.length - 2; i += 2) { const x0 = f.pts[i], y0 = f.pts[i + 1], x1 = f.pts[i + 2], y1 = f.pts[i + 3], L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); for (let row = 0; row < 2; row++) for (let d = row * 5; d < L; d += 10) { const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d - row * 4; c.fillStyle = '#4a3e2a'; c.beginPath(); c.ellipse(x + 1, y + 2, 6, 3.8, a, 0, 7); c.fill(); c.fillStyle = row ? '#a8946a' : '#8a7a58'; c.beginPath(); c.ellipse(x, y, 6, 3.8, a, 0, 7); c.fill(); c.strokeStyle = '#5a4a32'; c.lineWidth = 0.6; c.stroke(); } } break; }
      case 'rock': { const pts = []; const n = 10; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = f.r * (0.8 + r() * 0.35); pts.push(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr * 0.9); } c.fillStyle = U.rgba('#000', 0.35); c.beginPath(); c.ellipse(f.x + 8, f.y + f.r * 0.5, f.r * 1.05, f.r * 0.6, 0, 0, 7); c.fill(); Art.shp(c, pts, B.detail === 'snow' ? '#7a8490' : B.detail === 'sand' ? '#9a7a58' : B.detail === 'forest' || B.detail === 'grass' ? '#6a6a5e' : '#4a423c', { smooth: true, hi: true, lw: 2 }); c.strokeStyle = U.rgba('#000', 0.25); c.lineWidth = 1.5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(f.x + (r() - 0.5) * f.r, f.y + (r() - 0.5) * f.r); c.lineTo(f.x + (r() - 0.5) * f.r, f.y + (r() - 0.5) * f.r); c.stroke(); } if (B.detail === 'snow') { c.fillStyle = U.rgba('#ffffff', 0.85); c.beginPath(); c.ellipse(f.x - f.r * 0.15, f.y - f.r * 0.45, f.r * 0.6, f.r * 0.3, 0, 0, 7); c.fill(); } break; }
      case 'building': this.paintBuilding(c, f); break;
      case 'wall': { const wc = f.col || B.wall, hgt = 12; for (let i = 0; i < f.pts.length - 2; i += 2) { const x0 = f.pts[i], y0 = f.pts[i + 1], x1 = f.pts[i + 2], y1 = f.pts[i + 3]; c.lineCap = 'square'; c.beginPath(); c.moveTo(x0, y0 + hgt / 2); c.lineTo(x1, y1 + hgt / 2); c.strokeStyle = U.rgba('#000', 0.35); c.lineWidth = f.w + 8; c.stroke(); c.beginPath(); c.moveTo(x0, y0 + hgt * 0.4); c.lineTo(x1, y1 + hgt * 0.4); c.strokeStyle = U.shade(wc, -0.35); c.lineWidth = f.w; c.stroke(); c.beginPath(); c.moveTo(x0, y0 - hgt * 0.3); c.lineTo(x1, y1 - hgt * 0.3); c.strokeStyle = U.shade(wc, 0.12); c.lineWidth = f.w - 2; c.stroke(); } break; }
    }
    c.restore();
  }
  rubbleChunk(c, x, y, r) { const s = 3 + r() * 7, col = U.shade(this.biome.wall, (r() - 0.5) * 0.4); c.fillStyle = U.rgba('#000', 0.3); c.beginPath(); c.ellipse(x + 2, y + 2, s, s * 0.6, 0, 0, 7); c.fill(); Art.shp(c, [x - s, y, x - s * 0.4, y - s * 0.8, x + s * 0.6, y - s * 0.6, x + s, y + s * 0.2, x + s * 0.2, y + s * 0.6], col, { lw: 0.6, hi: true }); }
  paintBuilding(c, f) {
    const B = this.biome, r = this.rng, { x, y, w, h } = f, wc = f.col || B.wall;
    // floor tiles
    c.fillStyle = f.floor || U.shade(wc, -0.4); c.fillRect(x, y, w, h);
    c.strokeStyle = U.rgba('#000', 0.18); c.lineWidth = 1; for (let i = x; i < x + w; i += 16) { c.beginPath(); c.moveTo(i, y); c.lineTo(i, y + h); c.stroke(); } for (let j = y; j < y + h; j += 16) { c.beginPath(); c.moveTo(x, j); c.lineTo(x + w, j); c.stroke(); }
    if (f.ruined) for (let i = 0; i < w * h / 900; i++) this.rubbleChunk(c, x + r() * w, y + r() * h, r);
    // walls from grid cells for exact match
    const hgt = f.tall ? 22 : 14;
    for (let cy = Math.floor(y / CELL); cy <= Math.floor((y + h - 1) / CELL); cy++) for (let cx = Math.floor(x / CELL); cx <= Math.floor((x + w - 1) / CELL); cx++) {
      const t = this.t[cy * this.W + cx]; if (t !== T.WALL) continue;
      const px = cx * CELL, py = cy * CELL; const hh = f.ruined ? hgt * (0.4 + r() * 0.8) : hgt;
      c.fillStyle = U.rgba('#000', 0.3); c.fillRect(px + 4, py + 6, CELL, CELL);
      c.fillStyle = U.shade(wc, -0.32); c.fillRect(px, py + CELL - hh * 0.2, CELL, hh * 0.6 + 2);
      const g = c.createLinearGradient(px, py - hh * 0.5, px, py + CELL); g.addColorStop(0, U.shade(wc, 0.2)); g.addColorStop(1, U.shade(wc, -0.05)); c.fillStyle = g; c.fillRect(px, py - hh * 0.5, CELL, CELL + hh * 0.3);
      c.strokeStyle = U.rgba('#000', 0.2); c.lineWidth = 1; c.beginPath(); c.moveTo(px, py + 4); c.lineTo(px + CELL, py + 4); c.moveTo(px + 12, py - hh * 0.5); c.lineTo(px + 12, py + 4); c.stroke();
    }
    if (f.ruined) for (let i = 0; i < 6; i++) this.decal('scorch', x + r() * w, y + r() * h, 20 + r() * 20, 0.35);
  }
  decal(kind, x, y, s, a = 0.6, col) {
    if (this.decals.length >= 300) this.decals.shift(); const dd = { k: kind, x, y, r: s, a, col, t: 0 }; this.decals.push(dd); if (this.onDecal) this.onDecal(dd);
    const c = this.gctx; if (!c) return; c.save();
    if (kind === 'scorch') { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, U.rgba('#0a0806', a)); g.addColorStop(0.6, U.rgba('#1a1410', a * 0.5)); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, s, s * 0.8, 0, 0, 7); c.fill(); }
    else if (kind === 'blood') { c.fillStyle = U.rgba(col || '#600', a); for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s * 0.6, s * (0.2 + Math.random() * 0.35), s * (0.15 + Math.random() * 0.2), Math.random() * 3, 0, 7); c.fill(); } }
    else if (kind === 'goo') { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, U.rgba(col, a)); g.addColorStop(1, U.rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, s, s * 0.7, 0, 0, 7); c.fill(); }
    else if (kind === 'crack') { c.strokeStyle = U.rgba('#000', a); c.lineWidth = 1.5; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x, y); let px = x, py = y; for (let k = 0; k < 3; k++) { px += (Math.random() - 0.5) * s; py += (Math.random() - 0.5) * s * 0.6; c.lineTo(px, py); } c.stroke(); } }
    c.restore();
  }
  bakeSprite(img, x, y, w, h, rot, alpha, tint) {
    const c = this.gctx; if (!c) return; c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(rot); c.filter = 'brightness(0.55) saturate(0.7)'; c.drawImage(img, -w / 2, -h, w, h); c.restore(); c.filter = 'none';
  }
  // re-raster + repaint region (for collapse)
  collapseBuilding(f) {
    f.ruined = true;
    this.forCells((px, py) => this.inRect(f, px, py, 2), T.RUBBLE, this.rectBounds(f, 2));
    const c = this.gctx; if (!c) return; c.save(); c.fillStyle = U.shade(this.biome.wall, -0.45); c.fillRect(f.x - 8, f.y - 16, f.w + 16, f.h + 24);
    for (let i = 0; i < f.w * f.h / 300; i++) this.rubbleChunk(c, f.x + this.rng() * f.w, f.y + this.rng() * f.h, this.rng);
    c.restore();
  }
}
