import { BTN } from '../../../shared/constants';
import type { Input } from '../game/Input';
import { press, stick, touch } from '../game/touch';
import { cls, css, h, text } from './dom';

/** Drawn on a 24 by 24 field with one pen. */
const ICON: Record<string, string> = {
  torch: 'M7 3h10v3l-2.5 4v11h-5V10L7 6zM7 6h10M12 13v2.5', photo: 'M3 8h4.2L9 5h6l1.8 3H21v11H3zM12 9.800a3.4 3.4 0 1 0 0 6.800a3.4 3.4 0 1 0 0-6.8', jump: 'M12 20V5M5.5 11.500L12 5l6.5 6.5', crouch: 'M12 3v11M5.5 8.500L12 15l6.5-6.500M5 20h14',
  hide: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4.5 4.500l15 15', talk: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', mark: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 7v4M12 13.500v.1', chat: 'M4 5h16v11H10l-4 4v-4H4z',
  book: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14', pause: 'M8.5 5v14M15.5 5v14', next: 'M9 5l7 7-7 7', fly: 'M3 11l18-8-6 18-3-7z', hunt: 'M6 3c0 7 .8 12 3 18M12 3c0 7 .8 12 3 18M18 3c0 6 .6 11 2.500 16', shape: 'M5 21v-9.500a7 7 0 0 1 14 0V21l-3.500-2.600L12 21l-3.500-2.600zM9.300 11.300v.1M14.700 11.300v.1', call: 'M4 10v4h3l6 4V6l-6 4zM16.500 9a4.200 4.200 0 0 1 0 6M19 6.300a8 8 0 0 1 0 11.400', rain: 'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 9.6 1.400A3.4 3.4 0 0 1 17 14zM8 17l-1 3M12.5 17l-1 3M17 17l-1 3',
};
const icon = (n: string) => { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[n]); s.append(p); return s; };

/** Every button: what it presses, its picture and its word. `RMB` and `LMB` are the mouse buttons, which some things listen to. */
const KEYS = { use: ['KeyE', '', 'Use'], photo: ['RMB', 'photo', 'Photo'], torch: ['KeyL', 'torch', 'Torch'], jump: ['Space', 'jump', 'Jump'], crouch: ['KeyC', 'crouch', 'Crouch'], hide: ['KeyH', 'hide', 'Hide'], talk: ['KeyG', 'talk', 'Talk'], mark: ['KeyV', 'mark', 'Mark'], chat: ['KeyT', 'chat', 'Chat'], book: ['KeyB', 'book', 'Book'], pause: ['KeyP', 'pause', 'Pause'], next: ['LMB', 'next', 'Next player'], fly: ['KeyF', 'fly', 'Fly'], rain: ['KeyN', 'rain', 'Weather'], down: ['KeyQ', 'crouch', 'Down'], /* Chaos */ hunt: ['LMB', 'hunt', 'Hunt'], shape: ['KeyH', 'shape', 'Appear'], call: ['KeyF', 'call', 'Call'], send: ['KeyF', 'fly', 'Locate'] } as const;
export type PadKey = keyof typeof KEYS;
export interface PadState { /** Nothing on the screen may be pressed while something else is in front. */ on: boolean; mode: 'walk' | 'ride' | 'down' | 'taken' | 'watch' | 'fly' | 'mist' | 'hunt'; /** Chaos: taking shape is possible, and the part of a pause that is left for calling or for the location. */ ready?: boolean; pause?: number; use?: 'hold' | 'tap' | null; hide?: boolean; hold?: number; /** Part of the camera's charge that is missing. */ cd?: number; torch: boolean; crouch: boolean; mic?: { on: boolean; live: boolean; level: number; does: string } }
interface Finger { what: 'stick' | 'look'; x: number; y: number; key: HTMLElement | null }

