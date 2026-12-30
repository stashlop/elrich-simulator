import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { ANIM } from '../../shared/constants'; import { Motion } from '../../client/src/animations/Motion';

const NAMES = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Zombie_Walk_Fwd_Loop', 'Walk_Formal_Loop', 'Jump_Land', 'Jump_Loop', 'Melee_Hook'];
/** A stick figure with clips of the right names that turn its thighs. Without a clip its hips stand far too high, which gives it away. */
function figure() {
  const bones = new Map<string, THREE.Bone>(), mk = (n: string, p: THREE.Object3D, y: number) => { const b = new THREE.Bone(); b.name = n; b.position.y = y; p.add(b); bones.set(n, b); return b; }, scene = new THREE.Group(), pelvis = mk('pelvis', mk('root', scene, 0), 2); let s = pelvis; for (const n of ['spine_01', 'spine_02', 'spine_03']) s = mk(n, s, 0.15); mk('thigh_l', pelvis, 0); mk('thigh_r', pelvis, 0);
  const clips = NAMES.map(n => { const d = n === 'Melee_Hook' ? 0.5 : 1, q = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray(); return new THREE.AnimationClip(n, d, [...['thigh_l', 'thigh_r'].map((b, i) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0, d / 2, d], [...q(i ? 0.5 : -0.5), ...q(i ? -0.5 : 0.5), ...q(i ? 0.5 : -0.5)])), new THREE.VectorKeyframeTrack('pelvis.position', [0, d], [0, 1, 0, 0, 1, 0]), new THREE.VectorKeyframeTrack('thigh_l.position', [0, d], [0, 0.5, 0, 0, 0.5, 0]), ...['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(b => new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0, d], [...q(0), ...q(0)]))]); });
  const m = new Motion(clips, scene, bones), saved: [THREE.Bone, THREE.Quaternion, THREE.Vector3][] = []; let yaw = 0;
  const run = (secs: number, id: number, speed: number, y = yaw) => { for (let i = 0, n = Math.round(secs * 60); i < n; i++) { for (const [b, q, p] of saved) { b.quaternion.copy(q); b.position.copy(p); } saved.length = 0; m.play(id, speed); m.update(1 / 60, y); m.shape(saved); } yaw = y; };
  const facing = (n: string) => { scene.updateMatrixWorld(true); const v = new THREE.Vector3(0, 0, 1).applyQuaternion(bones.get(n)!.getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(v.x, v.z); }; return { m, run, facing, bones };
}

test('feet come down as often as the ground they cover asks for', () => {
  for (const [id, v, low, high] of [[ANIM.walk, 1.7, 2, 2.8], [ANIM.jog, 3.6, 2.4, 3], [ANIM.sprint, 7, 3.2, 3.8]] as const) { const f = figure(); f.run(1, id, v); const at = f.m.steps; f.run(4, id, v); const per = (f.m.steps - at) / 4; assert.ok(per > low && per < high, `${v} m/s: ${per} steps a second`); }
  const f = figure(); f.run(3, ANIM.idle, 0); assert.equal(f.m.steps, 0, 'nobody steps while standing');
});

test('hips go with the feet and the chest stays ahead', () => {
  const f = figure(); f.m.heading = 0.8; f.run(1.5, ANIM.jog, 3.6); assert.ok(Math.abs(f.facing('pelvis') - 0.8) < 0.05); assert.ok(Math.abs(f.facing('spine_03')) < 0.02);
  const was = f.m.phase; f.m.heading = Math.PI; f.run(1, ANIM.jog, 3); assert.ok(Math.abs(f.facing('pelvis')) < 0.05, 'walking backwards does not turn the hips round'); const p = f.m.phase; f.run(1 / 60, ANIM.jog, 3); const d = f.m.phase - p; assert.ok(d < 0 || d > 0.5, `the legs run backwards (${was}, ${d})`);
});

test('looking round leaves the feet where they are until the twist is too much', () => {
  const f = figure(); f.run(0.5, ANIM.idle, 0); for (let a = 0; a <= 0.6; a += 0.05) f.run(1 / 60, ANIM.idle, 0, a); assert.ok(Math.abs(f.facing('pelvis') + 0.6) < 0.08, 'the test body itself does not turn, so its hips stay behind by the angle looked'); assert.ok(Math.abs(f.facing('spine_03')) < 0.02);
  for (let a = 0.6; a <= 1.4; a += 0.05) f.run(1 / 60, ANIM.idle, 0, a); f.run(1, ANIM.idle, 0); assert.ok(Math.abs(f.facing('pelvis')) < 0.03, 'then they step round');
});

test('standing still survives every way of getting there', () => {
  const f = figure(), ok = (what: string) => { const y = f.bones.get('pelvis')!.position.y; assert.ok(y > 0.95 && y < 1.2, `${what}: hips at ${y}`); }; f.run(1, ANIM.idle, 0); for (const [id, v] of [[ANIM.creep, 2], [ANIM.tired, 2], [22, 1.2], [ANIM.crouchWalk, 2], [ANIM.grab, 0], [ANIM.jump, 3]] as const) { f.run(1, id, v); ok(`${id}`); f.run(1, id, 0); ok(`${id} standing`); f.run(1, ANIM.idle, 0); ok(`${id} and back`); f.run(1, ANIM.sprint, 6); ok(`${id}, then running`); }
});

test('changing over never leaves the body without a clip', () => {
  const f = figure(), list = [ANIM.idle, ANIM.jog, ANIM.jump, ANIM.sprint, ANIM.grab, ANIM.crouchWalk, ANIM.tired, ANIM.creep, ANIM.idle]; for (let r = 0; r < 60; r++) { const id = list[r * 7 % list.length]; f.run(0.02 + (r % 5) * 0.04, id, r % 3 ? 3 : 0); if (r % 9 === 0) f.m.touch(); const q = f.bones.get('pelvis')!.position; assert.ok(q.y > 0.95 && q.y < 1.2, `hips at ${q.y}`); assert.ok(Math.abs(f.bones.get('thigh_l')!.position.y - 0.5) < 0.02, 'the legs have a clip as well'); for (const b of f.bones.values()) assert.ok(Number.isFinite(b.quaternion.w) && Math.abs(b.quaternion.length() - 1) < 1e-3); }
});

test('hands can do something while the legs keep running', () => {
  const f = figure(), swing = (secs: number, v: number) => { let lo = 9, hi = -9; for (let i = 0; i < secs * 60; i++) { f.run(1 / 60, ANIM.grab, v); const a = f.bones.get('thigh_l')!.quaternion.x; lo = Math.min(lo, a); hi = Math.max(hi, a); } return hi - lo; };
  f.run(1, ANIM.jog, 4.5); const at = f.m.steps; f.run(0.5, ANIM.grab, 4.5); assert.ok(swing(1, 4.5) > 0.3, 'the legs swing on'); assert.ok(f.m.steps - at >= 3, 'and take steps'); f.run(1, ANIM.grab, 0); assert.ok(swing(1, 0) < 0.02, 'who stands still keeps the stance of the clip'); f.run(1, ANIM.idle, 0); const y = f.bones.get('pelvis')!.position.y; assert.ok(y > 0.95 && y < 1.2);
});
