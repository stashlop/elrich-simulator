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
export interface Ground { kind: 'park' | 'dirt' | 'paved' | 'marsh' | 'water'; x0: number; z0: number; x1: number; z1: number }
export interface Area { name: string; x: number; z: number }
/** A lettered board. On posts it is a gate or a road gantry, otherwise it hangs on a building. */
export interface Sign { mr: string; en: string; x: number; y: number; z: number; face: Face; w: number; h: number; bg: string; fg: string; posts?: boolean }

export const CROSS = [70, 165, 250, 355, 450, 560, 645, 750, 850, 955, 1045, 1150, 1250];
export const LONG = [-150, -75, 0, 75, 150];
export const LONG_W = [7, 8, 16, 8, 7];
export const CROSS_W = 8;
export const BOUNDS = { x0: -46, z0: -157, x1: 1257, z1: 157 };
export const FLOOR_H = 3.1;
export const PLATFORM_Y = 0.9;
export const MAIN_LANES = [{ z: -3.1, dir: 1 }, { z: -6.2, dir: 1 }, { z: 3.1, dir: -1 }, { z: 6.2, dir: -1 }];
export const MAIN_X0 = 66, MAIN_X1 = 1254;
export const SIGNALS = [165, 355, 560, 750];
/** From here on the town is behind you: no kerbs, no divider, few lamps. */
export const RURAL_X = 850;
/** The stream that Agashi Road crosses just before the open fields. */
export const CREEK = { x0: 861, x1: 875 };

/** The walk follows the real road out of Virar West: Agashi Road, Chhatrapati Shivaji Road, Bolinj Naka, then Agashi Road
 *  through open fields. Its 3.87 km are squeezed to 1.2 km here, keeping every place in its real order and on its real side
 *  (-z is left of the walk). Collision needs a straight grid, so the bends live in `bend`, which the maps use. */
export const ROUTE_M = 3870, ROUTE_SCALE = 1190 / ROUTE_M;
export const routeKm = (x: number) => Math.max(0, Math.min(ROUTE_M, (x - 66) / ROUTE_SCALE)) / 1000;
const TURNS: [number, number, number][] = [[580, 750, 0.813], [830, 1000, 0.717]], HEAD0 = 2.48; // [from x, to x, radians to the right]
/** Direction of the road on a north-up map at x: 0 is east, positive turns clockwise. */
export const bend = (x: number) => TURNS.reduce((a, [p, q, t]) => a + t * Math.max(0, Math.min(1, (x - p) / (q - p))), HEAD0);

/** The empty bus stand on the forecourt where the friends begin. It opens towards +z. */
export const BUS_STAND = { x: 50, z: -31.2 };

/** Road and locality names at each distance along the walk, one per long road from left to right. Most are real (OpenStreetMap). */
export const AREA_NAMES: [number, string[]][] = [
  [120, ['Virar ST Stand', 'ST Stand Road', 'Agashi Road, Station End', 'Viva College Road', 'Ram Mandir Road']],
  [290, ['Virat Nagar', 'Virat Nagar Road', 'Agashi Road, Science Garden', 'Tirupati Nagar Road', 'Mangalwar Bazaar']],
  [420, ['Yashwant Nagar Road', 'MHADA Ground', 'Chhatrapati Shivaji Road', 'Premium Park Road', 'Central Park Ground']],
  [545, ['Virar Garden Road South', 'Virar Garden Road', 'Shivaji Road, Gokul Township', 'Gokul Township', 'Gokul Township North']],
  [650, ['Chawlapath Ali', 'Christian Ali Road', 'Shivaji Road, Bolinj', 'Bolinj Village', 'Bolinj North']],
  [755, ['Bolinj Nanbhat Road', 'Bolinj Sopara Road', 'Bolinj Naka', 'Padmavati Nagar Road', 'Padmavati Nagar']],
  [870, ['Navapur Umbergothan Road', 'Creek Lane', 'Agashi Road, Creek Bridge', 'Creek Track', 'Creek Fields']],
  [980, ['Nandakhal', 'Nandakhal Road', 'Agashi Road, Open Fields', 'Marsh Track', 'The Marsh']],
  [1095, ['Coconut Wadi', 'Coconut Wadi Lane', 'Agashi Road, Long Straight', 'Field Track', 'The Far Marsh']],
  [1205, ['Chalpeth Road', 'Agashi Wadi', 'Agashi', 'Agashi Village Lane', 'Agashi North']],
];
/** What stands in each block, station to Agashi, left (-z) to right (+z). */
type Plot = 'depot' | 'mixed' | 'low' | 'chawl' | 'society' | 'tall' | 'ground' | 'garden' | 'construction' | 'market' | 'wadi' | 'marsh' | 'home0' | 'home1' | 'home2';
const PLAN: [Plot, Plot, Plot, Plot][] = [
  ['depot', 'mixed', 'mixed', 'ground'], ['chawl', 'mixed', 'mixed', 'chawl'], ['ground', 'mixed', 'garden', 'market'], ['society', 'ground', 'mixed', 'ground'],
  ['society', 'mixed', 'tall', 'tall'], ['chawl', 'mixed', 'tall', 'construction'], ['construction', 'low', 'low', 'chawl'], ['wadi', 'low', 'society', 'society'],
  ['wadi', 'wadi', 'marsh', 'marsh'], ['home0', 'wadi', 'marsh', 'marsh'], ['wadi', 'home1', 'marsh', 'marsh'], ['wadi', 'low', 'wadi', 'home2'],
];
/** Public grounds and parks, by column_row of PLAN. */
const GROUNDS: Record<string, [string, string]> = { '0_3': ['बाबा मैदान', 'BABA GROUND'], '2_0': ['विराट नगर उद्यान', 'VIRAT NAGAR PARK'], '3_1': ['म्हाडा मैदान', 'MHADA GROUND'], '3_3': ['सेंट्रल पार्क मैदान', 'CENTRAL PARK GROUND'] };
/** The hospitals that really line this road, by kind only: [x, side, Marathi, English]. */
const CLINICS: [number, number, string, string][] = [[139, -1, 'बाल रुग्णालय', "CHILDREN'S HOSPITAL"], [150, 1, 'कान नाक घसा रुग्णालय', 'ENT HOSPITAL'], [206, -1, 'नेत्रालय', 'EYE HOSPITAL'], [230, 1, 'प्रसूतिगृह', 'MATERNITY HOME'], [270, -1, 'रुग्णालय व आय.सी.यू.', 'HOSPITAL & ICU'], [292, -1, 'अस्थिरोग रुग्णालय', 'ORTHOPAEDIC HOSPITAL'], [418, 1, 'बाल रुग्णालय', "CHILDREN'S HOSPITAL"], [522, -1, 'रुग्णालय', 'HOSPITAL'], [590, -1, 'नर्सिंग होम', 'NURSING HOME'], [738, -1, 'मेडिकल स्टोअर्स', '24 HOUR MEDICAL STORE']];

