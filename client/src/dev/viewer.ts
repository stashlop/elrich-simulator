// Debug tool: open /?view to fly around the world without a server. window.__v is used by the screenshot script.
import * as THREE from 'three';
import { Ambient, mainGreen } from '../../../shared/ambient';
import { World } from '../../../shared/world';
import { ANIM, type RoleId } from '../../../shared/constants';
import type { TimeOfDay } from '../../../shared/types';
import { Assets } from '../assets/Assets';
import { Engine } from '../game/Engine';
import { makeMaterials } from '../world/materials';
import { PropLibrary } from '../world/props';
import { City } from '../world/City';
import { Traffic } from '../world/Traffic';
import { Crowd } from '../characters/Crowd';
import { Avatar } from '../characters/Avatar';
import { ROLE_FACE, ROLE_LOOK } from '../characters/looks';

export async function viewer(canvas: HTMLCanvasElement) {
  const a = new Assets(); await a.loadAll();
  const e = new Engine(canvas, a), mats = makeMaterials(a), lib = new PropLibrary(a, mats), w = new World(), amb = new Ambient(w);
  const city = new City(w, mats, lib), tr = new Traffic(amb, lib, mats as unknown as Record<string, THREE.Material>, a), crowd = new Crowd(a, amb);
  e.scene.add(city.root, tr.root, crowd.root); await e.setTime('evening', mats);
  const avs = (Object.keys(ROLE_LOOK) as RoleId[]).map((r, i) => { const v = new Avatar(a, ROLE_LOOK[r], { face: ROLE_FACE[r] }); v.root.position.set(30 + i * 1.1, 0, 0); e.scene.add(v.root); v.play([ANIM.idle, ANIM.jog, ANIM.folded, ANIM.crouchWalk][i], 2); return v; });
  const lamps = w.props.filter(p => p.k === 'lamp'); let last = performance.now(), t = 40; const target = new THREE.Vector3();
  const V = {
    e, w, a, avs, city, lib, ready: false,
    cam(x: number, y: number, z: number, tx: number, ty: number, tz: number) { e.camera.position.set(x, y, z); target.set(tx, ty, tz); e.camera.lookAt(target); V.ready = false; },
    stats() { const m: Record<string, number> = {}; e.scene.traverseVisible(o => { const q = o as THREE.InstancedMesh; if (!q.isMesh) return; const g = q.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); const mt = q.material as THREE.Material; let r: THREE.Object3D = q; while (r.parent && r.parent !== e.scene) r = r.parent; const k = (r === crowd.root ? 'crowd' : r === tr.root ? 'traffic' : r === city.root ? 'city' : 'other') + (q.isInstancedMesh ? ':inst:' + (q.userData.k ?? '') : ':' + (mt.name || Object.entries(mats).find(z => z[1] === mt)?.[0] || '')); m[k] = (m[k] || 0) + n; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 14).map(q => q[0] + ' ' + Math.round(q[1] / 1000) + 'k').join(', '); },
    time: (s: TimeOfDay) => e.setTime(s, mats),
    info: () => ({ ms: +e.frameMs.toFixed(1), calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles, failed: a.failed }),
  };
  (window as unknown as { __v: typeof V }).__v = V; V.cam(33, 1.8, 6, 32, 1.1, 0);
  const loop = (n: number) => {
    const dt = Math.min(0.1, (n - last) / 1000); last = n; t += dt; const c = e.camera.position; city.sight.set(e.camera); const left = city.update(c.x, c.z, 3); V.ready = left === 0;
    city.setSignal(mainGreen(t)); tr.update(t, c.x, c.z, 170, city.sight); crowd.update(t, dt, c.x, c.z, city.sight); avs.forEach(v => v.update(dt)); e.focus(c, lamps); e.render(dt); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
