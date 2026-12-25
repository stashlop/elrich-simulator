import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Mat } from './materials';

type Col = THREE.Color; type UV = { u0: number; v0: number; u1: number; v1: number };
class Buf { p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = []; }
export const col = (h: string | number, k = 1) => new THREE.Color(h).multiplyScalar(k);
const WHITE = col('#ffffff');

/** Collects axis-aligned architecture into one mesh per material with world-scale UVs and vertex tint. */
export class GeoBuilder {
  private b = new Map<Mat, Buf>();
  constructor(private ox = 0, private oz = 0) {}
  private buf(m: Mat) { let b = this.b.get(m); if (!b) this.b.set(m, b = new Buf()); return b; }
  /** Quad from 4 corners (counter-clockwise from outside: bl, br, tr, tl). */
  quad(m: Mat, a: number[], b: number[], c: number[], d: number[], color: Col = WHITE, uv: UV | number = 0.35, bottom: Col = color) {
    const q = this.buf(m), k = q.p.length / 3; const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    [a, b, c, d].forEach((v, i) => { q.p.push(v[0] - this.ox, v[1], v[2] - this.oz); q.n.push(n[0] / l, n[1] / l, n[2] / l); const cc = i < 2 ? bottom : color; q.c.push(cc.r, cc.g, cc.b); });
    if (typeof uv === 'number') { const w = Math.hypot(...e1) * uv, h = Math.hypot(...e2) * uv; const ax = Math.abs(n[1]) / l > 0.7 ? [a[0] * uv, a[2] * uv] : [(a[0] + a[2]) * uv, a[1] * uv]; if (Math.abs(n[1]) / l > 0.7) for (const v of [a, b, c, d]) q.u.push(v[0] * uv, v[2] * uv); else q.u.push(ax[0], ax[1], ax[0] + w, ax[1], ax[0] + w, ax[1] + h, ax[0], ax[1] + h); }
    else q.u.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);
    q.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Axis-aligned box by min/max. skip: string containing faces to omit (t,b,n,s,e,w). */
  box(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Col = WHITE, uv = 0.35, skip = 'b', low: Col = c) {
    if (!skip.includes('s')) this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, uv, low); if (!skip.includes('n')) this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, uv, low);
    if (!skip.includes('e')) this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, uv, low); if (!skip.includes('w')) this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, uv, low);
    if (!skip.includes('t')) this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, uv); if (!skip.includes('b')) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, uv);
  }
  floor(m: Mat, x0: number, z0: number, x1: number, z1: number, y: number, c: Col = WHITE, uv = 0.25) { this.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, uv); }
  /** Distant blocks: bake each surface's average texture colour into the vertices so a whole block draws as one plain mesh (plus signs and lit windows). */
  flatten(average: (m: Mat) => THREE.Color | null) { const F = this.buf('flat'); this.b.delete('grille'); for (const [m, q] of this.b) { if (m === 'flat' || m === 'sign' || m === 'lit') continue; const a = average(m); if (!a) continue; const k = F.p.length / 3; for (const v of q.p) F.p.push(v); for (const v of q.n) F.n.push(v); for (const v of q.u) F.u.push(v); for (let i = 0; i < q.c.length; i += 3) F.c.push(q.c[i] * a.r, q.c[i + 1] * a.g, q.c[i + 2] * a.b); for (const v of q.i) F.i.push(v + k); this.b.delete(m); } if (!F.p.length) this.b.delete('flat'); return this; }
  build(): { mat: Mat; geo: THREE.BufferGeometry }[] {
    return [...this.b].map(([mat, q]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); g.setIndex(q.i); g.computeBoundingSphere(); return { mat, geo: g }; });
  }
}

export interface Part { geometry: THREE.BufferGeometry; material: THREE.Material; tint?: boolean }
/** Small modelling kit for original props: everything merges into a few vertex-coloured parts. */
export class Kit {
  private g = new Map<string, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, color: string | number, m: THREE.Matrix4 | null = null, layer = 'flat') {
    let g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); if (m) g = g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const l = this.g.get(layer); if (l) l.push(g); else this.g.set(layer, [g]); return this;
  }
  private m(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string | number, layer = 'flat', r: [number, number, number] = [0, 0, 0]) { return this.add(new THREE.BoxGeometry(w, h, d), c, this.m(x, y, z, ...r), layer); }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, c: string | number, layer = 'flat', r: [number, number, number] = [0, 0, 0], seg = 14, open = false) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), c, this.m(x, y, z, ...r), layer); }
  ball(x: number, y: number, z: number, r: number, c: string | number, layer = 'flat', seg = 10, sy = 1) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(5, seg * 0.7 | 0)), c, this.m(x, y, z).multiply(new THREE.Matrix4().makeScale(1, sy, 1)), layer); }
  tube(pts: [number, number, number][], r: number, c: string | number, layer = 'gloss', seg = 16) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 6), c, null, layer); }
  /** Side profile (x,y points) extruded along z with a small bevel. */
  extrude(pts: [number, number][], depth: number, c: string | number, layer = 'paint', bevel = 0.03) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -depth / 2 + bevel); return this.add(g, c, null, layer); }
  torus(x: number, y: number, z: number, R: number, r: number, c: string | number, rot: [number, number, number] = [0, 0, 0], layer = 'flat') { return this.add(new THREE.TorusGeometry(R, r, 8, 18), c, this.m(x, y, z, ...rot), layer); }
  parts(mats: Record<string, THREE.Material>): Part[] { return [...this.g].map(([layer, gs]) => ({ geometry: mergeGeometries(gs)!, material: mats[layer], tint: layer === 'paint' })); }
}
