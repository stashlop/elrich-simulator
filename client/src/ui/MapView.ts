import { CROSS_W, type World } from '../../../shared/world';

export interface MapItem { x: number; z: number; kind: 'me' | 'mate' | 'last' | 'sus' | 'noise' | 'npc' | 'spotted' | 'home' | 'station' | 'trail' | 'elrich' | 'auto' | 'stall'; label?: string; yaw?: number; color?: string; r?: number }
const S = 2, X0 = -70, Z0 = -180, W = 1360, H = 360; // map texture: 2 px per metre

/** Draws the town once into a texture, then the rotating minimap and the full map from it. Friends' maps never contain Elrich's live position, because the client does not have it. */
export class MapView {
  private base = document.createElement('canvas');
  constructor(w: World) {
    const c = this.base; c.width = W * S; c.height = H * S; const g = c.getContext('2d')!; g.scale(S, S); g.translate(-X0, -Z0); g.fillStyle = '#d9ceb4'; g.fillRect(X0, Z0, W, H); g.fillStyle = '#c6b892'; g.fillRect(X0, Z0, 72, H);
    g.fillStyle = '#f7f1e1'; for (const r of w.roads) if (r.alongX) g.fillRect(r.x0 - 4, r.z0 - r.w / 2, r.x1 - r.x0 + 8, r.w); else g.fillRect(r.x0 - CROSS_W / 2, r.z0, CROSS_W, r.z1 - r.z0); g.fillStyle = '#f2d98a'; for (const r of w.roads) if (r.main) g.fillRect(r.x0 - 4, r.z0 - r.w / 2, r.x1 - r.x0 + 8, r.w);
    for (const q of w.grounds) { g.fillStyle = q.kind === 'park' ? '#a9c08a' : q.kind === 'dirt' ? '#cdb489' : '#e6dcc4'; g.fillRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0); } g.fillStyle = '#b29f80'; for (const b of w.buildings) g.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    g.strokeStyle = '#6d6352'; g.lineWidth = 0.9; for (const x of [-26.7, -31, -48, -52]) { g.beginPath(); g.moveTo(x, Z0); g.lineTo(x, Z0 + H); g.stroke(); } g.fillStyle = '#5a4a35'; g.font = '700 9px Khand'; g.textAlign = 'center'; for (const a of w.areas) { g.fillStyle = 'rgba(217,206,180,.82)'; const m = g.measureText(a.name).width; g.fillRect(a.x - m / 2 - 2, a.z - 7, m + 4, 10); g.fillStyle = '#4a3b28'; g.fillText(a.name, a.x, a.z); }
  }
  private icon(g: CanvasRenderingContext2D, i: MapItem, k: number, up: number) {
    g.save(); g.translate(i.x, i.z); g.scale(k, k); g.rotate(up); const dot = (c: string, r: number, s = '#14110c') => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = s; g.stroke(); }; const txt = (t: string, c: string, px = 11, dy = 4) => { g.font = `700 ${px}px Khand`; g.textAlign = 'center'; g.fillStyle = c; g.fillText(t, 0, dy); };
    switch (i.kind) {
      case 'me': case 'mate': case 'elrich': g.rotate(-up); g.rotate(-(i.yaw ?? 0)); g.beginPath(); g.moveTo(0, 11); g.lineTo(7.5, -7); g.lineTo(0, -3); g.lineTo(-7.5, -7); g.closePath(); g.fillStyle = i.kind === 'me' ? '#ffffff' : i.color ?? '#2f7d5a'; g.fill(); g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = '#14110c'; g.stroke(); break;
      case 'last': dot('#f5c518', 10); txt('?', '#14110c', 17, 6); break; case 'sus': dot('#d63a26', 8); txt('!', '#fff', 14, 5); break; case 'noise': dot('#fff', 7); txt('♪', '#14110c', 12, 4); break; case 'npc': dot('#8a5a9c', 8); txt('?', '#fff', 13, 5); break; case 'spotted': dot('#ff3b1f', 11, '#fff'); txt('!', '#fff', 17, 6); break;
      case 'home': dot('#1f7a4d', 10, '#fff'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -6); g.lineTo(6, 0); g.lineTo(4, 0); g.lineTo(4, 5); g.lineTo(-4, 5); g.lineTo(-4, 0); g.lineTo(-6, 0); g.fill(); break;
      case 'station': g.fillStyle = '#14110c'; g.fillRect(-17, -8, 34, 16); g.fillStyle = '#f5c518'; g.fillRect(-15, -6, 30, 12); txt('VIRAR', '#14110c', 11, 4); break; case 'auto': dot('#f5c518', 4); break; case 'stall': dot('#c8641e', 3.4); break; case 'trail': dot('rgba(245,197,24,.75)', 3.4); break;
    }
    if (i.label && k < 1.4) { g.font = '700 12px Khand'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#f7f1e1'; g.strokeText(i.label, 0, -14); g.fillStyle = '#14110c'; g.fillText(i.label, 0, -14); } g.restore();
  }
  private zones(g: CanvasRenderingContext2D, items: MapItem[]) { for (const i of items) if (i.r) { g.beginPath(); g.arc(i.x, i.z, i.r, 0, 7); g.fillStyle = 'rgba(214,58,38,.13)'; g.fill(); g.lineWidth = 1.4; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(190,40,20,.85)'; g.stroke(); g.setLineDash([]); if (i.yaw !== undefined && i.kind === 'last') { g.beginPath(); g.moveTo(i.x, i.z); g.lineTo(i.x + Math.sin(i.yaw) * 26, i.z + Math.cos(i.yaw) * 26); g.lineWidth = 3; g.strokeStyle = '#b3260f'; g.stroke(); } } }
  /** Round, heading-up. Important markers outside the disc stick to its edge. */
  mini(cv: HTMLCanvasElement, x: number, z: number, yaw: number, items: MapItem[], m = 1.5) {
    const g = cv.getContext('2d')!, n = cv.width, R = n / 2, d = n / 210; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip(); g.fillStyle = '#cbbd98'; g.fillRect(0, 0, n, n); const rot = -Math.PI / 2 - Math.atan2(Math.cos(yaw), Math.sin(yaw)); const s = m * d; g.translate(R, R * 1.12); g.rotate(rot); g.scale(s, s); g.translate(-x, -z); g.drawImage(this.base, X0, Z0, W, H); this.zones(g, items);
    const lim = (R - 14 * d) / s, cx = x + Math.sin(yaw) * R * 0.12 / s, cz = z + Math.cos(yaw) * R * 0.12 / s; for (const i of items) { let q = i; const dx = i.x - cx, dz = i.z - cz, l = Math.hypot(dx, dz); if (l > lim) { if (['trail', 'auto', 'stall'].includes(i.kind)) continue; q = { ...i, x: cx + dx / l * lim, z: cz + dz / l * lim }; } this.icon(g, { ...q, label: undefined }, 1 / m, -rot); } g.restore();
  }
  private fit(cv: HTMLCanvasElement) { const s = Math.min(cv.width / W, cv.height / H); return { s, ox: (cv.width - W * s) / 2 - X0 * s, oy: (cv.height - H * s) / 2 - Z0 * s }; }
  full(cv: HTMLCanvasElement, items: MapItem[]) { const g = cv.getContext('2d')!, f = this.fit(cv), d = cv.width / cv.clientWidth; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(f.s, 0, 0, f.s, f.ox, f.oy); g.drawImage(this.base, X0, Z0, W, H); this.zones(g, items); for (const i of items) this.icon(g, i, d / f.s * 1.05, 0); }
  pick(cv: HTMLCanvasElement, e: MouseEvent) { const r = cv.getBoundingClientRect(), f = this.fit(cv), k = cv.width / r.width; return { x: ((e.clientX - r.left) * k - f.ox) / f.s, z: ((e.clientY - r.top) * k - f.oy) / f.s }; }
}
