// Debug tool: open /?view to fly around the world without a server. window.__v is used by the screenshot script.
import * as THREE from 'three';
import { Ambient, mainGreen } from '../../../shared/ambient';
import { World } from '../../../shared/world';
import { ANIM } from '../../../shared/constants';
import type { TimeOfDay } from '../../../shared/types';
import { Assets } from '../assets/Assets';
import { NIGHT_SKY, Engine } from '../game/Engine';
import { makeMaterials } from '../world/materials';
import { PropLibrary } from '../world/props';
import { CAR_COL, City } from '../world/City';
import { colourOf } from '../world/vehicles';
import { Traffic } from '../world/Traffic';
import { Crowd } from '../characters/Crowd';
import { Avatar } from '../characters/Avatar';
import { Ghost } from '../characters/Ghost';
import { FACES, npcLook, PEOPLE } from '../characters/looks';

export async function viewer(canvas: HTMLCanvasElement) {
  const a = new Assets(); await a.loadAll(NIGHT_SKY);
  const e = new Engine(canvas, a), mats = makeMaterials(a), lib = new PropLibrary(a, mats), w = new World(), amb = new Ambient(w);
  const city = new City(w, mats, lib), tr = new Traffic(amb, lib, mats as unknown as Record<string, THREE.Material>, a), crowd = new Crowd(a, amb);
  e.scene.add(city.root, tr.root, crowd.root); tr.night = true; await e.setTime('night', mats);
  const avs = PEOPLE.map((l, i) => { const v = new Avatar(a, l, { face: FACES[l.who] }); v.root.position.set(30 + i * 1.1, 0, 0); e.scene.add(v.root); v.play([ANIM.idle, ANIM.jog, ANIM.folded, ANIM.crouchWalk, ANIM.idle, ANIM.idle][i], 2); return v; });
  const lamps = w.props.filter(p => p.k === 'lamp'); let last = performance.now(), t = 40; const target = new THREE.Vector3();
  const V = {
    e, w, a, avs, city, lib, ready: false, /** Holds a torch at the camera. */ hand: false, /** Stops traffic and passers-by, so two pictures can be compared. */ still: false,
    cam(x: number, y: number, z: number, tx: number, ty: number, tz: number) { e.camera.position.set(x, y, z); target.set(tx, ty, tz); e.camera.lookAt(target); V.ready = false; },
    stats() { const m: Record<string, number> = {}; e.scene.traverseVisible(o => { const q = o as THREE.InstancedMesh; if (!q.isMesh) return; const g = q.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); const mt = q.material as THREE.Material; let r: THREE.Object3D = q; while (r.parent && r.parent !== e.scene) r = r.parent; const k = (r === crowd.root ? 'crowd' : r === tr.root ? 'traffic' : r === city.root ? 'city' : 'other') + (q.isInstancedMesh ? ':inst:' + (q.userData.k ?? '') : ':' + (mt.name || Object.entries(mats).find(z => z[1] === mt)?.[0] || '')); m[k] = (m[k] || 0) + n; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 14).map(q => q[0] + ' ' + Math.round(q[1] / 1000) + 'k').join(', '); },
    /** Puts a row of passers-by in front of the camera. */ npc(from: number, female: boolean, lod = true) { for (const v of avs.splice(0)) v.dispose(); for (let i = 0; i < 5; i++) { const l = npcLook(from + i, female), v = new Avatar(a, l.look, { female, face: l.face, saree: l.saree, lod }); v.root.position.set(30 + i * 3, 0, 0); e.scene.add(v.root); avs.push(v); } },
    /** The anomaly, in five poses. */ ghost() { for (const v of avs.splice(0)) v.dispose(); for (let i = 0; i < 5; i++) { const v = new Ghost(a); v.root.position.set(30 + i * 3, 0, 0); e.scene.add(v.root); v.play([ANIM.idle, ANIM.creep, ANIM.sprint, ANIM.tired, ANIM.idle][i], [0, 3, 6, 1, 0][i]); avs.push(v); } },
    /** Stands vehicles in a row, 6 m apart, to look at them closely. */ park(kinds: string[], x = 30, z = 0, lit = false) { kinds.forEach((k, i) => { for (const p of lit ? tr.partsOf(k) : lib.get(k)) { const m = new THREE.InstancedMesh(p.geometry, p.material, 1); m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x + i * 6, 0, z)); m.setColorAt(0, colourOf(k, i * 3 + 2, CAR_COL)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; e.scene.add(m); } }); },
    size: (k: string) => { const b = new THREE.Box3(); let n = 0; for (const p of lib.get(k)) { p.geometry.computeBoundingBox(); b.union(p.geometry.boundingBox!); n += (p.geometry.index?.count ?? p.geometry.attributes.position.count) / 3; } return [k, n, ...b.min.toArray().map(v => +v.toFixed(2)), ...b.max.toArray().map(v => +v.toFixed(2))].join(' '); },
    time: (s: TimeOfDay) => e.setTime(s, mats),
    info: () => ({ ms: +e.frameMs.toFixed(1), calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles, failed: a.failed }),
  };
  (window as unknown as { __v: typeof V }).__v = V; V.cam(33, 1.8, 6, 32, 1.1, 0);
  const loop = (n: number) => {
    const dt = Math.min(0.1, (n - last) / 1000); last = n; t += dt; const c = e.camera.position; city.sight.set(e.camera); const left = city.update(c.x, c.z, 3); V.ready = left === 0;
    city.setSignal(mainGreen(t)); tr.update(t, c.x, c.z, 170, city.sight); crowd.update(t, dt, c.x, c.z, city.sight); avs.forEach(v => v.update(dt)); e.focus(c, lamps); if (V.hand) { const d = e.camera.getWorldDirection(new THREE.Vector3()), side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(0.22); e.torch(0, side.add(c).setY(c.y - 0.25), d, 1, false); } tr.root.visible = crowd.root.visible = !V.still; e.render(dt); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
