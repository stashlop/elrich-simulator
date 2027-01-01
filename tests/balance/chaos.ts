// How a night of Chaos ends when somebody plays it who is neither very good nor very bad: a scripted shapeshifter and a scripted Elrich against the bots.
// npx tsx tests/balance/chaos.ts <matches> <easy|normal|hard|nightmare> <S|L|SL|-> <minutes>
import { BTN, HEAD_START, type Level } from '../../shared/constants';
import { ELRICH } from '../../shared/types';
import { angDiff } from '../../shared/rng';
import type { Match, MPlayer } from '../../server/src/gameplay/Match';
import { make } from '../unit/kit';

const [n, level, parts, minutes] = [Number(process.argv[2] ?? 10), (process.argv[3] ?? 'normal') as Level, process.argv[4] ?? 'SL', Number(process.argv[5] ?? 15) as 15];
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
interface Mind { field: Float32Array | null; x: number; z: number; at: number; prey: string; spot: number; tried: Set<number>; stuck: number; lx: number; lz: number; seq: number; seen: number; since: number }
const mind = (): Mind => ({ field: null, x: 1e9, z: 1e9, at: -9, prey: '', spot: -1, tried: new Set(), stuck: 0, lx: 0, lz: 0, seq: 1, seen: 0, since: 0 });
function way(m: Match, s: { x: number; z: number }, k: Mind, x: number, z: number) { if (gap(s, { x, z }) < 10 && m.nav.direct(s.x, s.z, x, z)) return Math.atan2(x - s.x, z - s.z); if (!k.field || (gap(k, { x, z }) > 4 && m.t > k.at + 0.7)) { k.field = m.nav.field(x, z); k.x = x; k.z = z; k.at = m.t; } const w = m.nav.steer(k.field, s.x, s.z); return Math.atan2(w.x - s.x, w.z - s.z); }
function send(m: Match, p: MPlayer, k: Mind, b: number, yaw: number) { const s = p.st; if (b & BTN.fwd && gap(s, { x: k.lx, z: k.lz }) < 0.02) k.stuck++; else k.stuck = Math.max(0, k.stuck - 1); k.lx = s.x; k.lz = s.z; if (k.stuck > 10) { yaw += 1.4; b |= BTN.jump; } m.input(p.id, [{ seq: k.seq++, b, yaw }]); }

