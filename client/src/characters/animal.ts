import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import type { Assets } from '../assets/Assets';
import { furMaterial, nightEye } from './fur';
import { sole } from './Soles';

/** Skips the skeleton maths of anyone who is not being drawn. Their pose catches up as soon as they are visible again. */
export function restful<T extends THREE.Object3D>(o: T): T { const go = o.updateMatrixWorld; o.updateMatrixWorld = function (force?: boolean) { if (this.visible) go.call(this, force); }; return o; }

const sizes = new Map<string, { len: number; floor: number }>();

/** Clones an animated animal `len` metres long with its feet on the ground. Its size is measured from the posed
 *  skeleton: the raw geometry is in different units, so a plain bounding box gives animals a centimetre long. */
export function makeAnimal(a: Assets, k: string, len: number, clip: RegExp, coat = 0) {
  const g = a.models.get(k); if (!g) return null;
  const o = skClone(g.scene), obj = restful(new THREE.Group()), mix = new THREE.AnimationMixer(o); obj.add(o); obj.name = k + coat;
  const find = (re: RegExp) => mix.clipAction(g.animations.find(c => re.test(c.name)) ?? g.animations[0]), idle = find(clip); idle.play(); mix.update(0);
  let s = sizes.get(k);
  if (!s) {
    const b = new THREE.Box3(), v = new THREE.Vector3(); obj.updateMatrixWorld(true);
    o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; for (let i = 0, n = m.geometry.attributes.position.count; i < n; i += 3) b.expandByPoint(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld)); });
    sizes.set(k, s = { len: Math.max(b.max.x - b.min.x, b.max.z - b.min.z), floor: b.min.y });
  }
  const f = len / s.len; o.scale.multiplyScalar(f); o.position.multiplyScalar(f); o.position.y -= s.floor * f;
  o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const eyes = (m.material as THREE.Material).name === 'eyes'; m.material = eyes ? nightEye(k === 'cat') : furMaterial(k, coat, len / 2); m.castShadow = !eyes; m.receiveShadow = true; m.frustumCulled = false; });
  sole(obj, len * 1.3, len * 0.66); return { obj, mix, idle, find };
}
