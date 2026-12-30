// What a face does by itself: blinking, glancing about, looking at people nearby, moving the lips and showing a mood.
import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';

type Pose = Partial<Record<'blink' | 'wide' | 'open' | 'smile' | 'sad' | 'purse' | 'stretch' | 'browUp' | 'browDown' | 'browIn' | 'sneer' | 'gazeX' | 'gazeY', number>>;
export type Mood = 'calm' | 'smile' | 'laugh' | 'confused' | 'fear' | 'surprise' | 'frustrated' | 'effort' | 'asleep';
const MOODS: Record<Mood, Pose> = {
  calm: { smile: 0.08 }, smile: { smile: 0.75, browUp: 0.15 }, laugh: { smile: 0.95, open: 0.35, browUp: 0.3, blink: 0.25 }, confused: { browDown: 0.35, browIn: 0.55, purse: 0.35, sad: 0.15 }, fear: { wide: 0.9, browIn: 0.9, browUp: 0.4, stretch: 0.55, open: 0.22 },
  surprise: { wide: 1, browUp: 1, open: 0.45, purse: 0.2 }, frustrated: { browDown: 0.9, sneer: 0.45, sad: 0.6, purse: 0.15 }, effort: { open: 0.28, browDown: 0.4, stretch: 0.25, sneer: 0.2 }, asleep: { blink: 1 },
};
/** The mood that goes with an animation when nothing else sets one. */
const BY_ANIM: Record<number, Mood> = { [ANIM.celebrate]: 'laugh', [ANIM.caught]: 'frustrated', [ANIM.stumble]: 'surprise', [ANIM.sprint]: 'effort', [ANIM.hide]: 'fear', [ANIM.tired]: 'effort', [ANIM.search]: 'confused', [ANIM.grab]: 'effort', [ANIM.down]: 'asleep' };
const V = new THREE.Vector3(), H = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), T = new THREE.Quaternion();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Face {
  /** Off for people too far away to read. */ on = true; mood: Mood | null = null; talking = false; /** World position worth looking at, or null. */ target: THREE.Vector3 | null = null;
  private now: Record<string, number> = {}; private next = 1 + Math.random() * 3; private lid = -1; private t = Math.random() * 100; private glance = { x: 0, y: 0, until: 0 }; private yaw = 0; private pitch = 0; private seen = false; /** Eyes closed right now. */ shut = false;
  /** Standing about with nothing to do: now and then they look over a shoulder. */ idle = false; private about = { yaw: 0, pitch: 0, until: 0 };
  private level: THREE.Quaternion;
  constructor(private meshes: THREE.SkinnedMesh[], private bones: Map<string, THREE.Bone>) { this.level = bones.get('Head')!.getWorldQuaternion(new THREE.Quaternion()).invert(); }
  /** Runs after the body animation. Turned bones go on `saved`, so the next frame starts from the clip again. */
  update(dt: number, anim: number, root: THREE.Object3D, saved: [THREE.Bone, THREE.Quaternion, THREE.Vector3][]) {
    if (!this.on) return; this.t += dt; const mood = this.mood ?? BY_ANIM[anim] ?? 'calm', want: Record<string, number> = { ...MOODS[mood] }, asleep = mood === 'asleep';
    // head: turn towards whoever is near, a share each for the neck and the head, and the eyes do the rest
    const head = this.bones.get('Head'), neck = this.bones.get('neck_01'); let yaw = 0, pitch = 0, look = false; if (head && neck && this.target && !asleep) { H.setFromMatrixPosition(head.matrixWorld); V.copy(this.target).sub(H); const d = Math.hypot(V.x, V.z); yaw = wrap(Math.atan2(V.x, V.z) - root.rotation.y); pitch = -Math.atan2(V.y, d); look = d > 0.25 && d < 14 && Math.abs(yaw) < 1.9; if (!look) yaw = pitch = 0; }
    if (this.t > this.about.until) { const turn = !this.about.yaw && Math.random() < 0.75; this.about = { yaw: turn ? (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.75) : 0, pitch: turn ? (Math.random() - 0.6) * 0.25 : 0, until: this.t + (turn ? 0.9 + Math.random() * 1.9 : 2 + Math.random() * 5) }; } const about = !look && this.idle && !asleep && this.about.yaw !== 0; if (about) { yaw = this.about.yaw; pitch = this.about.pitch; }
    const k = Math.min(1, dt * 5), hy = Math.max(-0.95, Math.min(0.95, yaw * 0.8)), droop = head && !asleep ? Math.asin(Math.max(-1, Math.min(1, -V.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(Q).multiply(this.level)).y))) : 0, /* bent over or running, people still look ahead */ hp = Math.max(-0.95, Math.min(0.45, (look || about ? pitch * 0.8 : 0) - Math.max(0, droop - 0.12) * 0.85)); this.yaw += (hy - this.yaw) * k; this.pitch += (hp - this.pitch) * k;
    if (head && neck && Math.abs(this.yaw) + Math.abs(this.pitch) > 0.004) { root.getWorldQuaternion(Q); for (const [b, share] of [[neck, 0.4], [head, 0.6]] as const) { saved.push([b, b.quaternion.clone(), b.position.clone()]); b.parent!.updateWorldMatrix(true, false); b.parent!.getWorldQuaternion(P); T.setFromAxisAngle(V.copy(UP).applyQuaternion(Q), this.yaw * share); b.quaternion.premultiply(P.clone().invert().multiply(T).multiply(P)); T.setFromAxisAngle(V.copy(RIGHT).applyQuaternion(Q).applyAxisAngle(UP, this.yaw), this.pitch * share); b.quaternion.premultiply(P.clone().invert().multiply(T).multiply(P)); } }
    if (this.t > this.glance.until) { const big = Math.random() < 0.3; this.glance = { x: (Math.random() - 0.5) * (big ? 1.1 : 0.35), y: (Math.random() - 0.5) * (big ? 0.4 : 0.15), until: this.t + 0.5 + Math.random() * 2.4 }; }
    want.gazeX = look || about ? Math.max(-1, Math.min(1, (yaw - this.yaw) * 1.6)) : this.glance.x; want.gazeY = look || about ? Math.max(-0.8, Math.min(0.8, (pitch - this.pitch) * 1.6)) : this.glance.y;
    // lids: a blink takes a seventh of a second, and big glances often bring one
    if ((this.next -= dt) < 0) { this.lid = 0; this.next = Math.random() < 0.15 ? 0.25 : 1.6 + Math.random() * 4.2; } if (this.lid >= 0) { this.lid += dt / 0.15; if (this.lid > 1) this.lid = -1; } const blink = this.lid >= 0 ? Math.sin(Math.min(1, this.lid) * Math.PI) : 0;
    if (this.talking || anim === ANIM.talk || anim === ANIM.phone) { const s = this.t * 11, on = Math.max(0, Math.sin(this.t * 1.7) + 0.55), a = Math.max(0, Math.sin(s) * 0.5 + Math.sin(s * 0.63 + 2) * 0.4 + 0.15); want.open = (want.open ?? 0) + a * 0.55 * Math.min(1, on); want.purse = Math.max(0, Math.sin(s * 0.41 + 1)) * 0.45 * Math.min(1, on); want.stretch = Math.max(want.stretch ?? 0, Math.max(0, Math.sin(s * 0.37 + 4)) * 0.3); want.browUp = (want.browUp ?? 0) + Math.max(0, Math.sin(this.t * 0.9)) * 0.35; }
    this.shut = asleep || blink > 0.45;
    for (const m of this.meshes) { const d = m.morphTargetDictionary!, w = m.morphTargetInfluences!; for (const n in d) { let v = this.now[n] ?? 0; if (m === this.meshes[0] || !this.seen) { const fast = n.startsWith('gaze') ? 22 : n === 'open' || n === 'purse' ? 20 : 7; v += ((want[n] ?? 0) - v) * Math.min(1, dt * fast); this.now[n] = v; } else if (n.startsWith('gaze')) { v += ((want[n] ?? 0) - v) * Math.min(1, dt * 22); this.now[n] = v; } w[d[n]] = n === 'blink' ? Math.max(v, blink) : v; } } this.seen = true;
  }
}
