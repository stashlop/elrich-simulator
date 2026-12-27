// Street life as pure functions of match time: every client and the server agree on where each car and
// pedestrian is without a single byte of network traffic.
import { Rng } from './rng';
import { CROSS, MAIN_LANES, MAIN_X0, MAIN_X1, type World } from './world';

const CYCLE = 26, GO = 16, RAMP = 2, V = 8.2, DIST = V * (GO - RAMP);
/** Distance covered by a traffic stream after t seconds, easing to a stop at every red signal. */
export function flow(t: number, phase = 0): { s: number; v: number } {
  t += phase + CYCLE * 4; const n = Math.floor(t / CYCLE), u = t - n * CYCLE; let s: number, v: number;
  if (u < RAMP) { v = V * u / RAMP; s = V * u * u / (2 * RAMP); } else if (u < GO - RAMP) { v = V; s = V * (RAMP / 2) + V * (u - RAMP); } else if (u < GO) { const w = GO - u; v = V * w / RAMP; s = DIST - V * w * w / (2 * RAMP); } else { v = 0; s = DIST; }
  return { s: n * DIST + s, v };
}
export const mainGreen = (t: number) => { const u = (t + CYCLE * 4) % CYCLE; return u < GO - RAMP ? 'green' : u < GO ? 'amber' : 'red'; };

export interface Vehicle { x: number; z: number; yaw: number; v: number; kind: string; color: number; id: number }
const KINDS = ['auto', 'car_hatch', 'auto', 'motorcycle', 'car_sedan', 'scooter', 'auto', 'car_suv', 'truck', 'motorcycle', 'bus', 'car_taxi', 'auto', 'scooter'];
export const VEH_LEN: Record<string, number> = { auto: 2.7, car_hatch: 4, car_sedan: 4.4, car_suv: 4.5, car_taxi: 4.4, truck: 6.4, bus: 9.5, motorcycle: 2, scooter: 1.8, scooter_star: 1.8 };
/** The rider in the pink helmet: up and down the whole main road all match long, on the line between the lanes, stopping for nobody. */
const STAR = { v: 8.5, r: 4.65, a: MAIN_X0 + 8, b: MAIN_X1 - 10 };
export function star(t: number): Vehicle {
  const { v, r, a, b } = STAR, L = b - a, arc = Math.PI * r; let s = ((t + 100) * v) % (2 * (L + arc)); if (s < 0) s += 2 * (L + arc); const o = { v, kind: 'scooter_star', color: 0, id: 2000 };
  if (s < L) return { ...o, x: a + s, z: -r, yaw: Math.PI / 2 }; s -= L; if (s < arc) { const q = s / r; return { ...o, x: b + Math.sin(q) * r, z: -Math.cos(q) * r, yaw: Math.PI / 2 - q }; } s -= arc;
  if (s < L) return { ...o, x: b - s, z: r, yaw: -Math.PI / 2 }; const q = (s - L) / r; return { ...o, x: a - Math.sin(q) * r, z: Math.cos(q) * r, yaw: -Math.PI / 2 - q };
}
interface Slot { lane: number; s0: number; kind: string; color: number }

