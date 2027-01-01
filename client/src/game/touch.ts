import { BTN } from '../../../shared/constants';

const asks = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
/** A phone or a tablet: a finger is the main way to point at things, and there is no mouse. */
export const handheld = asks('(hover:none) and (pointer:coarse)');
/** Playing with fingers right now. Whoever connects a mouse or a keyboard to a tablet, or taps the screen of a laptop, changes over with the first touch or key. */
export const touch = { on: handheld };
const set = (on: boolean) => { touch.on = on; document.documentElement.classList.toggle('touch', on); };
if (typeof document !== 'undefined') {
  set(handheld); addEventListener('pointerdown', e => set(e.pointerType !== 'mouse'), true);
  addEventListener('keydown', e => { if (e.isTrusted && /^(Key[A-Z]|Arrow\w+|Space|Tab)$/.test(e.code) && !(e.target as HTMLElement).closest?.('input')) set(false); }, true);
}

/** Buttons on the screen press the same keys as a keyboard, so that everything behind them stays the same. */
export const press = (code: string, down = true) => { document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })); };

/** Where the thumb is, measured from the middle of the stick in units of its ring, turned into the keys for walking. A small push walks quietly, a push far past the ring sprints. */
export function stick(x: number, y: number, quiet = true): number {
  const r = Math.hypot(x, y); if (r < 0.2) return 0; const way = Math.round(Math.atan2(x, -y) / (Math.PI / 4)) & 7; // 0 is straight ahead, then clockwise
  let b = [BTN.fwd, BTN.fwd | BTN.right, BTN.right, BTN.back | BTN.right, BTN.back, BTN.back | BTN.left, BTN.left, BTN.fwd | BTN.left][way]; if (r > 1.45 && b & BTN.fwd) b |= BTN.sprint; else if (quiet && r < 0.55) b |= BTN.stroll; return b;
}

/** What the server suggests, such as "HOLD E  Search the van  or  H  Hide here", taken apart: which button does it, and the words without the keys. */
export function forPad(p = ''): { text: string; use: 'hold' | 'tap' | null; hide: boolean } {
  const use = /^HOLD E /.test(p) ? 'hold' : /^E /.test(p) ? 'tap' : null, hide = /(^|\s)H  /.test(p); return { text: p.replace(/^(HOLD )?E\s+/, '').replace(/\s+or\s+H\s+Hide/, ', or hide').replace(/^H\s+/, ''), use, hide };
}

const WORDS: [RegExp, string][] = [
  [/Right click to take shape/, 'Tap Appear to take shape'], [/Left click starts the hunt/, 'The Hunt button starts the hunt'], [/Left click: hunt/, 'The Hunt button starts the hunt'], [/[Pp]ress F to send/, 'Tap Locate to send'], [/press H or right click/, 'tap Appear'], [/, with the name above your head\. Talk, call out \(F\) and wave your torch \(L\)/, '. Talk, call out and use your torch'], [/^F calls out/, 'The Call button calls out'], [/^Left click/, 'The Hunt button'], [/ with a left click/, ''], [/with (1 to \d|the number keys)/, 'by tapping it'],
  [/W is the throttle, S the brake, Shift goes faster\. Steer with the mouse or A and D\./, 'Push the stick up to ride, far up to go faster, down to brake. Steer with the stick or by looking around.'],
  [/ \(left click or L\)/, ''], [/hide with H or E/, 'tap Hide'], [/photo book \(B\)/, 'photo book'], [/ with the right mouse button/, ' with the Photo button'], [/press the right mouse button/, 'tap Photo'], [/Right click takes a photo/, 'The Photo button takes one'], [/Press B for/, 'Tap Book for'],
  [/([Hh])old E\b/g, '$1old Use'], [/Press E\b/g, 'Tap Use'], [/press E\b/g, 'tap Use'], [/([Hh])old G\b/g, '$1old Talk'], [/Press G to mute yourself/, 'In a match, Mute silences you'], [/Press P for/, 'Tap Pause for'], [/Press G/g, 'Tap Unmute'], [/press G/g, 'tap Unmute'], [/Click/g, 'Tap'], [/\bclick/g, 'tap'], [/Your computer/g, 'Your phone'], [/this browser cannot play it\. Chrome, Edge and the Windows app can\./, 'this browser cannot play it. Chrome on Android can.'], [/This browser cannot do voice chat\. Chrome, Edge and the Windows app can\./, 'This browser cannot do voice chat. Chrome on Android can.'],
];
/** Texts name keys. On a touchscreen they have to name what is on the screen. */
export const words = (t: string, on = touch.on) => on ? WORDS.reduce((s, [a, b]) => s.replace(a, b), t) : t;

/** The whole screen, turned sideways. Either may be refused, and the game goes on without. Needs a tap to have just happened. */
export async function wide() {
  if (!handheld) return; const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) try { await d.requestFullscreen({ navigationUI: 'hide' }); } catch { /* the browser wants a tap first */ }
  try { await (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.('landscape'); } catch { /* only in full screen, and not everywhere */ }
}
let awake: { release(): Promise<void> } | null = null, wanted = false;
/** Looking at a dark street without touching it must not switch the screen off. The browser takes this back whenever the page is hidden. */
export async function stayAwake(on = wanted) {
  wanted = on; if (!handheld) return; try { if (awake) { const a = awake; awake = null; await a.release(); } if (on && !document.hidden) awake = await (navigator as unknown as { wakeLock?: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* a low battery refuses it */ }
}
if (handheld) document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) void stayAwake(); });
