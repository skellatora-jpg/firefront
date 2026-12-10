import * as THREE from 'three';
import { PX, CS, hash2, rng, fbm, clamp } from './util.js';

// Purely visual set dressing (no sim footprint): instanced per pack node, kept off lanes, objectives and structures.
// Big pieces live in the off-map border ring (north = background, south = foreground kept low); small growth in the field.
const W = (pack, node, w = 1) => [pack, node, w];
const REEDS = [W('reeds', 'reeds_a'), W('reeds', 'reeds_b'), W('reeds', 'reeds_c')];
const LEAFY = [W('moss', 'leafy_a'), W('moss', 'leafy_b'), W('moss', 'leafy_c'), W('moss', 'tuft_a'), W('moss', 'tuft_b')];
const MOUNDS = [W('moss', 'mound_a'), W('moss', 'mound_b'), W('moss', 'mound_c')];
const ARCHES = [W('ruins', 'arch_a', 2), W('ruins', 'arch_b', 2), W('ruins', 'arch_c', 2), W('ruins', 'wall_a'), W('ruins', 'wall_b'), W('ruins', 'wall_c', 1.5)];
const WALLS = [W('ruins', 'wall_a'), W('ruins', 'wall_b'), W('ruins', 'wall_c')];
// hero ruins (uploaded relics pack): a few per map, far out in the border so they frame the field
const RELIC = (side, items, n, d = [10, 24]) => ({ zone: 'border', side, d, n, items, s: [0.9, 1.1], r: 7, shadow: 1, face: 1 });
const BOULDERS = [W('rocks', 'rock_a'), W('rocks', 'rock_b'), W('rocks', 'rock_c'), W('rocks', 'outcrop', 0.7)];
const SMALLROCK = [W('rocks', 'rock_b'), W('rocks', 'rock_a', 0.5)];
const STUMPS = [W('wood', 'stump_log'), W('wood', 'stump', 1.5), W('wood', 'snag'), W('wood', 'stump_small')];
const DEBRIS = [W('wood', 'snag'), W('wood', 'stump_small'), W('wood', 'branch'), W('branches', 'branch_a'), W('branches', 'branch_b')];
const DRY = [W('shrub', 'shrub_a'), W('shrub', 'shrub_b'), W('shrub', 'shrub_c'), W('branches', 'branch_a', 0.6), W('branches', 'branch_b', 0.6)];

