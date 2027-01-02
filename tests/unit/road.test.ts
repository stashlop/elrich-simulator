import assert from 'node:assert/strict'; import { test } from 'node:test';
import { Ambient, type Vehicle } from '../../shared/ambient'; import { DT } from '../../shared/constants'; import { bump, type Hurdle, Road, sizeOf } from '../../shared/road'; import { CROSS, World } from '../../shared/world';
const amb = new Ambient(new World());
/** How far somebody is from the metal: below 0 they stand in the car. */
const room = (c: Vehicle, p: { x: number; z: number }) => { const [hl, hw] = sizeOf(c.kind), dx = p.x - c.x, dz = p.z - c.z, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); return Math.max(Math.abs(dx * fx + dz * fz) - hl, Math.abs(dx * fz - dz * fx) - hw); };
const drive = (who: (t: number) => Hurdle[], secs: number, each: (r: Road, t: number) => void, from = 30) => { const r = new Road(amb); for (let t = from; t < from + secs; t += DT) { r.step(t, DT, who(t)); each(r, t); } return r; };

test('cars drive around people who stand on the road, and never through them', () => {
  let passed = 0, least = 9; for (const [x, z] of [[300, -3.1], [300, -6.2], [500, 4.65], [820, 6.4], [165, -60], [355, 90], [700, -1.5], [CROSS[5] + 2, 40]]) { const near = new Set<number>(); drive(() => [{ x, z, r: 0.4 }], 240, r => { for (const c of r.list) { const q = room(c, { x, z }); least = Math.min(least, q); if (q < 4) near.add(c.id); } }); passed += near.size; }
  assert.ok(passed > 12, `${passed} cars came past`); assert.ok(least > 0.3, `one of them came within ${least.toFixed(2)} m`);
});
test('they come back to their lane and catch up, and with nobody near they keep to their plan to the centimetre', () => {
  let last = 0; const r = drive(t => t < 130 ? [{ x: 300, z: -3.1, r: 0.4 }] : [{ x: 300, z: -30, r: 0.4 }], 200, (_, t) => { last = t; }); assert.equal(r.off.size, 0); assert.deepEqual(r.list, amb.vehiclesNear(last, 600, 0, 1e4, true));
  const far = new Road(amb); far.step(50, DT, []); assert.equal(far.off.size, 0); assert.equal(far.near(300, 0), undefined);
});
test('a closed road makes them wait in front of it, and they drive on when it opens', () => {
  const line = [-7.4, -6, -4.6, -3.2, -1.8].map(z => ({ x: 400, z, r: 0.4 })); let least = 9, slow = 99; const r = drive(t => t < 150 ? line : [{ x: 400, z: -30, r: 0.4 }], 260, (q, t) => { for (const c of q.list) { if (t < 150) for (const p of line) least = Math.min(least, room(c, p)); if (c.z < -0.5 && Math.abs(c.z) < 8 && Math.abs(c.x - 395) < 8) slow = Math.min(slow, c.v); } });
  assert.ok(slow < 0.3, `slowest ${slow}`); assert.ok(least > 0.3, `closest ${least}`); assert.ok([...r.off.values()].every(d => d.lag < 900));
});
test('nobody stands inside a car: it stops whoever runs into it, and shoves aside whoever it meets', () => {
  const car = (o: Partial<Vehicle> = {}): Vehicle => ({ x: 0, z: 0, yaw: Math.PI / 2, v: 0, plan: 8, kind: 'car_suv', color: 0, id: 1, ...o });
  for (let a = 0; a < 6.28; a += 0.21) for (const v of [0, 8.2]) { const c = car({ v }), s = { x: Math.sin(a) * 6, y: 0, z: Math.cos(a) * 6, vx: -Math.sin(a) * 6.5, vz: -Math.cos(a) * 6.5 }; let most = 0; for (let i = 0; i < 90; i++) { const X = s.x, Z = s.z; s.x += s.vx * DT; s.z += s.vz * DT; c.x += c.v * DT; bump(s, [c], DT); most = Math.max(most, Math.hypot(s.x - X, s.z - Z)); assert.ok(room(c, s) > 0.28, `inside at angle ${a.toFixed(1)}`); } assert.ok(most < 0.9, `thrown ${most.toFixed(2)} m in one step`); }
  const s = { x: 3, y: 0, z: 0.2, vx: 0, vz: 0 }, c = car({ v: 8.2, x: -3 }); for (let i = 0; i < 60; i++) { c.x += c.v * DT; bump(s, [c], DT); } assert.ok(Math.abs(s.z) > 1.1 && c.x > s.x + 3, 'the car has gone past');
  const up = { x: 0, y: 3, z: 0, vx: 0, vz: 0 }; assert.equal(bump(up, [car()], DT), null);
});

test('people on the pavement walk round stalls, scooters and posts, and turn corners without a jump', () => {
  const o = { x: 0, z: 0, yaw: 0 }, p = { x: 0, z: 0, yaw: 0 }; let inside = 0, all = 0, worst = 0; for (const n of amb.npcs) { if (n.loop < 0) continue; amb.npcAt(n, 0, p); for (let t = 0.25; t < 420; t += 0.25) { amb.npcAt(n, t, o); all++; const d = Math.hypot(o.x - p.x, o.z - p.z); worst = Math.max(worst, d / (n.sp * 0.25)); let m = 9; amb.world.near(o.x, o.z, 0.3, b => { if (b.y0 < 1.7 && b.y1 > 0.3) m = Math.min(m, Math.max(b.x0 - o.x, o.x - b.x1, b.z0 - o.z, o.z - b.z1)); }); if (m < 0.15) inside++; Object.assign(p, o); } }
  assert.ok(worst < 1.45, `somebody moves ${worst.toFixed(2)} times as fast as they walk`); assert.ok(inside === 0, `${inside} of ${all} moments inside something`);
});
