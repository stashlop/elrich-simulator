// Streets that lie low and fill up in the monsoon. The town is the same for everybody, so these are too, and server and client work out the same depth.
import { HEAD_START } from './constants';
import { Rng } from './rng';
import { CREEK, CROSS, CROSS_W, LONG, LONG_W } from './world';

/** One flooded stretch: its middle, how far it reaches along x and z once the water is at its highest, and how deep it gets there, 0 to 1. */
export interface Pool { x: number; z: number; a: number; b: number; deep: number }
export const POOLS: Pool[] = [];
{ const r = new Rng(2607), add = (x: number, z: number, a: number, b: number) => { if (x < 84 || Math.abs(x - (CREEK.x0 + CREEK.x1) / 2) < 30) return; POOLS.push({ x, z, a, b, deep: r.range(0.75, 1) }); };
  for (let i = 0; i < CROSS.length - 1; i++) LONG.forEach((z, j) => { const main = j === 2, x = r.range(CROSS[i] + 24, CROSS[i + 1] - 24), off = main ? r.pick([-4.2, 0, 4.2]) : r.range(-0.8, 0.8), go = r.chance(main ? 0.6 : 0.36); if (go) add(x, z + off, r.range(10, main ? 19 : 16), main ? r.range(6, 8.5) : LONG_W[j] / 2 + r.range(1.8, 3)); });
  for (const x of CROSS) for (let j = 0; j < LONG.length - 1; j++) { const z = (LONG[j] + LONG[j + 1]) / 2 + r.range(-9, 9), go = r.chance(0.32); if (go) add(x + r.range(-0.8, 0.8), z, CROSS_W / 2 + r.range(1.8, 3), r.range(10, 16)); } }

/** Minutes of rain: how high the water stands at this time of the match, 0 to 1. It never stops rising. */
export const tide = (t: number) => Math.min(1, 0.5 + 0.5 * Math.max(0, t - HEAD_START) / 420);
/** How deep the water is at this place, 0 to 1. */
export function wade(x: number, z: number, t: number): number {
  const L = tide(t); let d = 0; for (const p of POOLS) { const u = (x - p.x) / p.a, v = (z - p.z) / p.b; if (u > 1 || u < -1 || v > 1 || v < -1) continue; d = Math.max(d, swell(u * u + v * v, L) * p.deep); } return d;
}
/** The shape of a pool: `q` is the squared distance from its middle, 1 at the edge. Lower water covers less of it. */
export const swell = (q: number, L: number) => { const k = L - q; return k <= 0 ? 0 : Math.min(1, k * 1.7) * L; };
