// Hair styles built in code around the rest-pose head: curls, a loose fringe, longer swept hair and a textured crop.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../../shared/rng';

const C = new THREE.Vector3(0, 1.715, -0.008), R = new THREE.Vector3(0.08, 0.097, 0.102), UP = new THREE.Vector3(0, 1, 0);
const step = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
/** Direction from the middle of the head. a = 0 is the face, positive towards +x; e is the height angle. */
const dir = (a: number, e: number) => new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
/** Point on the scalp in that direction, lifted off it by `up` metres. */
const at = (d: THREE.Vector3, up: number) => d.clone().multiply(R).add(C).addScaledVector(d, up);
/** Where hair stops growing: high over the face, above the ears, low at the neck. */
const line = (a: number) => { const x = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return mix(mix(0.5, 0.02, step(x, 0.75, 1.25)), -0.7, step(x, 1.75, 2.4)); };

/** Tapered tube through the points; `shade` darkens or lightens the whole strand. */
function strand(pts: THREE.Vector3[], w: number, thick: number, shade: number, sides = 4) {
  const n = pts.length, P: number[] = [], K: number[] = [], I: number[] = [], t = new THREE.Vector3(), o = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), s = Math.sqrt(Math.max(0, 1 - k ** 3)) * Math.min(1, 0.45 + k * 2.2) + 0.03; t.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); o.subVectors(pts[i], C); o.addScaledVector(t, -o.dot(t)).normalize(); b.crossVectors(t, o);
    for (let j = 0; j < sides; j++) { const q = (j / sides) * Math.PI * 2, v = pts[i].clone().addScaledVector(b, Math.cos(q) * w * s).addScaledVector(o, Math.sin(q) * thick * s); P.push(v.x, v.y, v.z); const c = shade * mix(0.7, 1.12, k) * (Math.sin(q) < -0.5 ? 0.7 : 1); K.push(c, c, c); }
    if (i) for (let j = 0; j < sides; j++) { const u = (i - 1) * sides, x = u + j, y = u + ((j + 1) % sides); I.push(x, y, x + sides, y, y + sides, x + sides); }
  }
  return pack(P, K, I);
}
function pack(P: number[], K: number[], I: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
/** Solid under-layer, so no scalp shows between strands. */
function shell(low: (a: number) => number, lift: (a: number, e: number) => number) {
  const P: number[] = [], K: number[] = [], I: number[] = [], N = 36, M = 9; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const a = (j / N) * Math.PI * 2, e = mix(low(a), Math.PI / 2, i / M), v = at(dir(a, e), i ? lift(a, e) : 0); P.push(v.x, v.y, v.z); K.push(0.55, 0.55, 0.55); if (i && j) { const q = i * (N + 1) + j; I.push(q - N - 2, q - N - 1, q, q - N - 2, q, q - 1); } }
  return pack(P, K, I);
}
/** A corkscrew growing out of the scalp and sagging a little. */
function curl(r: Rng, d: THREE.Vector3, from: number, len: number, rad: number, w: number) {
  const o = d.clone().add(new THREE.Vector3(r.range(-0.5, 0.5), r.range(-0.55, 0.25), r.range(-0.5, 0.5))).normalize(), x = new THREE.Vector3().crossVectors(o, UP).normalize(), y = new THREE.Vector3().crossVectors(o, x), root = at(d, from), ph = r.range(0, 7), tw = r.range(1.1, 1.7) * (r.chance(0.5) ? 1 : -1), pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) { const k = i / 10, q = ph + k * tw * Math.PI * 2, s = rad * Math.min(1, 0.4 + k * 2); pts.push(root.clone().addScaledVector(o, len * k).addScaledVector(x, Math.cos(q) * s).addScaledVector(y, Math.sin(q) * s).addScaledVector(UP, -0.012 * k * k)); }
  return strand(pts, w, w, r.range(0.75, 1.3));
}
/** Evenly spread directions over the part of the head that grows hair. */
function spread(n: number, r: Rng, low: (a: number) => number) { const out: THREE.Vector3[] = []; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.75, e = Math.asin(y), a = i * 2.39996 + r.range(-0.12, 0.12); if (e > low(a)) out.push(dir(a, e)); } return out; }
/** Locks combed away from a crown or parting. */
function combed(r: Rng, n: number, crown: THREE.Vector3, end: (a: number) => { a: number; e: number }, vol: number, w: number, messy: number, arc = 0) {
  const out: THREE.BufferGeometry[] = []; for (let i = 0; i < n; i++) {
    const a = (i * 2.39996) % (Math.PI * 2), q = end(a), tip = dir(q.a + r.range(-0.12, 0.12), q.e + r.range(-messy, messy)), t0 = r.range(0.02, 0.62) * (i % 3 ? 1 : 0.2), pts: THREE.Vector3[] = [], up = vol * r.range(0.75, 1.2), side = r.range(-messy, messy) * 0.6, sv = new THREE.Vector3().crossVectors(tip, crown).normalize();
    for (let j = 0; j <= 8; j++) { const k = j / 8, t = mix(t0, 1, k), d = crown.clone().lerp(tip, t).addScaledVector(sv, side * Math.sin(k * Math.PI)); d.y += arc * Math.sin(t * Math.PI); d.normalize(); pts.push(at(d, 0.004 + up * (1 - 0.72 * t * t) * Math.min(1, 0.55 + k))); }
    out.push(strand(pts, w * r.range(0.8, 1.25), 0.0055, r.range(0.75, 1.3)));
  } return out;
}

