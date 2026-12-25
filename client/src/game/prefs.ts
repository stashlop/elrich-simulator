import type { Look } from '../../../shared/types';
import { DEFAULT_LOOK } from '../characters/looks';
import type { Quality } from './Engine';

export interface Prefs { name: string; look: Look; quality: Quality; autoQuality: boolean; master: number; music: number; sfx: number; voice: boolean; sens: number; invertY: boolean; fov: number; shake: boolean; debug: boolean }
const DEF: Prefs = { name: '', look: { ...DEFAULT_LOOK }, quality: 'high', autoQuality: true, master: 0.8, music: 0.45, sfx: 0.9, voice: true, sens: 1, invertY: false, fov: 62, shake: true, debug: false };
const KEY = 'elrich.prefs.v1';

function load(): Prefs { try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...DEF, ...p, look: { ...DEF.look, ...(p.look || {}) } }; } catch { return { ...DEF, look: { ...DEF.look } }; } }
export const prefs = load();
const subs = new Set<() => void>();
export function savePrefs(patch: Partial<Prefs> = {}) { Object.assign(prefs, patch); try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private browsing */ } subs.forEach(f => f()); }
export const onPrefs = (f: () => void) => { subs.add(f); };
