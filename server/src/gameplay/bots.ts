// Team mates for people who play alone or with fewer than five. They are labelled as bots everywhere and drive the same input
// pipeline as people. They only use what a player can know: dad's late location, what the server's line-of-sight test shows them,
// and the way home.
import { BTN, FLASH, HEAD_START, REACH } from '../../../shared/constants';
import { angDiff } from '../../../shared/rng';
import { DAWN } from '../../../shared/dawn';
import { ELRICH, LADY, STILL } from '../../../shared/types';
import type { Match, MPlayer } from './Match';

type Plan = Generator<Float32Array, Float32Array>;
export interface BotBrain { field: Float32Array | null; plan: Plan | null; extra: number; until: number; stuck: number; lx: number; lz: number; side: number; tx: number; tz: number; spot: number; spotUntil: number; done: number[]; react: number; /** When they may call out again, and how long the leader has been waiting. */ said: number; waited: number }
export const newBrain = (): BotBrain => ({ field: null, plan: null, extra: 0, until: 0, stuck: 0, lx: 0, lz: 0, side: 1, tx: 1e9, tz: 1e9, spot: -1, spotUntil: 0, done: [], react: 0, said: 0, waited: 0 });
/** Route planning is spread over ticks: one long calculation would make the whole server miss a beat. */
const RINGS = 40;

