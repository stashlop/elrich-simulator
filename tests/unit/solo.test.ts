import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager'; import { Match, sharedWorld } from '../../server/src/gameplay/Match';
import { HEAD_START, type Level, type RoleId } from '../../shared/constants';
const roles: RoleId[] = ['elrich', 'runner', 'tracker', 'expert'];
const make = (level: Level, bots = roles) => new Match(roles.map(r => ({ id: r, name: r, role: r, ready: true, host: false, connected: true, bot: bots.includes(r), look: {} as never })), { difficulty: 'easy', time: 'night', minutes: 15, destination: 0, bots: true, level }, () => {}, () => {});

test('one person can start a private room against bots, at the chosen level', () => {
  const rooms = new RoomManager(() => {}), r = rooms.create(); r.add({ id: 'a', name: 'a', look: {} as never, token: 't' }); assert.equal(r.start('a').ok, false, 'without bots four people are needed');
  r.apply('a', { bots: true, level: 'hard' } as never); r.pickRole('a', 'tracker'); assert.equal(r.start('a').ok, true); const m = r.match!; assert.equal(m.players.length, 4); assert.equal(m.get('a')!.role, 'tracker');
  const bots = m.players.filter(p => p.bot); assert.equal(bots.length, 3); assert.ok(bots.every(p => p.name.startsWith('[BOT]') && p.brain!.level === 'hard')); assert.ok(bots.includes(m.elrich)); r.match!.finish('none', 'test');
});
test('a made-up level is ignored', () => { const r = new RoomManager(() => {}).create(); r.add({ id: 'a', name: 'a', look: {} as never, token: 't' }); r.apply('a', { level: 'easy' } as never); r.apply('a', { level: 'godlike' } as never); assert.equal(r.settings.level, 'easy'); });
test('a route planned in small steps is the same as one planned at once', () => {
  const { nav } = sharedWorld(), g = nav.grow(300, 75); let steps = 0, r = g.next(); while (!r.done) { steps++; r = g.next(); } assert.ok(steps > 100); assert.deepEqual(r.value, nav.field(300, 75));
});
test('bots find somebody who just stands there, at every level', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) { const m = make(level, ['runner', 'tracker', 'expert']); Object.assign(m.elrich.st, { x: 120, z: -75, y: 0 }); while (!m.over && m.t < 420) m.tick(); assert.equal(m.result?.winner, 'friends', `${level}: ${m.result?.reason ?? 'nobody came in 7 minutes'}`); assert.ok(m.t > HEAD_START); }
});
test('Elrich as a bot gets home when nobody is after him', () => { const m = make('normal', ['elrich']); while (!m.over) m.tick(); assert.equal(m.result!.winner, 'elrich', m.result!.reason); });
