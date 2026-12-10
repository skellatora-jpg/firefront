import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PX, CS, hash2, vnoise, fbm, clamp, lerp, sstep, rng, tex, noiseTex, waterNormalTex, disposeTree } from './util.js';

// layers: base, alt, road, floor, dug
export const THEMES = {
  mud: { L: ['mud', 'grass', 'cobble', 'planks', 'earth'], wall: 'w_concrete', wallTint: 0xb0aaa0, grass: 0x6a7040, grassN: 0.35, water: 0x3a4a3c, sun: [0.42, 0.9], sunCol: 0xffe2c0, sunI: 2.6, amb: 0x8090a8, ambI: 0.85, fog: 0x8e939a, fogD: 0.0075, sky: [9, 2.2], weather: 'rain' },
  city: { L: ['concrete', 'rubble', 'asphalt', 'cobble', 'earth'], wall: 'w_brick', wallTint: 0xb8b0a8, grass: 0, water: 0x2a3a48, sun: [0.3, -0.7], sunCol: 0xffc898, sunI: 2.8, amb: 0x7080a8, ambI: 0.8, fog: 0x7a7f90, fogD: 0.008, sky: [12, 2.5], weather: 'ash' },
  forest: { L: ['grass', 'grassrock', 'earth', 'cobble', 'earth'], wall: 'w_brick', wallTint: 0xc8d0c0, grass: 0x5a8a3a, grassN: 1, water: 0x2a6a7a, sun: [0.75, 0.5], sunCol: 0xfff0d0, sunI: 3.2, amb: 0x88b0a0, ambI: 0.9, fog: 0x9ab8a8, fogD: 0.0055, sky: [4, 1.2], weather: 'fireflies' },
  foundry: { L: ['ash', 'cracked', 'asphalt', 'concrete', 'rubble'], wall: 'w_metal', wallTint: 0xa09088, grass: 0, water: 0x2a2a2a, sun: [0.25, 1.2], sunCol: 0xff9860, sunI: 2.4, amb: 0x907068, ambI: 1.0, fog: 0x4a322a, fogD: 0.010, sky: [16, 3.5], weather: 'embers' },
  snow: { L: ['snow', 'rock', 'asphalt', 'concrete', 'earth'], wall: 'w_concrete', wallTint: 0xc0c8d0, grass: 0, water: 0x4a6a8a, sun: [0.35, -1.0], sunCol: 0xe8f0ff, sunI: 2.8, amb: 0xa0b8d8, ambI: 1.0, fog: 0xc0cede, fogD: 0.009, sky: [6, 1.5], weather: 'snow' },
  desert: { L: ['sand', 'cracked', 'cobble', 'cobble', 'earth'], wall: 'w_sandstone', wallTint: 0xe0c8a8, grass: 0, water: 0x3a7a8a, sun: [1.0, 0.3], sunCol: 0xfff0d8, sunI: 3.6, amb: 0xc0a888, ambI: 0.9, fog: 0xd8c098, fogD: 0.0055, sky: [8, 2.0], weather: 'dust' },
  breach: { L: ['ash', 'cracked', 'cobble', 'cobble', 'rubble'], wall: 'w_brick', wallTint: 0x9a80a8, grass: 0, water: 0x1a0a2a, sun: [0.3, 2.4], sunCol: 0xd8a0ff, sunI: 2.4, amb: 0x7a58a0, ambI: 0.85, fog: 0x3a2048, fogD: 0.010, sky: [14, 3.0], weather: 'embers' }
};
const TOD = { dawn: { sunI: 2.4, ambI: 0.8, exposure: 0.6 }, day: { sunI: 3.4, ambI: 0.95, exposure: 0.62 }, dusk: { sunI: 2.5, ambI: 0.75, exposure: 0.6 }, night: { sunI: 1.1, ambI: 0.7, exposure: 0.7, envI: 0.3 }, storm: { sunI: 1.5, ambI: 0.9, exposure: 0.58, envI: 0.4 } };
export function themeFor(map) {
  const t = THEMES[map.biome] || THEMES.mud; const o = Object.assign({}, t); const L = map.light;
  if (L) { const d = Math.PI / 180; if (L.sun) o.sun = [clamp(L.sun[1], 8, 85) * d, L.sun[0] * d]; if (L.sunCol) o.sunCol = L.sunCol; if (L.ambCol) o.amb = L.ambCol; if (L.fogCol) o.fog = L.fogCol; if (L.fogFar) o.fogD = clamp(1.5 / L.fogFar, 0.003, 0.02); if (L.tod && TOD[L.tod]) Object.assign(o, TOD[L.tod]); if (L.tod === 'night') o.sky = [2, 0.3]; if (L.tod === 'dusk' || L.tod === 'dawn') o.sky = [o.sky[0], 3]; }
  if (map.weather) o.weather = map.weather; o.sun = [Math.max(0.62, o.sun[0]), o.sun[1]]; return o;
}

const SUB = 3, PAD = 26, TRES = 4;
const WET = { river: 1, shallow: 0.9, mud: 0.75 };

