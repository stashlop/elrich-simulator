import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager'; import { sharedWorld } from '../../server/src/gameplay/Match';
import { make } from './kit';
const person = (id: string) => ({ id, name: id, look: {} as never, token: 't' + id });

test('one person can start a private room with bots, at the chosen level', () => {
  const rooms = new RoomManager(() => {}), r = rooms.create(); r.add(person('a')); assert.equal(r.start('a').ok, false, 'nobody goes alone'); r.apply('a', { bots: true, level: 'hard' } as never); r.pickRole('a', 'tracker'); assert.equal(r.start('a').ok, true); const m = r.match!; assert.equal(m.friends.length, 4); assert.equal(m.get('a')!.role, 'tracker');
  const bots = m.friends.filter(p => p.bot); assert.equal(bots.length, 3); assert.ok(bots.every(p => p.name.startsWith('[BOT]'))); assert.equal(new Set(m.friends.map(p => p.role)).size, 4); assert.equal(m.settings.level, 'hard'); m.finish('none', 'test');
});
test('two people are enough, and nobody can be Elrich', () => {
  const r = new RoomManager(() => {}).create(); r.add(person('a')); r.add(person('b')); r.pickRole('a', 'elrich'); r.setReady('b', true); assert.equal(r.start('a').ok, true); assert.equal(r.match!.friends.length, 2); assert.ok(r.match!.friends.every(p => p.role !== 'elrich')); r.match!.finish('none', 'test');
});
test('made-up settings are ignored, and it is always midnight', () => { const r = new RoomManager(() => {}).create(); r.add(person('a')); r.apply('a', { level: 'easy' } as never); r.apply('a', { level: 'godlike', time: 'afternoon' } as never); assert.equal(r.settings.level, 'easy'); assert.equal(r.settings.time, 'night'); });
test('a route planned in small steps is the same as one planned at once', () => {
  const { nav } = sharedWorld(), g = nav.grow(300, 75); let steps = 0, r = g.next(); while (!r.done) { steps++; r = g.next(); } assert.ok(steps > 100); assert.deepEqual(r.value, nav.field(300, 75));
});
test('bots play whole matches: they get knocked down, help each other and win some', () => {
  let won = 0, knocks = 0, ups = 0; for (let i = 0; i < 6; i++) { const { m } = make({ bots: true, level: i % 2 ? 'easy' : 'normal', destination: i % 3 }); while (!m.over && m.t < 1000) m.tick(); assert.ok(m.over); if (m.result!.winner === 'friends') won++; knocks += m.stats.knocks; ups += m.stats.revives; } assert.ok(won >= 2, 'won ' + won); assert.ok(knocks > 4 && ups > 1, `${knocks} knocked down, ${ups} helped up`);
});