export function botThink(m: Match, p: MPlayer, b: BotBrain): { b: number; yaw: number } {
  const s = p.st; let btn = 0, yaw = p.camYaw; const call = (i: number, pause = 28) => { if (b.said > m.t || m.botSaid > m.t) return; b.said = m.t + pause * (0.8 + Math.random() * 0.5); m.botSaid = m.t + 7; m.chat(p.id, i); };
  if (s.down === 1 && p.bleed < 57 && !p.help) call(2, 16); if (s.frozen || s.down) return { b: 0, yaw };
  const moved = Math.hypot(s.x - b.lx, s.z - b.lz), trying = (p.b & BTN.fwd) !== 0; b.stuck = moved < 0.03 && trying ? b.stuck + 1 : Math.max(0, b.stuck - 2); b.lx = s.x; b.lz = s.z;
  const gap = (q: { x: number; z: number }) => Math.hypot(q.x - s.x, q.z - s.z), tap = () => (p.b & BTN.interact ? 0 : BTN.interact);
  const go = (x: number, z: number) => { yaw = Math.atan2(x - s.x, z - s.z); btn |= BTN.fwd; if (b.stuck > 12) { yaw += b.side * 1.3; if (b.stuck % 24 === 13) btn |= BTN.jump; if (b.stuck > 50) { b.side *= -1; b.stuck = 0; } } };
  /** Walks to a place. The old way is used until the new one has reached this bot. */
  const walk = (x: number, z: number, run = false) => {
    if (gap({ x, z }) < 12 && m.nav.direct(s.x, s.z, x, z)) go(x, z); else {
      if (Math.hypot(b.tx - x, b.tz - z) > 5 && !b.plan) { b.plan = m.nav.grow(x, z); b.extra = 0; b.tx = x; b.tz = z; }
      if (b.plan) for (let i = 0; i < RINGS; i++) { const r = b.plan.next(), here = r.value[m.nav.idx(s.x, s.z)] < 1e8 || (i === RINGS - 1 && m.nav.distAt(r.value, s.x, s.z) < 1e8); if (here) b.extra++; if (r.done || b.extra > 25) { b.field = r.value; b.plan = null; break; } }
      if (b.field) { const w = m.nav.steer(b.field, s.x, s.z); go(w.x, w.z); }
    } if (btn && s.stamina > (p.b & BTN.sprint ? (run ? 3 : 45) : run ? 20 : 80)) btn |= BTN.sprint;
  };

  // the anomaly in plain sight: light on it, a flash when it comes close, and away if that is not enough
  // They see what is in front of them, need a moment to understand it, and their hands shake.
  const H = m.haunt, at = Math.atan2(H.st.x - s.x, H.st.z - s.z), d = gap(H.st); if (H.mode !== 'mimic' && H.shows(p) && d < 17 && (b.react > 0 || d < 3.5 || Math.abs(angDiff(at, p.camYaw)) < 0.9)) {
    b.react += 1 / 30; if (b.react < 1) return { b: p.b & BTN.fwd, yaw }; if (b.react < 1.04) { const back = m.up.find(f => !f.bot && gap(f.st) < 26 && Math.abs(angDiff(Math.atan2(H.st.x - f.st.x, H.st.z - f.st.z), f.camYaw)) > 1.5 && Math.hypot(H.st.x - f.st.x, H.st.z - f.st.z) < 18); call(back ? 1 : H.mode === 'hunt' ? (H.target === p ? 6 : 4) : 7); }
    if (H.mode === 'hunt' && H.target === p) { const T = m.world.shrines.find(q => gap(q) < 17 && (m.bells.get(q.id) ?? 0) <= m.t && Math.hypot(q.x - H.st.x, q.z - H.st.z) > 3); if (T) { if (m.nearShrine(p)) return { b: tap(), yaw: Math.atan2(T.x - s.x, T.z - s.z) }; walk(T.x + Math.cos(T.r) * 1.7, T.z - Math.sin(T.r) * 1.7, true); return { b: btn, yaw }; } } if (!p.torch) m.action(p.id, { a: 'torch' });
    if (d < 5 && H.mode === 'hunt' && Math.random() < 0.03 && p.flashCd < m.t && d < FLASH.range && Math.abs(angDiff(at, p.camYaw)) < 0.3) m.action(p.id, { a: 'flash' });
    if (d < 4 && H.stunned < m.t && H.target === p && H.anger > 0.35) { go(s.x + (s.x - H.st.x), s.z + (s.z - H.st.z)); return { b: btn | BTN.sprint, yaw }; } return { b: d < 9 ? BTN.back : 0, yaw: at + Math.sin(m.t * 2.3 + m.friends.indexOf(p) * 2) * 0.42 };
  }
  // Chaos: two of the same friend, or their own double. One of the two is not what it looks like, and from a few steps away they cannot tell which: light on one of them, then on the other
  if (m.chaos && H.mode === 'mimic' && H.mask !== ELRICH && H.shows(p) && d < 16) { const X = m.get(H.mask), twin = !!X && X !== p && !X.st.down && gap(X.st) < 20 && m.world.raycast(s.x, 1.6, s.z, X.st.x, X.st.y + 1.3, X.st.z) >= 1; if (X === p || X?.st.down || twin) { b.react += 1 / 30; if (b.react > 1.4) { const q = twin && (Math.floor(m.t / 4) + m.friends.indexOf(p)) % 2 ? X!.st : H.st, a = Math.atan2(q.x - s.x, q.z - s.z); if (!p.torch) m.action(p.id, { a: 'torch' }); call(7); return { b: gap(q) < 7 ? BTN.back : 0, yaw: a + Math.sin(m.t * 2) * 0.15 }; } } }
  b.react = Math.max(0, b.react - 1 / 60);

  // the others: no light on the woman who cries, no turning one's back on the figure, and the flash for whatever comes too close
  const dark = m.others.some(o => o.here && o.id === LADY && !o.angry && o.shows(p) && gap(o.st) < 19); const want = !dark && (!m.dawn || p.power > 40 || (p.power > 0 && m.haunt.fear(p) > 0.4)); if (want !== p.torch) m.action(p.id, { a: 'torch' });
  for (const o of m.others) if (o.shows(p) && (o.angry ? o.target === p : o.id === STILL)) { const q = gap(o.st), a = Math.atan2(o.st.x - s.x, o.st.z - s.z), seen = Math.abs(angDiff(a, p.camYaw)) < 0.9; if (o.angry && q < 12) { if (seen && q < 7 && p.flashCd < m.t && Math.random() < 0.05) m.action(p.id, { a: 'flash' }); go(s.x + (s.x - o.st.x), s.z + (s.z - o.st.z)); return { b: btn | BTN.sprint, yaw }; } if (!o.angry && q < 11 && seen) { if (p.flashCd < m.t && Math.random() < 0.02) m.action(p.id, { a: 'flash' }); return { b: BTN.back, yaw: a }; } }

  // behind a person on a motorbike until they stop and get off; and on to the free seat when the only person in the team waits with one
  if (s.back) return { b: 0, yaw: s.yaw + Math.sin(m.t * 0.6 + m.friends.indexOf(p)) * 1.1 };
  const lift = m.friends.filter(f => !f.bot).length === 1 ? m.up.find(f => !f.bot && f.st.bike >= 0 && !m.bikes[f.st.bike].back && m.lost.leader !== f && m.lost.leader !== p && Math.hypot(f.st.vx, f.st.vz) < 1 && gap(f.st) < 2.1) : undefined; if (lift && !m.friends.some(f => f.st.down === 1)) return { b: tap(), yaw: Math.atan2(lift.st.x - s.x, lift.st.z - s.z) };

  // somebody is down: whoever is closest goes
  const hurt = m.friends.filter(f => f.st.down === 1 && f.connected).sort((a, c) => gap(a.st) - gap(c.st))[0]; if (hurt && !m.up.some(f => f !== p && f.bot && Math.hypot(f.st.x - hurt.st.x, f.st.z - hurt.st.z) < gap(hurt.st))) { if (gap(hurt.st) < REACH - 0.7) return { b: BTN.interact, yaw: Math.atan2(hurt.st.x - s.x, hurt.st.z - s.z) }; walk(hurt.st.x, hurt.st.z, true); return { b: btn, yaw }; }

  const E = m.lost, people = m.up.filter(f => !f.bot);
  if (m.dawn) {
    // until dawn: around whoever plays. To the lamp together with them, or without them when somebody has to be brought back
    const mates = m.up.filter(f => f.bot), n = mates.indexOf(p), mate = people.sort((a, c) => gap(a.st) - gap(c.st))[0], L = m.lamp >= 0 ? m.world.shrines[m.lamp] : null, lost = m.friends.some(f => f.st.down === 2 && f.connected);
    if (L && (!mate || (lost && n > 0) || Math.hypot(mate.st.x - L.x, mate.st.z - L.z) < 22)) { if (m.nearShrine(p)) return { b: tap(), yaw: Math.atan2(L.x - s.x, L.z - s.z) }; walk(L.x + Math.cos(L.r) * 1.7, L.z - Math.sin(L.r) * 1.7, lost || m.clock % DAWN.hour < 70); return { b: btn, yaw }; }
    // batteries, if there are any close by and nobody else is on the way to them
    const S = p.power < 45 ? m.cells.map(k => m.world.stalls[k]).filter(q => m.stocked(q) && gap(q) < 55 && !m.bikes.some(b => b && Math.hypot(b.x - q.x, b.z - q.z) < 4) && !mates.some(f => f !== p && f.power < 45 && Math.hypot(f.st.x - q.x, f.st.z - q.z) < gap(q))).sort((a, c) => gap(a) - gap(c))[0] : undefined;
    if (S) { const x = S.x + [0, 1, 0, -1][S.front] * 1.5, z = S.z + [1, 0, -1, 0][S.front] * 1.5; if (gap({ x, z }) < 0.8) return { b: tap(), yaw: Math.atan2(S.x - s.x, S.z - s.z) }; walk(x, z); return { b: btn, yaw }; }
    const q = mate ?? mates[0]; if (q !== p && gap(q.st) > 4 + n * 2) walk(q.st.x, q.st.z, gap(q.st) > 14); else yaw = q.camYaw + Math.PI + n * 2 + Math.sin(m.t * 0.6 + n) * 1.3; return { b: btn, yaw };
  }
  if (E.found) {
    if (E.leader === p) { /* somebody who plays him may have stopped, or cannot keep up */ if (E.by && gap(E.st) > 8 && b.waited < 20) { b.waited += 1 / 30; return { b: 0, yaw: Math.atan2(E.st.x - s.x, E.st.z - s.z) }; } /* nobody is left behind, unless they do not come */ const far = m.friends.filter(f => f !== p && f.connected && f.st.down < 2 && gap(f.st) > 24 && gap(f.st) < 170); b.waited = far.length ? b.waited + 1 / 30 : Math.max(0, b.waited - 1 / 15); if (far.length && b.waited < 50) return { b: 0, yaw: Math.atan2(far[0].st.x - s.x, far[0].st.z - s.z) }; if (m.atDoor(p)) return { b: m.waiting().length ? 0 : tap(), yaw }; const w = m.nav.steer(m.field, s.x, s.z); go(w.x, w.z); return { b: btn, yaw }; }
    if (!E.leader) { if (E.reachable(p)) return { b: tap(), yaw }; walk(E.st.x, E.st.z, true); return { b: btn, yaw }; }
    if (m.home(E.leader) && !m.home(p)) { const w = m.nav.steer(m.field, s.x, s.z); go(w.x, w.z); return { b: btn, yaw }; }
    const q = E.leader.st; if (gap(q) > 5 + m.friends.indexOf(p)) walk(q.x, q.z, gap(q) > 14); else yaw = q.yaw + Math.sin(m.t * 0.7 + p.id.length + m.friends.indexOf(p) * 2) * 1.6; return { b: btn, yaw };
  }
  // somebody who looks like him. They cannot know that it is not him
  if (m.chaos && H.mode === 'mimic' && H.mask === ELRICH && H.alert > 60 && H.shows(p) && !(p.seesUntil > m.t && gap(E.st) < d)) { call(0, 40); if (d < REACH - 0.3) return { b: tap(), yaw: at }; walk(H.st.x, H.st.z, true); return { b: btn, yaw }; }
  if (p.seesUntil > m.t && m.alert > 60) { call(0, 40); if (E.reachable(p)) return { b: tap(), yaw }; walk(E.st.x, E.st.z, true); return { b: btn, yaw }; }
  // one of them stays close to a person, so that nobody who plays alone is left lying there
  const bots = m.up.filter(f => f.bot), mate = people.sort((a, c) => gap(a.st) - gap(c.st))[0]; if (mate && bots[0] === p) { if (gap(mate.st) > 6) walk(mate.st.x, mate.st.z, gap(mate.st) > 14); else yaw = mate.camYaw + Math.PI + Math.sin(m.t * 0.6) * 1.4; return { b: btn, yaw }; }
  // look behind things around the last known place, wider and wider as that news gets older
  if (b.spot >= 0) { const h = m.world.hides[b.spot]; if (m.t > b.spotUntil || (p.hold2?.spot === b.spot && p.hold2.p < 0)) { b.done = [...b.done, b.spot].slice(-30); b.spot = -1; } else if (gap({ x: h.ox, z: h.oz }) < 1.2) return { b: BTN.interact, yaw: Math.atan2(h.x - s.x, h.z - s.z) }; else { walk(h.ox, h.oz); return { b: btn, yaw }; } }
  const l = m.locations[m.locations.length - 1] ?? { x: 330, z: 0, at: HEAD_START }, R = Math.min(170, 45 + (m.t - l.at) * 0.45), taken = new Set(m.friends.flatMap(f => (f.brain ? [f.brain.spot, ...f.brain.done.slice(-12)] : []))), c = m.world.hides.filter(h => !taken.has(h.id) && !b.done.includes(h.id) && Math.hypot(h.ox - l.x, h.oz - l.z) < R && m.nav.distAt(m.field, h.ox, h.oz) < 1e8);
  if (c.length) { const h = c.map(q => ({ q, d: gap({ x: q.ox, z: q.oz }) + Math.random() * 60 })).sort((x, y) => x.d - y.d)[0].q; b.spot = h.id; b.spotUntil = m.t + 20 + gap({ x: h.ox, z: h.oz }) / 3; } else b.done = []; return { b: 0, yaw };
}
