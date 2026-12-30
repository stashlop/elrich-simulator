import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import type { EntityState } from '../../../shared/types';
import { Avatar } from '../characters/Avatar';
import type { Stage } from './Stage';
import type { Engine } from './Engine';
import type { Loop } from '../audio/AudioEngine';

type Sample = EntityState & { t: number };
const PATH = { x: 0, z: 0, v: 0 }, TIP = new THREE.Vector3(), HIP = new THREE.Vector3();
/** Eyes, and cameras, adjust to somebody who stands close in the light: how much of it is left at this distance. */
const near = (d: number) => Math.max(0.13, Math.min(1, (d / 7) ** 1.25));
/** Hands are busy: the torch is put away. */
const AWAY = new Set<number>([ANIM.hide, ANIM.sitting, ANIM.caught, ANIM.celebrate, ANIM.stumble, ANIM.down]);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** An avatar in the world plus its snapshot buffer, footsteps and the auto-rickshaw it may be riding. */
export class Actor {
  private buf: Sample[] = []; readonly pos = new THREE.Vector3(); yaw = 0; anim = 0; speed = 0; visible = false; spotted = false; bubble?: string; /** Knocked down: seconds left. */ down = 0; rage = false; torch = false; aim: { yaw: number; pitch: number } | null = null; lit = false; /** Leaning into a bend on a motorbike. */ lean = 0; /** Whose motorbike they sit on, behind them. */ host: Actor | null = null; private motor: Loop | null = null; private steps = 0; private foot = 0; private vx = 0; private vz = 0; private auto: THREE.Group | null = null; private alive = true;
  constructor(private s: Stage, readonly id: string, public av: Avatar) { av.root.visible = false; s.engine.scene.add(av.root); }
  push(t: number, e: EntityState) { const last = this.buf[this.buf.length - 1]; if (last && (t - last.t > 0.6 || Math.hypot(last.x - e.x, last.z - e.z) > 9)) this.buf = []; this.buf.push({ ...e, t }); if (this.buf.length > 24) this.buf.shift(); }
  /** The id of the rider they sit behind. */
  get on() { return this.buf[this.buf.length - 1]?.on; }
  /** Remote players are drawn slightly in the past, always between two received snapshots. `newest` is the time of the last snapshot of all: somebody missing from it is gone, but when nothing arrives everyone just waits where they are. */
  sample(t: number, dt: number, newest: number, host: Actor | null = null) {
    const b = this.buf, last = b[b.length - 1]; if (!last || t - last.t > (last.t < newest ? 0.4 : 2.5)) { this.hide(); return; } let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const q = b[i], p = b[Math.max(0, i - 1)], h = q.t - p.t, k = h > 0 ? Math.max(0, Math.min(1, (t - p.t) / h)) : 1, y = p.y + (q.y - p.y) * k, m = this.path(i, k, h, t - last.t); let { x, z } = m; const v = m.v;
    /* what a late message brings is worked in, not jumped to */ const ahead = t > last.t; if (this.guessed && !ahead && this.visible && Math.hypot(this.pos.x - x, this.pos.z - z) < 1.5) { this.slipX = this.pos.x - x; this.slipZ = this.pos.z - z; } this.guessed = ahead && v > 0.2; if (!ahead) { const f = Math.exp(-dt * 9); this.slipX *= f; this.slipZ *= f; } x += this.slipX; z += this.slipZ; this.spotted = !!last.spotted; this.bubble = last.bubble; this.torch = !!last.torch; this.down = last.down ?? 0; this.rage = !!last.rage; if (t < b[0].t - 0.3) { this.hide(); return; } this.host = host?.visible ? host : null; if (this.host) { const h = this.host; this.place(h.pos.x, h.pos.y, h.pos.z, h.yaw, ANIM.pillion, h.speed, dt); return; } this.place(x, y, z, p.yaw + wrap(q.yaw - p.yaw) * k, q.anim, v, dt);
  }
  private guessed = false; private slipX = 0; private slipZ = 0;
  /** A smooth curve through the received places instead of a straight line from one to the next, so nobody turns corners in small jerks. When the next message is late, people carry on for a moment the way they were going. */
  private path(i: number, k: number, h: number, late: number) {
    const b = this.buf, q = b[i], p = b[Math.max(0, i - 1)], X = q.x - p.x, Z = q.z - p.z, far = Math.hypot(X, Z); PATH.x = p.x + X * k; PATH.z = p.z + Z * k; PATH.v = h > 0 ? far / h : 0; if (h <= 0 || far < 0.02) return PATH; if (late > 0) { const on = Math.min(late, 0.2), d = on * (1 - on / 0.7) / h; PATH.x = q.x + X * d; PATH.z = q.z + Z * d; if (late > 0.3) PATH.v = 0; /* nothing heard for a while: they stand and wait */ return PATH; }
    const o = b[i - 2], n = b[i + 1], lim = 1.6 * far; let ax = X, az = Z, bx = X, bz = Z; /* the direction at both ends, over the time between them */ if (o) { const s = h / (q.t - o.t); ax = (q.x - o.x) * s; az = (q.z - o.z) * s; } if (n) { const s = h / (n.t - p.t); bx = (n.x - p.x) * s; bz = (n.z - p.z) * s; } const A = Math.hypot(ax, az), B = Math.hypot(bx, bz); if (A > lim) { ax *= lim / A; az *= lim / A; } if (B > lim) { bx *= lim / B; bz *= lim / B; }
    const k2 = k * k, k3 = k2 * k, h1 = k3 - 2 * k2 + k, h2 = 3 * k2 - 2 * k3, h3 = k3 - k2; PATH.x = p.x + X * h2 + ax * h1 + bx * h3; PATH.z = p.z + Z * h2 + az * h1 + bz * h3; PATH.v = (Math.min(A, lim) + (Math.min(B, lim) - Math.min(A, lim)) * k) / h; return PATH;
  }
  /** Skips drawing someone the player cannot see. Their torch still lights whatever is in view. */
  cull() { const r = this.av.root, p = r.position; if (r.visible && !this.s.city.sight.spot(p.x, p.z, 1, p.y - 0.4, p.y + 2.2)) r.visible = false; if (this.auto?.visible && !this.s.city.sight.spot(this.pos.x, this.pos.z, 2, this.pos.y, this.pos.y + 2)) this.auto.visible = false; }
  /** Gone at once, instead of fading out with the last snapshots. */
  drop() { this.buf = []; this.hide(); }
  /** The player's own torch. Right up against a wall the light starts at the eyes instead of inside the wall, and eyes adjust to the glare. */
  shine(e: Engine, boost = 1) {
    const w = this.s.world, c = e.camera.position, p = TIP.copy(this.av.tip), d = this.av.beam, R = 4; if (this.host) p.addScaledVector(d, 0.8); /* past the rider's back */ p.lerp(c, 1 - Math.max(0, Math.min(1, w.raycast(c.x, c.y, c.z, p.x + (p.x - c.x) * 0.3, p.y + (p.y - c.y) * 0.3, p.z + (p.z - c.z) * 0.3) * 1.3 - 0.3)));
    const far = w.raycast(p.x, p.y, p.z, p.x + d.x * R, p.y + d.y * R, p.z + d.z * R) * R, g = d.y < -0.05 ? (p.y - this.pos.y) / -d.y : R, k = Math.max(0.12, Math.min(1, Math.min(far, g) / 3.2)) * near(this.inBeam(p, d)); this.dim += (k - this.dim) * 0.15; e.torch(0, p, d, this.dim * boost, far > 1);
  }
  /** Metres to the closest person this torch shines at. */
  private inBeam(p: THREE.Vector3, d: THREE.Vector3) { let m = 9; for (const a of this.crowd) { if (a === this || a === this.host || !a.visible) continue; const x = a.pos.x - p.x, z = a.pos.z - p.z, l = Math.hypot(x, z), h = Math.hypot(d.x, d.z) || 1; if (l < m && (l < 0.7 || (x * d.x + z * d.z) / (l * h) > 0.86)) m = l; } for (const a of this.chrome) { if (!a || a.by) continue; const x = a.x - p.x, z = a.z - p.z, l = Math.hypot(x, z), h = Math.hypot(d.x, d.z) || 1; if (l * 1.3 < m && (x * d.x + z * d.z) / (l * h) > 0.8) m = l * 1.3; } return m; }
  /** Parked motorbikes, which glare as well. */ chrome: readonly { x: number; z: number; by: string }[] = [];
  /** Everybody who could stand in the light. */ crowd: Iterable<Actor> = [];
  /** Somebody else's torch, dimmed the same way. */
  cast(e: Engine, slot: number) { const p = this.av.tip, d = this.av.beam, k = near(this.inBeam(p, d)); this.dim += (k - this.dim) * 0.15; e.torch(slot, p, d, this.dim); }
  private dim = 1; /** Footsteps you can feel. */ heavy = false;
  hide() { this.lit = this.visible = this.av.root.visible = false; if (this.auto) this.auto.visible = false; this.motor?.set(0, 0, 0, 0); this.bubble = undefined; }
  place(x: number, y: number, z: number, yaw: number, anim: number, speed: number, dt: number, show = true) {
    if (!this.alive) return; const fresh = !this.visible, M = this.av.motion; this.visible = true; if (fresh) { M.arrive(); this.vx = this.vz = this.slipX = this.slipZ = 0; } else if (dt > 0) { const k = Math.min(1, dt * 14); this.vx += ((x - this.pos.x) / dt - this.vx) * k; this.vz += ((z - this.pos.z) / dt - this.vz) * k; } const was = this.yaw; this.pos.set(x, y, z); this.yaw = fresh ? yaw : this.yaw + wrap(yaw - this.yaw) * Math.min(1, dt * 14); const landed = this.anim === ANIM.jump && anim !== ANIM.jump && !fresh && y < 3; this.anim = anim; this.speed += (speed - this.speed) * Math.min(1, dt * 12); const r = this.av.root; r.visible = show; r.position.copy(this.pos); r.rotation.y = this.yaw;
    const ride = anim === ANIM.ride; if (ride) { this.rideAuto(); this.auto!.position.copy(this.pos); this.auto!.rotation.y = this.yaw - Math.PI / 2; r.position.x -= Math.sin(this.yaw) * 0.82; r.position.z -= Math.cos(this.yaw) * 0.82; r.position.y += 0.36; } if (this.auto) this.auto.visible = ride;
    const bike = anim === ANIM.bike, back = anim === ANIM.pillion; if (back && this.host) { this.lean = this.host.lean; this.yaw = this.host.yaw; r.rotation.y = this.yaw; } else if (bike) { const w = fresh || !dt ? 0 : wrap(this.yaw - was) / dt; this.lean += (Math.max(-0.5, Math.min(0.5, -w * this.speed * 0.045)) - this.lean) * Math.min(1, dt * 7); } else this.lean = 0; this.engine(bike); r.rotation.z = this.lean;
    if (this.torch && anim === ANIM.folded) anim = ANIM.idle; this.lit = this.torch && show && !ride && !AWAY.has(anim); this.av.torch = this.lit && !bike ? this.aim ? { yaw: wrap(this.aim.yaw - this.yaw), pitch: this.aim.pitch } : { yaw: 0, pitch: 0.08 } : null; if (this.speed > 0.3) M.heading = wrap(Math.atan2(this.vx, this.vz) - this.yaw); if (landed) M.touch(); this.av.play(anim, this.speed); this.av.update(dt); if (bike || back) this.sit(back); if (show && !ride && !bike && !back && y < 3) { /* a sound for every foot that comes down */ if (M.steps !== this.steps || landed) { this.steps = M.steps; this.foot = (this.foot + 1 + (Math.random() * 2 | 0)) % 6; const soft = anim === ANIM.crouchWalk, deep = this.s.wade(x, y, z), [on, pitch, loud] = deep > 0.02 ? ['wet', 1, 1] as const : this.s.tread(x, z); this.s.audio.play(on + this.foot, { at: { x, y, z }, ref: speed > 5 || deep > 0.2 ? 5 : 3, gain: (landed ? 0.75 : soft ? 0.08 : speed > 5 ? 0.6 : 0.3) * (1 + deep) * loud, rate: ((this.heavy ? 0.55 : 0.92 - 0.25 * deep) + Math.random() * 0.16) * pitch }); if (this.heavy || landed) this.s.audio.play('thump', { at: { x, y, z }, ref: 6, gain: landed ? 0.22 : 0.35 }); } }
  }
  /** Hips on the saddle, whatever this body measures, and the light comes from the headlamp. */
  private sit(back: boolean) { const r = this.av.root, b = this.av.bones.get('pelvis'), f = this.av.beam; if (b) { r.updateWorldMatrix(true, true); r.worldToLocal(b.getWorldPosition(HIP)); HIP.set(-HIP.x, (back ? 0.93 : 0.86) - HIP.y, (back ? -0.6 : -0.16) - HIP.z).multiply(r.scale).applyQuaternion(r.quaternion); r.position.add(HIP); r.updateWorldMatrix(true, true); if (back) this.av.tip.add(HIP); } if (back) return; this.av.bars(this.grip(0.35), this.grip(-0.35)); f.set(Math.sin(this.yaw), -0.07, Math.cos(this.yaw)).normalize(); this.av.tip.set(this.pos.x + f.x * 0.72, this.pos.y + 0.92, this.pos.z + f.z * 0.72); }
  private grip(side: number) { return new THREE.Vector3(side, 1.07, 0.17).applyQuaternion(this.av.root.quaternion).add(this.pos); }
  private engine(on: boolean) { if (!on && !this.motor) return; this.motor ??= this.s.audio.loop('auto', true, 5); this.motor.set(this.pos.x, 0.6, this.pos.z, on ? 0.34 + Math.min(0.3, this.speed * 0.025) : 0, 0.8 + this.speed * 0.075); }
  private rideAuto() { if (this.auto) return; const g = this.auto = new THREE.Group(); for (const p of this.s.traffic.partsOf('auto')) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; g.add(m); } this.s.engine.scene.add(g); }
  dispose() { this.alive = false; this.motor?.stop(); this.av.dispose(); this.auto?.removeFromParent(); }
}
