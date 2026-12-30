import { BTN } from '../../../shared/constants';
import { prefs } from './prefs';
import { touch } from './touch';

const MAP: Record<string, number> = { KeyW: BTN.fwd, ArrowUp: BTN.fwd, KeyS: BTN.back, ArrowDown: BTN.back, KeyA: BTN.left, ArrowLeft: BTN.left, KeyD: BTN.right, ArrowRight: BTN.right, ShiftLeft: BTN.sprint, ShiftRight: BTN.sprint, Space: BTN.jump, KeyQ: BTN.stroll, KeyE: BTN.interact };

/** Keyboard, mouse and touchscreen. Movement keys become a bit mask; one-shot keys are delivered through onKey. */
export class Input {
  yaw = 0; pitch = 0.18; enabled = false; crouch = false; /** Movement buttons held by the thumb on the screen. */ stick = 0; private down = new Set<string>(); private tapped = 0;
  onKey: (code: string) => void = () => {}; onClick: (button: number) => void = () => {}; onLock: (locked: boolean) => void = () => {};
  constructor(private el: HTMLElement) {
    addEventListener('keydown', e => {
      if ((e.target as HTMLElement).closest?.('input,select,textarea')) return; if (!this.enabled) return;
      if (MAP[e.code] || ['Tab', 'KeyC', 'F3'].includes(e.code)) e.preventDefault(); if (e.repeat) { if (MAP[e.code]) this.down.add(e.code); return; /* still held after a focus change */ } this.down.add(e.code); this.tapped |= MAP[e.code] ?? 0; if (e.code === 'KeyC') this.crouch = !this.crouch; this.onKey(e.code);
    });
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => this.down.clear());
    el.addEventListener('mousedown', e => { if (!this.enabled) return; if (!this.locked) { this.lock(); if (e.button === 0) return; } this.onClick(e.button); }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.locked || !this.enabled) return; const k = 0.0022 * prefs.sens; this.yaw -= Math.max(-200, Math.min(200, e.movementX)) * k; this.pitch = Math.max(-1.3, Math.min(0.95, this.pitch + Math.max(-200, Math.min(200, e.movementY)) * k * (prefs.invertY ? -1 : 1))); });
    document.addEventListener('pointerlockchange', () => this.onLock(this.locked));
  }
  /** A thumb dragged across the picture. A drag over half of a phone turns the head around. */
  turn(dx: number, dy: number) { if (!this.enabled) return; const k = 0.0062 * prefs.sens; this.yaw -= dx * k; this.pitch = Math.max(-1.3, Math.min(0.95, this.pitch + dy * k * 0.8 * (prefs.invertY ? -1 : 1))); }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { if (touch.on) return; try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* not allowed right now */ } }
  unlock() { if (this.locked) document.exitPointerLock(); }
  /** Buttons for this simulation tick. Quick taps between ticks still count once. */
  sample(): number { if (!this.enabled) return 0; let b = this.tapped; this.tapped = 0; for (const c of this.down) b |= MAP[c] ?? 0; b |= this.stick; if (b & (BTN.sprint | BTN.jump) && b & BTN.fwd) this.crouch = false; if (this.crouch) b |= BTN.crouch; return b; }
  reset() { this.down.clear(); this.crouch = false; this.tapped = this.stick = 0; }
}
