import * as THREE from 'three';
import type { Part } from './GeoBuilder';
import { coarse, weather } from './materials';

/**
 * A workshop for things that are looked at from close by: stalls, tanks, flower pots. Whatever is made here ends as one mesh with one material,
 * however many kinds of surface it has. What a piece is made of travels with its corners, as it does on vehicles.
 */
export type V3 = [number, number, number]; export type XY = [number, number];
/** Roughness, metal, glow, and the grain of the surface: 1 and 2 are wood along x and upright, 3 is paint on iron that rusts here and there, 4 is brushed steel, 5 is cloth, 6 is something that shines by itself. */
const FEEL = { matte: [0.86, 0, 0, 0], satin: [0.5, 0, 0, 0], gloss: [0.22, 0.05, 0, 0], glass: [0.07, 0.1, 0, 0], clay: [0.9, 0, 0, 0], skin: [0.42, 0, 0, 0], wood: [0.78, 0, 0, 1], post: [0.78, 0, 0, 2], iron: [0.55, 0.3, 0, 3], steel: [0.33, 0.6, 0, 4], brass: [0.3, 0.75, 0, 4], cloth: [0.95, 0, 0, 5], print: [0.62, 0, 0, 0], /** Writing that catches a little light from somewhere, as shop signs do. */ sign: [0.6, 0, 0.3, 0], card: [0.7, 0, 0.1, 0], lamp: [0.4, 0, 1, 6] } as const;
export type Feel = keyof typeof FEEL;
/** A rectangle on the painted sheet. */
export interface Cell { u0: number; v0: number; u1: number; v1: number }
const C = new THREE.Color(), N3 = new THREE.Matrix3(), V = new THREE.Vector3();
const seen = new Map<string, V3>(); const rgb = (c: string): V3 => { let q = seen.get(c); if (!q) { C.set(c); seen.set(c, q = [C.r, C.g, C.b]); } return q; };

/** How thick a sheet, a bowl or a glass is where it gets a back of its own. */
const THICK = 0.004;
/** Can somebody see the inside of this shape? */
function thin(g: THREE.BufferGeometry, far: boolean) {
  const q = (g as unknown as { parameters?: Record<string, number> & { openEnded?: boolean; points?: THREE.Vector2[] } }).parameters; if (!q) return false; const wide = far ? 0.06 : 0.02;
  if (g.type === 'LatheGeometry') return q.points![0].x > 0.004 || q.points!.at(-1)!.x > 0.004; if (g.type === 'CylinderGeometry' || g.type === 'ConeGeometry') return !!q.openEnded && Math.max(q.radiusTop ?? 0, q.radiusBottom ?? q.radius) > wide;
  return g.type === 'SphereGeometry' ? q.thetaLength < 3.1 && q.radius > 0.06 : /^(Circle|Ring|Shape|Plane)/.test(g.type);
}

