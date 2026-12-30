import { REPLAY_STEP, type MatchResult } from '../../../shared/types';
import { POOLS } from '../../../shared/flood';
import { touch } from '../game/touch';
import { bend, CROSS_W, RURAL_X, type World } from '../../../shared/world';

export interface MapItem { x: number; z: number; kind: 'me' | 'mate' | 'last' | 'sus' | 'noise' | 'npc' | 'spotted' | 'home' | 'station' | 'trail' | 'elrich' | 'auto' | 'stall' | 'cctv' | 'down' | 'bike' | 'shrine' | 'clue'; label?: string; yaw?: number; color?: string; r?: number }
export const MATE_COLOR: Record<string, string> = { runner: '#1f9e8c', tracker: '#d5484f', expert: '#4f77c9', medic: '#c9a227' };
const NAMES: Partial<Record<MapItem['kind'], string>> = { home: 'Friend’s house', last: 'Dad’s old location', sus: 'Marked', auto: 'Auto stand', bike: 'Motorbike', stall: 'Food stall', cctv: 'CCTV camera', shrine: 'Temple bell', clue: 'His tracks', down: 'Friend down', npc: 'Unknown number' };
/** Left out of the round map when they are off its edge. */
const SMALL = new Set<MapItem['kind']>(['trail', 'auto', 'stall', 'cctv', 'bike', 'shrine']);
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
  /** In the monsoon the flooded streets are on the map. */ wet = false; private pools = new Path2D();
  private base = document.createElement('canvas');
  constructor(w: World) {
    for (const p of POOLS) { for (let i = 0; i < 20; i++) { const [x, y] = warp(p.x + Math.cos(i / 10 * Math.PI) * p.a * 0.94, p.z + Math.sin(i / 10 * Math.PI) * p.b * 0.94); if (i) this.pools.lineTo(x, y); else this.pools.moveTo(x, y); } this.pools.closePath(); }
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
  private icon(g: CanvasRenderingContext2D, i: MapItem, k: number, up: number, at = warp(i.x, i.z), label = i.label) {
    g.save(); g.translate(at[0], at[1]); g.scale(k, k); g.rotate(up); const dot = (c: string, r: number, s = '#14110c') => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = s; g.stroke(); }; const txt = (t: string, c: string, px = 11, dy = 4) => { g.font = `700 ${px}px Khand`; g.textAlign = 'center'; g.fillStyle = c; g.fillText(t, 0, dy); };
    switch (i.kind) {
      case 'me': case 'mate': case 'elrich': { const a = bend(i.x) - (i.yaw ?? 0) - up; g.rotate(a); g.beginPath(); g.moveTo(0, 11); g.lineTo(7.5, -7); g.lineTo(0, -3); g.lineTo(-7.5, -7); g.closePath(); g.fillStyle = i.kind === 'me' ? '#ffffff' : i.color ?? '#2f7d5a'; g.fill(); g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = '#14110c'; g.stroke(); g.rotate(-a); break; }
      case 'last': dot('#f5c518', 10); txt('?', '#14110c', 17, 6); break; case 'sus': dot('#d63a26', 8); txt('!', '#fff', 14, 5); break; case 'noise': dot('#fff', 7); txt('♪', '#14110c', 12, 4); break; case 'npc': dot('#8a5a9c', 8); txt('?', '#fff', 13, 5); break; case 'spotted': dot('#ff3b1f', 11, '#fff'); txt('!', '#fff', 17, 6); break;
      case 'home': dot('#1f7a4d', 10, '#fff'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -6); g.lineTo(6, 0); g.lineTo(4, 0); g.lineTo(4, 5); g.lineTo(-4, 5); g.lineTo(-4, 0); g.lineTo(-6, 0); g.fill(); break;
      case 'station': g.fillStyle = '#14110c'; g.fillRect(-17, -8, 34, 16); g.fillStyle = '#f5c518'; g.fillRect(-15, -6, 30, 12); txt('VIRAR', '#14110c', 11, 4); break; case 'auto': dot('#f5c518', 4); break; case 'bike': dot('#e8742a', 6.5); g.lineWidth = 1.5; g.strokeStyle = '#fff'; for (const q of [-2.6, 2.6]) { g.beginPath(); g.arc(q, 1, 1.7, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-2.6, 1); g.lineTo(0, -2); g.lineTo(2.6, 1); g.stroke(); break; case 'clue': dot('#2f9e8c', 9, '#fff'); g.fillStyle = '#fff'; for (const [x, y] of [[-2.4, 2], [2.4, -2.4]]) { g.beginPath(); g.ellipse(x, y, 1.7, 2.7, 0.15, 0, 7); g.fill(); g.beginPath(); g.arc(x - 0.2, y + 4, 1.3, 0, 7); g.fill(); } break; case 'shrine': g.beginPath(); g.moveTo(-5.5, 5); g.lineTo(-5.5, 0); g.lineTo(-3.4, -1.4); g.lineTo(0, -8.5); g.lineTo(3.4, -1.4); g.lineTo(5.5, 0); g.lineTo(5.5, 5); g.closePath(); g.fillStyle = '#d9621c'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.fillRect(-1.5, 0.8, 3, 4.2); break; case 'stall': dot('#c8641e', 3.4); break; case 'cctv': g.fillStyle = '#1d4f91'; g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(-6.5, -5, 13, 10, 2); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fillStyle = '#fff'; g.fill(); break; case 'down': dot('#d63a26', 9, '#fff'); g.fillStyle = '#fff'; g.fillRect(-1.8, -5.5, 3.6, 11); g.fillRect(-5.5, -1.8, 11, 3.6); break; case 'trail': dot('rgba(245,197,24,.75)', 3.4); break;
    }
    if (label) { g.font = '700 12px Khand'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#f7f1e1'; g.strokeText(label, 0, -14); g.fillStyle = '#14110c'; g.fillText(label, 0, -14); } g.restore();
  }
  private zones(g: CanvasRenderingContext2D, items: MapItem[]) { for (const i of items) if (i.r) { const [x, y] = warp(i.x, i.z); g.beginPath(); g.arc(x, y, i.r, 0, 7); g.fillStyle = 'rgba(214,58,38,.13)'; g.fill(); g.lineWidth = 1.4; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(190,40,20,.85)'; g.stroke(); g.setLineDash([]); if (i.yaw !== undefined && i.kind === 'last') { const a = heading(i.x, i.yaw); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); g.lineWidth = 3; g.strokeStyle = '#b3260f'; g.stroke(); } } }
  private town(g: CanvasRenderingContext2D) { g.drawImage(this.base, BOX.x0, BOX.y0, this.base.width / S, this.base.height / S); if (this.wet) { g.fillStyle = 'rgba(74,126,160,.62)'; g.fill(this.pools); } }
  /** Round, heading-up. Important markers outside the disc stick to its edge. */
  mini(cv: HTMLCanvasElement, x: number, z: number, yaw: number, items: MapItem[], m = 1.5) {
    const g = cv.getContext('2d')!, n = cv.width, R = n / 2, d = n / 210, [px, py] = warp(x, z), a = heading(x, yaw), rot = -Math.PI / 2 - a, s = m * d; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip(); g.fillStyle = '#cbbd98'; g.fillRect(0, 0, n, n); g.translate(R, R * 1.12); g.rotate(rot); g.scale(s, s); g.translate(-px, -py); this.town(g); this.zones(g, items);
    const lim = (R - 14 * d) / s, cx = px + Math.cos(a) * R * 0.12 / s, cy = py + Math.sin(a) * R * 0.12 / s; for (const i of items) { let at = warp(i.x, i.z); const dx = at[0] - cx, dy = at[1] - cy, l = Math.hypot(dx, dy); if (l > lim) { if (SMALL.has(i.kind)) continue; at = [cx + dx / l * lim, cy + dy / l * lim]; } this.icon(g, i, 1 / m, -rot, at, ''); } g.restore();
  }
  private views = new WeakMap<HTMLCanvasElement, { z: number; x: number; y: number }>();
  /** Scroll to zoom at the mouse or pinch with two fingers, drag to move. A drag never counts as a click on the map. */
  private view(cv: HTMLCanvasElement) {
    let v = this.views.get(cv); if (v) return v; const w = v = { z: 1, x: BOX.x0 + BOX.w / 2, y: BOX.y0 + BOX.h / 2 }; this.views.set(cv, w); let drag: { x: number; y: number; far: number } | null = null, moved = false; const px = () => cv.width / cv.getBoundingClientRect().width / this.fit(cv).s;
    const hold = () => { const s = this.fit(cv).s, a = Math.max(0, (BOX.w - cv.width / s) / 2), b = Math.max(0, (BOX.h - cv.height / s) / 2), cx = BOX.x0 + BOX.w / 2, cy = BOX.y0 + BOX.h / 2; w.x = Math.max(cx - a, Math.min(cx + a, w.x)); w.y = Math.max(cy - b, Math.min(cy + b, w.y)); };
    const zoom = (X: number, Y: number, k: number) => { const r = cv.getBoundingClientRect(), dx = X - r.left - r.width / 2, dy = Y - r.top - r.height / 2, a = px(); w.z = Math.max(1, Math.min(7, w.z * k)); const b = px(); w.x += dx * (a - b); w.y += dy * (a - b); hold(); }; cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0016)); }, { passive: false }); const two = new Map<number, [number, number]>();
    cv.addEventListener('pointerdown', e => { two.set(e.pointerId, [e.clientX, e.clientY]); if (two.size > 1) { drag = null; moved = true; return; } drag = { x: e.clientX, y: e.clientY, far: 0 }; moved = false; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (two.size === 2 && two.has(e.pointerId)) { const far = () => { const [p, q] = [...two.values()]; return Math.max(20, Math.hypot(p[0] - q[0], p[1] - q[1])); }, was = far(); two.set(e.pointerId, [e.clientX, e.clientY]); const [p, q] = [...two.values()]; zoom((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, far() / was); return; } if (!drag) return; const k = px(), dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.far > 5) { moved = true; w.x -= dx * k; w.y -= dy * k; hold(); } }); const up = (e: PointerEvent) => { two.delete(e.pointerId); drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); moved = false; } }, true); return w;
  }
  private fit(cv: HTMLCanvasElement) { const v = this.view(cv), s = Math.min(cv.width / BOX.w, cv.height / BOX.h) * v.z; return { s, ox: cv.width / 2 - v.x * s, oy: cv.height / 2 - v.y * s }; }
  /** The finished match at time t: who walked where, dad's locations and where people were knocked down. */
  replay(cv: HTMLCanvasElement, r: MatchResult, t: number) {
    const g = cv.getContext('2d')!, lines = Object.entries(r.paths).map(([role, p]) => ({ role, pts: Array.from({ length: p.length >> 1 }, (_, i) => warp(p[i * 2], p[i * 2 + 1])) })); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const l of lines) for (const [x, y] of l.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const pad = 45, s = Math.min(cv.width / (x1 - x0 + pad * 2), cv.height / (y1 - y0 + pad * 2)), k = 2 / s; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#cbbd98'; g.fillRect(0, 0, cv.width, cv.height); g.setTransform(s, 0, 0, s, cv.width / 2 - (x0 + x1) / 2 * s, cv.height / 2 - (y0 + y1) / 2 * s); this.town(g); g.lineJoin = g.lineCap = 'round';
    for (const l of lines.reverse()) { const n = Math.min(l.pts.length - 1, t / REPLAY_STEP), i = Math.floor(n), a = l.pts[i], b = l.pts[Math.min(i + 1, l.pts.length - 1)], head: [number, number] = [a[0] + (b[0] - a[0]) * (n - i), a[1] + (b[1] - a[1]) * (n - i)], c = MATE_COLOR[l.role] ?? '#14110c'; for (const [w, col] of [[4.2, 'rgba(255,255,255,.8)'], [2.4, c]] as const) { g.beginPath(); for (let q = 0; q <= i; q++) g.lineTo(...l.pts[q]); g.lineTo(...head); g.lineWidth = w * k; g.strokeStyle = col; g.stroke(); } g.beginPath(); g.arc(head[0], head[1], 5.5 * k, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 1.8 * k; g.strokeStyle = '#fff'; g.stroke(); }
    for (const f of r.fixes) if (f.t <= t) this.icon(g, { x: f.x, z: f.z, kind: 'last' }, k * 0.72, 0); for (const f of r.spots) if (f.t <= t) this.icon(g, { x: f.x, z: f.z, kind: 'down' }, k * 0.8, 0);
  }
  /** The whole route, north up. */
  full(cv: HTMLCanvasElement, items: MapItem[]) {
    const g = cv.getContext('2d')!, f = this.fit(cv), d = cv.width / cv.clientWidth; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(f.s, 0, 0, f.s, f.ox, f.oy); this.town(g); this.zones(g, items); for (const i of items) this.icon(g, i, d / f.s * 1.05, 0);
    const kinds = [...new Set(items.map(i => i.kind))].filter(q => NAMES[q]), W = cv.clientWidth, H = cv.clientHeight, at = (x: number, y: number) => { g.setTransform(d, 0, 0, d, x * d, y * d); }; at(0, 0); g.fillStyle = 'rgba(20,17,12,.86)'; g.fillRect(0, H - 30, W, 30); let x = 16; for (const q of kinds) { at(x, H - 15); this.icon(g, { x: 0, z: 0, kind: q }, 0.8, 0, [0, 0]); g.font = '500 14px Mukta,sans-serif'; g.textAlign = 'left'; g.fillStyle = '#f3ebd8'; g.fillText(NAMES[q]!, 13, 5); x += 34 + g.measureText(NAMES[q]!).width; }
    if (this.wet) { at(x, H - 15); g.fillStyle = '#7ba3b8'; g.beginPath(); g.ellipse(2, 0, 9, 5, 0, 0, 7); g.fill(); g.font = '500 14px Mukta,sans-serif'; g.textAlign = 'left'; g.fillStyle = '#f3ebd8'; g.fillText('Flooded', 17, 5); x += 34 + g.measureText('Flooded').width; }
    at(0, 0); g.font = '500 13px Mukta,sans-serif'; g.textAlign = 'right'; g.fillStyle = '#d8cdb5'; const how = `${touch.on ? 'Pinch' : 'Scroll'} to zoom, drag to move. © OpenStreetMap contributors`, tight = x + g.measureText(how).width > W - 20; /* on a small window the words go above the row of signs */ if (tight) { g.lineWidth = 3; g.strokeStyle = '#14110c'; g.strokeText(how, W - 10, H - 38); } g.fillText(how, W - 10, tight ? H - 38 : H - 10);
  }
  /** The world position under the mouse. */
  pick(cv: HTMLCanvasElement, e: MouseEvent) {
    const r = cv.getBoundingClientRect(), f = this.fit(cv), k = cv.width / r.width, u = ((e.clientX - r.left) * k - f.ox) / f.s, v = ((e.clientY - r.top) * k - f.oy) / f.s; let best = { x: 0, z: 0 }, m = 1e9;
    for (let x = XA; x <= XB; x++) { const [a, b] = warp(x, 0), t = bend(x), z = -(u - a) * Math.sin(t) + (v - b) * Math.cos(t), off = Math.abs((u - a) * Math.cos(t) + (v - b) * Math.sin(t)), q = off * 50 + Math.abs(z); if (q < m) { m = q; best = { x, z }; } } return best;
  }
}
