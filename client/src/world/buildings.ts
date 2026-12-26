import * as THREE from 'three';
import { Rng } from '../../../shared/rng';
import { FLOOR_H, type Building } from '../../../shared/world';
import { col, GeoBuilder } from './GeoBuilder';
import type { Mat } from './materials';
import { SHOPS, signUV } from './signs';

// Sun-faded coastal Maharashtra palette
export const WALLS = ['#e8d9b8', '#d9a98a', '#b9cfc0', '#e6c36f', '#a9c3cf', '#d8b7b0', '#efe7d6', '#c98d6b', '#c7cf9d', '#b7a9c4', '#dcc9a3', '#9fbdb0'];
const TRIMS = ['#8c3b2a', '#4a6a72', '#f3ecdc', '#7a5b3a', '#5b7a55', '#b8683a'];
const SHUT = ['#5d7c86', '#8b8f8d', '#7b5a48', '#4e6b52', '#99864f', '#6a7a9a'];
const CLOTH = ['#c9382f', '#2f6fa8', '#e7b22e', '#f1ece0', '#3b8a5a', '#8a3a78', '#e58ea0', '#34465e'];
export interface Extras { prop(k: string, x: number, y: number, z: number, r: number, s?: number): void; openShop(b: Building, i: number): boolean }

