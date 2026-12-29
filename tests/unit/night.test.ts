import test from 'node:test'; import assert from 'node:assert/strict';
import { ANIM, BIKE, BTN, LADY_RULE, SPEED } from '../../shared/constants'; import { LADY, STILL } from '../../shared/types';
import type { Match } from '../../server/src/gameplay/Match'; import type { Lady, Still } from '../../server/src/gameplay/Others'; import { begun, events, hold, lure, put, run } from './kit';

const E = Math.PI / 2, lady = (m: Match) => m.others.find(o => o.id === LADY) as Lady, still = (m: Match) => m.others.find(o => o.id === STILL) as Still;
/** One of the others in a chosen place. */
const bring = <T extends Lady | Still>(m: Match, o: T, x: number, z: number, target = 'A') => { put(m, target, 300, 75); assert.ok(o.appear(m.get(target)!)); o.body.place(x, z); return o; };
const sees = (m: Match, id: string, who: string) => m.snapshotFor(m.get(id)!).ents.some(e => e.id === who);
/** E, without turning away. */
const press = (m: Match, id: string, yaw = E) => { hold(m, id, 0, 1 / 30, yaw); hold(m, id, BTN.interact, 1 / 30, yaw); };
/** Beside a parked bike, looking at it, then on it. */
const mount = (m: Match, id: string, i = 0) => { const b = m.bikes[i]; put(m, id, b.x - 1, b.z, E); press(m, id); hold(m, id, 0, 0.1, E); };

test('every motorbike stands where somebody can get to it', () => { const { m } = begun(); assert.equal(m.bikes.length, 6); for (const b of m.bikes) { let ok = true; m.world.near(b.x, b.z, 0.6, q => { if (q.y1 > 0.3) ok = false; }); assert.ok(ok, `${b.x}, ${b.z}`); } });
test('a bike is faster than anybody, carries two people and stays where it is left', () => {
  const { m, out } = begun(), a = m.get('A')!, b = m.bikes[2]; put(m, 'A', b.x - 1, b.z, E); m.tick(); assert.match(m.snapshotFor(a).prompt ?? '', /Ride/); mount(m, 'A', 2); assert.equal(a.st.bike, 2); assert.equal(events(out, 'bike', 'B').at(-1)!.d.by, 'A', 'the others are told');
  for (const id of ['B', 'C']) { put(m, id, b.x + 1, b.z, -E); press(m, id, -E); } assert.equal(m.get('B')!.st.bike, 2); assert.ok(m.get('B')!.st.back); assert.equal(m.get('C')!.st.bike, -1, 'two at most'); press(m, 'B'); assert.equal(m.get('B')!.st.bike, -1); assert.equal(a.st.bike, 2, 'the rider stays on'); put(m, 'B', 100, 75); put(m, 'C', 110, 75);
  Object.assign(a.st, { x: 300, z: -3, yaw: E }); hold(m, 'A', BTN.fwd, 4, E); const v = Math.hypot(a.st.vx, a.st.vz); assert.ok(v > SPEED.friendSprint && v <= BIKE.fast, 'rides at ' + v); assert.ok(a.st.fuel < BIKE.tank - 3.5); assert.equal(m.snapshotFor(a).self.anim, ANIM.bike);
  press(m, 'A'); assert.equal(a.st.bike, 2, 'not at full speed'); hold(m, 'A', BTN.back, 1.2, E); hold(m, 'A', 0, 0.8, E); press(m, 'A'); assert.equal(a.st.bike, -1); assert.equal(m.bikes[2].by, ''); assert.ok(Math.hypot(m.bikes[2].x - a.st.x, m.bikes[2].z - a.st.z) < 2.5); assert.ok(m.bikes[2].fuel < BIKE.tank - 3.5, 'the tank does not refill');
});
test('no fuel, no throttle; and walls still stop a bike', () => { const { m } = begun(), a = m.get('A')!; mount(m, 'A', 2); a.st.fuel = 0; Object.assign(a.st, { x: 300, z: -3, yaw: E, vx: 0, vz: 0 }); hold(m, 'A', BTN.fwd, 2, E); assert.ok(Math.abs(a.st.x - 300) < 0.2); a.st.fuel = 60; hold(m, 'A', BTN.fwd | BTN.sprint, 14, 0); let inside = false; m.world.near(a.st.x, a.st.z, 0.2, q => { if (q.y0 < 1 && q.y1 > 1) inside = true; }); assert.ok(!inside); });
test('being knocked down or losing the connection leaves the bike for the others', () => { const { m } = begun(), a = m.get('A')!; mount(m, 'A'); m.knock(a); assert.equal(a.st.bike, -1); assert.equal(m.bikes[0].by, ''); put(m, 'A', 100, -75); mount(m, 'B'); assert.equal(m.get('B')!.st.bike, 0); m.setConnected('B', false); assert.equal(m.bikes[0].by, ''); });

