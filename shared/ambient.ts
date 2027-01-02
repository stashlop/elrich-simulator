// Street life as pure functions of match time: every client and the server agree on where each car and
// pedestrian is without a single byte of network traffic.
import { Rng } from './rng';
import type { Detours } from './road';
import { CROSS, MAIN_LANES, MAIN_X0, MAIN_X1, type World } from './world';

const CYCLE = 26, GO = 16, RAMP = 2, V = 8.2, DIST = V * (GO - RAMP);
/** Distance covered by a traffic stream after t seconds, easing to a stop at every red signal. */
export function flow(t: number, phase = 0): { s: number; v: number } {
  t += phase + CYCLE * 4; const n = Math.floor(t / CYCLE), u = t - n * CYCLE; let s: number, v: number;
  if (u < RAMP) { v = V * u / RAMP; s = V * u * u / (2 * RAMP); } else if (u < GO - RAMP) { v = V; s = V * (RAMP / 2) + V * (u - RAMP); } else if (u < GO) { const w = GO - u; v = V * w / RAMP; s = DIST - V * w * w / (2 * RAMP); } else { v = 0; s = DIST; }
  return { s: n * DIST + s, v };
}
/** A car that slides over points a little to that side. */
const lean = (yaw: number, v: number, w: number) => yaw - Math.atan2(w, Math.max(3, v));
/** How fast this car drives at night with nobody in its way. */
export const planOf = (id: number) => id === 2000 ? STAR.v : id < 1000 ? V : V * 0.8;
/** At midnight the signals only blink. */
export const blink = (t: number) => t % 1.3 < 0.65 ? 'amber' : 'off';
export const mainGreen = (t: number) => { const u = (t + CYCLE * 4) % CYCLE; return u < GO - RAMP ? 'green' : u < GO ? 'amber' : 'red'; };

export interface Vehicle { x: number; z: number; yaw: number; v: number; kind: string; color: number; id: number; /** How fast it drives when nobody is in its way. */ plan: number }
const KINDS = ['auto', 'car_hatch', 'auto', 'motorcycle', 'car_sedan', 'scooter', 'auto', 'car_suv', 'truck', 'motorcycle', 'bus', 'car_taxi', 'auto', 'scooter'];
export const VEH_LEN: Record<string, number> = { auto: 2.7, car_hatch: 4, car_sedan: 4.4, car_suv: 4.5, car_taxi: 4.4, truck: 6.4, bus: 9.5, motorcycle: 2, scooter: 1.8, scooter_star: 1.8 };
/** The rider in the pink helmet: up and down the whole main road all match long, on the line between the lanes, stopping for nobody. */
const STAR = { v: 8.5, r: 4.65, a: MAIN_X0 + 8, b: MAIN_X1 - 10 };
export function star(t: number, lag = 0): Vehicle {
  const { v, r, a, b } = STAR, L = b - a, arc = Math.PI * r; let s = ((t + 100) * v - lag) % (2 * (L + arc)); if (s < 0) s += 2 * (L + arc); const o = { v, plan: v, kind: 'scooter_star', color: 0, id: 2000 };
  if (s < L) return { ...o, x: a + s, z: -r, yaw: Math.PI / 2 }; s -= L; if (s < arc) { const q = s / r; return { ...o, x: b + Math.sin(q) * r, z: -Math.cos(q) * r, yaw: Math.PI / 2 - q }; } s -= arc;
  if (s < L) return { ...o, x: b - s, z: r, yaw: -Math.PI / 2 }; const q = (s - L) / r; return { ...o, x: a - Math.sin(q) * r, z: Math.cos(q) * r, yaw: -Math.PI / 2 - q };
}
interface Slot { lane: number; s0: number; kind: string; color: number }

