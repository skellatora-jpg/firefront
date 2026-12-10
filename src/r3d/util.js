import * as THREE from 'three';
export const PX = 1 / 16;      // sim pixels -> metres
export const CS = 1.5;         // cell size in metres (24 px)
export function hash2(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y, s = 0) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export function fbm(x, y, o = 4, s = 0) { let a = 0, amp = 0.5, n = 0; for (let i = 0; i < o; i++) { a += vnoise(x, y, s + i * 17) * amp; n += amp; x *= 2.03; y *= 2.03; amp *= 0.5; } return a / n; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const loader = new THREE.TextureLoader(); const cache = {};
export function tex(name, srgb) {
  const k = name + (srgb ? 's' : 'l'); if (cache[k]) return cache[k];
  const t = loader.load('assets/tex/' + name + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache[k] = t; return t;
}
let _noiseTex = null;
export function noiseTex() {
  if (_noiseTex) return _noiseTex; const N = 256, d = new Uint8Array(N * N * 4);
  const tile = (x, y, f, s) => { // tileable value noise
    const p = N / f; const fx = x / p, fy = y / p; const xi = Math.floor(fx), yi = Math.floor(fy), xf = fx - xi, yf = fy - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (a, b) => hash2(((a % f) + f) % f, ((b % f) + f) % f, s); const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), e = h(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; for (let c = 0; c < 4; c++) { let v = 0, amp = 0.5, n = 0; for (let o = 0; o < 4; o++) { v += tile(x, y, (4 << o), c * 31 + o) * amp; n += amp; amp *= 0.5; } d[i + c] = clamp(v / n * 255, 0, 255); } }
  _noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); _noiseTex.wrapS = _noiseTex.wrapT = THREE.RepeatWrapping; _noiseTex.magFilter = THREE.LinearFilter; _noiseTex.minFilter = THREE.LinearMipmapLinearFilter; _noiseTex.generateMipmaps = true; _noiseTex.needsUpdate = true; return _noiseTex;
}
let _waterN = null;
export function waterNormalTex() {
  if (_waterN) return _waterN; const N = 256, d = new Uint8Array(N * N * 4); const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let k = 1; k <= 5; k++) { const a = k * 1.7, f = k * 2; v += Math.sin((x * Math.cos(a) + y * Math.sin(a)) / N * Math.PI * 2 * f + k * k) / k; } h[y * N + x] = v; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const gx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], gy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]; const n = new THREE.Vector3(-gx * 2.2, -gy * 2.2, 1).normalize(); const i = (y * N + x) * 4; d[i] = n.x * 127 + 128; d[i + 1] = n.y * 127 + 128; d[i + 2] = n.z * 127 + 128; d[i + 3] = 255; }
  _waterN = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); _waterN.wrapS = _waterN.wrapT = THREE.RepeatWrapping; _waterN.magFilter = THREE.LinearFilter; _waterN.minFilter = THREE.LinearMipmapLinearFilter; _waterN.generateMipmaps = true; _waterN.needsUpdate = true; return _waterN;
}
export function disposeTree(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }
