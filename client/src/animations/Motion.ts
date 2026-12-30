// How a body moves. One blend of clips covers every speed from standing to sprinting, all in step with each other, and the legs turn over exactly as fast as the ground goes by. The hips face where the feet are going while the chest faces where the person looks.
import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import { clipFor } from './clips';

type Mix = Record<string, number>;
/** At speed `v`: the share of each clip in the body and in the legs, the metres covered in one cycle of two steps, and how much the hips rise to keep the feet on the ground. The last two are measured from the clips. */
type Knot = { v: number; body: Mix; legs: Mix; go: number; lift: number };
const I = 'Idle_Loop', W = 'Walk_Loop', J = 'Jog_Fwd_Loop', S = 'Sprint_Loop', K = 'Crouch_Idle_Loop', C = 'Crouch_Fwd_Loop', Z = 'Zombie_Walk_Fwd_Loop', F = 'Walk_Formal_Loop';
const still = (n: string): Knot => ({ v: 0, body: { [n]: 1 }, legs: { [n]: 1 }, go: 0.05, lift: 0 });
/** The clips step twice as far as people do at these speeds, so their legs are mixed with a walk. */
const STAND: Knot[] = [still(I), { v: 1.05, body: { [W]: 1 }, legs: { [W]: 1 }, go: 1.4, lift: 0.017 }, { v: 1.7, body: { [W]: 1 }, legs: { [W]: 1 }, go: 1.4, lift: 0.017 }, { v: 3.6, body: { [J]: 0.65, [W]: 0.35 }, legs: { [J]: 0.22, [W]: 0.78 }, go: 2.72, lift: 0.111 }, { v: 4.75, body: { [J]: 0.8, [W]: 0.2 }, legs: { [J]: 0.36, [W]: 0.64 }, go: 3.43, lift: 0.115 }, { v: 7, body: { [S]: 0.88, [W]: 0.12 }, legs: { [S]: 0.47, [W]: 0.53 }, go: 3.95, lift: 0.076 }, { v: 8.5, body: { [S]: 1 }, legs: { [S]: 0.58, [W]: 0.42 }, go: 4.45, lift: 0.068 }];
const CROUCH: Knot[] = [still(K), { v: 0.8, body: { [C]: 1 }, legs: { [C]: 1 }, go: 1.5, lift: -0.03 }];
const WEARY: Knot[] = [still(I), { v: 0.9, body: { [Z]: 1 }, legs: { [Z]: 1 }, go: 1.36, lift: 0.014 }, { v: 2.8, body: { [Z]: 0.75, [J]: 0.25 }, legs: { [Z]: 0.75, [J]: 0.25 }, go: 2.15, lift: 0.05 }];
const CREEP: Knot[] = [still(I), { v: 0.8, body: { [Z]: 1 }, legs: { [Z]: 1 }, go: 1.36, lift: 0.014 }, { v: 4.4, body: { [Z]: 1 }, legs: { [Z]: 0.55, [J]: 0.45 }, go: 3.85, lift: 0.022 }];
class Gait {
  readonly clips: string[]; readonly body: number[][]; readonly legs: number[][];
  constructor(readonly name: string, readonly knots: Knot[]) { const all = new Set(knots.flatMap(k => [...Object.keys(k.body), ...Object.keys(k.legs)])); this.clips = [...all]; this.body = knots.map(k => this.clips.map(c => k.body[c] ?? 0)); this.legs = knots.map(k => this.clips.map(c => k.legs[c] ?? 0)); }
}
const G = { stand: new Gait('stand', STAND), crouch: new Gait('crouch', CROUCH), weary: new Gait('weary', WEARY), creep: new Gait('creep', CREEP), formal: new Gait('formal', [still(I), { v: 1.05, body: { [F]: 1 }, legs: { [F]: 1 }, go: 1.4, lift: 0.018 }, { v: 1.7, body: { [F]: 1 }, legs: { [F]: 1 }, go: 1.4, lift: 0.018 }]) };
const GAITS: Record<number, Gait> = { [ANIM.idle]: G.stand, [ANIM.walk]: G.stand, [ANIM.jog]: G.stand, [ANIM.sprint]: G.stand, 22: G.formal, [ANIM.crouchIdle]: G.crouch, [ANIM.crouchWalk]: G.crouch, [ANIM.hide]: G.crouch, [ANIM.tired]: G.weary, [ANIM.creep]: G.creep };
/** Clips that keep their own time while the others follow the feet. */
const RESTS = new Set([I, K]), LEG = /^(thigh|calf|foot|ball|ball_leaf)_[lr]$/;
type Three = [body: THREE.AnimationClip, hips: THREE.AnimationClip, legs: THREE.AnimationClip];
const pieces = new WeakMap<THREE.AnimationClip, Three>();
/** The clip for the body, the one for the hips and the one for the legs. */
function cut(c: THREE.AnimationClip) { let h = pieces.get(c); if (!h) pieces.set(c, h = ['body', 'pelvis', 'legs'].map(k => new THREE.AnimationClip(c.name + '~' + k, c.duration, c.tracks.filter(t => { const b = t.name.split('.')[0]; return (b === 'pelvis' ? b : LEG.test(b) ? 'legs' : 'body') === k; }))) as Three); return h; }
/** Things people do with their hands. Those who are on the move do them without breaking step. */
const HANDS = new Set<number>([ANIM.grab, ANIM.search, ANIM.interact, ANIM.phone, ANIM.throw]);
/** In these they stand on straight legs, `LEG_LONG` metres from hip to ankle. */
const UPRIGHT = new Set(['stand', 'weary', 'formal']), LEG_LONG = 0.86;
/** The moments in a cycle when the left and the right foot come down. */
const DOWN = [0.07, 0.57], wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v)), smooth = (k: number) => k * k * (3 - 2 * k);
/** One clip on one person: body, hips and legs. Several gaits can use it at once, standing still above all, so their shares are added up here. */
type Part = { body: THREE.AnimationAction; hips: THREE.AnimationAction; legs: THREE.AnimationAction; b: number; h: number; l: number; rests: boolean };
/** `one` is a clip that runs by itself. With `low`, its hips and legs give way to a walk, whose `parts` are ready beside it. */
type Layer = { key: string; w: number; gait: Gait | null; parts: Part[]; one: THREE.AnimationAction | null; low: THREE.AnimationAction[] };
type Saved = [THREE.Bone, THREE.Quaternion, THREE.Vector3][];
const Q = new THREE.Quaternion(), P = new THREE.Quaternion(), R = new THREE.Quaternion(), A = new THREE.Vector3();

