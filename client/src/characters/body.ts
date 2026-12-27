// Turns the shared body file (scripts/people.mjs) into one particular person: shape, skeleton and skin under the clothes.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** Share of each stored person in this one: a friend is [[0, 1]], a passer-by a mix of two. */
export type Mix = [number, number][];
/** Same order as BITS in scripts/people.mjs. */
const HIDES = ['TShirt', 'Shirt', 'Hoodie', 'Kurta', 'Vest', 'Jacket', 'Jeans', 'Shorts', 'Joggers', 'Cargo', 'Sneakers', 'Leather', 'Sandals', 'Saree', 'Kicks'];
type Points = Record<string, number[]>;
interface Extras { unit: number; shapes: string[]; faces: string[]; rest: Points; joints: Points[] }
interface Bone { name: string; parent: number; t: THREE.Vector3; r: THREE.Quaternion; at: THREE.Vector3; turn: THREE.Quaternion }
export interface Fit { place: THREE.Vector3[]; inverse: THREE.Matrix4[]; scale: number; /** Joints of the person with arms out, as clothes and props expect. */ at: Map<string, THREE.Vector3>; stand: THREE.Matrix4[] }

/** Which bone a limb bone points at. Bodies are modelled with the arms lowered, the animations expect them straight out. */
const NEXT: Record<string, string> = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot', hand: 'middle_01', thumb_01: 'thumb_02', thumb_02: 'thumb_03', thumb_03: 'thumb_04_leaf' };
for (const f of ['index', 'middle', 'ring', 'pinky']) { NEXT[f + '_01'] = f + '_02'; NEXT[f + '_02'] = f + '_03'; NEXT[f + '_03'] = f + '_04_leaf'; }
const frame = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), z = x.clone().cross(b).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); };