/** Writes one building into the sector's shared geometry. `lod` drops small relief for far sectors. */
export function addBuilding(g: GeoBuilder, b: Building, ex: Extras, far: boolean) {
  const r = new Rng(b.id * 7919 + 13), x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, H = b.floors * FLOOR_H + 0.35;
  if (b.style === 9) return skeleton(g, b, x0, x1, z0, z1, r);
  const wall = col(WALLS[b.color]), low = col(WALLS[b.color], 0.62), trim = col(TRIMS[b.accent]), m: Mat = r.pick(['plasterA', 'plasterA', 'plasterB', 'plasterB', 'moss', 'plasterC'] as Mat[]);
  const mt = m === 'plasterC' ? col('#ffffff').lerp(wall, 0.5) : wall;
  g.box(m, x0, 0, z0, x1, H, z1, mt, 0.3, 'bt', low);
  // floor bands, parapet, roof slab
  const T = 0.1; if (!far) for (let f = 1; f <= b.floors; f++) { const y = f * FLOOR_H + 0.3; if (b.style !== 1 || f === b.floors) g.box('flat', x0 - T, y - 0.14, z0 - T, x1 + T, y, z1 + T, f === b.floors ? trim : col(WALLS[b.color], 0.82), 0.3, ''); }
  g.floor('concrete', x0, z0, x1, z1, H, col('#a9a399'), 0.2); const P = 0.85;
  if (b.style === 4) { // Mangalore-tile roof
    const e = 0.65, R = 1.9, y = H - 0.12, t = col('#b5654a'), u = b.z; g.quad('tin', [x0 - e, y, z1 + e], [x1 + e, y, z1 + e], [x1 + e, H + R, u], [x0 - e, H + R, u], t, 0.5); g.quad('tin', [x1 + e, y, z0 - e], [x0 - e, y, z0 - e], [x0 - e, H + R, u], [x1 + e, H + R, u], t, 0.5);
    g.quad(m, [x1, H, z1], [x1, H, z0], [x1, H + R - 0.2, u], [x1, H + R - 0.2, u], mt, 0.3); g.quad(m, [x0, H, z0], [x0, H, z1], [x0, H + R - 0.2, u], [x0, H + R - 0.2, u], mt, 0.3); g.box('flat', x0 - e, H + R - 0.06, u - 0.12, x1 + e, H + R + 0.08, u + 0.12, col('#8f4a34'));
  } else for (const [a, c, d, e] of [[x0, z0, x1, z0 + 0.14], [x0, z1 - 0.14, x1, z1], [x0, z0, x0 + 0.14, z1], [x1 - 0.14, z0, x1, z1]]) g.box(m, a, H, c, d, H + P, e, mt, 0.3);
  if (b.w > 6 && b.d > 6 && b.style !== 4) { const sx = b.x + r.range(-b.w / 5, b.w / 5), sz = b.z + r.range(-1, 1); g.box(m, sx - 1.4, H, sz - 1.6, sx + 1.4, H + 2.5, sz + 1.6, mt, 0.3); g.box('flat', sx - 1.6, H + 2.5, sz - 1.8, sx + 1.6, H + 2.62, sz + 1.8, trim); ex.prop('tank', x0 + 1.4, H + (r.chance(0.5) ? 0 : 0.5), z0 + 1.4, r.range(0, 6)); if (r.chance(0.5)) ex.prop('tank', x0 + 3.1, H, z0 + 1.5, 0); if (r.chance(0.6)) ex.prop('dish', x1 - 1.2, H, z1 - 1.2, r.range(0, 6)); if (r.chance(0.25)) { for (const px of [x0 + 0.3, x1 - 0.3]) g.box('flat', px - 0.04, H, z0 + 0.3, px + 0.04, H + 2.4, z0 + 0.38, col('#6d6d6d')); g.quad('tin', [x0, H + 2.4, z1 - 0.2], [x1, H + 2.4, z1 - 0.2], [x1, H + 2.7, z0 + 0.2], [x0, H + 2.7, z0 + 0.2], col('#9fb0b8'), 0.4); } }
  // facades: local frame (u along the wall, y up, n outwards)
  const faces = [0, 1, 2, 3].map(f => { const dx = [0, 1, 0, -1][f], dz = [1, 0, -1, 0][f], ux = dz, uz = -dx, W = f & 1 ? b.d : b.w, cx = b.x + dx * b.w / 2, cz = b.z + dz * b.d / 2;
    const at = (u: number, y: number, n: number) => [cx + ux * u + dx * n, y, cz + uz * u + dz * n];
    return { f, W, at, rot: f * Math.PI / 2, box: (mm: Mat, u0: number, y0: number, n0: number, u1: number, y1: number, n1: number, c: THREE.Color, uv = 0.35, skip = '') => { const a = at(u0, y0, n0), q = at(u1, y1, n1); g.box(mm, Math.min(a[0], q[0]), y0, Math.min(a[2], q[2]), Math.max(a[0], q[0]), y1, Math.max(a[2], q[2]), c, uv, skip); }, panel: (mm: Mat, u0: number, y0: number, u1: number, y1: number, n: number, c: THREE.Color, uv: number | { u0: number; v0: number; u1: number; v1: number } = 0.35) => g.quad(mm, at(u0, y0, n), at(u1, y0, n), at(u1, y1, n), at(u0, y1, n), c, uv) }; });
  type Face = typeof faces[0];
  const frameC = r.pick(['#5a4433', '#e6e1d6', '#3d4a50', '#6b5140']), grillC = r.pick(['#e9e5da', '#3c3f41', '#7b8c8f', '#5b3a2c']), lit = r;
  const window = (F: Face, u: number, y: number, w: number, h: number, full: boolean) => {
    const night = lit.chance(0.34); F.panel(night ? 'lit' : 'glass', u - w / 2, y, u + w / 2, y + h, 0.025, night ? col(lit.pick(['#6d5a35', '#55667a', '#6e6248'])) : col(lit.pick(['#27343a', '#2d3a34', '#333a42', '#1f2a30'])));
    if (far) return; const c = col(frameC); F.box('flat', u - w / 2 - 0.07, y - 0.07, 0, u + w / 2 + 0.07, y, 0.09, c); F.box('flat', u - w / 2 - 0.07, y + h, 0, u + w / 2 + 0.07, y + h + 0.07, 0.07, c, 0.3); for (const s of [-w / 2 - 0.035, 0, w / 2 + 0.035]) F.box('flat', u + s - 0.03, y, 0, u + s + 0.03, y + h, 0.07, c, 0.3, 'tb');
    F.box('flat', u - w / 2 - 0.2, y + h + 0.12, 0, u + w / 2 + 0.2, y + h + 0.2, 0.5, col(WALLS[b.color], 0.78), 0.3); // chajja sunshade
    if (full && r.chance(0.72)) { const gn = r.chance(0.45) ? 0.38 : 0.12, gc = col(grillC); F.panel('grille', u - w / 2, y, u + w / 2, y + h, gn, gc, { u0: 0, v0: 0, u1: w / 1.1, v1: h / 1.1 }); if (gn > 0.3) { F.box('flat', u - w / 2, y - 0.02, 0, u + w / 2, y + 0.03, gn, gc); for (const s of [-1, 1]) { const a = F.at(u + s * w / 2, y, 0), q = F.at(u + s * w / 2, y, gn); g.quad('grille', a, q, [q[0], y + h, q[2]], [a[0], y + h, a[2]], gc, { u0: 0, v0: 0, u1: 0.35, v1: h / 1.1 }); } if (r.chance(0.6)) { const p = F.at(u + r.range(-w / 3, w / 3), y + 0.03, 0.2); ex.prop('pot', p[0], p[1], p[2], 0, 0.6); } } }
    if (full && r.chance(0.16)) { const p = F.at(u + w / 2 + 0.55, y - 0.1, 0.28); ex.prop('ac', p[0], p[1], p[2], F.rot, 0.95); }
  };
  const balcony = (F: Face, u: number, y: number, w: number) => {
    const D = 1.15; F.panel('glass', u - w / 2 + 0.3, y + 0.05, u + w / 2 - 0.3, y + 2.2, 0.025, col('#232c30')); F.box('flat', u - w / 2, y - 0.12, 0, u + w / 2, y, D, col(WALLS[b.color], 0.8)); if (far) { F.panel('flat', u - w / 2, y, u + w / 2, y + 0.9, D, trim); return; } const rail = b.style === 0 ? 'flat' : 'grille';
    if (rail === 'grille') { F.panel('grille', u - w / 2, y, u + w / 2, y + 0.95, D, col(grillC), { u0: 0, v0: 0, u1: w / 1.1, v1: 1 }); F.box('gloss', u - w / 2, y + 0.93, D - 0.03, u + w / 2, y + 0.99, D + 0.03, col(grillC)); } else F.box('flat', u - w / 2, y, D - 0.1, u + w / 2, y + 0.9, D, trim); for (const s of [-w / 2 + 0.03, w / 2 - 0.03]) F.box('flat', u + s - 0.03, y, 0, u + s + 0.03, y + 0.92, D, rail === 'grille' ? col(grillC, 0.8) : trim); F.box('flat', u - w / 2 - 0.05, y + 2.62, 0, u + w / 2 + 0.05, y + 2.72, D + 0.15, col(WALLS[b.color], 0.8));
    if (r.chance(0.62)) { F.box('flat', u - w / 2, y + 1.95, D - 0.14, u + w / 2, y + 1.965, D - 0.125, col('#333')); let q = u - w / 2 + 0.2; while (q < u + w / 2 - 0.5) { const cw = r.range(0.3, 0.75), ch = r.range(0.45, 0.95); F.box('flat', q, y + 1.95 - ch, D - 0.15, q + cw, y + 1.96, D - 0.12, col(r.pick(CLOTH), 0.85)); q += cw + r.range(0.05, 0.3); } } if (r.chance(0.4)) { const p = F.at(u - w / 2 + 0.35, y, 0.7); ex.prop('pot', p[0], p[1], p[2], 0); }
  };
  for (const F of faces) {
    const front = F.f === b.front, back = F.f === ((b.front + 2) & 3), n = Math.max(1, Math.floor((F.W - 0.8) / (b.style === 2 ? 3.6 : 3.0))), step = F.W / n;
    for (let f = 0; f < b.floors; f++) { const y = f * FLOOR_H + 0.3; if (f === 0 && front && b.shops) continue;
      for (let i = 0; i < n; i++) { const u = -F.W / 2 + (i + 0.5) * step; if (f === 0 && front && i === (n >> 1)) { F.box('wood', u - 0.55, 0, 0, u + 0.55, 2.15, 0.06, col('#7d5a40'), 0.6); F.box('flat', u - 0.75, 0, 0, u + 0.75, 0.14, 0.7, col('#9a948a')); F.box('flat', u - 0.9, 2.45, 0, u + 0.9, 2.55, 0.8, trim); continue; } const bal = f > 0 && (front || (back && b.style === 2)) && (b.style === 2 ? i % 2 === 0 : b.style === 3 ? true : (i + b.id) % 3 === 0) && step > 2.4;
        if (!front && !back && (i + f + b.id) % (b.outer ? 2 : 3) === 0) continue; if (bal) balcony(F, u, y, Math.min(step - 0.35, 3)); else window(F, u, y + 0.85, Math.min(1.5, step * 0.5), 1.3, f < 4); } }
    if (!far && r.chance(0.8)) { const u = F.W / 2 - 0.35; F.box('gloss', u - 0.05, 0.2, 0.02, u + 0.05, H, 0.12, col(r.pick(['#6f7a7d', '#4b3b31', '#a9aeb0']))); if (r.chance(0.5)) F.box('gloss', u - 0.32, 0.2, 0.02, u - 0.25, H - 1, 0.09, col('#6f7a7d')); }
    if (front && b.shops) shops(F);
    if (front && b.dest !== undefined) { F.box('flat', -1.6, 2.6, 0, 1.6, 2.78, 2.0, trim); for (const s of [-1.45, 1.45]) F.box('flat', s - 0.1, 0, 1.75, s + 0.1, 2.6, 1.95, col('#efe7d6')); }
  }
  function shops(F: Face) {
    const w = F.W / b.shops, sr = new Rng(b.shopSeed + 3);
    for (let i = 0; i < b.shops; i++) {
      const c = -F.W / 2 + (F.f === 0 || F.f === 3 ? i + 0.5 : b.shops - i - 0.5) * w, hw = w / 2 - 0.22, open = ex.openShop(b, i) || sr.chance(0.42), si = sr.int(0, SHOPS.length - 1), base = 0.22, top = 2.4;
      F.box('concrete', c - w / 2, 0, 0, c + w / 2, 0.2, 0.5, col('#b0aaa0')); for (const s of [-1, 1]) F.box('flat', c + s * (hw + 0.11) - 0.11, 0.2, 0, c + s * (hw + 0.11) + 0.11, 3.1, 0.16, trim);
      if (open) { const q = sr.int(0, 3), uv = { u0: (q % 2) * 0.5, u1: (q % 2) * 0.5 + 0.5, v0: 0.5 - (q >> 1) * 0.5, v1: 1 - (q >> 1) * 0.5 }; F.panel('goods', c - hw, base, c + hw, top, 0.02, col('#ffffff'), uv); F.box('wood', c - hw + 0.1, base, 0.1, c + hw * 0.35, 1.05, 0.55, col('#a07a52'), 0.5); F.box('glass', c - hw + 0.1, 1.05, 0.1, c + hw * 0.35, 1.09, 0.56, col('#5c7078')); for (let k = 0; k < 4; k++) F.box('flat', c - hw + 0.3 + k * 0.4, 1.1, 0.2, c - hw + 0.5 + k * 0.4, 1.35, 0.4, col(sr.pick(CLOTH))); if (!far) for (let k = 0; k < 5; k++) F.box('gloss', c + hw * 0.4 + k * 0.13, 1.6, 0.32, c + hw * 0.4 + k * 0.13 + 0.09, 2.4, 0.34, col(sr.pick(CLOTH))); }
      else F.panel('shutter', c - hw, base, c + hw, top, 0.05, col(sr.pick(SHUT), 1.2), 0.4);
      const sg = signUV(si); F.box('flat', c - w / 2 + 0.05, 2.4, 0, c + w / 2 - 0.05, 3.14, 0.24, col('#222'), 0.3, ''); F.panel('sign', c - w / 2 + 0.08, 2.43, c + w / 2 - 0.08, 3.11, 0.245, col('#ffffff'), sg);
      if (sr.chance(0.55)) { const ac = [col(sr.pick(['#2b6c8f', '#a33a2a', '#3f7a4d', '#c08a2a', '#6b7a80']))], a = F.at(c - w / 2 + 0.1, 2.4, 0.2), q = F.at(c + w / 2 - 0.1, 2.4, 0.2), e = F.at(c + w / 2 - 0.1, 2.08, 1.45), h = F.at(c - w / 2 + 0.1, 2.08, 1.45); g.quad('tin', h, e, q, a, ac[0], 0.5); }
      if (!far && sr.chance(0.5)) { const p = F.at(c + sr.range(-hw, hw), 0.2, 0.42); ex.prop(sr.pick(['pcrate', 'gas', 'carton', 'pot']), p[0], p[1], p[2], sr.range(0, 6)); }
    }
  }
}
function skeleton(g: GeoBuilder, b: Building, x0: number, x1: number, z0: number, z1: number, r: Rng) {
  const c = col('#a8a296'), nx = Math.round(b.w / 4.5), nz = Math.round(b.d / 4.5);
  for (let f = 0; f <= b.floors; f++) { const y = f * FLOOR_H; if (f) g.box('concrete', x0 - 0.3, y, z0 - 0.3, x1 + 0.3, y + 0.2, z1 + 0.3, c, 0.3, ''); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = x0 + 0.2 + i * (b.w - 0.4) / nx, z = z0 + 0.2 + j * (b.d - 0.4) / nz, h = f === b.floors ? 1.0 : FLOOR_H; if (f === b.floors) for (const q of [-0.1, 0.1]) g.box('flat', x + q - 0.015, y + 0.2, z - 0.015, x + q + 0.015, y + 1.5, z + 0.015, col('#6b3a22')); else g.box('concrete', x - 0.2, y, z - 0.2, x + 0.2, y + h, z + 0.2, c, 0.4, 'tb'); } }
  for (let f = 0; f < b.floors; f++) for (const [a, d, e, h] of [[x0, z0, x1, z0 + 0.2], [x0, z1 - 0.2, x1, z1], [x0, z0, x0 + 0.2, z1], [x1 - 0.2, z0, x1, z1]]) if (f === 0 || r.chance(0.55)) g.box('brick', a, f * FLOOR_H, d, e, f * FLOOR_H + (f ? r.range(1, FLOOR_H) : FLOOR_H), h, col('#d8c4b8'), 0.45, 'b');
}
