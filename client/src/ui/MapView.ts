import { bend, CROSS_W, RURAL_X, type World } from '../../../shared/world';

export interface MapItem { x: number; z: number; kind: 'me' | 'mate' | 'last' | 'sus' | 'noise' | 'npc' | 'spotted' | 'home' | 'station' | 'trail' | 'elrich' | 'auto' | 'stall'; label?: string; yaw?: number; color?: string; r?: number }
const S = 2, XA = -70, XB = 1290, ZE = 180; // 2 px per metre; the stretch of town that is drawn

/** Where the centre line of the walk lies on a north-up map, one entry per metre of x. */
const LINE = (() => { const p: [number, number][] = [[0, 0]]; for (let x = XA; x < XB; x++) { const [a, b] = p[p.length - 1], t = bend(x + 0.5); p.push([a + Math.cos(t), b + Math.sin(t)]); } return p; })();
/** World position to map position. The world is a straight grid; the map shows the bends of the real road. */
function warp(x: number, z: number): [number, number] { const c = Math.max(XA, Math.min(XB, x)), i = Math.min(LINE.length - 2, Math.floor(c - XA)), f = c - XA - i, [a, b] = LINE[i], [d, e] = LINE[i + 1], t = bend(x), o = x - c, C = Math.cos(t), N = Math.sin(t); return [a + (d - a) * f + o * C - z * N, b + (e - b) * f + o * N + z * C]; }
/** Direction on the map of someone at x looking along yaw. */
const heading = (x: number, yaw: number) => Math.atan2(Math.cos(yaw), Math.sin(yaw)) + bend(x);
const BOX = (() => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let x = XA; x <= XB; x += 5) for (const z of [-ZE, ZE]) { const [a, b] = warp(x, z); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); } return { x0: x0 - 6, y0: y0 - 6, w: x1 - x0 + 12, h: y1 - y0 + 12 }; })();