export class People {
  readonly info: Extras; readonly bones: Bone[] = []; private index = new Map<string, number>(); readonly meshes = new Map<string, THREE.SkinnedMesh>(); private cache = new Map<string, THREE.BufferGeometry>(); private fits = new Map<string, Fit>();
  constructor(g: GLTF) {
    this.info = (g.scene.userData.shapes ? g.scene.userData : (g.parser.json as { scenes: { extras: Extras }[] }).scenes[0].extras) as Extras; g.scene.updateMatrixWorld(true);
    let sk: THREE.Skeleton | null = null; g.scene.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { this.meshes.set(m.name, m); sk ??= m.skeleton; } });
    sk!.bones.forEach((b, i) => { this.index.set(b.name, i); this.bones.push({ name: b.name, parent: sk!.bones.indexOf(b.parent as THREE.Bone), t: b.position.clone(), r: b.quaternion.clone(), at: b.getWorldPosition(new THREE.Vector3()), turn: b.getWorldQuaternion(new THREE.Quaternion()) }); });
  }
  has(n: string) { return this.meshes.has(n); }
  /** Skeleton for a person: bones keep the directions the animations were made for, but take this body's lengths. */
  fit(mix: Mix | null): Fit {
    const key = JSON.stringify(mix); let f = this.fits.get(key); if (f) return f; const J = this.bones.map(b => { const v = new THREE.Vector3(), add = (p: Points, w: number) => { const q = p[b.name]; if (q) v.add(new THREE.Vector3().fromArray(q).multiplyScalar(w)); }; if (mix) for (const [i, w] of mix) add(this.info.joints[i], w); else add(this.info.rest, 1); return v; });
    const ix = (n: string) => this.index.get(n)!, hips = (l: THREE.Vector3[]) => l[ix('thigh_l')].clone().add(l[ix('thigh_r')]).multiplyScalar(0.5), old = this.bones.map(b => b.at), scale = hips(J).y / hips(old).y; J[ix('pelvis')].copy(hips(J)).addScaledVector(hips(old).sub(old[ix('pelvis')]), -scale); J[ix('root')].set(0, 0, 0);
    const T: THREE.Vector3[] = [], A: THREE.Quaternion[] = [], place: THREE.Vector3[] = [], inverse: THREE.Matrix4[] = [], stand: THREE.Matrix4[] = [], one = new THREE.Vector3(scale, scale, scale);
    this.bones.forEach((b, i) => {
      const base = b.name.slice(0, -2), side = b.name.slice(-2), to = NEXT[base] && this.index.get(NEXT[base] + side), a = new THREE.Quaternion();
      if (to !== undefined && to !== '') { const n = J[to].clone().sub(J[i]), o = old[to].clone().sub(old[i]); if (base === 'hand') { const across = (l: THREE.Vector3[]) => l[ix('pinky_01' + side)].clone().sub(l[ix('index_01' + side)]); a.copy(frame(o, across(old))).multiply(frame(n, across(J)).invert()); } else a.setFromUnitVectors(n.normalize(), o.normalize()); } else if (b.parent >= 0 && /leaf/.test(b.name)) a.copy(A[b.parent]);
      A.push(a); const p = b.parent; T.push(p < 0 ? J[i].clone() : J[i].clone().sub(J[p]).applyQuaternion(A[p]).add(T[p])); place.push(p < 0 ? T[i].clone() : T[i].clone().sub(T[p]).applyQuaternion(this.bones[p].turn.clone().invert()).divideScalar(scale));
      inverse.push(new THREE.Matrix4().compose(J[i], a.clone().invert().multiply(b.turn), one).invert()); stand.push(new THREE.Matrix4().compose(T[i], b.turn, one).multiply(inverse[i]));
    });
    f = { place, inverse, scale, stand, at: new Map(this.bones.map((b, i) => [b.name, T[i]])) }; this.fits.set(key, f); return f;
  }
  /** A garment, hair style or body for this person. `worn` leaves out skin that the clothes cover. */
  shape(name: string, mix: Mix, worn: string[] = [], trim: [number, number] | null = null): THREE.BufferGeometry {
    const key = name + JSON.stringify(mix), src = this.meshes.get(name)!; let g = this.cache.get(key);
    if (!g) {
      const s = src.geometry, P = s.attributes.position, n = P.count, U = this.info.unit, pos = new Float32Array(n * 3), rest = new Float32Array(n * 3), names = Object.keys(src.morphTargetDictionary ?? {}), M = s.morphAttributes.position ?? [], d = src.morphTargetDictionary!; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rest[i * 3 + k] = pos[i * 3 + k] = P.getComponent(i, k) * U;
      for (const [i, w] of mix) { const m = M[d[this.info.shapes[i]]]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) pos[v * 3 + k] += m.getComponent(v, k) * U * w; }
      const SI = s.attributes.skinIndex, SW = s.attributes.skinWeight, stand = this.fit(null).stand, a = new THREE.Vector3(), b = new THREE.Vector3(), sum = new THREE.Vector3(); for (let v = 0; v < n; v++) { a.fromArray(rest, v * 3); sum.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = SW.getComponent(v, k); if (w) sum.addScaledVector(b.copy(a).applyMatrix4(stand[SI.getComponent(v, k)]), w); } sum.toArray(rest, v * 3); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smooth(pos, s.index!.array, s.getAttribute('_weld')), 3)); g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('uv', s.attributes.uv); g.setAttribute('skinIndex', SI); g.setAttribute('skinWeight', SW); g.setIndex(s.index);
      const moving = names.filter(q => !this.info.shapes.includes(q)); if (moving.length) { g.morphTargetsRelative = true; g.morphAttributes.position = moving.map(q => { const m = M[d[q]], o = new Float32Array(n * 3); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) o[v * 3 + k] = m.getComponent(v, k) * U; const t = new THREE.BufferAttribute(o, 3); t.name = q; return t; }); }
      this.cache.set(key, g);
    }
    if (trim) { /* cloth tucked away under other cloth would only poke through it: keep heights between trim[0] and trim[1] */ const k3 = key + trim, c = this.cache.get(k3); if (c) return c; const R = g.attributes.rest, I = g.index!, keep: number[] = [], ok = (i: number) => R.getY(i) > trim[0] && R.getY(i) < trim[1]; for (let i = 0; i < I.count; i += 3) { const [x, y, z] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (ok(x) || ok(y) || ok(z)) keep.push(x, y, z); } const q = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) q.setAttribute(n, a); q.setIndex(keep); this.cache.set(k3, q); return q; }
    if (name !== 'Skin') return g; const mask = worn.reduce((q, w) => q | (HIDES.includes(w) ? 1 << HIDES.indexOf(w) : 0), 0), k2 = key + mask; let q = this.cache.get(k2); if (q) return q;
    const H = src.geometry.getAttribute('_hide'), I = g.index!, keep: number[] = []; for (let i = 0; i < I.count; i += 3) { const [x, y, z] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!(H.getX(x) & mask) || !(H.getX(y) & mask) || !(H.getX(z) & mask)) keep.push(x, y, z); }
    q = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) q.setAttribute(n, a); q.morphAttributes = g.morphAttributes; q.morphTargetsRelative = true; q.setIndex(keep); this.cache.set(k2, q); return q;
  }
  /** Fresh bones for one person. */
  skeleton(fit: Fit) { const bones = this.bones.map((b, i) => { const q = new THREE.Bone(); q.name = b.name; q.position.copy(fit.place[i]); q.quaternion.copy(b.r); return q; }); this.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); }); bones[this.index.get('root')!].scale.setScalar(fit.scale); return new THREE.Skeleton(bones, fit.inverse); }
}
/** Normals that stay smooth across the seams of the texture layout. */
function smooth(p: Float32Array, I: ArrayLike<number>, weld: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const n = p.length / 3, S = new Float32Array(n * 3), out = new Float32Array(n * 3); for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) { const w = weld.getX(I[i + k]) * 3; S[w] += x; S[w + 1] += y; S[w + 2] += z; } }
  for (let i = 0; i < n; i++) { const w = weld.getX(i) * 3, l = Math.hypot(S[w], S[w + 1], S[w + 2]) || 1; for (let k = 0; k < 3; k++) out[i * 3 + k] = S[w + k] / l; } return out;
}
