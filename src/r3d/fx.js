import * as THREE from 'three';
import { PX, clamp, lerp, rng } from './util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 2; const x = c.getContext('2d'); const r = rng(11);
  let g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * S * 0.24, rad = S * (0.12 + r() * 0.16); const cx = S * 1.5 + Math.cos(a) * d, cy = S / 2 + Math.sin(a) * d; g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, 'rgba(255,255,255,0.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill(); }
  g = x.createRadialGradient(S / 2, S * 1.5, 0, S / 2, S * 1.5, S * 0.4); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, S, S, S);
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(S * 1.2, S * 1.3); x.lineTo(S * 1.62, S * 1.18); x.lineTo(S * 1.8, S * 1.55); x.lineTo(S * 1.5, S * 1.82); x.lineTo(S * 1.25, S * 1.6); x.fill();
  const t = new THREE.CanvasTexture(c); return t;
}
const PV = 'attribute vec3 iPos; attribute vec2 iSR; attribute vec4 iCol; attribute float iTex; uniform float uFogD; varying vec2 vUv; varying vec4 vCol; varying float vFog; void main(){ vec4 mv = viewMatrix*vec4(iPos,1.); float c=cos(iSR.y), s=sin(iSR.y); vec2 q = position.xy; q = vec2(q.x*c-q.y*s, q.x*s+q.y*c); mv.xy += q*iSR.x; gl_Position = projectionMatrix*mv; vUv = uv*0.5 + vec2(mod(iTex,2.), 1.-floor(iTex/2.))*0.5; vCol = iCol; float d = length(mv.xyz)*uFogD; vFog = 1.-exp(-d*d); }';
const PF_ADD = 'uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol; varying float vFog; void main(){ float a = texture2D(uTex,vUv).a; gl_FragColor = vec4(vCol.rgb, a*vCol.a*(1.-vFog*0.8)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }';
const PF_ALPHA = 'uniform sampler2D uTex; uniform vec3 uLight; uniform vec3 uFogC; varying vec2 vUv; varying vec4 vCol; varying float vFog; void main(){ float a = texture2D(uTex,vUv).a; if(a*vCol.a<0.01) discard; gl_FragColor = vec4(mix(vCol.rgb*uLight, uFogC, vFog), a*vCol.a); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }';