/** Draws the town once into a texture, then the rotating minimap and the full map from it. Friends' maps never contain Elrich's live position, because the client does not have it. */
export class MapView {
  private base = document.createElement('canvas');
  constructor(w: World) {
    const c = this.base; c.width = Math.ceil(BOX.w * S); c.height = Math.ceil(BOX.h * S); const g = c.getContext('2d')!; g.scale(S, S); g.translate(-BOX.x0, -BOX.y0);
    const rect = (col: string, x0: number, z0: number, x1: number, z1: number) => { x0 = Math.max(XA, x0); x1 = Math.min(XB, x1); z0 = Math.max(-ZE, z0); z1 = Math.min(ZE, z1); if (x1 <= x0 || z1 <= z0) return; g.fillStyle = col; g.beginPath(); const n = Math.max(1, Math.ceil((x1 - x0) / 8)); for (let i = 0; i <= n; i++) g.lineTo(...warp(x0 + (x1 - x0) * i / n, z0)); for (let i = n; i >= 0; i--) g.lineTo(...warp(x0 + (x1 - x0) * i / n, z1)); g.fill(); };
    rect('#d9ceb4', XA, -ZE, XB, ZE); rect('#c6b892', XA, -ZE, 2, ZE); rect('#bcc593', RURAL_X, -ZE, XB, ZE);
    const road = (col: string, r: World['roads'][number]) => r.alongX ? rect(col, r.x0 - 4, r.z0 - r.w / 2, r.x1 + 4, r.z0 + r.w / 2) : rect(col, r.x0 - CROSS_W / 2, r.z0, r.x0 + CROSS_W / 2, r.z1);
    for (const q of w.grounds) if (q.kind !== 'water') rect({ park: '#a9c08a', dirt: '#cdb489', paved: '#e6dcc4', marsh: '#b3bf86' }[q.kind], q.x0, q.z0, q.x1, q.z1); for (const r of w.roads) road('#f7f1e1', r); for (const r of w.roads) if (r.main) road('#f2d98a', r);
    for (const q of w.grounds) if (q.kind === 'water') rect('#86b4c8', q.x0, q.z0, q.x1, q.z1); for (const b of w.buildings) rect('#b29f80', b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2);
    for (const x of [-26.7, -31, -48, -52]) rect('#6d6352', x - 0.45, -ZE, x + 0.45, ZE); g.font = '700 9px Khand'; g.textAlign = 'center';
    const put: number[][] = []; for (const a of [...w.areas].sort((p, q) => Math.abs(p.z) - Math.abs(q.z))) { const [x, y] = warp(a.x, a.z), m = g.measureText(a.name).width; if (put.some(p => Math.abs(p[0] - x) < (p[2] + m) / 2 + 3 && Math.abs(p[1] - y) < 11)) continue; put.push([x, y, m]); g.fillStyle = 'rgba(217,206,180,.82)'; g.fillRect(x - m / 2 - 2, y - 7, m + 4, 10); g.fillStyle = '#4a3b28'; g.fillText(a.name, x, y); }
  }
  /** How far the road at x is turned from the world's own axes, for the north marker. */
  turn(x: number) { return bend(x); }
  private icon(g: CanvasRenderingContext2D, i: MapItem, k: number, up: number, at = warp(i.x, i.z)) {
    g.save(); g.translate(at[0], at[1]); g.scale(k, k); g.rotate(up); const dot = (c: string, r: number, s = '#14110c') => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = s; g.stroke(); }; const txt = (t: string, c: string, px = 11, dy = 4) => { g.font = `700 ${px}px Khand`; g.textAlign = 'center'; g.fillStyle = c; g.fillText(t, 0, dy); };
    switch (i.kind) {
      case 'me': case 'mate': case 'elrich': { const a = bend(i.x) - (i.yaw ?? 0) - up; g.rotate(a); g.beginPath(); g.moveTo(0, 11); g.lineTo(7.5, -7); g.lineTo(0, -3); g.lineTo(-7.5, -7); g.closePath(); g.fillStyle = i.kind === 'me' ? '#ffffff' : i.color ?? '#2f7d5a'; g.fill(); g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = '#14110c'; g.stroke(); g.rotate(-a); break; }
      case 'last': dot('#f5c518', 10); txt('?', '#14110c', 17, 6); break; case 'sus': dot('#d63a26', 8); txt('!', '#fff', 14, 5); break; case 'noise': dot('#fff', 7); txt('♪', '#14110c', 12, 4); break; case 'npc': dot('#8a5a9c', 8); txt('?', '#fff', 13, 5); break; case 'spotted': dot('#ff3b1f', 11, '#fff'); txt('!', '#fff', 17, 6); break;
      case 'home': dot('#1f7a4d', 10, '#fff'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -6); g.lineTo(6, 0); g.lineTo(4, 0); g.lineTo(4, 5); g.lineTo(-4, 5); g.lineTo(-4, 0); g.lineTo(-6, 0); g.fill(); break;
      case 'station': g.fillStyle = '#14110c'; g.fillRect(-17, -8, 34, 16); g.fillStyle = '#f5c518'; g.fillRect(-15, -6, 30, 12); txt('VIRAR', '#14110c', 11, 4); break; case 'auto': dot('#f5c518', 4); break; case 'stall': dot('#c8641e', 3.4); break; case 'trail': dot('rgba(245,197,24,.75)', 3.4); break;
    }
    if (i.label) { g.font = '700 12px Khand'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#f7f1e1'; g.strokeText(i.label, 0, -14); g.fillStyle = '#14110c'; g.fillText(i.label, 0, -14); } g.restore();
  }
  private zones(g: CanvasRenderingContext2D, items: MapItem[]) { for (const i of items) if (i.r) { const [x, y] = warp(i.x, i.z); g.beginPath(); g.arc(x, y, i.r, 0, 7); g.fillStyle = 'rgba(214,58,38,.13)'; g.fill(); g.lineWidth = 1.4; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(190,40,20,.85)'; g.stroke(); g.setLineDash([]); if (i.yaw !== undefined && i.kind === 'last') { const a = heading(i.x, i.yaw); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); g.lineWidth = 3; g.strokeStyle = '#b3260f'; g.stroke(); } } }
  private town(g: CanvasRenderingContext2D) { g.drawImage(this.base, BOX.x0, BOX.y0, this.base.width / S, this.base.height / S); }
  /** Round, heading-up. Important markers outside the disc stick to its edge. */
  mini(cv: HTMLCanvasElement, x: number, z: number, yaw: number, items: MapItem[], m = 1.5) {
    const g = cv.getContext('2d')!, n = cv.width, R = n / 2, d = n / 210, [px, py] = warp(x, z), a = heading(x, yaw), rot = -Math.PI / 2 - a, s = m * d; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip(); g.fillStyle = '#cbbd98'; g.fillRect(0, 0, n, n); g.translate(R, R * 1.12); g.rotate(rot); g.scale(s, s); g.translate(-px, -py); this.town(g); this.zones(g, items);
    const lim = (R - 14 * d) / s, cx = px + Math.cos(a) * R * 0.12 / s, cy = py + Math.sin(a) * R * 0.12 / s; for (const i of items) { let at = warp(i.x, i.z); const dx = at[0] - cx, dy = at[1] - cy, l = Math.hypot(dx, dy); if (l > lim) { if (['trail', 'auto', 'stall'].includes(i.kind)) continue; at = [cx + dx / l * lim, cy + dy / l * lim]; } this.icon(g, { ...i, label: undefined }, 1 / m, -rot, at); } g.restore();
  }
  private fit(cv: HTMLCanvasElement) { const s = Math.min(cv.width / BOX.w, cv.height / BOX.h); return { s, ox: (cv.width - BOX.w * s) / 2 - BOX.x0 * s, oy: (cv.height - BOX.h * s) / 2 - BOX.y0 * s }; }
  /** The whole route, north up. */
  full(cv: HTMLCanvasElement, items: MapItem[]) {
    const g = cv.getContext('2d')!, f = this.fit(cv), d = cv.width / cv.clientWidth; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(f.s, 0, 0, f.s, f.ox, f.oy); this.town(g); this.zones(g, items); for (const i of items) this.icon(g, i, d / f.s * 1.05, 0);
    g.setTransform(d, 0, 0, d, 0, 0); g.font = '500 13px Mukta,sans-serif'; g.textAlign = 'right'; g.fillStyle = '#d8cdb5'; g.fillText('North is up. Based on © OpenStreetMap contributors', cv.clientWidth - 6, cv.clientHeight - 8);
  }
  /** The world position under the mouse. */
  pick(cv: HTMLCanvasElement, e: MouseEvent) {
    const r = cv.getBoundingClientRect(), f = this.fit(cv), k = cv.width / r.width, u = ((e.clientX - r.left) * k - f.ox) / f.s, v = ((e.clientY - r.top) * k - f.oy) / f.s; let best = { x: 0, z: 0 }, m = 1e9;
    for (let x = XA; x <= XB; x++) { const [a, b] = warp(x, 0), t = bend(x), z = -(u - a) * Math.sin(t) + (v - b) * Math.cos(t), off = Math.abs((u - a) * Math.cos(t) + (v - b) * Math.sin(t)), q = off * 50 + Math.abs(z); if (q < m) { m = q; best = { x, z }; } } return best;
  }
}