test('the woman who cries leaves people alone in the dark', () => { const { m, out } = begun(), L = bring(m, lady(m), 308, 75), a = m.get('A')!; a.torch = false; hold(m, 'A', 0, 8, E); assert.ok(L.here && !L.angry); assert.equal(a.st.down, 0); assert.ok(events(out, 'sfx', 'A').some(o => o.d.s === 'crying')); assert.ok(sees(m, 'A', LADY)); assert.ok(!sees(m, 'B', LADY), 'nobody else knows'); });
test('light on her, or an engine close by, turns her round', () => {
  const { m, out } = begun({ level: 'hard' }), L = bring(m, lady(m), 310, 75), a = m.get('A')!; a.torch = true; hold(m, 'A', 0, 3, E); assert.ok(L.angry); for (let i = 0; i < 60 * LADY_RULE.rush && L.here; i++) hold(m, 'A', 0, 1 / 30, E); assert.equal(a.st.down, 1); assert.equal(events(out, 'scare', 'A').at(-1)!.d.by, LADY); assert.ok(!L.here);
  const n = begun(), Q = lady(n.m), b = n.m.get('A')!; mount(n.m, 'A'); b.torch = false; assert.ok(Q.appear(b)); Object.assign(b.st, { x: 300, z: 0, yaw: E, vx: 0, vz: 0 }); Q.body.place(309, 4); hold(n.m, 'A', BTN.fwd, 0.6, E); let t = 0; while (!Q.angry && t++ < 90) { b.st.x = 303; hold(n.m, 'A', BTN.fwd, 1 / 30, E); } assert.ok(Q.angry);
});
test('the figure stands still while somebody looks and comes closer when nobody does', () => {
  const { m } = begun(), S = bring(m, still(m), 314, 75), a = m.get('A')!; a.torch = true; hold(m, 'A', 0, 4, E); assert.ok(Math.abs(S.st.x - 314) < 0.05, 'watched'); assert.equal(a.st.down, 0); hold(m, 'A', 0, 1.3, -E); const x = S.st.x; assert.ok(x < 312, 'it moved to ' + x); hold(m, 'A', 0, 1, E); assert.ok(Math.abs(S.st.x - x) < 0.05, 'and stopped: ' + x + ' to ' + S.st.x); hold(m, 'A', 0, 6, -E); assert.equal(a.st.down, 1);
});
test('a camera flash drives either of them away', () => { for (const pick of [lady, still]) { const { m, out } = begun(), O = bring(m, pick(m), 307, 75); hold(m, 'A', 0, 0.2, E); m.action('A', { a: 'flash' }); assert.ok(!O.here); assert.ok(events(out, 'flash', 'A')[0].d.hit); assert.equal(events(out, 'poof', 'A').length, 1); } });
test('they come by themselves, and in a calm night one at a time', () => { const { m } = begun({ level: 'easy' }); let seen = 0, both = 0; for (const o of m.others) o.next = m.t + 1; for (let i = 0; i < 40 && !m.over; i++) { run(m, 1); for (const f of m.friends) { f.st.down = 0; f.safeUntil = m.t + 5; } const n = m.others.filter(o => o.here).length; seen = Math.max(seen, n); if (n > 1 && m.haunt.anger < 0.7) both++; } assert.ok(seen > 0); assert.equal(both, 0); });

test('whoever sits behind goes where the rider goes, and gets off with them', () => {
  const { m, out } = begun(), a = m.get('A')!, b = m.get('B')!, k = m.bikes[2]; mount(m, 'A', 2); put(m, 'B', k.x + 1, k.z, -E); hold(m, 'B', 0, 0.1, -E); assert.match(m.snapshotFor(b).prompt ?? '', /Sit behind A/); press(m, 'B', -E); assert.equal(events(out, 'bike', 'C').at(-1)!.d.back, 'B');
  Object.assign(a.st, { x: 300, z: -3, yaw: E }); hold(m, 'A', BTN.fwd, 3, E); assert.ok(a.st.x > 315); assert.equal(b.st.x, a.st.x); assert.equal(m.snapshotFor(b).self.anim, ANIM.pillion); assert.equal(m.snapshotFor(a).ents.find(e => e.id === 'B')!.on, 'A');
  press(m, 'B'); assert.ok(b.st.back, 'not at full speed'); m.knock(b); assert.equal(b.st.bike, -1); assert.equal(a.st.bike, 2); assert.equal(k.back, '');
  Object.assign(a.st, { vx: 0, vz: 0 }); b.st.down = 0; put(m, 'B', a.st.x + 1, a.st.z, -E); press(m, 'B', -E); assert.ok(b.st.back); m.knock(a); assert.equal(b.st.bike, -1); assert.equal(b.st.back, false); assert.equal(k.by + k.back, '');
});
test('Elrich rides behind whoever leads him, and nobody takes his seat', () => {
  const { m } = begun(), a = m.get('A')!, k = m.bikes[2], L = m.lost; put(m, 'A', k.x - 1, k.z, E); lure(m, k.x - 2, k.z); assert.ok(L.reachable(a)); press(m, 'A'); assert.equal(L.leader, a); press(m, 'A'); assert.equal(a.st.bike, 2); put(m, 'B', k.x + 1, k.z, -E); press(m, 'B', -E); assert.equal(m.get('B')!.st.bike, -1, 'kept for him'); put(m, 'B', 100, 75);
  hold(m, 'A', 0, 2, E); assert.equal(L.on, 2); Object.assign(a.st, { x: 300, z: -3, yaw: E }); hold(m, 'A', BTN.fwd | BTN.sprint, 6, E); assert.ok(a.st.x > 350); assert.ok(Math.hypot(L.st.x - a.st.x, L.st.z - a.st.z) < 0.6); assert.equal(m.snapshotFor(a).ents.find(e => e.id.startsWith('elrich'))!.on, 'A');
  hold(m, 'A', BTN.back, 1.5, E); hold(m, 'A', 0, 1, E); press(m, 'A'); hold(m, 'A', 0, 0.2, E); assert.equal(a.st.bike, -1); assert.equal(L.on, -1); assert.equal(L.leader, a, 'still by the hand'); assert.equal(m.bikes[2].back, '');
});
