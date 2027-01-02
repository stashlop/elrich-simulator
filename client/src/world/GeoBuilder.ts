import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Mat } from './materials';

type Col = THREE.Color; type UV = { u0: number; v0: number; u1: number; v1: number };
/** Corners and triangles of one surface, in lists that double when they are full. */
class Buf {
  p = new Float32Array(720); n = new Float32Array(720); u = new Float32Array(480); c = new Float32Array(720); i = new Uint32Array(360); v = 0; t = 0;
  /** Makes room for this many more corners and triangle corners. */
  room(v: number, t: number) { const more = (a: Float32Array) => { const b = new Float32Array(a.length * 2); b.set(a); return b; }; while ((this.v + v) * 3 > this.p.length) { this.p = more(this.p); this.n = more(this.n); this.c = more(this.c); this.u = more(this.u); } while (this.t + t > this.i.length) { const b = new Uint32Array(this.i.length * 2); b.set(this.i); this.i = b; } }
}
const seen = new Map<string | number, THREE.Color>();
/** A colour by name. Reading the name is slow, so each is read once. */
export const col = (h: string | number, k = 1) => { let c = seen.get(h); if (!c) seen.set(h, c = new THREE.Color(h)); return c.clone().multiplyScalar(k); };
const WHITE = col('#ffffff');
/** Surfaces that keep their own material far away: boards and whatever shines at night. */
const WHOLE = { u0: -1, v0: -1, u1: 1, v1: 1 };
const KEEP = new Set<Mat>(['flat', 'sign', 'lit', 'pane', 'glow']);

/** Lists that have done their work and wait for the next part of town. Growing new ones is the slowest part of building. */
const SPARE: Buf[] = [];

