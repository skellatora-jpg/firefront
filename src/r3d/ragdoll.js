import * as THREE from 'three';
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const find = (B, ...names) => { for (const n of names) if (B[n]) return B[n]; return null; };
// Verlet particle ragdoll that drives a humanoid skeleton.
export class Ragdoll {
  constructor(view, vel, big, terrain) {
    const B = view.bones; this.T = terrain; this.ok = false; this.t = 0; this.frozen = false;
    const hips = find(B, 'hips', 'pelvis', 'root'), chest = find(B, 'chest', 'spine1', 'spine2', 'spine'), head = find(B, 'head'); if (!hips || !chest || !head) return;
    const L = s => ({ ua: find(B, 'upperarm' + s, 'arm' + s), la: find(B, 'lowerarm' + s, 'forearm' + s), ha: find(B, 'hand' + s), ul: find(B, 'upperleg' + s, 'thigh' + s), ll: find(B, 'lowerleg' + s, 'shin' + s, 'calf' + s), ft: find(B, 'foot' + s) });
    const l = L('l'), r = L('r'); if (!l.ua || !l.la || !l.ul || !l.ll || !r.ua || !r.la || !r.ul || !r.ll) return;
    view.root.updateMatrixWorld(true);
    const P = this.P = []; const add = (bone, off) => { const p = new THREE.Vector3(); bone.getWorldPosition(p); if (off) p.add(off); P.push({ p, o: p.clone(), r: 0.09 }); return P.length - 1; };
    const end = (bone, len) => { const p = new THREE.Vector3(0, len, 0); bone.localToWorld(p); P.push({ p, o: p.clone(), r: 0.08 }); return P.length - 1; };
    const sc = view.h / 1.8;
    const iH = add(hips), iC = add(chest), iHd = end(head, 0.16 / (head.getWorldScale(_a).y || 1) * sc);
    const side = s => ({ sh: add(s.ua), el: add(s.la), ha: s.ha ? add(s.ha) : end(s.la, 0.26 * sc), hp: add(s.ul), kn: add(s.ll), ft: s.ft ? add(s.ft) : end(s.ll, 0.42 * sc) });
    const pl = side(l), pr = side(r); P[iHd].r = 0.12 * sc; P[iH].r = 0.13 * sc; P[iC].r = 0.15 * sc;
    const C = this.C = []; const link = (a, b, k = 1) => C.push({ a, b, d: P[a].p.distanceTo(P[b].p), k });
    link(iH, iC); link(iC, iHd); for (const s of [pl, pr]) { link(iC, s.sh); link(s.sh, s.el); link(s.el, s.ha); link(iH, s.hp); link(s.hp, s.kn); link(s.kn, s.ft); link(iH, s.sh, 0.9); link(iC, s.hp, 0.9); link(iHd, s.sh, 0.8); link(s.sh, s.kn, 0.02); }
    link(pl.sh, pr.sh); link(pl.hp, pr.hp); link(pl.sh, pr.hp, 0.9); link(pr.sh, pl.hp, 0.9); link(pl.kn, pr.kn, 0.015); link(iHd, iH, 0.5);
    // bone drivers: [bone, from particle, to particle]
    const D = this.D = []; const drv = (bone, a, b) => { if (!bone) return; bone.getWorldQuaternion(_q); D.push({ bone, a, b, q0: _q.clone(), d0: P[b].p.clone().sub(P[a].p).normalize() }); };
    this.hips = hips; this.iH = iH; this.iC = iC; this.pl = pl; this.pr = pr; hips.getWorldQuaternion(_q); this.hq0 = _q.clone(); this.basis0 = this.torsoBasis(new THREE.Quaternion());
    drv(chest, iC, iHd); drv(l.ua, pl.sh, pl.el); drv(l.la, pl.el, pl.ha); drv(r.ua, pr.sh, pr.el); drv(r.la, pr.el, pr.ha); drv(l.ul, pl.hp, pl.kn); drv(l.ll, pl.kn, pl.ft); drv(r.ul, pr.hp, pr.kn); drv(r.ll, pr.kn, pr.ft);
    // initial velocity
    const v = new THREE.Vector3(vel.x, 0, vel.z); const sp = v.length(); if (sp > 9) v.multiplyScalar(9 / sp); const up = big ? 3.2 + Math.random() * 2.5 : 0.4; const dt = 1 / 60;
    for (let i = 0; i < P.length; i++) { const h = (P[i].p.y - P[pl.ft].p.y) / (view.h || 1.8); const k = 0.5 + h * 0.9; P[i].o.set(P[i].p.x - (v.x * k + (Math.random() - 0.5) * (big ? 2.5 : 0.6)) * dt, P[i].p.y - (up * (0.6 + h) + (Math.random() - 0.5) * 0.5) * dt, P[i].p.z - (v.z * k + (Math.random() - 0.5) * (big ? 2.5 : 0.6)) * dt); }
    if (sp < 0.5 && !big) { const a = Math.random() * 6.28; P[iHd].o.x -= Math.cos(a) * 1.4 * dt; P[iHd].o.z -= Math.sin(a) * 1.4 * dt; P[iC].o.x -= Math.cos(a) * 0.8 * dt; P[iC].o.z -= Math.sin(a) * 0.8 * dt; }
    this.acc = 0; this.ok = true;
  }
  torsoBasis(out) { const P = this.P; _y.copy(P[this.iC].p).sub(P[this.iH].p).normalize(); _x.copy(P[this.pl.hp].p).sub(P[this.pr.hp].p).normalize(); _z.crossVectors(_x, _y).normalize(); _x.crossVectors(_y, _z).normalize(); _m.makeBasis(_x, _y, _z); return out.setFromRotationMatrix(_m); }
  step(dt) {
    const P = this.P, T = this.T; let moving = 0;
    for (const o of P) { const p = o.p; const vx = (p.x - o.o.x) * 0.992, vy = (p.y - o.o.y) * 0.992, vz = (p.z - o.o.z) * 0.992; o.o.copy(p); p.x += vx; p.y += vy - 9.8 * dt * dt; p.z += vz; moving += Math.abs(vx) + Math.abs(vy) + Math.abs(vz); }
    for (let it = 0; it < 5; it++) {
      for (const c of this.C) { const a = P[c.a].p, b = P[c.b].p; _a.copy(b).sub(a); const d = _a.length() || 1e-5; const f = (d - c.d) / d * 0.5 * c.k; a.addScaledVector(_a, f); b.addScaledVector(_a, -f); }
      for (const o of P) { const p = o.p; const gy = T.groundAt(p.x, p.z) + o.r; if (p.y < gy) { p.y = gy; const fx = (p.x - o.o.x), fz = (p.z - o.o.z); o.o.x = p.x - fx * 0.55; o.o.z = p.z - fz * 0.55; if (o.o.y < p.y) o.o.y = lerpY(o.o.y, p.y); } }
    }
    return moving;
  }
  update(dt) {
    if (this.frozen) return; this.t += dt; this.acc = Math.min(this.acc + dt, 0.05); let mv = 1; while (this.acc >= 1 / 60) { mv = this.step(1 / 60); this.acc -= 1 / 60; }
    if (this.t > 1.2 && mv < 0.012 || this.t > 6) this.frozen = true;
    this.apply();
  }
  apply() {
    const P = this.P, h = this.hips, par = h.parent; par.updateWorldMatrix(true, false);
    _a.copy(P[this.iH].p); par.worldToLocal(_a); h.position.copy(_a);
    this.torsoBasis(_q); _q.multiply(_pq.copy(this.basis0).invert()).multiply(this.hq0); par.getWorldQuaternion(_pq); h.quaternion.copy(_pq.invert().multiply(_q)); h.updateMatrixWorld(true);
    for (const d of this.D) { _a.copy(P[d.b].p).sub(P[d.a].p).normalize(); _q.setFromUnitVectors(d.d0, _a).multiply(d.q0); d.bone.parent.getWorldQuaternion(_pq); d.bone.quaternion.copy(_pq.invert().multiply(_q)); d.bone.updateMatrixWorld(true); }
  }
  sink() { }
}
function lerpY(a, b) { return a + (b - a) * 0.6; }
