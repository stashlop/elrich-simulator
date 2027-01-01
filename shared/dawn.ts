import { HEAD_START, QUICK_CHAT, ROLES, type Level, type RoleId } from './constants';

/** Three ways to spend the night: look for Elrich and bring him home, stay alive until the first train at five, or look for him while one of you is the thing that hunts the others (see chaos.ts). */
export const MODES = ['search', 'dawn', 'chaos'] as const;
export type Mode = (typeof MODES)[number];
export const MODE_NAME: Record<Mode, string> = { search: 'Find Elrich', dawn: 'Survive till dawn', chaos: 'Chaos' };
/** Survive till dawn: how many hours the night has and how many real seconds each of them takes. Its opening has no bedroom and begins `skip` seconds in.
 * `battery`: seconds of light in a full torch. `stall`: percent that the batteries from one food stall give. `apart`: metres between two stalls that have any. `lamp`: how far away the temple with the next lamp is, in metres. `rest`: how much of its usual rest between two visits the anomaly takes in each hour, `haste`: and how much of that on each difficulty (on Nightmare it is restless enough by itself). `pair`: when only two spend the night and one falls, nothing touches the other for so many seconds, long enough to help. `track`: how many seconds late the tracker sees where the anomaly walked, and how long that stays on the map. */
export const DAWN = { hours: 5, hour: 120, skip: 8.5, battery: { easy: 110, normal: 88, hard: 74, nightmare: 65 } as Record<Level, number>, stall: 40, apart: 45, lamp: [80, 270], rest: [1, 0.7, 0.5, 0.35, 0.22], haste: { easy: 0.8, normal: 0.8, hard: 0.88, nightmare: 1 } as Record<Level, number>, pair: 9, track: { late: 10, every: 2.5, stay: 22 } } as const;
export const NIGHT = DAWN.hours * DAWN.hour;
/** How long a match lasts, in seconds after the opening. */
export const lengthOf = (s: { mode?: Mode; minutes: number }) => (s.mode === 'dawn' ? NIGHT : s.minutes * 60);
/** The time on the clock so many seconds into the night: from 12:00 AM to 5:00 AM. */
export function nightClock(secs: number) { const m = Math.floor(Math.max(0, Math.min(NIGHT, secs)) / DAWN.hour * 60 + 1e-6), h = Math.floor(m / 60); return `${h || 12}:${String(m % 60).padStart(2, '0')} AM`; }
/** The hour that has begun at this second of the match, 0 to 4. Before the opening is over: -1. */
export const hourAt = (t: number) => (t < HEAD_START ? -1 : Math.min(DAWN.hours - 1, Math.floor((t - HEAD_START) / DAWN.hour)));

/** The food stalls that have batteries, as places in the list of all stalls. The same ones for the server and the map, and never two side by side: nobody spends the night at the market. */
export function cells(stalls: { x: number; z: number }[]) { const out: number[] = []; stalls.forEach((s, i) => { if (out.every(k => Math.hypot(stalls[k].x - s.x, stalls[k].z - s.z) >= DAWN.apart)) out.push(i); }); return out; }

/** What somebody can do better than the others. Two of the five are only good at searching, so that they get something else when nobody is searched for. */
const AT_NIGHT: Partial<Record<RoleId, string>> = { tracker: 'Sees on the map where the anomaly walked, ten seconds late.', expert: 'Finds twice as many batteries at every food stall.', keeper: 'Has a torch that burns twice as strong and lasts half as long again.' };
const IN_CHAOS: Partial<Record<RoleId, string>> = { shifter: 'Hunts the others. Turns to mist, and looks like anybody it wants.', elrich: 'Lost in the dark. Hides, runs, and needs the others to get home.' };
export const ability = (r: RoleId, mode?: Mode) => (mode === 'dawn' && AT_NIGHT[r]) || (mode === 'chaos' && IN_CHAOS[r]) || ROLES[r].ability;
/** The quick chat. */
const AT_DAWN = ['To the temple, now!', ...QUICK_CHAT.slice(1)];
/** What Elrich can call out, and what the shapeshifter says with the face it has on. Both have to sound like somebody who is afraid. */
const HIS = ['I am here!', 'Over here, quickly!', 'Who is that?', 'Do not leave me!', 'It is behind you!', 'That is not me!', 'Run!', 'Stay where you are!'];
export const lines = (mode?: Mode, role?: RoleId | null): readonly string[] => (mode === 'dawn' ? AT_DAWN : mode === 'chaos' && role === 'elrich' ? HIS : QUICK_CHAT);

/** The best night on one difficulty: how long somebody of the team was still standing, and how many of them saw the sun. */
export interface Best { secs: number; up: number; /** How many they were; not known for the first nights. */ of?: number }
export const better = (a: Best, b?: Best) => !b || a.secs > b.secs || (a.secs === b.secs && a.up > b.up);