export class Ambient {
  main: Slot[] = []; cross: { road: number; dir: number; s0: number; kind: string; color: number }[] = [];
  npcs: Npc[] = []; private late: Npc[] | null = null;
  /** Who is out. After midnight only a few people are, but every Elrich lookalike stays: they are part of the game. */
  people(night: boolean): Npc[] { return night ? this.late ??= this.npcs.filter(n => n.twin || n.id % (n.loop >= 0 ? 6 : 7) === 0) : this.npcs; }
  private L = MAIN_X1 - MAIN_X0;
  constructor(public world: World, seed = 77) {
    const r = new Rng(seed);
    MAIN_LANES.forEach((_, lane) => { let s = r.range(0, 20); while (s < this.L - 16) { let kind = r.pick(KINDS); if (lane % 2 === 0 && kind === 'auto' && r.chance(0.4)) kind = 'car_sedan'; this.main.push({ lane, s0: s, kind, color: r.int(0, 7) }); s += r.range(17, 46); } });
    CROSS.forEach((_, road) => { for (const dir of [1, -1]) if (r.chance(0.8)) this.cross.push({ road, dir, s0: r.range(0, 300), kind: r.pick(['auto', 'scooter', 'motorcycle', 'car_hatch', 'auto']), color: r.int(0, 7) }); });
    // walkers on the sidewalk loops, one in fourteen of them dressed suspiciously like Elrich
    world.loops.forEach((l, li) => { const n = Math.abs((l.z0 + l.z1) / 2) < 60 ? 5 : 3, P = 2 * (l.x1 - l.x0 + l.z1 - l.z0); for (let i = 0; i < n; i++) this.npcs.push({ id: this.npcs.length, loop: li, s0: r.range(0, P), dir: r.pick([1, -1]), sp: r.range(1.05, 1.6), female: r.chance(0.42), look: r.int(0, 9999), twin: r.chance(0.075), x: 0, z: 0, yaw: 0, pose: 'walk', y: 0 }); });
    const stand = (x: number, z: number, yaw: number, pose: Npc['pose'], y = 0) => this.npcs.push({ id: this.npcs.length, loop: -1, s0: 0, dir: 1, sp: 0, female: r.chance(0.4), look: r.int(0, 9999), twin: false, x, z, yaw, pose, y });
    for (const s of world.stalls) { const q = s.front, dx = [0, 1, 0, -1][q], dz = [1, 0, -1, 0][q]; stand(s.x - dx * 1.15, s.z - dz * 1.15, Math.atan2(dx, dz), 'vendor'); if (r.chance(0.65)) stand(s.x + dx * 1.35 + dz * 0.5, s.z + dz * 1.35 + dx * 0.5, Math.atan2(-dx, -dz), r.pick(['talk', 'folded', 'idle'])); }
    for (let i = 0; i < 26; i++) stand(r.range(-18.6, -11), r.pick([-1, 1]) * r.range(4, 58), r.range(-2.4, -0.7), r.pick(['idle', 'phone', 'folded', 'talk']), 0.9);
    for (let i = 0; i < 12; i++) stand(r.range(-42, -36), r.range(-50, 50), r.range(0.7, 2.4), r.pick(['idle', 'phone', 'folded']), 0.9);
    for (let i = 0; i < 9; i++) stand(r.range(14, 50), r.pick([-1, 1]) * r.range(7, 17), r.range(0, 6), r.pick(['idle', 'phone', 'talk', 'folded']));
  }
  vehiclesNear(t: number, x: number, z: number, rad: number, night = false, out: Vehicle[] = []): Vehicle[] {
    out.length = 0;
    if (Math.abs(z) < rad + 8) { const f = flow(t); this.main.forEach((m, i) => { if (night && i % 4) return; const l = MAIN_LANES[m.lane], s = (m.s0 + f.s) % this.L, px = l.dir > 0 ? MAIN_X0 + s : MAIN_X1 - s; if (Math.abs(px - x) < rad) out.push({ x: px, z: l.z, yaw: l.dir > 0 ? Math.PI / 2 : -Math.PI / 2, v: f.v, kind: m.kind, color: m.color, id: i }); }); }
    const st = star(t); if (Math.abs(st.x - x) < rad && Math.abs(st.z - z) < rad) out.push(st);
    const g = flow(t, 11); this.cross.forEach((c, i) => { if (night && i % 3) return; const cx = CROSS[c.road] + c.dir * 2; if (Math.abs(cx - x) > rad) return; const s = (c.s0 + g.s * 0.8) % 300, pz = c.dir > 0 ? -150 + s : 150 - s; if (Math.abs(pz - z) < rad) out.push({ x: cx, z: pz, yaw: c.dir > 0 ? 0 : Math.PI, v: g.v * 0.8, kind: c.kind, color: c.color, id: 1000 + i }); });
    return out;
  }
  npcAt(n: Npc, t: number, o: { x: number; z: number; yaw: number }) {
    if (n.loop < 0) { o.x = n.x; o.z = n.z; o.yaw = n.yaw; return o; }
    const l = this.world.loops[n.loop], w = l.x1 - l.x0, d = l.z1 - l.z0, P = 2 * (w + d); let s = (n.s0 + n.dir * n.sp * t) % P; if (s < 0) s += P;
    const off = ((n.id % 5) - 2) * 0.16; const f = n.dir;
    if (s < w) { o.x = l.x0 + s; o.z = l.z0 + off; o.yaw = f * Math.PI / 2; } else if (s < w + d) { o.x = l.x1 - off; o.z = l.z0 + s - w; o.yaw = f > 0 ? 0 : Math.PI; } else if (s < 2 * w + d) { o.x = l.x1 - (s - w - d); o.z = l.z1 - off; o.yaw = -f * Math.PI / 2; } else { o.x = l.x0 + off; o.z = l.z1 - (s - 2 * w - d); o.yaw = f > 0 ? Math.PI : 0; }
    return o;
  }
  /** Local train on track 1: arrives, waits with doors open, departs. Returns z of the rake centre or null. */
  train(t: number): { z: number; moving: number } | null {
    const u = (t + 58) % 95; const L = 330; if (u < 14) { const k = 1 - u / 14; return { z: -L * k * k * (1.0), moving: k }; } if (u < 40) return { z: 0, moving: 0 }; if (u < 58) { const k = (u - 40) / 18; return { z: L * k * k, moving: k }; } return null;
  }
}
export interface Npc { id: number; loop: number; s0: number; dir: number; sp: number; female: boolean; look: number; twin: boolean; x: number; z: number; yaw: number; y: number; pose: 'walk' | 'idle' | 'talk' | 'folded' | 'phone' | 'vendor' }
