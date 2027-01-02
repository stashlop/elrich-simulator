import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Assets } from '../assets/Assets';
import { Kit, type Part } from './GeoBuilder';
import type { Mat } from './materials';
import { DECAL, decalUV } from './decals';
import { FOOT, isVehicle, vehicle } from './vehicles';
import { weather } from './materials';
import { isPiece, notices, piece, sacks } from './pieces';
import { isStall, stall } from './stalls';
import { temple } from './temple';
import { bush, palm, tree } from './trees';

const HP = Math.PI / 2;
export const PAINTS = ['#e9e6df', '#8d9298', '#7a1f1c', '#1f3d63', '#2c2e31', '#b7b9ba', '#5a6b3b', '#c9b48a'];

/** Every prop is a list of instancable parts, origin at ground centre, front facing +x. */
export class PropLibrary {
  private cache = new Map<string, Part[]>();
  constructor(private a: Assets, private mats: Record<Mat, THREE.MeshStandardMaterial>) {}
  get(k: string): Part[] { let p = this.cache.get(k); if (!p) { p = this.make(k); for (const q of p) { q.geometry.computeBoundingSphere(); } this.cache.set(k, p); } return p; }

  /** Downloaded model -> normalised parts. `len` scales the longest horizontal side (or the height when axis is 'y'). */
  glb(name: string, len: number, axis: 'x' | 'y' = 'x', turn = 0, filter?: (m: THREE.Mesh) => boolean): Part[] {
    const g = this.a.models.get(name); if (!g) { console.warn('[props] missing', name); return []; } g.scene.updateMatrixWorld(true);
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
    g.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (filter && !filter(m))) return; const geo = toFloat(m.geometry); geo.applyMatrix4(m.matrixWorld); if (m.matrixWorld.determinant() < 0) flip(geo); const mt = m.material as THREE.Material; const l = groups.get(mt); if (l) l.push(geo); else groups.set(mt, [geo]); });
    const all = [...groups.values()].flat(), box = new THREE.Box3(); for (const q of all) { q.computeBoundingBox(); box.union(q.boundingBox!); }
    const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), alongZ = axis === 'x' && s.z > s.x, k = len / (axis === 'y' ? s.y : Math.max(s.x, s.z));
    const M = new THREE.Matrix4().makeRotationY((alongZ ? HP : 0) + turn).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)); all.forEach(q => q.applyMatrix4(M));
    const flat: { m: THREE.MeshStandardMaterial; g: THREE.BufferGeometry[] }[] = [], parts: Part[] = [];
    for (const [mt, gs] of groups) { const m = mt as THREE.MeshStandardMaterial; if (m.map) { const u = m.clone(); u.side = THREE.DoubleSide; if (!m.metalnessMap) u.metalness = 0; u.vertexColors = false; if (m.transparent || m.alphaTest > 0 || /leaf|leaves|foliage|flower|shrub|plant/i.test(m.name)) { u.transparent = false; u.alphaTest = 0.4; u.roughness = 0.9; } weather(u, 0.12); parts.push({ geometry: strip(gs, true), material: u }); } else flat.push({ m, g: gs }); }
    if (flat.length) {
      const vol = (f: typeof flat[0]) => f.g.reduce((q, x) => q + area(x), 0); const cand = flat.filter(f => { const h = { h: 0, s: 0, l: 0 }; f.m.color.getHSL(h); return !/window|glass|wheel|tire|black|grey|gray|light/i.test(f.m.name) && (h.s > 0.12 || h.l > 0.3); }).sort((p, q) => vol(q) - vol(p))[0];
      const bake = (f: typeof flat[0], white: boolean) => f.g.map(q => tinted(q, white ? new THREE.Color(1, 1, 1) : f.m.color)); const isCar = /car|truck|bus/.test(name);
      if (isCar && cand) parts.push({ geometry: strip(bake(cand, true), false), material: this.mats.paint, tint: true });
      const rest = flat.filter(f => !(isCar && f === cand)), glass = rest.filter(f => /window|glass|windshield/i.test(f.m.name)), other = rest.filter(f => !glass.includes(f));
      if (glass.length) parts.push({ geometry: strip(glass.flatMap(f => f.g.map(q => tinted(q, new THREE.Color('#1c2327')))), false), material: this.mats.glass }); if (other.length) parts.push({ geometry: strip(other.flatMap(f => bake(f, false)), false), material: this.mats.flat });
    }
    return parts;
  }
  private kit(f: (k: Kit) => void): Part[] { const k = new Kit(true); f(k); return k.parts(this.mats as unknown as Record<string, THREE.Material>); }

  /** The dark that gathers under a vehicle. */
  private shade(k: string): Part { const [l, w] = FOOT[k], u = decalUV(DECAL.blob[0]), g = new THREE.PlaneGeometry(l, w).rotateX(-HP).translate(0, 0.036, 0), n = g.attributes.uv, c = new Float32Array(n.count * 3).fill(1); for (let i = 0; i < n.count; i++) n.setXY(i, n.getX(i) ? u.u1 : u.u0, n.getY(i) ? u.v1 : u.v0); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return { geometry: g, material: this.mats.decal }; }
  private make(k: string): Part[] {
    if (isStall(k)) return stall(k, this.mats.craft); if (isPiece(k)) return piece(k, this.mats.craft); if (isVehicle(k)) return [...vehicle(k), this.shade(k.replace('~', ''))]; const light = k.endsWith('~'); if (light) k = k.slice(0, -1);
    switch (k) {
      case 'covered_car': return this.glb(k, 4.4);
      case 'tree0': case 'tree1': case 'tree2': case 'tree3': return tree(this.a, +k[4], light); case 'palm': return palm(this.a, light);
      case 'bushes': return bush(this.a, light);
      case 'lamp': return this.lamp(); case 'bench': return this.glb('painted_wooden_bench', 1.3); case 'barrier': return this.glb('concrete_road_barrier', 1.5); case 'bin': return this.glb('metal_trash_can', 1.85);
      case 'shrine': return this.kit(temple);
      case 'trash': return this.glb('trashbag', 0.65); case 'gas': return this.glb('small_lpg_tank', 0.65, 'y'); case 'utility': return this.glb('utility_box_01', 1.2, 'y'); case 'chair': return this.glb('plastic_monobloc_chair_01', 0.85, 'y'); case 'crate1': return this.glb('wooden_crate_02', 1.25); case 'carton': return this.glb('cardboard_box_01', 0.55);
      case 'chairs': return merge(this.get('chair'), [[0, 0, 0, 0.3], [0.8, 0, 0.35, -2.2]]); case 'crates': return merge(this.get('crate1'), [[0, 0, -0.27, 0], [0.06, 0, 0.28, 0.1], [-0.1, 0.5, 0, 0.06]]).concat(merge(this.get('pcrate'), [[0.42, 0.5, 0.2, 0.4], [-0.55, 1.0, 0, 0.2]])); case 'boxes': return merge(this.get('carton'), [[0, 0, 0, 0], [0.5, 0, 0.1, 0.5], [0.15, 0.32, 0.05, 0.25]]);
      case 'pole': return this.pole(false); case 'pole_t': return this.pole(true); case 'signal': return this.signal();
      case 'pipe': return this.kit(q => { for (const [y, z] of [[0.62, 0]]) { q.cyl(0, y, z, 0.62, 0.62, 2.6, '#a39e94', 'concrete', [0, 0, HP], 22, true); q.add(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 22, 1, true).scale(-1, 1, 1).rotateZ(HP).translate(0, y, z), '#57534d'); q.add(new THREE.RingGeometry(0.5, 0.62, 22).rotateY(HP).translate(1.3, y, z), '#8f8a80'); q.add(new THREE.RingGeometry(0.5, 0.62, 22).rotateY(-HP).translate(-1.3, y, z), '#8f8a80'); q.cyl(-1.18, y, z, 0.69, 0.69, 0.24, '#968f84', 'concrete', [0, 0, HP], 22, true); } for (const x of [-0.7, 0.7]) for (const z of [-0.5, 0.5]) q.box(x, 0.08, z, 0.2, 0.16, 0.16, '#8a5a3a', 'wood'); });
      case 'bricks': return this.kit(q => { for (let y = 0; y < 9; y++) for (let x = 0; x < 7; x++) for (let z = 0; z < 4; z++) { if (y === 8 && (x + z) % 3) continue; if (x > 0 && x < 6 && z > 0 && z < 3 && y < 7) continue; const n = (x * 7 + y * 3 + z * 5) % 5 - 2; q.add(new THREE.BoxGeometry(0.248, 0.101, 0.237), ['#a04a31', '#b15d3e', '#8a4029', '#98553f'][(x * 3 + y * 2 + z * 5 + (x * z) % 3) % 4], new THREE.Matrix4().makeRotationY(n * 0.011).setPosition(-0.77 + x * 0.256 + (y % 2) * 0.02 + n * 0.003, 0.051 + y * 0.103, -0.37 + z * 0.245 + ((x + y * 2) % 3 - 1) * 0.006), 'concrete'); } });
      case 'handcart': return this.kit(q => { for (let i = 0; i < 9; i++) q.box(0, 0.735, -0.5 + i * 0.125, 2.0, 0.045, 0.115, ['#8f6542', '#7b5433', '#9a7450'][i % 3], 'wood', [0, 0, (i % 3 - 1) * 0.004]); for (const x of [-0.8, 0, 0.8]) q.box(x, 0.69, 0, 0.07, 0.05, 1.08, '#5d3d24', 'wood'); for (const s of [-1, 1]) { q.box(0.2, 0.64, s * 0.46, 2.6, 0.075, 0.07, '#6b4a2f', 'wood'); q.torus(-0.2, 0.42, s * 0.62, 0.4, 0.032, '#5b4736', [0, 0, 0], 'metal'); q.cyl(-0.2, 0.42, s * 0.62, 0.075, 0.075, 0.13, '#4a3524', 'metal', [HP, 0, 0], 10); for (let i = 0; i < 6; i++) q.box(-0.2, 0.42, s * 0.62, 0.78, 0.028, 0.026, '#7b5433', 'wood', [0, 0, i * Math.PI / 6]); q.cyl(1.42, 0.66, s * 0.46, 0.03, 0.035, 0.22, '#3d2a1b', 'flat', [0, 0, HP], 8); } q.cyl(-0.2, 0.42, 0, 0.024, 0.024, 1.3, '#4b4036', 'metal', [HP, 0, 0], 8); q.box(0.9, 0.34, 0.3, 0.06, 0.68, 0.06, '#5d3d24', 'wood'); }).concat(sacks(this.mats.craft));
      case 'busstand': return this.kit(q => {
        for (const x of [-3.42, 3.42]) { q.cyl(x, 1.3, 0.8, 0.05, 0.05, 2.6, '#7f8a90', 'metal'); q.cyl(x, 1.25, -0.92, 0.05, 0.05, 2.5, '#7f8a90', 'metal'); q.box(x, 2.56, -0.06, 0.07, 0.09, 1.86, '#5f6a70', 'metal', [-0.06, 0, 0]); }
        q.box(0, 2.66, 0.02, 7.3, 0.06, 2.35, '#a7362b', 'metal', [-0.06, 0, 0]); q.box(0, 2.61, 0.02, 7.2, 0.02, 2.25, '#b9c4c4', 'tin', [-0.06, 0, 0]); for (let i = 0; i < 6; i++) q.box(-3.0 + i * 1.2, 2.57, 0.02, 0.05, 0.06, 2.25, '#5f6a70', 'metal', [-0.06, 0, 0]); q.box(0, 2.62, 1.17, 7.3, 0.34, 0.05, '#a7362b', 'metal');
        q.box(0, 1.35, -0.92, 6.9, 1.7, 0.04, '#9fb3b4', 'metal'); for (const x of [-1.72, 0, 1.72]) q.box(x, 1.35, -0.89, 0.06, 1.8, 0.05, '#5f6a70', 'metal'); q.box(0, 0.25, -0.92, 6.9, 0.5, 0.09, '#8d8578', 'concrete');
        for (let i = 0; i < 4; i++) q.box(0, 0.47, -0.66 + i * 0.115, 4.8, 0.03, 0.085, '#9aa2a5', 'metal'); for (const x of [-2.1, -0.7, 0.7, 2.1]) q.box(x, 0.23, -0.49, 0.06, 0.46, 0.4, '#5f6a70', 'metal');
        q.box(1.5, 2.5, 0.1, 1.2, 0.05, 0.07, '#fff3d6', 'lit'); q.box(1.5, 2.54, 0.1, 1.3, 0.05, 0.12, '#d8d5cc'); q.box(0, 0.05, 0.02, 7.3, 0.1, 2.0, '#a39c90', 'concrete'); q.cyl(-2.9, 0.15, 0.1, 0.035, 0.03, 0.09, '#b8743a', 'metal', [HP, 0, 0.4]);
      }).concat(notices(this.mats.craft));
      case 'pitch': return this.kit(q => { q.box(0, 0.012, 0, 20, 0.02, 2.6, '#b99b6b'); for (const s of [-8.4, 8.4]) q.box(s, 0.026, 0, 0.06, 0.01, 2.4, '#efeadd'); });
      case 'reeds': return this.kit(q => { for (let i = 0; i < 30; i++) { const a = i * 2.4, d = 0.05 + (i % 7) * 0.075, h = 0.55 + (i * 7 % 9) * 0.115, t = 0.1 + (i * 5 % 6) * 0.055, m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * t, 0, -Math.cos(a) * t)).setPosition(Math.cos(a) * d + Math.cos(a) * t * h * 0.5, h / 2 - 0.03, Math.sin(a) * d + Math.sin(a) * t * h * 0.5); q.add(new THREE.ConeGeometry(0.016, h, 3, 1, true), ['#7d8248', '#5f6d38', '#98905a', '#6c7440', '#857b4a'][i % 5], m); if (i % 9 === 4) q.add(new THREE.CapsuleGeometry(0.02, 0.13, 2, 5), '#4f3420', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h * 0.42, 0))); } });
      case 'signboard': return this.kit(q => { for (const s of [-1.05, 1.05]) q.cyl(s, 1.5, 0, 0.05, 0.05, 3, '#7d8082', 'metal'); q.box(0, 2.5, 0, 2.4, 1.0, 0.05, '#7d8587', 'metal'); q.box(0, 2.5, 0.03, 2.3, 0.9, 0.01, '#0f7348', 'metal'); for (const y of [2.2, 2.8]) q.box(0, y, -0.045, 2.2, 0.06, 0.04, '#6d6f70', 'metal'); for (const s of [-1.05, 1.05]) q.box(s, 0.06, 0, 0.36, 0.12, 0.36, '#9a9488', 'concrete'); });
      default: console.warn('[props] unknown', k); return [];
    }
  }
  /** Street lamp: concrete foot, flanged base with a hatch for the wiring, tapered mast and a cast head with its glass underneath. */
  private lamp() { return this.kit(q => { const c = '#868c8f', d = '#5c6164'; q.box(0, 0.05, 0, 0.5, 0.1, 0.5, '#9a9488', 'concrete'); q.cyl(0, 0.12, 0, 0.17, 0.17, 0.04, d, 'metal', [0, 0, 0], 12); for (let i = 0; i < 4; i++) q.cyl(Math.cos(i * HP + 0.78) * 0.135, 0.16, Math.sin(i * HP + 0.78) * 0.135, 0.016, 0.016, 0.06, '#3a3d3f', 'metal', [0, 0, 0], 6); q.cyl(0, 0.62, 0, 0.1, 0.12, 1, d, 'metal', [0, 0, 0], 12); q.cyl(0, 1.14, 0, 0.085, 0.1, 0.06, c, 'metal', [0, 0, 0], 12); q.box(0, 0.68, 0.106, 0.1, 0.34, 0.03, '#4b5053', 'metal'); q.cyl(0, 3.95, 0, 0.05, 0.085, 5.6, c, 'metal', [0, 0, 0], 12); q.torus(0, 3.1, 0, 0.076, 0.012, d, [HP, 0, 0], 'metal'); q.tube([[0, 6.72, 0], [0, 7.2, 0.3], [0, 7.4, 1.1], [0, 7.39, 1.86]], 0.04, c, 'metal', 14); q.tube([[0, 6.35, 0.03], [0, 6.95, 0.5], [0, 7.32, 0.86]], 0.018, d, 'metal', 6);
    q.add(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, HP).scale(0.17, 0.12, 0.47).translate(0, 7.31, 2.16), '#6b7174', null, 'metal'); q.box(0, 7.3, 2.16, 0.3, 0.05, 0.86, d, 'metal'); q.add(new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, HP, HP).scale(0.12, 0.05, 0.33).translate(0, 7.275, 2.2), '#ffe9c0', null, 'lit'); q.cyl(0, 7.43, 1.98, 0.03, 0.035, 0.07, '#2e4a66', 'gloss', [0, 0, 0], 8); }); }
  /** Concrete electric pole with insulators, a meter box and years of spare cable. Some carry a transformer, out of anyone's reach. */
  private pole(big: boolean) { return this.kit(q => { const g = '#5f5c57'; q.cyl(0, 4, 0, 0.095, 0.17, 8, '#a5a096', 'concrete', [0, 0, 0], 10); for (const [y, l] of [[7.2, 1.9], [6.6, 1.3]]) { q.box(0.1, y, 0, 0.05, 0.1, l, g, 'metal'); for (const s of [-1, 1]) q.tube([[0.08, y - 0.4, 0], [0.1, y - 0.03, s * l * 0.33]], 0.014, g, 'metal', 2); q.torus(0, y, 0, 0.115, 0.014, g, [HP, 0, 0], 'metal'); }
    for (const z of [-0.85, -0.35, 0.35, 0.85]) { q.cyl(0.1, 7.29, z, 0.012, 0.012, 0.1, g, 'metal', [0, 0, 0], 5); for (const [y, r] of [[7.34, 0.055], [7.39, 0.045], [7.43, 0.035]]) q.cyl(0.1, y, z, r * 0.7, r, 0.045, '#7a3a28', 'gloss', [0, 0, 0], 9); } q.box(0.2, 1.62, 0, 0.18, 0.5, 0.36, '#7b877b', 'metal'); q.box(0.295, 1.62, 0, 0.012, 0.42, 0.29, '#69756a', 'metal'); q.box(0.305, 1.68, 0.05, 0.01, 0.1, 0.12, '#d9b21f'); q.torus(0, 1.8, 0, 0.16, 0.012, g, [HP, 0, 0], 'metal'); q.tube([[0.14, 1.9, 0.05], [0.16, 3, 0.1], [0.13, 5, 0.09], [0.11, 7, 0.1]], 0.02, '#1b1b1b', 'flat', 10); q.tube([[0.12, 1.9, -0.08], [0.17, 2.6, -0.07], [0.12, 4.4, -0.1], [0.1, 6.5, -0.05]], 0.013, '#20201f', 'flat', 10);
    for (const [x, y, z, R, a, b] of [[0.02, 5.6, 0.14, 0.28, 0, 0.3], [0, 5.5, 0.16, 0.24, 0.2, 0], [0.03, 5.62, 0.15, 0.2, 0.1, -0.2], [-0.02, 5.4, -0.13, 0.19, 0.15, 0.2]]) q.torus(x, y, z, R, 0.014, '#151515', [a, b, 0]); q.box(0.12, 5.9, -0.02, 0.1, 0.22, 0.16, '#1f2123', 'gloss');
    if (big) { for (const s of [-1, 1]) q.box(-0.36, 3.4, s * 0.34, 1.1, 0.09, 0.07, g, 'metal'); for (const s of [-1, 1]) q.tube([[-0.02, 2.75, s * 0.1], [-0.85, 3.36, s * 0.34]], 0.022, g, 'metal', 2); q.box(-0.52, 3.86, 0, 0.6, 0.8, 0.78, '#7f8a83', 'metal'); q.box(-0.52, 4.29, 0, 0.68, 0.06, 0.86, '#6b756f', 'metal'); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) q.box(-0.74 + i * 0.075, 3.84, s * 0.45, 0.018, 0.62, 0.12, '#737e77', 'metal'); q.cyl(-0.52, 4.46, 0.24, 0.1, 0.1, 0.5, '#7f8a83', 'metal', [HP, 0, 0], 12); for (let i = 0; i < 3; i++) { const z = -0.28 + i * 0.2; for (let k = 0; k < 4; k++) q.cyl(-0.62, 4.36 + k * 0.05, z, 0.026, 0.045 - k * 0.005, 0.05, '#7a3a28', 'gloss', [0, 0, 0], 8); q.tube([[-0.62, 4.56, z], [-0.35, 5.3, z * 1.4], [0.08, 7.1, z * 2.2]], 0.01, '#1a1a1a', 'flat', 8); } } }); }
  private signal() { return this.kit(q => { q.box(0, 0.05, 0, 0.46, 0.1, 0.46, '#9a9488', 'concrete'); q.cyl(0, 2.2, 0, 0.07, 0.09, 4.4, '#4a4e50', 'metal', [0, 0, 0], 12); for (let i = 0; i < 6; i++) q.cyl(0, 0.4 + i * 0.5, 0, 0.096, 0.096, 0.25, i % 2 ? '#d9b21f' : '#1b1b1b', 'metal', [0, 0, 0], 12, true); q.box(0, 4.0, 0.14, 0.34, 1.0, 0.24, '#1b1d1e', 'metal'); q.box(0, 4.0, 0.125, 0.52, 1.16, 0.02, '#101112', 'metal'); for (let i = 0; i < 3; i++) { q.cyl(0, 4.32 - i * 0.31, 0.27, 0.125, 0.125, 0.03, ['#3d0d0a', '#3a2c08', '#0a3316'][i], 'gloss', [HP, 0, 0], 16); q.add(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 14, 1, true, -HP * 1.1, HP * 2.2).rotateX(HP).translate(0, 4.32 - i * 0.31, 0.35), '#17191a', null, 'metal'); } q.box(0, 1.25, 0.13, 0.26, 0.4, 0.14, '#6b7478', 'metal'); }); }
}

