import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export class Assets {
  constructor(R) { this.R = R; this.loader = new GLTFLoader(); this.models = {}; this.pending = {}; this.base = 'assets/models/'; this.man = (typeof MODEL_MANIFEST !== 'undefined') ? MODEL_MANIFEST : { units: {}, props: {}, structs: {}, kit: {} }; this.loaded = 0; this.total = 0; }
  has(file) { return !!this.models[file]; }
  load(file) {
    if (this.models[file]) return Promise.resolve(this.models[file]); if (this.pending[file]) return this.pending[file]; this.total++;
    return this.pending[file] = new Promise(res => {
      this.loader.load(this.base + file, g => {
        const m = { scene: g.scene, clips: {}, nodes: {}, bones: {} };
        for (const c of g.animations) m.clips[norm(c.name)] = c;
        g.scene.traverse(o => { m.nodes[norm(o.name)] = o; if (o.isBone) m.bones[norm(o.name)] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = !o.isSkinnedMesh; const mat = o.material; if (mat) { if (mat.transparent && mat.opacity > 0.98) mat.transparent = false; mat.envMapIntensity = 0.9; if (mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0) mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 1.6); if (o.geometry.attributes.color) mat.vertexColors = true; } } });
        this.models[file] = m; this.loaded++; res(m);
      }, undefined, e => { console.warn('model load failed', file, e && e.message); this.models[file] = null; this.loaded++; res(null); });
    });
  }
  unitInfo(key) { return this.man.units[key] || null; }
  unitFile(key) { const i = this.man.units[key]; return i ? i.file : null; }
  getUnit(key) { const f = this.unitFile(key); if (!f) return null; const m = this.models[f]; if (m === undefined) { this.load(f); return null; } return m; }
  clone(m) { const s = SkeletonUtils.clone(m.scene); return s; }
  preloadGame(g, onProgress) {
    const files = new Set(); const facs = new Set(g.sides.map(s => s.faction)); facs.add('spirit'); facs.add('demon');
    for (const k in this.man.units) if (facs.has(k.split('_')[0])) files.add(this.man.units[k].file);
    for (const k in this.man.props) for (const f of (this.man.props[k].files || [this.man.props[k].file])) if (f) files.add(f);
    for (const k in this.man.structs) { const f = k.split('_')[1]; if (!f || facs.has(f)) files.add(this.man.structs[k].file); }
    for (const k in (this.man.kit || {})) if (this.man.kit[k].file) files.add(this.man.kit[k].file);
    for (const f of ['debris.glb', 'supply.glb', 'flag.glb']) if (this.man.misc && this.man.misc[f]) files.add(f);
    const list = [...files]; let n = 0; return Promise.all(list.map(f => this.load(f).then(() => { n++; if (onProgress) onProgress(n / list.length); }))).then(() => true);
  }
}