export class Ambient {
  main: Slot[] = []; cross: { road: number; dir: number; s0: number; kind: string; color: number }[] = [];
  npcs: Npc[] = []; private late: Npc[] | null = null;
  /** Who is out. After midnight hardly anybody is, but a few Elrich lookalikes stay: they are part of the game. */
  people(night: boolean): Npc[] { return night ? this.late ??= this.npcs.filter(n => (n.twin && n.id % 2 === 0) || n.id % 17 === 0) : this.npcs; }
  private L = MAIN_X1 - MAIN_X0;
  constructor(public world: World, seed = 77) {
    const r = new Rng(seed);
    MAIN_LANES.forEach((_, lane) => { let s = r.range(0, 20); while (s < this.L - 16) { let kind = r.pick(KINDS); if (lane % 2 === 0 && kind === 'auto' && r.chance(0.4)) kind = 'car_sedan'; this.main.push({ lane, s0: s, kind, color: r.int(0, 7) }); s += r.range(17, 46); } });
    CROSS.forEach((_, road) => { for (const dir of [1, -1]) if (r.chance(0.8)) this.cross.push({ road, dir, s0: r.range(0, 300), kind: r.pick(['auto', 'scooter', 'motorcycle', 'car_hatch', 'auto']), color: r.int(0, 7) }); });
    // walkers on the sidewalk loops, one in fourteen of them dressed suspiciously like Elrich
    world.loops.forEach((l, li) => { const n = Math.abs((l.z0 + l.z1) / 2) < 60 ? 5 : 3, P = 2 * (l.x1 - l.x0 + l.z1 - l.z0); for (let i = 0; i < n; i++) this.npcs.push({ id: this.npcs.length, loop: li, s0: r.range(0, P), dir: r.pick([1, -1]), sp: r.range(1.05, 1.6), female: r.chance(0.42), look: r.int(0, 9999), twin: r.chance(0.075), x: 0, z: 0, yaw: 0, pose: 'walk', y: 0 }); });
    const stand = (x: number, z: number, yaw: number, pose: Npc['pose'], y = 0) => this.npcs.push({ id: this.npcs.length, loop: -1, s0: 0, dir: 1, sp: 0, female: r.chance(0.4), look: r.int(0, 9999), twin: false, x, z, yaw, pose, y });
    for (const s of world.stalls) { const q = s.front, dx = [0, 1, 0, -1][q], dz = [1, 0, -1, 0][q]; stand(s.x - dx * 0.98, s.z - dz * 0.98, Math.atan2(dx, dz), 'vendor'); if (r.chance(0.65)) stand(s.x + dx * 1.35 + dz * 0.5, s.z + dz * 1.35 + dx * 0.5, Math.atan2(-dx, -dz), r.pick(['talk', 'folded', 'idle'])); }
    for (let i = 0; i < 26; i++) stand(r.range(-18.6, -11), r.pick([-1, 1]) * r.range(4, 58), r.range(-2.4, -0.7), r.pick(['idle', 'phone', 'folded', 'talk']), 0.9);
    for (let i = 0; i < 12; i++) stand(r.range(-42, -36), r.range(-50, 50), r.range(0.7, 2.4), r.pick(['idle', 'phone', 'folded']), 0.9);
    for (let i = 0; i < 9; i++) stand(r.range(14, 50), r.pick([-1, 1]) * r.range(7, 17), r.range(0, 6), r.pick(['idle', 'phone', 'talk', 'folded']));
    // nobody waits in the middle of a pillar
    for (const n of this.npcs) if (n.loop < 0 && n.pose !== 'vendor') for (let i = 0; i < 3; i++) world.near(n.x, n.z, 0.35, b => { if (b.y0 > n.y + 1.7 || b.y1 < n.y + 0.3) return; const l = n.x - b.x0, q = b.x1 - n.x, u = n.z - b.z0, v = b.z1 - n.z, m = Math.min(l, q, u, v); if (m < -0.35) return; if (m === l) n.x = b.x0 - 0.36; else if (m === q) n.x = b.x1 + 0.36; else if (m === u) n.z = b.z0 - 0.36; else n.z = b.z1 + 0.36; });
  }
  /** Everything that drives within `rad` metres. At night the signals only blink, and nobody stops for them. `off`: who has fallen behind, or is steering around somebody. */
  vehiclesNear(t: number, x: number, z: number, rad: number, night = false, out: Vehicle[] = [], off?: Detours): Vehicle[] {
    out.length = 0; const wrap = (s: number, L: number) => (s % L + L) % L;
    if (Math.abs(z) < rad + 8) { const f = night ? { s: V * t, v: V } : flow(t); this.main.forEach((m, i) => { if (night && i % 12) return; const d = off?.get(i), l = MAIN_LANES[m.lane], s = wrap(m.s0 + f.s - (d?.lag ?? 0), this.L), px = l.dir > 0 ? MAIN_X0 + s : MAIN_X1 - s; if (Math.abs(px - x) < rad) out.push({ x: px, z: l.z + (d?.side ?? 0), yaw: d ? lean(l.dir * Math.PI / 2, d.v, d.w * l.dir) : l.dir * Math.PI / 2, v: d?.v ?? f.v, plan: f.v, kind: m.kind, color: m.color, id: i }); }); }
    const sd = off?.get(2000), st = star(t, sd?.lag); if (sd) { st.v = sd.v; if (Math.abs(Math.sin(st.yaw)) > 0.999) { const k = Math.sign(Math.sin(st.yaw)); st.z += sd.side; st.yaw = lean(st.yaw, sd.v, sd.w * k); } else st.z += sd.side * Math.abs(Math.sin(st.yaw)); } if (Math.abs(st.x - x) < rad && Math.abs(st.z - z) < rad) out.push(st);
    const g = night ? { s: V * t, v: V } : flow(t, 11); this.cross.forEach((c, i) => { if (night && i % 8) return; const d = off?.get(1000 + i), cx = CROSS[c.road] + c.dir * 2; if (Math.abs(cx - x) > rad) return; const s = wrap(c.s0 + g.s * 0.8 - (d?.lag ?? 0), 300), pz = c.dir > 0 ? -150 + s : 150 - s; if (Math.abs(pz - z) < rad) out.push({ x: cx + (d?.side ?? 0), z: pz, yaw: d ? lean(c.dir > 0 ? 0 : Math.PI, d.v, -d.w * c.dir) : c.dir > 0 ? 0 : Math.PI, v: d?.v ?? g.v * 0.8, plan: g.v * 0.8, kind: c.kind, color: c.color, id: 1000 + i }); });
    return out;
  }
  private paths: { len: number; step: number; off: Float32Array; room: Float32Array }[] = [];
  /** A point of a loop around a block, `off` metres further in, with the corners cut round. Returns which way the loop goes there. */
  private spot(l: World['loops'][0], s: number, off: number, o: { x: number; z: number }): [number, number] {
    const w = l.x1 - l.x0, d = l.z1 - l.z0, R = 0.9; let i = 0; while (i < 3 && s >= (i % 2 ? d : w)) s -= i++ % 2 ? d : w; const E = [[1, 0], [0, 1], [-1, 0], [0, -1]], at = [[l.x0, l.z0], [l.x1, l.z0], [l.x1, l.z1], [l.x0, l.z1]], L = i % 2 ? d : w;
    if (s >= R && s <= L - R) { const e = E[i], n = E[(i + 1) % 4]; o.x = at[i][0] + e[0] * s + n[0] * off; o.z = at[i][1] + e[1] * s + n[1] * off; return [e[0], e[1]]; }
    const k = s < R ? (i + 3) % 4 : i, e = E[k], n = E[(k + 1) % 4], c = at[(k + 1) % 4], q = (s < R ? s + R : s - L + R) / (2 * R) * Math.PI / 2, sn = Math.sin(q), cs = Math.cos(q); o.x = c[0] + (n[0] - e[0]) * R + (R - off) * (e[0] * sn - n[0] * cs); o.z = c[1] + (n[1] - e[1]) * R + (R - off) * (e[1] * sn - n[1] * cs); return [e[0] * cs + n[0] * sn, e[1] * cs + n[1] * sn];
  }
  /** The way around everything that stands on this pavement: for every half metre how far to step aside, and how much room is left there. */
  private walkway(loop: number) {
    const l = this.world.loops[loop], len = 2 * (l.x1 - l.x0 + l.z1 - l.z0), N = Math.round(len / 0.5), step = len / N, K = 31, far = (j: number) => -2.4 + j * 0.1, room = new Float32Array(N * K), o = { x: 0, z: 0 }, near: { x0: number; x1: number; z0: number; z1: number }[] = [];
    const folk = this.npcs.filter(n => n.loop < 0 && n.x > l.x0 - 4 && n.x < l.x1 + 4 && n.z > l.z0 - 4 && n.z < l.z1 + 4).map(n => ({ x0: n.x - 0.2, x1: n.x + 0.2, z0: n.z - 0.2, z1: n.z + 0.2 }));
    for (let i = 0; i < N; i++) { this.spot(l, i * step, 0, o); near.length = 0; this.world.near(o.x, o.z, 3.6, b => { if (b.y0 < 1.9 && b.y1 > 0.25) near.push(b); }); for (const f of folk) if (Math.abs(f.x0 - o.x) < 4 && Math.abs(f.z0 - o.z) < 4) near.push(f); for (let j = 0; j < K; j++) { this.spot(l, i * step, far(j), o); let r = 2; for (const b of near) { const x = Math.max(b.x0 - o.x, o.x - b.x1, 0), z = Math.max(b.z0 - o.z, o.z - b.z1, 0); r = Math.min(r, Math.sqrt(x * x + z * z)); } room[i * K + j] = r; } }
    // the cheapest way round, twice, so that the end meets the beginning
    let cost = new Float64Array(K), next = new Float64Array(K); const from = new Uint8Array(2 * N * K); for (let i = 0; i < 2 * N; i++) { const a = i % N, e = a * step, w = l.x1 - l.x0, d = l.z1 - l.z0, bend = [0, w, w + d, 2 * w + d, len].some(c => Math.abs(e - c) < 1.6) ? 4 : 0.5; for (let j = 0; j < K; j++) { let best = 1e9, k = j; for (let m = Math.max(0, j - 2); m <= Math.min(K - 1, j + 2); m++) { const c = cost[m] + (m - j) ** 2 * 0.5; if (c < best) { best = c; k = m; } } const r = room[a * K + j], f = far(j); from[i * K + j] = k; next[j] = best + (r < 0.3 ? 60 + (0.3 - r) * 100 : r < 0.6 ? (0.6 - r) * 8 : 0) + f * f * bend + (f < -1 ? 0.3 : 0); } [cost, next] = [next, cost]; }
    let j = 0; for (let m = 1; m < K; m++) if (cost[m] < cost[j]) j = m; const raw = new Float32Array(N), off = new Float32Array(N), left = new Float32Array(N); for (let i = 2 * N - 1; i >= N / 2; i--) { raw[i % N] = far(j); j = from[i * K + j]; }
    for (let i = 0; i < N; i++) { let q = 0; for (let m = -2; m <= 2; m++) q += raw[(i + m + N) % N] / 5; off[i] = q; } for (let i = 0; i < N; i++) { let r = 0.82; for (let m = -2; m <= 2; m++) { const a = (i + m + N) % N; r = Math.min(r, room[a * K + Math.max(0, Math.min(K - 1, Math.round((off[a] + 2.4) / 0.1)))]); } raw[i] = Math.max(0, r - 0.32); } for (let i = 0; i < N; i++) { let q = 0; for (let m = -2; m <= 2; m++) q += raw[(i + m + N) % N] / 5; left[i] = Math.min(0.5, q); } return { len, step, off, room: left };
  }
  npcAt(n: Npc, t: number, o: { x: number; z: number; yaw: number }) {
    if (n.loop < 0) { o.x = n.x; o.z = n.z; o.yaw = n.yaw; return o; }
    const p = this.paths[n.loop] ??= this.walkway(n.loop), P = p.len; let s = (n.s0 + n.dir * n.sp * t) % P; if (s < 0) s += P;
    /* everybody keeps to one side, so that two who meet pass each other, and walks in the middle where it is narrow */ const lane = n.dir * (0.24 + (n.id % 3) * 0.1), at = (q: number) => { const f = ((q % P) + P) % P / p.step, i = Math.floor(f), k = f - i, a = i % p.off.length, b = (i + 1) % p.off.length, r = p.room[a] + (p.room[b] - p.room[a]) * k; return p.off[a] + (p.off[b] - p.off[a]) * k + Math.sign(lane) * Math.min(Math.abs(lane), r); };
    const off = at(s), turn = (at(s + 0.3) - at(s - 0.3)) / 0.6, h = this.spot(this.world.loops[n.loop], s, off, o); o.yaw = Math.atan2((h[0] - h[1] * turn) * n.dir, (h[1] + h[0] * turn) * n.dir);
    return o;
  }
  /** Local train on track 1: arrives, waits with doors open, departs. Returns z of the rake centre or null. */
  train(t: number): { z: number; moving: number } | null {
    const u = (t + 58) % 95; const L = 330; if (u < 14) { const k = 1 - u / 14; return { z: -L * k * k * (1.0), moving: k }; } if (u < 40) return { z: 0, moving: 0 }; if (u < 58) { const k = (u - 40) / 18; return { z: L * k * k, moving: k }; } return null;
  }
}
export interface Npc { id: number; loop: number; s0: number; dir: number; sp: number; female: boolean; look: number; twin: boolean; x: number; z: number; yaw: number; y: number; pose: 'walk' | 'idle' | 'talk' | 'folded' | 'phone' | 'vendor' }
