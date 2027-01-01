import type { Look, TimeOfDay } from '../../../shared/types'; import type { Mic } from '../audio/Voice'; import { LEVELS, type Level, type RoleId } from '../../../shared/constants'; import { rolesIn } from '../../../shared/chaos';
import { better, MODES, type Best, type Mode } from '../../../shared/dawn';
import { DEFAULT_LOOK } from '../characters/looks';
import type { Quality } from './Engine';
import { desktop } from './desktop';

/** The last choices for a match against bots. */
export interface Solo { mode: Mode; role: RoleId; level: Level; time: TimeOfDay }
export interface Prefs { /** When they were last changed. */ at: number; /** The achievements this player has. */ done: string[]; solo: Solo; /** Survive till dawn: the best night on each difficulty. */ best: Partial<Record<Level, Best>>; name: string; look: Look; quality: Quality; autoQuality: boolean; master: number; music: number; sfx: number; voice: boolean; /** Voice chat: how the microphone works, and how loud friends are. */ mic: Mic; /** Which microphone; empty: the usual one. How much it has to be turned up. */ micId: string; micGain: number; /** Voices may go straight from computer to computer. */ direct: boolean; /** How loud single friends are, by name. */ friends: Record<string, number>; talk: number; sens: number; invertY: boolean; fov: number; shake: boolean; blur: boolean; debug: boolean; fpp: boolean; /** The weak graphics card this player has already been told about. */ gpuTold: string }
const DEF: Prefs = { at: 0, done: [], best: {}, solo: { mode: 'search', role: 'runner', level: 'normal', time: 'night' }, name: '', look: { ...DEFAULT_LOOK }, quality: 'high', autoQuality: true, master: 0.8, music: 0.45, sfx: 0.9, voice: true, mic: 'off', micId: '', micGain: 1.5, direct: true, friends: {}, talk: 1, sens: 1, invertY: false, fov: 75, shake: true, blur: true, debug: false, fpp: true, gpuTold: '' };
const KEY = 'elrich.prefs.v1';

/** These belong to the computer, not to the player: another PC has another graphics card and another microphone. */
const HERE: (keyof Prefs)[] = ['quality', 'autoQuality', 'gpuTold', 'mic', 'micId', 'micGain', 'debug'];
/** The Windows app keeps a second copy in a file. It wins if it is newer: written on another PC (Steam Cloud), or while this page ran under another address. Nothing that was reached is ever lost. */
function merge(p: Partial<Prefs>, json: string | null | undefined): Partial<Prefs> {
  if (!json) return p; let f: Partial<Prefs>; try { f = JSON.parse(json); } catch { return p; } if (!f || typeof f !== 'object') return p; const fresh = !p.at && !p.name, newer = (f.at ?? 0) > (p.at ?? 0), out = newer ? { ...p, ...f } : { ...p }; if (newer && !fresh) for (const k of HERE) if (p[k] !== undefined) (out as Record<string, unknown>)[k] = p[k];
  out.done = [...new Set([...(Array.isArray(p.done) ? p.done : []), ...(Array.isArray(f.done) ? f.done : [])])]; out.best = { ...(p.best ?? {}) }; for (const l of LEVELS) { const b = f.best?.[l]; if (b && better(b, out.best[l])) out.best[l] = b; } return out;
}
function load(): Prefs { try { const p = merge(JSON.parse(localStorage.getItem(KEY) || '{}'), desktop?.save) as any; if (!p.fpp) delete p.fov; /* saved for the old over-the-shoulder camera */ if (p.look?.who === undefined) delete p.look; /* saved for the old characters */ return { ...DEF, ...p, look: { ...DEF.look, ...(p.look || {}) }, best: p.best && typeof p.best === 'object' ? p.best : {}, done: Array.isArray(p.done) ? p.done.filter((x: unknown) => typeof x === 'string') : [], solo: { mode: MODES.includes(p.solo?.mode) ? p.solo.mode : 'search', /* Elrich and the shapeshifter are only there in Chaos */ role: rolesIn(p.solo?.mode).includes(p.solo?.role) ? p.solo.role : DEF.solo.role, level: LEVELS.includes(p.solo?.level) ? p.solo.level : DEF.solo.level, time: p.solo?.time === 'monsoon' ? 'monsoon' : 'night' }, mic: ['push', 'open'].includes(p.mic) ? p.mic : 'off', micGain: p.micGain >= 0.35 && p.micGain <= 12 ? p.micGain : 1.5, friends: { ...(p.friends || {}) }, fpp: true }; } catch { return { ...DEF, look: { ...DEF.look } }; } }
export const prefs = load();
const subs = new Set<() => void>();
export function savePrefs(patch: Partial<Prefs> = {}) { Object.assign(prefs, patch, { at: Date.now() }); const t = JSON.stringify(prefs); try { localStorage.setItem(KEY, t); } catch { /* private browsing */ } if (desktop) { clearTimeout(soon); soon = setTimeout(() => desktop!.keep(t), 400); } subs.forEach(f => f()); }
let soon = 0 as unknown as ReturnType<typeof setTimeout>; if (desktop) addEventListener('pagehide', () => desktop!.keep(JSON.stringify(prefs)));
/** Back to how the game came. */
export const resetPrefs = (keys: (keyof Prefs)[]) => savePrefs(Object.fromEntries(keys.map(k => [k, structuredClone(DEF[k])])));
export const onPrefs = (f: () => void) => { subs.add(f); };
