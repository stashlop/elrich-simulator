import * as THREE from 'three';
import { colourOf, FAR, isVehicle } from './vehicles';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../../shared/rng';
import { CROSS, CROSS_W, LONG, LONG_W, SIGNALS, FLOOR_H, RURAL_X, type Building, type Prop, type Wall, type World } from '../../../shared/world';
import { addBuilding, Side, type Extras } from './buildings';
import { col, GeoBuilder } from './GeoBuilder';
import { coarse, averageColor, type Mat } from './materials';
import type { PropLibrary } from './props';
import { buildStation, STATION } from './station';
import { board } from './signs';
import { many, settled, shade } from './draw';
import { Sight } from './Sight';
import { Water } from './water';
import { Grass } from './Grass';
import { addDivider, addStreet, addWall, cut } from './street';
import { pieceFar } from './pieces';
import { isStall, STALL_FAR, STALL_TINY } from './stalls';
import { isTree, TREE_FAR } from './trees';
import type { Front } from '../game/lights';

const CW = 62, X0 = -70, ZC = [-190, -113, -37, 37, 113, 190]; // sector columns (m) and rows
interface Sector { key: string; ix: number; iz: number; cx: number; cz: number; buildings: Building[]; props: Prop[]; walls: [Wall, Wall][]; near: THREE.Group | null; far: THREE.Group | null; box: [number, number, number, number, number] }
interface Batch { k: string; m: Float32Array; tint: Float32Array; n: number; size: Size; /** From here on the plain version is enough, and from there on the plainest; 0 for never. */ edge: number; last: number; /** Made in great detail: weak computers and phones change to the plain version sooner. */ fine: boolean; small: boolean; /** The shared meshes it goes into: three versions with shadows, three without. */ into: string[] }
interface Size { r: number; y0: number; y1: number }
interface Pool { meshes: THREE.InstancedMesh[]; cap: number; n: number; hash: number; last: number }
type Place = { x: number; y: number; z: number; r: number; s: number; tint?: THREE.Color };

