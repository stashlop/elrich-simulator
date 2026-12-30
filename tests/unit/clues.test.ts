import test from 'node:test'; import assert from 'node:assert/strict';
import { BELL, BTN, CLUE, CLUES, DELAYS, DT, HEAD_START, MOVE, RINGS, SPEED } from '../../shared/constants';
import { stepPlayer, type MoveState } from '../../shared/physics'; import { World } from '../../shared/world'; import { NavGrid } from '../../shared/nav';
import { RoomManager } from '../../server/src/rooms/RoomManager'; import type { Match } from '../../server/src/gameplay/Match';
import { begun, events, hold, lure, make, press, put, run } from './kit';

const W = new World(), body = (): MoveState => ({ x: 100, y: 0, z: -75, vx: 0, vy: 0, vz: 0, yaw: Math.PI / 2, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: false, hidden: -1, ride: 0 });
const go = (b: number, secs: number, s = body()) => { let most = 0; for (let i = 0; i < Math.round(secs / DT); i++) { const x = s.vx, z = s.vz; stepPlayer(s, b, Math.PI / 2, DT, W, 'tracker', 0, false); most = Math.max(most, Math.hypot(s.vx - x, s.vz - z) / DT); } return { s, v: Math.hypot(s.vx, s.vz), most }; };

test('a body takes a moment to get going and to stop, but answers at once', () => {
  const one = go(BTN.fwd, DT); assert.ok(one.v > 0.7, 'moves with the first tick: ' + one.v); const run = go(BTN.fwd | BTN.sprint, 0.25); assert.ok(run.v > SPEED.friendJog && run.v < SPEED.friendSprint * 0.97, 'after a quarter of a second: ' + run.v); const full = go(BTN.fwd | BTN.sprint, 1); assert.ok(full.v > SPEED.friendSprint * 0.98); assert.ok(full.most <= MOVE.gain * 1.001, 'gains ' + full.most);
  const x = full.s.x, stop = go(0, 0.6, full.s); assert.ok(stop.v < 0.15 && stop.s.x - x > 0.4 && stop.s.x - x < 1.2, `slides ${(stop.s.x - x).toFixed(2)} m`); assert.ok(stop.most <= MOVE.stop * 1.001);
});
test('nobody sprints backwards', () => {
  const back = go(BTN.back | BTN.sprint, 1.5), walk = go(BTN.back, 1.5), ahead = go(BTN.fwd, 1.5); assert.ok(Math.abs(back.v - walk.v) < 0.01); assert.ok(Math.abs(walk.v / ahead.v - MOVE.back) < 0.02); assert.ok(back.s.stamina === 100, 'and it costs no breath'); assert.ok(go(BTN.fwd | BTN.left | BTN.sprint, 0.5).v > SPEED.friendSprint * 0.9, 'diagonally ahead still counts as ahead');
});

test('temples stand all along the way, each with room in front and on nobody\'s path', () => {
  const nav = new NavGrid(W), D = nav.field(60, 0); assert.ok(W.shrines.length >= 10); for (const s of W.shrines) { const x = s.x + Math.cos(s.r) * 1.9, z = s.z - Math.sin(s.r) * 1.9; assert.ok(nav.distAt(D, x, z) < 1e8, `nobody gets to number ${s.id}`); assert.ok(!W.shrines.some(o => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 60)); } for (const x of [100, 400, 700, 1000, 1200]) assert.ok(W.shrines.some(s => Math.abs(s.x - x) < 130), 'none near x ' + x);
});
const before = (m: Match, id: string, k: number) => { const s = m.world.shrines[k]; put(m, id, s.x + Math.cos(s.r) * 1.75, s.z - Math.sin(s.r) * 1.75); return s; };
test('the temple bell drives everything off, but not twice in a row, and it is loud', () => {
  const { m, out } = begun(), s = before(m, 'A', 2), a = m.get('A')!; assert.equal(m.snapshotFor(a).prompt, 'E  Ring the temple bell'); m.haunt.appear('stalk', a); m.haunt.body.place(s.x + 25, 0); out.length = 0; press(m, 'A'); assert.equal(m.haunt.mode, 'gone'); assert.ok(a.noise > 2); assert.equal(m.stats.bells, 1); assert.equal(events(out, 'sfx').filter(e => e.d.s === 'temple').length, 4, 'everybody hears it'); assert.equal(events(out, 'toast', 'B')[0].d.tone, 'good');
  m.haunt.appear('stalk', a); m.haunt.body.place(s.x + 25, 0); hold(m, 'A', 0, 0.5); assert.notEqual(m.snapshotFor(a).prompt, 'E  Ring the temple bell'); press(m, 'A'); assert.notEqual(m.haunt.mode, 'gone', 'the bell needs its pause'); m.haunt.leave(); m.haunt.next = 1e9; run(m, 2); m.bells.set(s.id, m.t); m.tick(); before(m, 'A', 2); assert.equal(m.snapshotFor(a).prompt, 'E  Ring the temple bell');
  const far = begun(), t = before(far.m, 'A', 2); far.m.haunt.appear('stalk', far.m.get('A')!); far.m.haunt.body.place(t.x + BELL.range + 20, 0); press(far.m, 'A'); assert.notEqual(far.m.haunt.mode, 'gone', 'too far away to hear it');
});

