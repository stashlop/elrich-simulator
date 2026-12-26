import test from 'node:test'; import assert from 'node:assert/strict';
import { Match } from '../../server/src/gameplay/Match'; import { LocationTracker } from '../../server/src/location/LocationTracker';
import { BANK, BTN, CCTV, FRIEND_RIDE, HEAD_START, SWAP, type RoleId } from '../../shared/constants'; import type { GameEvent, LobbyPlayer, Snapshot } from '../../shared/types';

const lp = (id: string, role: RoleId): LobbyPlayer => ({ id, name: id, role, ready: true, host: false, connected: true, bot: false, look: {} as never });
function make() { const out: { id: string; ev: string; d: any }[] = []; const m = new Match([lp('E', 'elrich'), lp('A', 'runner'), lp('B', 'tracker'), lp('C', 'expert')], { difficulty: 'normal', time: 'evening', minutes: 15, destination: 0, bots: false }, (id, ev, d) => out.push({ id, ev, d: structuredClone(d) }), () => {}); return { m, out }; }
const run = (m: Match, s: number) => { for (let i = 0; i < s * 30 && !m.over; i++) m.tick(); };
const put = (m: Match, id: string, x: number, z: number) => { const s = m.get(id)!.st; s.x = x; s.z = z; s.y = 0; s.vx = s.vz = 0; };
let seq = 1; const press = (m: Match, id: string) => { m.input(id, [{ seq: seq++, b: 0, yaw: 0 }, { seq: seq++, b: BTN.interact, yaw: 0 }]); m.tick(); };
/** Friends far from everything, so nobody sees anybody. */
const apart = (m: Match) => { put(m, 'A', 100, -75); put(m, 'B', 100, 75); put(m, 'C', 110, 75); };

