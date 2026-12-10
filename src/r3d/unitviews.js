import * as THREE from 'three';
import { PX, clamp, lerp } from './util.js';
import { norm } from './assets.js';
import { Ragdoll } from './ragdoll.js';

// rotor nodes that are not spinning blades: VTOL engine pods tilt with speed, drone limbs sway
// natural ground speed (m/s at timeScale 1) of walk/run: how fast the planted foot slides back under the body
function measureStride(obj, m, B, h) {
  const out = {}; const fl = B.footl || B.leftfoot || B.mixamorigleftfoot, fr = B.footr || B.rightfoot || B.mixamorigrightfoot; if (!fl || !fr) return out;
  const mx = new THREE.AnimationMixer(obj); const p = new THREE.Vector3();
  for (const n of ['walk', 'run']) { const c = m.clips[n]; if (!c) continue; const a = mx.clipAction(c); a.play(); const N = Math.max(48, Math.round(c.duration * 40)), dt = c.duration / N; const S = [[], []];
    for (let i = 0; i <= N; i++) { mx.setTime(dt * i); obj.updateMatrixWorld(true); [fl, fr].forEach((f, k) => { f.getWorldPosition(p); obj.worldToLocal(p); S[k].push([p.y, p.z]); }); }
    const v = [];
    for (const F of S) { const ylo = Math.min(...F.map(q => q[0])); const g = ylo + 0.05 * (h || 1.8);
      for (let i = 1; i < F.length; i++) if (F[i][0] < g && F[i - 1][0] < g) { const d = F[i - 1][1] - F[i][1]; if (d > 0) v.push(d / dt); } }
    a.stop(); mx.uncacheAction(c); if (v.length > 4) { v.sort((x, y) => x - y); out[n] = v[Math.floor(v.length / 2)]; } }
  mx.stopAllAction(); return out;
}
export const ROTOR_MODE = { human_vulture: 'tilt', alien_drone: 'sway' };
const SIDE_COL = [0x4aa8ff, 0xff5a4a, 0xc8c8a0];
// faint team-coloured rim light on unit silhouettes: keeps soldiers readable on dark ground and tells the sides apart
const RIM = new Map(), RIM_K = [0.3, 0.32]; let RIM_ON = true;
function rimMat(m, side) {
  if (!m || side > 1 || !m.isMeshStandardMaterial) return m; const key = m.uuid + ':' + side; let r = RIM.get(key); if (r) return r;
  r = m.clone(); const c = new THREE.Color(SIDE_COL[side]).multiplyScalar(RIM_ON ? RIM_K[side] : 0); r.userData.rimU = { value: c };
  r.onBeforeCompile = sh => { sh.uniforms.uRim = r.userData.rimU; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);'); };
  r.customProgramCacheKey = () => 'rim'; RIM.set(key, r); return r;
}
export function setRim(on) { RIM_ON = !!on; for (const [k, r] of RIM) { const side = +k.split(':')[1]; r.userData.rimU.value.set(SIDE_COL[side]).multiplyScalar(on ? RIM_K[side] : 0); } }
const _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _pq2 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _o = new THREE.Object3D();

function placeholder(def, side) {
  const h = 1.7 * (def.art && def.art.scale || 1) * (def.vehicle ? 1.3 : 1), r = Math.max(0.25, def.size * 1.3 * PX * 0.7);
  const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.2, h - r * 2), 4, 10), new THREE.MeshStandardMaterial({ color: SIDE_COL[side] || 0x888888, roughness: 0.7 })); m.position.y = h / 2 + (def.fly ? 5 : 0); m.castShadow = true; g.add(m); g.userData.placeholder = true; return g;
}

