// 2 m navigation grid: exact walking distance to home (server HUD + statistics) and paths for practice bots.
import { BOUNDS, type World } from './world';

export class NavGrid {
  readonly cell = 1.5; readonly w: number; readonly h: number; readonly blocked: Uint8Array; /** How many metres of dry road one metre here counts for, where that is not one. */ private cost: Float32Array | null = null; private x0 = BOUNDS.x0; private z0 = BOUNDS.z0;
  constructor(private world: World, heavy?: (x: number, z: number) => number) {
    this.w = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / this.cell); this.h = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / this.cell); this.blocked = new Uint8Array(this.w * this.h);
    const R = 0.42;
    for (const b of world.boxes) { if (b.y1 < 1.0 || b.y0 > 1.7) continue; const c = this.cell, wx = b.x1 - b.x0, wz = b.z1 - b.z0;
      // a wall or pole thinner than one cell could slip between two cell centres, so widen it until it always covers one
      const rx = Math.max(R, (c - wx) / 2 + 0.01), rz = Math.max(R, (c - wz) / 2 + 0.01);
      for (let i = Math.max(0, Math.ceil((b.x0 - rx - this.x0) / c - 0.5)); i <= Math.min(this.w - 1, Math.floor((b.x1 + rx - this.x0) / c - 0.5)); i++) for (let j = Math.max(0, Math.ceil((b.z0 - rz - this.z0) / c - 0.5)); j <= Math.min(this.h - 1, Math.floor((b.z1 + rz - this.z0) / c - 0.5)); j++) this.blocked[j * this.w + i] = 1; }
    if (heavy) { this.cost = new Float32Array(this.w * this.h); for (let k = 0; k < this.cost.length; k++) { const p = this.pos(k); this.cost[k] = heavy(p.x, p.z); } }
  }
  idx(x: number, z: number) { const i = Math.max(0, Math.min(this.w - 1, Math.floor((x - this.x0) / this.cell))), j = Math.max(0, Math.min(this.h - 1, Math.floor((z - this.z0) / this.cell))); return j * this.w + i; }
  pos(k: number) { return { x: this.x0 + (k % this.w + 0.5) * this.cell, z: this.z0 + (Math.floor(k / this.w) + 0.5) * this.cell }; }
  private open(k: number) { if (!this.blocked[k]) return k; const i0 = k % this.w, j0 = Math.floor(k / this.w); for (let r = 1; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = i0 + i, b = j0 + j; if (a >= 0 && b >= 0 && a < this.w && b < this.h && !this.blocked[b * this.w + a]) return b * this.w + a; } return k; }
  /** The cell a person at (x, z) is really in. Next to a thin wall the nearest free cell may be on the far side, so check for walls. */
  private at(x: number, z: number) { const k = this.idx(x, z); if (!this.blocked[k]) return k; let best = -1, m = 1e9; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const n = this.idx(x + i * this.cell, z + j * this.cell); if (this.blocked[n]) continue; const p = this.pos(n), d = Math.hypot(p.x - x, p.z - z); if (d < m && this.fits(x, z, p.x, p.z)) { m = d; best = n; } } return best < 0 ? this.open(k) : best; }
  /** A whole body, not just a point, can go straight from a to b. */
  private fits(ax: number, az: number, bx: number, bz: number) { const l = Math.hypot(bx - ax, bz - az) || 1, ox = (bz - az) / l * 0.3, oz = (ax - bx) / l * 0.3; for (const s of [-1, 1]) if (this.world.raycast(ax + ox * s, 1.05, az + oz * s, bx + ox * s, 1.05, bz + oz * s, false) < 1) return false; return true; }
  /** Distance (m) from every cell to the target. Cells farther than `max` stay at 1e9, which keeps short trips cheap. */
  field(x: number, z: number, max = Infinity): Float32Array { const g = this.grow(x, z, max); for (;;) { const r = g.next(); if (r.done) return r.value; } }
  /** The same, one metre of distance at a time, so that a bot can plan its way without holding up the server. */
  *grow(x: number, z: number, max = Infinity): Generator<Float32Array, Float32Array> {
    const D = new Float32Array(this.w * this.h).fill(1e9), start = this.open(this.idx(x, z)), c = this.cell, { w, h, blocked } = this; D[start] = 0;
    let bucket: number[][] = [[start]]; // integer-bucket Dijkstra (Dial)
    for (let d = 0; d < bucket.length && d <= max; d++) { const B = bucket[d]; if (!B) continue; for (let q = 0; q < B.length; q++) { const k = B[q], dk = D[k]; if (Math.floor(dk) < d) continue; const i = k % w, j = (k / w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= w || b >= h) continue; const n = b * w + a; if (blocked[n] || (di && dj && (blocked[j * w + a] || blocked[b * w + i]))) continue; const nd = dk + (di && dj ? 1.4142 : 1) * c * (this.cost ? this.cost[n] : 1); if (nd < D[n] - 1e-4) { D[n] = nd; const f = Math.floor(nd); (bucket[f] ||= []).push(n); } } }
      bucket[d] = []; yield D; }
    return D;
  }
  distAt(D: Float32Array, x: number, z: number): number { const k = this.idx(x, z); if (D[k] < 1e8) return D[k]; let m = 1e9; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const n = k + j * this.w + i; if (n >= 0 && n < D.length) m = Math.min(m, D[n] + Math.hypot(i, j) * this.cell); } return m; }
  /** Somebody at a can simply walk straight to b. */
  direct(ax: number, az: number, bx: number, bz: number) { return this.clear(ax, az, bx, bz) && this.fits(ax, az, bx, bz); }
  /** Straight line between two points stays on walkable cells. */
  private clear(x0: number, z0: number, x1: number, z1: number) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4); for (let i = 1; i <= n; i++) if (this.blocked[this.idx(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)]) return false; return true; }
  /** Where to head for right now: the farthest of the next few steps that does not cut a corner. */
  steer(D: Float32Array, x: number, z: number, steps = 4) { for (let s = steps; s > 1; s--) { const p = this.descend(D, x, z, s); if (this.clear(x, z, p.x, p.z) && this.fits(x, z, p.x, p.z)) return p; } return this.descend(D, x, z, 1); }
  /** Next waypoint a few metres downhill on a distance field. */
  descend(D: Float32Array, x: number, z: number, steps = 3) { let k = this.at(x, z); for (let s = 0; s < steps; s++) { const i = k % this.w, j = (k / this.w) | 0; let best = k; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= this.w || b >= this.h) continue; if (di && dj && (this.blocked[j * this.w + a] || this.blocked[b * this.w + i])) continue; const n = b * this.w + a; if (D[n] < D[best]) best = n; } if (best === k) break; k = best; } return this.pos(k); }
}
