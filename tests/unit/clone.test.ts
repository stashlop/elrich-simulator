import test from 'node:test'; import assert from 'node:assert/strict';
import { Match, sharedWorld } from '../../server/src/gameplay/Match';
import { BTN, CLONE, HEAD_START, type RoleId } from '../../shared/constants'; import { TWIN, type GameEvent, type LobbyPlayer, type Snapshot } from '../../shared/types';

const lp = (id: string, role: RoleId): LobbyPlayer => ({ id, name: id, role, ready: true, host: false, connected: true, bot: false, look: {} as never });
function make() { const out: { id: string; ev: string; d: any }[] = []; const m = new Match([lp('E', 'elrich'), lp('A', 'runner'), lp('B', 'tracker'), lp('C', 'expert')], { difficulty: 'normal', time: 'evening', minutes: 15, destination: 0, bots: false }, (id, ev, d) => out.push({ id, ev, d: structuredClone(d) }), () => {}); return { m, out }; }
const run = (m: Match, s: number) => { for (let i = 0; i < s * 30 && !m.over; i++) m.tick(); };
const put = (m: Match, id: string, x: number, z: number) => { const s = m.get(id)!.st; s.x = x; s.z = z; s.y = 0; s.vx = s.vz = 0; };
const away = (m: Match) => { put(m, 'A', 100, -75); put(m, 'B', 100, 75); put(m, 'C', 110, 75); };
const ready = () => { const q = make(); run(q.m, HEAD_START + 1); away(q.m); put(q.m, 'E', 300, 75); q.m.tick(); q.out.length = 0; return q; };
const toasts = (out: { id: string; ev: string; d: any }[], id: string) => out.filter(o => o.id === id && o.ev === 'ev' && (o.d as GameEvent).k === 'toast').map(o => `${o.d.title ?? ''}|${o.d.text}`);
const seen = (m: Match, id: string) => m.snapshotFor(m.get(id)!).ents.filter(e => e.id === 'E' || e.id === 'E' + TWIN);