class View {
  constructor(V, u) {
    this.V = V; this.u = u; this.key = u.def.faction ? u.def.faction + '_' + u.def.id : (u.def.key || u.def.id); this.root = new THREE.Group(); this.yaw = u.side === 1 ? -Math.PI / 2 : Math.PI / 2; this.lx = u.x; this.ly = u.y; this.spd = 0; this.state = ''; this.atkPrev = 0; this.model = null; this.dead = false; this.fade = 1; this.h = 1.8; this.rotors = []; this.wheels = [];
    this.root.position.set(u.x * PX, 0, u.y * PX); V.group.add(this.root); this.tryModel();
  }
  tryModel() {
    const A = this.V.R.assets; const info = A.unitInfo(this.key); const m = info ? A.getUnit(this.key) : null;
    if (m) {
      if (this.obj) this.root.remove(this.obj); this.obj = A.clone(m); this.model = m; this.info = info; this.root.add(this.obj); this.h = info.height || 1.8;
      this.mixer = new THREE.AnimationMixer(this.obj); this.actions = {}; for (const k in m.clips) { const a = this.mixer.clipAction(m.clips[k]); this.actions[k] = a; if (['attack', 'kneelfire', 'hit', 'death', 'death2', 'melee', 'throw'].includes(k)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
      this.nodes = {}; this.bones = {}; const sd = this.u.side; this.obj.traverse(o => { const n = norm(o.name); if (o.isBone) this.bones[n] = o; this.nodes[n] = o; if (o.isSkinnedMesh) o.frustumCulled = false; if (o.isMesh && sd < 2) o.material = Array.isArray(o.material) ? o.material.map(x => rimMat(x, sd)) : rimMat(o.material, sd); });
      this.turret = this.nodes.turret || null; this.rotors = Object.keys(this.nodes).filter(k => k.startsWith('rotor')).map(k => this.nodes[k]); this.wheels = Object.keys(this.nodes).filter(k => k.startsWith('wheel')).map(k => this.nodes[k]);
      if (!m.stride) m.stride = measureStride(this.obj, m, this.bones, this.h);
      this.muzzle = this.nodes.muzzle || null; this.muzzle2 = this.nodes.muzzle2 || null; this.mzi = 0; this.play(this.actions.idle ? 'idle' : Object.keys(this.actions)[0], 0); if (this.mixer) this.mixer.update(Math.random() * 2);
    } else if (!this.obj) { this.obj = placeholder(this.u.def, this.u.side); this.root.add(this.obj); this.h = 1.7; this.waiting = !!info; if (info) this.obj.visible = false; }
  }
  play(name, fade = 0.18, ts = 1) {
    if (!this.actions) return; let a = this.actions[name]; if (!a) { const alt = { run: 'walk', aim: 'idle', kneel: 'aim', kneelfire: 'attack', death2: 'death', hit: null, melee: 'attack', throw: 'attack' }[name]; if (alt) { name = alt; a = this.actions[alt]; } } if (!a) return;
    if (this.cur === a) { a.timeScale = ts; return; }
    a.reset(); a.timeScale = ts; a.setEffectiveWeight(1); a.play(); if (this.cur && fade > 0) a.crossFadeFrom(this.cur, fade, false); else if (this.cur) this.cur.stop(); this.cur = a; this.curName = name;
  }
  muzzlePos(out) { if (this.muzzle) { const m = this.muzzle2 && (this.mzi++ & 1) ? this.muzzle2 : this.muzzle; m.getWorldPosition(out); return out; } out.copy(this.root.position); out.y += this.h * 0.75 + (this.obj && this.obj.userData.placeholder && this.u.def.fly ? 5 : 0); return out; }
  headPos(out) { const hb = this.bones && this.bones.head; if (hb) return hb.getWorldPosition(out); out.copy(this.root.position); out.y += this.h * 0.9; return out; }
  update(dt, T) {
    const u = this.u, V = this.V; if (this.waiting && !this.model) { const m = V.R.assets.getUnit(this.key); if (m) { this.waiting = false; this.tryModel(); } else if (m === null && this.obj && V.R.assets.models[V.R.assets.unitFile(this.key)] === null) { this.waiting = false; this.obj.visible = true; } }
    if (this.dead) return this.updateDead(dt, T);
    const x = u.x * PX, z = u.y * PX; const dx = u.x - this.lx, dy = u.y - this.ly; const inst = Math.hypot(dx, dy) * PX / Math.max(dt, 1e-3); this.spd = lerp(this.spd, Math.min(inst, 14), 1 - Math.exp(-dt * 8)); this.lx = u.x; this.ly = u.y;
    let ty = T.heightAt(u.x, u.y); if (u.def.fly || u.mode === 1) ty = Math.max(ty, 0); const air = (u.zz !== undefined ? u.zz : 0);
    const kb = (!u.def.fly && u.z > 0) ? u.z * PX : 0;
    this.root.position.set(x, lerp(this.root.position.y, ty, 1 - Math.exp(-dt * 14)) , z); if (Math.abs(this.root.position.y - ty) > 3) this.root.position.y = ty; this.lift = kb;
    // flyers: each holds its own altitude band and bobs gently, so a swarm isn't a flat sheet
    let fy = 0; if (u.def.fly && !this.dead) { if (this.altOff === undefined) { const r = Math.sin((u.id || 1) * 12.9898) * 43758.5453; const f = r - Math.floor(r); const hv = (this.info && this.info.hover) || 2; this.altOff = (f - 0.35) * Math.max(1.6, hv * 0.9); this.bobP = f * 6.28; this.bobF = 0.6 + f * 0.5; }
      this.bobT = (this.bobT || 0) + dt; fy = this.altOff + Math.sin(this.bobT * this.bobF + this.bobP) * 0.25; }
    if (this.obj) this.obj.position.y = kb + fy;
    // heading
    let ang = null; const tg = u.target; const engaging = tg && tg.alive !== false && (u.atkT > 0 || !u.moving || this.spd < 0.4);
    if (this.fpYaw != null) ang = this.fpYaw; else if (u.ang !== undefined && u.ang !== null) ang = Math.PI / 2 - u.ang; else if (engaging && tg) ang = Math.atan2(tg.x - u.x, tg.y - u.y); else if (inst > 0.5) ang = Math.atan2(dx, dy);
    let aimY = 0, aimP = 0; if (tg && tg.alive !== false && !engaging && !u.def.vehicle && u.inRange !== false) { const ta = Math.atan2(tg.x - u.x, tg.y - u.y); const dd = Math.hypot(tg.x - u.x, tg.y - u.y); if (dd < (u.def.range || 200) * 1.15) { aimY = Math.atan2(Math.sin(ta - this.yaw), Math.cos(ta - this.yaw)); } }
    if (tg && tg.alive !== false && !u.def.vehicle && tg.def && tg.def.fly) { const tv = V.view(tg); const th = tv ? Math.max(0, tv.root.position.y + (tv.obj ? tv.obj.position.y : 0) - this.root.position.y) + (tv.info && tv.info.hover || 4) : 4; aimP = Math.atan2(th, Math.max(Math.hypot(tg.x - u.x, tg.y - u.y) * PX, 1)); }
    this.aimY = lerp(this.aimY || 0, clamp(aimY, -1.25, 1.25), 1 - Math.exp(-dt * 7)); this.aimP = lerp(this.aimP || 0, clamp(aimP, 0, 0.7), 1 - Math.exp(-dt * 5));
    if (ang != null) { let d = ang - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * (1 - Math.exp(-dt * (this.fpYaw != null ? 40 : 9))); }
    if (this.turret && tg) { const ta = Math.atan2(tg.x - u.x, tg.y - u.y) - this.yaw; this.turret.rotation.y = ta; this.root.rotation.y = this.yaw; } else this.root.rotation.y = this.yaw;
    const rm = ROTOR_MODE[this.key]; this.rt = (this.rt || 0) + dt;
    if (rm === 'tilt') { const tl = clamp(this.spd * 0.09, 0, 0.55); for (const r of this.rotors) { if (r.userData.q0 === undefined) r.userData.q0 = r.quaternion.clone(); _q2.setFromAxisAngle(_ax.set(1, 0, 0), -tl + Math.sin(this.rt * 2.1 + r.id) * 0.04); r.quaternion.copy(r.userData.q0).multiply(_q2); } }
    else if (rm === 'sway') { for (const r of this.rotors) { if (r.userData.q0 === undefined) r.userData.q0 = r.quaternion.clone(); _q2.setFromAxisAngle(_up, Math.sin(this.rt * 0.9) * 0.35); r.quaternion.copy(r.userData.q0).multiply(_q2); } }
    else for (const r of this.rotors) r.rotation.y += dt * 38; for (const w of this.wheels) w.rotation.x += dt * this.spd * 2.5;
    // animation state
    if (this.mixer) {
      const sc = this.h / 1.8; const atk = u.atkT > this.atkPrev + 0.01 || this.fireEvt; this.atkPrev = u.atkT || 0; this.fireEvt = false;
      const a = this.actions; const dur = n => (a[n] ? a[n].getClip().duration : 1);
      const kn = u.stance === 'kneel' && a.kneel; const an = kn && a.kneelfire ? 'kneelfire' : 'attack';
      if (atk && a[an]) { this.cur = this.cur === a[an] ? null : this.cur; if (!this.cur) a[an].stop(); this.play(an, kn ? 0.1 : 0.06, Math.max(1, dur(an) / Math.max(0.25, (u.def.rof || 1) * 0.95))); this.busy = dur(an) / (this.cur ? this.cur.timeScale : 1) * 0.92; }
      else if (this.busy > 0) this.busy -= dt;
      else if (this.spd > 0.35 && (u.moving !== false || this.spd > 1)) {
        // playback rate from the clip's measured stride (metres per cycle) so feet plant instead of sliding
        const st = this.model && this.model.stride || {}; const wv = st.walk || 1.45 * sc / dur('walk'), rv = a.run ? st.run || 2.6 * sc / dur('run') : 0;
        // pick the gait whose natural pace is closest: a slow tactical walk is sped up rather than swapped for a sprint
        const run = a.run && rv > wv * 1.15 && this.spd > wv * 2.2 && this.spd > rv * 0.55; const n = run ? 'run' : 'walk'; this.play(n, 0.2, clamp(this.spd / (run ? rv : wv), 0.3, 4.5)); }
      else if (kn) this.play('kneel', 0.3); else if (engaging && a.aim) this.play('aim', 0.2); else this.play('idle', 0.28);
      if (this.vis) { this.mixer.update(dt); this.aimPose(); }
    }
    // status pose tweaks
    const pinned = u.pinned || (u.squad && u.squad.pinned) || u.state === 'pinned'; const crouch = pinned && !(this.actions && this.actions.kneel) ? 0.86 : 1; this.cr = lerp(this.cr || 1, crouch, 1 - Math.exp(-dt * 6)); if (this.obj && !u.def.vehicle) this.obj.scale.y = this.cr;
    if (u.hitT > 0 && this.obj) { const k = Math.sin(u.hitT * 40) * 0.03; this.obj.rotation.x = k; } else if (this.obj) this.obj.rotation.x = 0;
    this.obj.visible = !this.hidden && this.vis !== false;
  }
  // procedural upper-body aim: split a world-space yaw (twist) and pitch over the spine chain after the clip pose
  aimPose() {
    const ay = this.aimY || 0, ap = this.aimP || 0; if (Math.abs(ay) < 0.01 && ap < 0.01) return; const B = this.bones; if (!B) return;
    const ch = this._spine || (this._spine = ['spine', 'spine1', 'chest'].map(n => B[n]).filter(Boolean)); if (!ch.length) return;
    this.root.updateMatrixWorld(true); _q2.setFromAxisAngle(_up, ay / ch.length); _ax.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); _q3.setFromAxisAngle(_ax, -ap / ch.length); _q2.multiply(_q3);
    for (const b of ch) { b.parent.getWorldQuaternion(_pq2); _q4.copy(_pq2).invert().multiply(_q2).multiply(_pq2); b.quaternion.premultiply(_q4); b.updateMatrixWorld(true); }
  }
  die(evt) {
    this.dead = true; this.deadT = 0; const u = this.u; const veh = u.def.vehicle || u.def.static; this.linger = veh ? 34 : 24; this.fpYaw = null; if (this.obj) { this.obj.visible = true; this.obj.scale.y = 1; }
    let ix = 0, iy = 0, pow = 0; if (evt) { ix = evt.ix || evt.vx || 0; iy = evt.iy || evt.vy || 0; pow = Math.hypot(ix, iy); }
    if (!pow && u.vx !== undefined) { ix = u.vx || 0; iy = u.vy || 0; pow = Math.hypot(ix, iy); }
    this.vel = new THREE.Vector3(ix * PX, 0, iy * PX); const big = pow * PX > 2.2 || (evt && evt.kind === 'blast');
    if (this.mixer && !veh && this.bones && this.bones.hips && !u.def.fly) { this.rag = new Ragdoll(this, this.vel, big, this.V.R.terrain); if (!this.rag.ok) this.rag = null; }
    if (!this.rag && this.mixer) { const face = Math.sin(this.yaw) * ix + Math.cos(this.yaw) * iy; this.play(face > 20 || big ? 'death2' : 'death', 0.08); }
    if (u.def.fly) { this.fall = { vy: 0, spin: (Math.random() - 0.5) * 3, y: this.obj ? this.obj.position.y : 0 }; }
    if (veh) { this.wreck = true; this.obj.traverse(o => { if (o.isMesh && o.material) { if (!o.userData.wm) { o.material = o.material.clone(); o.userData.wm = 1; } o.material.color.multiplyScalar(0.28); if (o.material.emissive) o.material.emissive.setScalar(0); o.material.roughness = 1; } }); this.root.rotation.z = (Math.random() - 0.5) * 0.16; this.root.rotation.x = (Math.random() - 0.5) * 0.12; }
  }
  updateDead(dt, T) {
    this.deadT += dt; const R = this.V.R;
    if (this.rag) this.rag.update(dt); else if (this.mixer && this.vis) this.mixer.update(dt); if (this.obj && !this.rag) this.obj.visible = this.vis !== false;
    if (!this.rag && this.vel && this.deadT < 1.2) { const k = Math.exp(-dt * 3); this.root.position.x += this.vel.x * dt * 0.5; this.root.position.z += this.vel.z * dt * 0.5; this.vel.multiplyScalar(k); this.root.position.y = T.groundAt(this.root.position.x, this.root.position.z); }
    if (this.fall) { const f = this.fall; const gy = T.groundAt(this.root.position.x, this.root.position.z); const wy = this.root.position.y + this.obj.position.y; const base = this.info && this.info.hover ? this.info.hover : 5; if (!f.hit) { f.vy -= 9.8 * dt; this.obj.position.y += f.vy * dt; this.obj.rotation.z += f.spin * dt; this.obj.rotation.x += f.spin * 0.6 * dt; this.root.position.x += this.vel.x * dt; this.root.position.z += this.vel.z * dt; if (this.obj.position.y <= -base + 0.4 + (gy - this.root.position.y)) { f.hit = true; this.obj.position.y = -base + 0.4; R.fx.explosion(this.root.position.x / PX, this.root.position.z / PX, 60, 0xffaa40, true); R.shake(0.35); } if (Math.random() < dt * 30) R.fx.smoke(this.root.position.x, wy + base, this.root.position.z, 1.2, 0x222222); } }
    if (this.wreck && this.deadT < this.linger - 6 && Math.random() < dt * 5) R.fx.smoke(this.root.position.x + (Math.random() - 0.5), this.root.position.y + 1.2 + (this.fall ? 0 : 0), this.root.position.z + (Math.random() - 0.5), 1.0, 0x1a1a1a, 2.5);
    const left = this.linger - this.deadT; if (left < 4) { this.root.position.y -= dt * 0.28 * (this.h * 0.4 + 0.4); if (this.rag) this.rag.sink(dt * 0.28); }
    return left <= 0;
  }
  dispose() { this.V.group.remove(this.root); if (this.mixer) this.mixer.stopAllAction(); if (this.obj && this.obj.userData.placeholder) this.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (this.wreck) this.obj.traverse(o => { if (o.userData.wm && o.material) o.material.dispose(); }); }
}

export class UnitViews {
  constructor(R, g) {
    this.R = R; this.g = g; this.group = new THREE.Group(); R.scene.add(this.group); this.map = new Map(); this.corpses = []; this.frustum = new THREE.Frustum(); this.sph = new THREE.Sphere();
    const rg = new THREE.RingGeometry(0.86, 1, 32); rg.rotateX(-Math.PI / 2); this.rings = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), 600); this.rings.frustumCulled = false; this.rings.count = 0; this.rings.renderOrder = 2; this.group.add(this.rings); this.col = new THREE.Color();
  }
  view(u) { return this.map.get(u.id); }
  onEvent(e) { if (e.type === 'shot' || e.type === 'melee') { const v = e.unit && this.map.get(e.unit.id); if (v) v.fireEvt = true; } else if (e.type === 'death') { const v = e.unit && this.map.get(e.unit.id); if (v && !v.dead) { v.die(e); this.map.delete(e.unit.id); this.corpses.push(v); } } }
  update(dt) {
    const g = this.g, T = this.R.terrain; const cam = this.R.camera; this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ri = 0; const sel = g.selected; const fpU = this.R.fp && this.R.fp.active ? this.R.fp.unit : null;
    for (const u of g.units) {
      if (!u.alive) continue; let v = this.map.get(u.id); if (!v) { v = new View(this, u); this.map.set(u.id, v); }
      v.seen = g.time; this.sph.center.copy(v.root.position); this.sph.center.y += 1; this.sph.radius = 4 + v.h; v.vis = this.frustum.intersectsSphere(this.sph);
      v.hidden = (u === fpU) || (u.fx && u.fx.stealth && u.side !== 0 && !g.opt.aivai && !(u.revealT > 0)) || u.garrisoned || u.hidden; v.update(dt, T);
      if (!v.hidden && ri < 600 && !u.def.fly) { const r = Math.max(0.32, (u.r || 8) * PX * 0.62); _o.position.set(v.root.position.x, v.root.position.y + 0.06, v.root.position.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(r); _o.updateMatrix(); this.rings.setMatrixAt(ri, _o.matrix); const s = (sel && u.squad === sel) || (g.selection && g.selection.includes(u.squad)); this.col.set(SIDE_COL[u.side] || 0xffffff); if (s) this.col.lerp(new THREE.Color(0xffffff), 0.6); this.rings.setColorAt(ri, this.col); ri++; }
    }
    this.rings.count = ri; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    for (const [id, v] of this.map) if (v.seen !== g.time && !v.dead) { if (v.u.alive && !g.over && g.units.includes(v.u)) continue; v.die(null); this.map.delete(id); this.corpses.push(v); }
    for (let i = this.corpses.length - 1; i >= 0; i--) { const v = this.corpses[i]; this.sph.center.copy(v.root.position); this.sph.radius = 6; v.vis = this.frustum.intersectsSphere(this.sph); if (v.update(dt, T) || this.corpses.length > 90 && i === 0) { v.dispose(); this.corpses.splice(i, 1); } }
  }
  late() { }
  pick(sx, sy) { let best = null, bd = 1e9; const R = this.R, o = {}; for (const u of this.g.units) { if (!u.alive) continue; const v = this.map.get(u.id); if (!v || v.hidden) continue; _v.copy(v.root.position); _v.y += v.h * 0.55 + (u.def.fly ? (v.info && v.info.hover || 5) : 0); _v.project(R.camera); if (_v.z > 1) continue; const x = (_v.x * 0.5 + 0.5) * R.vw, y = (-_v.y * 0.5 + 0.5) * R.vh; const dist = R.camera.position.distanceTo(v.root.position); const rad = Math.max(16, v.h * 0.6 / dist * R.vh * 1.3); const d = Math.hypot(x - sx, y - sy); if (d < rad && d < bd) { bd = d; best = u; } } return best; }
  dispose() { for (const v of this.map.values()) v.dispose(); for (const v of this.corpses) v.dispose(); this.map.clear(); this.corpses.length = 0; this.rings.geometry.dispose(); this.rings.material.dispose(); }
}
