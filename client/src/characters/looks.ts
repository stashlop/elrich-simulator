import { FRIEND_ROLES, type RoleId } from '../../../shared/constants';
import type { Look } from '../../../shared/types';
import { Rng } from '../../../shared/rng';

/** The six characters: hair, facial hair, build and everyday clothes of the friends the game is about. */
export const PEOPLE: Look[] = [
  { who: 1, skin: 1, hair: 4, hairColor: '#14100e', top: 0, topColor: '#6fa6dc', topAccent: '#6fa6dc', pattern: 7, bottom: 0, bottomColor: '#1b1c20', shoeColor: '#3c4b5c', beard: 3, glasses: 0, bag: true, build: 0 },
  { who: 2, skin: 1, hair: 6, hairColor: '#120e0c', top: 4, topColor: '#17181b', topAccent: '#17181b', pattern: 0, bottom: 1, bottomColor: '#2b3038', shoeColor: '#d7432b', beard: 4, glasses: 0, bag: false, build: 1 },
  { who: 3, skin: 2, hair: 3, hairColor: '#100d0c', top: 0, topColor: '#2a3a9c', topAccent: '#c8202a', pattern: 6, bottom: 0, bottomColor: '#4a4f58', shoeColor: '#26282b', beard: 0, glasses: 2, bag: false, build: 0 },
  { who: 4, skin: 1, hair: 7, hairColor: '#15100e', top: 0, topColor: '#8cc3d6', topAccent: '#17181c', pattern: 5, bottom: 0, bottomColor: '#33476b', shoeColor: '#59636e', beard: 2, glasses: 0, bag: false, build: 0 },
  { who: 5, skin: 1, hair: 5, hairColor: '#120e0d', top: 0, topColor: '#12576e', topAccent: '#104c60', pattern: 8, bottom: 0, bottomColor: '#22262c', shoeColor: '#b9b2a2', beard: 0, glasses: 0, bag: false, build: 1 },
  { who: 6, skin: 1, hair: 1, hairColor: '#17100d', top: 3, topColor: '#4b2f66', topAccent: '#7a589e', pattern: 4, bottom: 0, bottomColor: '#2a3346', shoeColor: '#e8e4da', beard: 0, glasses: 0, bag: false, build: 0 },
];
/** The one among them who is a woman: another body, other hair and other clothes to choose from. */
export const HER = 6;
export const PERSON = ['', 'Fringe', 'Crop', 'Curls', 'Cap', 'Swept', 'Braid'];
/** Face shape seed per character. */
export const FACES = [3.1, 3.1, 7.7, 12.4, 21.9, 34.2, 5.5];
export const ROLE_LOOK: Record<RoleId, Look> = { elrich: PEOPLE[0], /* has no clothes, see Ghost.ts */ shifter: PEOPLE[1], runner: PEOPLE[1], tracker: PEOPLE[2], expert: PEOPLE[3], medic: PEOPLE[4], keeper: PEOPLE[5] };
/** Until someone picks a character, theirs follows the role, so five new players never look identical. */
export const DEFAULT_LOOK: Look = { ...PEOPLE[0], who: 0 };
export function resolveLook(role: RoleId | null, custom: Look, slot = 0): Look { const l = custom.who ? custom : ROLE_LOOK[role ?? FRIEND_ROLES[slot % FRIEND_ROLES.length]]; return { ...l, build: PEOPLE[l.who - 1].build, bag: role ? role === 'elrich' : l.bag }; }

const SHIRTS = ['#e9e4d8', '#5d7d96', '#a7563f', '#6b7f58', '#c9a65a', '#3e4a5e', '#8b4b66', '#b9c4c8', '#d6cbb2', '#355e57'], SAREE = ['#a51f3b', '#1f6b57', '#d1791f', '#4a3a86', '#c23a78', '#1d5c8c', '#8a2f1f', '#d8b032'], PANTS = ['#2e3440', '#4b4237', '#6a6558', '#25344d', '#8a8270'];
export function npcLook(seed: number, female: boolean): { look: Look; saree: boolean; face: number } {
  const r = new Rng(seed + 5), old = r.chance(0.22), saree = female && r.chance(0.5); return { saree, face: r.range(0, 90), look: { skin: r.int(0, 3), hair: female ? r.int(0, 2) : r.chance(0.6) ? 0 : 1, hairColor: old ? '#6d6a66' : r.pick(['#120e0c', '#1c1410', '#241a14']), top: female ? (saree ? 0 : 3) : r.pick([1, 1, 0, 3, 1, 2]), topColor: r.pick(female ? SAREE : SHIRTS), topAccent: r.pick(female ? ['#e8c65a', '#f0e6d2', '#d98a2b'] : ['#f0ebe0', '#2f3b4a', '#8a3a2a']), pattern: saree ? 9 : r.pick([0, 0, 1, 2, 2, 4]), bottom: female ? 2 : r.pick([0, 0, 0, 2]), bottomColor: r.pick(PANTS), shoeColor: r.pick(['#3b2a1e', '#1b1b1b', '#7a5a3a']), who: 0, beard: !female && r.chance(0.35) ? 1 : 0, glasses: r.chance(0.18) ? 1 : 0, bag: !female && r.chance(0.12), build: r.pick(old ? [1, 2, 2] : [0, 1, 1, 2]) } };
}
