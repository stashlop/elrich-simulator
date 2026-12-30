import test from 'node:test'; import assert from 'node:assert/strict';
import { LocationTracker } from '../../server/src/location/LocationTracker';
import { BTN, CCTV, FRIEND_RIDE, HEAD_START } from '../../shared/constants'; import { ANOMALY, ELRICH, LADY, STILL, TWIN, type Snapshot } from '../../shared/types';
import { apart, begun, events, hold, lure, make, press, put, run } from './kit';

test('tracker never shares anything fresher than the delay', () => { const t = new LocationTracker(90, () => 'x'); for (let i = 0; i <= 400; i++) t.record(i, i, 0, 0); const s = t.share(400)!; assert.ok(400 - s.at >= 90); assert.equal(s.x, s.at); for (const c of t.clues(s).trail!) assert.ok(c.at < s.at); });
test('CCTV never reports a passing newer than the location delay', () => { const t = new LocationTracker(90, () => 'x'); for (let i = 0; i <= 300; i++) t.record(i, i, 0, 0); const h = t.passed(300, 200, 0, 45)!; assert.ok(300 - h.at >= 90); assert.equal(h.at, 210); assert.ok(h.dx > 0); assert.equal(t.passed(300, 150, 200, 45), null); });
test('nobody is told where Elrich or anything else is without seeing them', () => {
  const { m, out } = make(); run(m, HEAD_START + 1); out.length = 0; for (let i = 0; i < 100 * 30; i++) { apart(m); m.haunt.next = 1e9; for (const q of m.others) q.next = 1e9; m.tick(); } let locs = 0;
  for (const o of out) { if (o.ev === 'snap') assert.ok(!(o.d as Snapshot).ents.some(q => q.id === ELRICH || q.id === ELRICH + TWIN || q.id === ANOMALY || q.id === LADY || q.id === STILL)); if (o.ev === 'ev' && o.d.k === 'location') { locs++; assert.ok(o.d.loc.at <= m.t - 30); } } assert.ok(locs >= 4, 'locations ' + locs);
  assert.ok(!out.some(o => /"hidden":\d+,.*"elrich"/.test(JSON.stringify(o.d))));
});
test('in whole matches every sighting has a clear line behind it', () => {
  for (const level of ['easy', 'hard'] as const) {
    const { m } = make({ bots: true, level }), past: { t: number; f: Map<string, number[]>; e: number[]; h: number[]; o: Map<string, number[]> }[] = []; let n = 0, blind = 0; const P = (s: { x: number; y: number; z: number }) => [s.x, s.y, s.z];
    while (!m.over && m.t < 500) {
      m.tick(); past.push({ t: m.t, f: new Map(m.friends.map(f => [f.id, P(f.st)])), e: P(m.lost.st), h: P(m.haunt.st), o: new Map(m.others.map(o => [o.id, P(o.st)])) }); if (past.length > 18) past.shift(); if (Math.round(m.t * 30) % 5) continue;
      for (const f of m.friends) for (const e of m.snapshotFor(f).ents) { if (m.friends.some(q => q.id === e.id)) continue; n++; const eyes = f.st.down === 2 ? (f as unknown as { of: string }).of : f.id; /* whoever was taken sees what the friend in front of them sees */ const lost = Math.hypot(e.x - m.lost.st.x, e.z - m.lost.st.z) < 0.02, clear = past.some((q, i) => [q, past[i - 1] ?? q].some(before => { /* the server looks before the others take their step of this tick */ const a = q.f.get(eyes)!, b = before.o.get(e.id) ?? (lost ? before.e : before.h); return [0.7, 1.2, 1.4, 1.5, 1.68].some(y => [0.5, 1.6].some(w => m.world.raycast(a[0], a[1] + w, a[2], b[0], b[1] + y, b[2]) >= 1)); })); if (!clear) blind++; }
    } assert.ok(n > 20, 'too few sightings: ' + n); assert.equal(blind, 0, `${blind} of ${n} without a clear line`);
  }
});
test('the search team stands still until the search starts', () => { const { m } = make(), z = m.get('A')!.st.z; hold(m, 'A', BTN.fwd, 1); assert.equal(m.get('A')!.st.z, z); });
test('speed hacking by flooding inputs does not work', () => { const { m } = begun(); put(m, 'A', 200, 75); let q = 1e6; m.get('A')!.ack = 0; m.get('A')!.inputs = []; for (let i = 0; i < 60; i++) { m.input('A', Array.from({ length: 10 }, () => ({ seq: ++q, b: BTN.fwd | BTN.sprint, yaw: 1.5708 }))); m.tick(); } assert.ok(m.get('A')!.st.x - 200 < 7.4 * 2.6, 'moved ' + (m.get('A')!.st.x - 200)); });
test('searching his hiding place finds Elrich, and the expert is faster', () => {
  const secs = (id: string) => { const { m, out } = begun(), h = m.world.hides[m.lost.st.hidden]; put(m, id, h.ox, h.oz); assert.match(m.prompt(m.get(id)!)!, /HOLD E {2}Search/); let t = 0; while (!m.lost.found && t < 6) { hold(m, id, BTN.interact, 0.1); t += 0.1; } assert.ok(m.lost.found); assert.equal(m.lost.leader?.id, id); assert.equal(events(out, 'found').length, 4); return t; };
  const a = secs('A'), c = secs('C'); assert.ok(c < 1.6 && a > 2.7 && a < 3.4, `${a.toFixed(1)} s and ${c.toFixed(1)} s`);
});
test('Elrich follows whoever has his hand, and the bell at the door ends it well', () => {
  const { m, out } = begun(); lure(m, 300, 75); put(m, 'A', 301, 75); press(m, 'A'); assert.ok(m.lost.found); assert.ok(m.snapshotFor(m.get('A')!).escort); hold(m, 'A', BTN.fwd, 5, Math.PI / 2); const s = m.get('A')!.st; assert.ok(s.x > 310); assert.ok(Math.hypot(m.lost.st.x - s.x, m.lost.st.z - s.z) < 6, 'he keeps up');
  const d = m.dest; put(m, 'A', d.doorX, d.doorZ); press(m, 'A'); assert.ok(!m.over, 'not without him'); m.lost.body.place(d.doorX + 2, d.doorZ); put(m, 'A', d.doorX, d.doorZ); press(m, 'A'); assert.ok(!m.over, 'the others are still out there'); assert.match(m.snapshotFor(m.get('A')!).prompt ?? '', /Wait here for B, C and D/); assert.match(events(out, 'toast', 'B').at(-1)!.d.text, /B, C and D are/);
  put(m, 'B', d.doorX + 1, d.doorZ); put(m, 'C', d.doorX - 1, d.doorZ); put(m, 'D', d.doorX + 2, d.doorZ); m.knock(m.get('D')!); press(m, 'A'); assert.ok(!m.over, 'D is on the ground'); m.get('D')!.st.down = 0; m.lost.body.place(d.doorX + 2, d.doorZ);
  press(m, 'A'); assert.equal(m.result?.winner, 'friends'); assert.equal(m.result!.alive.length, 4); assert.equal(out.filter(o => o.ev === 'result').length, 4);
});
test('left alone he runs off and has to be found again', () => { const { m, out } = begun(); lure(m, 300, 75); put(m, 'A', 301, 75); press(m, 'A'); assert.ok(m.lost.found); m.lost.leader = null; for (let i = 0; i < 16 * 30; i++) { apart(m); m.haunt.next = 1e9; m.tick(); } assert.equal(m.lost.found, false); assert.equal(events(out, 'ran').length, 4); assert.equal(m.stats.ran, 1); });
test('wherever he runs off, he always gets into a hiding place again', () => {
  for (const [k, [x, z]] of [[145.3, -96.3], [818.8, 83.8], [1024.3, 131.8], [536.8, 7.3], [497.8, -34.8], [700.3, -105.3], [890.8, -45.3], [586.3, -55.8]].entries()) { const { m } = begun({ destination: k % 3 }); lure(m, x, z); m.lost.found = true; m.lost.leader = null; let t = 0; for (; t < 150 * 30 && (m.lost.found || m.lost.st.hidden < 0); t++) { m.haunt.next = 1e9; if (t % 60 === 0) apart(m); m.tick(); } assert.ok(t < 150 * 30, `still outside after leaving ${x}, ${z}`); }
});
test('the watchman lets nobody in without Elrich', () => { const { m } = begun(), d = m.dest; put(m, 'A', d.doorX + 1, d.doorZ); run(m, 4); const s = m.get('A')!.st; assert.ok(Math.hypot(s.x - d.doorX, s.z - d.doorZ) > 20); });
test('at midnight a torch shows Elrich further away than bare eyes', () => { const see = (torch: boolean, gap: number) => { const { m } = begun(); m.get('A')!.torch = torch; for (let i = 0; i < 9; i++) { lure(m, 300, 75); put(m, 'A', 300 - gap, 75, Math.PI / 2); m.input('A', []); m.tick(); } return m.snapshotFor(m.get('A')!).ents.some(e => e.id.startsWith(ELRICH)); }; assert.ok(see(true, 38)); assert.ok(!see(false, 38)); assert.ok(see(false, 14)); });
test('a CCTV check tells the team an old passing and nothing about now', () => {
  const { m, out } = begun(), c = m.world.cctv[1], said = () => events(out, 'toast').filter(o => /^CCTV/.test(o.d.title ?? '')).map(o => o.d.text as string); put(m, 'A', c.x, c.z + 1.5); press(m, 'A'); assert.equal(said().length, 4); assert.match(said()[0], /empty street/i);
  put(m, 'A', c.x, c.z + 1.5); out.length = 0; press(m, 'A'); assert.equal(said().length, 0, 'the camera has a pause'); lure(m, c.x + 4, c.z + 9); for (let i = 0; i < 90; i++) { m.tick(); lure(m, c.x + 4, c.z + 9); }
  const home = m.world.hides.find(h => h.x > 900)!; m.lost.st.hidden = home.id; m.lost.body.place(home.x, home.z); for (let i = 0; i < (m.tracker.delay + CCTV.pause) * 30; i++) { apart(m); m.tick(); } put(m, 'A', c.x, c.z + 1.5); out.length = 0; press(m, 'A'); const s = said()[0]; assert.match(s, /Elrich passed here (\d+) seconds ago/); assert.ok(+/here (\d+)/.exec(s)![1] >= m.tracker.delay); assert.ok(events(out, 'mark').some(o => o.d.kind === 'cam' && o.d.x === c.x));
});
test('an auto takes somebody across town now and then', () => { const { m } = begun(), a = m.world.autos.find(q => q.x > 300 && !m.world.hides.some(h => Math.hypot(h.ox - q.x, h.oz - q.z) < 5) && !m.world.stalls.some(h => Math.hypot(h.x - q.x, h.z - q.z) < 6))!; put(m, 'A', a.x, a.z); press(m, 'A'); const p = m.get('A')!; assert.ok(p.st.ride > 0); hold(m, 'A', 0, FRIEND_RIDE.secs + 1); assert.ok(p.st.ride <= 0); put(m, 'A', a.x, a.z); press(m, 'A'); assert.ok(p.st.ride <= 0, 'the driver needs a pause'); });
test('routes are revealed only by the result', () => {
  const { m, out } = begun(); run(m, 20); assert.ok(!out.some(o => JSON.stringify(o.d).includes('"paths"'))); m.finish('anomaly', 'test'); const r = m.result!, n = Object.values(r.paths).map(p => p.length); assert.equal(n.length, 5); assert.equal(new Set(n).size, 1, 'same length for everyone'); assert.ok(n[0] >= HEAD_START); assert.ok(r.paths.elrich.every(Number.isInteger)); assert.equal(new Set(r.awards.map(a => a.name)).size, r.awards.length, 'one title each');
});
test('running out of time is lost, and an empty room ends the match', () => { const { m } = begun({ minutes: 10 }); m.t = HEAD_START + 600; m.tick(); assert.equal(m.result?.winner, 'anomaly'); const q = begun().m; for (const f of q.friends) q.setConnected(f.id, false); run(q, 62); assert.equal(q.result?.winner, 'none'); });

test('the door does not wait for the taken or the disconnected', () => { const { m } = begun(), d = m.dest; lure(m, 300, 75); put(m, 'A', 301, 75); press(m, 'A'); m.lost.body.place(d.doorX + 2, d.doorZ); put(m, 'A', d.doorX, d.doorZ); m.get('B')!.st.down = 2; m.setConnected('C', false); assert.deepEqual(m.waiting().map(f => f.id), ['D']); put(m, 'D', d.doorX + 1, d.doorZ); press(m, 'A'); assert.equal(m.result?.winner, 'friends'); });