// layer: zone border|edge|field|wet|ring, side n|s|ew|all, d = metres outside (border) or inside (edge) the map rect,
// n = count, s = scale range, r = footprint radius (m), lane = min distance from lane lines (px), cl = clump size
const KITS = {
  trenches: { tint: [0.8, 0.8, 0.74], layers: [
    RELIC('n', [W('relics', 'tower')], 1, [12, 22]),
    { zone: 'border', side: 'n', d: [3, 18], n: 14, items: [W('wood', 'stump_log', 2), W('wood', 'stump', 2), W('ruins', 'wall_a'), W('ruins', 'wall_b'), W('rocks', 'rock_a'), W('rocks', 'rock_c')], s: [0.85, 1.15], r: 4, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 8, items: [W('wood', 'stump_log'), W('wood', 'stump', 2), W('rocks', 'outcrop')], s: [0.8, 1.1], r: 4, shadow: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 12, items: [W('wood', 'stump', 1), W('wood', 'stump_small', 2), W('wood', 'snag', 2), W('rocks', 'rock_b')], s: [0.7, 1], r: 2.4, shadow: 1 },
    { zone: 'border', side: 'all', d: [0.3, 9], n: 26, cl: 5, items: REEDS, s: [0.8, 1.25], r: 0.7, sway: 1 },
    { zone: 'wet', n: 18, cl: 4, items: REEDS, s: [0.75, 1.1], r: 0.6, sway: 1, blast: 1 },
    { zone: 'field', n: 34, items: [W('wood', 'snag', 2), W('wood', 'stump_small', 2), W('wood', 'branch', 2)], s: [0.8, 1.2], r: 1.2, lane: 90, blast: 1, shadow: 1 },
    { zone: 'ring', n: 18, of: ['rock_a', 'rock_c', 'outcrop', 'wall_a', 'wall_b'], items: MOUNDS, s: [0.8, 1.3], r: 0.6, tint: [0.62, 0.66, 0.5] }] },
  grove: { tint: [0.92, 0.96, 0.9], cap: [0.24, 0.34, 0.12, 0.62], layers: [
    RELIC('n', [W('relics', 'shrine', 2), W('relics', 'hall')], 2), RELIC('ew', [W('relics', 'shrine')], 1, [12, 20]),
    { zone: 'border', side: 'n', d: [3, 16], n: 12, items: ARCHES.concat([W('rocks', 'rock_a'), W('rocks', 'rock_c')]), s: [0.9, 1.15], r: 5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 8, items: [W('ruins', 'arch_c'), W('ruins', 'wall_b'), W('rocks', 'outcrop'), W('wood', 'stump_log')], s: [0.85, 1.1], r: 4.5, shadow: 1, face: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 10, items: [W('rocks', 'rock_b'), W('wood', 'stump'), W('wood', 'stump_log')], s: [0.7, 1], r: 3, shadow: 1 },
    { zone: 'ring', n: 60, of: ['shrine', 'hall', 'arch_a', 'arch_b', 'arch_c', 'wall_a', 'wall_b', 'wall_c', 'rock_a', 'rock_b', 'rock_c', 'outcrop', 'stump_log', 'stump'], items: LEAFY.concat(MOUNDS), s: [1.1, 1.8], r: 0.8, sway: 1 },
    { zone: 'border', side: 'all', d: [0.3, 10], n: 34, cl: 4, items: LEAFY.concat(MOUNDS), s: [0.9, 1.4], r: 0.8, sway: 1 },
    { zone: 'wet', n: 16, cl: 4, items: REEDS, s: [0.75, 1.1], r: 0.6, sway: 1, blast: 1 },
    { zone: 'field', n: 46, cl: 3, items: LEAFY.concat(MOUNDS), s: [0.7, 1.15], r: 0.8, lane: 80, blast: 1, sway: 1 },
    { zone: 'edge', d: [0.3, 6], n: 8, items: [W('rocks', 'rock_b'), W('wood', 'stump')], s: [0.6, 0.85], r: 2.5, lane: 260, shadow: 1 }] },
  hive: { tint: [0.62, 0.6, 0.6], cap: [0.08, 0.07, 0.07, 0.55], layers: [
    { zone: 'border', side: 'n', d: [3, 16], n: 14, items: ARCHES, s: [0.95, 1.25], r: 5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 6, items: WALLS.concat([W('rocks', 'outcrop')]), s: [0.9, 1.2], r: 4.5, shadow: 1, face: 1 },
    { zone: 'border', side: 's', d: [3, 12], n: 6, items: [W('ruins', 'wall_c'), W('rocks', 'rock_b')], s: [0.6, 0.8], r: 4, shadow: 1, face: 1 }] },
  harbor: { tint: [0.82, 0.84, 0.82], layers: [
    { zone: 'border', side: 'n', d: [3, 16], n: 10, items: BOULDERS.concat([W('ruins', 'wall_c'), W('wood', 'stump_log')]), s: [0.85, 1.15], r: 4.5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 6, items: BOULDERS, s: [0.8, 1.1], r: 4.5, shadow: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 8, items: [W('rocks', 'rock_b'), W('wood', 'stump'), W('wood', 'snag')], s: [0.7, 1], r: 3, shadow: 1 },
    { zone: 'border', side: 'all', d: [0.3, 10], n: 40, cl: 6, items: REEDS, s: [0.85, 1.3], r: 0.7, sway: 1 },
    { zone: 'wet', n: 34, cl: 5, items: REEDS, s: [0.75, 1.15], r: 0.6, sway: 1, blast: 1 }] },
  foundry: { tint: [0.46, 0.42, 0.4], cap: [0.05, 0.045, 0.04, 0.6], layers: [
    { zone: 'border', side: 'n', d: [3, 18], n: 12, items: BOULDERS.concat(WALLS), s: [0.9, 1.25], r: 5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 6, items: BOULDERS, s: [0.9, 1.2], r: 4.5, shadow: 1 },
    { zone: 'border', side: 's', d: [3, 12], n: 6, items: SMALLROCK, s: [0.6, 0.85], r: 3, shadow: 1 }] },
  tundra: { tint: [0.9, 0.93, 1.0], cap: [0.9, 0.93, 0.98, 0.85], layers: [
    { zone: 'border', side: 'n', d: [3, 18], n: 14, items: BOULDERS.concat([W('wood', 'stump_log'), W('wood', 'stump')]), s: [0.85, 1.2], r: 4.5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 8, items: BOULDERS.concat([W('wood', 'stump')]), s: [0.8, 1.1], r: 4.5, shadow: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 10, items: [W('rocks', 'rock_b'), W('wood', 'stump'), W('wood', 'stump_small'), W('wood', 'snag')], s: [0.7, 1], r: 2.6, shadow: 1 },
    { zone: 'field', n: 10, items: [W('wood', 'snag'), W('wood', 'stump_small')], s: [0.8, 1.1], r: 1.2, lane: 140, blast: 1, shadow: 1 }] },
  citadel: { tint: [0.9, 0.92, 0.98], cap: [0.9, 0.93, 0.98, 0.85], layers: [
    RELIC('n', [W('relics', 'hall'), W('relics', 'shrine')], 2),
    { zone: 'border', side: 'n', d: [3, 16], n: 14, items: ARCHES.concat([W('rocks', 'rock_a')]), s: [0.95, 1.2], r: 5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 8, items: [W('ruins', 'arch_c'), W('ruins', 'wall_b'), W('rocks', 'outcrop'), W('rocks', 'rock_c')], s: [0.85, 1.1], r: 4.5, shadow: 1, face: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 9, items: [W('rocks', 'rock_b'), W('wood', 'stump'), W('ruins', 'wall_c', 0.5)], s: [0.6, 0.85], r: 3, shadow: 1, face: 1 }] },
  necropolis: { tint: [1.08, 0.96, 0.8], layers: [
    RELIC('n', [W('relics', 'shrine'), W('relics', 'hall'), W('relics', 'sand_arch')], 3),
    { zone: 'border', side: 'n', d: [3, 16], n: 13, items: ARCHES.concat([W('rocks', 'outcrop')]), s: [0.95, 1.2], r: 5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 7, items: WALLS.concat(BOULDERS), s: [0.85, 1.1], r: 4.5, shadow: 1, face: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 9, items: [W('rocks', 'rock_b'), W('ruins', 'wall_c', 0.6), W('wood', 'snag')], s: [0.6, 0.9], r: 3, shadow: 1, face: 1 },
    { zone: 'border', side: 'all', d: [0.3, 10], n: 30, cl: 3, items: DRY, s: [0.8, 1.3], r: 0.8, sway: 1 },
    { zone: 'field', n: 26, items: DRY, s: [0.7, 1.1], r: 0.9, lane: 90, blast: 1, sway: 1 }] },
  canyon: { tint: [1.12, 0.92, 0.76], layers: [
    RELIC('n', [W('relics', 'sand_walls'), W('relics', 'sand_arch', 1.5)], 2), RELIC('ew', [W('relics', 'sand_arch'), W('relics', 'sand_wall')], 2, [8, 20]),
    { zone: 'border', side: 'n', d: [3, 18], n: 14, items: BOULDERS.concat([W('rocks', 'outcrop', 1.5), W('wood', 'stump_log')]), s: [0.95, 1.35], r: 5, shadow: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 8, items: BOULDERS, s: [0.9, 1.3], r: 5, shadow: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 10, items: [W('rocks', 'rock_b'), W('wood', 'snag'), W('wood', 'stump')], s: [0.65, 0.95], r: 3, shadow: 1 },
    { zone: 'border', side: 'all', d: [0.3, 10], n: 30, cl: 3, items: DRY, s: [0.8, 1.3], r: 0.8, sway: 1 },
    { zone: 'field', n: 26, items: DRY, s: [0.7, 1.1], r: 0.9, lane: 90, blast: 1, sway: 1 }] },
  breach: { tint: [0.62, 0.55, 0.72], cap: [0.16, 0.08, 0.22, 0.55], layers: [
    RELIC('n', [W('relics', 'tower')], 1, [12, 22]),
    { zone: 'border', side: 'n', d: [3, 18], n: 13, items: BOULDERS.concat([W('ruins', 'wall_b'), W('ruins', 'arch_c'), W('wood', 'stump_log')]), s: [0.9, 1.25], r: 5, shadow: 1, face: 1 },
    { zone: 'border', side: 'ew', d: [5, 18], n: 7, items: BOULDERS.concat([W('wood', 'stump')]), s: [0.85, 1.15], r: 4.5, shadow: 1 },
    { zone: 'border', side: 's', d: [2, 12], n: 10, items: [W('wood', 'stump'), W('wood', 'snag', 2), W('rocks', 'rock_b')], s: [0.7, 1], r: 2.6, shadow: 1 },
    { zone: 'field', n: 18, items: DEBRIS, s: [0.8, 1.2], r: 1, lane: 100, blast: 1, shadow: 1 }] }
};
const BY_BIOME = { mud: 'trenches', city: 'hive', forest: 'grove', foundry: 'foundry', snow: 'tundra', desert: 'canyon', breach: 'breach' };
function kitFor(map) { return (map && (KITS[map.theme] || KITS[BY_BIOME[map.biome]])) || null; }
export function decorFiles(map, man) {
  const k = kitFor(map), D = (man && man.decor) || {}; if (!k) return [];
  const packs = new Set(); for (const L of k.layers) for (const it of L.items) packs.add(it[0]);
  return [...packs].map(p => D[p] && D[p].file).filter(Boolean);
}