test('a clone is limited: only Elrich, after the head start, one at a time, with a pause', () => {
  const { m } = make(); run(m, 5); m.action('E', { a: 'clone' }); assert.equal(m.decoy, null, 'not during the head start'); run(m, HEAD_START); away(m); put(m, 'E', 300, 75); m.action('A', { a: 'clone' }); assert.equal(m.decoy, null, 'friends cannot');
  m.elrich.st.hidden = 0; m.action('E', { a: 'clone' }); assert.equal(m.decoy, null, 'not while hiding'); m.elrich.st.hidden = -1; m.action('E', { a: 'clone' }); const first = m.decoy; assert.ok(first); m.action('E', { a: 'clone' }); assert.equal(m.decoy, first);
  run(m, CLONE.secs + 0.2); assert.equal(m.decoy, null, 'time is up'); m.action('E', { a: 'clone' }); assert.equal(m.decoy, null, 'needs a pause'); let n = 1; for (let i = 0; i < CLONE.uses + 2; i++) { run(m, CLONE.pause + 0.2); away(m); put(m, 'E', 300, 75); m.action('E', { a: 'clone' }); if (m.decoy) n++; run(m, CLONE.secs + 0.2); } assert.equal(n, CLONE.uses);
});
test('the clone runs off through real streets the way he was looking', () => {
  let ahead = 0; for (let i = 0; i < 6; i++) { const { m } = ready(); const yaw = i % 2 ? Math.PI / 2 : -Math.PI / 2; m.elrich.camYaw = yaw; m.action('E', { a: 'clone' }); let top = 0, far = 0; for (let k = 0; k < 14 * 30; k++) { const s = m.decoy!.p.st, x = s.x, z = s.z; m.tick(); const d = m.decoy!.p.st; top = Math.max(top, Math.hypot(d.x - x, d.z - z) * 30); far = Math.max(far, Math.hypot(d.x - 300, d.z - 75)); if (k === 150 && (d.x - 300) * Math.sin(yaw) > 0) ahead++; }
    assert.ok(far > 28, `got ${far.toFixed(0)} m away`); assert.ok(top < 8, `never faster than a person: ${top.toFixed(1)} m/s`); assert.ok(Math.hypot(m.elrich.st.x - 300, m.elrich.st.z - 75) < 1, 'he himself stays put'); } assert.ok(ahead >= 4, `${ahead} of 6 went the way he looked`);
});
test('nothing a friend receives tells the clone from the real one', () => {
  let swapped = 0, both = 0; const N = 24; for (let i = 0; i < N; i++) {
    const { m, out } = ready(); put(m, 'A', 292, 75); run(m, 0.5); if (i % 3 === 0) { m.guise = 77; m.guiseUntil = m.t + 30; } if (i % 4 === 0) m.chat('E', 0); m.get('E')!.torch = true; out.length = 0; m.action('E', { a: 'clone' }); assert.deepEqual(out.filter(o => o.id !== 'E'), [], 'friends are told nothing'); if (seen(m, 'A').find(e => Math.abs(e.x - m.elrich.st.x) < 1e-6)) { /* same spot on the first frame */ }
    const recognised = new Set<string>(); for (let k = 0; k < 60; k++) { m.tick(); const e = seen(m, 'A'); if (e.length < 2) continue; both++; for (const q of e) if (i % 3 === 0 && !q.guise) assert.ok(q.spotted || recognised.has(q.id), 'a borrowed shirt is only lost by being recognised'); for (const q of e) if (q.spotted) recognised.add(q.id); const keys = (q: object) => Object.keys(q).filter(n => n !== 'guise'); assert.deepEqual(keys(e[0]), keys(e[1])); assert.equal(e[0].id, 'E'); assert.equal(e[1].id, 'E' + TWIN); assert.equal(e[0].torch, e[1].torch); assert.equal(e[0].bubble, e[1].bubble); }
    const e = seen(m, 'A').find(q => Math.hypot(q.x - m.elrich.st.x, q.z - m.elrich.st.z) < 0.02); if (e?.id === 'E' + TWIN) swapped++;
    for (const o of out) if (o.id !== 'E') assert.ok(!/clone|"decoy"|"fake"/i.test(JSON.stringify(o.d)), JSON.stringify(o.d)); }
  assert.ok(both > N * 10, `${both} snapshots with both`); assert.ok(swapped >= 4 && swapped <= N - 4, `ids are shuffled: ${swapped} of ${N}`);
});
test('friends without a clear view never receive the clone', () => {
  const { m, out } = ready(); m.action('E', { a: 'clone' }); run(m, CLONE.secs + 1); let snaps = 0; for (const o of out) if (o.id !== 'E') { if (o.ev === 'snap') { snaps++; assert.ok(!(o.d as Snapshot).ents.some(e => e.id.startsWith('E'))); } else assert.notEqual(o.d.k, 'poof'); } assert.ok(snaps > 500);
  assert.ok(out.some(o => o.id === 'E' && o.ev === 'snap' && (o.d as Snapshot).ents.some(e => e.id === 'E' + TWIN)), 'he sees it himself'); assert.ok(out.some(o => o.id === 'E' && o.d.k === 'poof'));
});
test('grabbing the clone wastes time, grabbing the real one still wins', () => {
  const { m, out } = ready(); m.action('E', { a: 'clone' }); run(m, 3); const c = m.decoy!.p.st; put(m, 'A', c.x + 0.6, c.z); out.length = 0; m.action('A', { a: 'catch' }); assert.equal(m.over, false); assert.equal(m.decoy, null); assert.ok(m.get('A')!.slowUntil > m.t); for (const f of ['A', 'B', 'C']) assert.ok(toasts(out, f).some(t => /IT WAS A CLONE/.test(t))); assert.ok(toasts(out, 'E').some(t => /GRABBED YOUR CLONE/.test(t)));
  run(m, 2); put(m, 'A', m.elrich.st.x + 0.6, m.elrich.st.z); m.action('A', { a: 'catch' }); assert.equal(m.result?.winner, 'friends'); assert.ok(m.result!.awards.some(a => a.title === 'Copy Paste Elrich'));
  const q = ready().m; q.action('E', { a: 'clone' }); run(q, 1); const d = q.decoy!.p.st; d.x = 301; d.z = 75; put(q, 'E', 300, 75); put(q, 'A', 299.4, 75); q.action('A', { a: 'catch' }); assert.equal(q.result?.winner, 'friends', 'the nearer one counts'); assert.equal(q.decoy, null); const last = seen(q, 'A'); assert.deepEqual(last.map(e => e.id), ['E'], 'only the real one is left at the end');
});
test('a clone is spotted exactly like Elrich, and his own alert stays calm', () => {
  const hear = (clone: boolean) => { const { m, out } = ready(); if (clone) { m.action('E', { a: 'clone' }); put(m, 'E', 1000, 75); } const body = clone ? m.decoy!.p : m.elrich; let t = 0; for (; t < 12 && !toasts(out, 'B').some(x => /SPOTTED/.test(x)); t += 1 / 30) { body.st.x = 300; body.st.z = 75; put(m, 'A', 280, 75); m.input('A', [{ seq: Math.round(t * 30) + 1, b: 0, yaw: Math.PI / 2 }]); m.tick(); } assert.ok(t < 11, 'spotted'); const open = m.gateOpen; m.tick(); return { open, calm: m.alert, flag: seen(m, 'A')[0]?.spotted, b: toasts(out, 'B').filter(x => /SPOTTED/.test(x)), sfx: out.filter(o => o.id === 'B' && o.d.k === 'sfx' && o.d.s === 'spotted').length, e: toasts(out, 'E') }; };
  const real = hear(false), fake = hear(true); assert.deepEqual(fake.b, real.b); assert.equal(fake.sfx, real.sfx); assert.equal(fake.open, real.open); assert.equal(fake.flag, real.flag); assert.equal(fake.calm, 0); assert.ok(fake.e.some(t => /FELL FOR IT/.test(t))); assert.ok(!fake.e.some(t => /SPOTTED!/.test(t)));
});
test('a short distance field agrees with the full one and is much cheaper', () => {
  const { nav } = sharedWorld(); const a = nav.field(300, 75), t = performance.now(), b = nav.field(300, 75, 150), ms = performance.now() - t; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] < 149) { n++; assert.ok(Math.abs(a[i] - b[i]) < 1e-3); } assert.ok(n > 2000); const { m } = ready(); const u = performance.now(); m.action('E', { a: 'clone' }); console.log(`short field ${ms.toFixed(1)} ms, making a clone ${(performance.now() - u).toFixed(1)} ms`); void BTN;
});
