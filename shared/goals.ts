import type { MatchResult, RoomSettings } from './types'; import { TASKS } from './photos'; import { SEATS } from './constants';

/** What a night, and the photo book, are looked at for. `pics`: which of the six mission pictures this player owns. */
export interface Night { r: MatchResult; s: RoomSettings; people: number; pics: number; /** Chaos: this player was the shapeshifter, or Elrich. */ part?: 'shifter' | 'elrich' | null }
export interface Goal { /** Also the name of the achievement on Steam. */ id: string; name: string; hint: string; is(n: Night): boolean }
const won = (n: Night) => n.r.winner === 'friends' && n.part !== 'shifter', home = (n: Night) => won(n) && !n.r.dawn, dawn = (n: Night) => won(n) && !!n.r.dawn, hard = (n: Night) => n.s.level === 'hard' || n.s.level === 'nightmare', every = (n: Night) => n.r.alive.length > 0 && n.r.alive.length >= Object.keys(n.r.names).length - (n.r.dawn ? 0 : n.r.chaos ? 2 : 1);
export const GOALS: Goal[] = [
  { id: 'HOME', name: 'He is home', hint: 'Walk Elrich to his friend’s door.', is: home },
  { id: 'HOME_ALL', name: 'Nobody left behind', hint: 'Bring him home with all of you still standing.', is: n => home(n) && every(n) },
  { id: 'HOME_HARD', name: 'The long way round', hint: 'Bring him home on Hard or Nightmare.', is: n => home(n) && hard(n) },
  { id: 'HOME_NIGHTMARE', name: 'It knew your names', hint: 'Bring him home on Nightmare.', is: n => home(n) && n.s.level === 'nightmare' },
  { id: 'DAWN', name: 'First train', hint: 'Survive till dawn.', is: dawn },
  { id: 'DAWN_HARD', name: 'Eyes open', hint: 'Survive till dawn on Hard or Nightmare.', is: n => dawn(n) && hard(n) },
  { id: 'LAMPS', name: 'Five lamps', hint: 'Reach every temple lamp in one night.', is: n => !!n.r.dawn && n.r.dawn.of > 0 && n.r.stats.lamps >= n.r.dawn.of },
  { id: 'MONSOON', name: 'Wet shoes', hint: 'Win a match in the monsoon.', is: n => won(n) && n.s.time === 'monsoon' },
  { id: 'FULL_HOUSE', name: 'Five torches', hint: 'Win a match as a team of five people.', is: n => won(n) && n.people >= SEATS },
  { id: 'SHIFTER', name: 'Nobody knew', hint: 'Win a match of Chaos as the shapeshifter.', is: n => n.part === 'shifter' && n.r.winner === 'anomaly' },
  { id: 'ELRICH', name: 'I am Elrich', hint: 'Get home in Chaos while you play Elrich.', is: n => n.part === 'elrich' && home(n) },
  { id: 'PICTURE', name: 'Proof', hint: 'Take one of the six mission photos.', is: n => n.pics !== 0 },
  { id: 'PICTURES', name: 'Case file', hint: 'Own all six mission photos.', is: n => n.pics === (1 << TASKS.length) - 1 },
];
/** What tonight added to the ones a player already has. */
export const reached = (n: Night, have: readonly string[]) => GOALS.filter(g => !have.includes(g.id) && g.is(n));
