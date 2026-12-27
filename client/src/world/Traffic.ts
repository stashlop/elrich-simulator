import * as THREE from 'three';
import { type Ambient, type Vehicle } from '../../../shared/ambient';
import { CAR_COL } from './City';
import type { Part } from './GeoBuilder';
import { sunk } from './holes';
import type { PropLibrary } from './props';
import { scootyRider } from './scooty';
import type { Sight } from './Sight';
import { coachParts } from './station';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Assets } from '../assets/Assets';
import { Avatar } from '../characters/Avatar';
import { npcLook } from '../characters/looks';

/** A seated rider or driver frozen into static geometry, hips on the seat, facing +x like every vehicle. */
export function seated(a: Assets, seat: [number, number], opt: { shirt: string; helmet?: string; seed: number }): THREE.BufferGeometry {
  const { look, face } = npcLook(opt.seed, false), v = new Avatar(a, { ...look, top: 1, topColor: opt.shirt, bottom: 0, bag: false, glasses: 0, build: 1 }, { lod: true, face }); let g = v.bake(21, 0.4);
  const pel = v.bones.get('pelvis')!.getWorldPosition(new THREE.Vector3()), head = v.bones.get('Head')!.getWorldPosition(new THREE.Vector3());
  if (opt.helmet) {
    const h = new THREE.SphereGeometry(0.155, 14, 10).toNonIndexed(); h.deleteAttribute('uv'); h.scale(0.95, 1.05, 1.1); h.translate(head.x, head.y + 0.1, head.z);
    const p = h.attributes.position, q = new Float32Array(p.count * 3), shell = new THREE.Color(opt.helmet), visor = new THREE.Color('#14181b');
    for (let i = 0; i < p.count; i++) (p.getZ(i) - head.z > 0.09 && Math.abs(p.getY(i) - head.y - 0.1) < 0.07 ? visor : shell).toArray(q, i * 3); h.setAttribute('color', new THREE.BufferAttribute(q, 3)); g = mergeGeometries([g, h])!;
  }
  g.translate(-pel.x, seat[1] - pel.y + 0.09, -pel.z); g.rotateY(Math.PI / 2); g.translate(seat[0], 0, 0); v.dispose(); return g;
}

const CAP = 26;
/** Renders the deterministic traffic streams and the local train with instancing. */
export class Traffic {
  readonly root = new THREE.Group(); private pools = new Map<string, { im: THREE.InstancedMesh; part: Part }[]>(); private n = new Map<string, number>(); list: Vehicle[] = []; private train: THREE.InstancedMesh[]; private parked: THREE.InstancedMesh[]; night = false; trainState: { z: number; moving: number } | null = null;
  constructor(private amb: Ambient, lib: PropLibrary, mats: Record<string, THREE.Material>, a: Assets) {
    const crew: Record<string, THREE.BufferGeometry> = { auto: seated(a, [0.08, 0.78], { shirt: '#b08a4a', seed: 4 }), scooter: seated(a, [-0.2, 0.74], { shirt: '#5d7d96', helmet: '#8a1f1b', seed: 11 }), motorcycle: seated(a, [-0.15, 0.78], { shirt: '#3e4a5e', helmet: '#d8d5cc', seed: 23 }) };
    for (const k of ['auto', 'car_hatch', 'car_sedan', 'car_suv', 'car_taxi', 'truck', 'bus', 'motorcycle', 'scooter', 'scooter_star']) this.pools.set(k, [...lib.get(k === 'scooter_star' ? 'scooter' : k), ...(k === 'scooter_star' ? scootyRider(a, [-0.2, 0.74], mats.flat) : crew[k] ? [{ geometry: crew[k], material: mats.flat } as Part] : [])].map(part => { const im = new THREE.InstancedMesh(part.geometry, part.material, CAP); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (part.tint) im.setColorAt(0, CAR_COL[0]); this.root.add(im); return { im, part }; }));
    const parts = coachParts(mats); const mk = () => parts.map(p => { const im = new THREE.InstancedMesh(p.geometry, p.material, 9); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.root.add(im); return im; }); this.train = mk(); this.parked = mk(); const M = new THREE.Matrix4(); for (const im of this.parked) for (let i = 0; i < 9; i++) im.setMatrixAt(i, M.makeTranslation(-51.5, -0.2, (i - 4) * 20));
  }
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private R = new THREE.Quaternion(); private Z = new THREE.Vector3(0, 0, 1); private U = new THREE.Vector3(0, 1, 0); private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1);
  /** Parts of a vehicle including its driver, for the ride Elrich may take. */
  partsOf(k: string): Part[] { return (this.pools.get(k) ?? []).map(p => p.part); }
  update(t: number, x: number, z: number, radius: number, sight: Sight) {
    this.amb.vehiclesNear(t, x, z, radius, this.night, this.list); this.n.clear();
    for (const v of this.list) { const pool = this.pools.get(v.kind); if (!pool || !sight.spot(v.x, v.z, v.kind === 'bus' ? 5 : 3.3, 0, 3.6)) continue; const i = this.n.get(v.kind) || 0; if (i >= CAP) continue; this.n.set(v.kind, i + 1); const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), slim = /scooter|motor/.test(v.kind), axle = (o: number) => slim ? sunk(v.x + fx * o, v.z + fz * o) : Math.max(sunk(v.x + fx * o + fz * 0.68, v.z + fz * o - fx * 0.68), sunk(v.x + fx * o - fz * 0.68, v.z + fz * o + fx * 0.68)), A = axle(1.15) * 0.06, B = axle(-1.15) * 0.06; this.M.compose(this.P.set(v.x, (v.v > 1 ? Math.sin(t * 17 + v.id) * 0.012 : 0) - (A + B) / 2, v.z), this.Q.setFromAxisAngle(this.U, v.yaw - Math.PI / 2).multiply(this.R.setFromAxisAngle(this.Z, (B - A) / 2.3)), this.S); for (const { im, part } of pool) { im.setMatrixAt(i, this.M); if (part.tint) im.setColorAt(i, v.kind === 'car_taxi' ? TAXI : v.kind === 'bus' ? BUS : CAR_COL[v.color % CAR_COL.length]); } }
    for (const [k, pool] of this.pools) for (const { im } of pool) { im.count = this.n.get(k) || 0; im.visible = im.count > 0; if (!im.visible) continue; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    const vis = x < 160 && sight.sees(-54, -92, -22, 92, 0, 5); const tr = this.trainState = this.night ? null : this.amb.train(t); for (const im of this.parked) im.visible = vis; for (const im of this.train) { im.visible = vis && !!tr; if (tr && vis) { for (let i = 0; i < 9; i++) im.setMatrixAt(i, this.M.makeTranslation(-26.7, -0.2, tr.z + (i - 4) * 20)); im.instanceMatrix.needsUpdate = true; } }
  }
}
const TAXI = new THREE.Color('#e8b312'), BUS = new THREE.Color('#b5231c');