/** Sticks and buttons for a touchscreen. The left thumb walks: the stick appears where it lands. The right thumb looks around, also while it holds a button down. */
export class Pad {
  readonly root: HTMLElement; private ring = h('div.ring-stick', { 'aria-hidden': 'true' }, h('i')); private fingers = new Map<number, Finger>(); private b = {} as Record<PadKey, HTMLElement>; private on = false; private fly = false;
  constructor(private input: Input, keys: PadKey[]) {
    this.root = h('div.pad', { oncontextmenu: (e: Event) => e.preventDefault() }, this.ring, keys.map(k => { const [, pic, t] = KEYS[k], el = this.b[k] = h('div.pk', { role: 'button', 'aria-label': t, 'data-p': k }, pic ? icon(pic) : null, h('b', null, t), h('i')); return el; })); const r = this.root;
    r.addEventListener('pointerdown', e => { e.preventDefault(); const key = (e.target as HTMLElement).closest<HTMLElement>('.pk'); if (key) { this.send(key, true); this.fingers.set(e.pointerId, { what: 'look', x: e.clientX, y: e.clientY, key }); return; } const left = e.clientX < innerWidth * 0.42 && !/taken|watch/.test(r.dataset.m ?? ''); if (left && [...this.fingers.values()].some(f => f.what === 'stick')) return; this.fingers.set(e.pointerId, { what: left ? 'stick' : 'look', x: e.clientX, y: e.clientY, key: null }); if (left) { css(this.ring, 'left', e.clientX + 'px'); css(this.ring, 'top', e.clientY + 'px'); cls(this.ring, 'held', true); } });
    r.addEventListener('pointermove', e => { const f = this.fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; if (f.what === 'look') { f.x = e.clientX; f.y = e.clientY; input.turn(dx, dy); return; } const R = this.ring.clientWidth / 2 || 52, x = dx / R, y = dy / R, n = Math.max(1, Math.hypot(x, y)), b = stick(x, y, !this.fly); input.stick = b; cls(this.ring, 'far', !!(b & BTN.sprint)); (this.ring.firstChild as HTMLElement).style.transform = `translate(${(x / n * R * 0.72).toFixed(1)}px,${(y / n * R * 0.72).toFixed(1)}px)`; });
    const up = (e: PointerEvent) => { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); if (f.key) this.send(f.key, false); if (f.what === 'stick') this.rest(); }; r.addEventListener('pointerup', up); r.addEventListener('pointercancel', up);
    document.addEventListener('visibilitychange', this.drop); addEventListener('blur', this.drop);
  }
  private send(el: HTMLElement, down: boolean) { const c = KEYS[el.dataset.p as PadKey][0]; cls(el, 'held', down); if (c === 'RMB' || c === 'LMB') { if (down && this.input.enabled) this.input.onClick(c === 'RMB' ? 2 : 0); } else press(c, down); }
  private rest() { this.input.stick = 0; cls(this.ring, 'held', false); cls(this.ring, 'far', false); css(this.ring, 'left', ''); css(this.ring, 'top', ''); (this.ring.firstChild as HTMLElement).style.transform = ''; }
  /** Lets go of everything, as when a call comes in or the phone is locked. */
  private drop = () => { for (const f of this.fingers.values()) if (f.key) this.send(f.key, false); this.fingers.clear(); this.rest(); };
  update(s: PadState) {
    const on = s.on && touch.on && this.input.enabled; if (on !== this.on) { this.on = on; cls(this.root, 'on', on); if (!on) this.drop(); } if (!on) return; if (this.root.dataset.m !== s.mode) this.root.dataset.m = s.mode; this.fly = s.mode === 'fly'; const b = this.b;
    if (b.use) { cls(b.use, 'lit', !!s.use); css(b.use, '--p', ((s.hold ?? 0) * 100).toFixed(0)); text(b.use.firstChild as HTMLElement, s.use === 'hold' ? 'Hold' : s.use === 'tap' ? 'Tap' : 'Use'); } if (b.hide) cls(b.hide, 'lit', !!s.hide); if (b.photo) { css(b.photo, '--cd', ((s.cd ?? 0) * 100).toFixed(0) + '%'); cls(b.photo, 'wait', !!s.cd); } if (b.shape) { text(b.shape.querySelector('b')!, s.mode === 'mist' ? 'Appear' : 'Vanish'); cls(b.shape, 'lit', !!s.ready); } for (const k of [b.call, b.send]) if (k) { css(k, '--cd', ((s.pause ?? 0) * 100).toFixed(0) + '%'); cls(k, 'wait', !!s.pause); } if (b.torch) cls(b.torch, 'set', s.torch); if (b.crouch) cls(b.crouch, 'set', s.crouch);
    if (b.fly) cls(b.fly, 'set', this.fly); if (b.jump) text(b.jump.querySelector('b')!, this.fly ? 'Up' : 'Jump'); if (b.talk && s.mic) { cls(b.talk, 'live', s.mic.live); cls(b.talk, 'mute', !s.mic.on); text(b.talk.querySelector('b')!, s.mic.does); css(b.talk, '--cd', (s.mic.on ? s.mic.level * 100 : 0).toFixed(0) + '%'); }
  }
  dispose() { this.drop(); document.removeEventListener('visibilitychange', this.drop); removeEventListener('blur', this.drop); this.root.remove(); }
}