/** Goes for whoever is most alone, from behind, mostly with the face of somebody else, and looks for Elrich where the last location says. */
function shifter(m: Match, k: Mind) {
  const p = m.beast!, s = p.st, H = m.haunt, P = H.by!, open = m.prey.filter(f => f.connected && !f.st.down && f.st.hidden < 0 && f !== m.boy), e = m.lost, sees = P.spies();
  if (sees) k.seen = m.t; let t: MPlayer | undefined = m.get(k.prey); if (!t || t.st.down || t.st.hidden >= 0 || m.t > k.since + 45) { k.since = m.t; t = open.map(f => ({ f, a: Math.min(60, ...open.filter(q => q !== f).map(q => gap(q.st, f.st))) - gap(f.st, s) * 0.15 + Math.random() * 25 })).sort((a, b) => b.a - a.a)[0]?.f; k.prey = t?.id ?? ''; }
  const him = sees && !e.found ? e.st : null, to = him ?? t?.st; if (H.mode === 'hunt') { const q = [...open.map(f => f.st), ...(sees ? [e.st] : [])].sort((a, b) => gap(a, s) - gap(b, s))[0]; if (!q) return send(m, p, k, 0, s.yaw); return send(m, p, k, BTN.fwd, way(m, s, k, q.x, q.z)); }
  if (!H.here) {
    const wait = H.next - m.t; if (m.t > HEAD_START && wait <= 0 && to && gap(to, s) < 24) { if (!P.no) { const f = m.friends.filter(q => q.id !== k.prey && !q.st.down); m.action('S', { a: 'shape', x: him ? 2 + m.friends.indexOf(f[0] ?? m.friends[0]) : Math.random() < 0.35 || !f.length ? 0 : Math.random() < 0.4 && !e.found ? 1 : 2 + m.friends.indexOf(f[Math.floor(Math.random() * f.length)]) }); m.action('S', { a: 'vanish' }); } }
    if (!to) return send(m, p, k, 0, 0); /* behind them */ const bx = him ? to.x : to.x - Math.sin(t!.camYaw) * 13, bz = him ? to.z : to.z - Math.cos(t!.camYaw) * 13, n = m.nav.idx(bx, bz), q = m.nav.blocked[n] ? to : { x: bx, z: bz }; if (gap(q, s) < 3 || (him && gap(to, s) < 13)) return send(m, p, k, 0, Math.atan2(to.x - s.x, to.z - s.z)); return send(m, p, k, BTN.fwd, way(m, s, k, q.x, q.z));
  }
  if (!to || gap(to, s) > 55) { m.action('S', { a: 'vanish' }); return send(m, p, k, 0, 0); } const d = gap(to, s), watched = t && !him ? Math.abs(angDiff(Math.atan2(s.x - t.st.x, s.z - t.st.z), t.camYaw)) < 0.5 : false; if (d < (H.mask === ELRICH ? 3.4 : watched ? 4 : 5.5) || (H.burn > 3.6 && d < 9)) m.action('S', { a: 'hunt' }); send(m, p, k, BTN.fwd | (d > 12 ? BTN.sprint : 0), way(m, s, k, to.x, to.z));
}
/** Keeps moving towards the friends, hides when it gets close, and sends his location now and then. */
function elrich(m: Match, k: Mind) {
  const p = m.boy!, s = p.st, fear = m.haunt.fear(p), out = (b: number, yaw: number) => send(m, p, k, b, yaw); if (s.frozen) return; if (m.lost.found) { const L = m.lost.leader?.st, d = m.dest; if (!L) { const q = [...m.up].sort((a, b) => gap(a.st, s) - gap(b.st, s))[0]; return q ? out(BTN.fwd | BTN.sprint, way(m, s, k, q.st.x, q.st.z)) : out(0, 0); } return gap(L, s) > 3 ? out(BTN.fwd | (gap(L, s) > 7 ? BTN.sprint : 0), way(m, s, k, L.x, L.z)) : out(0, Math.atan2(d.doorX - s.x, d.doorZ - s.z)); }
  if (s.hidden >= 0) { if (m.t > HEAD_START + 2 && fear < 0.15 && p.hideUntil - m.t < 38) m.action('L', { a: 'hide' }); return out(0, 0); } if (fear > 0.5 && m.nearHide(p) >= 0) { m.action('L', { a: 'hide' }); return out(0, 0); }
  if (p.rideCd < m.t && fear < 0.3) m.action('L', { a: 'call' }); const q = m.friends.filter(f => !f.st.down && m.snapshotFor(p)!.ents.some(e => e.id.startsWith(f.id))).sort((a, b) => gap(a.st, s) - gap(b.st, s))[0]; if (q && gap(q.st, s) < 2) { m.input('L', [{ seq: k.seq++, b: BTN.interact, yaw: s.yaw }]); return; }
  const hide = fear > 0.45 ? [...m.world.hides].sort((a, b) => Math.hypot(a.ox - s.x, a.oz - s.z) - Math.hypot(b.ox - s.x, b.oz - s.z))[0] : null, W = m.world.spawns.friends[0], to = hide ? { x: hide.ox, z: hide.oz } : q ? q.st : W; out(BTN.fwd | (fear > 0.4 ? BTN.sprint : 0), way(m, s, k, to.x, to.z));
}
const won = { friends: 0, anomaly: 0, none: 0 }, why = new Map<string, number>(), T: number[] = []; let down = 0, grabs = 0, fooled = 0, burned = 0, hunts = 0, found = 0, taken = 0;
for (let i = 0; i < n; i++) {
  const { m } = make({ mode: 'chaos', bots: true, seats: 3, parts: parts === '-' ? '' : parts, level, minutes, difficulty: 'normal' }), a = mind(), b = mind(); for (const q of [m.beast, m.boy]) if (q) { q.bot = false; q.brain = undefined; } (m as unknown as { broadcast(): void }).broadcast = () => {}; let was = false;
  while (!m.over) { if (m.beast) shifter(m, a); if (m.boy) elrich(m, b); m.tick(); if (m.lost.found && !was) found++; was = m.lost.found; } const r = m.result!; won[r.winner]++; why.set(r.reason.replace(/\d of \d/, 'n of 3'), (why.get(r.reason.replace(/\d of \d/, 'n of 3')) ?? 0) + 1); T.push(m.t); down += m.stats.knocks; grabs += m.stats.grabs; fooled += m.stats.fooled; burned += m.stats.burned; hunts += m.stats.hunts; taken += m.stats.taken;
}
const per = (v: number) => (v / n).toFixed(1); T.sort((a, b) => a - b); console.log(`${level} ${parts}: friends ${won.friends}, anomaly ${won.anomaly} of ${n}; median ${Math.round(T[n >> 1])} s (${Math.round(T[0])} to ${Math.round(T[n - 1])}); a night: ${per(hunts)} hunts, ${per(down)} down, ${per(taken)} taken, ${per(grabs)} times Elrich, ${per(found)} found, ${per(fooled)} fooled, ${per(burned)} burned`); for (const [k, v] of why) console.log('   ', v, k);
