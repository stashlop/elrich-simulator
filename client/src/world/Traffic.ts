import * as THREE from 'three';
import { type Ambient, planOf, type Vehicle } from '../../../shared/ambient';
import type { Detour, Detours } from '../../../shared/road';
import type { Snapshot } from '../../../shared/types';
import { CAR_COL } from './City';
import type { Part } from './GeoBuilder';
import { sunk } from './holes';
import type { PropLibrary } from './props';
import { scootyRider } from './scooty';
import { many, settled, shade } from './draw';
import type { Sight } from './Sight';
import { coachParts } from './station';
import { beams, colourOf, FAR, glow, lightsOn } from './vehicles';
import type { Assets } from '../assets/Assets';
import { Avatar } from '../characters/Avatar';
import { npcLook } from '../characters/looks';

/** A seated rider or driver frozen into still geometry, hips on the seat, facing +x like every vehicle. */
export function seated(a: Assets, seat: [number, number], opt: { shirt: string; helmet?: string; seed: number }, cloth: THREE.Material): Part[] {
  const { look, face } = npcLook(opt.seed, false), v = new Avatar(a, { ...look, top: 1, topColor: opt.shirt, bottom: 0, bag: false, glasses: 0, hair: opt.helmet ? 1 : 0 }, { lod: true, face }); for (const m of v.meshes) if (/^(Eyes|Brow)/.test(m.name)) m.visible = false;
  if (opt.helmet) { const h = new THREE.SphereGeometry(0.155, 14, 10).scale(0.95, 1.05, 1.12).translate(0, v.brow.y + 0.02, v.brow.z - 0.075), p = h.attributes.position, q = new Float32Array(p.count * 3), shell = new THREE.Color(opt.helmet), visor = new THREE.Color('#14181b'); for (let i = 0; i < p.count; i++) (p.getZ(i) > v.brow.z + 0.02 && Math.abs(p.getY(i) - v.brow.y) < 0.07 ? visor : shell).toArray(q, i * 3); h.setAttribute('color', new THREE.BufferAttribute(q, 3)); v.attach('Head', [{ geometry: h, material: cloth }]); }
  return onSeat(v, v.still(21, 0.4), seat);
}
/** Moves a frozen person so that the hips rest on the seat. */
export function onSeat(v: Avatar, parts: Part[], seat: [number, number]): Part[] { const hip = v.bones.get('pelvis')!.getWorldPosition(new THREE.Vector3()); for (const p of parts) p.geometry.translate(-hip.x, seat[1] - hip.y + 0.09, -hip.z).rotateY(Math.PI / 2).translate(seat[0], 0, 0); v.dispose(); return parts; }

