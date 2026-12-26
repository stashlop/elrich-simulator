import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager'; import { Queue } from '../../server/src/matchmaking/Queue';
const look = {} as never, who = (id: string) => ({ id, name: id, look, token: 'token-' + id });
const setup = () => { const sent: { id: string; ev: string; d: any }[] = [], rooms = new RoomManager((id, ev, d) => sent.push({ id, ev, d })); return { sent, rooms }; };

test('a lobby always has a connected host, even after everybody dropped out', () => {
  const { rooms } = setup(), r = rooms.create(); for (const id of ['a', 'b', 'c']) r.add(who(id)); const hosts = () => r.humans.filter(m => m.host).map(m => m.id);
  assert.deepEqual(hosts(), ['a']); r.disconnect('a'); assert.deepEqual(hosts(), ['b']); r.disconnect('b'); r.disconnect('c'); r.reconnect(r.humans.find(m => m.id === 'a')!); assert.deepEqual(hosts(), ['a']);
});
test('a seat nobody returned to is freed and the others are told', () => {
  const { rooms, sent } = setup(), r = rooms.create(); r.add(who('a')); r.add(who('b')); r.disconnect('a'); rooms.cleanup(); assert.equal(r.humans.length, 2);
  r.humans.find(m => m.id === 'a')!.leftAt -= 61_000; sent.length = 0; rooms.cleanup(); assert.deepEqual(r.humans.map(m => m.id), ['b']); assert.equal(sent.find(s => s.id === 'b' && s.ev === 'lobby')?.d.players.length, 1);
});
test('players in a room that is closed for being idle are sent back to the menu', () => {
  const { rooms, sent } = setup(), r = rooms.create(); r.add(who('a')); r.touched -= 46 * 60_000; sent.length = 0; rooms.cleanup(); assert.equal(rooms.rooms.size, 0); assert.deepEqual(sent, [{ id: 'a', ev: 'lobby', d: null }]);
});
test('a public room that lost somebody before the start is filled from the queue and still starts', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { rooms } = setup(), at = new Map<string, string>(), q = new Queue(rooms, () => {}, (id, code) => at.set(id, code));
  for (const id of ['a', 'b', 'c', 'd']) q.add(who(id)); const [r] = rooms.rooms.values(); r.remove('c'); t.mock.timers.tick(7000); assert.equal(r.phase, 'lobby');
  q.add(who('e')); assert.equal(rooms.rooms.size, 1); assert.equal(at.get('e'), r.code); t.mock.timers.tick(7000); assert.equal(r.phase, 'playing'); assert.equal(r.humans.length, 4);
});
test('strangers from the queue never land in a private room', () => { const { rooms } = setup(), r = rooms.create(); r.add(who('a')); new Queue(rooms, () => {}, () => {}).add(who('z')); assert.equal(r.humans.length, 1); });
test('a public room starts its next round by itself, because it has no start button', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { rooms } = setup(), q = new Queue(rooms, () => {}, () => {}); for (const id of ['a', 'b', 'c', 'd']) q.add(who(id)); const [r] = rooms.rooms.values(); t.mock.timers.tick(7000); assert.equal(r.phase, 'playing');
  r.match!.finish('none', 'test'); (r as any).endedAt = 0; r.backToLobby('a'); assert.equal(r.phase, 'lobby'); (q as any).tick(); t.mock.timers.tick(13000); assert.equal(r.phase, 'playing');
});