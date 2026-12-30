import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import type { EntityState } from '../../../shared/types';
import { Avatar } from '../characters/Avatar';
import type { Stage } from './Stage';
import type { Engine } from './Engine';
import type { Loop } from '../audio/AudioEngine';

type Sample = EntityState & { t: number };
const TIP = new THREE.Vector3(), HIP = new THREE.Vector3();
/** Eyes, and cameras, adjust to somebody who stands close in the light: how much of it is left at this distance. */
const near = (d: number) => Math.max(0.13, Math.min(1, (d / 7) ** 1.25));
/** Hands are busy: the torch is put away. */
const AWAY = new Set<number>([ANIM.hide, ANIM.sitting, ANIM.caught, ANIM.celebrate, ANIM.stumble, ANIM.down]);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** An avatar in the world plus its snapshot buffer, footsteps and the auto-rickshaw it may be riding. */
export class Actor {
  private buf: Sample[] = []; readonly pos = new THREE.Vector3(); yaw = 0; anim = 0; speed = 0; visible = false; spotted = false; bubble?: string; /** Knocked down: seconds left. */ down = 0; rage = false; torch = false; aim: { yaw: number; pitch: number } | null = null; lit = false; /** Leaning into a bend on a motorbike. */ lean = 0; /** Whose motorbike they sit on, behind them. */ host: Actor | null = null; private motor: Loop | null = null; private walked = 0; private foot = 0; private auto: THREE.Group | null = null; private alive = true;
  constructor(private s: Stage, readonly id: string, public av: Avatar) { av.root.visible = false; s.engine.scene.add(av.root); }
  push(t: number, e: EntityState) { const last = this.buf[this.buf.length - 1]; if (last && (t - last.t > 0.6 || Math.hypot(last.x - e.x, last.z - e.z) > 9)) this.buf = []; this.buf.push({ ...e, t }); if (this.buf.length > 24) this.buf.shift(); }
  /** The id of the rider they sit behind. */
  get on() { return this.buf[this.buf.length - 1]?.on; }
  /** Remote players are drawn slightly in the past, always between two received snapshots. `newest` is the time of the last snapshot of all: somebody missing from it is gone, but when nothing arrives everyone just waits where they are. */
  sample(t: number, dt: number, newest: number, host: Actor | null = null) {
    const b = this.buf, last = b[b.length - 1]; if (!last || t - last.t > (last.t < newest ? 0.4 : 2.5)) { this.hide(); return; } let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const q = b[i], p = b[Math.max(0, i - 1)], k = q.t > p.t ? Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t))) : 1; const x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k, z = p.z + (q.z - p.z) * k; const v = q.t > p.t ? Math.hypot(q.x - p.x, q.z - p.z) / (q.t - p.t) : 0; this.spotted = !!last.spotted; this.bubble = last.bubble; this.torch = !!last.torch; this.down = last.down ?? 0; this.rage = !!last.rage; if (t < b[0].t - 0.3) { this.hide(); return; } this.host = host?.visible ? host : null; if (this.host) { const h = this.host; this.place(h.pos.x, h.pos.y, h.pos.z, h.yaw, ANIM.pillion, h.speed, dt); return; } this.place(x, y, z, p.yaw + wrap(q.yaw - p.yaw) * k, q.anim, v, dt);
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
    if (!this.alive) return; const fresh = !this.visible; this.visible = true; const d = fresh ? 0 : Math.hypot(x - this.pos.x, z - this.pos.z), was = this.yaw; this.pos.set(x, y, z); this.yaw = fresh ? yaw : this.yaw + wrap(yaw - this.yaw) * Math.min(1, dt * 14); const landed = this.anim === ANIM.jump && anim !== ANIM.jump && !fresh && y < 3; this.anim = anim; this.speed += (speed - this.speed) * Math.min(1, dt * 12); const r = this.av.root; r.visible = show; r.position.copy(this.pos); r.rotation.y = this.yaw;
    const ride = anim === ANIM.ride; if (ride) { this.rideAuto(); this.auto!.position.copy(this.pos); this.auto!.rotation.y = this.yaw - Math.PI / 2; r.position.x -= Math.sin(this.yaw) * 0.82; r.position.z -= Math.cos(this.yaw) * 0.82; r.position.y += 0.36; } if (this.auto) this.auto.visible = ride;
    const bike = anim === ANIM.bike, back = anim === ANIM.pillion; if (back && this.host) { this.lean = this.host.lean; this.yaw = this.host.yaw; r.rotation.y = this.yaw; } else if (bike) { const w = fresh || !dt ? 0 : wrap(this.yaw - was) / dt; this.lean += (Math.max(-0.5, Math.min(0.5, -w * this.speed * 0.045)) - this.lean) * Math.min(1, dt * 7); } else this.lean = 0; this.engine(bike); r.rotation.z = this.lean;
    if (this.torch && anim === ANIM.folded) anim = ANIM.idle; this.lit = this.torch && show && !ride && !AWAY.has(anim); this.av.torch = this.lit && !bike ? this.aim ? { yaw: wrap(this.aim.yaw - this.yaw), pitch: this.aim.pitch } : { yaw: 0, pitch: 0.08 } : null; this.av.play(anim, this.speed); this.av.update(dt); if (bike || back) this.sit(back); if (show && !ride && !bike && !back && y < 3) { this.walked += d; const L = speed > 5 ? 1.75 : speed > 2.4 ? 1.25 : 0.74; if (this.walked > L || landed) { this.walked = 0; this.foot = (this.foot + 1 + (Math.random() * 2 | 0)) % 6; const soft = anim === ANIM.crouchWalk, deep = this.s.wade(x, y, z); this.s.audio.play((this.s.engine.time === 'monsoon' ? 'wet' : this.s.offRoad(x, z) ? 'grit' : 'step') + this.foot, { at: { x, y, z }, ref: speed > 5 || deep > 0.2 ? 5 : 3, gain: (landed ? 0.75 : soft ? 0.08 : speed > 5 ? 0.6 : 0.3) * (1 + deep), rate: (this.heavy ? 0.55 : 0.92 - 0.25 * deep) + Math.random() * 0.16 }); if (this.heavy || landed) this.s.audio.play('thump', { at: { x, y, z }, ref: 6, gain: landed ? 0.22 : 0.35 }); } }
  }
  /** Hips on the saddle, whatever this body measures, and the light comes from the headlamp. */
  private sit(back: boolean) { const r = this.av.root, b = this.av.bones.get('pelvis'), f = this.av.beam; if (b) { r.updateWorldMatrix(true, true); r.worldToLocal(b.getWorldPosition(HIP)); HIP.set(-HIP.x, (back ? 0.93 : 0.86) - HIP.y, (back ? -0.6 : -0.16) - HIP.z).multiply(r.scale).applyQuaternion(r.quaternion); r.position.add(HIP); r.updateWorldMatrix(true, true); if (back) this.av.tip.add(HIP); } if (back) return; this.av.bars(this.grip(0.35), this.grip(-0.35)); f.set(Math.sin(this.yaw), -0.07, Math.cos(this.yaw)).normalize(); this.av.tip.set(this.pos.x + f.x * 0.72, this.pos.y + 0.92, this.pos.z + f.z * 0.72); }
  private grip(side: number) { return new THREE.Vector3(side, 1.07, 0.17).applyQuaternion(this.av.root.quaternion).add(this.pos); }
  private engine(on: boolean) { if (!on && !this.motor) return; this.motor ??= this.s.audio.loop('auto', true, 5); this.motor.set(this.pos.x, 0.6, this.pos.z, on ? 0.34 + Math.min(0.3, this.speed * 0.025) : 0, 0.8 + this.speed * 0.075); }
  private rideAuto() { if (this.auto) return; const g = this.auto = new THREE.Group(); for (const p of this.s.traffic.partsOf('auto')) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; g.add(m); } this.s.engine.scene.add(g); }
  dispose() { this.alive = false; this.motor?.stop(); this.av.dispose(); this.auto?.removeFromParent(); }
}
