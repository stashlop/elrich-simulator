// Feet that stay where they are put. The clips say where a foot would like to be; this keeps it on the one spot of ground it came down on until it is lifted
// again, lets people who stop or turn on the spot take real small steps, and bends the knees to fit. Everything is worked out around the body: x left, y up, z ahead.
import * as THREE from 'three';

type Saved = [THREE.Bone, THREE.Quaternion, THREE.Vector3][];
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (k: number) => k * k * (3 - 2 * k);
/** One leg: its bones, how the foot is built, and where it stands in the world. */
class Leg {
  /** Where it stands: the spot under the ankle of a flat foot, and where the toes point. */ x = 0; z = 0; yaw = 0; /** How far that is from where the clip has it. */ ox = 0; oz = 0; oy = 0; /** The same when it was last lifted. */ lx = 0; lz = 0; ly = 0; down = false; /** Above 0: on the way to a new place, without walking. */ step = 0; time = 0.3; fx = 0; fz = 0; fy = 0; high = 0;
  /* this frame, around the body */ readonly hip = V(); readonly knee = V(); readonly ankle = V(); readonly qThigh = Q(); readonly qCalf = Q(); readonly qFoot = Q(); readonly goal = V(); readonly heel: THREE.Vector3; readonly ball: THREE.Vector3; readonly turn: THREE.Quaternion; /** Spot under the ankle and direction of the toes, as the clip has them. */ bx = 0; bz = 0; by = 0; /** How much further out than in the clip this person points it. */ own = 0; /** Lowest the ankle can be with the foot tilted like this. */ floor = 0;
  constructor(readonly s: number, readonly thigh: THREE.Bone, readonly calf: THREE.Bone, readonly foot: THREE.Bone, /** Height of the ankle and how far ahead of it the ball of the foot is, on this body. */ readonly tall: number, long: number, turn: THREE.Quaternion) { this.heel = new THREE.Vector3(0, -tall, -long * 0.38); this.ball = new THREE.Vector3(0, -tall, long); this.turn = turn.clone().invert(); }
}
const A = V(), B = V(), C = V(), D = V(), H = V(), R = Q(), S = Q(), T = Q(), qp = Q(), pp = V();

