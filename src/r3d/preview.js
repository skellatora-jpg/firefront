import * as THREE from 'three';
import { norm } from './assets.js';
import { ROTOR_MODE } from './unitviews.js';
const _v = new THREE.Vector3(), _b = new THREE.Box3();
// Small independent 3D view of one unit model: 'bust' portraits and 'full' codex turntable.
export class ModelViewer {
  constructor(R, canvas, opt = {}) {
    this.R = R; this.canvas = canvas; this.mode = opt.mode || 'full'; this.key = null; this.t = 0; this.talkT = 0; this.mood = 0; this.spin = opt.spin !== undefined ? opt.spin : 0.5; this.yaw = opt.yaw || 0;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05; this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(this.mode === 'bust' ? 24 : 30, 1, 0.05, 200);
    this.key1 = new THREE.DirectionalLight(0xfff0dc, 3.2); this.key1.position.set(2, 3, 4); this.rim = new THREE.DirectionalLight(opt.rim || 0x88aaff, 3.5); this.rim.position.set(-3, 2.5, -3.5); this.scene.add(this.key1, this.rim, new THREE.HemisphereLight(0xb0c0e0, 0x2a2420, 0.9));
    if (this.mode === 'full') { const g = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9, transparent: true, opacity: 0.7 })); g.rotation.x = -Math.PI / 2; this.floor = g; this.scene.add(g); }
    this.pivot = new THREE.Group(); this.scene.add(this.pivot); this.resize();
  }
  resize() { const w = this.canvas.clientWidth || this.canvas.width, h = this.canvas.clientHeight || this.canvas.height; if (!w || !h) return; const pr = Math.min(window.devicePixelRatio || 1, 2); this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.w = w; this.h = h; }
  setRim(c) { this.rim.color.set(c); }
  show(key, clip) {
    if (key === this.key && this.obj) { if (clip) this.play(clip); return; } this.key = key; this.want = clip || 'idle'; this.clear();
    const A = this.R.assets; const f = A.unitFile(key); if (!f) return; A.load(f).then(m => { if (!m || this.key !== key || this.disposed) return; this.clear(); const o = this.obj = A.clone(m); this.pivot.add(o); this.model = m; this.info = A.unitInfo(key) || {};
      this.mixer = new THREE.AnimationMixer(o); this.actions = {}; for (const k in m.clips) this.actions[k] = this.mixer.clipAction(m.clips[k]); this.head = null; this.rotors = []; o.traverse(n => { const nm = norm(n.name); if (n.isBone && nm === 'head') this.head = n; if (nm.startsWith('rotor')) this.rotors.push(n); if (n.isSkinnedMesh) n.frustumCulled = false; if (n.isMesh) { n.castShadow = false; } });
      this.play(this.want); this.mixer.update(0.01); o.updateMatrixWorld(true); _b.setFromObject(o); this.box = _b.clone(); this.frameCam(); });
  }
  clear() { if (this.obj) { this.pivot.remove(this.obj); this.obj = null; } if (this.mixer) { this.mixer.stopAllAction(); this.mixer = null; } this.cur = null; }
  play(name) { if (!this.actions) { this.want = name; return; } let a = this.actions[name] || this.actions.idle || Object.values(this.actions)[0]; if (!a) return; const once = ['attack', 'hit', 'death', 'death2'].includes(name); a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = name.startsWith('death'); a.play(); if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, 0.2, false); this.cur = a; this.curName = name; if (once && !name.startsWith('death')) { clearTimeout(this._bk); this._bk = setTimeout(() => { if (this.curName === name) this.play('idle'); }, a.getClip().duration * 1000 + 250); } }
  clips() { return this.model ? Object.keys(this.model.clips) : []; }
  frameCam() {
    const b = this.box; if (!b) return; const size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    if (this.mode === 'bust') { let hp = new THREE.Vector3(c.x, b.max.y - size.y * 0.14, c.z); let hh = Math.max(0.5, size.y * 0.34); if (this.head) { this.head.getWorldPosition(hp); hp.y += size.y * 0.02; hh = Math.max(0.42, Math.min(size.y * 0.36, 0.75 * (this.info.height || size.y) / 1.8)); } else if (size.y < size.x * 0.8 || size.y < size.z * 0.8) { hp.copy(c); hh = Math.max(size.x, size.y, size.z) * 0.62; }
      const d = hh / Math.tan(this.camera.fov * Math.PI / 360); this.look = hp; this.camera.position.set(hp.x + d * 0.42, hp.y + d * 0.06, hp.z + d * 0.9); this.camera.lookAt(hp); this.dist = d; }
    else { const r = Math.max(size.x, size.z) * 0.5; const hh = Math.max(size.y * 0.58, r * 0.9); const d = hh / Math.tan(this.camera.fov * Math.PI / 360) * 1.12; this.look = new THREE.Vector3(c.x, b.min.y + size.y * 0.5, c.z); this.camera.position.set(0, this.look.y + size.y * 0.12, d + r); this.camera.lookAt(this.look); if (this.floor) { this.floor.scale.setScalar(Math.max(1, r * 1.6)); this.floor.position.y = Math.max(0, b.min.y) + 0.001; } }
  }
  talk(sec = 2.5, mood = 0) { this.talkT = sec; this.mood = mood; }
  frame(dt) {
    if (this.disposed) return; this.t += dt; if (this.mixer) this.mixer.update(dt); { const rm = ROTOR_MODE[this.key]; for (const r of this.rotors || []) { if (rm) { if (r.userData.q0 === undefined) r.userData.q0 = r.quaternion.clone(); r.quaternion.copy(r.userData.q0); if (rm === 'sway') r.rotateY(Math.sin(this.t * 0.9) * 0.35); else r.rotateX(Math.sin(this.t * 1.5) * 0.08); } else r.rotation.y += dt * 30; } }
    if (this.mode === 'full') { if (!this.drag) this.yaw += dt * this.spin; this.pivot.rotation.y = this.yaw; }
    else { let y = Math.sin(this.t * 0.5) * 0.12; if (this.talkT > 0) { this.talkT -= dt; y += Math.sin(this.t * 9) * 0.035; this.pivot.position.y = Math.abs(Math.sin(this.t * 11)) * 0.008; this.key1.intensity = 3.2 + Math.sin(this.t * 14) * 0.5; } else { this.pivot.position.y = 0; this.key1.intensity = 3.2; } this.pivot.rotation.y = y; }
    this.renderer.render(this.scene, this.camera);
  }
  dispose() { this.disposed = true; this.clear(); this.renderer.dispose(); if (this.renderer.forceContextLoss) this.renderer.forceContextLoss(); }
}
