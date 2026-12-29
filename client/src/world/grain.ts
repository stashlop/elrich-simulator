import * as THREE from 'three';

/**
 * One small sheet of tileable noise that every surface shader reads instead of working noise out for each pixel.
 * Red: soft clouds. Green: fine grain. Blue: other clouds. Alpha: distance to the nearest crack.
 * Red, green and blue are spread evenly from 0 to 1, so "above 0.7" always means three tenths of the surface.
 */
const N = 256;
function sheet(): THREE.DataTexture {
  const hash = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const clouds = (first: number, octaves: number, gain: number, seed: number) => {
    const out = new Float32Array(N * N); let a = 1; for (let o = 0; o < octaves; o++, a *= gain) { const n = first << o; for (let y = 0; y < N; y++) { const v = y * n / N, j = Math.floor(v), g = v - j, gy = g * g * (3 - 2 * g), j1 = (j + 1) % n; for (let x = 0; x < N; x++) { const u = x * n / N, i = Math.floor(u), f = u - i, fx = f * f * (3 - 2 * f), i1 = (i + 1) % n, s = seed + o; out[y * N + x] += a * ((hash(i, j, s) * (1 - fx) + hash(i1, j, s) * fx) * (1 - gy) + (hash(i, j1, s) * (1 - fx) + hash(i1, j1, s) * fx) * gy); } } }
    const order = new Uint32Array(N * N).map((_, i) => i).sort((p, q) => out[p] - out[q]), even = new Uint8Array(N * N); order.forEach((p, i) => { even[p] = i * 256 / (N * N); }); return even;
  };
  const r = clouds(4, 6, 0.55, 1), g = clouds(24, 4, 0.7, 20), b = clouds(5, 5, 0.5, 40), out = new Uint8Array(N * N * 4), K = 7, px = (i: number, j: number) => (i + 0.1 + 0.8 * hash(i, j, 60)) / K, py = (i: number, j: number) => (j + 0.1 + 0.8 * hash(i, j, 61)) / K;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const q = y * N + x, wx = (x + (r[q] - 128) * 0.09) / N, wy = (y + (b[q] - 128) * 0.09) / N, ci = Math.floor(wx * K), cj = Math.floor(wy * K); let d1 = 9, d2 = 9;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const a = ((ci + i) % K + K) % K, c = ((cj + j) % K + K) % K; let dx = Math.abs(((wx % 1) + 1) % 1 - px(a, c)), dy = Math.abs(((wy % 1) + 1) % 1 - py(a, c)); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx, dy) * K; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    out[q * 4] = r[q]; out[q * 4 + 1] = g[q]; out[q * 4 + 2] = b[q]; out[q * 4 + 3] = Math.min(255, (d2 - d1) * 255);
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
export const grain = { value: sheet() };

/** Shader side: nz() reads the sheet, bumped() tilts a normal by a height given in metres. */
export const GRAIN = /* glsl */`
uniform sampler2D uNz;
vec4 nz(vec2 p){return texture2D(uNz,p);}
vec3 bumped(vec3 n,vec3 p,float h){vec3 a=dFdx(p),b=dFdy(p),r1=cross(b,n),r2=cross(n,a);float d=dot(a,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g);}`;