export class Motion {
  readonly mixer: THREE.AnimationMixer; private parts = new Map<string, Part>(); private layers: Layer[] = []; private cur: Layer | null = null; private fade = 0.2; private t = Math.random() * 60; speed = 0;
  /** Where the feet are in their cycle, 0 to 1. */ phase = 0.3; /** Counts footfalls. */ steps = 0; /** The way they move, measured from the way they face: 0 ahead, a quarter turn to the side. */ heading = 0; /** Seen from inside: no leaning, which would push the chest into the picture. */ own = false;
  private back = false; private hips = 0; private plant = 0; private turning = false; private stillFor = 0; private shuffle = 0; private yaw = NaN; private lean = 0; private roll = 0; private was = 0; private puff = 0; private rise = 0; private jolt = 0; private land: THREE.AnimationAction | null = null;
  /** Standing about: how settled they are, which leg carries them (-1 to 1), where that is going and until when. */ private calm = 0; /** Up to 1 while they are on the move. */ private going = 0; private leg = 0; private legTo = 0; private legFor = 0; private legs: THREE.Bone[][];
  private pelvis: THREE.Bone | undefined; private spine: THREE.Bone[]; private up = new THREE.Vector3(); private side = new THREE.Vector3(); private ahead = new THREE.Vector3(); private unit = 1;
  constructor(private clips: THREE.AnimationClip[], scene: THREE.Object3D, bones: Map<string, THREE.Bone>) {
    this.mixer = new THREE.AnimationMixer(scene); this.pelvis = bones.get('pelvis'); this.spine = ['spine_01', 'spine_02', 'spine_03'].map(n => bones.get(n)!).filter(Boolean); this.legs = ['l', 'r'].map(s => ['thigh_', 'calf_', 'foot_'].map(n => bones.get(n + s)!)).filter(l => l.every(Boolean));
    /* up, sideways and ahead as the bone above the hips has them */ const top = this.pelvis?.parent; if (top) { top.updateWorldMatrix(true, false); top.matrixWorld.decompose(A, Q, this.side); this.unit = 1 / (this.side.y || 1); Q.invert(); this.up.set(0, 1, 0).applyQuaternion(Q); this.side.set(1, 0, 0).applyQuaternion(Q); this.ahead.set(0, 0, 1).applyQuaternion(Q); }
  }
  private clip(n: string) { return this.clips.find(c => c.name === n); }
  private part(n: string): Part | null { let p = this.parts.get(n); if (p) return p; const k = this.clip(n); if (!k) return null; const [body, hips, legs] = cut(k).map(q => this.mixer.clipAction(q)), rests = RESTS.has(n); this.parts.set(n, p = { body, hips, legs, b: 0, h: 0, l: 0, rests }); for (const a of [body, hips, legs]) { a.reset().play(); a.timeScale = rests ? 1 : 0; a.time = rests ? this.t % k.duration : 0; } return p; }
  /** Goes over to the clip for a network animation id. Everything on foot shares one blend and needs no change of clip between walking and running. */
  play(id: number, speed: number, fade = 0.2) {
    this.speed = speed; const gait = GAITS[id] ?? null, c = clipFor(id), key = gait ? gait.name : c.name; if (this.cur?.key === key) return; let l = this.layers.find(q => q.key === key);
    if (!l) { l = { key, w: 0, gait, parts: [], one: null, low: [] }; const hands = HANDS.has(id), k = gait ? undefined : this.clip(c.name); if (!gait) { if (!k) return; const [one, ...low] = (hands ? cut(k) : [k]).map(q => this.mixer.clipAction(q)); l.one = one; l.low = low; } if (gait || hands) for (const n of (gait ?? G.stand).clips) { const q = this.part(n); if (!q) return; l.parts.push(q); } this.layers.push(l); }
    if (l.one) for (const a of [l.one, ...l.low]) { if (!c.loop) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } a.reset().play(); a.timeScale = c.rate; }
    this.cur = l; this.fade = fade; if (fade <= 0) for (const q of this.layers) q.w = q === l ? 1 : 0;
  }
  /** One fixed pose, for bodies that are made into a statue. */
  pose(id: number, time: number) { this.mixer.stopAllAction(); this.layers = []; this.parts.clear(); this.cur = null; this.land = null; const c = clipFor(id), k = this.clip(c.name); if (!k) return; const a = this.mixer.clipAction(k); a.reset().setEffectiveWeight(1).play(); a.timeScale = 0; a.time = time * c.rate % k.duration; this.mixer.update(0); }
  /** Put somewhere new: both feet point ahead. */
  arrive() { this.yaw = NaN; this.speed = this.was = this.lean = this.roll = 0; }
  /** Knees give when somebody comes down from a jump. */
  touch() { this.jolt = 1; const k = this.clip('Jump_Land'); if (!k) return; this.land ??= this.mixer.clipAction(k); this.land.setLoop(THREE.LoopOnce, 1); this.land.reset().play(); this.land.time = 0.12; this.land.timeScale = 1.15; }
  /** Weights for this frame, then the mixer. */
  update(dt: number, yaw: number) {
    this.t += dt; if (!this.cur) { this.mixer.update(dt); return; } if (Number.isNaN(this.yaw) || Math.abs(wrap(yaw - this.yaw)) > 1.2) { this.plant = yaw; this.yaw = yaw; this.hips = 0; } const step = dt / Math.max(0.001, this.fade); let sum = 0; for (const l of this.layers) { l.w = l === this.cur ? Math.min(1, l.w + step) : Math.max(0, l.w - step); sum += smooth(l.w); }
    for (let i = this.layers.length - 1; i >= 0; i--) { const l = this.layers[i]; if (l.w > 0 || l === this.cur) continue; l.one?.stop(); for (const a of l.low) a.stop(); this.layers.splice(i, 1); for (const [n, p] of this.parts) if (l.parts.includes(p) && !this.layers.some(q => q.parts.includes(p))) { p.body.stop(); p.hips.stop(); p.legs.stop(); this.parts.delete(n); } }
    this.going += ((this.speed > 0.45 ? 1 : 0) - this.going) * Math.min(1, dt * 11); const gait = this.cur.gait ?? (this.cur.low.length && this.speed > 0.45 ? G.stand : null), v = gait ? this.speed : 0, moving = v > 0.45; this.turn(dt, yaw, !!gait, moving); let soft = 0; if (this.jolt > 0) { this.jolt = Math.max(0, this.jolt - dt * 2.3); soft = smooth(this.jolt) * (moving ? 0.35 : 0.75); if (!this.jolt) { this.land?.stop(); soft = 0; } } if (this.land && soft) this.land.setEffectiveWeight(soft);
    // the feet: how far through the cycle, at a pace that covers exactly the ground they pass
    let rise = 0, go = 1; for (const p of this.parts.values()) p.b = p.h = p.l = 0; for (const l of this.layers) { let w = smooth(l.w) / (sum || 1) * (1 - soft); if (l.one) { l.one.setEffectiveWeight(w); if (!l.low.length) continue; for (const a of l.low) a.setEffectiveWeight(w * (1 - this.going)); w *= this.going; } const g = l.gait ?? G.stand, at = Math.max(this.speed, this.shuffle * 0.55), n = g.knots.length; let i = 0; while (i < n - 2 && at > g.knots[i + 1].v) i++; const a = g.knots[i], b = g.knots[i + 1], k = Math.min(1, Math.max(0, (at - a.v) / (b.v - a.v)));
      if (l === this.cur) go = a.go + (b.go - a.go) * k; rise += w * (a.lift + (b.lift - a.lift) * k); for (let j = 0; j < g.clips.length; j++) { const b = w * (g.body[i][j] + (g.body[i + 1][j] - g.body[i][j]) * k); if (!l.one) l.parts[j].b += b; l.parts[j].h += b; l.parts[j].l += w * (g.legs[i][j] + (g.legs[i + 1][j] - g.legs[i][j]) * k); } }
    this.rise = rise; if (gait) { const pace = Math.max(Math.min(2.3, v / go), this.shuffle * 1.25), was = this.phase; if (!moving && this.shuffle < 0.05 && v < 0.12) this.phase = Math.abs(this.phase - 0.3) < 0.25 ? 0.3 : 0.8; /* the next stride starts from both feet together */ else { this.phase += pace * dt * (this.back && moving ? -1 : 1); if (moving) for (const d of DOWN) if (Math.floor(this.phase - d) !== Math.floor(was - d)) this.steps++; this.phase -= Math.floor(this.phase); } }
    for (const p of this.parts.values()) { p.body.setEffectiveWeight(p.b); p.hips.setEffectiveWeight(p.h); p.legs.setEffectiveWeight(p.l); if (!p.rests) p.body.time = p.hips.time = p.legs.time = this.phase * p.body.getClip().duration; }
    this.calm += ((this.cur.gait && UPRIGHT.has(this.cur.gait.name) && !moving && this.shuffle < 0.05 && !soft ? 1 : 0) - this.calm) * Math.min(1, dt * (moving ? 9 : 2)); if ((this.legFor -= dt) < 0) { this.legTo = Math.random() < 0.2 ? 0 : (this.legTo > 0 ? -1 : 1) * (0.5 + Math.random() * 0.5); this.legFor = 3 + Math.random() * 6; } this.leg += (this.legTo - this.leg) * Math.min(1, dt * 1.7);
    this.mixer.update(dt); const y = dt > 0 ? wrap(yaw - this.yaw) / dt : 0, acc = dt > 0 ? (v - this.was) / dt : 0, k = Math.min(1, dt * 6); this.yaw = yaw; this.was = v; this.lean += (clamp(acc * 0.014, 0.12) * (this.back ? -1 : 1) - this.lean) * k; this.roll += (clamp(-y * v * 0.012, 0.13) - this.roll) * k;
    this.puff += v > 5.5 ? (1 - this.puff) * Math.min(1, dt * 0.16) : this.cur.key === 'weary' ? (1 - this.puff) * Math.min(1, dt * 0.6) : -this.puff * Math.min(1, dt * 0.14);
  }
  /** Hips follow the feet. Somebody who only looks round keeps their feet where they are until the twist gets too much, and then steps round. */
  private turn(dt: number, yaw: number, foot: boolean, moving: boolean) {
    const k = Math.min(1, dt * 9); if (!foot || moving) { const a = this.heading, turned = Math.abs(a); this.back = foot && (this.back ? turned > 1.7 : turned > 1.95); this.hips += ((foot ? clamp(this.back ? wrap(a + Math.PI) : a, 1.1) : 0) - this.hips) * k; this.plant = yaw + this.hips; this.turning = false; this.stillFor = 0; }
    else { let o = clamp(wrap(this.plant - yaw), 1.15); this.stillFor = Math.abs(o) > 0.3 ? this.stillFor + dt : 0; if (Math.abs(o) > 0.9 || this.stillFor > 1.1) this.turning = true; if (this.turning) { o -= Math.sign(o) * Math.min(Math.abs(o), dt * 3.4); if (Math.abs(o) < 0.02) this.turning = false; } this.plant = yaw + o; this.hips = o; }
    this.shuffle += ((this.turning ? 1 : 0) - this.shuffle) * Math.min(1, dt * 11);
  }
  /** After the clips: turn the hips, bend into a start, a stop or a corner, and breathe hard after a run. */
  shape(saved: Saved) {
    const p = this.pelvis, h = this.hips, t = this.t, tired = this.puff * (this.speed < 2.6 ? 1 : 0.35), bend = this.own || !this.cur?.gait ? 0 : this.lean + tired * (0.13 + 0.045 * Math.sin(t * (4.2 + this.puff * 3.4))), roll = this.own ? 0 : this.roll, shift = this.own || !this.legs.length ? 0 : this.calm * this.leg * 0.03, tilt = shift * 1.3; if (!p || !this.cur || this.spine.length < 3 || Math.abs(h) + Math.abs(bend) + Math.abs(roll) + Math.abs(this.rise) + Math.abs(shift) < 0.002) return;
    saved.push([p, p.quaternion.clone(), p.position.clone()]); p.position.addScaledVector(this.up, this.rise * this.unit); p.quaternion.premultiply(Q.setFromAxisAngle(this.up, h));
    if (shift) { /* the hips move over one leg and drop on the other side, and both feet stay where they are */ p.position.addScaledVector(this.side, shift * this.unit); p.quaternion.premultiply(Q.setFromAxisAngle(this.ahead, tilt)); for (const [thigh, calf, foot] of this.legs) { P.copy(p.quaternion); for (const [b, a] of [[thigh, -shift / LEG_LONG - tilt], [calf, 0], [foot, shift / LEG_LONG]] as const) { if (a) { saved.push([b, b.quaternion.clone(), b.position.clone()]); b.quaternion.premultiply(P).premultiply(Q.setFromAxisAngle(this.ahead, a)).premultiply(R.copy(P).invert()); } P.multiply(b.quaternion); } } }
    P.copy(p.quaternion); /* the chest turns back a third at each joint of the spine */ for (const b of this.spine) { saved.push([b, b.quaternion.clone(), b.position.clone()]); R.setFromAxisAngle(this.up, -h / 3); if (bend) R.multiply(Q.setFromAxisAngle(this.side, bend / 3)); if (roll || tilt) R.multiply(Q.setFromAxisAngle(this.ahead, (roll - tilt) / 3)); Q.copy(P); /* parent */ b.quaternion.premultiply(Q).premultiply(R); P.copy(b.quaternion); b.quaternion.premultiply(Q.invert()); }
  }
}
