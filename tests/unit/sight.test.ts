import test from 'node:test';
import assert from 'node:assert/strict';
import { Sight } from '../../client/src/world/Sight';
import { Rng } from '../../shared/rng';
import { World } from '../../shared/world';

const world = new World(), r = new Rng(5);
const street = () => { for (;;) { const x = r.range(8, 1250), z = r.range(-150, 150); let ok = true; world.near(x, z, 0.4, b => { if (b.y1 > 0.5) ok = false; }); if (ok) return { x, z }; } };

test('nothing with a clear line to the eye is ever hidden, and most of the town behind buildings is', () => {
  const s = new Sight(world); let clear = 0, hidden = 0, all = 0;
  for (let i = 0; i < 250; i++) {
    const e = street(), y = r.pick([1.02, 1.64, 3.5]); s.around(e.x, y, e.z);
    for (let k = 0; k < 60; k++) {
      const a = r.range(0, 7), d = r.range(3, 240), x = e.x + Math.sin(a) * d, z = e.z + Math.cos(a) * d, h = r.range(0.3, 24), rad = r.range(0.2, 3), open = s.spot(x, z, rad, 0, h); all++; if (!open) hidden++;
      const px = x + r.range(-rad, rad), pz = z + r.range(-rad, rad), py = r.range(0.1, h); if (world.raycast(e.x, y, e.z, px, py, pz) >= 1) { clear++; assert.ok(open, `hidden though visible: eye ${e.x.toFixed(1)},${y},${e.z.toFixed(1)} target ${px.toFixed(1)},${py.toFixed(1)},${pz.toFixed(1)}`); }
    }
  }
  console.log(`${clear} clear targets all kept, ${Math.round(hidden / all * 100)}% of all targets hidden`); assert.ok(clear > 1000); assert.ok(hidden / all > 0.3);
});
