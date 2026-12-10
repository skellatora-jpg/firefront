import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PX, CS, clamp, lerp } from './util.js';
import { Terrain, themeFor } from './terrain.js';
import { Assets } from './assets.js';
import { UnitViews, setRim } from './unitviews.js';
import { WorldObjects } from './objects.js';
import { FxSystem } from './fx.js';
import { FirstPerson } from './firstperson.js';
import { ModelViewer } from './preview.js';
import { RIM } from './assets.js';

const QUALITY = { low: { pr: 0.75, shadow: 0, bloom: false, far: 260 }, medium: { pr: 1, shadow: 2048, bloom: true, far: 320 }, high: { pr: 1.5, shadow: 4096, bloom: true, far: 380 } };

class Renderer3D {
  constructor() { this.THREE = THREE; this.ready = false; this.assets = new Assets(this); this.quality = 'medium'; this.cam = { x: 40, z: 48, yaw: 0, pitch: 0.92, dist: 46, tx: null, tz: null, shake: 0 }; this.time = 0; }
  init(canvas, overlay) {
    this.canvas = canvas; this.overlay = overlay; this.octx = overlay ? overlay.getContext('2d') : null;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(42, 1, 0.3, 400); this.scene.add(this.camera);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.sky = new Sky(); this.sky.scale.setScalar(3000); this.sky.material.fog = false; this.scene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.composer = new EffectComposer(r); this.renderPass = new RenderPass(this.scene, this.camera); this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.7, 0.92); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.ray = new THREE.Raycaster(); this.ready = true; this.setQuality(this.quality); this.resize();
    return this;
  }
  setQuality(q) { this.quality = QUALITY[q] ? q : 'medium'; const Q = QUALITY[this.quality]; if (!this.ready) return; this.renderer.shadowMap.enabled = !!Q.shadow; this.sun.castShadow = !!Q.shadow; if (Q.shadow) { this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } } this.bloom.enabled = Q.bloom; this.camera.far = Q.far; this.resize(); }
  resize() {
    if (!this.ready) return; const Q = QUALITY[this.quality]; const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight; const pr = Math.min(window.devicePixelRatio || 1, 2) * Q.pr;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.vw = w; this.vh = h;
    if (this.overlay) { const d = Math.min(window.devicePixelRatio || 1, 2); this.overlay.width = w * d; this.overlay.height = h * d; this.odpr = d; }
  }
  // ---------- game binding ----------
  setGame(g) {
    this.clearGame(); this.g = g; if (!g) return;
    const th = this.theme = themeFor(g.map);
    this.terrain = new Terrain(this, g.world); this.scene.add(this.terrain.group);
    this.objects = new WorldObjects(this, g); this.units = new UnitViews(this, g); this.fx = new FxSystem(this, g); this.fp = new FirstPerson(this, g);
    this.applyTheme(th);
    this.mapW = g.world.pw * PX; this.mapH = g.world.ph * PX;
    const hq = g.map.hq && g.map.hq[0]; if (hq) { this.cam.x = hq.x * PX + 22; this.cam.z = hq.y * PX; }
    this.cam.yaw = 0; this.cam.dist = 46; this.cam.pitch = 0.92;
  }
  clearGame() {
    if (this.fp) this.fp.dispose(); for (const k of ['terrain', 'objects', 'units', 'fx']) if (this[k]) { const o = this[k]; if (o.dispose) o.dispose(); if (o.group) { this.scene.remove(o.group); o.group.traverse(c => { if (c.geometry && !c.userData.shared) c.geometry.dispose(); }); } this[k] = null; } this.fp = null; this.g = null;
  }
  applyTheme(th) {
    const el = th.sun[0], az = th.sun[1]; this.sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    this.sun.color.set(th.sunCol); this.sun.intensity = th.sunI; this.hemi.color.set(th.amb); this.hemi.groundColor.set(new THREE.Color(th.fog).multiplyScalar(0.35)); this.hemi.intensity = th.ambI; RIM.i.value = th.sunI < 1.6 ? 0.55 : th.sunI < 2.6 ? 0.38 : 0.28;
    const u = this.sky.material.uniforms; u.turbidity.value = th.sky[0]; u.rayleigh.value = th.sky[1]; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(this.sunDir);
    this.scene.fog = new THREE.FogExp2(th.fog, th.fogD); this.fogBase = th.fogD;
    // sky tint for dark themes: blend sky toward the fog colour by rendering env from a tinted scene
    const envScene = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(1000); Object.keys(u).forEach(k => { if (s2.material.uniforms[k].value.copy) s2.material.uniforms[k].value.copy(u[k].value); else s2.material.uniforms[k].value = u[k].value; }); envScene.add(s2);
    if (this.envRT) this.envRT.dispose(); this.envRT = this.pmrem.fromScene(envScene, 0.04); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = th.envI !== undefined ? th.envI : 0.55; s2.geometry.dispose(); s2.material.dispose();
    this.skyTint = th.skyTint || null; this.renderer.toneMappingExposure = (th.exposure || 0.62) * 1.25;
  }
  // ---------- camera ----------
  camFocus(px, py, snap) { if (snap) { this.cam.x = px * PX; this.cam.z = py * PX; this.cam.tx = null; } else { this.cam.tx = px * PX; this.cam.tz = py * PX; } }
  camPan(dx, dz) { const c = this.cam, s = Math.sin(c.yaw), co = Math.cos(c.yaw); c.x += dx * co + dz * s; c.z += -dx * s + dz * co; c.tx = null; }
  camZoom(f) { this.cam.dist = clamp(this.cam.dist * f, 9, 120); }
  camRotate(dy, dp) { this.cam.yaw += dy; this.cam.pitch = clamp(this.cam.pitch + dp, 0.32, 1.45); }
  updateCamera(dt) {
    const c = this.cam; if (c.tx != null) { const k = 1 - Math.exp(-dt * 3.2); c.x = lerp(c.x, c.tx, k); c.z = lerp(c.z, c.tz, k); if (Math.hypot(c.x - c.tx, c.z - c.tz) < 0.3) c.tx = null; }
    if (this.mapW) { c.x = clamp(c.x, -4, this.mapW + 4); c.z = clamp(c.z, -4, this.mapH + 4); }
    if (this.fp && this.fp.active) { this.fp.updateCamera(dt); return; }
    const gy = this.terrain ? Math.max(-1, this.terrain.groundAt(c.x, c.z)) : 0; const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const cam = this.camera; cam.fov = 42; cam.near = 0.5; cam.position.set(c.x - Math.sin(c.yaw) * cp * c.dist * 0 + 0, 0, 0);
    cam.position.set(c.x + Math.sin(c.yaw) * 0 - Math.sin(c.yaw) * cp * c.dist * 0, gy + sp * c.dist, c.z + cp * c.dist);
    // orbit: camera sits "south" of target rotated by yaw
    const ox = Math.sin(c.yaw) * cp * c.dist, oz = Math.cos(c.yaw) * cp * c.dist; cam.position.set(c.x + ox, gy + sp * c.dist, c.z + oz);
    if (this.terrain) { const th = this.terrain.groundAt(cam.position.x, cam.position.z) + 1.5; if (cam.position.y < th) cam.position.y = th; }
    cam.up.set(0, 1, 0); cam.lookAt(c.x, gy + 0.8, c.z);
    if (c.shake > 0.001) { cam.position.x += (Math.random() - 0.5) * c.shake; cam.position.y += (Math.random() - 0.5) * c.shake; cam.rotation.z += (Math.random() - 0.5) * c.shake * 0.02; c.shake *= Math.exp(-dt * 7); }
    cam.updateProjectionMatrix();
  }
  shake(a) { this.cam.shake = Math.min(1.6, this.cam.shake + a); }
  updateSun() {
    const c = this.camera, t = this.sun.target.position; const fpv = this.fp && this.fp.active; const ext = fpv ? 38 : clamp(this.cam.dist * 1.05, 26, 95);
    if (fpv) t.set(c.position.x, 0, c.position.z); else t.set(this.cam.x, 0, this.cam.z - ext * 0.12);
    const sh = this.sun.shadow; const ms = sh.mapSize.x || 2048; const tex = ext * 2 / ms; t.x = Math.round(t.x / tex) * tex; t.z = Math.round(t.z / tex) * tex;
    this.sun.position.copy(t).addScaledVector(this.sunDir, 140); const sc = sh.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 20; sc.far = 320; sc.updateProjectionMatrix(); sh.bias = -0.0004; sh.normalBias = 0.06;
  }
  // screen (css px) -> sim px on the ground
  screenToWorld(sx, sy) {
    const v = new THREE.Vector2(sx / this.vw * 2 - 1, -(sy / this.vh) * 2 + 1); this.ray.setFromCamera(v, this.camera); const o = this.ray.ray.origin, d = this.ray.ray.direction; if (!this.terrain) return [0, 0];
    let t = 0, last = 0; for (let i = 0; i < 400; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; const h = this.terrain.groundAt(x, z); if (y <= h) { let a = last, b = t; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; const yy = o.y + d.y * m; if (yy <= this.terrain.groundAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } t = b; break; } last = t; t += Math.max(0.25, (y - h) * 0.5); if (t > 500) break; }
    return [(o.x + d.x * t) / PX, (o.z + d.z * t) / PX];
  }
  project(px, py, h = 0, out) { const v = this._pv || (this._pv = new THREE.Vector3()); v.set(px * PX, (this.terrain ? this.terrain.heightAt(px, py) : 0) + h, py * PX).project(this.camera); out = out || {}; out.x = (v.x * 0.5 + 0.5) * this.vw; out.y = (-v.y * 0.5 + 0.5) * this.vh; out.vis = v.z < 1 && v.z > -1; out.z = v.z; return out; }
  projectY(px, py, y, out) { const v = this._pv || (this._pv = new THREE.Vector3()); v.set(px * PX, y, py * PX).project(this.camera); out = out || {}; out.x = (v.x * 0.5 + 0.5) * this.vw; out.y = (-v.y * 0.5 + 0.5) * this.vh; out.vis = v.z < 1 && v.z > -1; return out; }
  unitAt(sx, sy) { return this.units ? this.units.pick(sx, sy) : null; }
  frame(dt) {
    if (!this.ready) return; this.time += dt; const g = this.g;
    if (g) { this.terrain.update(dt); this.objects.update(dt); this.units.update(dt); this.fx.update(dt); }
    this.updateCamera(dt); this.updateSun();
    if (g) { this.units.late(dt); if (this.fp.active) this.fp.late(dt); }
    this.sky.position.copy(this.camera.position);
    if (QUALITY[this.quality].bloom) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
}
const R3D = new Renderer3D(); R3D.ModelViewer = ModelViewer; R3D.PX = PX; R3D.setRim = setRim;
window.R3D = R3D;
window.FPS = { get active() { return !!(R3D.fp && R3D.fp.active); }, get unit() { return R3D.fp ? R3D.fp.unit : null; }, exit(r) { if (R3D.fp) R3D.fp.exit(r); }, controlUnit(u, dt) { if (R3D.fp) R3D.fp.controlUnit(u, dt); } };
export default R3D;
