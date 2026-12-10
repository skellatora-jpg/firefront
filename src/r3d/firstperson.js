import * as THREE from 'three';
import { PX, clamp, lerp } from './util.js';
import { norm } from './assets.js';
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class FirstPerson {
  constructor(R, g) { this.R = R; this.g = g; this.active = false; this.unit = null; this.yaw = 0; this.pitch = 0; this.keys = {}; this.fire = false; this.bob = 0; this.recoil = 0; this.hurt = 0; this.sens = 0.0024; this.third = false; this.msg = ''; this.target = null; }
  dispose() { if (this.active) this.exit(); }
  enter(u) {
    if (this.active) this.exit(); const R = this.R; this.unit = u; this.active = true; u.possessed = true; this.yaw = u.ang !== undefined ? u.ang : (u.side === 1 ? Math.PI : 0); this.pitch = 0; this.lastHp = u.hp; this.hurt = 0; this.keys = {}; this.fire = false;
    const v = R.units.view(u); const hum = v && v.bones && v.bones.head && v.bones.hips && !u.def.vehicle; this.third = !hum; this.view = v; this.eyeH = v ? (v.info && v.info.eye ? v.info.eye[1] : v.h * 0.9) : 1.6; this.hover = u.def.fly ? (v && v.info && v.info.hover || 5) : 0;
    if (hum && v.model) {
      const vm = this.vm = R.assets.clone(v.model); vm.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 10; } if (o.isBone && norm(o.name) === 'head') o.scale.setScalar(0.0001); });
      const eye = v.info && v.info.eye ? v.info.eye : [0, this.eyeH, 0.08]; vm.rotation.y = Math.PI; vm.position.set(eye[0], -eye[1] - 0.02, eye[2] + 0.1); this.vmRoot = new THREE.Group(); this.vmRoot.add(vm); R.camera.add(this.vmRoot);
      this.vmMixer = new THREE.AnimationMixer(vm); const C = v.model.clips; this.vmA = {}; for (const k of ['aim', 'attack', 'idle', 'walk']) if (C[k]) this.vmA[k] = this.vmMixer.clipAction(C[k]); if (this.vmA.attack) { this.vmA.attack.setLoop(THREE.LoopOnce, 1); this.vmA.attack.clampWhenFinished = false; }
      const base = this.vmA.aim || this.vmA.idle; if (base) base.play();
    }
    R.camera.fov = this.third ? 62 : 74; R.camera.near = 0.08; R.camera.updateProjectionMatrix();
  }
  exit(reason) {
    if (!this.active) return; const u = this.unit; if (u) u.possessed = false; if (this.view) this.view.fpYaw = null; if (this.vmRoot) { this.R.camera.remove(this.vmRoot); this.vmRoot = null; this.vm = null; this.vmEye = null; this.vmMixer = null; }
    this.active = false; this.unit = null; this.R.camera.fov = 42; this.R.camera.near = 0.5; this.R.camera.updateProjectionMatrix(); if (u) this.R.camFocus(u.x, u.y, true); if (document.pointerLockElement) document.exitPointerLock(); if (this.onExit) this.onExit(reason);
  }
  onMouseMove(dx, dy) { if (!this.active) return; this.yaw += dx * this.sens; this.pitch = clamp(this.pitch - dy * this.sens, -1.2, 1.2); }
  // called by the sim every step for the possessed unit
  controlUnit(u, dt) {
    if (u !== this.unit) return; const g = this.g, W = g.world, k = this.keys, d = u.def;
    if (!document.pointerLockElement) { if (k.arrowleft) this.yaw -= 2.2 * dt; if (k.arrowright) this.yaw += 2.2 * dt; }
    let f = 0, s = 0; if (k.w || k.arrowup) f++; if (k.s || k.arrowdown) f--; if (k.d) s++; if (k.a) s--;
    const base = (typeof u.speed === 'function' ? u.speed() : d.speed) || 40; const spd = base * (k.shift ? 1.5 : 1) * (d.static ? 0 : 1);
    let mx = Math.cos(this.yaw) * f - Math.sin(this.yaw) * s, my = Math.sin(this.yaw) * f + Math.cos(this.yaw) * s; const ml = Math.hypot(mx, my); if (ml > 0) { mx = mx / ml * spd; my = my / ml * spd; }
    const nx = u.x + mx * dt, ny = u.y + my * dt; const ok = (x, y) => u.mode === 1 || W.walkAt(x, y, u.mode);
    if (ok(nx, ny)) { u.x = nx; u.y = ny; } else if (ok(nx, u.y)) u.x = nx; else if (ok(u.x, ny)) u.y = ny;
    u.x = clamp(u.x, 10, W.pw - 10); u.y = clamp(u.y, 10, W.ph - 10); u.moving = ml > 0; u.vx = mx; u.vy = my; for (const k of ['ang', 'aim']) { try { u[k] = this.yaw; } catch (e) { } } u.face = Math.cos(this.yaw) >= 0 ? 1 : -1; if (u.moving) this.bob += dt * spd * PX * 2.2;
    if (u.hp < this.lastHp) this.hurt = Math.min(1, this.hurt + (this.lastHp - u.hp) / u.maxHp * 3); this.lastHp = u.hp; this.hurt = Math.max(0, this.hurt - dt * 0.8); this.recoil = Math.max(0, this.recoil - dt * 6);
    if (this.fire && u.cd <= 0) this.shoot();
  }
  aimPoint() {
    const R = this.R, u = this.unit, g = this.g; const range = (u.def.range || 100) + 30; R.camera.getWorldDirection(_w); const o = R.camera.position; let best = null, bd = 1e9;
    const cand = g.queryEnemies(u.side, u.x, u.y, range + 60).concat(g.structs.filter(s => s.alive && s.side !== u.side && Math.hypot(s.x - u.x, s.y - u.y) < range + s.r));
    for (const e of cand) { if (!e.alive) continue; const ev = e.isStruct ? null : R.units.view(e); const hh = e.isStruct ? 2 : (ev ? ev.h * 0.6 + (e.def.fly ? (ev.info && ev.info.hover || 5) : 0) : 1); _v.set(e.x * PX, R.terrain.heightAt(e.x, e.y) + hh, e.y * PX).sub(o); const depth = _v.dot(_w); if (depth < 0.3) continue; const lat = Math.sqrt(Math.max(0, _v.lengthSq() - depth * depth)); const tol = (e.r || 8) * PX * 1.2 + 0.25 + depth * 0.03; if (lat > tol) continue; if (depth < bd) { bd = depth; best = e; } }
    this.target = best; if (best) return [best.x, best.y];
    // ground point under the crosshair, limited to weapon range
    const p = R.screenToWorld(R.vw / 2, R.vh / 2); let dx = p[0] - u.x, dy = p[1] - u.y; const dl = Math.hypot(dx, dy) || 1; if (dl > range || _w.y > -0.02) { dx = Math.cos(this.yaw) * range; dy = Math.sin(this.yaw) * range; } return [u.x + dx, u.y + dy];
  }
  shoot() {
    const u = this.unit, g = this.g; const [tx, ty] = this.aimPoint(); let done = false;
    try { if (this.target && typeof u.fire === 'function') { u.fire(this.target, u.def); done = true; } else if (g.fireAt) { g.fireAt(u, tx, ty); done = true; } else if (this.target === null && typeof u.fire === 'function') { /* no free-aim API */ } } catch (e) { console.warn('fp fire', e); }
    if (done) { this.recoil = 1; if (this.vmA && this.vmA.attack) { const a = this.vmA.attack; a.reset(); a.setEffectiveWeight(1); a.time = a.getClip().duration * 0.25; a.play(); } }
  }
  ability(i) { const u = this.unit, g = this.g; if (!u || !g.useAbility) return false; const [tx, ty] = this.aimPoint(); try { return g.useAbility(u, i, tx, ty); } catch (e) { return false; } }
  updateCamera(dt) {
    const R = this.R, u = this.unit, cam = R.camera; if (!u) return; if (!u.alive) { this.exit('Your host has fallen. Returning to command view.'); return; }
    const v = this.view = R.units.view(u) || this.view; if (v) v.fpYaw = Math.PI / 2 - this.yaw;
    const gy = R.terrain.heightAt(u.x, u.y); const x = u.x * PX, z = u.y * PX; const dirx = Math.cos(this.yaw), dirz = Math.sin(this.yaw); const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const bobY = Math.sin(this.bob * 2) * 0.035, bobX = Math.cos(this.bob) * 0.02;
    if (this.third) { const h = (v ? v.h : 2) + this.hover; const dist = Math.max(4, h * 2.4); cam.position.set(x - dirx * dist * cp, gy + h * 0.9 + 1 + sp * -dist * 0.6 + dist * 0.25, z - dirz * dist * cp); const th = R.terrain.groundAt(cam.position.x, cam.position.z) + 0.6; if (cam.position.y < th) cam.position.y = th; cam.lookAt(x + dirx * 12 * cp, gy + h * 0.7 + sp * 12, z + dirz * 12 * cp); }
    else { this.ey = lerp(this.ey === undefined ? gy : this.ey, gy, 1 - Math.exp(-dt * 16)); cam.position.set(x + -dirz * bobX, this.ey + this.eyeH + this.hover + bobY, z + dirx * bobX); cam.lookAt(cam.position.x + dirx * cp, cam.position.y + sp + this.recoil * 0.02, cam.position.z + dirz * cp); }
    if (this.hurt > 0.01) { cam.rotation.z += (Math.random() - 0.5) * 0.02 * this.hurt; }
    if (R.cam.shake > 0.001) { cam.position.x += (Math.random() - 0.5) * R.cam.shake * 0.25; cam.position.y += (Math.random() - 0.5) * R.cam.shake * 0.25; R.cam.shake *= Math.exp(-dt * 7); }
    R.cam.x = x; R.cam.z = z;
    if (this.vmRoot) { this.vmMixer.update(dt); if (!this.vmEye) this.vm.traverse(o => { if (norm(o.name) === 'eye') this.vmEye = o; }); if (this.vmEye) { cam.updateMatrixWorld(true); this.vmEye.getWorldPosition(_v); cam.worldToLocal(_v); _v.sub(this.vmRoot.position); this.vm.position.x += 0.05 - _v.x; this.vm.position.y += 0.03 - _v.y; this.vm.position.z += -0.08 - _v.z; } this.vmRoot.position.set(bobX * 0.4, -Math.abs(bobY) * 0.4 - this.recoil * 0.004, this.recoil * 0.035); this.vmRoot.rotation.x = this.recoil * 0.03; }
    this.aimT = (this.aimT || 0) - dt; if (this.aimT <= 0) { this.aimT = 0.08; this.aimPoint(); }
  }
  late() { }
}
