import test from 'node:test'; import assert from 'node:assert/strict';
import { RoomManager } from '../../server/src/rooms/RoomManager';
import { ANIM, BTN, FRIEND_ROLES, HEAD_START, SPEED, type RoleId } from '../../shared/constants';
import { CHAOS, deal, isPart, keepOff, rolesIn, unfit } from '../../shared/chaos'; import { ability, lines } from '../../shared/dawn';
import { ELRICH, TWIN, type EntityState } from '../../shared/types';
import { events, hold, make, press, put, run } from './kit';

type M = ReturnType<typeof make>['m'];
/** Past the opening, with everybody's torch off, nothing else out there, and Elrich in the open unless he hides. */
function chaos(o: Parameters<typeof make>[0] = {}) { const q = make({ mode: 'chaos', parts: 'SL', seats: 3, ...o }); for (const x of q.m.others) x.next = 1e9; q.m.director.tick = () => {}; (q.m as unknown as { nextLoc: number }).nextLoc = 1e9; if (!q.m.beast) q.m.haunt.next = 1e9; if (!q.m.boy) (q.m.lost as unknown as { until: number }).until = 1e9; run(q.m, HEAD_START + 0.1); for (const p of q.m.friends) p.torch = false; spread(q.m); run(q.m, 0.7); q.out.length = 0; return q; }
const spread = (m: M) => { [[100, -75], [100, 75], [200, 75], [200, -75]].forEach(([x, z], i) => { const f = m.friends[i]; if (f) put(m, f.id, x, z, 0); }); if (m.boy) { m.unhide(m.boy); put(m, 'L', 400, -3); } if (m.beast) put(m, 'S', 560, -3); };
/** Takes shape right there, whatever the rules about distance say. */
const as = (m: M, face: number, x: number, z: number, yaw = 0) => { m.haunt.next = 0; m.action('S', { a: 'shape', x: face }); put(m, 'S', x, z, yaw); Object.defineProperty(m.haunt.by!, 'no', { value: undefined, configurable: true }); m.haunt.by!.turn(); delete (m.haunt.by as unknown as Record<string, unknown>).no; assert.ok(m.haunt.here); };
const ents = (m: M, id: string): EntityState[] => m.snapshotFor(m.get(id)!)!.ents;
const ids = (m: M, id: string) => ents(m, id).map(e => e.id).sort();

