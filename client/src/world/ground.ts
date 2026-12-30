import { BUS_STAND, type World } from '../../../shared/world';

/** The roofs people can stand under: from x, from z, to x, to z, and how high. Station platforms, booking hall, forecourt canopy, bus stand. */
export const ROOFS = [[-19.8, -92, -8.6, 94.5, 5], [-43.9, -92, -34.1, 94.5, 5], [-8, -8, 6, 8, 4.4], [6, -11, 11.5, 11, 4.5], [BUS_STAND.x - 3.6, BUS_STAND.z - 1.05, BUS_STAND.x + 3.6, BUS_STAND.z + 1.1, 2.6]] as const;
/** Whether a roof keeps the rain off this place. */
export const roofed = (x: number, z: number) => ROOFS.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
/** The same question for the graphics card: 1 where rain falls, 0 under a roof. */
export const OPEN = `float open(vec3 w){float k=1.;${ROOFS.map(r => `k*=1.-step(${r[0].toFixed(2)},w.x)*step(w.x,${r[2].toFixed(2)})*step(${r[1].toFixed(2)},w.z)*step(w.z,${r[3].toFixed(2)})*step(w.y,${r[4].toFixed(2)});`).join('')}return k;}`;

/** What feet meet there: station tiles, paving and tar, or bare earth. */
export type Ground = 'tile' | 'hard' | 'earth';
export function groundAt(w: World, x: number, z: number, rural: number): Ground {
  if (x < 6 && x > -45 && Math.abs(z) < 120 && (x > -20 || x < -34)) return x > -8 && Math.abs(z) > 8 ? 'hard' : 'tile';
  for (const q of w.roads) { const h = q.w / 2; if (q.alongX ? x > q.x0 && x < q.x1 && Math.abs(z - q.z0) < h : z > q.z0 && z < q.z1 && Math.abs(x - q.x0) < h) return 'hard'; }
  let k: Ground = x > rural ? 'earth' : 'hard'; for (const g of w.grounds) if (x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1) k = g.kind === 'paved' ? 'hard' : 'earth'; return k;
}
