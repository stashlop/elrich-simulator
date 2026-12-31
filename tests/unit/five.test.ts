import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager';
import { BTN, CREW, FRIEND_ROLES, HEAD_START, LIGHT, SEATS } from '../../shared/constants';
import { apart, make, run } from './kit';
const look = {} as never, who = (id: string, name = id) => ({ id, name, look, token: 'token-' + id });
const setup = (n: number) => { const sent: { id: string; ev: string; d: any }[] = [], rooms = new RoomManager((id, ev, d) => sent.push({ id, ev, d })), r = rooms.create(); for (const id of ['a', 'b', 'c', 'd', 'e'].slice(0, n)) assert.ok(r.add(who(id)).ok); return { r, sent, rooms }; };
const last = (sent: { id: string; ev: string; d: any }[], id: string, ev: string) => sent.filter(s => s.id === id && s.ev === ev).at(-1)?.d;

for (const n of [2, 3, 4, 5]) for (const mode of ['search', 'dawn'] as const) test(`${n} people play ${mode === 'dawn' ? 'till dawn' : 'the search'}, each with a role of their own, and all see each other`, () => {
  const { r, sent } = setup(n); r.apply('a', { mode, bots: false }); for (const m of r.humans.slice(1)) r.setReady(m.id, true); const s = r.start('a'); assert.ok(s.ok, JSON.stringify(s)); const g = r.match!; g.haunt.next = 1e9; for (const o of g.others) o.next = 1e9;
  assert.equal(g.friends.length, n); assert.equal(new Set(g.friends.map(p => p.role)).size, n); assert.equal(new Set(g.friends.map(p => `${p.st.x},${p.st.z}`)).size, n, 'nobody starts inside somebody else');
  for (let i = 0; i < (HEAD_START + 2) * 30; i++) { for (const p of g.friends) g.input(p.id, [{ seq: i + 1, b: BTN.fwd, yaw: 0 }]); r.tick(); } for (const m of r.humans) { const q = last(sent, m.id, 'snap'); assert.ok(q, m.id); assert.equal(q.ents.filter((e: { id: string }) => 'abcde'.includes(e.id) && e.id !== m.id).length, n - 1); }
});
test('a sixth person finds no seat, and bots leave the fifth one to people', () => {
  const { r } = setup(5); const six = r.add(who('f')); assert.ok(!six.ok && six.watch); assert.equal(r.members.length, SEATS); const one = setup(1).r; one.apply('a', { bots: true }); assert.ok(one.start('a').ok); assert.equal(one.match!.friends.length, CREW); const five = setup(5).r; five.apply('a', { bots: true }); for (const m of five.humans) five.setReady(m.id, true); assert.ok(five.start('a').ok); assert.ok(five.match!.friends.every(p => !p.bot));
});
test('a role belongs to one person at a time', () => {
  const { r } = setup(5); r.humans.forEach((m, i) => r.pickRole(m.id, FRIEND_ROLES[i])); r.pickRole('a', 'keeper'); assert.deepEqual(r.humans.map(m => m.role), FRIEND_ROLES); r.pickRole('e', null); r.pickRole('a', 'keeper'); assert.equal(r.humans[0].role, 'keeper');
});
test('two people with the same name can be told apart', () => {
  const { r } = setup(0); r.add(who('a', 'Stash')); r.add(who('b', 'stash')); r.add(who('c', 'Stash')); r.bench(who('d', 'STASH')); assert.deepEqual(r.everyone.map(m => m.name), ['Stash', 'stash 2', 'Stash 3', 'STASH 4']); assert.equal(r.name('Stash', r.humans[0]), 'Stash', 'and nobody loses their own'); assert.ok(r.name('ABCDEFGHIJKLMNOP').length <= 16);
});
test('the host can hand that over, and only the host, and only to somebody who is there', () => {
  const { r } = setup(3); const host = () => r.humans.filter(m => m.host).map(m => m.id).join(); r.makeHost('b', 'c'); assert.equal(host(), 'a'); r.setReady('b', true); r.disconnect('c'); r.makeHost('a', 'c'); assert.equal(host(), 'a'); r.makeHost('a', 'nobody'); assert.equal(host(), 'a'); r.makeHost('a', 'b'); assert.equal(host(), 'b'); assert.ok(!r.start('a').ok); r.apply('a', { minutes: 20 }); assert.equal(r.settings.minutes, 15); r.apply('b', { minutes: 20 }); assert.equal(r.settings.minutes, 20);
});
test('nobody starts while somebody is not ready, or alone without bots', () => {
  const { r } = setup(3); r.setReady('b', true); assert.ok(!r.start('a').ok); r.setReady('c', true); assert.ok(r.start('a').ok); const one = setup(1).r; one.apply('a', { bots: false }); assert.ok(!one.start('a').ok);
});
test('the torch of the lightkeeper burns the anomaly away twice as fast, and lasts longer', () => {
  const burn = (id: 'A' | 'E') => { const { m } = make({ seats: 5 }); m.haunt.next = 1e9; for (const o of m.others) o.next = 1e9; run(m, HEAD_START + 1); apart(m); for (const f of m.friends) f.torch = f.id === id; const f = m.get(id)!; Object.assign(f.st, { x: 60, z: 0, y: 0, yaw: Math.PI / 2 }); f.camYaw = Math.PI / 2; const h = m.haunt as unknown as { sight(p: unknown): boolean; facing(p: unknown, a: number): boolean }; h.sight = h.facing = () => true; m.haunt.mode = 'hunt'; m.haunt.target = f; Object.assign(m.haunt.st, { x: 68, z: 0, y: 0 }); (m.haunt as unknown as { born: number }).born = m.t; m.haunt.burn = 0; m.haunt.tick(); return m.haunt.burn; };
  const a = burn('A'), e = burn('E'); assert.ok(a > 0, `${a}`); assert.ok(Math.abs(e / a - LIGHT.keeper) < 0.01, `${e} against ${a}`);
  const { m } = make({ mode: 'dawn', seats: 5 }); m.haunt.next = 1e9; for (const o of m.others) o.next = 1e9; run(m, HEAD_START - m.t + 0.1); apart(m); for (const f of m.friends) { f.power = 100; f.torch = true; } run(m, 10); const used = (id: string) => 100 - m.get(id)!.power; assert.ok(Math.abs(used('E') / used('A') - LIGHT.thrift) < 0.02, `${used('E')} against ${used('A')}`);
});
