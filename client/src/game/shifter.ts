import { CHAOS } from '../../../shared/chaos';
import type { RoleId } from '../../../shared/constants';
import { ELRICH, type ShifterHud } from '../../../shared/types';

/** One of the shapes to choose from, in the order of their number keys. */
export interface Face { id: string; name: string; role: RoleId; /** Chosen. */ on: boolean; /** That friend was taken. */ gone: boolean }
/** What the player who is the shapeshifter reads about themselves. `bar`: 0 to 1, and what it measures. */
export interface Form { as: ShifterHud['as']; title: string; text: string; bar: number; of: 'wait' | 'light' | 'time'; /** It can take shape right now. */ ready: boolean; faces: Face[] }

/** `wait`: how long the time as mist was when it began, for the length of the bar. */
export function formOf(f: ShifterHud, faces: Omit<Face, 'on'>[], wait: number): Form {
  const left = Math.ceil(f.left), who = faces.find(q => q.id === f.face), out = (title: string, text: string, of: Form['of'], bar: number): Form => ({ as: f.as, title, text, of, bar: Math.max(0, Math.min(1, bar)), ready: f.as === 'mist' && !f.no, faces: faces.map(q => ({ ...q, on: q.id === f.face })) });
  if (f.as === 'mist') return out('MIST', f.no === 'wait' ? `Nobody can see you. You can take shape in ${left} s.` : f.no === 'near' ? `Somebody is closer than ${CHAOS.near} metres. Back off to take shape.` : f.no === 'seen' ? 'Somebody is looking this way. Go round a corner.' : `Right click to take shape as ${who?.id ? who.name : 'what you really are'}.`, 'wait', f.no === 'wait' ? 1 - f.left / Math.max(1, wait) : 1);
  if (f.stun) return out('BLINDED', 'That was a camera flash. It passes.', 'light', f.burn);
  if (f.as === 'hunt') return out('HUNT', f.lit ? `Their light slows you down. ${left} s left.` : `Touch somebody. ${left} s left.`, 'time', f.left / CHAOS.secs.own);
  if (f.as === 'own') return out('YOUR OWN SHAPE', f.lit ? 'Their light burns you.' : 'Everybody can see what you are. Left click starts the hunt.', 'light', f.burn);
  return out(`YOU LOOK LIKE ${(who?.name ?? 'SOMEBODY').toUpperCase()}`, f.lit ? 'Their light is burning your face off.' : f.face === ELRICH ? 'Whoever takes your hand is yours.' : 'Walk up to them. They cannot tell. Left click starts the hunt.', 'light', f.burn);
}