const make: Record<number, () => THREE.BufferGeometry[]> = {
  // 3: a big round mop of curls
  3: () => { const r = new Rng(31), low = (a: number) => line(a) - 0.1, out = [shell(low, (a, e) => 0.036 + 0.007 * Math.sin(a * 7 + e * 9) + 0.014 * step(e, 0.2, 1.2))]; for (const d of spread(520, r, low)) out.push(curl(r, d, 0.018 + 0.016 * step(d.y, 0.2, 0.9), r.range(0.036, 0.062), r.range(0.009, 0.015), 0.0062)); return out; },
  // 4: short and tousled, with uneven tips over the forehead
  4: () => { const r = new Rng(44), front = (a: number) => Math.max(0, Math.cos(a)) ** 1.5, end = (a: number) => ({ a: a + 0.3 * front(a) * Math.sin(a * 9), e: line(a) + 0.05 - 0.2 * front(a) }); return [shell(line, () => 0.014), ...combed(r, 150, dir(Math.PI, 1.2), end, 0.03, 0.0085, 0.2), ...combed(r, 90, dir(0.5, 1.25), a => ({ a: a + 0.4, e: Math.max(line(a), 0.2) + 0.25 }), 0.042, 0.009, 0.35)]; },
  // 5: longer, parted off-centre and swept across, covering the tops of the ears
  5: () => { const r = new Rng(57), side = (a: number) => Math.abs(Math.sin(a)); const end = (a: number) => { /* never lower than the brow in front of the ears */ const f = Math.max(0, Math.cos(a)); return { a: a + (a < Math.PI ? 0.75 : -0.25) * f, e: Math.max(line(a) + 0.25 * f - 0.26 * side(a) - 0.12 * (1 - f), a < 1.35 || a > 5.1 ? 0.36 : -2) }; }; return [shell(line, () => 0.016), ...combed(r, 210, dir(-0.45, 1.0), end, 0.036, 0.0105, 0.11, 0.3), ...combed(r, 110, dir(Math.PI, 1.2), a => ({ a, e: line(a) - 0.1 + 0.5 * Math.max(0, Math.cos(a)) }), 0.034, 0.011, 0.12)]; },
  // 6: short curls on top, faded sides
  6: () => { const r = new Rng(63), low = (a: number) => Math.max(line(a), 0.34) + 0.02 * Math.sin(a * 5), out = [shell(low, () => 0.014)]; for (const d of spread(400, r, low)) out.push(curl(r, d, 0.006, r.range(0.02, 0.034), 0.0068, 0.0046)); return out; },
};
const cache = new Map<number, THREE.BufferGeometry | null>();
/** Geometry for a hair style number, or null when the style comes from the character model. */
export function hairGeometry(style: number) { let g = cache.get(style); if (g === undefined) cache.set(style, g = make[style] ? mergeGeometries(make[style]()) : null); return g; }
