// Practice-mode bots. They are only ever added when the host explicitly turns on "practice bots", are labelled
// as bots everywhere, and drive the same input pipeline as people (friend bots only use what a friend can know).
import { BTN, HEAD_START } from '../../../shared/constants';
import type { Match, MPlayer } from './Match';

export interface BotBrain { field: Float32Array | null; until: number; loc: number; stuck: number; lx: number; lz: number; react: number; searchUntil: number; hideUntil: number; side: number; tx: number; tz: number }
export const newBrain = (): BotBrain => ({ field: null, until: 0, loc: 0, stuck: 0, lx: 0, lz: 0, react: 0, searchUntil: 0, hideUntil: 0, side: 1, tx: 0, tz: 0 });

export function botThink(m: Match, p: MPlayer, b: BotBrain): { b: number; yaw: number } {
  const s = p.st; let btn = 0, yaw = p.camYaw; if (s.frozen) return { b: 0, yaw };
  const moved = Math.hypot(s.x - b.lx, s.z - b.lz); b.stuck = moved < 0.03 ? b.stuck + 1 : Math.max(0, b.stuck - 2); b.lx = s.x; b.lz = s.z;
  const go = (x: number, z: number) => { yaw = Math.atan2(x - s.x, z - s.z); btn |= BTN.fwd; if (b.stuck > 12) { yaw += b.side * 1.3; if (b.stuck % 24 === 13) btn |= BTN.jump; if (b.stuck > 50) { b.side *= -1; b.stuck = 0; } } };
  const goto = (x: number, z: number) => { b.field = m.nav.field(x, z); b.tx = x; b.tz = z; };

  if (p === m.elrich) {
    if (s.hidden >= 0) return { b: m.t > b.hideUntil && !(p.b & BTN.interact) ? BTN.interact : 0, yaw };
    const chased = m.spottedUntil > m.t || m.alert > 45, near = Math.min(...m.friends.map(f => Math.hypot(f.st.x - s.x, f.st.z - s.z)));
    if (near < 34 && !chased && m.t > HEAD_START && b.searchUntil < m.t) { const h = m.nearHide(p); if (h >= 0 && !(p.b & BTN.interact)) { b.hideUntil = m.t + 12; b.searchUntil = m.t + 40; return { b: BTN.interact, yaw }; } }
    if (Math.hypot(s.x - m.dest.doorX, s.z - m.dest.doorZ) < 2) return { b: p.b & BTN.interact ? 0 : BTN.interact, yaw };
    if (m.spottedUntil > m.t && near < 30 && m.canClone()) m.action(p.id, { a: 'clone' });
    const w = m.nav.steer(m.field, s.x, s.z); go(w.x, w.z); if (chased && s.stamina > 5) btn |= BTN.sprint; return { b: btn, yaw };
  }
  const e = m.quarry(p);
  if (e) { // allowed: the server has confirmed line of sight. It may well be the clone.
    const d = Math.hypot(e.x - s.x, e.z - s.z); go(e.x, e.z); if (d > 3) btn |= BTN.sprint; if (d < 1.9) { b.react += 1 / 30; if (b.react > 0.45) { b.react = 0; m.tryCatch(p); } } b.until = 0; return { b: btn, yaw };
  }
  const l = m.locations[m.locations.length - 1];
  if (!b.field || m.t > b.until || Math.hypot(b.tx - s.x, b.tz - s.z) < 4) {
    // guess where a tired person would be by now if they walked straight home from the last (outdated) fix
    b.until = m.t + 14 + Math.random() * 8; const i = m.friends.indexOf(p), o = l ?? { x: 60, z: 0, at: HEAD_START * 0.5 };
    const g = m.nav.descend(m.field, o.x, o.z, Math.round(((m.t - o.at) * 2.6 + i * 38 + Math.random() * 40) / 1.7)); goto(g.x + (Math.random() - 0.5) * 24, Math.max(-150, Math.min(150, g.z + (i - 1) * 22)));
  }
  const w = m.nav.steer(b.field!, s.x, s.z); go(w.x, w.z); if (s.stamina > 55) btn |= BTN.sprint; return { b: btn, yaw };
}
