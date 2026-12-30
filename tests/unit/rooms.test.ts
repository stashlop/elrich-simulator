import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager';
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