export class Feet {
  private legs: Leg[] = []; private top = Q(); private topI = Q(); private s = 1; private drop = 0; private on = 0; private fresh = true; private px = 0; private pz = 0; /** Steps taken without walking. */ taken = 0; /** How this person likes to stand: each foot a little different. */ readonly habit = [0, 1].map(i => ({ x: Math.random() * 0.03 - 0.008, z: (i ? -1 : 1) * (Math.random() * 0.1 - 0.04), yaw: Math.random() * 0.2 - 0.06 }));
  constructor(bones: Map<string, THREE.Bone>, private pelvis: THREE.Bone) {
    const top = pelvis.parent!; top.updateWorldMatrix(true, true); top.matrixWorld.decompose(A, this.top, B); this.s = B.y || 1; this.topI.copy(this.top).invert(); for (const [n, s] of [['_l', 1], ['_r', -1]] as const) { const [t, c, f, b] = ['thigh', 'calf', 'foot', 'ball'].map(q => bones.get(q + n)); if (!t || !c || !f || !b) continue; const y = f.getWorldPosition(V()), z = b.getWorldPosition(V()); this.legs.push(new Leg(s, t, c, f, y.y, z.z - y.z, f.getWorldQuaternion(Q()))); }
  }
  get ready() { return this.legs.length === 2; }
  /** Put somewhere new. */
  lose() { this.fresh = true; }
  /**
   * After hips and back have their pose. `want` is how much this is somebody on their feet (0 while jumping, sitting or lying), `walk` how much they are walking, `phase` how far each foot is through its cycle (0 when it comes down) and `duty` the share of it that it stands.
   * `slip` is how far the way they go is turned from the way the hips face. Returns nothing; the bones are changed and noted in `saved`.
   */
  apply(saved: Saved, root: THREE.Object3D, dt: number, want: number, /** In the air: the feet only keep out of the ground. */ free: boolean, moving: boolean, phase: readonly number[], duty: number, slip: number, back: boolean, calm: number) {
    if (!this.ready) return; const P = this.pelvis, s = this.s, yaw = root.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw), W = root.scale.x, X = root.position.x, Z = root.position.z; this.on += (want - this.on) * Math.min(1, dt * (want > this.on ? 9 : 16)); if (want > 0.99 && this.on > 0.98) this.on = 1;
    if (Math.hypot(X - this.px, Z - this.pz) > 1.2) this.fresh = true; this.px = X; this.pz = Z; if (this.on < 0.02) { this.fresh = true; if (!free) { this.drop *= Math.exp(-dt * 8); return; } }
    pp.copy(P.position).multiplyScalar(s).applyQuaternion(this.top); qp.copy(this.top).multiply(P.quaternion);
    for (const l of this.legs) {
      l.hip.copy(l.thigh.position).multiplyScalar(s).applyQuaternion(qp).add(pp); l.qThigh.copy(qp).multiply(l.thigh.quaternion); l.knee.copy(l.calf.position).multiplyScalar(s).applyQuaternion(l.qThigh).add(l.hip); l.qCalf.copy(l.qThigh).multiply(l.calf.quaternion); l.ankle.copy(l.foot.position).multiplyScalar(s).applyQuaternion(l.qCalf).add(l.knee); l.qFoot.copy(l.qCalf).multiply(l.foot.quaternion);
      /* how the foot is turned from standing flat */ R.copy(l.qFoot).multiply(l.turn); A.copy(l.heel).applyQuaternion(R); B.copy(l.ball).applyQuaternion(R); l.by = Math.atan2(B.x - A.x, B.z - A.z); /* the foot turns about whichever end is lower */ const low = A.y < B.y ? A : B, r = low === A ? l.heel.z : l.ball.z; C.copy(l.ankle); if (slip && moving) { /* the path of the foot points the way they go */ const c = Math.cos(slip), q = Math.sin(slip), mx = l.hip.x, mz = pp.z, x = C.x - mx, z = C.z - mz; C.x = mx + x * c + z * q; C.z = mz + z * c - x * q; }
      /* never into the ground */ const i = l.s > 0 ? 0 : 1, h = this.habit[i]; l.own = 0; if (!moving && calm) { const f = Math.min(1, s) * calm; C.x += l.s * h.x * f; C.z += h.z * f; l.own = l.s * h.yaw * calm; } const f = (phase[i] - duty) / (1 - duty); /* a foot that swings clears the ground */ l.goal.copy(C); l.goal.y = !free && (moving ? f < 0 : !l.step) ? -low.y : Math.max(C.y + l.tall - this.flat, -low.y + (moving && !free ? 0.02 * s * Math.sin(Math.PI * Math.max(0, Math.min(1, f))) : 0)); l.floor = -low.y; l.bx = C.x + low.x - Math.sin(l.by) * r; l.bz = C.z + low.z - Math.cos(l.by) * r; l.by += l.own; 
    }
    const far = 0.3 * s, sole = (l: Leg) => { A.set(X + (l.bx * cs + l.bz * sn) * W, 0, Z + (l.bz * cs - l.bx * sn) * W); return A; };
    if (this.fresh) { this.fresh = this.on < 0.02; for (const l of this.legs) { sole(l); l.x = A.x; l.z = A.z; l.yaw = wrap(yaw + l.by); l.ox = l.oz = l.oy = l.lx = l.lz = l.ly = 0; l.step = 0; l.down = true; } }
    if (free) { for (const l of this.legs) l.high = 0; } else if (moving) this.legs.forEach((l, i) => {
      sole(l); const u = phase[i]; l.high = 0; if (u < duty) { if (!l.down) { /* it comes down here */ l.down = true; l.x = A.x + l.ox; l.z = A.z + l.oz; l.yaw = wrap(yaw + l.by + l.oy); } l.step = 0; l.ox = l.x - A.x; l.oz = l.z - A.z; l.oy = wrap(l.yaw - yaw - l.by); const d = Math.hypot(l.ox, l.oz); if (d > far) { const k = far / d; l.ox *= k; l.oz *= k; } l.oy = clamp(l.oy, 0.7); l.x = A.x + l.ox; l.z = A.z + l.oz; l.lx = l.ox; l.lz = l.oz; l.ly = l.oy; }
      else { /* in the air it finds its way back to where the clip has it, until it lands */ if (l.step > 0) { l.lx = l.ox; l.lz = l.oz; l.ly = l.oy; l.step = 0; } l.down = false; const k = (u - duty) / (1 - duty), q = 1 - ease(Math.min(1, Math.max(0, back ? 1 - k : k) * 1.15)); l.ox = l.lx * q; l.oz = l.lz * q; l.oy = l.ly * q; l.x = A.x + l.ox; l.z = A.z + l.oz; l.yaw = wrap(yaw + l.by + l.oy); }
    });
    else this.stand(dt, yaw, sole);
    // hips come down when a standing leg would have to be longer than it is
    let low = 0; for (const l of this.legs) { /* back into the axes of the body */ const ox = (l.ox * cs - l.oz * sn) / W, oz = (l.oz * cs + l.ox * sn) / W; /* a foot that points elsewhere has its ankle elsewhere too */ const y = l.oy + l.own, c = Math.cos(y), q = Math.sin(y), ax = l.goal.x - l.bx, az = l.goal.z - l.bz; l.goal.x = l.bx + ax * c + az * q + ox; l.goal.z = l.bz + az * c - ax * q + oz; l.goal.y += l.high; if (!free) { l.goal.lerpVectors(l.ankle, l.goal, this.on); l.goal.y = Math.max(l.goal.y, l.floor); } const a = l.hip.distanceTo(l.knee), b = l.knee.distanceTo(l.ankle), m = (a + b) * 0.997, h = Math.hypot(l.hip.x - l.goal.x, l.hip.z - l.goal.z); if (free || (moving && phase[l.s > 0 ? 0 : 1] > duty)) continue; const top = l.goal.y + Math.sqrt(Math.max(0.01, m * m - h * h)); low = Math.max(low, l.hip.y - top); }
    low = Math.min(low, 0.16 * s); this.drop += (low - this.drop) * Math.min(1, dt * (low > this.drop ? 24 : 9)); if (this.drop > 0.0005) { saved.push([P, P.quaternion.clone(), P.position.clone()]); P.position.addScaledVector(A.copy(UP).applyQuaternion(this.topI), -this.drop / s); }
    for (const l of this.legs) { l.hip.y -= this.drop; l.knee.y -= this.drop; l.ankle.y -= this.drop; this.bend(l, saved); }
  }
  /** Height of an ankle in the clips, when the foot is flat, at this body's size. */ get flat() { return 0.087 * this.s; }
  /** Without walking: whichever foot is further from where it should be goes there, one at a time. */
  private stand(dt: number, yaw: number, sole: (l: Leg) => THREE.Vector3) {
    let worst: Leg | null = null, most = 0, busy = false; for (const l of this.legs) { sole(l); if (!l.down && !l.step) { /* was in the air when they stopped */ l.step = 0.35; l.fx = l.x; l.fz = l.z; l.fy = l.yaw; l.time = 0.3; l.high = Math.max(0, l.ankle.y - l.tall) * 0.5; l.down = true; } const want = wrap(yaw + l.by);
      if (l.step) { busy = true; l.step = Math.min(1, l.step + dt / l.time); const k = ease(l.step); l.x = l.fx + (A.x - l.fx) * k; l.z = l.fz + (A.z - l.fz) * k; l.yaw = l.fy + wrap(want - l.fy) * k; l.high = Math.sin(Math.PI * l.step) * (0.035 + Math.min(0.07, Math.hypot(A.x - l.fx, A.z - l.fz) * 0.22)) * this.s; if (l.step >= 1) { l.step = 0; l.high = 0; this.taken++; } }
      const d = Math.hypot(l.x - A.x, l.z - A.z) + Math.abs(wrap(l.yaw - want)) * 0.16; if (!l.step && d > most) { most = d; worst = l; } l.ox = l.x - A.x; l.oz = l.z - A.z; l.oy = wrap(l.yaw - want); l.lx = l.ox; l.lz = l.oz; l.ly = l.oy; }
    if (worst && !busy && most > 0.055 * this.s) { worst.step = 0.001; worst.fx = worst.x; worst.fz = worst.z; worst.fy = worst.yaw; worst.time = most > 0.3 ? 0.22 : 0.3; }
  }
  /** Two bones reach for the ankle's place; the foot keeps its own tilt. */
  private bend(l: Leg, saved: Saved) {
    const a = l.hip.distanceTo(l.knee), b = l.knee.distanceTo(l.ankle); D.subVectors(l.goal, l.hip); const d = Math.max(Math.abs(a - b) + 0.02, Math.min(D.length(), (a + b) * 0.9985)); D.normalize(); const twist = (l.oy + l.own) * this.on; if (l.goal.distanceToSquared(l.ankle) < 1e-7 && Math.abs(twist) < 0.001) return;
    saved.push([l.thigh, l.thigh.quaternion.clone(), l.thigh.position.clone()], [l.calf, l.calf.quaternion.clone(), l.calf.position.clone()], [l.foot, l.foot.quaternion.clone(), l.foot.position.clone()]);
    /* the knee's hinge, to the left */ A.subVectors(l.knee, l.hip).normalize(); B.subVectors(l.ankle, l.knee).normalize(); H.crossVectors(B, A); C.set(1, 0, 0).applyQuaternion(qp); if (H.length() < 0.03 || H.dot(C) < 0) H.copy(C).addScaledVector(A, -C.dot(A)); H.normalize();
    const was = Math.acos(Math.max(-1, Math.min(1, A.dot(B)))), now = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b)))); /* bend the knee */ R.setFromAxisAngle(H, now - was); B.applyQuaternion(R); l.qCalf.premultiply(R); /* then swing the whole leg until the ankle is there */ C.copy(A).multiplyScalar(a).addScaledVector(B, b).normalize(); S.setFromUnitVectors(C, D); if (twist) S.premultiply(T.setFromAxisAngle(D, -twist * 0.55)); l.qThigh.premultiply(S); l.qCalf.premultiply(S); if (twist) l.qFoot.premultiply(T.setFromAxisAngle(UP, twist));
    l.thigh.quaternion.copy(T.copy(qp).invert().multiply(l.qThigh)); l.calf.quaternion.copy(T.copy(l.qThigh).invert().multiply(l.qCalf)); l.foot.quaternion.copy(T.copy(l.qCalf).invert().multiply(l.qFoot));
  }
}
