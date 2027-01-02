import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager';
import { SPECTATORS } from '../../shared/constants';
import { begun, events, lure, put, run, stay } from './kit';
const look = {} as never, who = (id: string) => ({ id, name: id, look, token: 'token-' + id });
/** A room with these people on the seats, and a way to see what each of them is sent. */
const setup = (ids = ['a', 'b', 'c', 'd', 'f']) => { const sent: { id: string; ev: string; d: any }[] = [], rooms = new RoomManager((id, ev, d) => sent.push({ id, ev, d })), r = rooms.create(); for (const id of ids) r.add(who(id)); return { sent, rooms, r, names: (l: { id: string }[]) => l.map(p => p.id).join(''), last: (id: string, ev: string) => sent.filter(s => s.id === id && s.ev === ev).at(-1)?.d }; };
const play = (r: ReturnType<typeof setup>['r']) => { for (const m of r.humans) r.setReady(m.id, true); const s = r.start(r.humans.find(m => m.host)!.id); assert.ok(s.ok, JSON.stringify(s)); };
const speech = (loud: number) => new Uint8Array([0, 1, loud, 0, 3, 1, 2, 3]);

test('whoever finds all the seats taken can watch, until those places are taken as well', () => {
  const { r, names, last } = setup(); const full = r.add(who('e')); assert.ok(!full.ok && full.watch && /full/.test(full.error)); // old versions of the game show this line
  for (let i = 0; i < SPECTATORS; i++) assert.ok(r.bench(who('w' + i)).ok); assert.equal(names(r.state().watchers!), 'w0w1w2w3'); assert.equal(names(r.state().players), 'abcdf');
  const none = r.add(who('x')); assert.ok(!none.ok && !none.watch); assert.ok(!r.bench(who('x')).ok); assert.equal(last('w3', 'lobby').watchers.length, 4); assert.ok(!JSON.stringify(last('a', 'lobby')).includes('token'));
});
test('a spectator cannot start, change or choose anything', () => {
  const { r } = setup(['a', 'b']); r.bench(who('w')); r.apply('w', { minutes: 20 }); r.pickRole('w', 'medic'); r.setReady('w', true); assert.equal(r.settings.minutes, 15); assert.ok(r.humans.every(m => !m.role && !m.host === (m.id !== 'a'))); assert.ok(!r.start('w').ok);
  r.setReady('b', true); assert.ok(r.start('a').ok, 'and nobody waits for one to get ready');
});
test('players and spectators change places in the lobby only, and a player always stays', () => {
  const { r, names } = setup(['a', 'b']); r.seat('a', false); assert.equal(names(r.humans) + '/' + names(r.watchers), 'b/a'); assert.ok(r.humans[0].host, 'the next player is the host'); r.seat('b', false); assert.equal(names(r.humans), 'b', 'the last player stays'); r.seat('a', true); assert.equal(names(r.humans), 'ba');
  for (const id of ['c', 'e', 'd']) r.add(who(id)); r.bench(who('w')); r.seat('w', true); assert.equal(names(r.humans), 'baced', 'no sixth player'); r.seat('d', false); r.seat('w', true); assert.equal(names(r.humans), 'bacew'); play(r); r.seat('d', true); r.seat('w', false); assert.equal(names(r.humans) + '/' + names(r.watchers), 'bacew/d', 'not in the middle of a match');
});
test('a spectator can come in while a match runs, drop out, and come back to the same place', () => {
  const { r, rooms, sent, last } = setup(['a', 'b']); play(r); const late = r.add(who('w')); assert.ok(!late.ok && late.watch && /already started/.test(late.error)); assert.ok(r.bench(who('w')).ok); assert.equal(last('w', 'start').watch, true); assert.equal(last('a', 'start').watch, undefined);
  r.tick(); r.tick(); assert.ok(last('w', 'snap').eye); r.disconnect('w'); assert.equal(r.match!.watchers.length, 0); assert.equal(rooms.findByToken('token-w')?.member.id, 'w'); sent.length = 0; r.reconnect(r.watchers[0]); assert.equal(last('w', 'start').watch, true);
  r.disconnect('w'); r.watchers[0].leftAt -= 61_000; rooms.cleanup(); assert.equal(r.watchers.length, 0, 'after a minute the place is free again');
});
test('a spectator whose connection breaks goes on watching the same player, and can still go to the next one', () => {
  const { r, last } = setup(['a', 'b', 'c']); r.bench(who('w')); play(r); r.tick(); r.tick(); const next = () => { r.match!.action('w', { a: 'next', x: 1 }); r.tick(); r.tick(); return last('w', 'snap').eye; }, first = last('w', 'snap').eye, second = next(); assert.notEqual(second, first);
  r.disconnect('w'); r.reconnect(r.watchers[0]); r.tick(); r.tick(); assert.equal(last('w', 'snap').eye, second, 'not back to the first player'); const third = next(); assert.ok(third !== first && third !== second);
  r.disconnect('w'); r.disconnect(third); r.reconnect(r.watchers[0]); r.tick(); r.tick(); assert.notEqual(last('w', 'snap').eye, third, 'unless that player is gone, too');
});
test('spectators are not left behind when all the players leave after a match', () => {
  const { r, names } = setup(['a', 'b']); r.bench(who('w')); play(r); r.match!.over = true; r.phase = 'results'; r.remove('a'); assert.equal(r.phase, 'results'); r.remove('b'); assert.equal(r.phase, 'lobby'); assert.ok(!r.dead); r.seat('w', true); assert.equal(names(r.humans), 'w'); assert.ok(r.humans[0].host);
});
test('everybody hears a spectator, a spectator hears everybody, and the anomaly hears nothing of it', () => {
  const { r, sent } = setup(['a', 'b', 'c']); r.bench(who('w')); r.bench(who('v')); const heard = (id: string) => { sent.length = 0; r.voice(id, speech(255), false); return sent.filter(s => s.ev === 'voice').map(s => s.id).sort().join(''); };
  assert.equal(heard('w'), 'abcv'); assert.equal(heard('a'), 'bcvw'); play(r); const g = r.match!; let ears = 0; const hear = g.ears.hear.bind(g.ears); g.ears.hear = (...a: Parameters<typeof hear>) => { ears++; return hear(...a); };
  assert.equal(heard('w'), 'abcv'); assert.equal(ears, 0); assert.equal(heard('a'), 'bcvw'); assert.equal(ears, 1); g.get('b')!.st.down = 2; assert.equal(heard('b'), 'vw', 'who was taken is heard by spectators, not by players who are still out there'); assert.equal(heard('w'), 'abcv');
});