test('what he loses can be found only once it is as old as dad\'s locations, and only from close by', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const { m, out } = begun({ difficulty }), at = m.t; m.clues.list.length = 0; m.clues.drop(300, 75, 0); put(m, 'A', 310, 75); put(m, 'C', 300 + CLUE.see + 8, 75); put(m, 'B', 300 + CLUE.see + 8, 75); run(m, DELAYS[difficulty] - 2); assert.equal(events(out, 'clue').length, 0, 'told too early'); run(m, 4); assert.equal(events(out, 'clue', 'A').length, 1); assert.equal(events(out, 'clue', 'B').length, 1, 'the tracker sees further'); assert.equal(events(out, 'clue', 'C').length, 0); assert.ok(m.t - at > DELAYS[difficulty]);
    assert.ok(!/Pick up/.test(m.snapshotFor(m.get('A')!).prompt ?? '')); put(m, 'A', 300.5, 75); m.tick(); assert.equal(m.snapshotFor(m.get('A')!).prompt, `E  Pick up ${CLUES[m.clues.list[0].kind][0]}`); out.length = 0; press(m, 'A'); assert.equal(m.stats.clues, 1); const mark = events(out, 'mark', 'D')[0].d, h = m.world.hides[0]; assert.equal(mark.kind, 'clue'); assert.ok(Math.hypot(mark.x - h.ox, mark.z - h.oz) < 1, 'the newest one says where he went'); assert.equal(events(out, 'clue', 'C')[0].d.kind, -1, 'gone for everybody'); press(m, 'A'); assert.equal(m.stats.clues, 1);
  }
});
test('through a whole night no clue is told before its time, and somebody who comes back is told again', () => {
  const { m, out } = make({ difficulty: 'normal' }); m.haunt.next = 1e9; for (const o of m.others) o.next = 1e9; assert.equal(m.clues.list.length, 3, 'three on the way he came'); let n = 0, seen = 0; const way: { x: number; z: number }[] = []; for (; n < 260 * 30 && !m.over; n++) { if (n % 30 === 0) { way.push({ ...m.lost.at }); /* two walk beside him, two follow a hundred seconds behind */ for (const [i, id] of ['A', 'B', 'C', 'D'].entries()) { const e = way[Math.max(0, way.length - 1 - (i > 1 ? 100 : 0))]; put(m, id, e.x + 24 + i, e.z); } } m.tick(); for (const c of events(out, 'clue')) { seen++; assert.ok(m.t - m.clues.list[c.d.i].at >= m.tracker.delay - 0.01); } out.length = 0; } assert.ok(m.clues.list.length > 3, 'he goes on losing things'); assert.ok(seen > 0);
  const q = begun(); q.m.clues.drop(300, 75, 0, q.m.t - 500); put(q.m, 'A', 305, 75); run(q.m, 1); assert.equal(events(q.out, 'clue', 'A').length, 1); q.m.setConnected('A', false); q.m.setConnected('A', true); q.out.length = 0; run(q.m, 1); assert.equal(events(q.out, 'clue', 'A').length, 1);
});
test('his phone rings for those who are close, and never once he is found', () => {
  const { m, out } = begun(), p = m.lost.at; put(m, 'A', p.x + 20, p.z); put(m, 'B', p.x + RINGS.range + 15, p.z); m.clues.ring(); const e = events(out, 'sfx', 'A').filter(q => q.d.s === 'phone'); assert.equal(e.length, 1); assert.ok(Math.hypot(e[0].d.x - p.x, e[0].d.z - p.z) < 6); assert.equal(events(out, 'sfx', 'B').filter(q => q.d.s === 'phone').length, 0); assert.equal(events(out, 'toast', 'A').filter(q => q.d.title === 'A PHONE IS RINGING').length, 1);
  lure(m, 500, 75); put(m, 'C', 501, 75); press(m, 'C'); assert.ok(m.lost.found); out.length = 0; run(m, RINGS.pause[1] + 5); assert.equal(events(out, 'sfx').filter(q => q.d.s === 'phone').length, 0);
});