/** Collects axis-aligned architecture into one mesh per material with world-scale UVs and vertex tint. */
export class GeoBuilder {
  private b = new Map<Mat, Buf>();
  constructor(private ox = 0, private oz = 0) {}
  private buf(m: Mat) { let b = this.b.get(m); if (!b) { b = SPARE.pop() ?? new Buf(); b.v = b.t = 0; this.b.set(m, b); } return b; }
  /** Quad from 4 corners (counter-clockwise from outside: bl, br, tr, tl). */
  quad(m: Mat, a: number[], b: number[], c: number[], d: number[], color: Col = WHITE, uv: UV | number = 0.35, bottom: Col = color) {
    /* paint knows where its own edges are */ if (m === 'mark') uv = WHOLE; const q = this.buf(m); q.room(4, 6); const { p, n, u, c: C, i } = q, k = q.v, x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = d[0] - a[0], Y = d[1] - a[1], Z = d[2] - a[2]; let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let j = 0, o = k * 3; j < 4; j++, o += 3) { const v = j === 0 ? a : j === 1 ? b : j === 2 ? c : d, t = j < 2 ? bottom : color; p[o] = v[0] - this.ox; p[o + 1] = v[1]; p[o + 2] = v[2] - this.oz; n[o] = nx; n[o + 1] = ny; n[o + 2] = nz; C[o] = t.r; C[o + 1] = t.g; C[o + 2] = t.b; }
    let o = k * 2; if (typeof uv !== 'number') { u[o] = uv.u0; u[o + 1] = uv.v0; u[o + 2] = uv.u1; u[o + 3] = uv.v0; u[o + 4] = uv.u1; u[o + 5] = uv.v1; u[o + 6] = uv.u0; u[o + 7] = uv.v1; }
    else if (Math.abs(ny) > 0.7) for (let j = 0; j < 4; j++) { const v = j === 0 ? a : j === 1 ? b : j === 2 ? c : d; u[o++] = v[0] * uv; u[o++] = v[2] * uv; }
    else { const u0 = (a[0] + a[2]) * uv, v0 = a[1] * uv, u1 = u0 + Math.sqrt(x * x + y * y + z * z) * uv, v1 = v0 + Math.sqrt(X * X + Y * Y + Z * Z) * uv; u[o] = u0; u[o + 1] = v0; u[o + 2] = u1; u[o + 3] = v0; u[o + 4] = u1; u[o + 5] = v1; u[o + 6] = u0; u[o + 7] = v1; }
    const t = q.t; i[t] = k; i[t + 1] = k + 1; i[t + 2] = k + 2; i[t + 3] = k; i[t + 4] = k + 2; i[t + 5] = k + 3; q.v += 4; q.t += 6;
  }
  /** Axis-aligned box by min/max. skip: string containing faces to omit (t,b,n,s,e,w). */
  box(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Col = WHITE, uv = 0.35, skip = 'b', low: Col = c) {
    if (!skip.includes('s')) this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, uv, low); if (!skip.includes('n')) this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, uv, low);
    if (!skip.includes('e')) this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, uv, low); if (!skip.includes('w')) this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, uv, low);
    if (!skip.includes('t')) this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, uv); if (!skip.includes('b')) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, uv);
  }
  /** Quad with its own tint at each corner: for the shade that gathers in corners and under ledges. */
  shaded(m: Mat, p: number[][], c: Col[], uv: UV | number = 0.35) { this.quad(m, p[0], p[1], p[2], p[3], c[2], uv, c[0]); const C = this.buf(m).c; let k = this.buf(m).v * 3 - 12; for (const v of c) { C[k++] = v.r; C[k++] = v.g; C[k++] = v.b; } }
  /** Box whose upper edges are worn round, as cast concrete and kerb stones are. */
  block(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Col = WHITE, e = 0.02, uv = 0.35, low: Col = c) {
    const y = y1 - e, a0 = x0 + e, a1 = x1 - e, b0 = z0 + e, b1 = z1 - e; this.box(m, x0, y0, z0, x1, y, z1, c, uv, 'tb', low); this.floor(m, a0, b0, a1, b1, y1, c, uv);
    this.quad(m, [x0, y, z1], [x1, y, z1], [a1, y1, b1], [a0, y1, b1], c, uv); this.quad(m, [x1, y, z0], [x0, y, z0], [a0, y1, b0], [a1, y1, b0], c, uv); this.quad(m, [x1, y, z1], [x1, y, z0], [a1, y1, b0], [a1, y1, b1], c, uv); this.quad(m, [x0, y, z0], [x0, y, z1], [a0, y1, b1], [a0, y1, b0], c, uv);
  }
  /** Round pipe, rod or cable through a list of points. */
  tube(m: Mat, pts: number[][], r: number, c: Col = WHITE, sides = 6) {
    const q = this.buf(m), n = pts.length - 1, o = q.v; q.room((n + 1) * (sides + 1), n * sides * 6); let ax = 1, ay = 0, az = 0; for (let k = 0; k <= n; k++) { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n, k + 1)], d = pts[k]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l; if (!k) { if (Math.abs(tx) > 0.8) { ax = 0; az = 1; } } let e = ax * tx + ay * ty + az * tz; ax -= tx * e; ay -= ty * e; az -= tz * e; e = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= e; ay /= e; az /= e; const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax;
      for (let s = 0; s <= sides; s++) { const t = s / sides * Math.PI * 2, u = Math.cos(t), v = Math.sin(t), nx = ax * u + bx * v, ny = ay * u + by * v, nz = az * u + bz * v; const w = q.v * 3; q.p[w] = d[0] + nx * r - this.ox; q.p[w + 1] = d[1] + ny * r; q.p[w + 2] = d[2] + nz * r - this.oz; q.n[w] = nx; q.n[w + 1] = ny; q.n[w + 2] = nz; q.c[w] = c.r; q.c[w + 1] = c.g; q.c[w + 2] = c.b; q.u[q.v * 2] = s / sides; q.u[q.v * 2 + 1] = k; q.v++; } }
    for (let k = 0; k < n; k++) for (let s = 0; s < sides; s++) { const a = o + k * (sides + 1) + s, b = a + sides + 1; const t = q.t; q.i[t] = a; q.i[t + 1] = a + 1; q.i[t + 2] = b; q.i[t + 3] = a + 1; q.i[t + 4] = b + 1; q.i[t + 5] = b; q.t += 6; }
  }
  floor(m: Mat, x0: number, z0: number, x1: number, z1: number, y: number, c: Col = WHITE, uv = 0.25) { this.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, uv); }
  /** Distant blocks: bake each surface's average texture colour into the vertices so a whole block draws as one plain mesh (plus signs and lit windows). */
  flatten(average: (m: Mat) => THREE.Color | null) { const F = this.buf('flat'); for (const m of ['grille', 'decal', 'mark'] as Mat[]) this.b.delete(m); for (const [m, q] of this.b) { if (KEEP.has(m)) continue; const a = average(m); if (!a) continue; F.room(q.v, q.t); const k = F.v; F.p.set(q.p.subarray(0, q.v * 3), k * 3); F.n.set(q.n.subarray(0, q.v * 3), k * 3); F.u.set(q.u.subarray(0, q.v * 2), k * 2); for (let i = 0, o = k * 3; i < q.v * 3; i += 3) { F.c[o++] = q.c[i] * a.r; F.c[o++] = q.c[i + 1] * a.g; F.c[o++] = q.c[i + 2] * a.b; } for (let i = 0; i < q.t; i++) F.i[F.t + i] = q.i[i] + k; F.v += q.v; F.t += q.t; this.b.delete(m); } if (!F.v) this.b.delete('flat'); return this; }
  build() { return [...this.pieces()]; }
  /** The finished surfaces, one at a time. */
  *pieces(): Generator<{ mat: Mat; geo: THREE.BufferGeometry }> {
    for (const [mat, q] of [...this.b]) { if (!q.v) continue; const g = new THREE.BufferGeometry(), n = q.v; g.setAttribute('position', new THREE.BufferAttribute(q.p.slice(0, n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(q.u.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(q.c.slice(0, n * 3), 3));
      /* directions need far less precision than places */ const N = new Int8Array(n * 4); for (let i = 0, a = 0, b = 0; i < n; i++, a += 3, b += 4) { N[b] = q.n[a] * 127; N[b + 1] = q.n[a + 1] * 127; N[b + 2] = q.n[a + 2] * 127; } g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(q.i.subarray(0, q.t)) : q.i.slice(0, q.t), 1)); g.computeBoundingSphere(); this.b.delete(mat); if (SPARE.length < 40) SPARE.push(q); yield { mat, geo: g }; }
  }
}