const toFloat = (src: THREE.BufferGeometry) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const s = src.getAttribute(k); if (!s) continue; const n = s.itemSize, a = new Float32Array(s.count * n); for (let i = 0; i < s.count; i++) for (let j = 0; j < n; j++) a[i * n + j] = s.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(a, n)); } if (src.index) g.setIndex(Array.from(src.index.array)); if (!g.attributes.normal) g.computeVertexNormals(); return g; };
const flip = (g: THREE.BufferGeometry) => { const i = g.index; if (!i) return; for (let k = 0; k < i.count; k += 3) { const t = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, t); } };
const tinted = (g: THREE.BufferGeometry, c: THREE.Color) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const strip = (gs: THREE.BufferGeometry[], uv: boolean) => { const l = gs.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!(uv ? ['position', 'normal', 'uv'] : ['position', 'normal', 'color']).includes(k)) q.deleteAttribute(k); return q; }); return l.length === 1 ? l[0] : mergeGeometries(l)!; };
const area = (g: THREE.BufferGeometry) => { const p = g.attributes.position, i = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let s = 0; const n = i ? i.count : p.count; for (let k = 0; k < n; k += 3) { const q = (o: number) => (i ? i.getX(k + o) : k + o); a.fromBufferAttribute(p, q(0)); b.fromBufferAttribute(p, q(1)); c.fromBufferAttribute(p, q(2)); s += b.sub(a).cross(c.sub(a)).length() / 2; } return s; };
const merge = (parts: Part[], at: [number, number, number, number][]): Part[] => parts.map(p => ({ ...p, geometry: mergeGeometries(at.map(([x, y, z, r]) => p.geometry.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(r).setPosition(x, y, z))))! }));

