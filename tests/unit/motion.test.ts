import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { readFileSync } from 'node:fs'; import { ANIM } from '../../shared/constants'; import { gaits, STRIDES } from '../../client/src/animations/gait'; import { Motion } from '../../client/src/animations/Motion';

const NAMES = ['stand', 'walk06', 'walk105', 'walk17', 'walk24', 'jog32', 'run475', 'run72', 'run85', 'low', 'sneak08', 'sneak22', 'weary09', 'weary28', 'creep08', 'creep44', 'Jump_Land', 'leap', 'reach', 'OverhandThrow'];
/** A stick figure with clips of the right names that turn its thighs. Without a clip its hips stand far too high, which gives it away. */
function figure() {
  const bones = new Map<string, THREE.Bone>(), mk = (n: string, p: THREE.Object3D, y: number) => { const b = new THREE.Bone(); b.name = n; b.position.y = y; p.add(b); bones.set(n, b); return b; }, scene = new THREE.Group(), pelvis = mk('pelvis', mk('root', scene, 0), 2); let s = pelvis; for (const n of ['spine_01', 'spine_02', 'spine_03']) s = mk(n, s, 0.15); mk('thigh_l', pelvis, 0); mk('thigh_r', pelvis, 0);
  const clips = NAMES.map(n => { const d = n === 'OverhandThrow' ? 0.5 : 1, q = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray(); return new THREE.AnimationClip(n, d, [...['thigh_l', 'thigh_r'].map((b, i) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0, d / 2, d], [...q(i ? 0.5 : -0.5), ...q(i ? -0.5 : 0.5), ...q(i ? 0.5 : -0.5)])), new THREE.VectorKeyframeTrack('pelvis.position', [0, d], [0, 1, 0, 0, 1, 0]), new THREE.VectorKeyframeTrack('thigh_l.position', [0, d], [0, 0.5, 0, 0, 0.5, 0]), ...['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(b => new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0, d], [...q(0), ...q(0)]))]); });
  const m = new Motion(clips, scene, bones), saved: [THREE.Bone, THREE.Quaternion, THREE.Vector3][] = []; let yaw = 0;
  const run = (secs: number, id: number, speed: number, y = yaw) => { for (let i = 0, n = Math.round(secs * 60); i < n; i++) { for (const [b, q, p] of saved.reverse()) { b.quaternion.copy(q); b.position.copy(p); } saved.length = 0; m.play(id, speed); m.update(1 / 60, y); m.shape(saved, 1 / 60); } yaw = y; };
  const facing = (n: string) => { scene.updateMatrixWorld(true); const v = new THREE.Vector3(0, 0, 1).applyQuaternion(bones.get(n)!.getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(v.x, v.z); }; return { m, run, facing, bones };
}

test('feet come down as often as the ground they cover asks for', () => {
  for (const [id, v, low, high] of [[ANIM.walk, 1.7, 1.8, 2.4], [ANIM.jog, 3.6, 2.4, 3], [ANIM.sprint, 7, 3.2, 3.8]] as const) { const f = figure(); f.run(1, id, v); const at = f.m.steps; f.run(4, id, v); const per = (f.m.steps - at) / 4; assert.ok(per > low && per < high, `${v} m/s: ${per} steps a second`); }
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
  const f = figure(), swing = (secs: number, v: number) => { let lo = 9, hi = -9; for (let i = 0; i < secs * 60; i++) { f.run(1 / 60, ANIM.throw, v); const a = f.bones.get('thigh_l')!.quaternion.x; lo = Math.min(lo, a); hi = Math.max(hi, a); } return hi - lo; };
  f.run(1, ANIM.jog, 4.5); const at = f.m.steps; f.run(0.5, ANIM.throw, 4.5); assert.ok(swing(1, 4.5) > 0.3, 'the legs swing on'); assert.ok(f.m.steps - at >= 3, 'and take steps'); f.run(1, ANIM.throw, 0); assert.ok(swing(1, 0) < 0.02, 'who stands still keeps the stance of the clip'); f.run(1, ANIM.idle, 0); const y = f.bones.get('pelvis')!.position.y; assert.ok(y > 0.95 && y < 1.2);
});

/** The real skeleton out of the game's own file, with the clips that are worked out from it. */
function person() {
  const f = readFileSync('public/assets/models/people_m.glb'), j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString()) as { nodes: { name: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]; skins: { joints: number[] }[] }, joints = new Set(j.skins[0].joints);
  const build = (i: number): THREE.Bone => { const n = j.nodes[i], b = new THREE.Bone(); b.name = n.name; if (n.translation) b.position.fromArray(n.translation); if (n.rotation) b.quaternion.fromArray(n.rotation as [number, number, number, number]); for (const c of n.children ?? []) if (joints.has(c)) b.add(build(c)); return b; }, at = j.nodes.findIndex((n, i) => joints.has(i) && n.name === 'root'), rest = new THREE.Group(); rest.add(build(at)); const clips = gaits(rest, []);
  const root = new THREE.Group(), scene = new THREE.Group(), bones = new Map<string, THREE.Bone>(); scene.add(build(at)); root.add(scene); root.updateMatrixWorld(true); scene.traverse(o => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); }); const m = new Motion(clips, scene, bones), saved: [THREE.Bone, THREE.Quaternion, THREE.Vector3][] = [], W = (n: string) => bones.get(n)!.getWorldPosition(new THREE.Vector3()), dt = 1 / 60; m.play(ANIM.idle, 0, 0);
  /** Goes on for a while and says how far planted feet slid (metres a second), how deep a sole got and how far a knee was from straight. */
  const go = (secs: number, id: number, v: number, way = 0, turn = 0) => { const out = { slide: 0, deep: 0, back: 0, straight: 0 }; let was: { p: THREE.Vector3; down: boolean }[] | null = null; for (let i = 0; i < secs * 60; i++) { for (const [b, q, p] of saved.reverse()) { b.quaternion.copy(q); b.position.copy(p); } saved.length = 0; root.rotation.y += turn * dt; const a = root.rotation.y + way; root.position.x += Math.sin(a) * v * dt; root.position.z += Math.cos(a) * v * dt; m.heading = way; m.play(id, v); m.update(dt, root.rotation.y); m.shape(saved, dt); root.updateMatrixWorld(true);
    const now = ['l', 'r'].map(s => { const ball = W('ball_' + s), sole = ball.y - 0.015, t = W('thigh_' + s), k = W('calf_' + s), f = W('foot_' + s), ahead = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); out.deep = Math.max(out.deep, -sole, 0.085 - f.y); const bend = k.clone().sub(t).normalize().cross(f.clone().sub(k).normalize()).dot(new THREE.Vector3(1, 0, 0).applyQuaternion(bones.get('pelvis')!.getWorldQuaternion(new THREE.Quaternion()))); out.back = Math.max(out.back, -bend); void ahead; out.straight = Math.max(out.straight, t.distanceTo(f) / (t.distanceTo(k) + k.distanceTo(f))); return { p: ball, down: sole < 0.003 }; }); if (was) now.forEach((n, j) => { if (n.down && was![j].down) out.slide = Math.max(out.slide, Math.hypot(n.p.x - was![j].p.x, n.p.z - was![j].p.z) / dt); }); was = now; } return out; }; return { m, go, W, root };
}