class Particles {
  constructor(fx, add, cap) {
    this.cap = cap; this.n = 0; this.P = []; const q = new THREE.PlaneGeometry(2, 2); const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.aSR = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.aTex = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    for (const a of [this.aPos, this.aSR, this.aCol, this.aTex]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPos', this.aPos); g.setAttribute('iSR', this.aSR); g.setAttribute('iCol', this.aCol); g.setAttribute('iTex', this.aTex);
    this.mat = new THREE.ShaderMaterial({ uniforms: fx.U, vertexShader: PV, fragmentShader: add ? PF_ADD : PF_ALPHA, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 6 : 5; g.instanceCount = 0;
  }
  // o: x,y,z,vx,vy,vz,life,s0,s1,r,g,b,a,tex,grav,drag,rot,rv,bounce,fadeIn
  add(o) { if (this.P.length >= this.cap) this.P.splice(0, 8); o.max = o.life; this.P.push(o); }
  update(dt, T) {
    const P = this.P; let n = 0; const ap = this.aPos.array, as = this.aSR.array, ac = this.aCol.array, at = this.aTex.array;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.life -= dt; if (p.life <= 0) continue; const dr = Math.exp(-dt * (p.drag || 0)); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - (p.grav || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot = (p.rot || 0) + (p.rv || 0) * dt;
      if (p.bounce) { const gy = T.groundAt(p.x, p.z) + 0.03; if (p.y < gy) { p.y = gy; p.vy = -p.vy * 0.3; p.vx *= 0.5; p.vz *= 0.5; p.rv = 0; if (Math.abs(p.vy) < 0.4) { p.vy = 0; p.grav = 0; p.vx = p.vz = 0; } } }
      const k = 1 - p.life / p.max; const fi = p.fadeIn ? Math.min(1, k / p.fadeIn) : 1; const fo = p.hold ? Math.min(1, p.life / (p.max * (1 - p.hold))) : 1 - k;
      P[n] = p; ap[n * 3] = p.x; ap[n * 3 + 1] = p.y; ap[n * 3 + 2] = p.z; as[n * 2] = lerp(p.s0, p.s1 === undefined ? p.s0 : p.s1, p.ease ? 1 - (1 - k) * (1 - k) : k); as[n * 2 + 1] = p.rot; ac[n * 4] = p.r; ac[n * 4 + 1] = p.g; ac[n * 4 + 2] = p.b; ac[n * 4 + 3] = p.a * fi * fo; at[n] = p.tex || 0; n++;
    }
    P.length = n; this.geo.instanceCount = n; this.aPos.needsUpdate = this.aSR.needsUpdate = this.aCol.needsUpdate = this.aTex.needsUpdate = true;
  }
}
const RV = 'attribute vec3 iA; attribute vec3 iB; attribute float iW; attribute vec4 iCol; varying float vV; varying vec4 vCol; varying float vU; void main(){ vec4 a = viewMatrix*vec4(iA,1.), b = viewMatrix*vec4(iB,1.); vec3 p = mix(a.xyz,b.xyz,position.x); vec3 dir = normalize(b.xyz-a.xyz+vec3(1e-5)); vec3 side = normalize(cross(dir, normalize(p))); p += side*position.y*iW; gl_Position = projectionMatrix*vec4(p,1.); vV = position.y*2.; vU = position.x; vCol = iCol; }';
const RF = 'varying float vV; varying vec4 vCol; varying float vU; void main(){ float g = 1.-abs(vV); float e = smoothstep(0.,0.08,vU)*smoothstep(1.,0.92,vU); vec3 c = mix(vCol.rgb, vec3(1.)*max(1.,max(vCol.r,max(vCol.g,vCol.b))), smoothstep(0.55,1.,g)); gl_FragColor = vec4(c, pow(g,1.6)*vCol.a*e); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }';
class Ribbons {
  constructor(cap) {
    this.cap = cap; this.L = []; const q = new THREE.PlaneGeometry(1, 1); q.translate(0.5, 0, 0); const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.aA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.aB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.aW = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('iA', this.aA); g.setAttribute('iB', this.aB); g.setAttribute('iW', this.aW); g.setAttribute('iCol', this.aC);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RV, fragmentShader: RF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.n = 0;
  }
  begin() { this.n = 0; }
  seg(ax, ay, az, bx, by, bz, w, r, g, b, a) { if (this.n >= this.cap) return; const n = this.n++; const A = this.aA.array, B = this.aB.array, C = this.aC.array; A[n * 3] = ax; A[n * 3 + 1] = ay; A[n * 3 + 2] = az; B[n * 3] = bx; B[n * 3 + 1] = by; B[n * 3 + 2] = bz; this.aW.array[n] = w; C[n * 4] = r; C[n * 4 + 1] = g; C[n * 4 + 2] = b; C[n * 4 + 3] = a; }
  end() { this.geo.instanceCount = this.n; this.aA.needsUpdate = this.aB.needsUpdate = this.aW.needsUpdate = this.aC.needsUpdate = true; }
}
const col3 = (c, k = 1) => { _c.set(c); return [_c.r * k, _c.g * k, _c.b * k]; };

export class FxSystem {
  constructor(R, g) {
    this.R = R; this.g = g; this.group = new THREE.Group(); R.scene.add(this.group); const th = R.theme;
    this.U = { uTex: { value: atlas() }, uFogD: { value: th.fogD }, uLight: { value: new THREE.Color(th.amb).multiplyScalar(0.6).add(new THREE.Color(th.sunCol).multiplyScalar(0.55)) }, uFogC: { value: new THREE.Color(th.fog) } };
    this.add = new Particles(this, true, 2600); this.alpha = new Particles(this, false, 2600); this.rib = new Ribbons(700); this.group.add(this.alpha.mesh, this.add.mesh, this.rib.mesh);
    this.beams = []; this.texts = []; this.rings = []; this.lights = []; this.projPrev = new Map();
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffaa55, 0, 30, 1.6); l.userData.t = 0; this.group.add(l); this.lights.push(l); }
    const rg = new THREE.RingGeometry(0.86, 1, 48); rg.rotateX(-Math.PI / 2); this.ringGeo = rg; this.ringPool = [];
    const sg = new THREE.IcosahedronGeometry(1, 1); this.orbs = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.3 }), 160); this.orbs.count = 0; this.orbs.frustumCulled = false; this.orbs.castShadow = true; this.group.add(this.orbs);
    this.weather = null; this.makeWeather(g.weather && g.weather.kind || th.weather);
    // sim-facing effects object (legacy 2D API; 3D placement comes from g.rfx)
    const self = this; g.fx = { parts: [], beams: [], rings: [], flashes: [], texts: [], slashes: [], bolts: [], part() { }, explosion() { }, slash() { }, update() { }, drawUnder() { }, drawOver() { },
      beam(x1, y1, x2, y2, col, w, life) { self.simBeam(x1, y1, x2, y2, col, w, life); }, lightning(x1, y1, x2, y2, col) { self.simBeam(x1, y1, x2, y2, col, 3, 0.2, true); },
      ring(x, y, r0, r1, col, life) { self.ring(x, y, r0, r1, col, life); }, flash(x, y, r, col) { self.light(x * PX, R.terrain.heightAt(x, y) + 1.5, y * PX, col, r * PX * 5, 0.15); }, text(x, y, s, col) { self.text(x, y, s, col); } };
  }
  dispose() { this.add.geo.dispose(); this.alpha.geo.dispose(); this.rib.geo.dispose(); this.U.uTex.value.dispose(); if (this.weather) { this.weather.geometry.dispose(); this.weather.material.dispose(); } }
  hAt(px, py) { return this.R.terrain.heightAt(px, py); }
  // ---------- primitives (metres) ----------
  spark(x, y, z, n, col, sp = 6, life = 0.35) { const c = col3(col, 2.4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, e = Math.random() * 1.2, s = sp * (0.3 + Math.random()); this.add.add({ x, y, z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s + 1, vz: Math.sin(a) * Math.cos(e) * s, life: life * (0.5 + Math.random()), s0: 0.05 + Math.random() * 0.05, s1: 0.01, r: c[0], g: c[1], b: c[2], a: 1, tex: 2, grav: 12, drag: 1, bounce: true }); } }
  smoke(x, y, z, size = 1, col = 0x555555, life = 2, vy = 1.2, a = 0.5) { const c = col3(col); this.alpha.add({ x, y, z, vx: (Math.random() - 0.5) * 0.8 + this.wind, vy: vy * (0.6 + Math.random() * 0.8), vz: (Math.random() - 0.5) * 0.8, life: life * (0.7 + Math.random() * 0.6), s0: size * 0.5, s1: size * 2.2, r: c[0], g: c[1], b: c[2], a, tex: 1, drag: 0.8, rot: Math.random() * 6, rv: (Math.random() - 0.5) * 0.8, fadeIn: 0.12, ease: 1 }); }
  dust(x, y, z, n, col, size = 0.7, sp = 1.5) { const c = col3(col); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.alpha.add({ x, y, z, vx: Math.cos(a) * sp * Math.random(), vy: 0.4 + Math.random() * sp * 0.5, vz: Math.sin(a) * sp * Math.random(), life: 0.9 + Math.random() * 0.9, s0: size * 0.4, s1: size * 1.8, r: c[0], g: c[1], b: c[2], a: 0.38, tex: 1, drag: 1.6, rot: Math.random() * 6, fadeIn: 0.1, ease: 1 }); } }
  fire(x, y, z, size, col = 0xff8a30, life = 0.5, vx = 0, vy = 1.5, vz = 0) { const c = col3(col, 2.6); this.add.add({ x, y, z, vx: vx + (Math.random() - 0.5) * 0.6, vy, vz: vz + (Math.random() - 0.5) * 0.6, life: life * (0.6 + Math.random() * 0.8), s0: size, s1: size * 0.3, r: c[0], g: c[1], b: c[2], a: 0.85, tex: 1, drag: 1.5, rot: Math.random() * 6, rv: (Math.random() - 0.5) * 3 }); }
  glow(x, y, z, size, col, life = 0.12, k = 3) { const c = col3(col, k); this.add.add({ x, y, z, vx: 0, vy: 0, vz: 0, life, s0: size, s1: size * 0.4, r: c[0], g: c[1], b: c[2], a: 1, tex: 0 }); }
  chunks(x, y, z, n, col, sp = 7, size = 0.12) { const c = col3(col); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (0.3 + Math.random() * 0.8); this.alpha.add({ x, y, z, vx: Math.cos(a) * s, vy: 2 + Math.random() * sp, vz: Math.sin(a) * s, life: 1.6 + Math.random() * 1.5, s0: size * (0.5 + Math.random()), r: c[0], g: c[1], b: c[2], a: 1, tex: 3, grav: 14, drag: 0.2, rot: Math.random() * 6, rv: (Math.random() - 0.5) * 14, bounce: true, hold: 0.8 }); } }
  blood(x, y, z, n, col = 0x7a0a0a, dx = 0, dz = 0) { const c = col3(col); for (let i = 0; i < n; i++) this.alpha.add({ x, y, z, vx: dx * 2 + (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2.5, vz: dz * 2 + (Math.random() - 0.5) * 3, life: 0.5 + Math.random() * 0.4, s0: 0.05 + Math.random() * 0.07, s1: 0.02, r: c[0], g: c[1], b: c[2], a: 0.95, tex: 2, grav: 12, drag: 0.5 }); }
  light(x, y, z, col, range = 14, life = 0.2, inten = 60) { let l = this.lights[0]; for (const o of this.lights) if (o.userData.t < l.userData.t) l = o; l.position.set(x, y, z); l.color.set(col); l.distance = range; l.userData.t = life; l.userData.max = life; l.userData.i = inten; }
  ring(px, py, r0, r1, col, life = 0.5, w) { let m = this.ringPool.find(r => !r.visible); if (!m) { if (this.ringPool.length > 40) return; m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })); m.renderOrder = 4; this.group.add(m); this.ringPool.push(m); } m.visible = true; m.material.color.set(col); m.userData = { t: 0, life, r0: r0 * PX, r1: r1 * PX }; m.position.set(px * PX, this.hAt(px, py) + 0.12, py * PX); }
  text(px, py, s, col) { if (this.texts.length > 40) this.texts.shift(); this.texts.push({ x: px, y: py, s, col, t: 0, life: 1.5 }); }
  beam(a, b, col, w = 0.12, life = 0.2, jag = 0) { const o = { a: a.clone(), b: b.clone(), col: col3(col, 2.5), w, life, max: life, jag }; if (jag) { o.pts = []; const n = Math.max(3, Math.ceil(a.distanceTo(b) / 1.6)); for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i && i < n) p.add(_w.set((Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag)); o.pts.push(p); } } if (this.beams.length < 80) this.beams.push(o); }
  simBeam(x1, y1, x2, y2, col, w, life, jag) { const T = this.R.terrain; let a, b; if (Math.abs(x1 - x2) < 40 && y2 - y1 > 250) { const gy = this.hAt(x2, y2); a = new THREE.Vector3(x2 * PX, gy + 60, y2 * PX - 4); b = new THREE.Vector3(x2 * PX, gy, y2 * PX); } else { a = new THREE.Vector3(x1 * PX, this.hAt(x1, y1) + 1.3, y1 * PX); b = new THREE.Vector3(x2 * PX, this.hAt(x2, y2) + 1.2, y2 * PX); } this.beam(a, b, col, Math.max(0.08, (w || 3) * PX * 1.6), life || 0.2, jag ? 0.9 : 0); if (jag) this.light(b.x, b.y + 1, b.z, col, 18, 0.15, 50); }
  explosion(px, py, rpx, col = 0xffaa40, big, h = 0) {
    const x = px * PX, z = py * PX, r = Math.max(0.8, rpx * PX), gy = this.hAt(px, py), y = gy + 0.3 + h; const n = clamp(Math.round(r * 3.2), 5, 22);
    // 1. flash: a white-hot core for a split second, then a tinted bloom
    this.glow(x, y + r * 0.3, z, r * 1.1, 0xffffff, 0.06, 2.2); this.glow(x, y + r * 0.3, z, r * 2, col, 0.14, 1.4);
    // 2. fireball: small, fast, short-lived licks of flame (orange to deep red, a few hot yellow), so it reads as fire rather than a cream blob
    const hot = col3(0xffd27a, 2.0), mid = col3(col, 1.5), deep = col3(0xff4a12, 1.2);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, e = 0.15 + Math.random() * 1.2, s = r * (0.7 + Math.random() * 1.5), c = i % 4 === 0 ? hot : i % 2 ? mid : deep; const sz = r * (0.22 + Math.random() * 0.3);
      this.add.add({ x, y: y + r * 0.15, z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s + r * 0.5, vz: Math.sin(a) * Math.cos(e) * s, life: (0.2 + r * 0.025) * (0.6 + Math.random() * 0.8), s0: sz, s1: sz * 1.6, ease: 1, r: c[0], g: c[1], b: c[2], a: 0.7, tex: 1, drag: 3, rot: Math.random() * 6, rv: (Math.random() - 0.5) * 3 }); }
    // 3. smoke: dark, oily, fades in as the fire dies, rises and lingers (grim battlefield haze)
    for (let i = 0; i < n * 0.9; i++) { const a = Math.random() * 6.28, d = Math.random() * r * 0.7; const c = col3(i % 3 ? 0x1e1b18 : 0x3a352f); const sz = r * (0.55 + Math.random() * 0.5);
      this.alpha.add({ x: x + Math.cos(a) * d, y: y + Math.random() * r * 0.6, z: z + Math.sin(a) * d, vx: Math.cos(a) * r * 0.5 + this.wind, vy: 0.7 + r * 0.35 * (0.5 + Math.random()), vz: Math.sin(a) * r * 0.5, life: (2.2 + r * 0.35) * (0.7 + Math.random() * 0.6), s0: sz * 0.6, s1: sz * 2.6, r: c[0], g: c[1], b: c[2], a: 0.62, tex: 1, drag: 1.2, rot: Math.random() * 6, rv: (Math.random() - 0.5) * 0.5, fadeIn: 0.12 }); }
    // 4. ground dust ring thrown outward, 5. sparks and debris
    if (h < 1) { const dc = col3(0x6b604f); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random() * 0.4, s = r * (1.6 + Math.random() * 1.2), sz = r * (0.35 + Math.random() * 0.25);
      this.alpha.add({ x, y: gy + 0.2, z, vx: Math.cos(a) * s, vy: 0.3 + Math.random() * 0.6, vz: Math.sin(a) * s, life: 1.1 + Math.random() * 0.8, s0: sz, s1: sz * 2.4, r: dc[0], g: dc[1], b: dc[2], a: 0.4, tex: 1, drag: 2.4, rot: Math.random() * 6, fadeIn: 0.05 }); } }
    this.spark(x, y, z, Math.round(n * 1.3), 0xffc060, 7 + r * 2.4, 0.55); this.chunks(x, y, z, Math.round(n * 0.7), 0x2a2018, 4 + r * 1.8, 0.1 + r * 0.02);
    this.light(x, y + 1.2, z, col, 8 + r * 6, 0.32, 40 + r * 40); this.ring(px, py, rpx * 0.3, rpx * 1.4, 0xffe0b0, 0.25);
    const d = this.R.camera.position.distanceTo(_v.set(x, y, z)); this.R.shake(clamp(r * 1.4 / Math.max(6, d), 0, 0.5));
    if (h < 1) this.R.terrain.crater(px, py, rpx * 0.55, clamp(r * 0.09, 0.12, 0.45));
  }
  muzzle(v, weapon, P) {
    const u = v.u; const m = v.muzzlePos(_v); const col = P && P.col || '#ffcc66'; const big = u.def.vehicle || u.def.size > 12; const s = (big ? 1.5 : 0.55) * (P && P.inst === 'beam' ? 0.7 : 1);
    this.glow(m.x, m.y, m.z, s, col, 0.07, 3.5); const dx = Math.sin(v.yaw), dz = Math.cos(v.yaw); this.glow(m.x + dx * s * 0.5, m.y, m.z + dz * s * 0.5, s * 0.6, 0xffffff, 0.05, 3);
    if (big || Math.random() < 0.35) this.light(m.x, m.y, m.z, col, big ? 16 : 7, 0.07, big ? 60 : 14);
    if (big) for (let i = 0; i < 4; i++) this.smoke(m.x + dx * i * 0.3, m.y, m.z + dz * i * 0.3, 0.6, 0x666666, 1.2, 0.6, 0.35);
    return m;
  }
  onEvent(e) {
    const R = this.R, T = R.terrain, g = this.g; const PR = (typeof PROJ !== 'undefined') ? PROJ : {};
    switch (e.type) {
      case 'shot': {
        const v = e.unit && R.units.view(e.unit); const P = PR[e.weapon] || {}; let m = null; if (v && !v.hidden && e.inst !== 'melee') m = this.muzzle(v, e.weapon, P).clone(); else if (e.x !== undefined) m = new THREE.Vector3(e.x * PX, this.hAt(e.x, e.y) + (e.h ? e.h * PX : 1.3), e.y * PX);
        if (!m || e.tx === undefined) break; const tgt = new THREE.Vector3(e.tx * PX, this.hAt(e.tx, e.ty) + (e.th ? e.th * PX : 1.0), e.ty * PX); const col = P.col || '#ffffff';
        if (e.inst === 'beam') { this.beam(m, tgt, col, Math.max(0.07, (P.w || 3) * 0.045), (P.life || 0.2) + 0.06); this.glow(tgt.x, tgt.y, tgt.z, 0.9, col, 0.15); }
        else if (e.inst === 'lightning') { if (e.pts && e.pts.length >= 4) { let a = m; for (let i = 2; i < e.pts.length; i += 2) { const b = new THREE.Vector3(e.pts[i] * PX, this.hAt(e.pts[i], e.pts[i + 1]) + 1.1, e.pts[i + 1] * PX); this.beam(a, b, col, 0.09, 0.2, 0.7); a = b; } } else this.beam(m, tgt, col, 0.09, 0.2, 0.7); this.light(tgt.x, tgt.y, tgt.z, col, 12, 0.12, 30); }
        else if (e.inst === 'flame') { const d = tgt.clone().sub(m); const L = d.length(); d.normalize(); for (let i = 0; i < 9; i++) { const sp = 9 + Math.random() * 7; this.fire(m.x, m.y, m.z, 0.25 + Math.random() * 0.3, i % 3 ? col : 0xfff0a0, Math.min(0.9, L / sp + 0.15), d.x * sp, d.y * sp + 0.6, d.z * sp); } if (Math.random() < 0.4) this.light(m.x + d.x * 2, m.y, m.z + d.z * 2, col, 10, 0.1, 25); }
        else if (e.inst === 'psy') { this.beam(m, tgt, col, 0.25, 0.25, 0.35); this.ring(e.tx, e.ty, 4, 34, col, 0.4); }
        else if (e.inst === 'ring') { this.ring(e.x, e.y, 10, (e.unit && e.unit.def.range || 120) * 0.9, col, 0.6); }
        break;
      }
      case 'melee': { const v = e.unit && R.units.view(e.unit); if (v && e.hit && e.target) { const tv = e.target.isStruct ? null : R.units.view(e.target); const p = tv ? tv.root.position : _v.set(e.x * PX, this.hAt(e.x, e.y), e.y * PX); const a = v.yaw; const y = p.y + 1.1; const cx = (p.x + v.root.position.x) / 2, cz = (p.z + v.root.position.z) / 2; const A = new THREE.Vector3(cx - Math.cos(a) * 0.7, y + 0.5, cz + Math.sin(a) * 0.7), B = new THREE.Vector3(cx + Math.cos(a) * 0.7, y - 0.4, cz - Math.sin(a) * 0.7); this.beam(A, B, 0xffffff, 0.1, 0.12); } break; }
      case 'impact': { const x = e.x * PX, z = e.y * PX, y = this.hAt(e.x, e.y) + (e.h !== undefined ? e.h * PX : 0.9); const t = e.target;
        if (t === 'flesh') this.blood(x, y, z, 5); else if (t === 'ecto') this.spark(x, y, z, 4, 0xa0f0ff, 3, 0.4); else if (t === 'metal') { this.spark(x, y, z, 6, 0xffd080, 7); this.glow(x, y, z, 0.35, 0xffe0a0, 0.06); } else if (t === 'shield') { this.glow(x, y, z, 1.1, 0x80c0ff, 0.15); } else if (t === 'wall') { this.dust(x, y, z, 3, 0x8a8478, 0.5); this.spark(x, y, z, 2, 0xffd080, 4); } else { this.dust(x, this.hAt(e.x, e.y) + 0.1, z, 3, new THREE.Color(R.theme.fog).multiplyScalar(0.7).getHex(), 0.5); }
        break; }
      case 'explosion': this.explosion(e.x, e.y, e.r || 40, e.col || 0xffaa40, (e.r || 0) > 60, e.h ? e.h * PX : 0); break;
      case 'strike': this.explosion(e.x, e.y, e.r || 80, 0xffb050, true); break;
      case 'death': { const u = e.unit; if (!u) break; const x = e.x * PX, z = e.y * PX, y = this.hAt(e.x, e.y); const f = u.def.faction; const bl = { slime: 0x60c030, spirit: 0x90e0ff, alien: 0x50d0b0, demon: 0x8a1010, goblin: 0x3a6a20, reptile: 0x7a1414, elf: 0x8a1420 }[f] || 0x7a0a0a;
        if (e.kind === 'gib') { this.blood(x, y + 1, z, 26, bl); this.chunks(x, y + 1, z, 8, bl, 5, 0.1); } else if (e.kind === 'dissolve') { for (let i = 0; i < 12; i++) this.add.add({ x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 1.6, z: z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 1 + Math.random(), vz: 0, life: 1 + Math.random(), s0: 0.3, s1: 0.05, r: 0.5, g: 1.6, b: 1.9, a: 0.7, tex: 0 }); }
        else if (e.kind === 'wreck') { this.explosion(e.x, e.y, 46, 0xffa040, true, u.def.fly ? 4 : 0.5); } else if (!u.def.vehicle) this.blood(x, y + 1.1, z, 8, bl, (e.ix || 0) * PX * 0.1, (e.iy || 0) * PX * 0.1);
        break; }
      case 'collapse': { const cx = (e.x + (e.w || 0) / 2), cy = (e.y + (e.h || 0) / 2); for (let i = 0; i < 26; i++) { const px = e.x + Math.random() * (e.w || 60), py = e.y + Math.random() * (e.h || 60); this.smoke(px * PX, this.hAt(px, py) + Math.random() * 2.5, py * PX, 2.4, 0x7a746a, 3.5, 0.8, 0.6); } this.chunks(cx * PX, this.hAt(cx, cy) + 2, cy * PX, 30, 0x5a544c, 6, 0.22); R.shake(0.5); break; }
      case 'propbreak': { const x = e.x * PX, z = e.y * PX, y = this.hAt(e.x, e.y); this.chunks(x, y + 0.5, z, 10, 0x5a4a3a, 4, 0.1); this.dust(x, y + 0.3, z, 5, 0x6a6258, 0.8); break; }
      case 'capture': { const o = e.obj; if (o) { this.ring(o.x, o.y, 10, (o.r || 95) * 1.3, e.side === 0 ? 0x4aa8ff : 0xff5a4a, 0.9); this.ring(o.x, o.y, 10, (o.r || 95) * 0.8, 0xffffff, 0.6); } break; }
      case 'spawn': this.ring(e.x, e.y, 6, 46, e.side === 0 ? 0x4aa8ff : 0xff5a4a, 0.5); break;
      case 'levelup': this.ring(e.x, e.y, 6, 50, 0xffd040, 0.8); this.text(e.x, e.y, '★ ' + (typeof RANKS !== 'undefined' && RANKS[e.rank] || 'PROMOTED'), '#ffd040'); break;
      case 'ability': this.ring(e.x, e.y, 6, 40, 0xffffff, 0.4); break;
      case 'power': this.ring(e.x, e.y, 10, (e.r || 120), 0xffe080, 0.9); break;
      case 'decal': { if (e.k === 'scorch' || e.k === 'crack') T.scorch(e.x, e.y, e.r || 20, e.a || 0.6); else T.stain && T.stain(e.x, e.y, (e.r || 10), e.a || 0.6, e.k === 'goo' ? [70, 130, 40] : [110, 16, 16]); break; }
      case 'text': this.text(e.x, e.y, e.s, e.col || '#fff'); break;
      case 'casing': { const x = e.x * PX, z = e.y * PX; this.alpha.add({ x, y: this.hAt(e.x, e.y) + 1.3, z, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random(), vz: (Math.random() - 0.5) * 2, life: 1.6, s0: 0.03, r: 0.8, g: 0.62, b: 0.25, a: 1, tex: 2, grav: 12, bounce: true, hold: 0.8 }); break; }
      case 'weather': this.makeWeather(e.kind); break;
    }
  }
  // ---------- weather ----------
  makeWeather(kind) {
    if (this.weather) { this.group.remove(this.weather); this.weather.geometry.dispose(); this.weather.material.dispose(); this.weather = null; } this.wkind = kind; this.wind = 0;
    const cfg = { rain: { n: 2600, col: 0xaab8c8, size: 0.05, fall: 24, line: 0.7, a: 0.16, wind: 3 }, snow: { n: 3200, col: 0xffffff, size: 0.09, fall: 1.6, a: 0.8, wind: 1.6, sway: 1 }, ash: { n: 1500, col: 0x9a9690, size: 0.07, fall: 0.8, a: 0.6, wind: 0.9, sway: 1 }, embers: { n: 800, col: 0xff7a20, size: 0.07, fall: -1.4, a: 1, wind: 1.2, sway: 1, add: 1 }, fireflies: { n: 320, col: 0xd0ff70, size: 0.09, fall: 0, a: 1, wind: 0, sway: 2, add: 1 }, dust: { n: 1600, col: 0xd8c098, size: 0.1, fall: 0.2, a: 0.35, wind: 6, sway: 0.6 } }[kind]; if (!cfg) return;
    this.wind = cfg.wind * 0.3; const B = 46, n = cfg.n; const pos = new Float32Array(n * (cfg.line ? 6 : 3)); const r = rng(3);
    for (let i = 0; i < n; i++) { const x = r() * B, y = r() * 26, z = r() * B; if (cfg.line) { pos.set([x, y, z, x, y + cfg.line, z], i * 6); } else pos.set([x, y, z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const U = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uB: { value: B }, uFall: { value: cfg.fall }, uWind: { value: cfg.wind }, uSway: { value: cfg.sway || 0 }, uSize: { value: cfg.size }, uCol: { value: new THREE.Color(cfg.col).multiplyScalar(cfg.add ? 3 : 1) }, uA: { value: cfg.a }, uH: { value: 1 } };
    const vs = `uniform float uT,uB,uFall,uWind,uSway,uSize,uH; uniform vec3 uCam; varying float vA; void main(){ vec3 p = position; float id = fract(sin(dot(position.xz,vec2(12.9898,78.233)))*43758.5453); p.y -= uT*uFall*(0.8+id*0.4); p.x += uT*uWind + sin(uT*(0.6+id)+id*40.)*uSway; p.z += cos(uT*(0.5+id)+id*20.)*uSway;
      vec3 o = uCam - vec3(uB*0.5, 8., uB*0.5); p = mod(p - o, vec3(uB,26.,uB)) + o; vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = uSize*uH/max(0.5,-mv.z); vA = smoothstep(uB*0.5, uB*0.3, length(p.xz-uCam.xz)) * smoothstep(0.3,1.5,-mv.z); }`;
    const fs = `uniform vec3 uCol; uniform float uA; varying float vA; void main(){ ${cfg.line ? '' : 'vec2 q = gl_PointCoord-0.5; float d = 1.-smoothstep(0.2,0.5,length(q));'} gl_FragColor = vec4(uCol, uA*vA${cfg.line ? '' : '*d'}); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`;
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: cfg.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.weather = cfg.line ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); this.weather.frustumCulled = false; this.weather.renderOrder = 8; this.group.add(this.weather);
  }
  // ---------- per frame ----------
  update(dt) {
    const g = this.g, R = this.R, T = R.terrain; const PR = (typeof PROJ !== 'undefined') ? PROJ : {};
    if (g.rfx && g.rfx.length) { for (const e of g.rfx) { try { R.units.onEvent(e); this.onEvent(e); if (R.onSimEvent) R.onSimEvent(e); } catch (err) { if (!this._warned) { this._warned = 1; console.warn('fx event error', e.type, err); } } } g.rfx.length = 0; }
    if (g.shake > 0.5) { R.shake(g.shake * 0.012); }
    // projectiles
    this.rib.begin(); let oi = 0; const seen = this._seen = (this._seen || 0) + 1; const o3 = this._o || (this._o = new THREE.Object3D());
    for (const p of g.projs) {
      const P = p.P || PR[p.type] || {}; const x = p.x * PX, z = p.y * PX; const y = T.heightAt(p.x, p.y) + (p.h !== undefined ? p.h * PX : 1.2); let pv = this.projPrev.get(p); if (!pv) { pv = { x, y, z, s: seen }; this.projPrev.set(p, pv); }
      let dx = x - pv.x, dy = y - pv.y, dz = z - pv.z; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d; const c = col3(P.col || '#ffffff', 2.6);
      if (P.size) { const s = P.size * PX * 1.5; if (P.glow || P.trail === 'fire') { this.glow(x, y, z, s * 3.2, P.col, 0.05, 2.5); } if (oi < 160 && !P.wavy) { o3.position.set(x, y, z); o3.rotation.set(p.rot || 0, (p.rot || 0) * 0.7, 0); o3.scale.setScalar(P.rock ? s * 1.1 : s * 0.8); o3.updateMatrix(); this.orbs.setMatrixAt(oi, o3.matrix); this.orbs.setColorAt(oi, _c.set(P.rock ? P.col : 0x222222)); oi++; }
        if (P.wavy) this.glow(x, y, z, s * 3.5, P.col, 0.08, 2);
        if (P.trail === 'smoke' && Math.random() < dt * 60) { this.smoke(x - dx * 0.3, y, z - dz * 0.3, 0.35, 0x9a9690, 0.9, 0.3, 0.4); this.glow(x - dx * 0.4, y, z - dz * 0.4, 0.6, 0xffa040, 0.05); } if (P.trail === 'fire' && Math.random() < dt * 50) this.fire(x, y, z, s * 1.6, P.col, 0.3, 0, 0.5, 0);
        if (p.type === 'glob' && Math.random() < dt * 20) this.blood(x, y, z, 1, 0x80e030); }
      else { const len = Math.max(0.5, (P.len || 10) * PX * 2.6); this.rib.seg(x - dx * len, y - dy * len, z - dz * len, x, y, z, Math.max(0.05, (P.w || 2) * 0.035), c[0], c[1], c[2], 1); if (P.disc) this.glow(x, y, z, 0.3, P.col, 0.04); }
      pv.x = x; pv.y = y; pv.z = z; pv.s = seen;
    }
    if (this.projPrev.size > g.projs.length + 40) for (const [k, v] of this.projPrev) if (v.s !== seen) this.projPrev.delete(k);
    this.orbs.count = oi; this.orbs.instanceMatrix.needsUpdate = true; if (this.orbs.instanceColor) this.orbs.instanceColor.needsUpdate = true;
    // beams
    for (let i = this.beams.length - 1; i >= 0; i--) { const b = this.beams[i]; b.life -= dt; if (b.life <= 0) { this.beams.splice(i, 1); continue; } const a = b.life / b.max; if (b.pts) for (let k = 0; k < b.pts.length - 1; k++) { const p = b.pts[k], q = b.pts[k + 1]; this.rib.seg(p.x, p.y, p.z, q.x, q.y, q.z, b.w * (0.5 + a), b.col[0], b.col[1], b.col[2], a); } else this.rib.seg(b.a.x, b.a.y, b.a.z, b.b.x, b.b.y, b.b.z, b.w * (0.4 + a * 0.8), b.col[0], b.col[1], b.col[2], a); }
    this.rib.end();
    // hazards (gas clouds etc.) and objective smoke
    for (const hz of (g.hazards || [])) if (Math.random() < dt * 10) { const a = Math.random() * 6.28, d = Math.random() * hz.r * 0.8; const px = hz.x + Math.cos(a) * d, py = hz.y + Math.sin(a) * d; if (hz.kind === 'fire' || hz.kind === 'burn') this.fire(px * PX, this.hAt(px, py) + 0.2, py * PX, 0.7, 0xff8020, 0.7, 0, 1.8, 0); else this.smoke(px * PX, this.hAt(px, py) + 0.5, py * PX, 1.6, hz.col || 0x80a040, 2.4, 0.3, 0.4); }
    for (const w of (g.warnings || [])) if (w.t > 0 && Math.random() < dt * 6) this.ring(w.x, w.y, (w.r || 60) * 0.9, (w.r || 60), 0xff4030, 0.35);
    for (const l of this.lights) { if (l.userData.t > 0) { l.userData.t -= dt; l.intensity = Math.max(0, l.userData.t / l.userData.max) * l.userData.i; } else l.intensity = 0; }
    for (const m of this.ringPool) if (m.visible) { const u = m.userData; u.t += dt; const k = u.t / u.life; if (k >= 1) { m.visible = false; continue; } m.scale.setScalar(lerp(u.r0, u.r1, 1 - (1 - k) * (1 - k))); m.material.opacity = (1 - k) * 0.9; }
    for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.t += dt; if (t.t > t.life) this.texts.splice(i, 1); }
    this.add.update(dt, T); this.alpha.update(dt, T);
    if (this.weather) { const U = this.weather.material.uniforms; U.uT.value += dt * (g.weatherFx && (g.weatherFx.blizzard > 0 || g.weatherFx.sandstorm > 0) ? 2.5 : 1); U.uCam.value.copy(R.fp && R.fp.active ? R.camera.position : _v.set(R.cam.x, R.camera.position.y * 0.35, R.cam.z)); U.uH.value = R.vh * (R.renderer.getPixelRatio()) * 1.2; }
    const storm = g.weatherFx && (g.weatherFx.blizzard > 0 || g.weatherFx.sandstorm > 0); const fd = R.fogBase * (storm ? 2.6 : 1); R.scene.fog.density = lerp(R.scene.fog.density, fd, 1 - Math.exp(-dt * 0.8)); this.U.uFogD.value = R.scene.fog.density;
    if (g.flashT > 0) R.hemi.intensity = R.theme.ambI * 3; else R.hemi.intensity = lerp(R.hemi.intensity, R.theme.ambI, 0.2);
  }
}