test('the opening ends early once everybody has seen enough of it', () => {
  const { m, out } = make({ seats: 3 }); run(m, 3); m.action('A', { a: 'skip' }); m.action('A', { a: 'skip' }); run(m, 0.5); assert.ok(m.t < 5); assert.deepEqual(events(out, 'skip', 'B').map(e => [e.d.n, e.d.of]), [[1, 3]]); m.action('B', { a: 'skip' }); assert.ok(m.t < 5); m.setConnected('C', false); assert.ok(m.t > HEAD_START - 1.5 && m.t < HEAD_START, 'nobody waits for somebody who is not there'); run(m, 1.5); assert.ok(!m.get('A')!.st.frozen); assert.equal(events(out, 'phase', 'A').filter(e => e.d.p === 'go').length, 1);
  const t = m.t; m.action('A', { a: 'skip' }); assert.equal(m.t, t); const solo = make({ seats: 1 }); run(solo.m, 2); solo.m.action('A', { a: 'skip' }); assert.ok(solo.m.t > HEAD_START - 1.5);
});
test('a hiccup of the connection does not undo half a rescue', () => {
  const { m } = begun(), a = m.get('A')!; put(m, 'A', 300, 75); m.knock(a); put(m, 'B', 301, 75); hold(m, 'B', BTN.interact, 2.5); const p = a.help; assert.ok(p > 0.5); run(m, 0.9); assert.ok(a.help > p - 0.05, `fell from ${p} to ${a.help}`); hold(m, 'B', BTN.interact, 2.4); assert.equal(a.st.down, 0);
  put(m, 'A', 300, 75); a.safeUntil = 0; m.knock(a); hold(m, 'B', BTN.interact, 2.5); run(m, 3); assert.equal(a.help, 0, 'somebody who is gone for good does not help for ever');
});
test('whoever joins while the host is away can start the match', () => {
  const rooms = new RoomManager(() => {}), r = rooms.create(), who = (id: string) => ({ id, name: id, look: {} as never, token: 'token-' + id }); r.add(who('a')); r.disconnect('a'); r.add(who('b')); assert.deepEqual(r.humans.filter(q => q.host).map(q => q.id), ['b']);
});
test('a bot that leads Elrich waits for the others, those on the ground too', () => {
  const { m } = begun({ bots: true }); for (const f of m.friends) f.torch = true; put(m, 'A', 501, 0); put(m, 'B', 503, 1); put(m, 'C', 502, 2); put(m, 'D', 440, 0); lure(m, 500, 0); m.lost.take(m.get('A')!); const x = m.get('A')!.st.x; for (let i = 0; i < 90; i++) { put(m, 'D', 440, 0); m.tick(); } assert.ok(Math.abs(m.get('A')!.st.x - x) < 4, 'walked off by ' + (m.get('A')!.st.x - x)); put(m, 'D', 498, -1); run(m, 4); assert.ok(m.get('A')!.st.x - x > 8, 'and goes on when they are there'); m.knock(m.get('D')!); const d = m.get('D')!; run(m, 14); assert.equal(d.st.down, 0, 'they go back for a friend');
});
test('on Easy there is something to photograph as well', () => {
  let masks = 0; for (let i = 0; i < 12; i++) { const { m } = begun({ level: 'easy' }); m.t = 420; const a = m.get('A')!; put(m, 'A', 300, 75); for (let k = 0; k < 6; k++) { m.haunt.appear(undefined, a); if (m.haunt.mode === 'mimic') { masks++; break; } m.haunt.leave(); } } assert.ok(masks >= 9, masks + ' of 12 nights'); const { m } = begun(); assert.ok(m.wanted('lady') && m.wanted('still') && m.wanted('mimic')); m.film.got = 63; assert.ok(!m.wanted('lady'));
});