test('CCTV never reports a passing newer than the location delay', () => {
  const t = new LocationTracker(90, () => 'x'); for (let i = 0; i <= 300; i++) t.record(i, i, 0, 0);
  assert.equal(t.passed(300, 280, 0, 20), null, 'he is there right now: must stay secret'); const h = t.passed(300, 200, 0, 45)!; assert.ok(300 - h.at >= 90); assert.equal(h.at, 210); assert.ok(h.dx > 0); assert.equal(t.passed(300, 150, 200, 45), null);
});
test('a CCTV check tells the friends an old passing and nothing about now', () => {
  const { m, out } = make(); run(m, HEAD_START + 1); apart(m); const c = m.world.cctv[1]; put(m, 'E', c.x + 4, c.z + 9); run(m, 3); put(m, 'E', 1000, 75); put(m, 'A', c.x, c.z + 1.5); out.length = 0; press(m, 'A');
  const said = () => out.filter(o => o.ev === 'ev' && o.d.k === 'toast' && /^CCTV/.test(o.d.title ?? '')); assert.equal(said().length, 3); assert.match(said()[0].d.text, /Nobody like Elrich/); assert.ok(!said().some(o => o.id === 'E'));
  put(m, 'A', c.x, c.z + 1.5); out.length = 0; press(m, 'A'); assert.equal(said().length, 0, 'camera has a pause'); run(m, m.tracker.delay + CCTV.pause); put(m, 'A', c.x, c.z + 1.5); out.length = 0; press(m, 'A'); const s = said()[0].d.text as string; assert.match(s, /Elrich passed here (\d+) seconds ago/); assert.ok(+/here (\d+)/.exec(s)![1] >= m.tracker.delay);
  assert.ok(out.some(o => o.d.k === 'mark' && o.d.kind === 'cam' && o.d.x === c.x));
});
test('a power bank shows Elrich his friends for a short while, and only him', () => {
  const { m, out } = make(); run(m, HEAD_START + 1); apart(m); m.tick(); assert.ok(m.bank, 'placed after the head start'); const E = () => m.snapshotFor(m.elrich).elrich!; assert.equal(E().radar, undefined); const b = { ...m.bank! }; put(m, 'E', b.x, b.z);
  assert.equal(m.prompt(m.elrich), 'E  Borrow the power bank'); press(m, 'E'); assert.equal(m.bank, null); assert.equal(E().radar!.length, 3); assert.ok(Math.abs(E().radar![0].x - m.get('A')!.st.x) <= 1); run(m, BANK.secs + 0.5); assert.equal(E().radar, undefined);
  for (const o of out) if (o.ev === 'snap' && o.id !== 'E') assert.equal((o.d as Snapshot).elrich, undefined); for (let i = 0; i < BANK.uses + 2; i++) { run(m, BANK.pause + 1); apart(m); if (m.bank) { const q = m.bank as { x: number; z: number }; put(m, 'E', q.x, q.z); press(m, 'E'); } } assert.equal(m.bank, null, 'limited uses');
});
test('a swapped shirt costs money, slows recognition and ends when recognised', () => {
  const secs = (guise: boolean) => { const { m } = make(); run(m, HEAD_START + 1); apart(m); const s = m.world.stalls.find(q => q.x > 250 && Math.abs(q.z) < 100)!; put(m, 'E', s.x + 1, s.z); if (guise) { m.action('E', { a: 'swap' }); assert.equal(m.cash, 50 - SWAP.cost); assert.ok(m.guise > 0); m.action('E', { a: 'swap' }); assert.equal(m.cash, 50 - SWAP.cost, 'one at a time'); }
    let t = 0; for (; t < 20 && m.alert < 100; t += 1 / 30) { put(m, 'E', 300, 75); put(m, 'A', 280, 75); m.input('A', [{ seq: seq++, b: 0, yaw: Math.PI / 2 }]); m.tick(); } assert.equal(m.guise, 0); return t; };
  const plain = secs(false), hid = secs(true); assert.ok(plain < 10, 'seen in ' + plain); assert.ok(hid > plain * 2, `${plain.toFixed(1)} s against ${hid.toFixed(1)} s`);
});
test('swapping needs a person or a stall, money, and not being watched', () => { const { m } = make(); run(m, HEAD_START + 1); apart(m); const s = m.world.stalls.find(q => q.x > 250)!; put(m, 'E', s.x + 1, s.z); m.spottedUntil = m.t + 5; m.action('E', { a: 'swap' }); assert.equal(m.guise, 0); m.spottedUntil = -99; m.cash = 10; m.action('E', { a: 'swap' }); assert.equal(m.guise, 0); m.cash = 50; m.action('A', { a: 'swap' }); assert.equal(m.guise, 0); m.action('E', { a: 'swap' }); assert.ok(m.guise > 0); });
test('friends can take an auto now and then, but cannot grab from inside', () => {
  const { m } = make(); run(m, HEAD_START + 1); apart(m); const a = m.world.autos.find(q => q.x > 300 && !m.world.hides.some(h => Math.hypot(h.ox - q.x, h.oz - q.z) < 5) && !m.world.stalls.some(h => Math.hypot(h.x - q.x, h.z - q.z) < 6))!; put(m, 'A', a.x, a.z); press(m, 'A'); const p = m.get('A')!; assert.ok(p.st.ride > 0);
  put(m, 'E', p.st.x + 1, p.st.z); m.action('A', { a: 'catch' }); assert.equal(m.over, false); put(m, 'E', 900, 75); for (let i = 0; i < (FRIEND_RIDE.secs + 1) * 30; i++) { m.input('A', [{ seq: seq++, b: 0, yaw: 0 }]); m.tick(); } assert.ok(p.st.ride <= 0); put(m, 'A', a.x, a.z); press(m, 'A'); assert.ok(p.st.ride <= 0, 'driver needs a pause');
});
test('routes are revealed only by the result', () => {
  const { m, out } = make(); run(m, HEAD_START + 20); assert.ok(!out.some(o => o.id !== 'E' && JSON.stringify(o.d).includes('"paths"'))); put(m, 'E', m.dest.doorX, m.dest.doorZ); press(m, 'E'); const r = m.result!; assert.equal(r.winner, 'elrich'); const n = Object.values(r.paths).map(p => p.length); assert.equal(new Set(n).size, 1, 'same length for everyone'); assert.ok(n[0] >= HEAD_START); assert.ok(r.paths.elrich.every(Number.isInteger));
  assert.ok(r.awards.length >= 2); assert.equal(new Set(r.awards.map(a => a.name)).size, r.awards.length, 'one title each'); const ev = out.filter(o => o.ev === 'result'); assert.equal(ev.length, 4); void (0 as unknown as GameEvent);
});
