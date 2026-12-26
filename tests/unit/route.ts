import assert from 'node:assert/strict';
import test from 'node:test';
import { BTN, DT } from '../../shared/constants';
import { NavGrid } from '../../shared/nav';
import { stepPlayer, type MoveState } from '../../shared/physics';
import { World } from '../../shared/world';

const world = new World(), nav = new NavGrid(world);
/** Walks like a person holding W towards the next bit of road, pressing jump only when blocked. */
function walk(x: number, y: number, z: number, F: Float32Array, secs: number, lag = 1) {
  const s: MoveState = { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: false, hidden: -1, ride: 0 }; let still = 0, t = 0, i = 0, yaw = 0;
  for (; t < secs; t += DT) { const d = nav.distAt(F, s.x, s.z); if (d < 2.2) return { ok: true, t, s }; if (i++ % lag === 0) { const n = nav.steer(F, s.x, s.z); yaw = Math.atan2(n.x - s.x, n.z - s.z); } const px = s.x, pz = s.z; stepPlayer(s, BTN.fwd | (still > 20 ? BTN.jump : 0) | (Math.floor(t / 7) % 2 ? 0 : BTN.sprint), yaw, DT, world, 'elrich'); still = Math.hypot(s.x - px, s.z - pz) < 0.02 ? still + 1 : 0; if (still > 150) break; }
  return { ok: false, t, s };
}
const near = (x: number, z: number) => world.boxes.filter(b => b.x0 < x + 1.2 && b.x1 > x - 1.2 && b.z0 < z + 1.2 && b.z1 > z - 1.2).map(b => `[${[b.x0, b.x1, b.z0, b.z1, b.y0, b.y1].map(v => v.toFixed(2)).join(' ')}]`).join(' ');

/** Each house has a test file of its own, so the three long walks run side by side. */
export const routeTest = (n: number) => { const d = world.dests[n]; test(`the walk to ${d.name} never gets stuck, from anywhere`, () => {
  const F = nav.field(d.doorX, d.doorZ), a = world.spawns.elrich, r = walk(a.x, 0.9, a.z, F, 600), slow = walk(a.x, 0.9, a.z, F, 600, 6); assert.ok(slow.ok, `slow reactions: stuck at ${slow.s.x.toFixed(2)}, ${slow.s.y.toFixed(2)}, ${slow.s.z.toFixed(2)}, boxes ${near(slow.s.x, slow.s.z)}`); assert.ok(r.ok, `stuck at ${r.s.x.toFixed(2)}, ${r.s.y.toFixed(2)}, ${r.s.z.toFixed(2)} after ${r.t.toFixed(0)} s, boxes ${near(r.s.x, r.s.z)}`);
  const bad: string[] = []; for (let k = 0; k < 160; k++) { const x = 20 + (k * 97.3) % 1200, z = -140 + (k * 53.7) % 280, i = nav.idx(x, z); if (nav.blocked[i] || F[i] > 1e8) continue; const p = nav.pos(i), q = walk(p.x, 0, p.z, F, 450); if (!q.ok) bad.push(`${q.s.x.toFixed(2)},${q.s.y.toFixed(2)},${q.s.z.toFixed(2)} ${near(q.s.x, q.s.z)}`); }
  assert.equal(bad.length, 0, bad.length + ' walks stuck:\n' + [...new Set(bad)].slice(0, 12).join('\n'));
}); };
