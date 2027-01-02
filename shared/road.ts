// Cars at night mind the people on the road: they brake, steer around them and honk. Where a car would be without all that is a pure function of time
// (see ambient.ts), so the server only has to tell how far each one has fallen behind and how far to the side it is. That is nothing at all for most of them.
import { type Ambient, type Vehicle, VEH_LEN } from './ambient';
import type { Snapshot } from './types';
import { CROSS, PROP_BOX } from './world';

/** `lag`: metres behind its plan. `side`: metres beside its lane. `v` and `w`: how fast it drives and slides over. */
export interface Detour { lag: number; side: number; v: number; w: number }
export type Detours = Map<number, Detour>;
/** Somebody, or a parked motorbike, as a circle on the ground. */
export interface Hurdle { x: number; z: number; r: number }

const body = new Map<string, [number, number, number]>();
/** Half the length and half the width of a vehicle, and its height. */
export function sizeOf(kind: string): [number, number, number] { let b = body.get(kind); if (!b) { const p = PROP_BOX[kind.replace('_star', '')] ?? [4, 1.8, 1.5]; body.set(kind, b = [(VEH_LEN[kind] ?? p[0]) / 2, p[1] / 2, p[2]]); } return b; }
const ROOM = 0.45, SWAY = 2.6, BRAKE = 9, PULL = 3.5;

export class Road {
  readonly off: Detours = new Map(); readonly list: Vehicle[] = []; private d: Detour = { lag: 0, side: 0, v: 0, w: 0 };
  constructor(private amb: Ambient) {}
  /** One step. Cars that nobody is near keep to their plan. */
  step(t: number, dt: number, who: Hurdle[]) {
    const all = this.amb.vehiclesNear(t, 600, 0, 1e4, true, this.list, this.off); for (const c of all) {
      const near = who.some(p => Math.abs(p.x - c.x) < 150 && Math.abs(p.z - c.z) < 150); if (!near) { this.off.delete(c.id); continue; }
      const known = this.off.get(c.id), d = known ?? Object.assign(this.d, { lag: 0, side: 0, v: c.plan, w: 0 }), [hl, hw] = sizeOf(c.kind), alongX = Math.abs(Math.sin(c.yaw)) > 0.7, dir = Math.sign(alongX ? Math.sin(c.yaw) : Math.cos(c.yaw)), at = (o: { x: number; z: number }) => ((alongX ? o.x : o.z) - (alongX ? c.x : c.z)) * dir, over = (o: { x: number; z: number }) => alongX ? o.z : o.x, l = over(c), lane = l - d.side;
      const mid = alongX ? 0 : CROSS.reduce((a, q) => Math.abs(q - c.x) < Math.abs(a - c.x) ? q : a), lo = alongX ? (lane < 0 ? -7.9 + hw : 0.6 + hw) : mid - 3.7 + hw, hi = alongX ? (lane < 0 ? -0.6 - hw : 7.9 - hw) : mid + 3.7 - hw, look = d.v * 2.4 + 5 + hl;
      // what stands in front of it or beside it: how far ahead, how far over, and how much room it needs
      const B: [number, number, number][] = []; for (const p of who) { const a = at(p); if (a > -hl - p.r - 0.3 && a < look) B.push([a - hl - p.r, over(p), hw + p.r + ROOM]); } if (!B.length && !known) continue;
      for (const o of all) if (o !== c) { const a = at(o), [ol, ow] = sizeOf(o.kind), same = Math.abs(o.yaw - c.yaw) < 0.8; if (Math.abs(over(o) - l) < 8 && a > -hl - ol - 1 && a < (same ? hl + ol + 5 : look * 2)) B.push([a - hl - ol, over(o), hw + ow + 0.3]); }
      const free = (q: number) => B.every(b => Math.abs(b[1] - q) >= b[2]); let want = NaN, best = 99; if (!B.length || free(lane)) want = lane; else for (let k = 0; k <= (hi - lo) / 0.25; k++) { const q = lo + k * 0.25, cost = Math.abs(q - lane) + 0.5 * Math.abs(q - l); if (cost < best && free(q)) { best = cost; want = q; } }
      let gap = 1e3; for (const b of B) if (b[0] > -0.5 && Math.abs(b[1] - l) < b[2] - 0.15) gap = Math.min(gap, b[0]);
      const go = d.lag > 0.3 ? c.plan * 1.22 : c.plan, v = gap > 900 ? go : Number.isNaN(want) ? Math.sqrt(2 * 6 * Math.max(0, gap - 1.2)) : Math.max(1.6, Math.min(go, gap / (Math.abs(want - l) / SWAY + 0.25))); d.v += Math.max(-BRAKE * dt, Math.min(PULL * dt, Math.min(go, v) - d.v));
      const w = Number.isNaN(want) ? 0 : Math.max(-SWAY, Math.min(SWAY, (want - l) * 2.2)) * Math.min(1, d.v / 2.5); d.w += Math.max(-9 * dt, Math.min(9 * dt, w - d.w)); d.side += d.w * dt; d.lag = Math.max(0, d.lag + (c.plan - d.v) * dt); if (!d.lag && d.v > c.plan) d.v = c.plan;
      if (!d.lag && Math.abs(d.side) < 0.02 && want === lane && Math.abs(d.w) < 0.05) { this.off.delete(c.id); continue; } if (!known && (d.v < c.plan || d.w)) this.off.set(c.id, { ...d });
    }
    // a car stands where its detour has taken it by now
    if (this.off.size) this.amb.vehiclesNear(t, 600, 0, 1e4, true, this.list, this.off);
  }
  /** Whoever is off its plan close to this place, as the players are told. */
  near(x: number, z: number, r = 75): Snapshot['cars'] { if (!this.off.size) return; const q = (v: number) => Math.round(v * 100) / 100, out: NonNullable<Snapshot['cars']> = []; for (const c of this.list) { const d = this.off.get(c.id); if (d && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) out.push([c.id, q(d.lag), q(d.side), q(d.v), q(d.w)]); } return out.length ? out : undefined; }
}

/** Nobody stands inside a car: whoever touches one is stopped by it, and whoever it drives into is shoved aside. Returns the car that did. */
export function bump(s: { x: number; y: number; z: number; vx: number; vz: number }, cars: readonly Vehicle[], dt: number, R = 0.3): Vehicle | null {
  let hit: Vehicle | null = null; for (const c of cars) {
    if (Math.abs(c.x - s.x) > 7 || Math.abs(c.z - s.z) > 7) continue; const [hl, hw, h] = sizeOf(c.kind); if (s.y > h - 0.3) continue;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = s.x - c.x, dz = s.z - c.z, a = dx * fx + dz * fz, o = dx * fz - dz * fx, pa = hl + R - Math.abs(a), po = hw + R - Math.abs(o); if (pa <= 0 || po <= 0) continue; hit = c; const va = s.vx * fx + s.vz * fz, vo = s.vx * fz - s.vz * fx, sa = Math.sign(a) || 1, so = Math.sign(o) || 1; let na = a, no = o, ua = va, uo = vo;
    if (po < pa) { no = so * (hw + R); if (vo * so < 0) uo = 0; } else { na = sa * (hl + R); if ((va - c.v) * sa < 0) ua = c.v; no = o + so * Math.min(po, 3 * dt); }
    s.x = c.x + na * fx + no * fz; s.z = c.z + na * fz - no * fx; s.vx = ua * fx + uo * fz; s.vz = ua * fz - uo * fx;
  } return hit;
}
