import { FRIEND_ROLES, type Level, type RoleId } from './constants';
import type { Dest } from './world';

/** Chaos: one player is the shapeshifter, one is Elrich, and the others look for him. Nobody can be sure who anybody is.
 * `crew`: bots fill the friends up to this many. `lives`: how often the shapeshifter has to catch Elrich. `drag`: metres from there to where he gets loose again, `safe`: seconds until he can be caught again.
 * The shapeshifter is mist, which nobody sees and which touches nobody, or it has a body: its own, or that of anybody else. `mist`: its speed as mist. `hunt`: how fast it runs when it hunts, at its weakest and at its strongest. `secs`: how long a hunt lasts, in somebody else's shape and in its own. `delay`: the moment between the scream and the first step. `reach`: how close is caught.
 * `wait`: seconds as mist until it can take shape again, from the start of the search, after going back by itself, after a hunt without a catch, after a catch, burned away, and driven off by a bell. `near`, `seen`: nobody may be this close, or look its way from this far, when it takes shape.
 * `mask`: seconds of torchlight that a face lasts. `tough`, `pace`: on each difficulty, how much more light than usual burns it away, and how much longer or shorter all the waiting is. `call`: seconds between two calls with a stolen voice. `flush`: seconds to pull somebody out of a hiding place.
 * `phone`: seconds until Elrich can send his location again. `hide`: how long he can stay in one place. `lost`: metres from the door that he never gets closer to alone. `door`: how close to the door the shapeshifter can come.
 * `know`: friends this close are always seen, `sight`: and this far with a clear view. `voice`: metres that a voice carries between people who have no phone line to each other. */
export const CHAOS = {
  crew: 3, lives: 3, drag: [110, 230], safe: 6, mist: 12, hunt: [8, 9.3], secs: { mask: 10, own: 13 }, delay: { mask: 0.6, own: 0.25 }, reach: 1.5,
  wait: { first: 12, left: 6, missed: 10, caught: 12, burned: 22, bell: 25 }, near: 10, seen: 40, mask: 5, tough: { easy: 0.85, normal: 1.15, hard: 1.45, nightmare: 1.7 } as Record<Level, number>, pace: { easy: 1.6, normal: 1.2, hard: 0.95, nightmare: 0.75 } as Record<Level, number>, call: 14, flush: 2.5, phone: 45, hide: 45, lost: 95, door: 14, know: 25, sight: 90, voice: 40,
} as const;
/** The two that nobody can play in the other modes. */
export const PARTS: RoleId[] = ['shifter', 'elrich'];
export const isPart = (r: RoleId | null | undefined) => r === 'shifter' || r === 'elrich';
/** The roles there are to choose from. */
export const rolesIn = (mode?: string): RoleId[] => (mode === 'chaos' ? [...PARTS, ...FRIEND_ROLES] : FRIEND_ROLES);

/** Who gets what in Chaos. `picked`: what the people in the room chose, null where they did not. Whoever chose nothing becomes the shapeshifter or Elrich while those are free, as long as somebody is left to look for him. `dice` decides between people. */
export function deal(picked: (RoleId | null)[], bots: boolean, dice: () => number = Math.random): RoleId[] {
  const out = [...picked], open = out.flatMap((r, i) => (r ? [] : [i])).sort(() => dice() - 0.5), has = (r: RoleId) => out.includes(r), team = () => out.filter((r, i) => !isPart(r) && (r || open.includes(i))).length;
  /* two people without bots: the shapeshifter would be too much for a single friend, so that one stays with the game */ const pair = !bots && picked.length < 3;
  for (const part of PARTS) if (!has(part) && open.length && !(pair && part === 'shifter') && (bots || team() > 1)) out[open.shift()!] = part;
  const free = FRIEND_ROLES.filter(r => !has(r)); for (const i of open) out[i] = free.splice(Math.floor(dice() * free.length), 1)[0]; return out as RoleId[];
}
/** How many bots will look for him with these people. `picked` as above, for a room that lets bots in. */
export const helpers = (picked: (RoleId | null)[]) => Math.max(0, CHAOS.crew - picked.filter(r => r && !isPart(r)).length - Math.max(0, picked.filter(r => !r).length - PARTS.filter(r => !picked.includes(r)).length));
/** Why this cannot be played, or nothing. Bots can look for Elrich, but without them somebody has to, and has to have somebody who helps them up. */
export function unfit(roles: RoleId[], bots: boolean): string | null {
  if (bots) return null; const n = roles.filter(r => !isPart(r)).length; if (!n) return 'Somebody has to look for Elrich. One of you picks a friend, or bots fill the team.';
  return n > 1 || roles.includes('elrich') ? null : 'One friend alone against the shapeshifter has no chance. Invite somebody, or let bots fill the team.';
}

/** Nobody gets closer to the door than this, but nobody is pushed away either: only the step towards it is taken back. Shared for prediction. */
export function keepOff(s: { x: number; z: number }, px: number, pz: number, d: Dest, radius: number): boolean {
  const dx = s.x - d.doorX, dz = s.z - d.doorZ, l = Math.hypot(dx, dz); if (l >= radius) return false; const was = Math.hypot(px - d.doorX, pz - d.doorZ); if (l >= was) return false;
  const k = Math.min(radius, was) / (l || 1); s.x = d.doorX + dx * k; s.z = d.doorZ + dz * k; return true;
}
