import test from 'node:test'; import assert from 'node:assert/strict';
import { Match } from '../../server/src/gameplay/Match'; import { LocationTracker } from '../../server/src/location/LocationTracker';
import { BTN, HEAD_START, type RoleId } from '../../shared/constants'; import type { GameEvent, LobbyPlayer, Snapshot } from '../../shared/types';

const lp = (id: string, role: RoleId, bot = false): LobbyPlayer => ({ id, name: id, role, ready: true, host: false, connected: true, bot, look: {} as never });
function make(bot = false, difficulty: 'easy' | 'normal' = 'normal') { const out: { id: string; ev: string; d: any }[] = []; const m = new Match([lp('E', 'elrich', bot), lp('A', 'runner', bot), lp('B', 'tracker', bot), lp('C', 'expert', bot)], { difficulty, time: 'evening', minutes: 15, destination: 0, bots: bot }, (id, ev, d) => out.push({ id, ev, d: structuredClone(d) }), () => {}); return { m, out }; }
const run = (m: Match, s: number) => { for (let i = 0; i < s * 30 && !m.over; i++) m.tick(); };
const put = (m: Match, id: string, x: number, z: number) => { const s = m.get(id)!.st; s.x = x; s.z = z; s.y = 0; s.vx = s.vz = 0; };

test('tracker never shares anything fresher than the delay', () => { const t = new LocationTracker(90, () => 'x'); for (let i = 0; i <= 400; i++) t.record(i, i, 0, 0); const s = t.share(400)!; assert.ok(400 - s.at >= 90); assert.equal(s.x, s.at); for (const c of t.clues(s).trail!) assert.ok(c.at < s.at); });
test('friends never receive live coordinates without line of sight', () => {
  const { m, out } = make(); run(m, HEAD_START + 1); put(m, 'E', 300, 75); put(m, 'A', 100, -75); put(m, 'B', 900, 0); put(m, 'C', 700, 150); out.length = 0; let seq = 1;
  for (let i = 0; i < 30 * 70; i++) { m.input('E', [{ seq: seq++, b: BTN.fwd, yaw: i % 400 < 200 ? 1.57 : -1.57 }]); m.tick(); }
  const e = m.elrich.st; let locs = 0; for (const o of out) { if (o.id === 'E') continue; if (o.ev === 'snap') { const s = o.d as Snapshot; assert.ok(!s.ents.some(q => q.id === 'E')); assert.equal(s.elrich, undefined); } if (o.ev === 'ev' && (o.d as GameEvent).k === 'location') { locs++; const l = o.d.loc; assert.ok(l.at <= m.t - 30, 'fix is old'); assert.ok(Math.hypot(l.x - e.x, l.z - e.z) > 20); } } assert.ok(locs >= 3, 'locations ' + locs);
});
test('catch is validated on the server', () => {
  const { m } = make(); run(m, HEAD_START + 1); put(m, 'E', 300, 75); put(m, 'A', 306, 75); m.action('A', { a: 'catch' }); assert.equal(m.over, false, 'too far'); run(m, 2);
  put(m, 'A', 301.2, 75); m.get('A')!.camYaw = -Math.PI / 2; m.action('A', { a: 'catch' }); assert.equal(m.over, true); assert.equal(m.result!.winner, 'friends');
});
test('friends are frozen during the head start and cannot catch', () => { const { m } = make(); put(m, 'E', 48, -27); m.action('A', { a: 'catch' }); assert.equal(m.over, false); m.input('A', [{ seq: 1, b: BTN.fwd, yaw: 0 }]); const x = m.get('A')!.st.z; run(m, 1); assert.equal(m.get('A')!.st.z, x); });
test('speed hacking by flooding inputs does not work', () => { const { m } = make(); put(m, 'E', 200, 75); let seq = 1; const x = 200; for (let i = 0; i < 60; i++) { m.input('E', Array.from({ length: 10 }, () => ({ seq: seq++, b: BTN.fwd | BTN.sprint, yaw: 1.5708 }))); m.tick(); } assert.ok(m.elrich.st.x - x < 6.5 * 2.6, 'moved ' + (m.elrich.st.x - x)); });
test('hiding removes Elrich from view and searching finds him', () => {
  const { m } = make(); run(m, HEAD_START + 1); const h = m.world.hides.find(q => !q.shop && q.x > 200)!; put(m, 'E', h.ox, h.oz); m.input('E', [{ seq: 1, b: BTN.interact, yaw: 0 }]); m.tick(); assert.equal(m.elrich.st.hidden, h.id);
  put(m, 'C', h.ox, h.oz); run(m, 1); assert.ok(!m.snapshotFor(m.get('C')!).ents.some(e => e.id === 'E')); for (let i = 2; i < 60 && !m.over; i++) { m.input('C', [{ seq: i, b: BTN.interact, yaw: 0 }]); m.tick(); } assert.equal(m.result?.winner, 'friends');
});
test('at midnight a torch gives Elrich away and darkness hides him', () => {
  const { m } = make(); (m.settings as { time: string }).time = 'night'; for (const p of m.players) p.torch = true; run(m, HEAD_START + 1); const sees = () => { run(m, 0.6); return m.snapshotFor(m.get('A')!).ents.some(e => e.id === 'E'); };
  const at = (d: number) => { put(m, 'A', 300, 75); put(m, 'E', 300 + d, 75); }; at(45); assert.equal(sees(), true, 'lit at 45 m'); m.action('E', { a: 'torch' }); at(45); assert.equal(sees(), false, 'dark at 45 m'); at(12); assert.equal(sees(), true, 'dark but close');
  const all = m.ambient.people(false), late = m.ambient.people(true); assert.ok(late.length < all.length * 0.35, `${late.length} of ${all.length} people`); assert.ok(all.filter(n => n.twin).every(n => late.includes(n)));
});
test('Elrich wins at the doorbell', () => { const { m } = make(); run(m, 1); put(m, 'E', m.dest.doorX, m.dest.doorZ); m.input('E', [{ seq: 1, b: BTN.interact, yaw: 0 }]); m.tick(); assert.equal(m.result?.winner, 'elrich'); });
test('the watchman keeps friends from camping at the door', () => { const { m } = make(); run(m, HEAD_START + 1); put(m, 'A', m.dest.doorX + 5, m.dest.doorZ); for (let i = 1; i < 400; i++) { m.input('A', [{ seq: i, b: 0, yaw: 0 }]); m.tick(); } const s = m.get('A')!.st; assert.ok(Math.hypot(s.x - m.dest.doorX, s.z - m.dest.doorZ) > 30); });
test('practice bots play complete matches', () => { const w: Record<string, number> = {}; const ev = new Set<string>(); const t = performance.now(); let ticks = 0; for (let i = 0; i < 6; i++) { const { m } = make(true, i % 2 ? 'easy' : 'normal'); run(m, 1000); assert.ok(m.over); w[m.result!.winner] = (w[m.result!.winner] || 0) + 1; ticks += m.t * 30; m.director.log.forEach(e => ev.add(e)); console.log(m.result!.winner, '|', m.result!.reason, JSON.stringify(m.stats)); } console.log(w, [...ev].join(), 'ms/tick', ((performance.now() - t) / ticks).toFixed(3)); });