test('the two parts are dealt first, and somebody is always left to look for Elrich', () => {
  const n: RoleId | null = null; for (let i = 0; i < 40; i++) {
    for (const k of [3, 4, 5]) { const r = deal(Array(k).fill(n), false); assert.equal(r.filter(q => q === 'shifter').length, 1); assert.equal(r.filter(q => q === 'elrich').length, 1); assert.equal(new Set(r).size, k); assert.equal(unfit(r, false), null); }
    assert.deepEqual(deal([n], true), ['shifter']); assert.deepEqual(deal([n, n], true).sort(), ['elrich', 'shifter']); const two = deal([n, n], false); assert.ok(two.includes('elrich') && !two.includes('shifter')); assert.equal(unfit(two, false), null);
    const own = deal(['medic', n, 'tracker', n], false); assert.equal(own[0], 'medic'); assert.equal(own[2], 'tracker'); assert.ok(isPart(own[1]) && isPart(own[3]));
  }
  assert.ok(unfit(['shifter', 'runner'], false)); assert.ok(unfit(['shifter', 'elrich'], false)); assert.equal(unfit(['shifter', 'elrich'], true), null); assert.equal(unfit(['shifter', 'runner', 'medic'], false), null);
});
test('the parts can only be picked in Chaos, and are given back when the host chooses another night', () => {
  const r = new RoomManager(() => {}).create(), who = (id: string) => ({ id, name: id, look: {} as never, token: 't' + id }); r.add(who('a')); r.add(who('b')); r.pickRole('a', 'shifter'); assert.equal(r.humans[0].role, null); r.apply('a', { mode: 'chaos' }); r.pickRole('a', 'shifter'); r.pickRole('b', 'shifter'); assert.deepEqual(r.humans.map(p => p.role), ['shifter', null]); r.pickRole('b', 'elrich'); assert.equal(r.humans[1].role, 'elrich');
  r.apply('a', { mode: 'search' }); assert.deepEqual(r.humans.map(p => p.role), [null, null]); assert.ok(!rolesIn('search').includes('shifter')); r.apply('a', { mode: 'chaos', bots: false }); r.pickRole('a', 'shifter'); r.setReady('b', true); const s = r.start('a'); assert.ok(!s.ok && /alone|Invite/.test(s.error)); assert.equal(r.phase, 'lobby');
  r.apply('a', { bots: true }); r.pickRole('b', 'elrich'); assert.ok(r.start('a').ok); const m = r.match!; assert.equal(m.beast!.id, 'a'); assert.equal(m.boy!.id, 'b'); assert.equal(m.friends.length, CHAOS.crew); assert.ok(m.friends.every(f => f.bot)); assert.equal(new Set(m.friends.map(f => f.name)).size, 3); m.finish('none', 'test');
});
for (const n of [2, 3, 4, 5]) test(`${n} people start Chaos without choosing anything`, () => {
  const sent: { id: string; ev: string; d: any }[] = [], r = new RoomManager((id, ev, d) => sent.push({ id, ev, d })).create(); for (const id of ['a', 'b', 'c', 'd', 'e'].slice(0, n)) r.add({ id, name: id, look: {} as never, token: 't' + id }); r.apply('a', { mode: 'chaos', bots: false }); for (const p of r.humans) r.setReady(p.id, true); const s = r.start('a'); assert.ok(s.ok, JSON.stringify(s)); const m = r.match!;
  assert.equal(!!m.beast, n > 2); assert.ok(m.boy); assert.equal(m.friends.length, n - (n > 2 ? 2 : 1)); for (let i = 0; i < (HEAD_START + 1) * 30; i++) r.tick(); for (const p of r.humans) { const q = sent.filter(x => x.id === p.id && x.ev === 'snap').at(-1)!.d; assert.equal(q.self.frozen, false, p.id + ' can move'); assert.equal(q.chaos.lives, CHAOS.lives); const st = sent.find(x => x.id === p.id && x.ev === 'start')!.d; assert.equal(st.role, p.role); }
});

