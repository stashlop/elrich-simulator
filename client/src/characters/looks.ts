import type { RoleId } from '../../../shared/constants';
import type { Look } from '../../../shared/types';
import { Rng } from '../../../shared/rng';

/** Signature outfits. Players may recolour and restyle them; body type and face stay unique per role. */
export const ROLE_LOOK: Record<RoleId, Look> = {
  elrich: { skin: 1, hair: 0, hairColor: '#17110d', top: 0, topColor: '#d39a2d', topAccent: '#7a2318', pattern: 3, bottom: 0, bottomColor: '#33476b', shoeColor: '#3c4b5c', beard: false, glasses: false, bag: true, build: 0 },
  runner: { skin: 2, hair: 1, hairColor: '#100c0a', top: 0, topColor: '#1f7a6d', topAccent: '#f2efe6', pattern: 1, bottom: 1, bottomColor: '#22262c', shoeColor: '#d7432b', beard: false, glasses: false, bag: false, build: 1 },
  tracker: { skin: 0, hair: 2, hairColor: '#241710', top: 1, topColor: '#8f2f35', topAccent: '#2b2f3a', pattern: 2, bottom: 0, bottomColor: '#4a4438', shoeColor: '#26282b', beard: false, glasses: true, bag: false, build: 0 },
  expert: { skin: 1, hair: 0, hairColor: '#0e0c0b', top: 2, topColor: '#3c4a66', topAccent: '#d9c27a', pattern: 0, bottom: 0, bottomColor: '#23282f', shoeColor: '#59636e', beard: true, glasses: false, bag: false, build: 2 },
};
export const ROLE_FACE: Record<RoleId, number> = { elrich: 3.1, runner: 7.7, tracker: 12.4, expert: 21.9 };
/** The player's colours on top of the role's silhouette. */
const same = (a: Look, b: Look) => (Object.keys(a) as (keyof Look)[]).every(k => a[k] === b[k]);
export const DEFAULT_LOOK = ROLE_LOOK.elrich;
/** Untouched outfits become the role's signature look, so four new players never look identical. */
export function resolveLook(role: RoleId | null, custom: Look, slot = 0): Look { const base = role ?? (['elrich', 'runner', 'tracker', 'expert'] as RoleId[])[slot % 4]; return same(custom, DEFAULT_LOOK) ? ROLE_LOOK[base] : lookFor(role, custom); }
export const lookFor = (role: RoleId | null, custom: Look): Look => (role ? { ...custom, build: ROLE_LOOK[role].build, bag: role === 'elrich' ? true : custom.bag } : custom);

const SHIRTS = ['#e9e4d8', '#5d7d96', '#a7563f', '#6b7f58', '#c9a65a', '#3e4a5e', '#8b4b66', '#b9c4c8', '#d6cbb2', '#355e57'], SAREE = ['#a51f3b', '#1f6b57', '#d1791f', '#4a3a86', '#c23a78', '#1d5c8c', '#8a2f1f', '#d8b032'], PANTS = ['#2e3440', '#4b4237', '#6a6558', '#25344d', '#8a8270'];
export function npcLook(seed: number, female: boolean): { look: Look; saree: boolean; face: number } {
  const r = new Rng(seed + 5), old = r.chance(0.22), saree = female && r.chance(0.5); return { saree, face: r.range(0, 90), look: { skin: r.int(0, 3), hair: female ? r.int(0, 1) : r.chance(0.6) ? 0 : 1, hairColor: old ? '#6d6a66' : r.pick(['#120e0c', '#1c1410', '#241a14']), top: female ? (saree ? 0 : 3) : r.pick([1, 1, 0, 3, 1, 2]), topColor: r.pick(female ? SAREE : SHIRTS), topAccent: r.pick(female ? ['#e8c65a', '#f0e6d2', '#d98a2b'] : ['#f0ebe0', '#2f3b4a', '#8a3a2a']), pattern: saree ? 5 : r.pick([0, 0, 1, 2, 2, 4]), bottom: female ? 2 : r.pick([0, 0, 0, 2]), bottomColor: r.pick(PANTS), shoeColor: r.pick(['#3b2a1e', '#1b1b1b', '#7a5a3a']), beard: !female && r.chance(0.35), glasses: r.chance(0.18), bag: !female && r.chance(0.12), build: r.pick(old ? [1, 2, 2] : [0, 1, 1, 2]) } };
}