// ---------- vector shapes built from map features (any angle) ----------
function segSD(px, pz, s) { const dx = s.bx - s.ax, dz = s.bz - s.az; const l2 = dx * dx + dz * dz || 1e-6; let t = ((px - s.ax) * dx + (pz - s.az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - s.ax - dx * t, pz - s.az - dz * t) - s.hw; }
function rectSD(px, pz, r) { const dx = px - r.cx, dz = pz - r.cz; const lx = Math.abs(dx * r.c + dz * r.s) - r.hx, lz = Math.abs(-dx * r.s + dz * r.c) - r.hz; const ox = Math.max(lx, 0), oz = Math.max(lz, 0); return Math.hypot(ox, oz) + Math.min(Math.max(lx, lz), 0); }
class Shapes {
  constructor(feats, world) {
    this.list = []; this.B = 6; this.buckets = new Map(); this.lines = []; this.buildings = [];
    for (const f of feats) {
      const k = f.k === 'river' ? 'river' : f.k;
      if (f.pts && f.pts.length >= 4) { const hw = Math.max(0.3, (f.w || 24) * PX / 2); const line = { k, f, hw, pts: [] }; for (let i = 0; i < f.pts.length; i += 2) line.pts.push([f.pts[i] * PX, f.pts[i + 1] * PX]); this.lines.push(line);
        for (let i = 0; i < line.pts.length - 1; i++) this.add({ k, hw, ax: line.pts[i][0], az: line.pts[i][1], bx: line.pts[i + 1][0], bz: line.pts[i + 1][1], seg: 1 }, 2.2);
        if (k === 'river' && f.banks) for (let i = 0; i < line.pts.length - 1; i++) this.add({ k: 'shallow', hw: hw + f.banks * PX, ax: line.pts[i][0], az: line.pts[i][1], bx: line.pts[i + 1][0], bz: line.pts[i + 1][1], seg: 1 }, 2.2);
        if (f.ford) for (const [x, y, r] of f.ford) this.add({ k: 'ford', hw: r * PX, ax: x * PX, az: y * PX, bx: x * PX, bz: y * PX, seg: 1 }, 2.2); }
      else if (f.k === 'building') { const rot = f.rot || 0; const r = { k: 'floor', cx: (f.x + f.w / 2) * PX, cz: (f.y + f.h / 2) * PX, hx: f.w * PX / 2, hz: f.h * PX / 2, c: Math.cos(rot), s: Math.sin(rot), rot, f }; this.add(r, 2.2); this.buildings.push(r); }
      else if (f.rect) { const [x, y, w, h] = f.rect; const rot = f.rot || 0; this.add({ k, cx: (x + w / 2) * PX, cz: (y + h / 2) * PX, hx: w * PX / 2, hz: h * PX / 2, c: Math.cos(rot), s: Math.sin(rot), f }, 2.2); }
      else if (f.r && f.x !== undefined) this.add({ k, hw: f.r * PX, ax: f.x * PX, az: f.y * PX, bx: f.x * PX, bz: f.y * PX, seg: 1, circle: 1 }, 2.2);
    }
  }
  add(s, m) { s.sd = s.seg ? segSD : rectSD; let x0, x1, z0, z1; if (s.seg) { x0 = Math.min(s.ax, s.bx) - s.hw - m; x1 = Math.max(s.ax, s.bx) + s.hw + m; z0 = Math.min(s.az, s.bz) - s.hw - m; z1 = Math.max(s.az, s.bz) + s.hw + m; } else { const r = Math.hypot(s.hx, s.hz) + m; x0 = s.cx - r; x1 = s.cx + r; z0 = s.cz - r; z1 = s.cz + r; }
    this.list.push(s); const B = this.B; for (let by = Math.floor(z0 / B); by <= Math.floor(z1 / B); by++) for (let bx = Math.floor(x0 / B); bx <= Math.floor(x1 / B); bx++) { const key = by * 4096 + bx; let a = this.buckets.get(key); if (!a) this.buckets.set(key, a = []); a.push(s); } }
  at(x, z) { return this.buckets.get(Math.floor(z / this.B) * 4096 + Math.floor(x / this.B)); }
}

export class Terrain {
  constructor(R, world) {
    this.R = R; this.world = world; this.W = world.W; this.H = world.H; this.theme = themeFor(world.map);
    this.GW = this.W + PAD * 2; this.GH = this.H + PAD * 2; this.seed = world.map.seed || 7;
    this.group = new THREE.Group(); this.statics = new THREE.Group(); this.group.add(this.statics);
    this.cellH = new Float32Array(this.GW * this.GH);
    this.VW = this.GW * SUB + 1; this.VH = this.GH * SUB + 1; this.hgt = new Float32Array(this.VW * this.VH);
    this.dent = new Float32Array(this.VW * this.VH);
    this.shapes = new Shapes(world.map.features || [], world); this.buildClaims();
    this.time = 0; this.rev = world.rev || 0; this.sig = this.signature();
    this.buildGround(); this.refresh(true);
  }
  signature() { const t = this.world.t; let s = 0; for (let i = 0; i < t.length; i += 3) s = (s * 31 + t[i]) | 0; return s; }
  type(cx, cy) { if (cx < 0 || cy < 0 || cx >= this.W || cy >= this.H) return -1; return this.world.t[cy * this.W + cx]; }
  typeM(x, z) { return this.type(Math.floor(x / CS), Math.floor(z / CS)); }
  elev(cx, cy) { const e = this.world.elev; if (!e) return 0; cx = clamp(cx, 0, this.W - 1); cy = clamp(cy, 0, this.H - 1); return e[cy * this.W + cx] * 1.5; }
  // cells covered by a vector shape are rendered from the vector, not from the cell
  buildClaims() {
    const W = this.W, H = this.H; const c = this.claim = new Uint8Array(W * H);
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) { const x = (cx + 0.5) * CS, z = (cy + 0.5) * CS; const a = this.shapes.at(x, z); if (!a) continue; for (const s of a) if (s.sd(x, z, s) < 1.3) { c[cy * W + cx] = 1; break; } }
  }
  claimed(cx, cy) { return cx >= 0 && cy >= 0 && cx < this.W && cy < this.H && this.claim[cy * this.W + cx]; }
  computeCells() {
    const { GW, GH, W, H, seed } = this;
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const cx = gx - PAD, cy = gy - PAD; const t = this.type(cx, cy);
      let h = this.elev(cx, cy) + (fbm(gx * 0.07, gy * 0.07, 3, seed) - 0.5) * 0.3;
      if (t < 0) { const d = Math.max(-cx, cx - (W - 1), -cy, cy - (H - 1), 0); const k = sstep(7, PAD, d); h += k * (3 + fbm(gx * 0.045, gy * 0.045, 4, seed + 5) * 13) + (fbm(gx * 0.2, gy * 0.2, 2, seed + 9) - 0.5) * 0.8 * sstep(0, 6, d); }
      else if (!this.claim[cy * W + cx] || t === T.CRATER || t === T.RUBBLE) switch (t) {
        case T.TRENCH: h -= 1.15; break; case T.CRATER: h -= 0.5; break; case T.WATER: h -= 1.2; break; case T.BRIDGE: h -= 1.2; break; case T.SHALLOW: h -= 0.5; break;
        case T.LAVA: h -= 0.9; break; case T.VOID: h -= 30; break; case T.MUD: h -= 0.14; break; case T.ICE: h -= 1.0; break; case T.ROAD: case T.FLOOR: case T.WALL: h = this.elev(cx, cy) + 0.03; break; case T.RUBBLE: h += 0.12; break;
      }
      this.cellH[gy * GW + gx] = h;
    }
  }
  cellBase(x, z) { const fx = x / CS + PAD - 0.5, fy = z / CS + PAD - 0.5; let x0 = Math.floor(fx), y0 = Math.floor(fy); let u = fx - x0, v = fy - y0; x0 = clamp(x0, 0, this.GW - 2); y0 = clamp(y0, 0, this.GH - 2); u = sstep(0, 1, clamp(u, 0, 1)); v = sstep(0, 1, clamp(v, 0, 1)); const c = this.cellH, i = y0 * this.GW + x0; return lerp(lerp(c[i], c[i + 1], u), lerp(c[i + this.GW], c[i + this.GW + 1], u), v); }
  // height change from vector shapes at a point (metres); also reports surface kind weights into `out`
  vector(x, z, base, out) {
    const a = this.shapes.at(x, z); let dig = 0, flat = 0; if (out) { out.road = out.floor = out.dug = out.wet = out.brush = out.lava = out.ice = 0; } if (!a) return base;
    let ford = 0; for (const s of a) if (s.k === 'ford') { const d = s.sd(x, z, s); if (d < 0.8) ford = Math.max(ford, sstep(0.8, -0.6, d)); }
    for (const s of a) {
      const d = s.sd(x, z, s); if (d > 2.2) continue;
      switch (s.k) {
        case 'trench': dig = Math.min(dig, -1.15 * sstep(0.3, -0.25, d)); if (out) out.dug = Math.max(out.dug, sstep(0.9, 0.1, d)); break;
        case 'river': { const k = sstep(0.7, -0.9, d); dig = Math.min(dig, lerp(-1.25, -0.5, ford) * k); if (out) { out.dug = Math.max(out.dug, sstep(1.4, 0.2, d) * 0.8); out.wet = Math.max(out.wet, sstep(1.2, 0, d)); } break; }
        case 'shallow': case 'ford': dig = Math.min(dig, -0.5 * sstep(0.7, -0.5, d)); if (out) { out.dug = Math.max(out.dug, sstep(0.8, 0, d) * 0.6); out.wet = Math.max(out.wet, sstep(0.8, 0, d) * 0.9); } break;
        case 'lava': dig = Math.min(dig, -0.95 * sstep(0.6, -0.5, d)); if (out) out.lava = Math.max(out.lava, sstep(1.6, 0, d)); break;
        case 'void': dig = Math.min(dig, -30 * sstep(0.3, -1.6, d)); if (out) out.lava = Math.max(out.lava, sstep(1, 0, d) * 0.5); break;
        case 'mud': dig = Math.min(dig, -0.14 * sstep(0.5, -0.3, d)); if (out) { out.dug = Math.max(out.dug, sstep(0.5, -0.2, d) * 0.7); out.wet = Math.max(out.wet, sstep(0.4, -0.2, d) * 0.75); } break;
        case 'crater': { const r = s.hw; if (d < 0) dig = Math.min(dig, -0.6 * (1 - Math.pow(1 + d / r, 2))); else if (d < 0.5) dig = Math.max(dig, 0) + 0; if (out) out.dug = Math.max(out.dug, sstep(0.6, -0.2, d)); break; }
        case 'road': flat = Math.max(flat, sstep(0.5, -0.3, d)); if (out) out.road = Math.max(out.road, sstep(0.25, -0.25, d)); break;
        case 'floor': flat = Math.max(flat, sstep(0.9, 0.2, d)); if (out) out.floor = Math.max(out.floor, sstep(0.35, 0.05, d)); break;
        case 'wall': case 'sandbag': flat = Math.max(flat, sstep(0.8, 0, d) * 0.7); if (out) out.dug = Math.max(out.dug, sstep(0.9, 0, d) * 0.5); break;
        case 'wire': if (out) out.dug = Math.max(out.dug, sstep(0.6, 0, d) * 0.5); break;
        case 'brush': if (out) out.brush = Math.max(out.brush, sstep(0.5, -0.5, d)); break;
        case 'rubble': if (out) out.dug = Math.max(out.dug, sstep(0.5, -0.3, d) * 0.75); break;
        case 'ice': dig = Math.min(dig, -1.0 * sstep(0.6, -0.6, d)); if (out) out.ice = Math.max(out.ice, sstep(0.5, -0.2, d)); break;
        case 'bridge': break;
      }
    }
    if (flat > 0) { const cx = Math.floor(x / CS), cy = Math.floor(z / CS); base = lerp(base, this.elevSmooth(x, z) + 0.03, flat); }
    return base + dig;
  }
  elevSmooth(x, z) { const e = this.world.elev; if (!e) return 0; const fx = clamp(x / CS - 0.5, 0, this.W - 1.001), fy = clamp(z / CS - 0.5, 0, this.H - 1.001); const x0 = fx | 0, y0 = fy | 0; let u = fx - x0, v = fy - y0; u = sstep(0, 1, u); v = sstep(0, 1, v); const i = y0 * this.W + x0; return lerp(lerp(e[i], e[i + 1], u), lerp(e[i + this.W], e[i + this.W + 1], u), v) * 1.5; }
  // metres -> ground height (terrain surface only)
  groundAt(x, z) {
    const st = CS / SUB; const fx = clamp((x + PAD * CS) / st, 0, this.VW - 1.001), fy = clamp((z + PAD * CS) / st, 0, this.VH - 1.001); const x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0; const h = this.hgt, i = y0 * this.VW + x0;
    return lerp(lerp(h[i], h[i + 1], u), lerp(h[i + this.VW], h[i + this.VW + 1], u), v);
  }
  // sim px -> height a unit stands at (bridge decks, ice)
  heightAt(px, py) {
    const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL); const t = this.type(cx, cy);
    if (t === T.BRIDGE) return this.elev(cx, cy) + 0.2; if (t === T.ICE) return Math.max(-0.26, this.groundAt(px * PX, py * PX));
    return this.groundAt(px * PX, py * PX);
  }
  buildGround() {
    const { VW, VH } = this; const g = new THREE.BufferGeometry(); const pos = new Float32Array(VW * VH * 3);
    const st = CS / SUB, ox = -PAD * CS, oz = -PAD * CS;
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const i = (y * VW + x) * 3; pos[i] = ox + x * st; pos[i + 2] = oz + y * st; }
    const idx = new Uint32Array((VW - 1) * (VH - 1) * 6); let k = 0;
    for (let y = 0; y < VH - 1; y++) for (let x = 0; x < VW - 1; x++) { const a = y * VW + x, b = a + 1, c = a + VW, d = c + 1; if ((x + y) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; } else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; } }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = g;
    const TW = this.TW = this.GW * TRES, TH = this.TH = this.GH * TRES; this.tintC = { width: TW, height: TH };
    this.splatArr = new Uint8Array(TW * TH * 4); this.tintArr = new Uint8Array(TW * TH * 4); this.scorchArr = new Float32Array(TW * TH); this.stainArr = null;
    const mk = arr => { const t = new THREE.DataTexture(arr, TW, TH, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; return t; };
    this.splatT = mk(this.splatArr); this.tintT = mk(this.tintArr);
    const L = this.theme.L; const U = this.uniforms = { uSplat: { value: this.splatT }, uTint: { value: this.tintT }, uNoise: { value: noiseTex() }, uOrg: { value: new THREE.Vector2(ox, oz) }, uSize: { value: new THREE.Vector2(this.GW * CS, this.GH * CS) } };
    for (let i = 0; i < 5; i++) { U['uD' + i] = { value: tex(L[i] + '_d', true) }; U['uN' + i] = { value: tex(L[i] + '_n', false) }; }
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN; uniform sampler2D uSplat,uTint,uNoise,uD0,uD1,uD2,uD3,uD4,uN0,uN1,uN2,uN3,uN4; uniform vec2 uOrg,uSize; float tW0; vec4 tSp; vec4 tTn; vec2 tUv;`)
        .replace('#include <map_fragment>', `
vec2 suv = (vWP.xz - uOrg) / uSize; vec4 nz = texture2D(uNoise, vWP.xz*0.045);
tSp = texture2D(uSplat, suv + (nz.rg-0.5)*0.0022); tTn = texture2D(uTint, suv + (nz.gb-0.5)*0.0012);
float slope = smoothstep(0.18,0.5,1.-vWN.y); tSp.a = max(tSp.a, slope); float sum = tSp.r+tSp.g+tSp.b+tSp.a; if(sum>1.) tSp/=sum;
tW0 = max(0.,1.-tSp.r-tSp.g-tSp.b-tSp.a); tUv = vWP.xz*0.26;
vec3 tc = texture2D(uD0,tUv).rgb*tW0 + texture2D(uD1,tUv*0.83).rgb*tSp.r + texture2D(uD2,tUv*1.2).rgb*tSp.g + texture2D(uD3,tUv*1.1).rgb*tSp.b + texture2D(uD4,tUv*0.9).rgb*tSp.a;
vec3 far = texture2D(uD0,tUv*0.13).rgb*tW0 + texture2D(uD1,tUv*0.11).rgb*tSp.r + texture2D(uD2,tUv*0.2).rgb*tSp.g + texture2D(uD3,tUv*0.2).rgb*tSp.b + texture2D(uD4,tUv*0.12).rgb*tSp.a;
float dd = smoothstep(18., 70., length(vViewPosition)); tc = mix(tc, far, dd*0.75);
float macro = texture2D(uNoise, vWP.xz*0.0061).b; tc *= 0.84+0.32*macro; tc *= tTn.rgb*2.;
diffuseColor.rgb *= tc;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.18, tTn.a);')
        .replace('#include <normal_fragment_maps>', `
vec3 nt = (texture2D(uN0,tUv).rgb*tW0 + texture2D(uN1,tUv*0.83).rgb*tSp.r + texture2D(uN2,tUv*1.2).rgb*tSp.g + texture2D(uN3,tUv*1.1).rgb*tSp.b + texture2D(uN4,tUv*0.9).rgb*tSp.a)*2.-1.;
vec3 wn = normalize(normalize(vWN) + vec3(nt.x,0.,-nt.y)*mix(1.1,0.25,tTn.a));
normal = normalize((viewMatrix*vec4(wn,0.)).xyz);`);
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.receiveShadow = true; this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.group.add(this.mesh);
  }
  updateHeights() {
    const { VW, VH } = this; const pos = this.geo.attributes.position.array; const st = CS / SUB, ox = -PAD * CS, oz = -PAD * CS; const H = this.hgt;
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
      const i = y * VW + x; const wx = ox + x * st, wz = oz + y * st; const t = this.typeM(wx, wz); const cl = this.claimed(Math.floor(wx / CS), Math.floor(wz / CS));
      const hard = t === T.ROAD || t === T.FLOOR || t === T.WALL || t === T.ICE;
      let h = this.vector(wx, wz, this.cellBase(wx, wz), null);
      h += (hard ? 0 : (vnoise(x * 0.9, y * 0.9, 3) - 0.5) * 0.07 + (t === T.RUBBLE || t === T.CRATER ? (hash2(x, y, 5) - 0.5) * 0.12 : 0)) + this.dent[i];
      H[i] = h; pos[i * 3 + 1] = h;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
  }
  paintSplat() {
    const { TW, TH, seed } = this; const d = this.splatArr, A = this.tintArr; const o = {}; const st = CS / TRES;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const wx = (x + 0.5) * st - PAD * CS, wz = (y + 0.5) * st - PAD * CS; const cx = Math.floor(wx / CS), cy = Math.floor(wz / CS); const t = this.type(cx, cy); const cl = t >= 0 && this.claim[cy * this.W + cx];
      let alt = 0, road = 0, floor = 0, dug = 0, r = 128, g = 128, b = 128, wet = 0;
      const n = fbm((wx / CS + PAD) * 0.11, (wz / CS + PAD) * 0.11, 3, seed + 3); alt = clamp((n - 0.47) * 4.5, 0, 1);
      if (!cl) switch (t) {
        case T.ROAD: road = 1; alt = 0; break; case T.FLOOR: case T.WALL: floor = 1; alt = 0; break; case T.BRIDGE: dug = 1; alt = 0; wet = 0.6; break;
        case T.TRENCH: dug = 1; alt = 0; r = g = b = 104; break; case T.SANDBAG: case T.WIRE: dug = 0.55; break;
        case T.MUD: dug = 0.7; alt = 0; r = 96; g = 88; b = 80; wet = 0.75; break; case T.SHALLOW: dug = 0.6; alt *= 0.3; r = 98; g = 100; b = 96; wet = 0.9; break; case T.WATER: dug = 0.8; alt = 0; r = 70; g = 78; b = 78; wet = 1; break;
        case T.BRUSH: alt = Math.max(alt, 0.5); r = 108; g = 136; b = 96; break; case T.LAVA: alt = 1; r = 150; g = 70; b = 40; break; case T.VOID: r = g = b = 40; break; case T.ICE: r = 170; g = 196; b = 230; wet = 1; alt = 0; break;
      }
      if (t === T.CRATER) { dug = 1; alt = 0; r = g = b = 84; } else if (t === T.RUBBLE) { dug = Math.max(dug, 0.75); alt = 0; }
      if (cl) { this.vector(wx, wz, 0, o); road = o.road; floor = o.floor * (1 - road); dug = Math.max(dug, o.dug * (1 - road) * (1 - floor)); const hardk = Math.max(road, floor, dug); alt *= 1 - hardk; if (o.brush > 0) { alt = Math.max(alt, o.brush * 0.5); r = lerp(r, 108, o.brush); g = lerp(g, 136, o.brush); b = lerp(b, 96, o.brush); }
        wet = o.wet; const dk = 1 - o.wet * 0.3 - o.dug * 0.14; r *= dk; g *= dk; b *= dk; if (o.lava > 0) { alt = Math.max(alt, o.lava); r = lerp(r, 150, o.lava); g = lerp(g, 70, o.lava); b = lerp(b, 40, o.lava); } if (o.ice > 0) { r = lerp(r, 170, o.ice); g = lerp(g, 196, o.ice); b = lerp(b, 230, o.ice); wet = Math.max(wet, o.ice); } }
      const i = (y * TW + x) * 4; d[i] = alt * 255; d[i + 1] = road * 255; d[i + 2] = floor * 255; d[i + 3] = dug * 255;
      const s = 1 - this.scorchArr[y * TW + x] * 0.78; A[i] = r * s; A[i + 1] = g * s; A[i + 2] = b * s; A[i + 3] = 255 * wet * s;
    }
    if (this.stains) for (const q of this.stains) this.stain(q[0], q[1], q[2], q[3], q[4], true);
    this.splatT.needsUpdate = true; this.tintT.needsUpdate = true;
  }
  scorch(px, py, rpx, a = 0.7) {
    const TW = this.TW, TH = this.TH; const k = TRES / CS; const cx = (px * PX + PAD * CS) * k, cy = (py * PX + PAD * CS) * k, r = Math.max(1.5, rpx * PX * k);
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(TH - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(TW - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy) / r; if (d > 1) continue; const add = (1 - d * d) * a * (0.6 + hash2(x, y, 9) * 0.5); const i = y * TW + x; const old = this.scorchArr[i]; const nv = Math.min(0.95, old + add * (1 - old)); const f = (1 - nv * 0.78) / (1 - old * 0.78); this.scorchArr[i] = nv;
      const o = i * 4; this.tintArr[o] *= f; this.tintArr[o + 1] *= f; this.tintArr[o + 2] *= f; this.tintArr[o + 3] *= f;
    }
    this.tintT.needsUpdate = true;
  }
  crater(px, py, rpx, depth = 0.35) {
    const st = CS / SUB; const cx = (px * PX + PAD * CS) / st, cy = (py * PX + PAD * CS) / st, r = Math.max(1.6, rpx * PX / st); const pos = this.geo.attributes.position.array;
    const ccx = Math.floor(px / CELL), ccy = Math.floor(py / CELL); const t = this.type(ccx, ccy); if (t === T.ROAD || t === T.FLOOR || t === T.BRIDGE || t === T.WATER || t === T.WALL || t === T.ICE || t === T.VOID || t === T.LAVA) { this.scorch(px, py, rpx * 1.2); return; }
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(this.VH - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(this.VW - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy) / r; if (d > 1) continue; const dz = -depth * (1 - d * d) + (d > 0.7 ? depth * 0.35 * (1 - Math.abs(d - 0.85) / 0.15) : 0); const i = y * this.VW + x; const nd = clamp(this.dent[i] + dz, -0.8, 0.3); const df = nd - this.dent[i]; pos[i * 3 + 1] += df; this.hgt[i] += df; this.dent[i] = nd;
    }
    this.geo.attributes.position.needsUpdate = true; this.normalsDirty = true; this.scorch(px, py, rpx * 1.3); if (this.onCrater) this.onCrater(px, py, rpx);
  }
  refresh(first) {
    this.computeCells(); this.updateHeights(); this.paintSplat(); this.buildStatics(); this.buildWater();
  }
  update(dt) {
    this.time += dt;
    if (this.normalsDirty && (this._nt = (this._nt || 0) + dt) > 0.4) { this._nt = 0; this.normalsDirty = false; this.geo.computeVertexNormals(); }
    this._ct = (this._ct || 0) + dt; if (this._ct > 0.5) { this._ct = 0; const s = this.world.rev !== undefined ? this.world.rev : this.signature(); const cur = this.world.rev !== undefined ? this.rev : this.sig; if (s !== cur) { this.rev = this.sig = s; this.refresh(); } }
    if (this.waterMat) { const n = this.waterMat.normalMap; n.offset.set(this.time * 0.012, this.time * 0.02); }
    if (this.lavaMat) this.lavaMat.uniforms.uT.value = this.time;
    if (this.grassU) this.grassU.uT.value = this.time;
  }
  // ---------- water / lava / ice ----------
  buildWater() {
    for (const k of ['water', 'lava', 'ice']) if (this[k]) { this.group.remove(this[k]); this[k].geometry.dispose(); this[k] = null; }
    const quads = (pred, yOf, grow) => {
      const P = [], I = [], Uv = []; const mark = new Uint8Array(this.W * this.H);
      for (let cy = 0; cy < this.H; cy++) for (let cx = 0; cx < this.W; cx++) if (pred(this.type(cx, cy))) for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < this.W && y < this.H) mark[y * this.W + x] = 1; }
      for (let cy = 0; cy < this.H; cy++) for (let cx = 0; cx < this.W; cx++) if (mark[cy * this.W + cx]) { const y = yOf(cx, cy), b = P.length / 3; P.push(cx * CS, y, cy * CS, (cx + 1) * CS, y, cy * CS, cx * CS, y, (cy + 1) * CS, (cx + 1) * CS, y, (cy + 1) * CS); Uv.push(cx, cy, cx + 1, cy, cx, cy + 1, cx + 1, cy + 1); I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv.map(v => v * 0.22), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
    };
    let g = quads(t => t === T.WATER || t === T.SHALLOW || t === T.BRIDGE, () => -0.36, 2);
    if (g) { if (!this.waterMat) this.waterMat = new THREE.MeshStandardMaterial({ color: this.theme.water, transparent: true, opacity: 0.86, roughness: 0.06, metalness: 0.35, normalMap: waterNormalTex(), normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.6 }); this.water = new THREE.Mesh(g, this.waterMat); this.water.receiveShadow = true; this.water.renderOrder = 1; this.group.add(this.water); }
    g = quads(t => t === T.ICE, () => -0.28, 2);
    if (g) { if (!this.iceMat) this.iceMat = new THREE.MeshStandardMaterial({ color: 0xcfe4f4, roughness: 0.12, metalness: 0.1, normalMap: tex('cracked_n', false), normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 1.4 }); this.ice = new THREE.Mesh(g, this.iceMat); this.ice.receiveShadow = true; this.group.add(this.ice); }
    g = quads(t => t === T.LAVA, () => -0.5, 2);
    if (g) {
      if (!this.lavaMat) this.lavaMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uN: { value: noiseTex() } }, vertexShader: 'varying vec2 vU; void main(){ vU = position.xz*0.09; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform float uT; uniform sampler2D uN; varying vec2 vU; void main(){ vec2 f = texture2D(uN, vU*0.6+vec2(uT*0.006,0.)).rg-0.5; float a = texture2D(uN, vU+f*0.35+vec2(0.,uT*0.012)).b; float b = texture2D(uN, vU*2.3-f*0.2-vec2(uT*0.02,0.)).g; float h = smoothstep(0.35,0.75,a*0.65+b*0.35); vec3 c = mix(vec3(0.05,0.02,0.015), vec3(2.6,0.55,0.06), pow(1.-h,2.2)); c += vec3(3.,1.6,0.3)*pow(1.-h,8.); gl_FragColor = vec4(c,1.); }' });
      this.lava = new THREE.Mesh(g, this.lavaMat); this.group.add(this.lava);
    }
  }
  // ---------- static world geometry: vector shapes first, cells as fallback ----------
  buildStatics() {
    const S = this.statics; for (const c of [...S.children]) { S.remove(c); disposeTree(c); }
    const R = rng(this.seed * 7 + 1); const W = this.W, H = this.H, t = this.world.t; const th = this.theme; const self = this;
    const wallG = [], capG = [], beamG = [], deckG = []; const bags = [], posts = [], coils = [], chunks = [], boards = [], tufts = [];
    // oriented box with world-scaled UVs. (x,z) centre, len along angle a, thickness, y0..y1
    const obox = (arr, x, z, a, len, thick, y0, y1, jag) => {
      const g = new THREE.BoxGeometry(len, y1 - y0, thick, Math.max(1, Math.round(len / 0.7)), 1, 1); const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal; const c = Math.cos(a), s = Math.sin(a); const my = (y0 + y1) / 2; const u0 = hash2(Math.round(x * 3), Math.round(z * 3), 7) * 5;
      for (let i = 0; i < p.count; i++) { const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i); let y = ly + my; const wx = x + lx * c - lz * s, wz = z + lx * s + lz * c; if (jag && ly > 0) y += (hash2(Math.round(wx * 2.2), Math.round(wz * 2.2), 4) - 0.5) * jag; p.setXYZ(i, wx, y, wz); const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i); if (Math.abs(ny) > 0.5) uv.setXY(i, wx * 0.4, wz * 0.4); else if (Math.abs(nz) > 0.5) uv.setXY(i, (lx + u0) * 0.4, y * 0.4); else uv.setXY(i, (lz + u0) * 0.4, y * 0.4); n.setXYZ(i, nx * c - nz * s, ny, nx * s + nz * c); }
      arr.push(g);
    };
    const cellIs = (x, z, k) => this.typeM(x, z) === k;
    const gy = (x, z) => this.groundAt(x, z);
    // --- buildings (any rotation): wall pieces along the 4 edges, kept only where the sim still has WALL
    const blds = (this.R.g && this.R.g.buildings) || [];
    for (const b of this.shapes.buildings) {
      const f = b.f; const live = blds.find(q => Math.abs(q.x - f.x) < 1 && Math.abs(q.y - f.y) < 1); const ruined = f.ruined || (live && (live.ruined || live.hp <= 0)); const tall = (f.tall || (live && live.tall)) ? 5.6 : 3.5; const e = this.elevSmooth(b.cx, b.cz) - 0.3; const c = b.c, s = b.s; const inset = 0.75; const hx = b.hx - inset, hz = b.hz - inset;
      const edges = [[-hx, -hz, hx, -hz], [hx, -hz, hx, hz], [hx, hz, -hx, hz], [-hx, hz, -hx, -hz]]; const tops = [];
      edges.forEach((E, ei) => { const len = Math.hypot(E[2] - E[0], E[3] - E[1]); const n = Math.max(1, Math.round(len / 1.0)); const a = Math.atan2((E[3] - E[1]) * c + (E[2] - E[0]) * s, (E[2] - E[0]) * c - (E[3] - E[1]) * s);
        for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; const lx = lerp(E[0], E[2], u), lz = lerp(E[1], E[3], u); const x = b.cx + lx * c - lz * s, z = b.cz + lx * s + lz * c; if (!cellIs(x, z, T.WALL)) { if (cellIs(x, z, T.RUBBLE)) for (let k = 0; k < 3; k++) chunks.push([x + (R() - 0.5), gy(x, z) + 0.1, z + (R() - 0.5), R() * 6, 0.25 + R() * 0.5]); continue; }
          const pl = len / n + 0.02; const hN = ruined ? 0.9 + fbm(x * 0.35 + ei * 9, z * 0.35, 2, this.seed) * (tall + 0.4) : tall; const win = !ruined && i % 3 === 1 && n > 2;
          if (win) { obox(wallG, x, z, a, pl, 0.5, e, e + 1.25); obox(wallG, x, z, a, pl, 0.5, e + 2.45, e + hN); obox(capG, x, z, a, pl * 0.96, 0.62, e + 1.2, e + 1.3); } else obox(wallG, x, z, a, pl, 0.5, e, e + hN, ruined ? 0.9 : 0);
          if (!ruined) obox(capG, x, z, a, pl + 0.04, 0.66, e + hN, e + hN + 0.14); if (i % 4 === 0 && !ruined) obox(capG, x, z, a, 0.34, 0.74, e, e + hN + 0.05);
        } });
      for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) { const x = b.cx + lx * c - lz * s, z = b.cz + lx * s + lz * c; if (cellIs(x, z, T.WALL)) obox(wallG, x, z, Math.atan2(s, c), 0.72, 0.72, e, e + (ruined ? 1.4 + R() * 2.4 : tall + 0.25), ruined ? 0.7 : 0); }
      if (!ruined) { const along = b.hx < b.hz; const L = along ? hz : hx, Wd = along ? hx : hz; const n = Math.max(2, Math.round(L * 2 / 2.4)); const ra = Math.atan2(s, c) + (along ? 0 : Math.PI / 2);
        for (let i = 0; i <= n; i++) { const o = lerp(-L, L, i / n); const lx = along ? 0 : o, lz = along ? o : 0; obox(beamG, b.cx + lx * c - lz * s, b.cz + lx * s + lz * c, ra, Wd * 2 + 0.5, 0.2, e + tall + 0.12, e + tall + 0.38); }
        obox(beamG, b.cx, b.cz, ra + Math.PI / 2, L * 2 + 0.4, 0.2, e + tall + 0.38, e + tall + 0.56);
        for (const [u, v] of [[-0.5, -0.48], [0.52, 0.5]]) { if (hash2(f.x | 0, f.y | 0, (u * 10) | 0) < 0.3) continue; const lx = hx * u, lz = hz * v; obox(beamG, b.cx + lx * c - lz * s, b.cz + lx * s + lz * c, Math.atan2(s, c), hx * 0.92, hz * 0.96, e + tall + 0.56, e + tall + 0.66); } }
    }
    // --- polyline walls / sandbags / wire / bridges (any angle)
    for (const L of this.shapes.lines) {
      const k = L.k; if (k !== 'wall' && k !== 'sandbag' && k !== 'wire' && k !== 'bridge') continue;
      for (let i = 0; i < L.pts.length - 1; i++) { const [ax, az] = L.pts[i], [bx, bz] = L.pts[i + 1]; const len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue; const a = Math.atan2(bz - az, bx - ax); const dx = (bx - ax) / len, dz = (bz - az) / len;
        if (k === 'wall') { const n = Math.max(1, Math.round(len / 1.1)); const thick = clamp(L.hw * 2 * 0.55, 0.45, 1.1); for (let j = 0; j < n; j++) { const u = (j + 0.5) / n; const x = ax + dx * len * u, z = az + dz * len * u; if (!cellIs(x, z, T.WALL)) continue; const e = gy(x, z) - 0.25; const hN = 2.15 + (j % 2 ? 0.34 : 0); obox(wallG, x, z, a, len / n + 0.03, thick, e, e + hN); obox(capG, x, z, a, len / n + 0.05, thick + 0.14, e + hN, e + hN + 0.1); }
          obox(wallG, ax, az, a, thick + 0.2, thick + 0.2, gy(ax, az) - 0.25, gy(ax, az) + 2.7); if (i === L.pts.length - 2) obox(wallG, bx, bz, a, thick + 0.2, thick + 0.2, gy(bx, bz) - 0.25, gy(bx, bz) + 2.7); }
        else if (k === 'sandbag') { const n = Math.max(1, Math.round(len / 0.5)); for (let l = 0; l < 3; l++) for (let j = 0; j < n - (l === 2 ? 1 : 0); j++) { const u = (j + 0.5 + (l % 2) * 0.5) / n; const x = ax + dx * len * u + (R() - 0.5) * 0.05, z = az + dz * len * u + (R() - 0.5) * 0.05; if (!cellIs(x, z, T.SANDBAG)) continue; bags.push([x, gy(x, z) + 0.1 + l * 0.2, z, -a + (R() - 0.5) * 0.2, 0.9 + R() * 0.2]); } }
        else if (k === 'wire') { const n = Math.max(1, Math.round(len / CS)); for (let j = 0; j < n; j++) { const u = (j + 0.5) / n; const x = ax + dx * len * u, z = az + dz * len * u; if (!cellIs(x, z, T.WIRE)) continue; const y = gy(x, z); posts.push([x - dx * len / n / 2, y, z - dz * len / n / 2, R() * 3]); coils.push([x, y + 0.42, z, -a, len / n / CS]); } }
        else if (k === 'bridge') { const e = this.elevSmooth((ax + bx) / 2, (az + bz) / 2); const hw = L.hw; obox(deckG, (ax + bx) / 2, (az + bz) / 2, a, len + 1.2, hw * 2, e + 0.02, e + 0.2); const n = Math.max(2, Math.round(len / 1.5)); for (let j = 0; j <= n; j++) for (const sd of [-1, 1]) { const x = ax + dx * len * j / n - dz * hw * sd * 0.96, z = az + dz * len * j / n + dx * hw * sd * 0.96; obox(deckG, x, z, a, 0.16, 0.16, e + 0.1, e + 1.05); } for (const sd of [-1, 1]) obox(deckG, (ax + bx) / 2 - dz * hw * sd * 0.96, (az + bz) / 2 + dx * hw * sd * 0.96, a, len + 0.3, 0.1, e + 0.95, e + 1.05); }
      }
    }
    // --- trench duckboards along trench polylines
    for (const L of this.shapes.lines) if (L.k === 'trench') for (let i = 0; i < L.pts.length - 1; i++) { const [ax, az] = L.pts[i], [bx, bz] = L.pts[i + 1]; const len = Math.hypot(bx - ax, bz - az); const a = Math.atan2(bz - az, bx - ax); const n = Math.floor(len / 1.6); for (let j = 0; j < n; j++) { if (R() < 0.25) continue; const u = (j + 0.5) / n; const x = lerp(ax, bx, u), z = lerp(az, bz, u); if (!cellIs(x, z, T.TRENCH)) continue; boards.push([x, gy(x, z) + 0.05, z, -a, 0, Math.min(1, L.hw * 2 / 1.5 * 0.8)]); } }
    // --- cell fallback for anything not described by a vector
    const used = new Uint8Array(W * H); const boxes = [];
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      if (t[cy * W + cx] !== T.WALL || used[cy * W + cx] || this.claim[cy * W + cx]) continue; const maxL = 5;
      let w = 1; while (w < maxL && cx + w < W && t[cy * W + cx + w] === T.WALL && !used[cy * W + cx + w] && !this.claim[cy * W + cx + w]) w++;
      let h = 1; if (w === 1) while (h < maxL && cy + h < H && t[(cy + h) * W + cx] === T.WALL && !used[(cy + h) * W + cx] && !this.claim[(cy + h) * W + cx]) h++;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) used[(cy + y) * W + cx + x] = 1; const e = this.elev(cx, cy) - 0.25; const hh = 2.1 + R() * 0.3;
      obox(wallG, (cx + w / 2) * CS, (cy + h / 2) * CS, 0, w * CS, h * CS, e, e + hh); obox(capG, (cx + w / 2) * CS, (cy + h / 2) * CS, 0, w * CS + 0.14, h * CS + 0.14, e + hh, e + hh + 0.1);
    }
    const isT = (cx, cy, k) => cx >= 0 && cy >= 0 && cx < W && cy < H && t[cy * W + cx] === k;
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      const k = t[cy * W + cx]; const x = (cx + 0.5) * CS, z = (cy + 0.5) * CS; const cl = this.claim[cy * W + cx];
      if (k === T.SANDBAG && !cl) { const ax = isT(cx - 1, cy, k) || isT(cx + 1, cy, k) || !(isT(cx, cy - 1, k) || isT(cx, cy + 1, k)); for (let l = 0; l < 3; l++) { const n = 3 - (l === 2 ? 1 : 0); for (let i = 0; i < n; i++) { const o = (i + 0.5 + (l % 2) * 0.5) / 3 * CS - CS / 2; const bx = ax ? x + o : x + (R() - 0.5) * 0.06, bz = ax ? z + (R() - 0.5) * 0.06 : z + o; bags.push([bx, gy(bx, bz) + 0.1 + l * 0.2, bz, ax ? (R() - 0.5) * 0.2 : Math.PI / 2 + (R() - 0.5) * 0.2, 0.9 + R() * 0.2]); } } }
      else if (k === T.WIRE && !cl) { const ax = isT(cx - 1, cy, k) || isT(cx + 1, cy, k) || !(isT(cx, cy - 1, k) || isT(cx, cy + 1, k)); const y = gy(x, z); posts.push([x, y, z, R() * 3]); coils.push([x, y + 0.42, z, ax ? 0 : Math.PI / 2, 1]); }
      else if (k === T.RUBBLE) { for (let i = 0; i < 6; i++) { const bx = x + (R() - 0.5) * CS, bz = z + (R() - 0.5) * CS; chunks.push([bx, gy(bx, bz) + 0.05, bz, R() * 6, 0.18 + R() * R() * 0.6]); } }
      else if (k === T.TRENCH && !cl) { if (((cx + cy) & 1) === 0 || R() < 0.5) boards.push([x + (R() - 0.5) * 0.2, gy(x, z) + 0.04, z + (R() - 0.5) * 0.2, (isT(cx - 1, cy, k) || isT(cx + 1, cy, k)) ? 0 : Math.PI / 2, 0, 1]); }
      else if (k === T.BRIDGE && !cl) { boards.push([x, this.elev(cx, cy) + 0.12, z, isT(cx - 1, cy, k) || isT(cx + 1, cy, k) ? 0 : Math.PI / 2, 1, 1]); }
      if (th.grass && (k === T.GROUND || k === T.BRUSH)) { const dens = (k === T.BRUSH ? 9 : (fbm(cx * 0.11 + 9, cy * 0.11, 3, this.seed + 3) > 0.47 ? 3 : 0.6)) * th.grassN; const n = Math.floor(dens) + (R() < dens % 1 ? 1 : 0); for (let i = 0; i < n; i++) { const bx = x + (R() - 0.5) * CS, bz = z + (R() - 0.5) * CS; if (cl && k !== T.BRUSH) { const a = this.shapes.at(bx, bz); let near = false; if (a) for (const s of a) if (s.k !== 'brush' && s.sd(bx, bz, s) < 0.5) { near = true; break; } if (near) continue; } tufts.push([bx, gy(bx, bz), bz, R() * 6, (k === T.BRUSH ? 0.75 : 0.34) * (0.7 + R() * 0.7)]); } }
    }
    const addMerged = (arr, mat) => { if (!arr.length) return null; const g = mergeGeometries(arr); for (const q of arr) q.dispose(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; S.add(m); return m; };
    addMerged(wallG, new THREE.MeshStandardMaterial({ map: tex(th.wall + '_d', true), normalMap: tex(th.wall + '_n', false), color: th.wallTint, roughness: 0.95, metalness: th.wall === 'w_metal' ? 0.35 : 0, envMapIntensity: 0.3 }));
    addMerged(capG, new THREE.MeshStandardMaterial({ map: tex(th.wall + '_d', true), normalMap: tex(th.wall + '_n', false), color: new THREE.Color(th.wallTint).multiplyScalar(0.78), roughness: 0.95, metalness: th.wall === 'w_metal' ? 0.35 : 0, envMapIntensity: 0.3 }));
    this.roofs = addMerged(beamG, new THREE.MeshStandardMaterial({ map: tex('w_metal_d', true), normalMap: tex('w_metal_n', false), color: 0x8a8480, roughness: 0.7, metalness: 0.6 }));
    addMerged(deckG, new THREE.MeshStandardMaterial({ map: tex('planks_d', true), normalMap: tex('planks_n', false), color: 0x9a8a78, roughness: 0.9 }));
    const inst = (geo, mat, arr, fn, shadow = true) => { if (!arr.length) return null; const m = new THREE.InstancedMesh(geo, mat, arr.length); const o = new THREE.Object3D(); arr.forEach((a, i) => { fn(o, a); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); S.add(m); return m; };
    const bg = new THREE.SphereGeometry(0.27, 10, 7); { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const e = 1 + (hash2(Math.round(x * 20), Math.round(z * 20), 2) - 0.5) * 0.12; p.setXYZ(i, Math.sign(x) * Math.pow(Math.abs(x) / 0.27, 0.6) * 0.27 * e, y * 0.42, Math.sign(z) * Math.pow(Math.abs(z) / 0.27, 0.7) * 0.15 * e); } bg.computeVertexNormals(); }
    inst(bg, new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1, map: tex('sand_d', true), normalMap: tex('w_concrete_n', false) }), bags, (o, a) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(0, a[3], 0); o.scale.setScalar(a[4]); });
    const pg = new THREE.BoxGeometry(0.07, 1.1, 0.07); pg.translate(0, 0.4, 0);
    const metal = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.6, metalness: 0.8 });
    inst(pg, metal, posts, (o, a) => { o.position.set(a[0], a[1], a[2]); o.rotation.set((a[3] % 1 - 0.5) * 0.25, a[3], 0); o.scale.setScalar(1); });
    class Helix extends THREE.Curve { getPoint(u, v = new THREE.Vector3()) { const a = u * Math.PI * 2 * 5; return v.set((u - 0.5) * CS * 1.02, Math.sin(a) * 0.3, Math.cos(a) * 0.3); } }
    const cg = new THREE.TubeGeometry(new Helix(), 60, 0.012, 3, false);
    inst(cg, metal, coils, (o, a) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(0, a[3], 0); o.scale.set(a[4] || 1, 1, 1); }, false);
    const rg = new THREE.DodecahedronGeometry(1, 0); { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.6); rg.computeVertexNormals(); }
    inst(rg, new THREE.MeshStandardMaterial({ color: new THREE.Color(th.wallTint).multiplyScalar(0.8), roughness: 0.95, map: tex('rubble_d', true), flatShading: true }), chunks, (o, a) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(a[3], a[3] * 2, a[3] * 3); o.scale.setScalar(a[4]); });
    const slats = []; for (let i = 0; i < 6; i++) { const s = new THREE.BoxGeometry(0.2, 0.05, 1.25); s.translate(-0.62 + i * 0.25, 0.03, 0); slats.push(s); } for (const zz of [-0.45, 0.45]) { const s = new THREE.BoxGeometry(1.5, 0.06, 0.1); s.translate(0, -0.02, zz); slats.push(s); }
    inst(mergeGeometries(slats), new THREE.MeshStandardMaterial({ map: tex('planks_d', true), normalMap: tex('planks_n', false), color: 0x9a8a78, roughness: 0.9 }), boards, (o, a) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(0, a[3], 0); o.scale.set(1.02, a[4] ? 2 : 1, (a[4] ? 1.25 : 1) * (a[5] || 1)); });
    if (tufts.length) {
      const blades = []; for (let i = 0; i < 3; i++) { const q = new THREE.PlaneGeometry(1, 1, 1, 2); q.translate(0, 0.5, 0); q.rotateY(i * Math.PI / 3); blades.push(q); }
      const gg = mergeGeometries(blades); { const nn = gg.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); } this.grassU = this.grassU || { uT: { value: 0 } };
      const gm = new THREE.MeshLambertMaterial({ map: grassTex(), alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(th.grass).multiplyScalar(2.8) });
      gm.onBeforeCompile = sh => { sh.uniforms.uT = this.grassU.uT; sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal = normal;'); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip = instanceMatrix[3].xyz; float sw = sin(uT*1.7+ip.x*0.4+ip.z*0.3)*0.12+sin(uT*3.1+ip.x*1.3)*0.05; transformed.x += sw*position.y; transformed.z += sw*0.6*position.y; float cd = distance(ip, cameraPosition); transformed *= 1.0 - smoothstep(34.0, 52.0, cd);\n#endif'); };
      const cells = new Map(); tufts.forEach((a, i) => { a.push(i); const ck = Math.floor(a[0] / 40) + ',' + Math.floor(a[2] / 40); if (!cells.has(ck)) cells.set(ck, []); cells.get(ck).push(a); }); const col = new THREE.Color();
      for (const arr of cells.values()) { const gi = inst(gg, gm, arr, (o, a) => { o.position.set(a[0], a[1] - 0.03, a[2]); o.rotation.set(0, a[3], 0); o.scale.set(a[4] * 1.5, a[4], a[4] * 1.5); }, false); gi.receiveShadow = false; arr.forEach((a, j) => { const i = a[a.length - 1]; const v = 0.75 + hash2(i, 7, 1) * 0.5; gi.setColorAt(j, col.setRGB(v, v * (0.9 + hash2(i, 3, 2) * 0.2), v * 0.85)); }); }
    }
  }
}
let _gt = null;
function grassTex() {
  if (_gt) return _gt; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const r = rng(5);
  for (let i = 0; i < 46; i++) { const bx = 10 + r() * 108, h = 50 + r() * 74, lean = (r() - 0.5) * 46, w = 2.5 + r() * 3.5; const g = x.createLinearGradient(0, 128, 0, 128 - h); const v = 150 + r() * 80 | 0; g.addColorStop(0, `rgb(${v * 0.75 | 0},${v * 0.78 | 0},${v * 0.7 | 0})`); g.addColorStop(1, `rgb(${Math.min(255, v + 40)},${Math.min(255, v + 40)},${v})`); x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, 128); x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h); x.quadraticCurveTo(bx + lean * 0.4 + w, 128 - h * 0.5, bx + w, 128); x.fill(); }
  const id = x.getImageData(0, 0, 128, 128), d = id.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 200; d[i + 1] = 205; d[i + 2] = 180; } else if (d[i + 3] < 255) { d[i + 3] = d[i + 3] > 100 ? 255 : 0; }
  _gt = new THREE.DataTexture(new Uint8Array(d.buffer), 128, 128, THREE.RGBAFormat); _gt.flipY = true; _gt.colorSpace = THREE.SRGBColorSpace; _gt.magFilter = THREE.LinearFilter; _gt.minFilter = THREE.LinearMipmapLinearFilter; _gt.generateMipmaps = true; _gt.needsUpdate = true; return _gt;
}
Terrain.prototype.stain = function (px, py, rpx, a, rgb, replay) {
  const TW = this.TW, TH = this.TH; const k = TRES / CS; const cx = (px * PX + PAD * CS) * k, cy = (py * PX + PAD * CS) * k, r = Math.max(1.2, rpx * PX * k); if (!replay) { (this.stains = this.stains || []).push([px, py, rpx, a, rgb]); if (this.stains.length > 150) this.stains.shift(); }
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(TH - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(TW - 1, Math.ceil(cx + r)); x++) { const d = Math.hypot(x - cx, y - cy) / r; if (d > 1) continue; const f = (1 - d) * a * (0.5 + hash2(x, y, 4) * 0.5); const o = (y * TW + x) * 4; for (let c = 0; c < 3; c++) this.tintArr[o + c] = lerp(this.tintArr[o + c], rgb[c], f); }
  this.tintT.needsUpdate = true;
};
