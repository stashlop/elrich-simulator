import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Assets } from '../assets/Assets';
import { Avatar } from '../characters/Avatar';
import { Kit, type Part } from './GeoBuilder';
import { onSeat } from './Traffic';

const PINK = '#f0609c', BLACK = '#101012', KURTA = '#ecd189', THREAD = '#6a1c2c';
/** Cloth stretched over nose, cheeks and chin: the convex outline of the head, a little further out. */
function maskFor(head: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = head.attributes.position, z0 = 0.01, D = 48, W = 28, H = 12, pos: number[] = [], ix: number[] = [], dir = (k: number) => (k / (D - 1) - 0.5) * Math.PI;
  const outline = (y: number) => { const h = new Float32Array(D).fill(0.02); for (let i = 0; i < P.count; i++) { if (P.getZ(i) < -0.03 || Math.abs(P.getY(i) - y) > 0.013) continue; for (let k = 0; k < D; k++) h[k] = Math.max(h[k], P.getX(i) * Math.sin(dir(k)) + (P.getZ(i) - z0) * Math.cos(dir(k))); } return (a: number) => { let r = 9; for (let k = 0; k < D; k++) { const c = Math.cos(a - dir(k)); if (c > 0.15) r = Math.min(r, h[k] / c); } return r + 0.005; }; };
  const rows = Array.from({ length: 17 }, (_, i) => outline(1.545 + i * 0.008)), rad = (a: number, y: number) => { const f = Math.max(0, Math.min(15.999, (y - 1.545) / 0.008)), i = Math.floor(f); return rows[i](a) + (rows[i + 1](a) - rows[i](a)) * (f - i); };
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const a = (i / W - 0.5) * 2.5, side = Math.abs(a) / 1.25, top = 1.669 - 0.03 * side ** 1.4, bot = 1.553 + 0.052 * side ** 2.2, y = bot + (top - bot) * j / H, r = rad(a, y); pos.push(Math.sin(a) * r, y, z0 + Math.cos(a) * r); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * (W + 1) + i; ix.push(q, q + 1, q + W + 1, q + 1, q + W + 2, q + W + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** The one rider everybody knows: pink half helmet, black mask, round black specs and a cream kurta with maroon embroidery. */
export function scootyRider(a: Assets, seat: [number, number]): Part[] {
  const v = new Avatar(a, { who: 0, skin: 1, hair: 1, hairColor: '#120e0c', top: 3, topColor: KURTA, topAccent: THREAD, pattern: 0, bottom: 0, bottomColor: '#26262b', shoeColor: '#2a211c', beard: 0, glasses: 0, bag: false, build: 0 }, { face: 11.3 });
  const M = { flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.05 }), glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28 }) };
  // half helmet: a shell down to the tops of the ears, black rim and peak, straps meeting under the chin
  const h = new Kit(), shell = (r: number, to: number, c: string, y = 1.716) => h.add(new THREE.SphereGeometry(r, 36, 18, 0, Math.PI * 2, 0, to), c, new THREE.Matrix4().makeScale(0.94, 1.02, 1.12).setPosition(0, y, -0.004), 'gloss'); shell(0.127, 1.5, PINK); shell(0.1262, 1.6, BLACK);
  h.box(0, 1.738, 0.146, 0.13, 0.008, 0.045, BLACK, 'gloss', [0.3, 0, 0]); for (const s of [-1, 1]) { h.box(s * 0.03, 1.835, 0.02, 0.012, 0.012, 0.15, '#ffffff', 'gloss', [0, 0, -s * 0.24]); h.tube([[s * 0.108, 1.712, 0.012], [s * 0.093, 1.64, 0.03], [s * 0.066, 1.578, 0.05], [0, 1.548, 0.062]], 0.0045, BLACK, 'flat', 14); h.tube([[s * 0.084, 1.668, 0], [s * 0.081, 1.64, 0.035], [s * 0.066, 1.625, 0.078]], 0.0022, BLACK, 'flat', 8); }
  const g = new Kit(); for (const s of [-1, 1]) { g.torus(s * 0.034, 1.695, 0.111, 0.025, 0.0034, BLACK, [0, s * 0.2, 0], 'gloss'); g.cyl(s * 0.034, 1.695, 0.11, 0.024, 0.024, 0.002, '#5a6870', 'glass', [Math.PI / 2, 0, -s * 0.2], 18); g.tube([[s * 0.058, 1.699, 0.103], [s * 0.078, 1.702, 0.05], [s * 0.08, 1.698, -0.005]], 0.003, BLACK, 'gloss', 8); } g.box(0, 1.7, 0.115, 0.02, 0.005, 0.005, BLACK, 'gloss');
  // embroidery down the front, laid on the cloth wherever this body's chest happens to be
  const e = new Kit(), shirt = v.meshes.find(m => m.name.startsWith('Shirt')), P = shirt?.geometry.attributes.position; const front = (x: number, y: number) => { let z = 0.08; if (P) for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i) - x) < 0.03 && Math.abs(P.getY(i) - y) < 0.025) z = Math.max(z, P.getZ(i)); return z + 0.004; }, low = new Kit();
  for (let i = 0; i < 8; i++) { const y = 1.462 - i * 0.042, k = y < 1.27 ? low : e, z = front(0, y) + (y < 1.27 ? 0.012 : 0.004); k.box(0, y, z, i % 2 ? 0.02 : 0.008, 0.02, 0.006, THREAD); k.box(0, y + 0.005, z + 0.001, 0.034, 0.005, 0.006, THREAD); if (i % 2) for (const s of [-1, 1]) k.box(s * 0.014, y - 0.011, z, 0.005, 0.014, 0.006, THREAD, 'flat', [0, 0, s * 0.5]); }
  // everything on the head was modelled around eyes at one fixed place: move it to where this person's eyes are
  const D = new THREE.Vector3(0, v.brow.y - 1.697, v.brow.z - 0.098); h.add(maskFor(v.meshes.find(m => m.name === 'Skin')!.geometry.clone().translate(-D.x, -D.y, -D.z)), BLACK); v.attach('Head', [...h.parts(M), ...g.parts(M)].map(p => ({ ...p, geometry: p.geometry.translate(D.x, D.y, D.z) }))); v.attach('spine_03', e.parts(M)); v.attach('spine_02', low.parts(M));
  // skin under the mask steps back so that nose and chin never poke through
  const body = v.still(21, 0.4, (name, r, p, n) => { if (name !== 'Skin') return; const y = r.y - D.y, z = r.z - D.z, x = Math.abs(r.x); if (z > 0.018 && y < 1.668 - 0.55 * x && y > 1.562 + 0.25 * x) p.addScaledVector(n, -0.006); });
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), own = new Set<THREE.Material>(Object.values(M)), out: Part[] = []; for (const p of body) if (own.has(p.material as THREE.Material)) { const src = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry, q = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) q.setAttribute(k, src.attributes[k]); by.set(p.material as THREE.Material, [...(by.get(p.material as THREE.Material) ?? []), q]); } else out.push(p); for (const [material, l] of by) out.push({ geometry: mergeGeometries(l)!, material });
  return onSeat(v, out, seat);
}