test('mist is fast, sees everybody and is seen by nobody', () => {
  const { m } = chaos(); assert.equal(m.haunt.here, false); const s = m.beast!.st, x = s.x; hold(m, 'S', BTN.fwd, 2, Math.PI / 2); assert.ok(s.x - x > CHAOS.mist * 1.6, `${s.x - x} m in two seconds`); assert.equal(s.stamina, 100); put(m, 'S', 101, -75); run(m, 0.2);
  for (const id of ['A', 'B', 'C', 'L']) assert.ok(!ids(m, id).some(e => e === 'anomaly' || e.startsWith('S'))); assert.deepEqual(ids(m, 'S'), ['A', 'B', 'C']); assert.ok(m.haunt.fear(m.get('A')!) > 0, 'the air turns cold'); m.haunt.target = null; run(m, 2); assert.equal(m.get('A')!.st.down, 0, 'mist touches nobody');
  const h = m.world.hides[20]; put(m, 'A', h.ox, h.oz); m.action('A', { a: 'hide' }); assert.ok(m.get('A')!.st.hidden >= 0); assert.ok(!ids(m, 'S').includes('A'), 'nobody is told who hides where');
});
test('it cannot take shape next to somebody, in front of their eyes, or too soon', () => {
  const { m } = chaos(), P = m.haunt.by!; put(m, 'A', 300, -3, Math.PI / 2); put(m, 'S', 306, -3); m.haunt.next = m.t + 5; assert.equal(P.no, 'wait'); m.haunt.next = 0; assert.equal(P.no, 'near'); put(m, 'S', 320, -3); assert.equal(P.no, 'seen'); m.get('A')!.camYaw = -Math.PI / 2; assert.equal(P.no, undefined); m.action('S', { a: 'vanish' }); assert.ok(m.haunt.here); assert.equal(m.haunt.mode, 'stalk'); m.action('S', { a: 'vanish' }); assert.ok(!m.haunt.here); assert.ok(m.haunt.next > m.t + 3);
});
test('a friend and their double: two ids, and nothing that tells which one is real', () => {
  const seen = new Set<string>(); for (let i = 0; i < 24; i++) { const { m } = chaos(); m.get('B')!.torch = true; put(m, 'A', 300, -3, Math.PI / 2); as(m, 3, 316, -3); run(m, 0.3); const c = ents(m, 'A'); assert.equal(c.length, 1, JSON.stringify(c)); const e = c[0]; seen.add(e.id); assert.equal(e.torch, true);
    /* now the real one comes round the corner */ put(m, 'B', 312, -5); run(m, 0.3); const two = ents(m, 'A'); assert.deepEqual(two.map(q => q.id), ['B', 'B' + TWIN]); assert.deepEqual(Object.keys(two[0]).sort(), Object.keys(two[1]).sort()); assert.equal(two.find(q => q.id === e.id)!.x, c[0].x, 'whoever was there first keeps the id they had'); assert.ok(!JSON.stringify(m.snapshotFor(m.get('A')!)).includes('"S"')); }
  assert.deepEqual([...seen].sort(), ['B', 'B' + TWIN], 'the double goes by either of the two ids');
});
test('whoever is copied sees their own double as somebody else', () => { const { m } = chaos(); put(m, 'B', 300, -3, Math.PI / 2); as(m, 3, 316, -3); run(m, 0.3); assert.deepEqual(ids(m, 'B'), ['B' + TWIN]); });
test('the map says nothing about friends out of sight, except that they have fallen', () => {
  const { m } = chaos(); run(m, 1); assert.deepEqual(ids(m, 'A'), []); m.knock(m.get('B')!); run(m, 0.2); assert.deepEqual(ids(m, 'A'), ['B']); assert.ok(ents(m, 'A')[0].down! > 50); put(m, 'C', 100, -60); run(m, 0.2); assert.deepEqual(ids(m, 'A'), ['B', 'C']); const n = make({ seats: 3 }).m; n.haunt.next = 1e9; run(n, HEAD_START + 1); spread(n); run(n, 1); assert.deepEqual(ids(n, 'A'), ['B', 'C'], 'in the other modes everybody is on the map');
});
test('five seconds of torchlight burn a face off, and then it hunts', () => {
  const { m, out } = chaos(); put(m, 'A', 300, -3, Math.PI / 2); m.get('A')!.torch = true; as(m, 3, 312, -3); hold(m, 'A', 0, CHAOS.mask - 0.5, Math.PI / 2); assert.equal(m.haunt.mode, 'mimic'); const h = m.snapshotFor(m.beast!)!.chaos!.me!; assert.ok(h.burn > 0.8 && h.lit); hold(m, 'A', 0, 0.8, Math.PI / 2); assert.equal(m.haunt.mode, 'hunt'); assert.ok(events(out, 'scare', 'A').length); assert.ok(events(out, 'toast', 'A').some(e => e.d.title === 'THAT IS NOT B'));
});
test('the camera flash tears the face off and stops it', () => { const { m } = chaos(); put(m, 'A', 300, -3, Math.PI / 2); as(m, 3, 308, -3); hold(m, 'A', 0, 0.2, Math.PI / 2); m.action('A', { a: 'flash' }); assert.equal(m.haunt.mode, 'hunt'); m.tick(); assert.equal(m.beast!.st.frozen, true); const x = m.beast!.st.x; hold(m, 'S', BTN.fwd, 2, -Math.PI / 2); assert.ok(Math.abs(m.beast!.st.x - x) < 0.5); });
test('a hunt ends by itself, and catches whoever it touches', () => {
  const { m, out } = chaos(); put(m, 'A', 300, -3, Math.PI / 2); as(m, 3, 291, -3); m.action('S', { a: 'hunt' }); hold(m, 'S', BTN.fwd, 3, Math.PI / 2); assert.equal(m.get('A')!.st.down, 1); assert.equal(m.haunt.here, false); assert.ok(m.haunt.next > m.t + 7); assert.ok(events(out, 'down', 'S').length && events(out, 'down', 'L').length);
  spread(m); m.haunt.next = 0; as(m, 0, 291, -3); m.action('S', { a: 'hunt' }); run(m, CHAOS.secs.own - 0.5); assert.equal(m.haunt.mode, 'hunt'); run(m, 1.5); assert.equal(m.haunt.here, false);
});
test('light slows it down, and enough of it burns it away', () => {
  const { m, out } = chaos(); put(m, 'A', 300, -3, Math.PI / 2); m.get('A')!.torch = true; as(m, 0, 313, -3); m.action('S', { a: 'hunt' }); hold(m, 'A', 0, 1, Math.PI / 2); assert.ok(m.beast!.st.speedMul * SPEED.friendJog < 5); m.get('B')!.torch = m.get('C')!.torch = true; put(m, 'B', 300, -5, Math.PI / 2); put(m, 'C', 300, -1, Math.PI / 2); run(m, 4); assert.equal(m.haunt.here, false); assert.ok(events(out, 'toast', 'S').some(e => /BURNED/.test(e.d.title))); assert.ok(m.haunt.next > m.t + 12);
});
test('whoever takes the hand of a false Elrich is caught, and sees the same words as for the real one', () => {
  const { m } = chaos(); put(m, 'A', 300, -3, Math.PI / 2); as(m, 1, 302, -3); run(m, 0.1); assert.equal(m.snapshotFor(m.get('A')!)!.prompt, 'E  Take Elrich’s hand'); press(m, 'A'); assert.equal(m.get('A')!.st.down, 1); assert.equal(m.stats.fooled, 1); assert.equal(m.lost.found, false);
  const r = chaos().m; put(r, 'A', 300, -3, Math.PI / 2); put(r, 'L', 302, -3); run(r, 0.1); assert.equal(r.snapshotFor(r.get('A')!)!.prompt, 'E  Take Elrich’s hand'); press(r, 'A'); assert.equal(r.lost.found, true);
});
test('Elrich takes a hand as well, and it can be the wrong one', () => {
  const { m } = chaos(); put(m, 'A', 401.5, -3); run(m, 0.1); assert.equal(m.snapshotFor(m.boy!)!.prompt, 'E  Take A’s hand'); press(m, 'L'); assert.ok(m.lost.found); assert.equal(m.lost.leader!.id, 'A');
  const q = chaos(); as(q.m, 2, 401.5, -3); run(q.m, 0.1); assert.equal(q.m.snapshotFor(q.m.boy!)!.prompt, 'E  Take A’s hand'); press(q.m, 'L'); assert.equal(q.m.lives, CHAOS.lives - 1); assert.equal(q.m.lost.found, false);
});
test('a caught Elrich gets loose somewhere else, and the third time it is over', () => {
  const { m, out } = chaos(); for (let i = 1; i <= CHAOS.lives; i++) { spread(m); m.boy!.safeUntil = 0; const x = m.boy!.st.x, z = m.boy!.st.z; as(m, 0, x - 4, z); m.action('S', { a: 'hunt' }); hold(m, 'S', BTN.fwd, 1.5, Math.PI / 2); assert.equal(events(out, 'grabbed', 'A').at(-1)?.d.lives, CHAOS.lives - i); if (i === CHAOS.lives) break; assert.equal(m.over, false); const e = m.lost.at, d = Math.hypot(e.x - x, e.z - z); assert.ok(d > CHAOS.drag[0] - 5 && d < CHAOS.drag[1] + 5, `${d} m`); assert.ok(m.boy!.st.hidden >= 0); assert.ok(m.nav.distAt(m.field, e.x, e.z) > CHAOS.lost); }
  assert.ok(m.over); assert.equal(m.result!.winner, 'anomaly'); assert.deepEqual(m.result!.chaos, { shifter: 'S', elrich: 'L', lives: 0 }); assert.equal(m.result!.names.shifter, 'S'); assert.equal(m.result!.names.elrich, 'L'); assert.ok(m.result!.paths.shifter.length);
});
test('it can also catch an Elrich whom nobody plays', () => { const { m } = chaos({ parts: 'S' }); m.lost.st.hidden = -1; m.lost.body.place(400, -3); m.lost.tick = () => {}; as(m, 0, 396, -3); m.action('S', { a: 'hunt' }); hold(m, 'S', BTN.fwd, 1.5, Math.PI / 2); assert.equal(m.lives, CHAOS.lives - 1); assert.ok(m.lost.st.hidden >= 0); });
test('Elrich walks by himself, hides, and is not led to the door alone', () => {
  const { m } = chaos(), e = m.boy!; assert.equal(m.lost.st, e.st); const x = e.st.x; hold(m, 'L', BTN.fwd, 2, Math.PI / 2); assert.ok(e.st.x - x > 5); const h = m.world.hides[20]; put(m, 'L', h.ox, h.oz); m.action('L', { a: 'hide' }); assert.equal(e.st.hidden, 20); assert.ok(!ids(m, 'A').includes(ELRICH)); run(m, CHAOS.hide + 1); assert.equal(e.st.hidden, -1);
  const d = m.dest, s = { x: d.doorX - 94, z: d.doorZ }; assert.ok(keepOff(s, d.doorX - 96, d.doorZ, d, CHAOS.lost)); assert.ok(Math.abs(s.x - (d.doorX - CHAOS.lost)) < 0.01); const out = { x: d.doorX - 51, z: d.doorZ }; assert.equal(keepOff(out, d.doorX - 50, d.doorZ, d, CHAOS.lost), false, 'nobody is pushed away who is already closer');
});
test('a friend who searches the place where Elrich hides has found him', () => { const { m } = chaos(), h = m.world.hides[20]; put(m, 'L', h.ox, h.oz); m.action('L', { a: 'hide' }); put(m, 'C', h.ox, h.oz); hold(m, 'C', BTN.interact, 1.5); assert.ok(m.lost.found); assert.equal(m.boy!.st.hidden, -1); });
test('it pulls people out of their hiding places', () => { const { m, out } = chaos(), h = m.world.hides[20]; put(m, 'A', h.ox, h.oz); m.action('A', { a: 'hide' }); as(m, 3, h.ox, h.oz); assert.match(m.snapshotFor(m.beast!)!.prompt!, /^HOLD E/); hold(m, 'S', BTN.interact, CHAOS.flush + 0.2); assert.equal(m.get('A')!.st.hidden, -1); assert.ok(events(out, 'toast', 'A').some(e => e.d.title === 'IT PULLS YOU OUT')); });
test('everybody at the door, and the door opens', () => {
  const { m } = chaos(), d = m.dest; m.find(m.get('A')!); const go = (id: string, k: number) => put(m, id, d.doorX + k, d.doorZ); ['A', 'B', 'C', 'L'].forEach((id, i) => go(id, (i - 1.5) * 0.7)); m.beast!.st.x = 300; m.tick(); assert.equal(m.snapshotFor(m.boy!)!.prompt, 'E  Ring the doorbell'); press(m, 'L'); assert.ok(m.over); assert.equal(m.result!.winner, 'friends');
});
test('the shapeshifter stays away from the door', () => { const { m } = chaos(), d = m.dest, s = m.beast!.st, n = m.nav, w = n.pos(n.idx(d.doorX, d.doorZ)); put(m, 'S', w.x, w.z); const far = () => Math.hypot(s.x - d.doorX, s.z - d.doorZ); let least = 99; put(m, 'S', d.doorX, d.doorZ); for (const a of [0, 1, 2, 3, 4, 5]) { put(m, 'S', d.doorX + Math.sin(a) * 20, d.doorZ + Math.cos(a) * 20); hold(m, 'S', BTN.fwd, 2, a + Math.PI); least = Math.min(least, far()); } assert.ok(least >= CHAOS.door - 0.01, `${least} m`); });
test('with Elrich still on his feet, fallen friends are not lost yet', () => {
  const { m } = chaos(); for (const f of m.friends) m.knock(f); run(m, 1); assert.equal(m.over, false); put(m, 'L', m.get('A')!.st.x + 1, m.get('A')!.st.z); hold(m, 'L', BTN.interact, 4.5); assert.equal(m.get('A')!.st.down, 0); m.get('A')!.safeUntil = 0; for (const f of m.friends) { m.knock(f); f.bleed = 0.1; } run(m, 3); assert.ok(m.over); assert.equal(m.result!.winner, 'anomaly');
  const q = chaos({ parts: 'S' }).m; for (const f of q.friends) q.knock(f); run(q, 1); assert.ok(q.over);
});
test('Elrich sends where he is, and the shapeshifter reads it', () => { const { m, out } = chaos(); m.action('L', { a: 'call' }); for (const id of ['A', 'B', 'C', 'S']) { const l = events(out, 'location', id).at(-1)!.d.loc; assert.ok(Math.hypot(l.x - 400, l.z + 3) < 1.5); assert.ok(m.t - l.at < 0.1); } out.length = 0; m.action('L', { a: 'call' }); assert.equal(events(out, 'location').length, 0, 'not again so soon'); assert.ok(m.snapshotFor(m.boy!)!.chaos!.phone! > 40); });
test('a stolen face speaks with the name it stole, and only to those nearby', () => {
  const { m, out } = chaos(); put(m, 'A', 300, -3); as(m, 3, 316, -3); m.chat('S', 0); assert.deepEqual(events(out, 'chat', 'A').map(e => [e.d.id, e.d.from, e.d.text]), [['B', 'B', lines('chaos')[0]]]); assert.equal(events(out, 'chat', 'C').length, 0, 'too far away'); assert.equal(events(out, 'chat', 'B').length, 0, 'nobody hears themselves'); out.length = 0;
  const q = chaos(); q.m.chat('S', 0); assert.equal(events(q.out, 'chat').length, 0, 'mist has no voice'); put(q.m, 'A', 390, -3); q.m.chat('L', 0); assert.equal(events(q.out, 'chat', 'A')[0].d.from, 'Elrich'); assert.equal(events(q.out, 'chat', 'B').length, 0); q.m.get('B')!.chatCd = 0; q.m.chat('B', 3); assert.ok(events(q.out, 'chat', 'C').length, 'the friends have each other on the phone'); assert.equal(events(q.out, 'chat', 'S').length, 0);
});
test('without the player who had it in hand it goes on by itself, and comes back to them', () => { const { m } = chaos(); m.setConnected('S', false); run(m, 7); assert.ok(m.haunt.by); run(m, 2); assert.equal(m.haunt.by, null); m.haunt.next = 0; run(m, 12); assert.ok(m.haunt.visits || m.haunt.here, 'the server took over'); m.setConnected('S', true); m.tick(); assert.ok(m.haunt.by); m.setConnected('L', false); run(m, 30); assert.equal(m.lost.by, null); assert.ok(!m.over || m.result!.winner); });
test('when everybody who looked for him has left, it is over', () => { const { m } = chaos(); for (const f of m.friends) m.setConnected(f.id, false); run(m, 62); assert.ok(m.over); assert.equal(m.result!.winner, 'none'); });
test('the friends hear nothing about who is who, and the two parts get nothing they should not', () => {
  const { m, out } = chaos({ bots: false }); as(m, 3, 300, -3); put(m, 'A', 320, -3, -Math.PI / 2); run(m, 20); for (const o of out.filter(q => ['A', 'B', 'C', 'L'].includes(q.id) && q.ev === 'snap')) { assert.equal(o.d.chaos.me, undefined); assert.ok(!o.d.ents.some((e: EntityState) => e.id === 'S' || e.id === 'L')); }
  for (const o of out.filter(q => q.id === 'L' && q.ev === 'ev')) assert.ok(!['location', 'mark', 'clue'].includes(o.d.k), o.d.k); assert.ok(m.snapshotFor(m.beast!)!.chaos!.me);
});
test('the words fit the part', () => { assert.ok(!lines('chaos', 'elrich').some(l => /found him/i.test(l))); assert.equal(lines('chaos', 'medic'), lines()); assert.equal(lines('chaos', 'elrich').length, lines().length); assert.notEqual(ability('shifter', 'chaos'), ability('elrich', 'chaos')); assert.equal(rolesIn('chaos').length, FRIEND_ROLES.length + 2); assert.ok(ANIM.search); });
