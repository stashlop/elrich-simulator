import { ANIM, BTN, DT, SPEED } from '../../../shared/constants';
import { stepPlayer } from '../../../shared/physics';
import type { SelfState } from '../../../shared/types';
import type { Match } from './Match';

export const standing = (x: number, z: number, y = 0, yaw = 0): SelfState => ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: false, hidden: -1, ride: 0, bike: -1, back: false, fuel: 0, anim: 0, down: 0 });

/** Somebody the server moves: Elrich and the anomaly. They walk by the same physics as the players and never through walls. */
export class Body {
  readonly st: SelfState; private field: Float32Array | null = null; private tx = 0; private tz = 0; private next = 0; private stuck = 0; private side = 1;
  /** How much deep water slows them, compared with a person. */ firm = 1;
  constructor(private m: Match, x: number, z: number) { this.st = standing(x, z); }
  place(x: number, z: number) { const s = this.st; s.x = x; s.z = z; s.y = 0; s.vx = s.vy = s.vz = 0; s.ground = true; this.field = null; this.stuck = 0; }
  /** One step towards a place at this speed (m/s). False when there is no way there within `max` metres. */
  go(x: number, z: number, speed: number, max = 120): boolean {
    const { m, st: s } = this, d = Math.hypot(x - s.x, z - s.z); let to = { x, z }, ok = true;
    if (d > 16 || !m.nav.direct(s.x, s.z, x, z)) {
      if (!this.field || ((Math.hypot(this.tx - x, this.tz - z) > 2.5 || this.stuck > 60) && m.t > this.next)) { this.field = m.nav.field(x, z, max); this.tx = x; this.tz = z; this.next = m.t + 0.8; }
      // the last steps, past the end of the path, are straight ahead
      const left = m.nav.distAt(this.field, s.x, s.z); if (left > 1e8) ok = false; else if (left > 0.8 || d > 5) to = m.nav.steer(this.field, s.x, s.z);
    }
    if (!ok) { this.still(); return false; }
    let yaw = Math.atan2(to.x - s.x, to.z - s.z), b: number = BTN.fwd; if (this.stuck > 12) { yaw += this.side * 1.3; if (this.stuck % 24 === 13) { b |= BTN.jump; this.side *= -1; } }
    const px = s.x, pz = s.z; s.stamina = 100; s.speedMul = speed / SPEED.friendJog; stepPlayer(s, b, yaw, DT, m.world, 'tracker', m.wade(s) * this.firm); this.stuck = Math.hypot(s.x - px, s.z - pz) < speed * DT * 0.3 ? this.stuck + 1 : Math.max(0, this.stuck - 2); return true;
  }
  still(yaw?: number) { stepPlayer(this.st, 0, 0, DT, this.m.world, 'tracker'); if (yaw !== undefined) this.st.yaw = yaw; }
  look(x: number, z: number) { this.still(Math.atan2(x - this.st.x, z - this.st.z)); }
  get anim() { const v = Math.hypot(this.st.vx, this.st.vz); return this.st.hidden >= 0 ? ANIM.hide : !this.st.ground ? ANIM.jump : v < 0.4 ? ANIM.idle : v < 2.3 ? ANIM.walk : v < 5.4 ? ANIM.jog : ANIM.sprint; }
}