export class Craft {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private s: number[] = []; private u: number[] = []; private i: number[] = [];
  /** Pieces added while this is set are moved and turned by it. */
  at: THREE.Matrix4 | null = null; /** Builds everything the other way round, left for right. Writing stays readable. */ flip = false;
  /** `far` makes the plainer model for the distance: small things are left out and round ones get fewer sides. `tiny` is for the end of the street, where the whole thing is as tall as a finger: only shapes and colours are left. `solid` is for a material that draws fronts only: whatever is thin gets a back of its own. `blank` is the white spot of the sheet. */
  constructor(private mat: THREE.Material, private blank: XY, readonly far = false, readonly tiny = false, private solid = false) {}
  private odd = 0;
  /** Takes over a shape. A colour can depend on where a corner is and which way it faces. */
  add(g: THREE.BufferGeometry, color: string | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => string | V3), feel: Feel, m: THREE.Matrix4 | null = null, cell?: Cell, back = this.solid && !cell && thin(g, this.far)) {
    if (this.tiny) { g.computeBoundingBox(); const b = g.boundingBox!.clone(); if (m) b.applyMatrix4(m); const l = b.getSize(V).length(); /* too small to be seen; of a row or a heap every other piece will do */ if (l < (cell ? 0.25 : 0.12) || (l < 0.3 && this.odd++ % 2)) return this; }
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, o = this.p.length / 3, f = FEEL[feel], fixed = typeof color === 'string' ? rgb(color) : null; if (this.at) m = m ? m.premultiply(this.at) : this.at; if (m) N3.getNormalMatrix(m);
    const side = this.flip ? -1 : 1; if (cell && this.flip) cell = { ...cell, u0: cell.u1, u1: cell.u0 };
    for (let i = 0; i < P.count; i++) {
      const c = fixed ?? (q => typeof q === 'string' ? rgb(q) : q)((color as (...a: number[]) => string | V3)(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)));
      V.fromBufferAttribute(P, i); if (m) V.applyMatrix4(m); this.p.push(V.x * side, V.y, V.z); V.fromBufferAttribute(N, i); if (m) V.applyMatrix3(N3).normalize(); this.n.push(V.x * side, V.y, V.z); this.c.push(c[0], c[1], c[2]); this.s.push(f[0], f[1], f[2], f[3]);
      if (cell && U) this.u.push(cell.u0 + (cell.u1 - cell.u0) * U.getX(i), cell.v0 + (cell.v1 - cell.v0) * U.getY(i)); else this.u.push(this.blank[0], this.blank[1]);
    }
    const I = g.index, n = I ? I.count : P.count, k = (i: number) => o + (I ? I.getX(i) : i); for (let i = 0; i < n; i += 3) if (this.flip) this.i.push(k(i), k(i + 2), k(i + 1)); else this.i.push(k(i), k(i + 1), k(i + 2));
    // corners where a leaf or an umbrella runs out into a point have no direction of their own: they take the one beside them
    for (let i = o; i < o + P.count; i++) if (Math.hypot(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]) < 0.2) { const j = [i - 1, i + 1].find(j => j >= o && j < o + P.count && Math.hypot(this.n[j * 3], this.n[j * 3 + 1], this.n[j * 3 + 2]) > 0.2) ?? -1; for (let k = 0; k < 3; k++) this.n[i * 3 + k] = j < 0 ? +(k === 1) : this.n[j * 3 + k]; }
    if (this.solid && !back && g.type === 'LatheGeometry' && this.hollow(this.i.length - n)) { for (let i = this.i.length - n; i < this.i.length; i += 3) [this.i[i + 1], this.i[i + 2]] = [this.i[i + 2], this.i[i + 1]]; for (let i = o * 3; i < this.n.length; i++) this.n[i] = -this.n[i]; }
    if (back) { const d = P.count, a = o * 3, e = a + d * 3, b = this.i.length; for (let i = a; i < e; i++) { this.p.push(this.p[i] - this.n[i] * THICK); this.n.push(-this.n[i]); this.c.push(this.c[i]); } this.s.push(...this.s.slice(o * 4, (o + d) * 4)); this.u.push(...this.u.slice(o * 2, (o + d) * 2)); for (let i = b - n; i < b; i += 3) this.i.push(this.i[i] + d, this.i[i + 2] + d, this.i[i + 1] + d); }
    return this;
  }
  /** Was this closed shape, from this corner of the list on, drawn from the top to the bottom? Then its inside is out. */
  private hollow(from: number) { const P = this.p, q = this.i[from] * 3; let v = 0; for (let i = from; i < this.i.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => { const j = this.i[i + k] * 3; return [P[j] - P[q], P[j + 1] - P[q + 1], P[j + 2] - P[q + 2]]; }); v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return v < 0; }
  private m(x: number, y: number, z: number, r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)); }
  private few(n: number, least = 6) { return this.tiny ? 4 : this.far ? Math.max(least, n >> 1) : n; }
  /** A box whose edges are worn: they catch the light. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, feel: Feel, r?: V3, e = Math.min(0.012, Math.min(w, h, d) * 0.2)) { return this.add(this.far || Math.min(w, h, d) < 0.012 ? new THREE.BoxGeometry(w, h, d) : chamfered(w, h, d, e), c, feel, this.m(x, y, z, r)); }
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, c: string, feel: Feel, r?: V3, seg = 16, open = false) { return this.add(new THREE.CylinderGeometry(r0, r1, h, this.few(seg, 5), 1, open), c, feel, this.m(x, y, z, r)); }
  ball(x: number, y: number, z: number, r: number, c: Parameters<Craft['add']>[1], feel: Feel, seg = 10, s: V3 = [1, 1, 1], turn?: V3, to = Math.PI) { if (this.tiny) { if (r < 0.08) r *= 1.35; return this.add(new THREE.SphereGeometry(r, 4, 2, 0, Math.PI * 2, 0, to), c, feel, this.m(x, y, z, turn, s)); } seg = this.few(seg, 5); return this.add(new THREE.SphereGeometry(r, seg, Math.max(3, Math.round(seg * 0.62 * to / Math.PI)), 0, Math.PI * 2, 0, to), c, feel, this.m(x, y, z, turn, s)); }
  /** A shape turned on a wheel: points of its outline from the bottom to the top, as distance from the middle and height. */
  lathe(x: number, y: number, z: number, line: XY[], c: Parameters<Craft['add']>[1], feel: Feel, seg = 20, r?: V3, s?: V3) { if (this.tiny) line = line.filter((_, i) => i % 3 === 0 || i === line.length - 1); return this.add(new THREE.LatheGeometry(line.map(q => new THREE.Vector2(...q)), this.few(seg)), c, feel, this.m(x, y, z, r, s)); }
  tube(pts: V3[], r: number, c: string, feel: Feel, seg = 12, sides = 6) { if (this.far && r < (this.tiny ? 0.016 : 0.012)) return this; return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), this.tiny ? Math.min(3, pts.length - 1) : this.far ? Math.max(pts.length - 1, seg >> 1) : seg, r, this.tiny ? 3 : this.far ? 4 : sides), c, feel); }
  ring(x: number, y: number, z: number, R: number, r: number, c: string, feel: Feel, rot?: V3, seg = 20, sides = 6, arc = Math.PI * 2) { if (this.far && r < (this.tiny && R < 0.15 ? 0.03 : 0.008)) return this; return this.add(new THREE.TorusGeometry(R, r, this.tiny ? 3 : this.far ? 4 : sides, this.tiny ? 8 : this.few(seg), arc), c, feel, this.m(x, y, z, rot)); }
  /** A flat picture from the sheet. */
  print(x: number, y: number, z: number, w: number, h: number, cell: Cell, r?: V3, feel: Feel = 'print', tint = '#ffffff') { return this.add(new THREE.PlaneGeometry(w, h), tint, feel, this.m(x, y, z, r), cell); }
  /** A picture wrapped round something round. */
  wrap(x: number, y: number, z: number, r: number, h: number, cell: Cell, turn = 0, arc = Math.PI * 2) { return this.add(new THREE.CylinderGeometry(r, r, h, this.few(14), 1, true, turn - arc / 2, arc), '#ffffff', 'print', this.m(x, y, z), cell); }
  /** A surface given by a grid of points, smooth and seen from both sides. */
  cloth(nu: number, nv: number, at: (u: number, v: number) => V3, c: Parameters<Craft['add']>[1], feel: Feel = 'cloth', cell?: Cell) { if (this.tiny) { nu = Math.ceil(nu / 3); nv = Math.ceil(nv / 3); } const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position; for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.setXYZ(k++, ...at(i / nu, j / nv)); g.computeVertexNormals(); return this.add(g, c, feel, null, cell, this.solid); }
  /** An outline cut from a board of the given thickness, lying in the xy plane. */
  plate(pts: XY[], depth: number, x: number, y: number, z: number, c: string, feel: Feel, r?: V3, holes: XY[][] = []) { if (this.tiny) { holes = []; if (pts.length > 16) pts = pts.filter((_, i) => i % 5 === 0); } const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p)))); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return this.add(g, c, feel, this.m(x, y, z, r)); }
  /** Things worth drawing only for somebody who stands in front of them. */
  near(f: () => void) { if (!this.far) f(); return this; }
  /** Lets a bulb shine on everything made so far. It costs nothing later: how much light arrives is kept with each corner. */
  shine(x: number, y: number, z: number, power: number) { if (this.flip) x = -x;
    for (let i = 0, k = 2; i < this.p.length; i += 3, k += 4) { if (this.s[k + 1] === 6) continue; const a = x - this.p[i], b = y - this.p[i + 1], c = z - this.p[i + 2], d = Math.hypot(a, b, c) || 1, lean = (a * this.n[i] + b * this.n[i + 1] + c * this.n[i + 2]) / d, soft = this.s[k + 1] === 5 ? Math.abs(lean) * 0.75 + 0.25 : Math.max(0, lean * 0.85 + 0.15); this.s[k] = Math.min(Math.max(this.s[k], 0.85), this.s[k] + power * soft / (0.12 + d * d)); } return this;
  }
  parts(): Part[] {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('surf', f(this.s, 4));
    const N = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = this.n[i * 3 + k] * 127; g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setIndex(n < 65536 ? new THREE.Uint16BufferAttribute(this.i, 1) : new THREE.Uint32BufferAttribute(this.i, 1)); return [{ geometry: g, material: this.mat }];
  }
}

