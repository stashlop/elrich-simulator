import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager'; import { sharedWorld } from '../../server/src/gameplay/Match';
import { HEAD_START } from '../../shared/constants'; import { ability, better, cells, DAWN, hourAt, lines, NIGHT, nightClock } from '../../shared/dawn';
import { apart, events, hold, make, press, put, run } from './kit';
/** Past the opening, with nothing out there. */
function night(o: Parameters<typeof make>[0] = {}) { const q = make({ mode: 'dawn', ...o }); q.m.haunt.next = 1e9; for (const x of q.m.others) x.next = 1e9; run(q.m, HEAD_START - q.m.t + 0.1); return q; }
const at = (m: ReturnType<typeof make>['m'], id: string) => { const s = m.world.shrines[m.lamp]; put(m, id, s.x + Math.cos(s.r) * 1.5, s.z - Math.sin(s.r) * 1.5); };
const later = (m: ReturnType<typeof make>['m'], secs: number) => { m.t = HEAD_START + secs; m.tick(); };

test('the clock goes from midnight to five in the morning', () => {
  assert.equal(nightClock(0), '12:00 AM'); assert.equal(nightClock(60), '12:30 AM'); assert.equal(nightClock(DAWN.hour), '1:00 AM'); assert.equal(nightClock(NIGHT - 1), '4:59 AM'); assert.equal(nightClock(NIGHT + 50), '5:00 AM'); assert.equal(hourAt(0), -1); assert.equal(hourAt(HEAD_START), 0); assert.equal(hourAt(HEAD_START + NIGHT + 9), 4);
});
test('with every hour the anomaly is one level stronger, and a new lamp burns within reach', () => {
  const { m, out } = night(); const lamps = new Set<number>(); for (let h = 0; h < 5; h++) { later(m, h * DAWN.hour + 0.2); assert.equal(m.haunt.phase, h + 1); const e = events(out, 'hour', 'A').at(-1)!.d; assert.equal(e.h, h); assert.equal(e.level, h + 1); assert.equal(e.out, h > 0, 'nobody went to the one before'); const s = m.world.shrines[m.lamp], p = m.get('A')!.st, d = Math.hypot(s.x - p.x, s.z - p.z); assert.ok(d > 60 && d < 300, `${d} m away`); lamps.add(m.lamp); }
  assert.ok(lamps.size > 1); const n = make({ mode: 'dawn', level: 'nightmare' }).m; later(n, 0.2); assert.equal(n.haunt.phase, 2); later(n, NIGHT - 1); assert.equal(n.haunt.phase, 5);
});
test('the visits of the anomaly change nothing about its level until dawn', () => { const { m } = night(); m.haunt.visits = 40; assert.equal(m.haunt.phase, 1); });
test('nobody looks for Elrich: he is not in the town, and nothing speaks of where he is', () => {
  const { m, out } = night(); later(m, 100); run(m, 40); assert.equal(m.get('A')!.role, 'runner'); assert.equal(events(out, 'location').length, 0); assert.equal(events(out, 'call').length, 0); assert.equal(events(out, 'clue').length, 0);
  for (const s of out.filter(o => o.ev === 'snap')) assert.ok(!s.d.ents.some((e: { id: string }) => e.id === 'elrich')); const h = m.world.hides[20]; put(m, 'A', h.ox, h.oz); m.tick(); assert.ok(!/Search/.test(m.snapshotFor(m.get('A')!)!.prompt ?? '')); assert.equal(m.searching, false);
});
test('light costs power, faster on higher difficulties, and an empty torch shines no more', () => {
  const { m, out } = night(); apart(m); const p = m.get('A')!; p.power = 100; m.get('B')!.torch = false; m.get('B')!.power = 50; run(m, 10); assert.ok(Math.abs(p.power - (100 - 1000 / DAWN.battery.normal)) < 1, `${p.power}`); assert.equal(m.get('B')!.power, 50); assert.ok(DAWN.battery.nightmare < DAWN.battery.easy);
  p.power = 0.05; run(m, 0.2); assert.equal(p.power, 0); assert.equal(m.shining(p), false); assert.ok(events(out, 'toast', 'A').some(e => e.d.title === 'YOUR TORCH IS EMPTY')); assert.equal(m.snapshotFor(p)!.torch, false);
});
test('some food stalls have batteries, once an hour, and the searcher finds twice as many', () => {
  const { m } = night(), S = m.world.stalls[m.cells[3]], x = S.x + [0, 1, 0, -1][S.front] * 1.6, z = S.z + [1, 0, -1, 0][S.front] * 1.6; apart(m); assert.deepEqual(m.cells, cells(sharedWorld().world.stalls)); assert.ok(m.cells.length > 9 && m.cells.length < 25); for (const p of m.friends) { p.power = 10; p.torch = false; }
  put(m, 'A', x, z); m.tick(); assert.match(m.snapshotFor(m.get('A')!)!.prompt!, /batteries/); press(m, 'A'); assert.equal(m.get('A')!.power, 10 + DAWN.stall); const took = m.snapshotFor(m.get('A')!)!.dawn!.cells; assert.equal(took >> 3 & 1, 0);
  put(m, 'A', 100, -75); put(m, 'C', x, z); m.tick(); press(m, 'C'); assert.equal(m.get('C')!.power, 10, 'nothing left'); later(m, DAWN.hour + 0.1); m.get('C')!.torch = false; put(m, 'C', x, z); press(m, 'C'); assert.ok(Math.abs(m.get('C')!.power - 10 - DAWN.stall * 2) < 1);
});
test('ringing the bell at the lamp fills every torch and brings everybody back', () => {
  const { m, out } = night(); apart(m); for (const p of m.friends) p.power = 5; m.knock(m.get('B')!); m.get('B')!.bleed = 0.01; m.knock(m.get('C')!); run(m, 0.2); assert.equal(m.get('B')!.st.down, 2); assert.equal(m.get('C')!.st.down, 1); at(m, 'A'); m.tick(); assert.match(m.snapshotFor(m.get('A')!)!.prompt!, /lamp/); press(m, 'A');
  for (const p of m.friends) { assert.equal(p.st.down, 0); assert.ok(p.power > 98); } assert.equal(m.lamp, -1); assert.equal(m.stats.lamps, 1); assert.ok(events(out, 'up', 'D').length === 2); run(m, 1); assert.equal(m.lamp, -1, 'the next one comes with the next hour'); later(m, DAWN.hour + 0.1); assert.ok(m.lamp >= 0); assert.equal(events(out, 'hour', 'A').at(-1)!.d.out, false);
});
test('any other temple is only a bell', () => { const { m } = night(); apart(m); const s = m.world.shrines.find(q => q.id !== m.lamp)!; put(m, 'A', s.x + Math.cos(s.r) * 1.5, s.z - Math.sin(s.r) * 1.5); m.get('A')!.power = 20; m.get('A')!.torch = false; press(m, 'A'); assert.equal(m.stats.bells, 1); assert.equal(m.stats.lamps, 0); assert.equal(m.get('A')!.power, 20); });
test('whoever stands at five in the morning has made it', () => {
  const { m } = night(); m.knock(m.get('B')!); later(m, NIGHT - 0.5); assert.equal(m.over, false); run(m, 1); assert.ok(m.over); const r = m.result!; assert.equal(r.winner, 'friends'); assert.match(r.reason, /3 of 4/); assert.deepEqual(r.alive, ['A', 'C', 'D']); assert.deepEqual(r.dawn, { secs: NIGHT, of: 5, level: 'normal' }); assert.ok(!('elrich' in r.names) && !('elrich' in r.paths)); assert.deepEqual([r.at.x, r.at.z].map(Math.round), [m.get('A')!.st.x, m.get('A')!.st.z].map(Math.round));
});
test('when everybody is down the night is over, and the time they reached counts', () => { const { m } = night(); later(m, 200); for (const p of m.friends) m.knock(p); run(m, 1); assert.ok(m.over); assert.equal(m.result!.winner, 'anomaly'); assert.ok(Math.abs(m.result!.dawn!.secs - 200) < 2); assert.equal(m.result!.dawn!.of, 2); });
test('it is ten minutes, whatever the time limit says, and the opening is shorter', () => { const { m } = make({ mode: 'dawn', minutes: 20 }); assert.equal(m.length, 600); assert.ok(m.t > 5); assert.equal(make({ minutes: 20 }).m.length, 1200); });
test('the tracker is told late where it walked, and nobody else is', () => {
  const { m, out } = night(); apart(m); run(m, 1); const H = m.haunt; H.mode = 'stalk'; H.target = m.get('A')!; H.body.place(200, 9); H.tick = () => {}; const t = m.t; let first = 0; while (m.t < t + 14 && !first) { m.tick(); if (events(out, 'track').length) first = m.t - t; } assert.ok(first >= DAWN.track.late - 0.1, `after ${first} s`); assert.ok(events(out, 'track').every(e => e.id === 'B'));
});
test('the host picks the night, and nobody can invent one', () => {
  const r = new RoomManager(() => {}).create(); const person = (id: string) => ({ id, name: id, look: {} as never, token: 't' + id }); r.add(person('a')); r.apply('a', { mode: 'dawn' } as never); r.apply('a', { mode: 'noon' } as never); assert.equal(r.settings.mode, 'dawn'); r.apply('a', { bots: true } as never); assert.equal(r.start('a').ok, true); assert.equal(r.match!.dawn, true); r.match!.finish('none', 'test'); r.apply('a', { mode: 'search' } as never);
});
test('roles and quick chat fit the night', () => { assert.notEqual(ability('tracker', 'dawn'), ability('tracker')); assert.equal(ability('medic', 'dawn'), ability('medic')); assert.ok(!lines('dawn').some(l => /found/i.test(l))); assert.equal(lines().length, lines('dawn').length); assert.ok(better({ secs: 300, up: 1 }) && better({ secs: 600, up: 3 }, { secs: 600, up: 2 }) && !better({ secs: 299, up: 4 }, { secs: 300, up: 1 })); });
test('the normal search is what it was: no lamp, no batteries, no hours', () => { const { m, out } = make(); m.haunt.next = 1e9; for (const x of m.others) x.next = 1e9; run(m, HEAD_START + 20); assert.equal(m.dawn, false); assert.equal(m.lamp, -1); assert.equal(events(out, 'hour').length, 0); assert.ok(m.friends.every(p => p.power === 100)); assert.equal(m.snapshotFor(m.get('A')!)!.dawn, undefined); assert.ok(hold); });
test('when one of two falls, nothing touches the other until they can help', () => {
  const a = night({ seats: 2 }).m, [x, y] = a.friends; a.knock(x); assert.equal(x.st.down, 1); assert.equal(a.haunt.free(y), false); a.knock(y); assert.equal(y.st.down, 0); run(a, DAWN.pair + 0.2); assert.equal(a.haunt.free(y), true);
  const b = night().m, [p, q] = b.friends; b.knock(p); assert.equal(b.haunt.free(q), true, 'four of them have enough hands');
});