export const PROP_BOX: Record<string, [number, number, number]> = { // length(x at r=0), width(z), height
  car_hatch: [4.0, 1.8, 1.45], car_sedan: [4.4, 1.8, 1.4], car_suv: [4.5, 1.9, 1.75], car_taxi: [4.4, 1.8, 1.5], covered_car: [4.4, 1.85, 1.4], truck: [6.4, 2.3, 2.7], bus: [9.5, 2.5, 3.0],
  auto: [2.7, 1.35, 1.72], scooter: [1.8, 0.65, 1.05], scooter_b: [1.8, 0.65, 1.05], motorcycle: [2.0, 0.7, 1.05],
  crates: [1.6, 1.1, 1.05], drum: [1.3, 1.3, 1.5], bin: [1.9, 0.75, 1.0], lamp: [0.24, 0.24, 6], pole: [0.34, 0.34, 8], tree: [0.6, 0.6, 5], palm: [0.44, 0.44, 7], barrier: [1.5, 0.6, 0.85],
  bench: [1.3, 0.55, 0.48], utility: [0.9, 0.55, 1.4], bricks: [1.8, 1.0, 0.95], pipe: [2.6, 1.3, 1.25], handcart: [2.2, 1.2, 0.95], signal: [0.26, 0.26, 4.5], bushes: [2.4, 1.3, 1.1], chairs: [0.6, 0.6, 0.8], signboard: [2.4, 0.2, 3], shrine: [1.8, 1.8, 2.6], swings: [3.4, 1.6, 2.3], slide: [3.6, 0.9, 1.9], pot: [0.4, 0.4, 0.5],
};
const SEE_THROUGH = new Set(['lamp', 'pole', 'tree', 'palm', 'bench', 'scooter', 'scooter_b', 'motorcycle', 'signal', 'chairs', 'signboard', 'pot', 'handcart', 'swings', 'slide']);
/** What the small things without a collider cover on the ground: x0, z0, x1, z1 from their middle. */
const LOOSE: Record<string, [number, number, number, number]> = { chairs: [-0.3, -0.31, 1.14, 0.68], pot: [-0.4, -0.35, 0.41, 0.39], trash: [-0.32, -0.28, 0.32, 0.28], boxes: [-0.28, -0.21, 0.8, 0.4], gas: [-0.21, -0.2, 0.21, 0.2], planter: [-0.94, -0.36, 0.8, 0.42] };
const NO_COLLIDE = new Set(['chairs', 'pot', 'trash', 'boxes', 'bushes_deco', 'gas', 'planter']);

export class World {
  boxes: Box[] = []; buildings: Building[] = []; props: Prop[] = []; hides: HideSpot[] = []; walls: Wall[] = []; stalls: Stall[] = []; dests: Dest[] = [];
  roads: Road[] = []; grounds: Ground[] = []; areas: Area[] = []; signs: Sign[] = []; autos: { x: number; z: number }[] = [];
  /** pedestrian circuits (rectangular sidewalk loops) */
  loops: { x0: number; z0: number; x1: number; z1: number }[] = [];
  spawns = { elrich: { x: -13.5, z: 24, yaw: 0 }, friends: [{ x: 47.9, z: -29.3, yaw: 0.25 }, { x: 50, z: -28.8, yaw: 0 }, { x: 52.1, z: -29.4, yaw: -0.25 }, { x: 54, z: -28.6, yaw: -0.4 }, { x: 46, z: -28.5, yaw: 0.4 }] };
  /** Traffic police cameras on the signal posts of the main road. */
  readonly cctv = SIGNALS.map((x, id) => ({ id, x: x - 5.4, z: -9.2 }));
  /** Small temples by the road, each with a bell. */
  shrines: { id: number; x: number; z: number; r: number }[] = [];
  private cells = new Map<number, number[]>();
  private rng: Rng;

