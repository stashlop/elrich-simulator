import type { Look, TimeOfDay } from '../../../shared/types'; import type { Mic } from '../audio/Voice'; import { FRIEND_ROLES, LEVELS, type Level, type RoleId } from '../../../shared/constants';
import { MODES, type Best, type Mode } from '../../../shared/dawn';
import { DEFAULT_LOOK } from '../characters/looks';
import type { Quality } from './Engine';

/** The last choices for a match against bots. */
export interface Solo { mode: Mode; role: RoleId; level: Level; time: TimeOfDay }
export interface Prefs { solo: Solo; /** Survive till dawn: the best night on each difficulty. */ best: Partial<Record<Level, Best>>; name: string; look: Look; quality: Quality; autoQuality: boolean; master: number; music: number; sfx: number; voice: boolean; /** Voice chat: how the microphone works, and how loud friends are. */ mic: Mic; /** Which microphone; empty: the usual one. How much it has to be turned up. */ micId: string; micGain: number; /** Voices may go straight from computer to computer. */ direct: boolean; /** How loud single friends are, by name. */ friends: Record<string, number>; talk: number; sens: number; invertY: boolean; fov: number; shake: boolean; blur: boolean; debug: boolean; fpp: boolean; /** The weak graphics card this player has already been told about. */ gpuTold: string }
const DEF: Prefs = { best: {}, solo: { mode: 'search', role: 'runner', level: 'normal', time: 'night' }, name: '', look: { ...DEFAULT_LOOK }, quality: 'high', autoQuality: true, master: 0.8, music: 0.45, sfx: 0.9, voice: true, mic: 'off', micId: '', micGain: 1.5, direct: true, friends: {}, talk: 1, sens: 1, invertY: false, fov: 75, shake: true, blur: true, debug: false, fpp: true, gpuTold: '' };
const KEY = 'elrich.prefs.v1';

function load(): Prefs { try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); if (!p.fpp) delete p.fov; /* saved for the old over-the-shoulder camera */ if (p.look?.who === undefined) delete p.look; /* saved for the old characters */ return { ...DEF, ...p, look: { ...DEF.look, ...(p.look || {}) }, best: p.best && typeof p.best === 'object' ? p.best : {}, solo: { mode: MODES.includes(p.solo?.mode) ? p.solo.mode : 'search', /* Elrich could be played once */ role: FRIEND_ROLES.includes(p.solo?.role) ? p.solo.role : DEF.solo.role, level: LEVELS.includes(p.solo?.level) ? p.solo.level : DEF.solo.level, time: p.solo?.time === 'monsoon' ? 'monsoon' : 'night' }, mic: ['push', 'open'].includes(p.mic) ? p.mic : 'off', micGain: p.micGain >= 0.35 && p.micGain <= 12 ? p.micGain : 1.5, friends: { ...(p.friends || {}) }, fpp: true }; } catch { return { ...DEF, look: { ...DEF.look } }; } }
export const prefs = load();
const subs = new Set<() => void>();
export function savePrefs(patch: Partial<Prefs> = {}) { Object.assign(prefs, patch); try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private browsing */ } subs.forEach(f => f()); }
export const onPrefs = (f: () => void) => { subs.add(f); };