/** Streams the 1.2 km town in sectors: full detail nearby, a light version further out, nothing beyond the fog or hidden behind buildings. */
export class City {
  readonly root = new THREE.Group(); private sectors: Sector[] = []; private job: Sector[] = []; private hideShops = new Map<string, boolean>(); signals: { m: THREE.Mesh; x: number }[] = []; nearR = 92; farR = 270; loaded = 0; readonly sight: Sight; private station: THREE.Group; private sizes = new Map<string, Size>(); private pools = new Map<string, Pool>(); private poolRoot = new THREE.Group(); private cover: Float32Array; readonly water: Water; readonly grass: Grass; /** Flat ground: left out of the mirrored picture, which it is drawn with. */ readonly flat: THREE.Object3D[];
  constructor(readonly world: World, readonly mats: Record<Mat, THREE.MeshStandardMaterial>, readonly lib: PropLibrary) {
    const map = new Map<string, Sector>(); const at = (x: number, z: number) => { const ix = Math.floor((x - X0) / CW); let iz = 0; while (iz < ZC.length - 2 && z > ZC[iz + 1]) iz++; const k = ix + '_' + iz; let s = map.get(k); if (!s) map.set(k, s = { key: k, ix, iz, cx: X0 + (ix + 0.5) * CW, cz: (ZC[iz] + ZC[iz + 1]) / 2, buildings: [], props: [], walls: [], near: null, far: null, box: [0, 0, 0, 0, 0] }); return s; };
    for (const b of world.buildings) at(b.x, b.z).buildings.push(b); for (const p of world.props) at(p.x, p.z).props.push(p); for (const s of world.stalls) at(s.x, s.z).props.push({ k: 'stall_' + s.kind + (Math.round(s.x * 3 + s.z) % 2 ? '2' : ''), x: s.x, z: s.z, r: s.front * Math.PI / 2 });
    for (const w of world.walls) for (const q of cut(w, x => X0 + (Math.floor((x - X0) / CW) + 1) * CW, z => ZC.find((e, i) => i > 0 && i < ZC.length - 1 && e > z) ?? 1e9)) at((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2).walls.push([q, w]);
    for (let x = 68; x < 1256; x += CW / 2) for (const z of LONG) at(x, z); // every stretch of road belongs to somebody
    this.sectors = [...map.values()]; this.sight = new Sight(world); this.cover = coverage(world.buildings);
    for (const s of this.sectors) { const B = s.box = [1e9, 1e9, -1e9, -1e9, 10] as Sector['box'], add = (x: number, z: number, hw: number, hd: number, h: number) => { B[0] = Math.min(B[0], x - hw); B[1] = Math.min(B[1], z - hd); B[2] = Math.max(B[2], x + hw); B[3] = Math.max(B[3], z + hd); B[4] = Math.max(B[4], h); }; for (const b of s.buildings) add(b.x, b.z, b.w / 2 + 2, b.d / 2 + 2, b.floors * FLOOR_H + 5); for (const [w] of s.walls) add((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2, (w.x1 - w.x0) / 2 + 0.3, (w.z1 - w.z0) / 2 + 0.3, w.h + 0.7); if (s.cx > 40) add(s.cx, LONG[s.iz], CW / 2, 10, 1); for (const p of s.props) add(p.x, p.z, p.k === 'divider' ? p.s! / 2 : 6, 6, 14); }
    for (const h of world.hides) if (h.shop) { const b = world.buildings.find(q => Math.abs(q.x - h.x) < q.w / 2 && Math.abs(q.z - h.z) < q.d / 2); if (b) this.hideShops.set(b.id + '_' + Math.floor((h.x - (b.x - b.w / 2)) / (b.w / b.shops)), true); }
    this.water = new Water(world, mats.dirt); this.grass = new Grass(world); const floor = this.ground(); this.flat = [floor, this.water.root, this.grass.mesh]; this.root.add(floor, this.water.root, this.grass.mesh, this.boards(), this.wires(), this.station = buildStation(world, mats, lib), this.poolRoot); this.makeSignals(); this.makeSigns(); settled(this.root);
  }

  /** The part of town being built at the moment. Its houses go up a few at a time, so that no frame has to wait for all of them. */
  private task: { s: Sector; far: boolean; g: Generator<void, THREE.Group> } | null = null;
  /** Call every frame, after `sight` has been aimed. Spends about 3 ms a frame on building, or as much as it takes for `budget` sectors behind a loading screen. */
  update(x: number, z: number, budget = 1) {
    this.job.length = 0; this.loaded = 0; const S = this.sight, far = (s: Sector) => Math.hypot(Math.max(0, Math.abs(s.cx - x) - CW / 2), Math.max(0, Math.abs(s.cz - z) - 38));
    for (const s of this.sectors) {
      const d = far(s), n = d < this.nearR, B = s.box, open = d < this.farR && (d < Math.max(24, S.keep) || S.open(B[0], B[1], B[2], B[3], B[4])), see = open && S.sees(B[0], B[1], B[2], B[3], 0, B[4]);
      if (s.near) s.near.visible = n && see; if (s.far) s.far.visible = see && !(n && s.near); if (open && (n ? !s.near : !s.far)) this.job.push(s); if (s.near || s.far) this.loaded++;
      if (d > this.farR + 90) this.drop(s); else if (d > this.nearR + 60 && s.near) { dispose(s.near); s.near = null; }
    }
    this.station.visible = S.sees(-60, -125, 10, 125, 0, 16) && x < this.farR; const left = this.job.length;
    if (left) {
      const cost = (s: Sector) => far(s) + (S.sees(s.box[0], s.box[1], s.box[2], s.box[3], 0, s.box[4]) ? 0 : 150), end = performance.now() + (budget > 1 ? budget * 16 : 3); let built = 0; this.job.sort((a, b) => cost(a) - cost(b));
      while (built < budget && (!built || performance.now() < end)) {
        let k = this.task; const want = this.job[built]; if (k && !this.job.includes(k.s)) k = this.task = null; if (k && k.far !== !(far(k.s) < this.nearR)) k = this.task = null;
        if (!k) { if (!want) break; const near = far(want) < this.nearR; /* something plain to look at while the detail is on its way */ if (near && !want.far && budget === 1) { this.place(want, true, finish(this.assemble(want, true))); if (performance.now() > end) break; } k = this.task = { s: want, far: !near, g: this.assemble(want, !near) }; }
        let r = k.g.next(); while (!r.done && performance.now() < end) r = k.g.next(); if (!r.done) break; this.place(k.s, k.far, r.value); this.task = null; built++;
      }
    }
    this.fronts.length = 0; if (this.station.visible) this.fronts.push(...STATION); for (const s of this.sectors) if (s.near?.visible) this.fronts.push(...s.near.userData.shine as Front[]);
    this.fillPools(); this.grass.update(x, z); return left;
  }
  /** Everything nearby that shines out onto the street, apart from the street lamps. */ readonly fronts: Front[] = [];
  /** The houses and walls within `r` metres of a point, as far as they are built in full. */
  solid(x: number, z: number, r: number) { const out: THREE.Object3D[] = []; for (const s of this.sectors) if (s.near && x > s.box[0] - r && x < s.box[2] + r && z > s.box[1] - r && z < s.box[3] + r) out.push(s.near); if (x < 12 + r) out.push(this.station); return out; }
  private place(s: Sector, far: boolean, g: THREE.Group) { if (far) { s.far = g; g.visible = !s.near; } else { if (s.far) s.far.visible = false; s.near = g; } this.root.add(settled(g)); }
  private size(k: string): Size { let q = this.sizes.get(k); if (!q) { const b = new THREE.Box3(); for (const p of this.lib.get(k)) { p.geometry.computeBoundingBox(); b.union(p.geometry.boundingBox!); } q = { r: Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)), y0: b.min.y, y1: b.max.y }; if (b.isEmpty()) q = { r: 0.1, y0: 0, y1: 0.1 }; this.sizes.set(k, q); } return q; }
  private use: (Pool | undefined)[] = [];
  /** Every kind of prop shares one instanced mesh per part. Each frame it is filled with only the props the player can see. */
  private fillPools() {
    const S = this.sight; for (const p of this.pools.values()) { p.n = 0; p.hash = 7; }
    for (const s of this.sectors) {
      const near = !!s.near?.visible, g = near ? s.near! : s.far?.visible ? s.far : null; if (!g) continue;
      for (const b of g.userData.inst as Batch[]) {
        const M = b.m, z = b.size, weak = coarse.on && b.fine, edge = b.edge * (weak ? 0.36 : 1), last = b.last * (weak ? 0.45 : 1), at = near && !NO_SHADOW.test(b.k) ? 0 : 3, use = this.use; for (let v = 0; v < 3; v++) use[v] = this.pools.get(b.into[at + v]);
        for (let i = 0; i < b.n; i++) {
          const o = i * 16, x = M[o + 12], y = M[o + 13], q = M[o + 14], sc = M[o + 5]; if (b.small && S.away(x, q) > 60) continue; if (!S.spot(x, q, z.r * sc, y + z.y0 * sc, y + z.y1 * sc)) continue;
          const away = edge > 0 ? S.away(x, q) : 0, v = edge > 0 && away > edge ? last > 0 && away > last ? 2 : 1 : 0; let into = use[v]; if (!into || into.n >= into.cap) into = use[v] = this.grow(b.into[at + v], b.k + '~'.repeat(v), into);
          for (const im of into.meshes) { const A = im.instanceMatrix.array, w = into.n * 16; for (let j = 0; j < 16; j++) A[w + j] = M[o + j]; if (im.instanceColor) { const C = im.instanceColor.array, v = into.n * 3; C[v] = b.tint[i * 3]; C[v + 1] = b.tint[i * 3 + 1]; C[v + 2] = b.tint[i * 3 + 2]; } } into.n++; into.hash = (Math.imul(into.hash, 31) + ((x * 64) | 0) * 7 + ((q * 64) | 0) * 13 + ((y * 8) | 0)) | 0;
        }
      }
    }
    for (const p of this.pools.values()) { const fresh = p.hash !== p.last; p.last = p.hash; for (const im of p.meshes) { im.count = p.n; im.visible = p.n > 0; if (fresh && p.n) { const M = im.instanceMatrix, C = im.instanceColor; M.clearUpdateRanges(); M.addUpdateRange(0, p.n * 16); M.needsUpdate = true; if (C) { C.clearUpdateRanges(); C.addUpdateRange(0, p.n * 3); C.needsUpdate = true; } } } }
  }
  private grow(key: string, k: string, old?: Pool): Pool {
    const cap = old ? old.cap * 2 : 24, meshes = this.lib.get(k).map((part, i) => { const im = new THREE.InstancedMesh(part.geometry, many(part.material, !!part.tint), cap), was = old?.meshes[i]; if (part.tint) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); if (was) { (im.instanceMatrix.array as Float32Array).set(was.instanceMatrix.array); if (im.instanceColor && was.instanceColor) (im.instanceColor.array as Float32Array).set(was.instanceColor.array); was.removeFromParent(); was.dispose(); } im.castShadow = key[0] === 's' && !part.material.transparent; im.receiveShadow = true; im.frustumCulled = false; im.matrixAutoUpdate = false; im.userData.k = k; /* what stands close by comes first, so that nothing behind it is worked out in vain */ if (key[0] === 's' && !k.endsWith('~') && !part.material.transparent) im.renderOrder = -1; shade(im, 'many'); this.poolRoot.add(im); return im; });
    const p: Pool = { cap, meshes, n: old?.n ?? 0, hash: old?.hash ?? 7, last: NaN }; this.pools.set(key, p); return p;
  }
  private drop(s: Sector) { if (s.near) { dispose(s.near); s.near = null; } if (s.far) { dispose(s.far); s.far = null; } }

  private *assemble(s: Sector, far: boolean): Generator<void, THREE.Group> {
    const g = new GeoBuilder(s.cx, s.cz), group = new THREE.Group(), inst = new Map<string, Place[]>(); group.position.set(s.cx, 0, s.cz);
    const put = (k: string, x: number, y: number, z: number, r: number, sc = 1, tint?: THREE.Color) => { /* no two doorsteps have the same plants */ if (k === 'pot') k += ['', '2', '3', '2', ''][Math.abs(Math.round(x * 13 + z * 7 + y * 5)) % 5]; const l = inst.get(k), p = { x, y, z, r, s: sc, tint }; if (l) l.push(p); else inst.set(k, [p]); };
    const ex: Extras = { prop: (k, x, y, z, r, sc) => { if (!far || k === 'tank') put(k, x, y, z, r, sc); }, openShop: (b, i) => this.hideShops.has(b.id + '_' + i), covered: (b, f) => this.cover[b.id * 4 + f], shines: (at, r, c) => { const t = c.clone(), m = Math.max(t.r, t.g, t.b); shine.push({ x: at[0], y: at[1], z: at[2], r, c: t.multiplyScalar(1 / m).lerp(TUBE, 0.35), k: 15 }); } }, shine: Front[] = [];
    for (const b of s.buildings) { addBuilding(g, b, ex, far); if (!far) yield; } for (const [w, whole] of s.walls) addWall(g, w, whole, far); if (!far) yield; addStreet(g, this.world, { x0: s.cx - CW / 2, z0: ZC[s.iz], x1: s.cx + CW / 2, z1: ZC[s.iz + 1] }, s.props, far);
    const SMALL = new Set(['pot', 'gas', 'trash', 'boxes', 'chairs', 'planter', 'bricks', 'drum', 'bin', 'bench', 'crates', 'stumps', 'pipe', 'reeds', 'swings', 'slide']);
    for (const p of s.props) {
      if (p.k === 'divider') { addDivider(g, p, far); continue; }
      if (far && (SMALL.has(p.k) || p.k.startsWith('stall_'))) continue; const r = new Rng((p.x * 31 + p.z * 17) | 0), k = p.k === 'tree' ? 'tree' + (p.v ?? 0) : p.k === 'pole' && Math.abs(Math.round(p.x * 7 + p.z)) % 5 === 0 ? 'pole_t' : p.k;
      put(k, p.x, p.y ?? 0, p.z, p.k === 'tree' || p.k === 'palm' || p.k === 'bushes' ? r.range(0, 6) : p.r, (p.s ?? 1) * (/scooter|motor/.test(k) ? 1 : 1), isVehicle(k) ? colourOf(k, p.v ?? r.int(0, 7), CAR_COL) : undefined);
    }
    if (far) g.flatten(m => averageColor(this.mats[m])); else yield;
    for (const { mat, geo } of g.pieces()) { if (!far) yield; const m = new THREE.Mesh(geo, this.mats[mat]); m.castShadow = !far && !SHEER.has(mat); m.renderOrder = mat === 'decal' ? 1 : mat === 'glow' ? 3 : 0; m.receiveShadow = true; group.add(m); }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const batches: Batch[] = []; for (const [k, l] of inst) { const size = this.size(k), b: Batch = { k, m: new Float32Array(l.length * 16), tint: new Float32Array(l.length * 3), n: l.length, size, edge: isVehicle(k) ? FAR : isTree(k) ? TREE_FAR : isStall(k) ? STALL_FAR : pieceFar(k), last: isStall(k) ? STALL_TINY : 0, fine: isStall(k) || pieceFar(k) > 0, small: size.y1 < 1.3 && size.r < 1.3, into: ['s|', 'f|'].flatMap(q => ['', '~', '~~'].map(v => q + k + v)) }; l.forEach((p, i) => { M.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.r), new THREE.Vector3(p.s, p.s, p.s)).toArray(b.m, i * 16); (p.tint ?? CAR_COL[0]).toArray(b.tint, i * 3); }); batches.push(b); } group.userData.inst = batches; if (!far) for (const p of s.props) { const t = p.k === 'shrine' ? SHRINE : p.k.startsWith('stall_') ? STALL : null; if (t) shine.push({ x: p.x + Math.sin(p.r + t.turn) * t.out, y: t.y, z: p.z + Math.cos(p.r + t.turn) * t.out, r: p.r + t.turn, c: t.c, k: t.k }); } group.userData.shine = shine;
    group.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; }); return group;
  }

  private ground(): THREE.Group {
    const w = this.world, G = new Layers(), r = new Rng(3); let g = G.at(NaN);
    g.floor('dirt', -8, -190, 1290, 190, -0.03, col('#b9a98f'), 0.18); g.floor('grass', RURAL_X, 153, 1160, 420, -0.01, MARSH, 0.2); g.floor('grass', RURAL_X, -190, 1290, -153, -0.01, LAWN, 0.2); g.floor('grass', 1160, 153, 1290, 190, -0.01, LAWN, 0.2);
    for (const q of w.roads) { const h = q.w / 2; if (q.alongX) g.floor(q.main ? 'asphalt' : 'lane', q.x0 - 4, q.z0 - h, q.x1 + 4, q.z0 + h, q.main ? 0.012 : 0.006, col(q.main ? '#c9c6c2' : '#cfcac2'), 0.16); else g.floor('lane', q.x0 - h, q.z0, q.x0 + h, q.z1, 0.0, col('#c8c4bd'), 0.16); }
    // pavements around each block; their kerbs are street.ts's work
    for (let i = 0; i < CROSS.length - 1; i++) for (let j = 0; j < LONG.length - 1; j++) { const x0 = CROSS[i] + CROSS_W / 2, x1 = CROSS[i + 1] - CROSS_W / 2, z0 = LONG[j] + LONG_W[j] / 2, z1 = LONG[j + 1] - LONG_W[j + 1] / 2, t = 2.2; g = G.at(x0); const c = col('#cbbfae'); if (x0 > RURAL_X) { for (const [a, b, d, e] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) g.floor('dirt', a, b, d, e, 0.014, col('#a8987c'), 0.3); continue; }
      for (const [a, b, d, e] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) g.floor('paver', a, b, d, e, 0.022, c, 0.4); }
    g = G.at(NaN); for (const q of w.grounds) if (q.kind !== 'water') g.floor(q.kind === 'park' || q.kind === 'marsh' ? 'grass' : q.kind === 'dirt' ? 'dirt' : 'tile', q.x0, q.z0, q.x1, q.z1, 0.016, q.kind === 'marsh' ? MARSH : q.kind === 'park' ? LAWN : col('#cfc4b2'), q.kind === 'paved' ? 0.42 : 0.2);
    // markings: lane dashes, zebra crossings, stop lines
    const y = 0.02, paint = col('#d8d4c8'); for (let x = 74; x < 1250; x += 6) for (const z of x > RURAL_X ? [-4.65, 0, 4.65] : [-4.65, 4.65]) if (!CROSS.some(c => Math.abs(c - x) < 7)) g.floor('mark', x, z - 0.07, x + 2.6, z + 0.07, y, paint);
    for (const c of CROSS) if (c <= RURAL_X || c >= 1150) for (const s of [-1, 1]) for (let z = -7.4; z < 7.6; z += 1.15) if (r.chance(0.94)) G.at(c).floor('mark', c + s * 5.6 - 1.4, z, c + s * 5.6 + 1.4, z + 0.55, y, col('#d9d5ca', r.range(0.75, 1)));
    const out = new THREE.Group(); for (const { mat, geo, under } of G.build()) { const m = new THREE.Mesh(geo, behind(this.mats[mat], under)); m.receiveShadow = true; out.add(m); } return out;
  }
  /** Frames and posts of the big boards. */
  private boards(): THREE.Group {
    const G = new Chunks();
    for (const s of this.world.signs) { const g = G.at(s.x), x = s.face & 1, hw = s.w / 2, y0 = s.y - s.h / 2, y1 = s.y + s.h / 2; const F = new Side(g, { x: s.x, z: s.z, w: x ? 0.1 : s.w, d: x ? s.w : 0.1 }, s.face), e = col('#6d7274'), e2 = Math.min(0.09, s.h * 0.08); g.box('metal', s.x - (x ? 0.05 : hw), y0, s.z - (x ? hw : 0.05), s.x + (x ? 0.05 : hw), y1, s.z + (x ? hw : 0.05), col('#2b2d30'), 0.3, ''); for (const [a, b, c, d] of [[-hw, y0, hw, y0 + e2], [-hw, y1 - e2, hw, y1], [-hw, y0, -hw + e2, y1], [hw - e2, y0, hw, y1]]) F.box('metal', a, b, 0, c, d, 0.05, e); if (s.w > 5) for (let u = -hw + 1.2; u < hw; u += 2.6) { F.tube('metal', [[u, y1, 0], [u, y1 + 0.22, 0.3], [u, y1 + 0.2, 0.62]], 0.018, col('#3a3a3a'), 5); F.box('metal', u - 0.12, y1 + 0.13, 0.55, u + 0.12, y1 + 0.2, 0.72, col('#3a3a3a'), 0.35, '+'); } if (s.posts) for (const q of [-hw, hw]) { const a = s.x + (x ? 0 : q), b = s.z + (x ? q : 0); g.box('metal', a - 0.1, 0, b - 0.1, a + 0.1, y1 + 0.1, b + 0.1, col('#8d9296')); g.block('concrete', a - 0.24, 0, b - 0.24, a + 0.24, 0.22, b + 0.24, col('#8f897e'), 0.03); } }
    const out = new THREE.Group(); for (const { mat, geo } of G.build()) { const m = new THREE.Mesh(geo, this.mats[mat]); m.receiveShadow = m.castShadow = mat !== 'sign'; out.add(m); } return out;
  }
  /** Sagging overhead cables between the electric poles. */
  private wires(): THREE.LineSegments {
    const p: number[] = [], poles = this.world.props.filter(q => q.k === 'pole').sort((a, b) => a.z - b.z || a.x - b.x); for (let i = 1; i < poles.length; i++) { const a = poles[i - 1], b = poles[i]; if (a.z !== b.z || b.x - a.x > 95) continue; [-0.85, -0.35, 0.35, 0.85, 0.1, 0.16].forEach((o, w) => { const y = w > 3 ? 6.3 - (w - 4) * 0.35 : 7.45, sag = (b.x - a.x) * (0.02 + w * 0.004), n = 8; let px = a.x, py = y; for (let k = 1; k <= n; k++) { const t = k / n, x = a.x + (b.x - a.x) * t, yy = y - sag * 4 * t * (1 - t); p.push(px, py, a.z + o, x, yy, a.z + o); px = x; py = yy; } }); }
    // a few loose lines from every pole to the houses beside it
    const r = new Rng(8), houses = this.world.buildings.filter(b => b.style !== 9); for (const a of poles) { let left = 3; for (const b of houses) { const z = a.z > b.z ? b.z + b.d / 2 : b.z - b.d / 2, x = Math.max(b.x - b.w / 2 + 0.4, Math.min(b.x + b.w / 2 - 0.4, a.x + r.range(-7, 7))); if (Math.abs(a.x - b.x) > b.w / 2 + 6 || Math.abs(a.z - z) > 13 || Math.abs(a.z - z) < 0.6 || !left--) continue; const top = Math.min(b.floors * FLOOR_H, r.range(3.4, 7)); for (let w = 0; w < 2; w++) { let q = [a.x, 6.5 - w * 0.2, a.z]; for (let k = 1; k <= 6; k++) { const t = k / 6, n = [a.x + (x + w * 0.2 - a.x) * t, 6.5 - w * 0.2 + (top - 6.5) * t - (0.7 + w * 0.3) * 4 * t * (1 - t) * 0.5, a.z + (z - a.z) * t]; p.push(...q, ...n); q = n; } } if (left <= 0) break; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x151515, transparent: true, opacity: 0.75 }));
  }
  private makeSignals() { const g = new THREE.CircleGeometry(0.115, 16); for (const x of SIGNALS) for (const [dx, dz, rr] of [[-5.4, -9.2, 0], [5.4, 9.2, Math.PI]]) for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: ['#ff2a1c', '#ffb01f', '#22e06a'][i] })); m.position.set(x + dx, 4.32 - i * 0.31, dz + Math.cos(rr) * 0.29); m.rotation.y = rr; m.userData.i = i; this.root.add(m); this.signals.push({ m, x }); } }
  setSignal(state: string) { const n = state === 'red' ? 0 : state === 'amber' ? 1 : state === 'green' ? 2 : -1; for (const s of this.signals) s.m.visible = s.m.userData.i === n; }
  private makeSigns() {
    for (const s of this.world.signs) { const w = 1024, h = Math.max(100, Math.round(w * s.h / s.w)), t = board([{ t: s.mr, px: h * 0.42, y: 0.33, dev: true }, { t: s.en, px: h * 0.4, y: 0.74, dev: s.w > 15 }], w, h, s.bg, s.fg), m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: s.posts ? 0.1 : 0.22, roughness: 0.55, color: '#bdb6a8' })); m.rotation.y = s.face * Math.PI / 2; m.position.set(s.x + [0, 1, 0, -1][s.face] * 0.06, s.y, s.z + [1, 0, -1, 0][s.face] * 0.06); this.root.add(m); }
    { const t = board([{ t: 'CCTV', px: 120, y: 0.36 }, { t: 'तुमच्यावर नजर आहे', px: 54, y: 0.78, dev: true }], 512, 256, '#174a8c', '#ffffff'), face = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5 }), grey = new THREE.MeshStandardMaterial({ color: '#d5d8da', roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#15181b', roughness: 0.25 }), led = new THREE.MeshBasicMaterial({ color: '#ff2a1c' });
      const parts = new Map<THREE.Material, THREE.BufferGeometry[]>(); // every camera in town is drawn in four pieces altogether
      for (const c of this.world.cctv) { const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, tilt = 0) => { const l = parts.get(m) ?? []; l.push(geo.rotateZ(tilt).translate(c.x + x, y, c.z + z)); parts.set(m, l); }; put(new THREE.PlaneGeometry(0.84, 0.42), face, 0, 2.05, 0.19); put(new THREE.BoxGeometry(0.9, 0.48, 0.03), dark, 0, 2.05, 0.165); for (const s of [-1, 1]) { put(new THREE.BoxGeometry(0.5, 0.05, 0.05), grey, s * 0.3, 3.02, 0.05); put(new THREE.BoxGeometry(0.42, 0.17, 0.17), grey, s * 0.62, 2.9, 0.08, s * -0.22); put(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12).rotateZ(Math.PI / 2), dark, s * 0.83, 2.85, 0.08); put(new THREE.SphereGeometry(0.018, 6, 5), led, s * 0.5, 3.03, 0.17); } }
      for (const [m, l] of parts) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = m === grey; this.root.add(o); } }
    // direction boards at junctions, plus the society name over each possible home
    for (const p of this.world.props) if (p.k === 'busstand') { const t = board([{ t: 'बस थांबा  ·  BUS STAND', px: 96, y: 0.34 }, { t: 'FIRST BUS 5:40 AM', px: 52, y: 0.76 }], 1024, 220, '#a7362b', '#fff3dc'), m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.6), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.6 })); m.position.set(p.x, 2.78, p.z + 1.205); this.root.add(m); }
    for (const p of this.world.props) if (p.k === 'signboard') { const nx = this.world.areaName(p.x + 90, 0), t = board([{ t: '↑ ' + nx, px: 74, y: 0.3 }, { t: `घर ${(7 * (1 - (p.x - 60) / 1200)).toFixed(1)} KM`, px: 78, y: 0.7, dev: true }], 768, 300, '#0f6a40', '#ffffff'); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 0.94), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })); m.position.set(p.x, 2.5, p.z + 0.045); this.root.add(m); const n = m.clone(); n.rotation.y = Math.PI; n.position.z = p.z - 0.035; this.root.add(n); }
    for (const d of this.world.dests) { const b = this.world.buildings[d.building], f = b.front === 0 ? 1 : -1, t = board([{ t: d.name.toUpperCase(), px: 88, y: 0.38 }, { t: 'सहकारी गृहनिर्माण संस्था मर्यादित', px: 56, y: 0.74, dev: true }], 1024, 220, '#5a1f16', '#f3d9a0'); const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.3), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })); m.position.set(d.doorX, 3.55, b.z + f * (b.d / 2 + 0.16)); m.rotation.y = f > 0 ? 0 : Math.PI; this.root.add(m); }
  }
}
/** How high the neighbour standing wall to wall against each side of each house reaches, four numbers a house. */
function coverage(all: Building[]) { const out = new Float32Array(all.length * 4), at = new Map(all.map(b => [b.id, b])); if (at.size !== all.length) throw new Error('House numbers must be unique');
  for (const b of all) for (const q of all) { if (q === b || q.style === 9 || Math.abs(q.x - b.x) > (q.w + b.w) / 2 + 1 || Math.abs(q.z - b.z) > (q.d + b.d) / 2 + 1) continue; const h = q.floors * FLOOR_H + 0.35 + (q.style === 4 ? 0 : 0.85), inZ = q.z - q.d / 2 < b.z - b.d / 2 + 0.3 && q.z + q.d / 2 > b.z + b.d / 2 - 0.3, inX = q.x - q.w / 2 < b.x - b.w / 2 + 0.3 && q.x + q.w / 2 > b.x + b.w / 2 - 0.3, dx = Math.abs(q.x - b.x) - (q.w + b.w) / 2, dz = Math.abs(q.z - b.z) - (q.d + b.d) / 2; const f = inZ && dx < 0.4 ? (q.x > b.x ? 1 : 3) : inX && dz < 0.4 ? (q.z > b.z ? 0 : 2) : -1; if (f >= 0) out[b.id * 4 + f] = Math.max(out[b.id * 4 + f], h); } return out; }