  constructor(seed = WORLD_SEED) {
    this.rng = new Rng(seed);
    this.makeRoads(); this.makeStation(); this.makeBlocks(); this.makeStreetFurniture(); this.makeShrines(); this.tidy();
    this.boxes.forEach((b, i) => this.index(b, i)); this.seen = new Uint32Array(this.boxes.length); this.shot = new Uint32Array(this.boxes.length);
  }

  // ---------- spatial queries ----------
  private key(cx: number, cz: number) { return (cx + 64) * 4096 + (cz + 512); }
  private index(b: Box, i: number) { for (let cx = Math.floor(b.x0 / 12); cx <= Math.floor(b.x1 / 12); cx++) for (let cz = Math.floor(b.z0 / 12); cz <= Math.floor(b.z1 / 12); cz++) { const k = this.key(cx, cz); const c = this.cells.get(k); if (c) c.push(i); else this.cells.set(k, [i]); } }
  /** The last question each box was looked at for, so that none is looked at twice. */
  private seen = new Uint32Array(0); private shot = new Uint32Array(0); private asked = 0;
  near(x: number, z: number, r: number, fn: (b: Box) => void) {
    const S = this.seen, q = ++this.asked;
    for (let cx = Math.floor((x - r) / 12); cx <= Math.floor((x + r) / 12); cx++) for (let cz = Math.floor((z - r) / 12); cz <= Math.floor((z + r) / 12); cz++) {
      const c = this.cells.get(this.key(cx, cz)); if (!c) continue;
      for (const i of c) if (S[i] !== q) { S[i] = q; const b = this.boxes[i]; if (b.x1 > x - r && b.x0 < x + r && b.z1 > z - r && b.z0 < z + r) fn(b); }
    }
  }
  /** Fraction (0..1) along the segment where it first meets a box, or 1 when clear. */
  raycast(ax: number, ay: number, az: number, bx: number, by: number, bz: number, sight = true): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az, S = this.shot, q = ++this.asked, C = 12; let best = 1;
    // from one 12 m square of the town to the next, along the line
    let cx = Math.floor(ax / C), cz = Math.floor(az / C); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, wx = dx ? C / Math.abs(dx) : Infinity, wz = dz ? C / Math.abs(dz) : Infinity; let nx = dx ? ((dx > 0 ? (cx + 1) * C - ax : ax - cx * C) / Math.abs(dx)) : Infinity, nz = dz ? ((dz > 0 ? (cz + 1) * C - az : az - cz * C) / Math.abs(dz)) : Infinity, at = 0;
    while (at <= best) {
      const c = this.cells.get(this.key(cx, cz)); if (c) for (const i of c) {
        if (S[i] === q) continue; S[i] = q; const b = this.boxes[i]; if (sight && b.see) continue; let t0 = 0, t1 = best, u: number, v: number;
        if (Math.abs(dx) < 1e-9) { if (ax <= b.x0 || ax >= b.x1) continue; } else { u = (b.x0 - ax) / dx; v = (b.x1 - ax) / dx; if (u > v) { t0 = Math.max(t0, v); t1 = Math.min(t1, u); } else { t0 = Math.max(t0, u); t1 = Math.min(t1, v); } if (t0 > t1) continue; }
        if (Math.abs(dy) < 1e-9) { if (ay <= b.y0 || ay >= b.y1) continue; } else { u = (b.y0 - ay) / dy; v = (b.y1 - ay) / dy; if (u > v) { t0 = Math.max(t0, v); t1 = Math.min(t1, u); } else { t0 = Math.max(t0, u); t1 = Math.min(t1, v); } if (t0 > t1) continue; }
        if (Math.abs(dz) < 1e-9) { if (az <= b.z0 || az >= b.z1) continue; } else { u = (b.z0 - az) / dz; v = (b.z1 - az) / dz; if (u > v) { t0 = Math.max(t0, v); t1 = Math.min(t1, u); } else { t0 = Math.max(t0, u); t1 = Math.min(t1, v); } if (t0 > t1) continue; }
        if (t0 < best) best = t0;
      }
      if (nx < nz) { at = nx; nx += wx; cx += sx; } else { at = nz; nz += wz; cz += sz; } if (at > 1) break;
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
    for (const [x, col] of AREA_NAMES) col.forEach((name, j) => this.areas.push({ name, x, z: LONG[j] }));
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
    const r = this.rng;
    for (let i = 0; i < CROSS.length - 1; i++) for (let j = 0; j < LONG.length - 1; j++) {
      let x0 = CROSS[i] + CROSS_W / 2 + 2.2; const x1 = CROSS[i + 1] - CROSS_W / 2 - 2.2, z0 = LONG[j] + LONG_W[j] / 2 + 2.2, z1 = LONG[j + 1] - LONG_W[j + 1] / 2 - 2.2;
      this.loops.push({ x0: x0 - 1.1, z0: z0 - 1.1, x1: x1 + 1.1, z1: z1 + 1.1 });
      if (x0 < CREEK.x0 && x1 > CREEK.x1) { this.water(CREEK.x0, z0, CREEK.x1, z1); for (const z of [z0 - 0.3, z1 + 0.3]) this.wall(CREEK.x0 - 1.5, z, CREEK.x1 + 1.5, z, 1.05, 0); for (const z of [z0 + 8, z1 - 8]) this.prop('palm', x0 + 1.5, z); x0 = CREEK.x1 + 3; }
      const side = j < 2 ? 'z1' : 'z0', k = PLAN[i][j];
      switch (k) {
        case 'mixed': this.mixed(x0, z0, x1, z1, side); break; case 'low': this.mixed(x0, z0, x1, z1, side, [1, i > 8 ? 2 : 3], i > 8 ? 0.6 : 0.92); break;
        case 'chawl': this.chawl(x0, z0, x1, z1); break; case 'society': this.society(x0, z0, x1, z1); break; case 'tall': this.society(x0, z0, x1, z1, undefined, [6, 8]); break;
        case 'home0': case 'home1': case 'home2': this.society(x0, z0, x1, z1, +k[4], [3, 4]); break;
        case 'ground': this.maidan(x0, z0, x1, z1, i === 2 ? 'park' : 'dirt', GROUNDS[i + '_' + j], side); break;
        case 'garden': { const m = x0 + 50; this.maidan(x0, z0, m, z1, 'park', ['सायन्स गार्डन', 'SCIENCE GARDEN'], side); this.maidan(m + 3, z0, x1, z1, 'dirt', ['विवा मैदान', 'VIVA GROUND'], side); break; }
        case 'construction': this.construction(x0, z0, x1, z1); break; case 'market': this.market(x0, z0, x1, z1); this.gate((x0 + x1) / 2, z0 - 0.6, 2, 'मंगळवार बाजार', 'MANGALWAR BAZAAR', '#7a2b1c'); break;
        case 'depot': this.depot(x0, z0, x1, z1); break; case 'wadi': this.wadi(x0, z0, x1, z1); break; case 'marsh': this.marsh(x0, z0, x1, z1); break;
      }
    }
    for (const [x, s, mr, en] of CLINICS) { // each board goes on the nearest shopfront that has none yet
      const f: Face = s < 0 ? 0 : 2; let b: Building | null = null; for (const q of this.buildings) if (q.front === f && q.z * s > 0 && Math.abs(q.z) < 26 && Math.abs(q.x - x) < 24 && !this.signs.some(o => Math.abs(o.x - q.x) < 1 && o.z * s > 0) && (!b || Math.abs(q.x - x) < Math.abs(b.x - x))) b = q;
      if (b) this.signs.push({ mr, en, x: b.x, y: 3.78, z: b.z - s * (b.d / 2 + 1.34), face: f, w: Math.min(7.5, b.w - 1), h: 0.95, bg: '#f4f7f5', fg: '#0b6b52' });
    }
    this.gantry(337, 'बोळींज ↑    आगाशी ↑', 'BOLINJ ↑    AGASHI ↑'); this.gantry(735, 'सोपारा ←    आगाशी ↑', 'SOPARA ←    AGASHI ↑'); this.gantry(1010, 'आगाशी ↑', 'AGASHI ↑');
    // outer rows close the world without a visible edge
    for (const s of [-1, 1]) { this.grounds.push({ kind: 'water', x0: CREEK.x0, x1: CREEK.x1, z0: s > 0 ? 156 : -190, z1: s > 0 ? 420 : -156 }); this.box(CREEK.x0, s * 154, CREEK.x1, s * 160, 0, 3, true); let x = 66; while (x < 1262) { const w = r.range(12, 20);
      if (x + w > CREEK.x0 - 3) { const open = s > 0 && x < 1150; if (x > CREEK.x1 + 2 && !open && x + w < 1257) this.building(x + 2, s > 0 ? 160 : -170, x + w - 2, s > 0 ? 170 : -160, r.int(1, 2), s > 0 ? 2 : 0, 0, { outer: true, style: 4 }); if (x > CREEK.x1 || x + w < CREEK.x0) for (let k = 0; k < (open ? 5 : 2); k++) this.props.push({ k: r.chance(0.6) ? 'palm' : 'tree', x: x + r.range(0, w), z: s * r.range(open ? 162 : 173, open ? 225 : 186), r: 0, v: r.int(0, 3), s: r.range(0.9, 1.4) }); x += w; continue; }
      this.building(x, s > 0 ? 158 : -174, x + w - 0.6, s > 0 ? 174 : -158, r.int(2, 6), s > 0 ? 2 : 0, r.chance(0.5) ? 2 : 0, { outer: true }); x += w; } }
    { let z = -174; while (z < 170) { const w = r.range(12, 18); this.building(1259, z + 1, 1269, z + w - 2, r.int(1, 2), 3, 0, { outer: true, style: 4 }); for (let k = 0; k < 2; k++) this.props.push({ k: 'palm', x: r.range(1271, 1284), z: z + r.range(0, w), r: 0, s: r.range(0.9, 1.3) }); z += w; } }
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
  private mixed(x0: number, z0: number, x1: number, z1: number, mainSide: 'z0' | 'z1', F: [number, number] = [2, 5], shopP = 0.92) {
    const r = this.rng, dep = 13, back = 11, m = mainSide === 'z0';
    const a0 = m ? z0 : z1 - dep, b0 = m ? z1 - back : z0;
    const mid = r.range(x0 + 25, x1 - 25); // a guaranteed cut-through alley
    this.row(x0, mid - 1.6, a0, a0 + dep, m ? 2 : 0, F, shopP, [9, 15]); this.row(mid + 1.6, x1, a0, a0 + dep, m ? 2 : 0, F, shopP, [9, 15]);
    const mid2 = r.range(x0 + 20, x1 - 20);
    const B: [number, number] = [1, Math.min(4, F[1])]; this.row(x0, mid2 - 1.4, b0, b0 + back, m ? 0 : 2, B, 0.35, [8, 13]); this.row(mid2 + 1.4, x1, b0, b0 + back, m ? 0 : 2, B, 0.35, [8, 13]);
    const c0 = m ? z0 + dep : z0 + back, c1 = m ? z1 - back : z1 - dep; // service courtyard between the two rows
    let x = x0 + 5; while (x < x1 - 12) { const w = r.range(8, 15); if (r.chance(0.62)) this.building(x, c0 + 4, x + w, c1 - 4, r.int(1, 3), r.pick([0, 2] as Face[]), 0); x += w + r.range(3, 5); }
    this.clutter(x0, c0 + 0.4, x1, c1 - 0.4, 9); this.spots(x0, c0 + 1, x1, c1 - 1, 2);
  }
  private chawl(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, rows = 4, h = (z1 - z0 - 3 * (rows - 1)) / rows;
    for (let k = 0; k < rows; k++) { const z = z0 + k * (h + 3), mid = r.range(x0 + 15, x1 - 15); this.row(x0, mid - 1.4, z, z + h, k % 2 ? 0 : 2, [1, 3], 0.22, [6, 10], 0.35); this.row(mid + 1.4, x1, z, z + h, k % 2 ? 0 : 2, [1, 3], 0.22, [6, 10], 0.35); if (k < rows - 1) this.clutter(x0, z + h + 0.2, x1, z + h + 2.8, 4, true); }
    this.spots(x0, z0, x1, z1, 3);
  }
  private society(x0: number, z0: number, x1: number, z1: number, dest?: number, F: [number, number] = [4, 7]) {
    const r = this.rng, g = 3.2, gx = r.range(x0 + 22, x1 - 22), gx2 = r.range(x0 + 22, x1 - 22), gz = (z0 + z1) / 2;
    for (const [z, c] of [[z0, gx], [z1, gx2]] as const) { this.wall(x0, z, c - g, z, 1.9, 1); this.wall(c + g, z, x1, z, 1.9, 1); }
    for (const x of [x0, x1]) { this.wall(x, z0, x, gz - 2, 1.9, 1); this.wall(x, gz + 2, x, z1, 1.9, 1); }
    const W = x1 - x0, bw = 20, bd = 15; const towers: Building[] = [];
    for (const [cx, cz, f] of [[x0 + 5, z0 + 6, 0], [x1 - 5 - bw, z0 + 6, 0], [x0 + 5, z1 - 6 - bd, 2], [x1 - 5 - bw, z1 - 6 - bd, 2]] as [number, number, Face][]) if (towers.length < 3 || W > 80) towers.push(this.building(cx, cz, cx + bw, cz + bd, r.int(F[0], F[1]), f, 0, { style: 2 }));
    if (W > 88) { const cx = (x0 + x1) / 2; this.building(cx - 8, z0 + 8, cx + 8, z0 + 20, r.int(3, F[1] < 5 ? 3 : 5), 0, 0, { style: 2 }); }
    for (let k = 0; k < 6; k++) this.prop(r.pick(['car_hatch', 'car_sedan', 'car_suv', 'scooter', 'covered_car']), x0 + 30 + k * (W - 60) / 5, gz + r.pick([-5.5, 5.5]), 0, false, { v: r.int(0, 5) });
    for (let k = 0; k < 8; k++) this.prop(r.chance(0.7) ? 'tree' : 'palm', r.range(x0 + 2, x1 - 2), r.pick([z0 + 2.2, z1 - 2.2, gz + 9, gz - 9]), 0, false, { v: r.int(0, 3), s: r.range(0.85, 1.2) });
    this.clutter(x0 + 2, z0 + 2, x1 - 2, z1 - 2, 8); this.spots(x0 + 2, z0 + 2, x1 - 2, z1 - 2, 3);
    if (dest !== undefined) { const b = towers[dest === 1 ? 1 : 0]; b.dest = dest; const doorZ = b.front === 0 ? b.z + b.d / 2 + 0.9 : b.z - b.d / 2 - 0.9; this.dests.push({ id: dest, name: ['Garden Society, Wing A', 'Neem Tree CHS, Wing B', 'Bungalow Lane Apartments'][dest], doorX: b.x, doorZ, gateX: x0, gateZ: gz, building: b.id }); this.dests.sort((p, q) => p.id - q.id); }
  }
  private water(x0: number, z0: number, x1: number, z1: number) { this.grounds.push({ kind: 'water', x0, z0, x1, z1 }); this.box(x0, z0, x1, z1, 0, 3, true); }
  /** Name arch over an entrance in a wall that runs along x. */
  private gate(x: number, z: number, face: Face, mr: string, en: string, bg = '#1d5c3a', w = 7.4) { this.signs.push({ mr, en, x, y: 3.5, z, face, w, h: 1.1, bg, fg: '#fff6dc', posts: true }); for (const s of [-1, 1]) this.box(x + s * w / 2 - 0.12, z - 0.12, x + s * w / 2 + 0.12, z + 0.12, 0, 3, true); }
  /** Green direction board across the main road, for people walking away from the station. */
  private gantry(x: number, mr: string, en: string) { this.signs.push({ mr, en, x, y: 6, z: 0, face: 3, w: 17.6, h: 1.7, bg: '#0f6a40', fg: '#ffffff', posts: true }); for (const s of [-1, 1]) this.box(x - 0.12, s * 8.8 - 0.12, x + 0.12, s * 8.8 + 0.12, 0, 5, true); }
  /** The state bus stand next to the station: a long shed and a yard of parked buses. */
  private depot(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, cx = (x0 + x1) / 2; this.grounds.push({ kind: 'paved', x0, z0, x1, z1 }); this.wall(x0, z0, x1, z0, 1.9, 1); for (const x of [x0, x1]) { this.wall(x, z0, x, z0 + 22, 1.9, 1); this.wall(x, z0 + 27, x, z1, 0.8, 2); } this.wall(x0, z1, cx - 7, z1, 0.8, 2); this.wall(cx + 7, z1, x1, z1, 0.8, 2);
    const b = this.building(x0 + 12, z0 + 5, x1 - 12, z0 + 15, 1, 0, 5); this.signs.push({ mr: 'विरार बस स्थानक', en: 'VIRAR ST BUS STAND', x: b.x, y: 4.3, z: z0 + 15.4, face: 0, w: 14, h: 1.6, bg: '#a7281f', fg: '#fff3dc' });
    for (let k = 0; k < 7; k++) if (r.chance(0.75)) this.prop('bus', x0 + 8 + k * (x1 - x0 - 16) / 6, z0 + 29, Math.PI / 2); for (const s of [-1, 1]) this.prop('lamp', cx + s * 22, z1 - 6); for (let k = 0; k < 4; k++) this.prop('bench', x0 + 18 + k * 12, z0 + 16.6, 0); this.spots(x0 + 2, z0 + 17, x1 - 2, z1 - 4, 3, ['crates', 'drum', 'bin']);
  }
  /** Village houses with tiled roofs, each in its own plot of palms, around a pond as in the old wadis here. */
  private wadi(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng, n = Math.max(2, Math.floor((x1 - x0) / 23)), W = (x1 - x0) / n, cz = (z0 + z1) / 2; this.grounds.push({ kind: 'park', x0, z0, x1, z1 });
    { const px = r.range(x0 + 12, x1 - 24); this.water(px, cz - 3, px + r.range(8, 12), cz + 3.5); }
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = x0 + i * W, w = Math.min(W - 7, r.range(9, 13)), d = r.range(8, 10), hx = a + r.range(3, W - w - 3), edge = s < 0 ? z0 : z1, hz = edge - s * r.range(6, 8), lo = s < 0 ? hz : hz - d; this.building(hx, lo, hx + w, lo + d, r.int(1, 2), s < 0 ? 2 : 0, 0, { style: 4 });
      this.wall(a + 0.6, edge, a + W / 2 - 1.8, edge, 0.8, 0); this.wall(a + W / 2 + 1.8, edge, a + W - 0.6, edge, 0.8, 0); for (let k = 0; k < 5; k++) this.prop(r.chance(0.68) ? 'palm' : 'tree', r.range(a + 1, a + W - 1), edge - s * r.pick([r.range(1.5, 5), r.range(18, 26)]), 0, false, { v: r.int(0, 3), s: r.range(0.9, 1.35) });
    }
    this.clutter(x0 + 2, z0 + 2, x1 - 2, z1 - 2, 7); this.spots(x0 + 3, z0 + 3, x1 - 3, z1 - 3, 4, ['bushes', 'bushes', 'drum', 'handcart']);
  }
  /** The open wetland beside Agashi Road: pools, reeds, a few palms and nowhere much to hide. */
  private marsh(x0: number, z0: number, x1: number, z1: number) {
    const r = this.rng; this.grounds.push({ kind: 'marsh', x0, z0, x1, z1 }); const pools: Ground[] = [];
    for (let k = 0; k < 14 && pools.length < 5; k++) { const w = r.range(10, 24), d = r.range(6, 14), x = r.range(x0 + 5, x1 - 5 - w), z = r.range(z0 + 6, z1 - 6 - d); if (!this.free(x + w / 2, z + d / 2, w / 2, d / 2, 3.5)) continue; this.water(x, z, x + w, z + d); pools.push(this.grounds[this.grounds.length - 1]); }
    for (const p of pools) for (let k = 0; k < 16; k++) { const q = r.chance(0.6), x = q ? r.range(p.x0, p.x1) : r.pick([p.x0 - 0.5, p.x1 + 0.5]), z = q ? r.pick([p.z0 - 0.5, p.z1 + 0.5]) : r.range(p.z0, p.z1); this.props.push({ k: 'reeds', x, z, r: r.range(0, 6), s: r.range(0.7, 1.3) }); }
    for (let k = 0; k < 26; k++) { const x = r.range(x0, x1), z = r.range(z0, z1); if (this.free(x, z, 0.4, 0.4)) this.props.push({ k: 'reeds', x, z, r: r.range(0, 6), s: r.range(0.5, 1) }); }
    for (let k = 0; k < 7; k++) this.prop(r.chance(0.7) ? 'palm' : 'tree', r.range(x0 + 1, x1 - 1), r.pick([z0 + 1.5, z1 - 1.5, r.range(z0, z1)]), 0, false, { v: r.int(0, 3), s: r.range(0.8, 1.3) });
    this.spots(x0 + 3, z0 + 2, x1 - 3, z1 - 3, 5, ['bushes', 'bushes', 'bushes', 'pipe']);
  }
  private maidan(x0: number, z0: number, x1: number, z1: number, kind: 'park' | 'dirt', name: [string, string], side: 'z0' | 'z1') {
    const r = this.rng, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.grounds.push({ kind, x0, z0, x1, z1 }); this.gate(cx, side === 'z0' ? z0 : z1, side === 'z0' ? 2 : 0, name[0], name[1]);
    for (const z of [z0, z1]) { this.wall(x0, z, cx - 4, z, 0.8, 2); this.wall(cx + 4, z, x1, z, 0.8, 2); } for (const x of [x0, x1]) { this.wall(x, z0, x, cz - 4, 0.8, 2); this.wall(x, cz + 4, x, z1, 0.8, 2); }
    if (kind === 'park') { this.prop('swings', cx - 9, cz + 6, 0); this.prop('slide', cx + 8, cz + 8, 0); this.prop('swings', cx + 6, cz - 9, 0); } else this.props.push({ k: 'stumps', x: cx - 9, z: cz, r: 0 }, { k: 'stumps', x: cx + 9, z: cz, r: 0 }, { k: 'pitch', x: cx, z: cz, r: 0 });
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

  /** Small things without a collider were put down without looking: what stands in a wall is moved out of it, and what stands in something else goes. The dice are thrown by now, so the rest of the town stays as it is. */
  private tidy() {
    const gone = new Set<Prop>(), R = [1, 0, -1, 0]; const foot = (k: string, r: number, x: number, z: number) => { const [a, b, c, d] = LOOSE[k], cs = R[((Math.round(r / (Math.PI / 2)) % 4) + 4) % 4], sn = R[((Math.round(r / (Math.PI / 2)) + 3) % 4 + 4) % 4], X = [a * cs + b * sn, c * cs + d * sn], Z = [b * cs - a * sn, d * cs - c * sn]; return { x0: x + Math.min(...X), x1: x + Math.max(...X), z0: z + Math.min(...Z), z1: z + Math.max(...Z) }; };
    const open = (p: Prop, x: number, z: number) => { const f = foot(p.k, p.r, x, z), m = 0.04; if (this.boxes.some(b => b.y0 < 0.9 && b.y1 > 0.06 && b.x1 > f.x0 - m && b.x0 < f.x1 + m && b.z1 > f.z0 - m && b.z0 < f.z1 + m)) return false; return !this.props.some(o => { if (o === p || gone.has(o) || !LOOSE[o.k] || Math.abs(o.x - x) > 3 || Math.abs(o.z - z) > 3) return false; const g = foot(o.k, o.r, o.x, o.z); return g.x1 > f.x0 && g.x0 < f.x1 && g.z1 > f.z0 && g.z0 < f.z1; }); };
    for (const p of this.props) { if (!LOOSE[p.k] || open(p, p.x, p.z)) continue; let ok = false; for (let d = 0.1; d < 2.2 && !ok; d += 0.1) for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) if (open(p, p.x + a * d, p.z + b * d)) { p.x += a * d; p.z += b * d; ok = true; break; } if (!ok) gone.add(p); }
    if (gone.size) this.props = this.props.filter(p => !gone.has(p));
  }
  /** Placed last, wherever there is room next to a road, so that nothing else in the town moves. They face the road, or away from it where a wall stands in between. */
  private makeShrines() {
    for (const [x, z] of [[134, 143], [300, -85], [400, -14], [470, 85], [612, 13], [700, -84], [812, 12], [908, -12], [1012, -82], [1096, 12], [1168, -84], [1196, 66]]) {
      const road = LONG.reduce((p, q, i) => (Math.abs(q - z) < Math.abs(LONG[p] - z) ? i : p), 0), to = Math.sign(LONG[road] - z); let best: [number, number, number] | null = null, m = 26;
      for (const s of [to, -to]) for (let a = -26; a <= 26; a += 0.5) for (let b = -4; b <= 4; b += 0.5) {
        const X = x + a, Z = z + b, d = Math.hypot(a, b * 2) + (s === to ? 0 : 6), off = Math.abs(Z - LONG[road]) - LONG_W[road] / 2; if (d >= m || off < 1.7 || CROSS.some(c => Math.abs(c - X) < CROSS_W / 2 + 2.2) || !this.free(X, Z, 1, 1, 0.75) || !this.free(X, Z + s * 2.3, 0.9, 1, 0.2)) continue;
        const by = (l: { x: number; z: number }[], r: number) => l.some(h => Math.hypot(h.x - X, h.z - Z) < r); if (by(this.hides.map(h => ({ x: h.ox, z: h.oz })), 3.4) || by(this.autos, 5) || by(this.stalls, 3.2) || by(this.cctv, 5)) continue; m = d; best = [X, Z, s];
      }
      if (!best) continue; const [X, Z, s] = best, r = s > 0 ? -Math.PI / 2 : Math.PI / 2; this.prop('shrine', X, Z, r, true); this.shrines.push({ id: this.shrines.length, x: X, z: Z, r });
    }
  }
  private makeStreetFurniture() {
    const r = this.rng;
    // main-road divider with gaps at every junction
    for (let i = 0; i < CROSS.length - 1; i++) { if (CROSS[i] >= RURAL_X) break; const a = CROSS[i] + 9, b = CROSS[i + 1] - 9, m = (a + b) / 2; for (const [p, q] of [[a, m - 2.5], [m + 2.5, b]]) { this.box(p, -0.35, q, 0.35, 0, 0.62, true); this.props.push({ k: 'divider', x: (p + q) / 2, z: 0, r: 0, s: q - p }); } }
    for (const x of SIGNALS) for (const [dx, dz, rr] of [[-5.4, -9.2, 0], [5.4, 9.2, Math.PI]]) this.prop('signal', x + dx, dz, rr);
    // lamps, poles, trees and stalls on the kerb line (pedestrian loops run closer to the buildings)
    for (let x = 84; x < 1245; x += 27) for (const s of [-1, 1]) if (!CROSS.some(c => Math.abs(c - x) < 7) && (x < RURAL_X || x > 1150 || (s < 0 && Math.round((x - 84) / 27) % 2))) this.prop('lamp', x, s * 8.5, s > 0 ? Math.PI : 0);
    LONG.forEach((lz, j) => { if (j === 2) return; const h = LONG_W[j] / 2 + 0.35; for (let x = 80; x < 1245; x += 31) if (!CROSS.some(c => Math.abs(c - x) < 7)) this.prop('pole', x, lz + h, 0); });
    const kinds: Stall['kind'][] = ['chai', 'panipuri', 'vadapav', 'juice', 'fruit', 'paan'];
    for (let i = 0; i < CROSS.length - 1; i++) { const wild = CROSS[i] >= RURAL_X && i < 11;
      for (const s of [-1, 1]) { if (wild && (s > 0 || i % 2)) continue; const x = r.range(CROSS[i] + 14, CROSS[i + 1] - 14); this.stall(r.pick(kinds), x, s * 9.0, s > 0 ? 2 : 0) && this.prop('chairs', x + 1.8, s * 9.2, 0, false); }
      // parked vehicles along the kerbs of the side roads
      for (const j of [0, 1, 3, 4]) for (let k = 0; k < (wild ? (j < 2 ? 1 : 0) : 4); k++) { const s = r.pick([-1, 1]); this.prop(r.pick(['car_hatch', 'car_sedan', 'auto', 'scooter', 'motorcycle', 'car_suv', 'covered_car', 'truck', 'scooter_b']), r.range(CROSS[i] + 10, CROSS[i + 1] - 10), LONG[j] + s * (LONG_W[j] / 2 - 1.05), s > 0 ? Math.PI : 0, false, { v: r.int(0, 5) }); }
      if (i % 3 === 1 && !wild || i === 11) { const x = CROSS[i] + 12; for (let k = 0; k < 3; k++) this.prop('auto', x + k * 3.4, 7.1 + 1.9, 0); this.autos.push({ x: x + 3, z: 7.4 }); }
      for (const j of [1, 3]) if (r.chance(0.6)) this.prop(r.chance(0.5) ? 'tree' : 'palm', r.range(CROSS[i] + 9, CROSS[i + 1] - 9), LONG[j] - (LONG_W[j] / 2 + 0.4), 0, false, { v: r.int(0, 3) });
      if (r.chance(0.5)) this.prop('signboard', CROSS[i] + 6, 9.0, 0, false, { v: i });
    }
  }
}