/** Surfaces with a picture of their own, and how often it repeats per metre. */
const TEXTURED: Record<string, number> = { concrete: 0.6, wood: 0.9, tin: 0.7, brick: 0.6, plasterA: 0.35, plasterB: 0.35, tile: 0.5, cloth: 3, shutter: 0.6 };
/** Lays a texture on from whichever side each triangle faces. */
function project(g: THREE.BufferGeometry, k: number) { const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2); for (let t = 0; t < p.count; t += 3) { const x = Math.abs(n.getX(t) + n.getX(t + 1) + n.getX(t + 2)), y = Math.abs(n.getY(t) + n.getY(t + 1) + n.getY(t + 2)), z = Math.abs(n.getZ(t) + n.getZ(t + 1) + n.getZ(t + 2)); for (let i = t; i < t + 3; i++) { uv[i * 2] = k * (x > y && x > z ? p.getZ(i) : p.getX(i)); uv[i * 2 + 1] = k * (y >= x && y >= z ? p.getZ(i) : p.getY(i)); } } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
/** Box with its edges taken off. */
function chamfered(w: number, h: number, d: number, e: number) {
  const x = w / 2, y = h / 2, z = d / 2, X = x - e, Y = y - e, Z = z - e, p: number[] = [], n: number[] = [], tri = (a: number[], b: number[], c: number[], N: number[]) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], out = (u[1] * v[2] - u[2] * v[1]) * N[0] + (u[2] * v[0] - u[0] * v[2]) * N[1] + (u[0] * v[1] - u[1] * v[0]) * N[2] > 0; p.push(...a, ...(out ? b : c), ...(out ? c : b)); for (let i = 0; i < 3; i++) n.push(...N); }, quad = (a: number[], b: number[], c: number[], q: number[], N: number[]) => { const l = Math.hypot(...N), m = N.map(v => v / l); tri(a, b, c, m); tri(a, c, q, m); };
  for (const s of [-1, 1]) { quad([s * x, -Y, -Z], [s * x, Y, -Z], [s * x, Y, Z], [s * x, -Y, Z], [s, 0, 0]); quad([-X, s * y, -Z], [X, s * y, -Z], [X, s * y, Z], [-X, s * y, Z], [0, s, 0]); quad([-X, -Y, s * z], [X, -Y, s * z], [X, Y, s * z], [-X, Y, s * z], [0, 0, s]); for (const t of [-1, 1]) { quad([s * x, t * Y, -Z], [s * X, t * y, -Z], [s * X, t * y, Z], [s * x, t * Y, Z], [s, t, 0]); quad([s * x, -Y, t * Z], [s * X, -Y, t * z], [s * X, Y, t * z], [s * x, Y, t * Z], [s, 0, t]); quad([-X, s * y, t * Z], [-X, s * Y, t * z], [X, s * Y, t * z], [X, s * y, t * Z], [0, s, t]); for (const u of [-1, 1]) tri([s * x, t * Y, u * Z], [s * X, t * y, u * Z], [s * X, t * Y, u * z], [s / 1.732, t / 1.732, u / 1.732]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}
export interface Part { geometry: THREE.BufferGeometry; material: THREE.Material; tint?: boolean }
/** Small modelling kit for original props: everything merges into a few vertex-coloured parts. */
export class Kit {
  private g = new Map<string, THREE.BufferGeometry[]>();
  /** With `soft`, boxes big enough to show it get worn edges that catch the light, and layers with a picture get it laid on. */
  constructor(private soft = false) {}
  add(geo: THREE.BufferGeometry, color: string | number, m: THREE.Matrix4 | null = null, layer = 'flat') {
    let g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); if (m) g = g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (this.soft && TEXTURED[layer]) project(g, TEXTURED[layer]); const l = this.g.get(layer); if (l) l.push(g); else this.g.set(layer, [g]); return this;
  }
  private m(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string | number, layer = 'flat', r: [number, number, number] = [0, 0, 0]) { return this.add((this.soft && Math.min(w, h, d) > 0.045 ? chamfered(w, h, d, Math.min(0.02, Math.min(w, h, d) * 0.22)) : new THREE.BoxGeometry(w, h, d)), c, this.m(x, y, z, ...r), layer); }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, c: string | number, layer = 'flat', r: [number, number, number] = [0, 0, 0], seg = 14, open = false) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), c, this.m(x, y, z, ...r), layer); }
  ball(x: number, y: number, z: number, r: number, c: string | number, layer = 'flat', seg = 10, sy = 1) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(5, seg * 0.7 | 0)), c, this.m(x, y, z).multiply(new THREE.Matrix4().makeScale(1, sy, 1)), layer); }
  tube(pts: [number, number, number][], r: number, c: string | number, layer = 'gloss', seg = 16) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 6), c, null, layer); }
  /** Side profile (x,y points) extruded along z with a small bevel. */
  extrude(pts: [number, number][], depth: number, c: string | number, layer = 'paint', bevel = 0.03) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -depth / 2 + bevel); return this.add(g, c, null, layer); }
  torus(x: number, y: number, z: number, R: number, r: number, c: string | number, rot: [number, number, number] = [0, 0, 0], layer = 'flat') { return this.add(new THREE.TorusGeometry(R, r, 8, 18), c, this.m(x, y, z, ...rot), layer); }
  parts(mats: Record<string, THREE.Material>): Part[] { return [...this.g].map(([layer, gs]) => ({ geometry: mergeGeometries(gs)!, material: mats[layer], tint: layer === 'paint' })); }
}
