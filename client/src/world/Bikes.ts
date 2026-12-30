import * as THREE from 'three';
import { CAR_COL } from './City';
import type { Part } from './GeoBuilder';
import { sunk } from './holes';
import type { PropLibrary } from './props';
import type { Sight } from './Sight';
import { many, settled, shade } from './draw';
import { beams, lightsOn } from './vehicles';

const MAX = 8, UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(1, 0, 0), SIDE = new THREE.Vector3(0, 0, 1);
export interface Ridden { pos: THREE.Vector3; yaw: number; lean: number; visible: boolean }
interface Bike { x: number; z: number; yaw: number; by: string; back: string }

/** The motorbikes people can take. They stand where somebody left them and otherwise go wherever their rider is drawn. */
export class Bikes {
  readonly root = new THREE.Group(); readonly list: Bike[] = []; private im: { m: THREE.InstancedMesh; light: boolean }[]; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private A = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1);
  constructor(lib: PropLibrary) {
    const make = (p: Part, light: boolean) => { const m = new THREE.InstancedMesh(p.geometry, many(p.material, !light && !!p.tint), MAX); shade(m, 'many'); m.frustumCulled = false; m.count = 0; m.castShadow = m.receiveShadow = !light; if (light) m.renderOrder = 3; else if (p.tint) for (let i = 0; i < MAX; i++) m.setColorAt(i, CAR_COL[(i * 3 + 1) % CAR_COL.length]); this.root.add(m); return { m, light }; };
    this.im = [...lightsOn(lib.get('motorcycle')).map(p => make(p, false)), make(beams('motorcycle'), true)]; settled(this.root);
  }
  set(i: number, b: Bike) { this.list[i] = b; }
  update(rider: (id: string) => Ridden | undefined, cam: THREE.Vector3, sight: Sight) {
    let on = 0, n = 0; const put = (k: number, x: number, y: number, z: number, yaw: number, lean: number, lit: boolean) => { const fx = Math.sin(yaw), fz = Math.cos(yaw), a = sunk(x + fx * 0.65, z + fz * 0.65) * 0.06, b = sunk(x - fx * 0.65, z - fz * 0.65) * 0.06; this.M.compose(this.P.set(x, y - (a + b) / 2, z), this.Q.setFromAxisAngle(UP, yaw - Math.PI / 2).multiply(this.A.setFromAxisAngle(SIDE, (a - b) / -1.3)).multiply(this.A.setFromAxisAngle(AHEAD, lean)), this.S); for (const q of this.im) if (!q.light) q.m.setMatrixAt(k, this.M); if (lit) for (const q of this.im) if (q.light) q.m.setMatrixAt(on, this.M); if (lit) on++; };
    // every bike keeps its own place in the list, and so its own colour
    for (const [i, b] of this.list.entries()) { n = i + 1; const r = b?.by ? rider(b.by) : undefined, x = r ? r.pos.x : b?.x ?? 0, z = r ? r.pos.z : b?.z ?? 0; if (!b || (b.by && !r?.visible) || Math.hypot(x - cam.x, z - cam.z) > 95 || !sight.spot(x, z, 1.6, 0, 1.4)) { put(i, 0, -50, 0, 0, 0, false); continue; } if (r) put(i, x, r.pos.y, z, r.yaw, r.lean, true); else put(i, x, 0, z, b.yaw, -0.14, false); }
    for (const q of this.im) { q.m.count = q.light ? on : n; q.m.visible = q.m.count > 0; q.m.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.root.removeFromParent(); for (const q of this.im) { q.m.dispose(); if (q.light) q.m.geometry.dispose(); } }
}
