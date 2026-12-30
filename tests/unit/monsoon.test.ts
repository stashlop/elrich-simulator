import test from 'node:test'; import assert from 'node:assert/strict';
import { BIKE, BTN, DT, RAIN, SPEED } from '../../shared/constants'; import { POOLS, tide, wade } from '../../shared/flood'; import { World } from '../../shared/world'; import { NavGrid } from '../../shared/nav'; import { stepPlayer } from '../../shared/physics';
import { standing } from '../../server/src/gameplay/Body'; import { RoomManager } from '../../server/src/rooms/RoomManager'; import { begun, events, hold, put, run } from './kit';

test('the water rises through the night and never leaves its street', () => { assert.ok(tide(0) < tide(120) && tide(120) < tide(400)); assert.equal(tide(9999), 1); for (const p of POOLS) { assert.ok(wade(p.x, p.z, 0) > 0.2); assert.ok(wade(p.x, p.z, 9999) > 0.7); assert.equal(wade(p.x + p.a * 1.01, p.z, 9999), 0); } });
test('no pool shuts anybody in: there is a dry way round or a short way through', () => { const w = new World(), n = new NavGrid(w, (x, z) => 1 + 1.4 * wade(x, z, 1e9)); for (const d of w.dests) { const f = n.field(d.doorX, d.doorZ); for (const s of [w.spawns.elrich, ...w.spawns.friends]) assert.ok(n.distAt(f, s.x, s.z) < 1e8); } assert.ok(POOLS.length > 20); });
test('deep water slows people and motorbikes, wherever they walk', () => {
  const w = new World(), go = (d: number, bike = false) => { const s = { ...standing(300, 0), bike: bike ? 0 : -1, fuel: BIKE.tank }; for (let i = 0; i < 60; i++) stepPlayer(s, BTN.fwd, 1.57, DT, w, 'tracker', d); return Math.hypot(s.vx, s.vz); };
  assert.ok(Math.abs(go(1) / go(0) - (1 - RAIN.wade)) < 0.05); assert.ok(go(1, true) < go(0, true) * 0.5); assert.ok(go(0.5) < go(0) && go(0.5) > go(1));
});
test('a wet road turns less and brakes later', () => { const w = new World(), stop = (wet: boolean) => { const s = { ...standing(300, 0), bike: 0, fuel: BIKE.tank }; for (let i = 0; i < 90; i++) stepPlayer(s, BTN.fwd, 1.57, DT, w, 'tracker', 0, wet); let n = 0; while (Math.hypot(s.vx, s.vz) > 0.5 && n < 400) { stepPlayer(s, BTN.back, 1.57, DT, w, 'tracker', 0, wet); n++; } return n; }; assert.ok(stop(true) > stop(false) * 1.2, `${stop(true)} ${stop(false)}`); });
test('in the monsoon players wade, and on a dry night the same place is dry', () => {
  const p = POOLS.find(q => Math.abs(q.z) < 9)!, far = (time: 'night' | 'monsoon') => { const { m } = begun({ time }); put(m, 'A', p.x - 3, p.z); hold(m, 'A', BTN.fwd, 1, Math.PI / 2); return m.get('A')!.st.x - p.x + 3; }; const dry = far('night'), wet = far('monsoon'); assert.ok(dry > SPEED.jog * 0.7); assert.ok(wet < dry * 0.85, `${wet} ${dry}`);
});
test('it is dark in the monsoon, too: torches work and can be switched', () => { const { m } = begun({ time: 'monsoon' }), a = m.get('A')!; assert.ok(m.shining(a)); m.action('A', { a: 'torch' }); assert.ok(!m.shining(a)); });
test('lightning comes again and again, shows the street for a moment, and only in the monsoon', () => { const { m, out } = begun({ time: 'monsoon' }); run(m, 90); const b = events(out, 'bolt', 'A').length; assert.ok(b >= 2 && b <= 6, `${b}`); assert.ok(m.shine < m.t + 1); const dry = begun(); run(dry.m, 60); assert.equal(events(dry.out, 'bolt').length, 0); });
test('the host chooses the weather, and nothing but the two there are', () => {
  const rooms = new RoomManager(() => {}), r = rooms.create(); r.add({ id: 'a', name: 'a', look: {} as never, token: 't' }); const set = (s: object) => (r as unknown as { apply(id: string, s: object): void }).apply('a', s); assert.equal(r.settings.time, 'night'); set({ time: 'monsoon' }); assert.equal(r.settings.time, 'monsoon'); set({ time: 'noon' }); assert.equal(r.settings.time, 'monsoon'); set({ level: 'nightmare' }); assert.equal(r.settings.level, 'nightmare');
});
