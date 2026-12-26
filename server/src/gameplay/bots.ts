// Practice bots, for the one-player match and for hosts who switch them on. They are labelled as bots everywhere and
// drive the same input pipeline as people. Friend bots only use what a friend can know: dad's late location, what one
// of them has recognised with the server's line-of-sight test, and the way home.
import { BTN, HEAD_START, type Level } from '../../../shared/constants';
import type { Match, MPlayer } from './Match';

type Plan = Generator<Float32Array, Float32Array>;
export interface BotBrain { level: Level; field: Float32Array | null; plan: Plan | null; extra: number; until: number; stuck: number; lx: number; lz: number; react: number; searchUntil: number; hideUntil: number; side: number; tx: number; tz: number; spot: number; spotUntil: number; hunt: number; done: number[]; dark: number }
export const newBrain = (level: Level = 'normal'): BotBrain => ({ level, field: null, plan: null, extra: 0, until: 0, stuck: 0, lx: 0, lz: 0, react: 0, searchUntil: 0, hideUntil: 0, side: 1, tx: 0, tz: 0, spot: -1, spotUntil: 0, hunt: 0, done: [], dark: 0 });

/** What makes an opponent easy or hard: how well it guesses, how fast it grabs, how thoroughly it searches and what Elrich dares to do. */
const SKILL = {
  easy: { pace: 2.5, spread: 70, react: 0.95, memory: 6, spots: 0, tired: 60, keep: 12, run: 30, clone: false, hide: false, dark: false },
  normal: { pace: 3, spread: 45, react: 0.55, memory: 14, spots: 1, tired: 75, keep: 40, run: 8, clone: true, hide: true, dark: false },
  hard: { pace: 3.3, spread: 25, react: 0.3, memory: 24, spots: 3, tired: 80, keep: 60, run: 2, clone: true, hide: true, dark: true },
} as const;
/** Route planning is spread over ticks: one long calculation would make the whole server miss a beat. */
const RINGS = 40;

