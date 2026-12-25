// Deterministic world layout. The server uses it for collision, line of sight and validation; the client
// builds the visuals from exactly the same data, so nothing about the map ever has to be sent over the network.
import { Rng } from './rng';
import { WORLD_SEED } from './constants';

/** Solid axis-aligned box (metres). opaque=false boxes stop movement but not sight. */
export interface Box { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; see?: boolean }
/** Facing: 0:+z 1:+x 2:-z 3:-x */
export type Face = 0 | 1 | 2 | 3;
export interface Building { id: number; x: number; z: number; w: number; d: number; floors: number; style: number; color: number; accent: number; front: Face; shops: number; shopSeed: number; dest?: number; outer?: boolean }
export interface Prop { k: string; x: number; z: number; r: number; y?: number; v?: number; s?: number }
export interface HideSpot { id: number; kind: string; label: string; x: number; z: number; ox: number; oz: number; shop?: boolean }
export interface Wall { x0: number; z0: number; x1: number; z1: number; h: number; style: number }
export interface Stall { kind: 'chai' | 'panipuri' | 'juice' | 'vadapav' | 'fruit' | 'paan'; x: number; z: number; front: Face }
export interface Dest { id: number; name: string; doorX: number; doorZ: number; gateX: number; gateZ: number; building: number }
export interface Road { x0: number; z0: number; x1: number; z1: number; w: number; main: boolean; alongX: boolean }
export interface Ground { kind: 'park' | 'dirt' | 'paved'; x0: number; z0: number; x1: number; z1: number }
export interface Area { name: string; x: number; z: number }

export const CROSS = [70, 165, 250, 355, 450, 560, 645, 750, 850, 955, 1045, 1150, 1250];
export const LONG = [-150, -75, 0, 75, 150];
export const LONG_W = [7, 8, 16, 8, 7];
export const CROSS_W = 8;
export const BOUNDS = { x0: -46, z0: -157, x1: 1257, z1: 157 };
export const FLOOR_H = 3.1;
export const PLATFORM_Y = 0.9;
export const MAIN_LANES = [{ z: -3.1, dir: 1 }, { z: -6.2, dir: 1 }, { z: 3.1, dir: -1 }, { z: 6.2, dir: -1 }];
export const MAIN_X0 = 66, MAIN_X1 = 1254;
export const SIGNALS = [250, 560, 850, 1150];

/** The empty bus stand on the forecourt where the three friends begin. It opens towards +z. */
export const BUS_STAND = { x: 50, z: -31.2 };

export const AREA_NAMES = [
  ['Lotus Lake Road', 'Old Post Lane', 'Station Road (East)', 'Bazaar Gully', 'Bhaji Market'],
  ['Neem Tree Lane', 'Tailor Gully', 'Panipuri Corner', 'Mobile Repair Gully', 'Municipal School Road'],
  ['Coconut Lane', 'Water Tank Road', 'Vada Pav Junction', 'Cinema Gully', 'Cricket Maidan'],
  ['Mango Tree Lane', 'Rickshaw Stand Road', 'Highway Naka', 'Hardware Lane', 'Sunday Market'],
  ['Hilltop Road', 'Chawl No. 7', 'Tea Stall Circle', 'Garden Society Road', 'Talao Road'],
  ['Farm Side Road', 'Bungalow Lane', 'Big Banyan Stop', 'Sai Colony Road', 'Creek Road'],
];

export const PROP_BOX: Record<string, [number, number, number]> = { // length(x at r=0), width(z), height
  car_hatch: [4.0, 1.8, 1.45], car_sedan: [4.4, 1.8, 1.4], car_suv: [4.5, 1.9, 1.75], car_taxi: [4.4, 1.8, 1.5], covered_car: [4.4, 1.85, 1.4], truck: [6.4, 2.3, 2.7], bus: [9.5, 2.5, 3.0],
  auto: [2.7, 1.35, 1.72], scooter: [1.8, 0.65, 1.05], scooter_b: [1.8, 0.65, 1.05], motorcycle: [2.0, 0.7, 1.05],
  crates: [1.6, 1.1, 1.05], drum: [1.3, 1.3, 1.5], bin: [1.9, 0.75, 1.0], lamp: [0.24, 0.24, 6], pole: [0.34, 0.34, 8], tree: [0.6, 0.6, 5], palm: [0.44, 0.44, 7], barrier: [1.5, 0.6, 0.85],
  bench: [1.3, 0.55, 0.48], utility: [0.9, 0.55, 1.4], bricks: [1.8, 1.0, 0.95], pipe: [2.6, 1.3, 1.25], handcart: [2.2, 1.2, 0.95], signal: [0.26, 0.26, 4.5], bushes: [2.4, 1.3, 1.1], chairs: [0.6, 0.6, 0.8], signboard: [2.4, 0.2, 3], pot: [0.4, 0.4, 0.5],
};
const SEE_THROUGH = new Set(['lamp', 'pole', 'tree', 'palm', 'bench', 'scooter', 'scooter_b', 'motorcycle', 'signal', 'chairs', 'signboard', 'pot', 'handcart']);
const NO_COLLIDE = new Set(['chairs', 'pot', 'trash', 'boxes', 'bushes_deco', 'gas', 'planter']);