const _o = new THREE.Object3D(), _m = new THREE.Matrix4(), _c = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export class Decor {
  constructor(R, g, parent) {
    this.R = R; this.g = g; this.kit = kitFor(g.map); this.group = new THREE.Group(); parent.add(this.group); this.built = !this.kit; this.t = 0; this.U = { uT: { value: 0 } }; this.soft = []; this.meshes = [];
    if (this.kit) { const T = R.terrain; if (T) T.onCrater = (px, py, r) => this.blast(px, py, r); }
  }
  dispose() { for (const m of this.meshes) m.dispose(); for (const m of this.mats || []) m.dispose(); if (this.R.terrain && this.R.terrain.onCrater) this.R.terrain.onCrater = null; }
  update(dt) {
    this.t += dt; this.U.uT.value = this.t; if (this.built) return;
    this._wait = (this._wait || 0) - dt; if (this._wait > 0) return; this._wait = 0.4;
    const A = this.R.assets, D = A.man.decor || {}; let missing = false;
    for (const f of decorFiles(this.g.map, A.man)) if (A.models[f] === undefined) { A.load(f); missing = true; }
    if (missing || !this.R.terrain) return; this.built = true; this.build(A, D);
  }
  // ---------- placement ----------
  nodeOf(A, D, pack, node) {
    const d = D[pack]; const m = d && A.models[d.file]; if (!m) return null; const key = pack + '/' + node; this.nodeCache = this.nodeCache || {}; if (this.nodeCache[key] !== undefined) return this.nodeCache[key];
    const root = m.nodes[node.replace(/[^a-z0-9]/gi, '').toLowerCase()]; if (!root) return this.nodeCache[key] = null;
    root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); const parts = []; const box = new THREE.Box3();
    root.traverse(o => { if (o.isMesh) { const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); parts.push({ geo: o.geometry, mat: o.material, local }); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(local)); } });
    const size = box.getSize(new THREE.Vector3()); return this.nodeCache[key] = { key, pack, node, parts, size, long: size.z > size.x * 1.3 };
  }
  build(A, D) {
    const g = this.g, T = this.R.terrain, K = this.kit, map = g.map; const Wm = T.W * CS, Hm = T.H * CS; const R = rng((map.seed || 7) * 131 + 17);
    const lanes = (g.lanes || []).map(L => L.pts); const objs = g.objectives || []; const structs = g.structs || []; const props = g.props || []; const hqs = map.hq || [];
    const placed = []; const big = []; const out = new Map(); let wetCells = null;
    const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const l2 = dx * dx + dy * dy || 1; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / l2; t = clamp(t, 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
    const laneD = (x, y) => { let d = 1e9; for (const p of lanes) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segD(x, y, p[i], p[i + 1])); return d; };
    const OKT = new Set([T_.GROUND, T_.BRUSH, T_.CRATER, T_.MUD, T_.RUBBLE]);
    const cellOK = (x, z, wet) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS); const t = T.type(cx, cz); if (t < 0) return false; if (wet) return t === T_.GROUND || t === T_.BRUSH || t === T_.MUD; return OKT.has(t) && !T.claimed(cx, cz); };
    const clearOf = (xm, zm, r, lanePx) => {
      const x = xm / PX, y = zm / PX, rp = r / PX;
      if (lanePx && laneD(x, y) < lanePx + rp) return false;
      for (const o of objs) if (Math.hypot(o.x - x, o.y - y) < (o.r || 95) + 30 + rp) return false;
      for (const s of structs) if (Math.hypot(s.x - x, s.y - y) < (s.r || 24) * 2.2 + 40 + rp) return false;
      for (const h of hqs) if (Math.hypot(h.x - x, h.y - y) < 230 + rp) return false;
      for (const p of props) if (Math.hypot(p.x - x, p.y - y) < 34 + rp) return false;
      return true;
    };
    const free = (x, z, r) => { for (const p of placed) { const dd = p.r + r; if (Math.abs(p.x - x) < dd && Math.abs(p.z - z) < dd && Math.hypot(p.x - x, p.z - z) < dd * 0.85) return false; } return true; };
    const pick = items => { let s = 0; for (const it of items) s += it[2]; let v = R() * s; for (const it of items) { v -= it[2]; if (v <= 0) return it; } return items[items.length - 1]; };
    const add = (L, it, x, z, rotHint) => {
      const nd = this.nodeOf(A, D, it[0], it[1]); if (!nd) return false; const s = L.s[0] + R() * (L.s[1] - L.s[0]); const r = Math.max(L.r, Math.max(nd.size.x, nd.size.z) * 0.5 * s * (L.face ? 0.55 : 0.8));
      if (!free(x, z, r)) return false;
      let rot = R() * 6.283; if (L.face && rotHint !== undefined) rot = rotHint + (nd.long ? Math.PI / 2 : 0) + (R() - 0.5) * 0.5 + (R() < 0.5 ? Math.PI : 0);
      const hr = Math.min(r, 2.5); let y = T.groundAt(x, z); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; y = Math.min(y, T.groundAt(x + Math.cos(a) * hr, z + Math.sin(a) * hr)); }
      const sink = (L.shadow ? 0.12 : 0.03) * s + (nd.size.y > 3 ? 0.15 : 0);
      placed.push({ x, z, r }); if (L.shadow && r > 1.5) big.push({ x, z, r, node: it[1], s });
      const ck = it[0] + '/' + it[1] + '|' + (L.tint ? L.tint.join() : '') + '|' + (L.shadow ? Math.floor((x + 40) / 100) + ':' + (z < Hm / 2 ? 0 : 1) : '') + (L.sway ? 's' : '') + (L.shadow ? 'h' : '');
      let e = out.get(ck); if (!e) out.set(ck, e = { nd, L, list: [] }); e.list.push({ x, y: y - sink, z, rot, s, tilt: L.shadow ? 0 : (R() - 0.5) * 0.12, blast: !!L.blast });
      return true;
    };
    const borderPt = (side, d0, d1) => {
      const per = side === 'n' || side === 's' ? Wm : side === 'ew' ? Hm * 2 : (Wm + Hm) * 2; let u = R() * per; const d = d0 + R() * (d1 - d0); let sd = side;
      if (side === 'all') { if (u < Wm) sd = 'n'; else if (u < Wm * 2) { sd = 's'; u -= Wm; } else { sd = 'ew'; u -= Wm * 2; } }
      if (sd === 'n') return [u, -d, 0, u, CS * 0.5];
      if (sd === 's') return [u, Hm + d, 0, u, Hm - CS * 0.5];
      const east = u >= Hm; const zz = east ? u - Hm : u; return east ? [Wm + d, zz, Math.PI / 2, Wm - CS * 0.5, zz] : [-d, zz, Math.PI / 2, CS * 0.5, zz];
    };
    for (const L of K.layers) {
      const n0 = Math.round(L.n * (L.zone === 'border' ? 1.4 : 1)); let n = n0, tries = 0; const cl = L.cl || 1;
      while (n > 0 && tries++ < n0 * 30) {
        let x, z, rot; const it0 = pick(L.items);
        if (L.zone === 'border') {
          const p = borderPt(L.side, L.d[0], L.d[1]); [x, z, rot] = p; const ex = p[3], ez = p[4];
          if (!cellOK(ex, ez) && !cellOK(ex, ez, true)) continue; // keep clear of roads/rivers running off the map
          if (L.r > 2 && !clearOf(clamp(x, 1, Wm - 1), clamp(z, 1, Hm - 1), 0, 0)) continue;
        } else if (L.zone === 'edge') {
          x = R() * Wm; const d = L.d[0] + R() * (L.d[1] - L.d[0]); z = R() < 0.6 ? d : Hm - d; rot = 0;
          if (!cellOK(x, z) || !clearOf(x, z, L.r, L.lane)) continue;
        } else if (L.zone === 'field') {
          x = R() * Wm; z = R() * Hm; rot = 0; if (!cellOK(x, z) || !clearOf(x, z, L.r, L.lane)) continue;
          if (fbm(x * 0.05, z * 0.05, 2, map.seed || 7) < 0.45) continue; // patchy, not uniform
        } else if (L.zone === 'wet') {
          if (!wetCells) { wetCells = []; for (let cz = 0; cz < T.H; cz++) for (let cx = 0; cx < T.W; cx++) { const t0 = T.type(cx, cz); if (t0 !== T_.GROUND && t0 !== T_.BRUSH && t0 !== T_.MUD) continue; let wet = false; for (let dz = -2; dz <= 2 && !wet; dz++) for (let dx = -2; dx <= 2; dx++) { const t = T.type(cx + dx, cz + dz); if (t === T_.WATER || t === T_.SHALLOW) { wet = true; break; } } if (wet) wetCells.push(cx, cz); } }
          if (!wetCells.length) break; const wi = Math.floor(R() * wetCells.length / 2) * 2; x = (wetCells[wi] + R()) * CS; z = (wetCells[wi + 1] + R()) * CS; rot = 0;
          if (!clearOf(x, z, L.r, 50)) continue;
        } else if (L.zone === 'ring') {
          const hosts = big.filter(b => L.of.includes(b.node)); if (!hosts.length) break; const b = hosts[Math.floor(R() * hosts.length)];
          const a = R() * 6.283, rr = b.r * (0.55 + R() * 0.55); x = b.x + Math.cos(a) * rr; z = b.z + Math.sin(a) * rr; rot = 0;
          if (x > 0 && x < Wm && z > 0 && z < Hm && (!cellOK(x, z) || !clearOf(x, z, L.r, 120))) continue;
          if (add(L, it0, x, z, rot)) n--; continue;
        }
        if (!add(L, it0, x, z, rot)) continue; n--;
        for (let k = 1; k < cl && n > 0; k++) { const a = R() * 6.283, rr = L.r * (1.6 + R() * 2.2); const x2 = x + Math.cos(a) * rr, z2 = z + Math.sin(a) * rr;
          const inside = x2 > 0 && x2 < Wm && z2 > 0 && z2 < Hm; if (inside && (!cellOK(x2, z2, L.zone === 'wet') || !clearOf(x2, z2, L.r, L.lane || 60))) continue; if (add(L, pick(L.items), x2, z2)) n--; }
      }
    }
    this.instance(out, K);
  }
  // ---------- instancing / materials ----------
  material(src, L, K) {
    this.matCache = this.matCache || new Map(); const key = src.uuid + (L.sway ? 's' : '') + (L.tint ? L.tint.join() : ''); if (this.matCache.has(key)) return this.matCache.get(key);
    const m = src.clone(); const tint = L.tint || K.tint; if (tint && m.color) m.color.setRGB(tint[0], tint[1], tint[2]);
    if (m.transparent || m.alphaTest > 0 || (m.map && src.alphaTest > 0)) { m.transparent = false; m.alphaTest = Math.max(0.45, m.alphaTest); }
    m.envMapIntensity = 0.5; m.roughness = Math.max(m.roughness, 0.85); m.metalness = 0;
    const cap = !L.sway && K.cap, U = this.U, sway = L.sway;
    if (cap || sway) {
      m.onBeforeCompile = sh => {
        if (sway) { sh.uniforms.uT = U.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ipD = instanceMatrix[3].xyz; float swD = (sin(uT*1.6+ipD.x*0.37+ipD.z*0.29)*0.07+sin(uT*2.9+ipD.x*1.1)*0.03)*max(position.y,0.0); transformed.x += swD; transformed.z += swD*0.6;\n#endif'); }
        if (cap) { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n float capD = smoothstep(0.45, 0.85, dot(normal, normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(' + cap[0].toFixed(3) + ',' + cap[1].toFixed(3) + ',' + cap[2].toFixed(3) + ')*(0.75+0.5*diffuseColor.g), capD*' + cap[3].toFixed(3) + ');'); }
      };
      m.customProgramCacheKey = () => 'decor' + (sway ? 's' : '') + (cap ? cap.join() : '');
    }
    (this.mats = this.mats || []).push(m); this.matCache.set(key, m); return m;
  }
  instance(out, K) {
    const chunks = []; for (const [, e] of out) { const cells = new Map(); e.list.forEach((q, i) => { q._i = i; const ck = Math.floor(q.x / 48) + ',' + Math.floor(q.z / 48); if (!cells.has(ck)) cells.set(ck, []); cells.get(ck).push(q); }); for (const list of cells.values()) chunks.push({ nd: e.nd, L: e.L, list, total: e.list.length }); }
    for (const e of chunks) {
      const { nd, L, list } = e; const meshes = nd.parts.map(p => { const im = new THREE.InstancedMesh(p.geo, this.material(p.mat, L, K), list.length); im.castShadow = !!L.shadow; im.receiveShadow = true; im.userData.shared = true; im.userData.local = p.local; im.userData.key = nd.key; this.group.add(im); this.meshes.push(im); return im; });
      list.forEach((q, i) => {
        _o.position.set(q.x, q.y, q.z); _o.rotation.set(q.tilt, q.rot, q.tilt * 0.7); _o.scale.setScalar(q.s); _o.updateMatrix();
        const v = 0.86 + hash2(q._i, e.total, 5) * 0.28; _c.setRGB(v, v, v * (0.96 + hash2(q._i, 3, 9) * 0.08));
        for (const im of meshes) { _m.multiplyMatrices(_o.matrix, im.userData.local); im.setMatrixAt(i, _m); im.setColorAt(i, _c); }
        if (q.blast) this.soft.push({ x: q.x, z: q.z, i, meshes });
      });
      for (const im of meshes) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); }
    }
  }
  // shelling clears field growth
  blast(px, py, rpx) {
    const x = px * PX, z = py * PX, r = Math.max(0.8, rpx * PX * 1.1); const dirty = new Set();
    for (let k = this.soft.length - 1; k >= 0; k--) { const s = this.soft[k]; if (Math.abs(s.x - x) > r || Math.abs(s.z - z) > r || Math.hypot(s.x - x, s.z - z) > r) continue; for (const im of s.meshes) { im.setMatrixAt(s.i, ZERO); dirty.add(im); } this.soft.splice(k, 1); }
    for (const im of dirty) im.instanceMatrix.needsUpdate = true;
  }
}
// tile ids shared with the sim (js/world.js)
const T_ = typeof T !== 'undefined' ? T : { GROUND: 0, WALL: 1, WATER: 2, SHALLOW: 3, BRUSH: 11, CRATER: 12, MUD: 15, RUBBLE: 8 };