/** The one material for all of it. `map` is the painted sheet; anything without a picture reads its white spot. */
export function craftMaterial(map: THREE.Texture, solid = false): THREE.MeshStandardMaterial {
  const m = weather(new THREE.MeshStandardMaterial({ map, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6, metalness: 0, side: solid ? THREE.FrontSide : THREE.DoubleSide, shadowSide: THREE.BackSide }), { dirt: 0.24, bump: 0.0005 }), dirt = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    dirt.call(m, s, r); const fine = !coarse.bare;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; varying vec4 vSurf;').replace('#include <color_vertex>', '#include <color_vertex>\nvSurf=surf;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSurf;').replace('#include <color_fragment>', `#include <color_fragment>\nfloat eaten=0.,kind=vSurf.w;${fine ? `
      if(kind>.5&&kind<2.5){vec2 a=kind<1.5?vec2(vNP.x*.55,(vNP.y+vNP.z)*4.2):vec2(vNP.y*.55,(vNP.x+vNP.z)*4.2);vec4 w=nz(a*.9+.21);diffuseColor.rgb*=.5+.5*w.r+.45*smoothstep(.35,.75,w.g);}
      else if(kind>2.5&&kind<3.5){vec2 a=vec2(vNP.x+vNP.z*1.3,vNP.y+vNP.z*.7);vec4 w=nz(a*.47+.13),x=nz(a*2.1);float e=w.b*.55+x.r*.3+x.g*.15+.16*exp(-max(vNP.y,0.)*5.);eaten=smoothstep(.73,.79,e);diffuseColor.rgb*=.84+.28*w.g;diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.15,.066,.03),vec3(.05,.026,.018),x.g),eaten*.9);}
      else if(kind>3.5&&kind<4.5){vec4 w=nz(vec2(vNP.x+vNP.z,vNP.y)*vec2(.7,6.));diffuseColor.rgb*=.8+.3*w.r;}
      else if(kind>4.5&&kind<5.5){vec4 w=nz(vec2(vNP.x+vNP.y*.4,vNP.z+vNP.y)*.9);diffuseColor.rgb*=.78+.34*w.r;}` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(vSurf.x,.95,eaten);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=vSurf.y*(1.-eaten);')
      // a bulb is as bright as it is; what it shines on sends back its own colour
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=kind>5.5?vColor.rgb*3.4:diffuseColor.rgb*vec3(1.,.74,.44)*vSurf.z;');
  }; m.customProgramCacheKey = () => 'craft' + [coarse.on, coarse.bare]; return m;
}

/** Box with its edges taken off. */
export function chamfered(w: number, h: number, d: number, e: number) {
  const x = w / 2, y = h / 2, z = d / 2, X = x - e, Y = y - e, Z = z - e, p: number[] = [], n: number[] = [], ix: number[] = [];
  const face = (q: number[][], N: number[]) => { const o = p.length / 3, l = Math.hypot(...N), a = q[0], b = q[1], c = q[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], out = (u[1] * v[2] - u[2] * v[1]) * N[0] + (u[2] * v[0] - u[0] * v[2]) * N[1] + (u[0] * v[1] - u[1] * v[0]) * N[2] > 0; for (const k of q) { p.push(...k); n.push(N[0] / l, N[1] / l, N[2] / l); } ix.push(...(out ? [o, o + 1, o + 2] : [o, o + 2, o + 1])); if (q.length > 3) ix.push(...(out ? [o, o + 2, o + 3] : [o, o + 3, o + 2])); };
  for (const s of [-1, 1]) { face([[s * x, -Y, -Z], [s * x, Y, -Z], [s * x, Y, Z], [s * x, -Y, Z]], [s, 0, 0]); face([[-X, s * y, -Z], [X, s * y, -Z], [X, s * y, Z], [-X, s * y, Z]], [0, s, 0]); face([[-X, -Y, s * z], [X, -Y, s * z], [X, Y, s * z], [-X, Y, s * z]], [0, 0, s]);
    for (const t of [-1, 1]) { face([[s * x, t * Y, -Z], [s * X, t * y, -Z], [s * X, t * y, Z], [s * x, t * Y, Z]], [s, t, 0]); face([[s * x, -Y, t * Z], [s * X, -Y, t * z], [s * X, Y, t * z], [s * x, Y, t * Z]], [s, 0, t]); face([[-X, s * y, t * Z], [-X, s * Y, t * z], [X, s * Y, t * z], [X, s * y, t * Z]], [0, s, t]); for (const k of [-1, 1]) face([[s * x, t * Y, k * Z], [s * X, t * y, k * Z], [s * X, t * Y, k * z]], [s, t, k]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}