/** Geometry split into 150 m stretches of town; at(NaN) is for pieces that run the whole length. */
/** Heights of the flat ground, lowest first. They lie millimetres apart, too close for the depth buffer to tell from every distance. */
const LEVELS = [-0.03, -0.01, 0, 0.006, 0.012, 0.014, 0.016, 0.02, 0.022, 0.024];
/** Ground sorted by height, so that each layer can be pushed back behind the ones above it. */
class Layers {
  private l = LEVELS.map(() => new Chunks());
  at(x: number) { return { floor: (m: Mat, x0: number, z0: number, x1: number, z1: number, y: number, c?: THREE.Color, uv?: number) => { const i = LEVELS.indexOf(y); if (i < 0) throw new Error('No ground layer at height ' + y); this.l[i].at(x).floor(m, x0, z0, x1, z1, y, c, uv); }, }; }
  build() { return this.l.flatMap((c, i) => c.build().map(q => ({ ...q, under: LEVELS.length - 1 - i }))); }
}
/** Runs a job to its end in one go. */
function finish<T>(g: Generator<void, T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }
const pushed = new Map<string, THREE.Material>();
/** The same material, drawn as if it were a little further away. Without this, road paint and paving flicker or vanish. */
function behind(m: THREE.MeshStandardMaterial, k: number): THREE.Material { if (!k) return m; const key = m.uuid + k; let q = pushed.get(key); if (!q) { q = m.clone(); q.onBeforeCompile = m.onBeforeCompile; q.customProgramCacheKey = m.customProgramCacheKey; q.polygonOffset = true; q.polygonOffsetFactor = k * 0.5; q.polygonOffsetUnits = k * 2; /* the land and sea are pushed back further still, by FAR_BACK */ pushed.set(key, q); } return q; }
class Chunks { private m = new Map<number, GeoBuilder>(); at(x: number) { const k = Number.isNaN(x) ? -99 : Math.floor(x / 150); let g = this.m.get(k); if (!g) this.m.set(k, g = new GeoBuilder()); return g; } build() { return [...this.m.values()].flatMap(g => g.build()); } }
const MARSH = new THREE.Color(0.62, 0.95, 0.3), LAWN = new THREE.Color(0.6, 1.0, 0.36);
const CAR_COL = ['#e6e3dc', '#9aa0a5', '#7d1f1c', '#24466e', '#303236', '#c3c5c6', '#55683a', '#cdb892'].map(c => new THREE.Color(c));
/** Surfaces too thin, too flat or too bright to throw a shadow. */
/** Light of a shop's tube, a stall's bulb and the lamps of a little temple. */
const TUBE = new THREE.Color('#fff0d8'), STALL = { y: 2.25, out: 0.3, turn: 0, k: 11, c: new THREE.Color('#ffdba6') }, SHRINE = { y: 1.5, out: 0.75, turn: Math.PI / 2, k: 6, c: new THREE.Color('#ffa45c') };
const SHEER = new Set<Mat>(['glass', 'pane', 'lit', 'sign', 'goods', 'decal', 'mark', 'glow']);
const NO_SHADOW = /pot|gas|trash|ac$|dish|carton|pcrate/;
export { CAR_COL };
function dispose(g: THREE.Group) { g.removeFromParent(); g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose(); else m.geometry.dispose(); }); }