const CAP = 26;
/** Renders the deterministic traffic streams and the local train with instancing. */
export class Traffic {
  readonly root = new THREE.Group(); private pools = new Map<string, { im: THREE.InstancedMesh; part: Part }[]>(); private n = new Map<string, number>(); list: Vehicle[] = []; private train: THREE.InstancedMesh[]; private parked: THREE.InstancedMesh[]; night = false; private shine = new Set<THREE.InstancedMesh>(); trainState: { z: number; moving: number } | null = null;
  constructor(private amb: Ambient, lib: PropLibrary, mats: Record<string, THREE.Material>, a: Assets) {
    const crew: Record<string, Part[]> = { auto: seated(a, [0.08, 0.78], { shirt: '#b08a4a', seed: 4 }, mats.flat), scooter: seated(a, [-0.2, 0.74], { shirt: '#5d7d96', helmet: '#8a1f1b', seed: 11 }, mats.flat), motorcycle: seated(a, [-0.15, 0.78], { shirt: '#3e4a5e', helmet: '#d8d5cc', seed: 23 }, mats.flat) };
    for (const k of ['auto', 'car_hatch', 'car_sedan', 'car_suv', 'car_taxi', 'truck', 'bus', 'motorcycle', 'scooter', 'scooter_star']) for (const f of ['', '~']) this.pools.set(k + f, [...lightsOn(lib.get((k === 'scooter_star' ? 'scooter' : k) + f)), ...(k === 'scooter_star' ? scootyRider(a, [-0.2, 0.74]) : crew[k] ?? [])].map(part => { const im = new THREE.InstancedMesh(part.geometry, many(part.material, !!part.tint), CAP); shade(im, 'many'); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = !(part.material as THREE.Material).transparent; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (part.tint) im.setColorAt(0, CAR_COL[0]); this.root.add(im); return { im, part }; }));
    for (const [k, pool] of this.pools) { const part = beams(k), im = new THREE.InstancedMesh(part.geometry, many(part.material), CAP); im.count = 0; im.frustumCulled = false; im.renderOrder = 3; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(im); pool.push({ im, part }); this.shine.add(im); }
    const parts = coachParts(mats); const mk = () => parts.map(p => { const im = new THREE.InstancedMesh(p.geometry, many(p.material), 9); shade(im, 'many'); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.root.add(im); return im; }); this.train = mk(); this.parked = mk(); const M = new THREE.Matrix4(); for (const im of this.parked) for (let i = 0; i < 9; i++) im.setMatrixAt(i, M.makeTranslation(-51.5, -0.2, (i - 4) * 20)); settled(this.root);
  }
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private R = new THREE.Quaternion(); private Z = new THREE.Vector3(0, 0, 1); private U = new THREE.Vector3(0, 1, 0); private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1);
  /** Parts of a vehicle including its driver, for the ride Elrich may take. */
  partsOf(k: string): Part[] { return (this.pools.get(k) ?? []).filter(p => !this.shine.has(p.im)).map(p => p.part); }
  /** Who brakes or steers around somebody: as it is drawn, and as the server says. */ private off: Detours = new Map(); private told = new Map<number, Detour & { done: boolean }>(); private last = 0; /** Cars that have a reason to honk. */ readonly cross: number[] = [];
  /** The news about cars that do not keep to their plan, `age` seconds old. */
  heed(cars: Snapshot['cars'], age = 0) {
    for (const g of this.told.values()) g.done = true; for (const [id, lag, side, v, w] of cars ?? []) { const a = Math.max(0, Math.min(0.3, age)), g = { lag: Math.max(0, lag + (planOf(id) - v) * a), side: side + w * a, v, w, done: false }; if (!this.told.has(id)) { this.off.set(id, { ...g }); this.cross.push(id); } this.told.set(id, g); }
  }
  forget() { this.off.clear(); this.told.clear(); this.cross.length = 0; }
  /** Between two messages everything drives on. Whoever is not mentioned any more goes back to their plan. */
  private glide(dt: number) { for (const [id, g] of this.told) { const d = this.off.get(id)!, k = Math.min(1, dt * 10), plan = planOf(id); if (g.done) { g.lag = Math.max(0, g.lag - dt * 4); g.side -= Math.sign(g.side) * Math.min(Math.abs(g.side), dt * 1.5); g.v = plan; g.w = 0; } else { g.lag = Math.max(0, g.lag + (plan - g.v) * dt); g.side += g.w * dt; } d.lag += (plan - g.v) * dt; d.lag = Math.max(0, d.lag + (g.lag - d.lag) * k); d.side += (g.side - d.side) * k; d.v += (g.v - d.v) * k; d.w += (g.w - d.w) * k; if (g.done && d.lag < 0.02 && Math.abs(d.side) < 0.02) { this.told.delete(id); this.off.delete(id); } } }
  update(t: number, x: number, z: number, radius: number, sight: Sight) {
    this.glide(Math.max(0, Math.min(0.1, t - this.last))); this.last = t; this.amb.vehiclesNear(t, x, z, radius, this.night, this.list, this.off); this.n.clear(); glow.value = this.night ? 1 : 0.12;
    for (const v of this.list) { const key = Math.hypot(v.x - x, v.z - z) > FAR ? v.kind + '~' : v.kind, pool = this.pools.get(key); if (!pool || !sight.spot(v.x, v.z, v.kind === 'bus' ? 5 : 3.3, 0, 3.6)) continue; const i = this.n.get(key) || 0; if (i >= CAP) continue; this.n.set(key, i + 1); const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), slim = /scooter|motor/.test(v.kind), axle = (o: number) => slim ? sunk(v.x + fx * o, v.z + fz * o) : Math.max(sunk(v.x + fx * o + fz * 0.68, v.z + fz * o - fx * 0.68), sunk(v.x + fx * o - fz * 0.68, v.z + fz * o + fx * 0.68)), A = axle(1.15) * 0.06, B = axle(-1.15) * 0.06; this.M.compose(this.P.set(v.x, (v.v > 1 ? Math.sin(t * 17 + v.id) * 0.012 : 0) - (A + B) / 2, v.z), this.Q.setFromAxisAngle(this.U, v.yaw - Math.PI / 2).multiply(this.R.setFromAxisAngle(this.Z, (B - A) / 2.3)), this.S); for (const { im, part } of pool) { im.setMatrixAt(i, this.M); if (part.tint) im.setColorAt(i, colourOf(v.kind, v.color, CAR_COL)); } }
    for (const [k, pool] of this.pools) for (const { im } of pool) { im.count = this.n.get(k) || 0; im.visible = im.count > 0 && (this.night || !this.shine.has(im)); if (!im.visible) continue; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    const vis = x < 160 && sight.sees(-54, -92, -22, 92, 0, 5); const tr = this.trainState = this.night ? null : this.amb.train(t); for (const im of this.parked) im.visible = vis; for (const im of this.train) { im.visible = vis && !!tr; if (tr && vis) { for (let i = 0; i < 9; i++) im.setMatrixAt(i, this.M.makeTranslation(-26.7, -0.2, tr.z + (i - 4) * 20)); im.instanceMatrix.needsUpdate = true; } }
  }
}
