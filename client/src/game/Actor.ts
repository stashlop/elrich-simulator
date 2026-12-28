import * as THREE from 'three';
import { ANIM } from '../../../shared/constants';
import type { EntityState } from '../../../shared/types';
import { Avatar } from '../characters/Avatar';
import { npcLook } from '../characters/looks';
import type { Stage } from './Stage';
import type { Engine } from './Engine';

type Sample = EntityState & { t: number };
const TIP = new THREE.Vector3();
/** Hands are busy: the torch is put away. */
const AWAY = new Set<number>([ANIM.hide, ANIM.sitting, ANIM.caught, ANIM.celebrate, ANIM.stumble]);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** An avatar in the world plus its snapshot buffer, footsteps and the auto-rickshaw it may be riding. */
export class Actor {
  private buf: Sample[] = []; readonly pos = new THREE.Vector3(); yaw = 0; anim = 0; speed = 0; visible = false; spotted = false; bubble?: string; torch = false; aim: { yaw: number; pitch: number } | null = null; lit = false; private walked = 0; private foot = 0; private auto: THREE.Group | null = null; private alive = true; private usual: Avatar | null = null; private worn = 0;
  constructor(private s: Stage, readonly id: string, public av: Avatar) { av.root.visible = false; s.engine.scene.add(av.root); }
  push(t: number, e: EntityState) { const last = this.buf[this.buf.length - 1]; if (last && (t - last.t > 0.6 || Math.hypot(last.x - e.x, last.z - e.z) > 9)) this.buf = []; this.buf.push({ ...e, t }); if (this.buf.length > 24) this.buf.shift(); }
  /** Remote players are drawn slightly in the past, always between two received snapshots. `newest` is the time of the last snapshot of all: somebody missing from it is gone, but when nothing arrives everyone just waits where they are. */
  sample(t: number, dt: number, newest: number) {
    const b = this.buf, last = b[b.length - 1]; if (!last || t - last.t > (last.t < newest ? 0.4 : 2.5)) { this.hide(); return; } let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const q = b[i], p = b[Math.max(0, i - 1)], k = q.t > p.t ? Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t))) : 1; const x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k, z = p.z + (q.z - p.z) * k; const v = q.t > p.t ? Math.hypot(q.x - p.x, q.z - p.z) / (q.t - p.t) : 0; this.spotted = !!last.spotted; this.bubble = last.bubble; this.torch = !!last.torch; this.wear(last.guise ?? 0); if (t < b[0].t - 0.3) { this.hide(); return; } this.place(x, y, z, p.yaw + wrap(q.yaw - p.yaw) * k, q.anim, v, dt);
  }
  /** Skips drawing someone the player cannot see. Their torch still lights whatever is in view. */
  cull() { const r = this.av.root, p = r.position; if (r.visible && !this.s.city.sight.spot(p.x, p.z, 1, p.y - 0.4, p.y + 2.2)) r.visible = false; if (this.auto?.visible && !this.s.city.sight.spot(this.pos.x, this.pos.z, 2, this.pos.y, this.pos.y + 2)) this.auto.visible = false; }
  /** Puts on a stranger's clothes, or the usual ones again for 0. */
  wear(n: number) { if (n === this.worn) return; this.worn = n; const old = this.av; if (this.usual) { this.av = this.usual; this.usual = null; old.dispose(); } if (n) { const l = npcLook(n, false); this.usual = this.av; this.usual.root.visible = false; this.av = new Avatar(this.s.assets, l.look, { face: l.face }); this.s.engine.scene.add(this.av.root); } this.av.root.visible = false; }
  /** Gone at once, instead of fading out with the last snapshots. */
  drop() { this.buf = []; this.hide(); }
  /** The player's own torch. Right up against a wall the light starts at the eyes instead of inside the wall, and eyes adjust to the glare. */
  shine(e: Engine) {
    const w = this.s.world, c = e.camera.position, p = TIP.copy(this.av.tip), d = this.av.beam, R = 4; p.lerp(c, 1 - Math.max(0, Math.min(1, w.raycast(c.x, c.y, c.z, p.x + (p.x - c.x) * 0.3, p.y + (p.y - c.y) * 0.3, p.z + (p.z - c.z) * 0.3) * 1.3 - 0.3)));
    const far = w.raycast(p.x, p.y, p.z, p.x + d.x * R, p.y + d.y * R, p.z + d.z * R) * R, g = d.y < -0.05 ? (p.y - this.pos.y) / -d.y : R, k = Math.max(0.12, Math.min(1, Math.min(far, g) / 3.2)); this.dim += (k - this.dim) * 0.15; e.torch(0, p, d, this.dim, far > 1);
  }
  private dim = 1;
  hide() { this.lit = this.visible = this.av.root.visible = false; if (this.auto) this.auto.visible = false; this.bubble = undefined; }
  place(x: number, y: number, z: number, yaw: number, anim: number, speed: number, dt: number, show = true) {
    if (!this.alive) return; const fresh = !this.visible; this.visible = true; const d = fresh ? 0 : Math.hypot(x - this.pos.x, z - this.pos.z); this.pos.set(x, y, z); this.yaw = fresh ? yaw : this.yaw + wrap(yaw - this.yaw) * Math.min(1, dt * 14); this.anim = anim; this.speed += (speed - this.speed) * Math.min(1, dt * 12); const r = this.av.root; r.visible = show; r.position.copy(this.pos); r.rotation.y = this.yaw;
    const ride = anim === ANIM.ride; if (ride) { this.rideAuto(); this.auto!.position.copy(this.pos); this.auto!.rotation.y = this.yaw - Math.PI / 2; r.position.x -= Math.sin(this.yaw) * 0.82; r.position.z -= Math.cos(this.yaw) * 0.82; r.position.y += 0.36; } if (this.auto) this.auto.visible = ride;
    if (this.torch && anim === ANIM.folded) anim = ANIM.idle; this.lit = this.torch && show && !ride && !AWAY.has(anim); this.av.torch = this.lit ? this.aim ? { yaw: wrap(this.aim.yaw - this.yaw), pitch: this.aim.pitch } : { yaw: 0, pitch: 0.08 } : null; this.av.play(anim, this.speed); this.av.update(dt); if (show && !ride && y < 3) { this.walked += d; const L = speed > 5 ? 1.75 : speed > 2.4 ? 1.25 : 0.74; if (this.walked > L) { this.walked = 0; this.foot = (this.foot + 1 + (Math.random() * 2 | 0)) % 6; const soft = anim === ANIM.crouchWalk; this.s.audio.play((this.s.engine.time === 'monsoon' ? 'wet' : this.s.offRoad(x, z) ? 'grit' : 'step') + this.foot, { at: { x, y, z }, ref: speed > 5 ? 5 : 3, gain: soft ? 0.08 : speed > 5 ? 0.6 : 0.3, rate: 0.92 + Math.random() * 0.16 }); } }
  }
  private rideAuto() { if (this.auto) return; const g = this.auto = new THREE.Group(); for (const p of this.s.traffic.partsOf('auto')) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; g.add(m); } this.s.engine.scene.add(g); }
  dispose() { this.alive = false; this.usual?.dispose(); this.av.dispose(); this.auto?.removeFromParent(); }
}
