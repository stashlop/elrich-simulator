import test from 'node:test'; import assert from 'node:assert/strict';
import { Ambient, star } from '../../shared/ambient'; import { MAIN_X0, MAIN_X1, World } from '../../shared/world';
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
test('the scooty rider moves smoothly, faces where he goes and stays on the main road', () => {
  let p = star(0), west = false, east = false; for (let t = 0.05; t < 700; t += 0.05) { const q = star(t), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); assert.ok(Math.abs(d - q.v * 0.05) < 0.02, `jump of ${d} m at ${t}`); assert.ok(turn(q.yaw, Math.atan2(dx, dz)) < 0.1, `sideways at ${t}`); assert.ok(q.x > MAIN_X0 && q.x < MAIN_X1 && Math.abs(q.z) < 7.5); west ||= q.x > 1200; east ||= q.x < 90; p = q; } assert.ok(west && east);
});
test('he keeps left like everyone else', () => { for (let t = 0; t < 600; t += 1) { const s = star(t); if (s.x < 90 || s.x > 1230) continue; assert.equal(Math.sign(Math.sin(s.yaw)), s.z < 0 ? 1 : -1); } });
test('there is exactly one of him, by day and at midnight', () => { const a = new Ambient(new World()); for (const night of [false, true]) for (const t of [0, 77, 300]) { const s = star(t), l = a.vehiclesNear(t, s.x, s.z, 60, night).filter(v => v.kind === 'scooter_star'); assert.equal(l.length, 1); assert.deepEqual(l[0], s); } });