export class World {
  boxes: Box[] = []; buildings: Building[] = []; props: Prop[] = []; hides: HideSpot[] = []; walls: Wall[] = []; stalls: Stall[] = []; dests: Dest[] = [];
  roads: Road[] = []; grounds: Ground[] = []; areas: Area[] = []; autos: { x: number; z: number }[] = [];
  /** pedestrian circuits (rectangular sidewalk loops) */
  loops: { x0: number; z0: number; x1: number; z1: number }[] = [];
  spawns = { elrich: { x: -13.5, z: 24, yaw: 0 }, friends: [{ x: 47.9, z: -29.3, yaw: 0.25 }, { x: 50, z: -28.8, yaw: 0 }, { x: 52.1, z: -29.4, yaw: -0.25 }] };
  private cells = new Map<number, number[]>();
  private rng: Rng;

  constructor(seed = WORLD_SEED) {
    this.rng = new Rng(seed);
    this.makeRoads(); this.makeStation(); this.makeBlocks(); this.makeStreetFurniture();
    this.boxes.forEach((b, i) => this.index(b, i));
  }

  // ---------- spatial queries ----------
  private key(cx: number, cz: number) { return (cx + 64) * 4096 + (cz + 512); }
  private index(b: Box, i: number) { for (let cx = Math.floor(b.x0 / 12); cx <= Math.floor(b.x1 / 12); cx++) for (let cz = Math.floor(b.z0 / 12); cz <= Math.floor(b.z1 / 12); cz++) { const k = this.key(cx, cz); const c = this.cells.get(k); if (c) c.push(i); else this.cells.set(k, [i]); } }
  private seen = new Set<number>();
  near(x: number, z: number, r: number, fn: (b: Box) => void) {
    this.seen.clear();
    for (let cx = Math.floor((x - r) / 12); cx <= Math.floor((x + r) / 12); cx++) for (let cz = Math.floor((z - r) / 12); cz <= Math.floor((z + r) / 12); cz++) {
      const c = this.cells.get(this.key(cx, cz)); if (!c) continue;
      for (const i of c) if (!this.seen.has(i)) { this.seen.add(i); const b = this.boxes[i]; if (b.x1 > x - r && b.x0 < x + r && b.z1 > z - r && b.z0 < z + r) fn(b); }
    }
  }
  /** Fraction (0..1) along the segment where it first meets a box, or 1 when clear. */
  raycast(ax: number, ay: number, az: number, bx: number, by: number, bz: number, sight = true): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az; let best = 1; const done = new Set<number>();
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 6));
    for (let s = 0; s <= steps; s++) {
      const px = ax + dx * s / steps, pz = az + dz * s / steps;
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const c = this.cells.get(this.key(Math.floor(px / 12) + ox, Math.floor(pz / 12) + oz)); if (!c) continue;
        for (const i of c) {
          if (done.has(i)) continue; done.add(i); const b = this.boxes[i]; if (sight && b.see) continue;
          let t0 = 0, t1 = best;
          const ax_ = (o: number, d: number, lo: number, hi: number) => { if (Math.abs(d) < 1e-9) return o > lo && o < hi; let a = (lo - o) / d, c2 = (hi - o) / d; if (a > c2) [a, c2] = [c2, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c2); return t0 <= t1; };
          if (ax_(ax, dx, b.x0, b.x1) && ax_(ay, dy, b.y0, b.y1) && ax_(az, dz, b.z0, b.z1) && t0 < best) best = t0;
        }
      }
      if (best < 1 && best < (s - 2) / steps) break;
    }
    return best;
  }
  areaName(x: number, z: number): string {
    if (x < 66) return x < -6 ? 'Virar Station, Platform 1' : 'Virar Station Forecourt';
    let best = this.areas[0], d = 1e9; for (const a of this.areas) { const q = Math.hypot(a.x - x, (a.z - z) * 1.4); if (q < d) { d = q; best = a; } }
    return best.name;
  }
  onRoad(x: number, z: number): boolean { return x > 66 && (Math.abs(z) < 8 || CROSS.some(c => Math.abs(c - x) < 3.6) || (Math.abs(Math.abs(z) - 75) < 4 || Math.abs(Math.abs(z) - 150) < 3.5)); }

  // ---------- construction helpers ----------
  private box(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, see = false) { this.boxes.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y0, y1, ...(see ? { see: true } : {}) }); }
  private free(x: number, z: number, hw: number, hd: number, pad = 0.15): boolean {
    for (const b of this.boxes) if (b.y1 > 0.3 && b.y0 < 2.5 && b.x1 > x - hw - pad && b.x0 < x + hw + pad && b.z1 > z - hd - pad && b.z0 < z + hd + pad) return false; return true;
  }
  /** Adds a prop (and its collider) if it does not overlap something else. */
  prop(k: string, x: number, z: number, r = 0, force = false, extra: Partial<Prop> = {}): boolean {
    const d = PROP_BOX[k]; const q = Math.round(r / (Math.PI / 2)) & 1;
    if (d && !NO_COLLIDE.has(k)) {
      const hw = (q ? d[1] : d[0]) / 2, hd = (q ? d[0] : d[1]) / 2; if (!force && !this.free(x, z, hw, hd)) return false;
      this.box(x - hw, z - hd, x + hw, z + hd, 0, d[2], SEE_THROUGH.has(k));
    }
    this.props.push({ k, x, z, r, ...extra }); return true;
  }
  private hide(kind: string, label: string, x: number, z: number, ox: number, oz: number, shop = false) { this.hides.push({ id: this.hides.length, kind, label, x, z, ox, oz, ...(shop ? { shop: true } : {}) }); }
  private wall(x0: number, z0: number, x1: number, z1: number, h = 1.7, style = 0) { if (Math.hypot(x1 - x0, z1 - z0) < 0.6) return; this.walls.push({ x0, z0, x1, z1, h, style }); const t = 0.12; if (z0 === z1) this.box(x0, z0 - t, x1, z0 + t, 0, h); else this.box(x0 - t, z0, x0 + t, z1, 0, h); }
  private building(x0: number, z0: number, x1: number, z1: number, floors: number, front: Face, shops = 0, o: Partial<Building> = {}): Building {
    const r = this.rng; const b: Building = { id: this.buildings.length, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, floors, style: r.int(0, 3), color: r.int(0, 11), accent: r.int(0, 5), front, shops, shopSeed: r.int(0, 9999), ...o };
    this.buildings.push(b); this.box(x0, z0, x1, z1, 0, floors * FLOOR_H + 1); return b;
  }
  private stall(kind: Stall['kind'], x: number, z: number, front: Face): boolean {
    const q = front & 1, hw = q ? 0.7 : 1.15, hd = q ? 1.15 : 0.7; if (!this.free(x, z, hw, hd, 0.3)) return false;
    this.box(x - hw, z - hd, x + hw, z + hd, 0, 1.05); this.stalls.push({ kind, x, z, front }); return true;
  }

  // ---------- layout ----------
  private makeRoads() {
    LONG.forEach((z, i) => this.roads.push({ x0: 66, z0: z, x1: 1254, z1: z, w: LONG_W[i], main: i === 2, alongX: true }));
    CROSS.forEach(x => this.roads.push({ x0: x, z0: -153.5, x1: x, z1: 153.5, w: CROSS_W, main: false, alongX: false }));
    AREA_NAMES.forEach((col, i) => col.forEach((name, j) => this.areas.push({ name, x: 165 + i * 200, z: LONG[j] })));
  }

  private makeStation() {
    const P = PLATFORM_Y;
    // Platforms run north-south. Platform 1 opens into the station building; platform 2 is reached by the footbridge.
    this.box(-20, -120, -8, 120, 0, P, true); this.box(-44, -120, -34, 120, 0, P, true);
    // invisible safety barriers along the platform edges ("please stand behind the yellow line")
    this.box(-20.4, -120, -20.1, 120, 0, 4.2, true); this.box(-33.9, -120, -33.6, 120, 0, 4.2, true); this.box(-44.4, -120, -44.1, 120, 0, 4.2, true);
    this.box(-46, -121, 8, -119.8, 0, 4, true); this.box(-46, 119.8, 8, 121, 0, 4, true);
    // building halves either side of the entrance hall (z -8..8)
    this.box(-8, -44, 6, -8, 0, 8); this.box(-8, 8, 6, 44, 0, 8); this.box(-8, -8, 6, 8, 4.4, 8);
    for (const z of [-4, 4]) this.box(-1.2, z - 0.3, -0.6, z + 0.3, 0, 4.4);
    // steps from platform to hall and forecourt
    this.box(-8, -8, -7.4, 8, 0, 0.6, true); this.box(-7.4, -8, -6.8, 8, 0, 0.3, true);
    // side exits past the building: a fence with a gap and steps
    for (const s of [-1, 1]) { this.wall(-8, s < 0 ? -120 : 50, -8, s < 0 ? -50 : 120, 2.6, 3); this.box(-8, s * 47 - 3, -7.4, s * 47 + 3, 0, 0.6, true); this.box(-7.4, s * 47 - 3, -6.8, s * 47 + 3, 0, 0.3, true); }
    this.wall(-8, -120, 8, -120, 2.6, 3); this.wall(-8, 120, 8, 120, 2.6, 3);
    // footbridge: stairs up from both platforms, deck at 5.6 m
    const step = 0.36, n = 13, run = 0.62, top = P + n * step;
    for (let i = 0; i < n; i++) { this.box(-16.5, 60 + i * run, -12.5, 60 + (i + 1) * run, 0, P + (i + 1) * step, true); this.box(-41, 60 + i * run, -37, 60 + (i + 1) * run, 0, P + (i + 1) * step, true); }
    const dz = 60 + n * run;
    this.box(-42, dz, -11.5, dz + 3.4, top - 0.35, top, true);
    this.box(-42, dz + 3.4, -11.5, dz + 3.6, top, top + 1.1, true); this.box(-36.8, dz - 0.2, -16.7, dz, top, top + 1.1, true); this.box(-42.2, dz, -42, dz + 3.4, top, top + 1.1, true); this.box(-11.5, dz, -11.3, dz + 3.4, top, top + 1.1, true);
    for (const x of [-16.6, -12.4, -41.1, -36.9]) this.box(x - 0.06, 60, x + 0.06, dz, P, top + 1, true);
    // platform furniture
    for (const z of [-70, -45, -25, 12, 34, 52, 92]) { this.box(-14.4, z - 0.25, -13.9, z + 0.25, P, 5, true); }
    for (const z of [-58, -33, 18, 44, 80]) { this.props.push({ k: 'bench', x: -10, z, r: Math.PI / 2, y: P }); this.box(-10.3, z - 0.7, -9.7, z + 0.7, P, P + 0.48, true); }
    this.box(-11.5, -17.5, -9, -14.5, P, P + 2.5); // canteen
    this.hide('canteen', 'behind the platform canteen', -10.2, -13.6, -10.2, -13.4);
    // forecourt: rickshaw stand, stalls, name board
    this.grounds.push({ kind: 'paved', x0: 6, z0: -120, x1: 66, z1: 120 });
    for (let i = 0; i < 7; i++) { this.prop('auto', 24 + i * 3.6, 22, Math.PI / 2, true); }
    this.autos.push({ x: 35, z: 19.6 });
    for (let i = 0; i < 5; i++) this.prop(['scooter', 'motorcycle', 'scooter_b'][i % 3], 16 + i * 1.3, -30, Math.PI / 2, true);
    { const { x, z } = BUS_STAND; this.props.push({ k: 'busstand', x, z, r: 0 }); this.box(x - 3.5, z - 0.98, x + 3.5, z - 0.86, 0, 2.3); this.box(x - 2.4, z - 0.72, x + 2.4, z - 0.26, 0, 0.5, true); for (const s of [-1, 1]) this.box(x + s * 3.42 - 0.08, z + 0.72, x + s * 3.42 + 0.08, z + 0.88, 0, 2.6, true); this.prop('lamp', x - 5.6, z - 1.4, 0.8, true); } this.prop('car_taxi', 40, -34, 0, true); this.prop('bus', 40, 50, 0, true); this.prop('bus', 40, 58, 0, true); this.prop('car_hatch', 20, -44, Math.PI / 2, true, { v: 2 });
    this.stall('chai', 12, 14, 1); this.stall('vadapav', 12, -14, 1); this.stall('fruit', 30, -14, 2); this.stall('paan', 20, 34, 2);
    this.prop('barrier', 58, -11, Math.PI / 2, true); this.prop('barrier', 58, 11, Math.PI / 2, true);
    for (const z of [-60, -40, 40, 70, 92]) this.prop('tree', 58, z, 0, true, { v: this.rng.int(0, 3) });
    for (const z of [-22, 0, 27, 64]) this.prop('lamp', 54, z === 0 ? 14 : z, 0, true);
    this.prop('crates', 10, 30, 0, true); this.hide('crates', 'behind the parcel crates', 10, 30, 11.6, 30);
    this.prop('drum', 9, -36, 0, true); this.hide('drum', 'behind the water tank', 9, -36, 10.4, -36);
    // blocks north and south of the forecourt
    this.building(14, -118, 60, -84, 4, 0, 4); this.building(14, 100, 60, 119, 3, 2, 4);
    this.wall(6, -120, 6, -47, 2.2, 3); this.wall(6, 50, 6, 120, 2.2, 3);
  }

  private makeBlocks() {
    const r = this.rng; const destCols = [9, 10, 11], destRow: Record<number, number> = { 9: 3, 10: 0, 11: 1 }; // three possible homes
    for (let i = 0; i < CROSS.length - 1; i++) for (let j = 0; j < LONG.length - 1; j++) {
      const x0 = CROSS[i] + CROSS_W / 2 + 2.2, x1 = CROSS[i + 1] - CROSS_W / 2 - 2.2, z0 = LONG[j] + LONG_W[j] / 2 + 2.2, z1 = LONG[j + 1] - LONG_W[j + 1] / 2 - 2.2;
      this.loops.push({ x0: x0 - 1.1, z0: z0 - 1.1, x1: x1 + 1.1, z1: z1 + 1.1 });
      const inner = j === 1 || j === 2;
      if (destCols.includes(i) && destRow[i] === j) { this.society(x0, z0, x1, z1, destCols.indexOf(i)); continue; }
      const roll = r.next();
      if (inner) this.mixed(x0, z0, x1, z1, j === 1 ? 'z1' : 'z0');
      else if (roll < 0.36) this.chawl(x0, z0, x1, z1);
      else if (roll < 0.68) this.society(x0, z0, x1, z1);
      else if (roll < 0.82) this.maidan(x0, z0, x1, z1);
      else if (roll < 0.91) this.construction(x0, z0, x1, z1);
      else this.market(x0, z0, x1, z1);
    }
    // outer rows close the world without a visible edge
    for (const s of [-1, 1]) { let x = 66; while (x < 1262) { const w = r.range(12, 20); this.building(x, s > 0 ? 158 : -174, x + w - 0.6, s > 0 ? 174 : -158, r.int(2, 6), s > 0 ? 2 : 0, r.chance(0.5) ? 2 : 0, { outer: true }); x += w; } }
    { let z = -174; while (z < 170) { const w = r.range(12, 18); this.building(1258, z, 1276, z + w - 0.6, r.int(3, 6), 3, 1, { outer: true }); z += w; } }
  }

  /** A row of adjoining buildings along x with narrow walkable gaps every few plots. */
  private row(x0: number, x1: number, z0: number, z1: number, front: Face, floors: [number, number], shopP: number, plot: [number, number], gapP = 0.45) {
    const r = this.rng; let x = x0;
    while (x < x1 - 5) {
      let w = Math.min(r.range(plot[0], plot[1]), x1 - x); if (x1 - (x + w) < 5) w = x1 - x;
      const shops = r.chance(shopP) ? Math.max(1, Math.round(w / 4.2)) : 0; const b = this.building(x, z0, x + w, z1, r.int(floors[0], floors[1]), front, shops);
      if (shops && r.chance(0.42)) { const s = front === 0 ? 1 : -1, n = r.int(0, shops - 1), sx = x + (n + 0.5) * w / shops; this.hide('shop', 'inside the shop', sx, (front === 0 ? z1 : z0) - s * 1.0, sx, (front === 0 ? z1 : z0) + s * 0.75, true); (b as Building & { open?: number }).shopSeed = b.shopSeed - (b.shopSeed % 8) + n; }
      x += w; if (x < x1 - 6) x += r.chance(gapP) ? r.range(1.7, 3) : 0.02;
    }
  }
  private mixed(x0: number, z0: number, x1: number, z1: number, mainSide: 'z0' | 'z1') {
    const r = this.rng, dep = 13, back = 11, m = mainSide === 'z0';
    const a0 = m ? z0 : z1 - dep, b0 = m ? z1 - back : z0;
    const mid = r.range(x0 + 25, x1 - 25); // a guaranteed cut-through alley
    this.row(x0, mid - 1.6, a0, a0 + dep, m ? 2 : 0, [2, 5], 0.92, [9, 15]); this.row(mid + 1.6, x1, a0, a0 + dep, m ? 2 : 0, [2, 5], 0.92, [9, 15]);
    const mid2 = r.range(x0 + 20, x1 - 20);
    this.row(x0, mid2 - 1.4, b0, b0 + back, m ? 0 : 2, [1, 4], 0.35, [8, 13]); this.row(mid2 + 1.4, x1, b0, b0 + back, m ? 0 : 2, [1, 4], 0.35, [8, 13]);
    const c0 = m ? z0 + dep : z0 + back, c1 = m ? z1 - back : z1 - dep; // service courtyard between the two rows
    let x = x0 + 5; while (x < x1 - 12) { const w = r.range(8, 15); if (r.chance(0.62)) this.building(x, c0 + 4, x + w, c1 - 4, r.int(1, 3), r.pick([0, 2] as Face[]), 0); x += w + r.range(3, 5); }
    this.clutter(x0, c0 + 0.4, x1, c1 - 0.4, 9); this.spots(x0, c0 + 1, x1, c1 - 1, 2);
  }
  private chawl(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, rows = 4, h = (z1 - z0 - 3 * (rows - 1)) / rows;
    for (let k = 0; k < rows; k++) { const z = z0 + k * (h + 3), mid = r.range(x0 + 15, x1 - 15); this.row(x0, mid - 1.4, z, z + h, k % 2 ? 0 : 2, [1, 3], 0.22, [6, 10], 0.35); this.row(mid + 1.4, x1, z, z + h, k % 2 ? 0 : 2, [1, 3], 0.22, [6, 10], 0.35); if (k < rows - 1) this.clutter(x0, z + h + 0.2, x1, z + h + 2.8, 4, true); }
    this.spots(x0, z0, x1, z1, 3);
  }
  private society(x0: number, z0: number, x1: number, z1: number, dest?: number) {
    const r = this.rng, g = 3.2, gx = r.range(x0 + 22, x1 - 22), gx2 = r.range(x0 + 22, x1 - 22), gz = (z0 + z1) / 2;
    for (const [z, c] of [[z0, gx], [z1, gx2]] as const) { this.wall(x0, z, c - g, z, 1.9, 1); this.wall(c + g, z, x1, z, 1.9, 1); }
    for (const x of [x0, x1]) { this.wall(x, z0, x, gz - 2, 1.9, 1); this.wall(x, gz + 2, x, z1, 1.9, 1); }
    const W = x1 - x0, bw = 20, bd = 15; const towers: Building[] = [];
    for (const [cx, cz, f] of [[x0 + 5, z0 + 6, 0], [x1 - 5 - bw, z0 + 6, 0], [x0 + 5, z1 - 6 - bd, 2], [x1 - 5 - bw, z1 - 6 - bd, 2]] as [number, number, Face][]) if (towers.length < 3 || W > 80) towers.push(this.building(cx, cz, cx + bw, cz + bd, r.int(4, 7), f, 0, { style: 2 }));
    if (W > 88) { const cx = (x0 + x1) / 2; this.building(cx - 8, z0 + 8, cx + 8, z0 + 20, r.int(3, 5), 0, 0, { style: 2 }); }
    for (let k = 0; k < 6; k++) this.prop(r.pick(['car_hatch', 'car_sedan', 'car_suv', 'scooter', 'covered_car']), x0 + 30 + k * (W - 60) / 5, gz + r.pick([-5.5, 5.5]), 0, false, { v: r.int(0, 5) });
    for (let k = 0; k < 8; k++) this.prop(r.chance(0.7) ? 'tree' : 'palm', r.range(x0 + 2, x1 - 2), r.pick([z0 + 2.2, z1 - 2.2, gz + 9, gz - 9]), 0, false, { v: r.int(0, 3), s: r.range(0.85, 1.2) });
    this.clutter(x0 + 2, z0 + 2, x1 - 2, z1 - 2, 8); this.spots(x0 + 2, z0 + 2, x1 - 2, z1 - 2, 3);
    if (dest !== undefined) { const b = towers[dest === 1 ? 1 : 0]; b.dest = dest; b.floors = 6; const doorZ = b.front === 0 ? b.z + b.d / 2 + 0.9 : b.z - b.d / 2 - 0.9; this.dests.push({ id: dest, name: ['Garden Society, Wing A', 'Neem Tree CHS, Wing B', 'Bungalow Lane Apartments'][dest], doorX: b.x, doorZ, gateX: x0, gateZ: gz, building: b.id }); this.dests.sort((p, q) => p.id - q.id); }
  }
  private maidan(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.grounds.push({ kind: r.chance(0.5) ? 'park' : 'dirt', x0, z0, x1, z1 });
    for (const z of [z0, z1]) { this.wall(x0, z, cx - 4, z, 0.8, 2); this.wall(cx + 4, z, x1, z, 0.8, 2); } for (const x of [x0, x1]) { this.wall(x, z0, x, cz - 4, 0.8, 2); this.wall(x, cz + 4, x, z1, 0.8, 2); }
    this.props.push({ k: 'stumps', x: cx - 9, z: cz, r: 0 }, { k: 'stumps', x: cx + 9, z: cz, r: 0 }, { k: 'pitch', x: cx, z: cz, r: 0 });
    for (let k = 0; k < 20; k++) { const e = r.chance(0.5); this.prop('tree', e ? r.range(x0 + 2, x1 - 2) : r.pick([x0 + 3, x1 - 3, x0 + 9]), e ? r.pick([z0 + 3, z1 - 3, z0 + 8, z1 - 8]) : r.range(z0 + 3, z1 - 3), 0, false, { v: r.int(0, 3), s: r.range(0.95, 1.5) }); }
    for (let k = 0; k < 5; k++) this.prop('bench', r.range(x0 + 6, x1 - 6), r.pick([z0 + 1.6, z1 - 1.6]), 0);
    this.spots(x0 + 4, z0 + 3, x1 - 4, z1 - 3, 5, ['bushes', 'bushes', 'pipe', 'drum']);
  }
  private construction(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.grounds.push({ kind: 'dirt', x0, z0, x1, z1 });
    for (const z of [z0, z1]) { this.wall(x0, z, cx - 5, z, 2.3, 4); this.wall(cx + 5, z, x1, z, 2.3, 4); } for (const x of [x0, x1]) { this.wall(x, z0, x, cz - 4, 2.3, 4); this.wall(x, cz + 4, x, z1, 2.3, 4); }
    this.building(x0 + 8, z0 + 8, x0 + 28, z0 + 24, 5, 0, 0, { style: 9 }); this.building(x1 - 30, z1 - 26, x1 - 8, z1 - 9, 3, 2, 0, { style: 9 });
    this.prop('truck', cx + 4, cz - 7, 0); for (let k = 0; k < 14; k++) this.prop(r.pick(['bricks', 'pipe', 'drum', 'bricks']), r.range(x0 + 4, x1 - 4), r.range(z0 + 4, z1 - 4), r.pick([0, Math.PI / 2]));
    this.spots(x0 + 4, z0 + 3, x1 - 4, z1 - 3, 5, ['pipe', 'drum', 'crates']);
  }
  private market(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, kinds: Stall['kind'][] = ['fruit', 'juice', 'vadapav', 'fruit', 'panipuri', 'chai', 'paan'];
    this.grounds.push({ kind: 'paved', x0, z0, x1, z1 });
    this.row(x0, x1, z0, z0 + 10, 0, [1, 3], 1, [8, 12]); this.row(x0, x1, z1 - 10, z1, 2, [1, 3], 1, [8, 12]);
    for (let z = z0 + 18; z < z1 - 15; z += 8) for (let x = x0 + 6; x < x1 - 5; x += r.range(4.2, 7)) if (r.chance(0.85)) this.stall(r.pick(kinds), x, z, r.pick([0, 2] as Face[]));
    this.spots(x0 + 2, z0 + 12, x1 - 2, z1 - 12, 4, ['crates', 'drum']);
  }
  private clutter(x0: number, z0: number, x1: number, z1: number, n: number, tight = false) {
    const r = this.rng; for (let k = 0; k < n; k++) { const t = tight ? r.pick(['scooter', 'pot', 'boxes', 'trash', 'gas', 'chairs', 'planter']) : r.pick(['scooter', 'scooter_b', 'motorcycle', 'boxes', 'trash', 'bricks', 'drum', 'chairs', 'planter', 'crates', 'handcart']); const z = tight ? r.pick([z0 + 0.45, z1 - 0.45]) : r.range(z0 + 1, z1 - 1); this.prop(t, r.range(x0 + 1.5, x1 - 1.5), z, tight ? 0 : r.pick([0, Math.PI / 2]), false, { v: r.int(0, 5) }); }
  }
  private spots(x0: number, z0: number, x1: number, z1: number, n: number, kinds = ['crates', 'drum', 'bin', 'bushes', 'covered_car', 'handcart']) {
    const r = this.rng; const L: Record<string, string> = { crates: 'behind the crates', drum: 'behind the water tank', bin: 'behind the garbage bins', bushes: 'inside the bushes', covered_car: 'under the car cover', handcart: 'under the handcart', pipe: 'inside the cement pipe' };
    for (let k = 0, t = 0; k < n && t < 60; t++) { const kind = r.pick(kinds), x = r.range(x0 + 2, x1 - 2), z = r.range(z0 + 1.5, z1 - 1.5), d = PROP_BOX[kind]; const ox = x, oz = z + d[1] / 2 + 0.75; if (!this.free(ox, oz, 0.45, 0.4)) continue; if (this.prop(kind, x, z, 0)) { this.hide(kind, L[kind], x, z, ox, oz); k++; } }
  }

  private makeStreetFurniture() {
    const r = this.rng;
    // main-road divider with gaps at every junction
    for (let i = 0; i < CROSS.length - 1; i++) { const a = CROSS[i] + 9, b = CROSS[i + 1] - 9, m = (a + b) / 2; for (const [p, q] of [[a, m - 2.5], [m + 2.5, b]]) { this.box(p, -0.35, q, 0.35, 0, 0.62, true); this.props.push({ k: 'divider', x: (p + q) / 2, z: 0, r: 0, s: q - p }); } }
    for (const x of SIGNALS) for (const [dx, dz, rr] of [[-5.4, -9.2, 0], [5.4, 9.2, Math.PI]]) this.prop('signal', x + dx, dz, rr);
    // lamps, poles, trees and stalls on the kerb line (pedestrian loops run closer to the buildings)
    for (let x = 84; x < 1245; x += 27) for (const s of [-1, 1]) if (!CROSS.some(c => Math.abs(c - x) < 7)) this.prop('lamp', x, s * 8.5, s > 0 ? Math.PI : 0);
    LONG.forEach((lz, j) => { if (j === 2) return; const h = LONG_W[j] / 2 + 0.35; for (let x = 80; x < 1245; x += 31) if (!CROSS.some(c => Math.abs(c - x) < 7)) this.prop('pole', x, lz + h, 0); });
    const kinds: Stall['kind'][] = ['chai', 'panipuri', 'vadapav', 'juice', 'fruit', 'paan'];
    for (let i = 0; i < CROSS.length - 1; i++) {
      for (const s of [-1, 1]) { const x = r.range(CROSS[i] + 14, CROSS[i + 1] - 14); this.stall(r.pick(kinds), x, s * 9.0, s > 0 ? 2 : 0) && this.prop('chairs', x + 1.8, s * 9.2, 0, false); }
      // parked vehicles along the kerbs of the side roads
      for (const j of [0, 1, 3, 4]) for (let k = 0; k < 4; k++) { const s = r.pick([-1, 1]); this.prop(r.pick(['car_hatch', 'car_sedan', 'auto', 'scooter', 'motorcycle', 'car_suv', 'covered_car', 'truck', 'scooter_b']), r.range(CROSS[i] + 10, CROSS[i + 1] - 10), LONG[j] + s * (LONG_W[j] / 2 - 1.05), s > 0 ? Math.PI : 0, false, { v: r.int(0, 5) }); }
      if (i % 3 === 1) { const x = CROSS[i] + 12; for (let k = 0; k < 3; k++) this.prop('auto', x + k * 3.4, 7.1 + 1.9, 0); this.autos.push({ x: x + 3, z: 7.4 }); }
      for (const j of [1, 3]) if (r.chance(0.6)) this.prop(r.chance(0.5) ? 'tree' : 'palm', r.range(CROSS[i] + 9, CROSS[i + 1] - 9), LONG[j] - (LONG_W[j] / 2 + 0.4), 0, false, { v: r.int(0, 3) });
      if (r.chance(0.5)) this.prop('signboard', CROSS[i] + 6, 9.0, 0, false, { v: i });
    }
  }
}
