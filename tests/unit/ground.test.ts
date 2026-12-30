import test from 'node:test'; import assert from 'node:assert/strict';
import { BUS_STAND, RURAL_X, World } from '../../shared/world'; import { groundAt, OPEN, roofed, ROOFS } from '../../client/src/world/ground';

const w = new World(), at = (x: number, z: number) => groundAt(w, x, z, RURAL_X);
test('feet sound like what they walk on', () => {
  assert.equal(at(-14, 30), 'tile'); assert.equal(at(0, 0), 'tile'); assert.equal(at(30, 0), 'hard'); assert.equal(at(200, 2), 'hard'); const park = w.grounds.find(g => g.kind === 'park')!; assert.ok(park); const x = (park.x0 + park.x1) / 2, z = (park.z0 + park.z1) / 2; assert.equal(at(x, z), 'earth');
  const r = w.roads.find(q => q.alongX && q.x1 > RURAL_X + 50)!; assert.equal(at(RURAL_X + 40, r.z0), 'hard', 'the road stays tar in the country'); assert.equal(at(RURAL_X + 40, r.z0 + 60) === 'hard' && !w.grounds.some(g => g.kind === 'paved' && RURAL_X + 40 > g.x0 && RURAL_X + 40 < g.x1), false);
});
test('roofs keep the rain off, on the ear and on the screen', () => {
  for (const [x, z] of [[-14, 0], [0, 0], [9, 0], [BUS_STAND.x, BUS_STAND.z]]) assert.ok(roofed(x, z), `${x},${z}`); for (const [x, z] of [[-27, 0], [30, 0], [BUS_STAND.x, BUS_STAND.z + 3], [300, 2]]) assert.ok(!roofed(x, z), `${x},${z}`);
  assert.equal(OPEN.match(/k\*=/g)!.length, ROOFS.length); assert.ok(!/NaN|undefined/.test(OPEN));
});