export function botThink(m: Match, p: MPlayer, b: BotBrain): { b: number; yaw: number } {
  const s = p.st, k = SKILL[b.level]; let btn = 0, yaw = p.camYaw; if (s.frozen) return { b: 0, yaw };
  const moved = Math.hypot(s.x - b.lx, s.z - b.lz), trying = (p.b & BTN.fwd) !== 0; b.stuck = moved < 0.03 && trying ? b.stuck + 1 : Math.max(0, b.stuck - 2); b.lx = s.x; b.lz = s.z;
  const go = (x: number, z: number) => { yaw = Math.atan2(x - s.x, z - s.z); btn |= BTN.fwd; if (b.stuck > 12) { yaw += b.side * 1.3; if (b.stuck % 24 === 13) btn |= BTN.jump; if (b.stuck > 50) { b.side *= -1; b.stuck = 0; } } };
  const goto = (x: number, z: number) => { b.plan = m.nav.grow(x, z); b.extra = 0; b.tx = x; b.tz = z; };
  /** One step along the planned way. The old way is used until the new one has reached this bot. */
  const follow = () => {
    if (b.plan) for (let i = 0; i < RINGS; i++) { const r = b.plan.next(), here = r.value[m.nav.idx(s.x, s.z)] < 1e8 || (i === RINGS - 1 && m.nav.distAt(r.value, s.x, s.z) < 1e8); if (here) b.extra++; if (r.done || b.extra > 25) { b.field = r.value; b.plan = null; break; } }
    if (!b.field) return; const w = m.nav.steer(b.field, s.x, s.z); go(w.x, w.z);
  };

  if (p === m.elrich) {
    if (s.hidden >= 0) return { b: m.t > b.hideUntil && !(p.b & BTN.interact) ? BTN.interact : 0, yaw };
    const chased = m.spottedUntil > m.t || m.alert > 45, near = Math.min(...m.friends.map(f => Math.hypot(f.st.x - s.x, f.st.z - s.z)));
    if (k.hide && near < 34 && !chased && m.t > HEAD_START && b.searchUntil < m.t) { const h = m.nearHide(p); if (h >= 0 && !(p.b & BTN.interact)) { b.hideUntil = m.t + 12; b.searchUntil = m.t + 40; return { b: BTN.interact, yaw }; } }
    if (Math.hypot(s.x - m.dest.doorX, s.z - m.dest.doorZ) < 2) return { b: p.b & BTN.interact ? 0 : BTN.interact, yaw };
    if (k.clone && m.spottedUntil > m.t && near < 30 && m.canClone()) m.action(p.id, { a: 'clone' });
    if (k.dark && m.night && m.t > b.dark) { const dark = near < 70 && m.t > HEAD_START; if (p.torch === dark) { b.dark = m.t + 5; m.action(p.id, { a: 'torch' }); } }
    const w = m.nav.steer(m.field, s.x, s.z); go(w.x, w.z); if (chased && s.stamina > k.run) btn |= BTN.sprint; return { b: btn, yaw };
  }

  const e = m.quarry(p);
  if (e) { // allowed: the server has confirmed line of sight. It may well be the clone.
    m.lead = { x: e.x, z: e.z, vx: e.vx, vz: e.vz, t: m.t }; const d = Math.hypot(e.x - s.x, e.z - s.z), t = Math.min(1, d / 14); go(e.x + e.vx * t, e.z + e.vz * t); if (d > 3) btn |= BTN.sprint;
    if (d < 1.9) { b.react += 1 / 30; if (b.react > k.react) { b.react = 0; m.tryCatch(p); } } else b.react = Math.max(0, b.react - 1 / 60); b.until = 0; b.spot = -1; return { b: btn, yaw };
  }
  // searching a hiding place: walk up to it, stand still and hold E
  if (b.spot >= 0) {
    const h = m.world.hides[b.spot]; if (m.t > b.spotUntil || (p.searching?.spot === b.spot && p.searching.p < 0)) { b.done.push(b.spot); b.spot = -1; b.until = 0; }
    else if (Math.hypot(h.ox - s.x, h.oz - s.z) < 1.2) return { b: BTN.interact, yaw: Math.atan2(h.x - s.x, h.z - s.z) };
    else { follow(); return { b: btn, yaw }; }
  }
  // he was here a moment ago: run to where he was heading, then look behind the nearest things
  const l = m.lead; if (l && m.t - l.t < k.memory) {
    if (b.hunt !== l.t) { b.hunt = l.t; b.done = []; goto(l.x + l.vx * 1.5, l.z + l.vz * 1.5); b.until = m.t + k.memory; }
    if (Math.hypot(b.tx - s.x, b.tz - s.z) < 7 && b.done.length < k.spots) {
      const taken = new Set(m.friends.flatMap(f => f.brain ? [f.brain.spot, ...f.brain.done] : [])), h = m.world.hides.filter(q => !taken.has(q.id) && Math.hypot(q.ox - l.x, q.oz - l.z) < 24).sort((q, r) => Math.hypot(q.ox - s.x, q.oz - s.z) - Math.hypot(r.ox - s.x, r.oz - s.z))[0];
      if (h) { b.spot = h.id; b.spotUntil = m.t + 12; goto(h.ox, h.oz); }
    }
  }
  const fix = m.locations[m.locations.length - 1] ?? { x: 60, z: 0, at: HEAD_START * 0.5 }, o = l && k.spots && l.t > fix.at ? { x: l.x, z: l.z, at: l.t } : fix; // their own sighting is worth more than dad's old news
  if ((!b.field && !b.plan) || m.t > b.until || Math.hypot(b.tx - s.x, b.tz - s.z) < 4) {
    // two messages from the same spot: he is waiting there. Otherwise guess how far a tired person has come since the last (outdated) location, and spread out along the way he must take; now and then look further back
    b.until = m.t + 12 + Math.random() * 8; const i = m.friends.indexOf(p), here = m.nav.distAt(m.field, s.x, s.z), from = m.nav.distAt(m.field, o.x, o.z), L = m.locations, last = L[L.length - 2], still = last && Math.hypot(fix.x - last.x, fix.z - last.z) < 15, gone = (m.t - o.at) * (still ? 0.2 : k.pace) * (Math.random() < 0.3 ? Math.random() : 1), late = Math.min(60, Math.abs(from - gone - here)) * 0.5;
    const g = m.nav.descend(m.field, o.x, o.z, Math.round(Math.min(Math.max(0, from - 45), gone + late + (i - 0.5) * 30 + (Math.random() - 0.5) * k.spread) / 1.7)); goto(g.x + (Math.random() - 0.5) * 12, Math.max(-150, Math.min(150, g.z + (Math.random() - 0.5) * 12)));
  }
  follow(); if (btn && s.stamina > (p.b & BTN.sprint ? k.keep : k.tired)) btn |= BTN.sprint; return { b: btn, yaw };
}
