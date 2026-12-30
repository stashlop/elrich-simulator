import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { ANIM } from '../../shared/constants'; import type { EntityState } from '../../shared/types'; import { Actor } from '../../client/src/game/Actor';

/** Somebody else on the screen, without a screen. */
function other() {
  const av = { root: new THREE.Group(), motion: { arrive() {}, touch() {}, heading: 0, steps: 0 }, play() {}, update() {}, bones: new Map(), tip: new THREE.Vector3(), beam: new THREE.Vector3(), torch: null }, s = { engine: { scene: new THREE.Scene(), time: 'night' }, audio: { play() {} }, tread: () => ['step', 1, 1], wade: () => 0 };
  return new Actor(s as never, 'x', av as never);
}
const at = (t: number, f: (t: number) => [number, number]): EntityState => { const [x, z] = f(t), [u, w] = f(t - 0.05); return { id: 'x', x, y: 0, z, yaw: Math.atan2(x - u, z - w), anim: ANIM.jog } as EntityState; };
/** Plays 6 seconds at 60 pictures a second. `lost(n)` tells how late message n arrives. */
function watch(f: (t: number) => [number, number], delay: number, lost: (n: number) => number) {
  const a = other(), step = 2 / 30, queue: { due: number; t: number }[] = []; for (let n = 0; n * step < 7; n++) queue.push({ t: n * step, due: n * step + lost(n) }); const out: { t: number; x: number; z: number; v: number }[] = []; let newest = 0;
  for (let i = 0; i < 360; i++) { const now = i / 60; for (let k = queue.length; k--;) if (queue[k].due <= now) { /* the connection keeps the order */ if (queue.slice(0, k).some(q => q.due > now)) continue; } while (queue.length && queue[0].due <= now) { const q = queue.shift()!; a.push(q.t, at(q.t, f)); newest = q.t; } if (newest < 0.2) continue; a.sample(now - delay, 1 / 60, newest); if (a.visible) out.push({ t: now - delay, x: a.pos.x, z: a.pos.z, v: a.speed }); } return out;
}
const round = (t: number): [number, number] => [Math.cos(t * 1.9) * 2, Math.sin(t * 1.9) * 2];

test('people run round a corner in a curve and not in straight pieces', () => {
  const p = watch(round, 0.15, () => 0.03); let off = 0, turn = 0; for (let i = 40; i < p.length - 1; i++) { const [x, z] = round(p[i].t); off = Math.max(off, Math.hypot(p[i].x - x, p[i].z - z)); const a = Math.atan2(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z), b = Math.atan2(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))); }
  assert.ok(off < 0.006, `${off} m off the real path`); assert.ok(turn < 0.055, `turns by ${turn} in one picture, and the real path turns by ${1.9 / 60}`); assert.ok(p.slice(60).every(q => Math.abs(q.v - 3.8) < 0.15), 'at an even speed');
});

test('a late message neither freezes nor throws anybody', () => {
  const line = (t: number): [number, number] => [t * 5, 0], p = watch(line, 0.15, n => n % 15 === 14 ? 0.24 : 0.03); let low = 9, high = 0, off = 0; for (let i = 40; i < p.length; i++) { const d = (p[i].x - p[i - 1].x) * 60; low = Math.min(low, d); high = Math.max(high, d); off = Math.max(off, Math.abs(p[i].x - p[i].t * 5)); }
  assert.ok(low > 1.9, `slowest ${low}`); assert.ok(high < 8, `fastest ${high}`); assert.ok(off < 0.3, `${off} m off`);
});

test('somebody who stops does not slide past the place', () => {
  const p = watch(t => [Math.min(t, 3) * 5, 0], 0.15, () => 0.03); assert.ok(Math.max(...p.map(q => q.x)) < 15.04); assert.ok(Math.abs(p[p.length - 1].x - 15) < 1e-3); assert.ok(p[p.length - 1].v < 0.05);
});

test('when nothing arrives any more they stop after a step, and somewhere else is somewhere else', () => {
  const p = watch(t => [t * 5, 0], 0.15, n => n * 2 / 30 > 3 ? 99 : 0.03), last = p[p.length - 1]; assert.ok(last.x > 15 && last.x < 15.8, `${last.x}`); assert.ok(last.v < 0.05); const q = watch(t => t < 3 ? [t, 0] : [t + 40, 0], 0.15, () => 0.03); assert.ok(q.every(r => r.x < 4 || r.x > 42.5), 'nobody is drawn on the way');
});
