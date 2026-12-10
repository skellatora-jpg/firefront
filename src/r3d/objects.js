import * as THREE from 'three';
import { PX, hash2, lerp, clamp } from './util.js';
import { norm } from './assets.js';
import { Decor } from './decor.js';
const SIDE_COL = [0x4aa8ff, 0xff5a4a, 0xc8c8a0]; const _o = new THREE.Object3D(), _m = new THREE.Matrix4(), _c = new THREE.Color();

export class WorldObjects {
  constructor(R, g) { this.R = R; this.g = g; this.group = new THREE.Group(); R.scene.add(this.group); this.propInst = null; this.structs = new Map(); this.flags = []; this.pick = new Map(); this.flagU = { uT: { value: 0 } }; this.buildFlags(); this.t = 0; this.decor = new Decor(R, g, this.group); }
  dispose() { this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); if (this.decor) this.decor.dispose(); }
  // ---------- props (instanced per model mesh) ----------
  buildProps() {
    const A = this.R.assets, g = this.g, T = this.R.terrain; const byFile = new Map(); let missing = false;
    g.props.forEach((p, i) => { const info = A.man.props[p.k]; if (!info) return; const files = info.files || [info.file]; const f = files[(p.seed || i) % files.length]; if (A.models[f] === undefined) { A.load(f); missing = true; return; } if (!A.models[f]) return; const ck = f + '|' + Math.floor(p.x / 768) + '|' + Math.floor(p.y / 768); if (!byFile.has(ck)) byFile.set(ck, []); byFile.get(ck).push(i); });
    if (missing) return false; this.propInst = [];
    for (const [ck, idxs] of byFile) {
      const f = ck.split('|')[0]; const m = A.models[f]; m.scene.updateMatrixWorld(true); const parts = []; m.scene.traverse(o => { if (o.isMesh) parts.push(o); });
      const meshes = parts.map(o => { const im = new THREE.InstancedMesh(o.geometry, o.material, idxs.length); im.castShadow = true; im.receiveShadow = true; im.userData.local = o.matrixWorld.clone(); this.group.add(im); return im; });
      this.propInst.push({ idxs, meshes, state: idxs.map(() => -1) });
    }
    this.placeProps(true); return true;
  }
  placeProps(force) {
    const g = this.g, T = this.R.terrain; if (!this.propInst) return;
    for (const P of this.propInst) { let dirty = false; P.idxs.forEach((pi, k) => { const p = g.props[pi]; const st = p.hp <= 0 && p.destructible ? 0 : (p.shake > 0 ? 2 : 1); if (!force && st === P.state[k] && st !== 2) return; P.state[k] = st; dirty = true;
        const sd = p.seed || pi; const rot = p.rot !== undefined ? p.rot : hash2(sd, pi, 1) * 6.283; const s = st === 0 ? 0.0001 : (p.scale || 1) * (0.9 + hash2(sd, pi, 2) * 0.2);
        _o.position.set(p.x * PX, T.heightAt(p.x, p.y) - 0.03, p.y * PX); _o.rotation.set(st === 2 ? Math.sin(this.t * 50) * 0.04 : 0, rot, st === 2 ? Math.cos(this.t * 43) * 0.04 : 0); _o.scale.setScalar(s); _o.updateMatrix();
        for (const im of P.meshes) { _m.multiplyMatrices(_o.matrix, im.userData.local); im.setMatrixAt(k, _m); } });
      if (dirty) for (const im of P.meshes) { im.instanceMatrix.needsUpdate = true; if (force) im.computeBoundingSphere(); } }
  }
  // ---------- structures ----------
  structView(s) {
    let v = this.structs.get(s); if (v) return v; const A = this.R.assets, g = this.g; const fac = g.sides[s.side] ? g.sides[s.side].faction : 'human'; const key = (s.kind === 'hq' || s.kind === 'target' ? 'hq_' : 'turret_') + fac; const info = A.man.structs[key];
    v = { s, root: new THREE.Group(), key, info, alive: true, model: null }; this.group.add(v.root); this.structs.set(s, v); this.tryStruct(v); return v;
  }
  tryStruct(v) {
    const A = this.R.assets, s = v.s; const m = v.info ? A.models[v.info.file] : null; if (v.info && m === undefined) { A.load(v.info.file); }
    if (m && !v.model) { if (v.obj) v.root.remove(v.obj); v.obj = A.clone(m); v.model = m; v.root.add(v.obj); const sc = (s.scale || 1) * (s.kind === 'bunker' ? 1.3 : 1); v.obj.scale.setScalar(sc); v.turret = null; v.obj.traverse(o => { if (norm(o.name) === 'turret') v.turret = o; if (norm(o.name) === 'muzzle') v.muzzle = o; }); v.h = (v.info.height || 4) * sc; v.obj.rotation.y = s.kind === 'turret' || s.kind === 'bunker' ? 0 : (s.side === 1 ? -Math.PI / 2 : Math.PI / 2); }
    else if (!v.obj) { const h = s.kind === 'hq' ? 6 : 2.4; v.obj = new THREE.Group(); v.root.add(v.obj); v.h = h; if (!v.info) { const r = s.r * PX; const b = new THREE.Mesh(new THREE.BoxGeometry(r * 1.5, h, r * 1.5), new THREE.MeshStandardMaterial({ color: SIDE_COL[s.side], roughness: 0.8 })); b.position.y = h / 2; b.castShadow = true; v.obj.add(b); } }
  }
  muzzleOf(s, out) { const v = this.structs.get(s); if (v && v.muzzle) return v.muzzle.getWorldPosition(out); out.set(s.x * PX, this.R.terrain.heightAt(s.x, s.y) + (v ? v.h * 0.7 : 2), s.y * PX); return out; }
  // ---------- objective flags ----------
  buildFlags() {
    const g = this.g; const objs = g.objectives || g.objs || [];
    for (const o of objs) {
      const grp = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6.4, 8), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.8, roughness: 0.4 })); pole.position.y = 3.2; pole.castShadow = true; grp.add(pole);
      const cg = new THREE.PlaneGeometry(2.3, 1.4, 14, 6); cg.translate(1.15, 0, 0); const cm = new THREE.MeshStandardMaterial({ color: 0xbbbbbb, side: THREE.DoubleSide, roughness: 0.85 }); cm.onBeforeCompile = sh => { sh.uniforms.uT = this.flagU.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w = position.x/2.3; transformed.z += sin(position.x*2.6 - uT*5. + position.y)*0.22*w; transformed.y += sin(position.x*1.7 - uT*3.6)*0.07*w;'); };
      const cloth = new THREE.Mesh(cg, cm); cloth.castShadow = true; grp.add(cloth);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar((o.r || 95) * PX); ring.renderOrder = 3; grp.add(ring);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false })); fill.rotation.x = -Math.PI / 2; fill.renderOrder = 3; grp.add(fill);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false })); beam.position.y = 20; grp.add(beam);
      this.group.add(grp); this.flags.push({ o, grp, cloth, ring, fill, beam, y: 3 });
    }
  }
  update(dt) {
    this.t += dt; this.flagU.uT.value = this.t; const g = this.g, T = this.R.terrain, A = this.R.assets; this.decor.update(dt);
    if (!this.propInst) { this._pt = (this._pt || 0) - dt; if (this._pt <= 0) { this._pt = 0.5; this.buildProps(); } } else this.placeProps(false);
    for (const s of g.structs) { const v = this.structView(s); if (!v.model && v.info) this.tryStruct(v); const y = T.heightAt(s.x, s.y); v.root.position.set(s.x * PX, y - 0.05, s.y * PX);
      if (v.turret && s.aim !== undefined) { const want = Math.PI / 2 - s.aim - v.obj.rotation.y; let d = want - v.turret.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); v.turret.rotation.y += d * (1 - Math.exp(-dt * 8)); }
      if (s.hitT > 0) v.root.position.x += Math.sin(this.t * 90) * 0.03;
      if (!s.alive && v.alive) { v.alive = false; v.obj.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.25); if (o.material.emissive) o.material.emissive.setScalar(0); } }); v.sink = 0; this.R.fx.explosion(s.x, s.y, s.r * 2.2, 0xffa040, true); for (let i = 0; i < 5; i++) this.R.fx.explosion(s.x + (Math.random() - 0.5) * s.r * 2, s.y + (Math.random() - 0.5) * s.r * 2, s.r, 0xffa040, true, Math.random() * 3); this.R.shake(1); }
      if (!s.alive) { v.sink = Math.min(1, v.sink + dt * 0.25); v.obj.scale.y = (s.scale || 1) * (1 - v.sink * 0.55); v.obj.rotation.z = v.sink * 0.07; if (Math.random() < dt * 4) this.R.fx.smoke(s.x * PX + (Math.random() - 0.5) * 3, y + 2, s.y * PX + (Math.random() - 0.5) * 3, 2.2, 0x1c1a18, 4, 1.4, 0.6); }
      else if (s.hp < s.maxHp * 0.5 && Math.random() < dt * 3 * (1 - s.hp / s.maxHp)) { this.R.fx.smoke(s.x * PX + (Math.random() - 0.5) * 2, y + (v.h || 3) * 0.7, s.y * PX + (Math.random() - 0.5) * 2, 1.4, 0x2a2622, 3, 1.4, 0.5); if (s.hp < s.maxHp * 0.25 && Math.random() < 0.5) this.R.fx.fire(s.x * PX + (Math.random() - 0.5) * 2, y + (v.h || 3) * 0.5, s.y * PX + (Math.random() - 0.5) * 2, 0.9, 0xff8020, 0.7, 0, 2, 0); }
    }
    for (const f of this.flags) { const o = f.o; f.grp.position.set(o.x * PX, T.heightAt(o.x, o.y), o.y * PX); const own = o.owner; const pr = o.prog !== undefined ? o.prog : 0; const col = own === 0 ? SIDE_COL[0] : own === 1 ? SIDE_COL[1] : 0xb8b8b0; _c.set(col); f.cloth.material.color.lerp(_c, 0.1); f.ring.material.color.copy(f.cloth.material.color); f.beam.material.color.copy(f.cloth.material.color); f.fill.material.color.set(pr >= 0 ? SIDE_COL[0] : SIDE_COL[1]);
      const ty = own >= 0 ? 5.6 : 2.2 + Math.abs(pr) * 3.2; f.y = lerp(f.y, ty, 1 - Math.exp(-dt * 2)); f.cloth.position.y = f.y; f.fill.scale.setScalar(Math.max(0.01, Math.abs(pr)) * (o.r || 95) * PX); f.fill.position.y = 0.1; f.ring.position.y = 0.12; f.ring.material.opacity = o.contested ? 0.5 + Math.sin(this.t * 10) * 0.4 : 0.55; f.beam.material.opacity = o.mission ? 0.22 : 0.07; }
    // supply pickups
    const pk = g.pickups || []; if (!this.pickMeshes) this.pickMeshes = []; while (this.pickMeshes.length < pk.length) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 0.8), new THREE.MeshStandardMaterial({ color: 0x4a6a3a, roughness: 0.7, emissive: 0x304020 })); m.castShadow = true; this.group.add(m); this.pickMeshes.push(m); }
    this.pickMeshes.forEach((m, i) => { const p = pk[i]; m.visible = !!p; if (p) { m.position.set(p.x * PX, T.heightAt(p.x, p.y) + 0.4 + Math.sin(this.t * 3) * 0.06, p.y * PX); m.rotation.y = this.t; } });
  }
}
