import * as THREE from 'three';
import { FLOOR_H, type World } from '../../../shared/world';

const N = 512, RING = 8, R = 36, TAU = Math.PI * 2, NONE = -1e9;
const SIN = new Float32Array(N + 1), COS = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const a = (i / N - 0.5) * TAU; SIN[i] = Math.sin(a); COS[i] = Math.cos(a); }
const NOWHERE: THREE.Plane[] = [], len = (x: number, z: number) => Math.sqrt(x * x + z * z);
interface Block { x0: number; z0: number; x1: number; z1: number; h: number }

/**
 * Decides what the player can see. Every frame the buildings around the eye are drawn into a "skyline": for each of
 * 512 directions and each distance, how steeply you must look up to see over them. Anything whose top stays below
 * that line all across its width is hidden. All rounding goes towards "visible", so nothing in view is ever dropped.
 * The skyline is good for a hand's width around the point it was drawn from: houses count as that much smaller than they are.
 */
const HAND = 0.12;
export class Sight {
  /** Things nearer than this always count as seen, because their sun shadows may fall into view. Zero at night. */
  keep = 0;
  private line = new Float32Array(N * R); private ex = 1e9; private ey = 0; private ez = 0; private planes: THREE.Plane[] = []; private frustum = new THREE.Frustum(); private four = this.frustum.planes.slice(0, 4); private m = new THREE.Matrix4(); private blocks: Block[];
  private a0 = 0; private a1 = 0; private d0 = 0; private d1 = 0;
  constructor(world: World) { const s = 0.3; this.blocks = world.buildings.filter(b => b.style !== 9).map(b => ({ x0: b.x - b.w / 2 + s, x1: b.x + b.w / 2 - s, z0: b.z - b.d / 2 + s, z1: b.z + b.d / 2 - s, h: b.floors * FLOOR_H - HAND })); }

  set(c: THREE.PerspectiveCamera) { c.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); if (this.planes !== this.four) this.planes = this.four; this.eye(c.position.x, c.position.y, c.position.z); }
  /** Looks in every direction at once, for loading a place before the camera gets there. */
  around(x: number, y: number, z: number) { this.planes = NOWHERE; this.eye(x, y, z); }

  /** Angles (in bins) and distances of a rectangle seen from the eye. False when the eye is inside it. */
  private span(x0: number, z0: number, x1: number, z1: number): boolean {
    const l = x0 - this.ex, r = x1 - this.ex, n = z0 - this.ez, f = z1 - this.ez; if (l <= 0 && r >= 0 && n <= 0 && f >= 0) return false;
    const mid = Math.atan2(l + r, n + f); let lo = 0, hi = 0; for (let i = 0; i < 4; i++) { let a = Math.atan2(i & 1 ? r : l, i & 2 ? f : n) - mid; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; if (a < lo) lo = a; if (a > hi) hi = a; }
    this.a0 = ((mid + lo) / TAU + 0.5) * N; this.a1 = ((mid + hi) / TAU + 0.5) * N; this.d0 = len(Math.max(l, 0, -r), Math.max(n, 0, -f)); this.d1 = len(Math.max(-l, r), Math.max(-n, f)); return true;
  }
  private eye(x: number, y: number, z: number) {
    if (Math.abs(x - this.ex) + Math.abs(y - this.ey) + Math.abs(z - this.ez) < HAND) return; this.ex = x; this.ey = y; this.ez = z; const L = this.line; L.fill(NONE);
    for (const b of this.blocks) {
      if (len(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) > 260 || !this.span(b.x0, b.z0, b.x1, b.z1)) continue;
      for (let i = Math.ceil(this.a0), e = Math.floor(this.a1); i < e; i++) { // only directions the building fills completely
        const j = ((i % N) + N) % N, p = this.enter(b, j), q = this.enter(b, j + 1); if (p < 0 || q < 0) continue; const far = Math.max(p, q), s = (b.h - y) / (b.h > y ? far : Math.max(0.05, Math.min(p, q))), k = j * R + Math.ceil((far + 3) / RING); if (k < (j + 1) * R && s > L[k]) L[k] = s;
      }
    }
    for (let j = 0; j < N; j++) for (let k = j * R + 1; k < (j + 1) * R; k++) if (L[k - 1] > L[k]) L[k] = L[k - 1];
  }
  private enter(b: Block, i: number): number { const sx = SIN[i] || 1e-9, sz = COS[i] || 1e-9; let a = (b.x0 - this.ex) / sx, c = (b.x1 - this.ex) / sx; if (a > c) { const t = a; a = c; c = t; } let e = (b.z0 - this.ez) / sz, f = (b.z1 - this.ez) / sz; if (e > f) { const t = e; e = f; f = t; } const t0 = Math.max(a, e); return t0 <= Math.min(c, f) + 1e-6 ? t0 : -1; }

  /** Not behind buildings, whichever way the player is looking. */
  open(x0: number, z0: number, x1: number, z1: number, top: number): boolean {
    if (!this.span(x0, z0, x1, z1) || this.d0 < 2) return true; const up = top - this.ey, s = up / (up > 0 ? this.d0 : this.d1), k = Math.min(R - 1, Math.floor(this.d0 / RING)), L = this.line;
    for (let i = Math.floor(this.a0), e = Math.floor(this.a1); i <= e; i++) if (L[(((i % N) + N) % N) * R + k] < s) return true; return false;
  }
  /** In the picture: inside the view and not behind buildings. */
  sees(x0: number, z0: number, x1: number, z1: number, y0: number, top: number): boolean {
    if (this.keep && len(Math.max(x0 - this.ex, 0, this.ex - x1), Math.max(z0 - this.ez, 0, this.ez - z1)) < this.keep) return true;
    for (const p of this.planes) { const n = p.normal; if (n.x * (n.x > 0 ? x1 : x0) + n.y * (n.y > 0 ? top : y0) + n.z * (n.z > 0 ? z1 : z0) + p.constant < 0) return false; }
    return this.open(x0, z0, x1, z1, top);
  }
  /** Distance from the eye along the ground. */
  away(x: number, z: number) { return len(x - this.ex, z - this.ez); }
  /** The same test for something standing at a point. */
  spot(x: number, z: number, r: number, y0: number, top: number): boolean { return this.sees(x - r, z - r, x + r, z + r, y0, top); }
}
