import type { Look, TimeOfDay } from '../../../shared/types'; import type { Level, RoleId } from '../../../shared/constants';
import { DEFAULT_LOOK } from '../characters/looks';
import type { Quality } from './Engine';

/** The last choices for a match against bots. */
export interface Solo { role: RoleId; level: Level; time: TimeOfDay }
export interface Prefs { solo: Solo; name: string; look: Look; quality: Quality; autoQuality: boolean; master: number; music: number; sfx: number; voice: boolean; sens: number; invertY: boolean; fov: number; shake: boolean; blur: boolean; debug: boolean; fpp: boolean }
const DEF: Prefs = { solo: { role: 'elrich', level: 'normal', time: 'night' }, name: '', look: { ...DEFAULT_LOOK }, quality: 'high', autoQuality: true, master: 0.8, music: 0.45, sfx: 0.9, voice: true, sens: 1, invertY: false, fov: 75, shake: true, blur: true, debug: false, fpp: true };
const KEY = 'elrich.prefs.v1';

function load(): Prefs { try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); if (!p.fpp) delete p.fov; /* saved for the old over-the-shoulder camera */ if (p.look?.who === undefined) delete p.look; /* saved for the old characters */ return { ...DEF, ...p, look: { ...DEF.look, ...(p.look || {}) }, solo: { ...DEF.solo, ...(p.solo || {}) }, fpp: true }; } catch { return { ...DEF, look: { ...DEF.look } }; } }
export const prefs = load();
const subs = new Set<() => void>();
export function savePrefs(patch: Partial<Prefs> = {}) { Object.assign(prefs, patch); try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private browsing */ } subs.forEach(f => f()); }
export const onPrefs = (f: () => void) => { subs.add(f); };