// ---------- in the match ----------
const mine = (out: { id: string; ev: string; d: any }[], id: string) => out.filter(o => o.id === id && o.ev === 'snap').at(-1)!.d;
test('a spectator is sent what the player in front of them is sent, and nothing more', () => {
  const { m, out } = begun(); lure(m, 100, -70); m.admit('W'); m.action('W', { a: 'next', x: 1 }); m.action('W', { a: 'next', x: -1 }); stay(m); run(m, 0.3); const w = mine(out, 'W'), a = mine(out, 'A'); assert.equal(w.eye, 'A'); assert.equal(w.self.down, 2); assert.equal(w.self.frozen, true);
  assert.deepEqual(w.ents.filter((e: any) => e.id !== 'A'), a.ents); assert.ok(a.ents.length > 3, 'Elrich stands beside A'); assert.ok(w.ents.some((e: any) => e.id === 'A')); for (const k of ['fear', 'phase', 'hunted', 'lead', 'home', 'gateOpen']) { assert.ok(k in a.friend, k); assert.equal(w.friend[k], a.friend[k], k); }
  m.action('W', { a: 'next', x: 1 }); run(m, 0.2); const b = mine(out, 'W'); assert.equal(b.eye, 'B'); assert.deepEqual(b.ents.filter((e: any) => e.id !== 'B'), mine(out, 'B').ents); assert.equal(b.ents.length, 4, 'from where B stands Elrich is out of sight, so he is not sent');
});
test('the start of a match tells a spectator no secret, and nothing they send does anything', () => {
  const { m, out } = begun(); m.admit('W'); const s = out.find(o => o.id === 'W' && o.ev === 'start')!.d; assert.equal(s.watch, true); assert.equal(s.you, 'W'); const plain = (d: any) => { const { you, role, watch, elapsed, brief, ...rest } = d; return rest; }; m.sendStart('A'); const a = out.filter(o => o.id === 'A' && o.ev === 'start').at(-1)!.d; assert.deepEqual(Object.keys(plain(s)).sort(), Object.keys(plain(a)).sort()); assert.deepEqual(plain(s), plain(a));
  const before = JSON.stringify(m.friends.map(p => p.st)); m.input('W', [{ seq: 1, b: 1, yaw: 0 }]); m.action('W', { a: 'mark', x: 1, z: 1 } as never); m.action('W', { a: 'flash' } as never); m.action('W', { a: 'answer' } as never); assert.equal(JSON.stringify(m.friends.map(p => p.st)), before); assert.equal(events(out, 'mark').length, 0);
});
test('when the player in front is taken or leaves, a spectator is handed on to somebody who is still out there', () => {
  const { m, out } = begun(); m.admit('W'); run(m, 0.2); assert.equal(mine(out, 'W').eye, 'A'); m.get('A')!.st.down = 2; run(m, 0.2); assert.equal(mine(out, 'W').eye, 'B'); m.setConnected('B', false); run(m, 0.2); assert.equal(mine(out, 'W').eye, 'C'); m.action('W', { a: 'next', x: 1 }); run(m, 0.2); assert.equal(mine(out, 'W').eye, 'D'); m.action('W', { a: 'next', x: 1 }); run(m, 0.2); assert.equal(mine(out, 'W').eye, 'C', 'A and B are passed over');
});
test('whoever was taken watches the same way, and sees Elrich when the friend in front does', () => {
  const { m, out } = begun(); m.get('B')!.st.down = 2; run(m, 0.2); const f = mine(out, 'B').eye; assert.equal(f, 'A'); put(m, 'A', 100, -75); lure(m, 100, -70); stay(m); run(m, 0.2); assert.ok(mine(out, 'B').ents.length > 3); m.action('B', { a: 'next', x: 1 }); run(m, 0.2); assert.equal(mine(out, 'B').eye, 'C'); assert.equal(mine(out, 'B').ents.length, 3);
});
test('spectators get the result, too', () => { const { m, out } = begun({ minutes: 10 }); m.admit('W'); for (const p of m.friends) m.setConnected(p.id, false); run(m, 200); assert.ok(m.over); assert.ok(out.some(o => o.id === 'W' && o.ev === 'result')); });