test('a foot on the ground stays where it is, whatever people do', () => {
  for (const [name, id, v, way, turn] of [['walking', ANIM.walk, 1.7, 0, 0], ['strolling', ANIM.walk, 1.1, 0, 0], ['jogging', ANIM.jog, 3.4, 0, 0], ['sideways', ANIM.walk, 1.9, Math.PI / 2, 0], ['backwards', ANIM.walk, 1.9, Math.PI, 0], ['sneaking', ANIM.crouchWalk, 1.4, 0, 0], ['worn out', ANIM.tired, 1.6, 0, 0], ['in a bend', ANIM.jog, 3.4, 0, 1], ['standing', ANIM.idle, 0, 0, 0]] as const) { const f = person(); f.go(1.5, id, v, way, turn); const r = f.go(2, id, v, way, turn); assert.ok(r.slide < 0.35, `${name}: a planted foot slides at ${r.slide.toFixed(2)} m/s`); assert.ok(r.deep < 0.012, `${name}: ${r.deep.toFixed(3)} m into the ground`); assert.ok(r.back < 0.06, `${name}: a knee bends forwards (${r.back.toFixed(2)})`); }
});

test('stopping, turning on the spot and crouching are done in steps, with both soles on the ground at the end', () => {
  const f = person(); f.go(1, ANIM.jog, 4.4); let r = f.go(0.2, ANIM.jog, 2); r = f.go(1.6, ANIM.idle, 0); assert.ok(r.deep < 0.012, `stopping: ${r.deep}`); const apart = f.W('foot_l').distanceTo(f.W('foot_r')); assert.ok(apart > 0.12 && apart < 0.42, `feet end up ${apart.toFixed(2)} m apart`);
  f.go(0.5, ANIM.idle, 0, 0, 3.4); r = f.go(1.6, ANIM.idle, 0); const toe = f.W('ball_l').sub(f.W('foot_l')), a = Math.atan2(toe.x, toe.z) - f.root.rotation.y; assert.ok(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.6, 'the feet have come round'); r = f.go(0.6, ANIM.crouchIdle, 0); assert.ok(r.deep < 0.012, `crouching down: ${r.deep}`); r = f.go(1.3, ANIM.idle, 0); assert.ok(r.deep < 0.012, `getting up: ${r.deep}`); let both = 0; for (let i = 0; i < 90; i++) { f.go(1 / 60, ANIM.idle, 0); const up = ['l', 'r'].filter(s => f.W('foot_' + s).y > 0.095).length; assert.ok(up < 2, 'one foot is always down'); if (!up) both++; } assert.ok(both > 35, `both feet are down, but for a step now and then (${both} of 90)`);
});

test('a faster gait takes longer and more hurried steps', () => { for (let i = 1; i < 8; i++) { const a = STRIDES[i - 1], b = STRIDES[i]; assert.ok(b.v > a.v && b.go > a.go && b.v / b.go > a.v / a.go && b.duty < a.duty, `${a.name} to ${b.name}`); } });
