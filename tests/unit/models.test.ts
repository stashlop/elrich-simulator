import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PROP_BOX } from '../../shared/world';
import { COATS } from '../../client/src/characters/fur';
import { KINDS, PAINTED, WHITE } from '../../client/src/world/paintings';
import { isPiece, piece, pieceFar } from '../../client/src/world/pieces';
import { stall } from '../../client/src/world/stalls';

const M = new THREE.MeshBasicMaterial(), shape = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); const P = g.attributes.position.array, s = g.attributes.surf.array; for (const a of [P, s, g.attributes.uv.array, g.attributes.color.array]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail('a corner without a place'); return { b: g.boundingBox!, n: g.index!.count / 3 }; };

test('every food stall has its own board, stays on its plot and is light enough', () => {
  const boards = new Set<string>();
  for (const k of KINDS) for (const twin of ['', '2']) {
    const g = stall(`stall_${k}${twin}`, M)[0].geometry, { b, n } = shape(g), far = shape(stall(`stall_${k}${twin}~`, M)[0].geometry);
    assert.ok(b.max.x - b.min.x < 3.2 && b.max.z - b.min.z < 2.6 && b.min.y > -0.02 && b.max.y < 3.3, `${k} is too big: ${b.min.toArray()} ${b.max.toArray()}`); assert.ok(n < 19000, `${k} has ${n} triangles`); assert.ok(far.n < n * 0.4, `${k} from far away has ${far.n} triangles`);
    // the picture on its name board belongs to this stall and to no other
    const c = PAINTED.board[k], U = g.attributes.uv; let own = 0, other = 0; for (let i = 0; i < U.count; i++) for (const q of KINDS) { const r = PAINTED.board[q]; if (U.getX(i) >= r.u0 && U.getX(i) <= r.u1 && U.getY(i) >= r.v0 && U.getY(i) <= r.v1) { if (q === k) own++; else other++; } } assert.ok(own >= 4 && !other, `${k}: ${own} corners on its own board, ${other} on others`); boards.add([c.u0, c.v0].join());
  }
  assert.equal(boards.size, KINDS.length);
});
test('stalls get simpler in two steps, and only show fronts that face outwards', () => {
  for (const k of KINDS) for (const twin of ['', '2']) {
    const [near, far, last] = ['', '~', '~~'].map(v => shape(stall(`stall_${k}${twin}${v}`, M)[0].geometry)); assert.ok(last.n < 2100 && last.n < far.n * 0.5, `${k} at the end of the street still has ${last.n} triangles`); for (const a of ['x', 'y', 'z'] as const) assert.ok(Math.abs(near.b.max[a] - last.b.max[a]) < 0.25 && Math.abs(near.b.min[a] - last.b.min[a]) < 0.25, `${k} changes its size with the distance`);
    for (const v of ['', '~', '~~']) { const g = stall(`stall_${k}${twin}${v}`, M)[0].geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index!, p = [0, 1, 2].map(() => new THREE.Vector3()), q = new THREE.Vector3(), e = new THREE.Vector3(); let wrong = 0, n = 0; for (let i = 0; i < N.count; i++) assert.ok(q.fromBufferAttribute(N, i).length() > 0.5, `${k}${v}: a corner that faces nowhere`);
      for (let i = 0; i < I.count; i += 3) { p.forEach((c, j) => c.fromBufferAttribute(P, I.getX(i + j))); q.subVectors(p[1], p[0]).cross(e.subVectors(p[2], p[0])); if (q.length() < 1e-9) continue; n++; let d = 0; for (let j = 0; j < 3; j++) d += e.fromBufferAttribute(N, I.getX(i + j)).dot(q); if (d < 0) wrong++; } assert.ok(wrong < n * [0.015, 0.025, 0.04][v.length], `${k}${v}: ${wrong} of ${n} triangles face the wrong way`); }
  }
});
test('nothing on the painted sheet covers anything else', () => {
  const all: [string, { u0: number; v0: number; u1: number; v1: number }][] = []; for (const [k, v] of Object.entries(PAINTED)) if ('u0' in v) all.push([k, v as never]); else for (const [q, c] of Object.entries(v)) all.push([k + ' ' + q, c as never]);
  for (const [n, a] of all) { assert.ok(a.u0 >= 0 && a.v0 >= 0 && a.u1 <= 1 && a.v1 <= 1, n); assert.ok(!(WHITE[0] > a.u0 && WHITE[0] < a.u1 && WHITE[1] > a.v0 && WHITE[1] < a.v1), n + ' covers the white spot'); for (const [m, b] of all) if (m !== n) assert.ok(a.u1 <= b.u0 || b.u1 <= a.u0 || a.v1 <= b.v0 || b.v1 <= a.v0, `${n} and ${m} overlap`); }
});
test('small things stand on the ground, fit their outline and have a light version for the distance', () => {
  const things = ['pot', 'pot2', 'pot3', 'planter', 'tank', 'drum', 'dish', 'ac', 'pcrate', 'swings', 'slide', 'stumps', 'vending', ...[0, 1, 2, 3, 4, 5, 6].map(i => 'lost' + i)];
  for (const k of things) { assert.ok(isPiece(k), k); const { b, n } = shape(piece(k, M)[0].geometry); assert.ok(n < 7000, `${k} has ${n} triangles`); if (k !== 'ac') assert.ok(b.min.y > -0.05 && b.min.y < 0.02, `${k} floats or is buried: ${b.min.y}`); if (pieceFar(k)) { const f = shape(piece(k + '~', M)[0].geometry).n; assert.ok(f < n * 0.4, `${k} from far away has ${f} of ${n} triangles`); }
    const box = PROP_BOX[k]; if (box && !k.startsWith('pot')) assert.ok(b.max.x - b.min.x < box[0] + 0.3 && b.max.z - b.min.z < box[1] + 0.3, `${k} is larger than what people bump into`); }
  // whatever he lost lies flat enough to be stepped over
  for (let i = 0; i < 7; i++) { const { b } = shape(piece('lost' + i, M)[0].geometry); assert.ok(b.max.y < 0.15 && b.max.x - b.min.x < 0.9, 'lost' + i); } assert.ok(!isPiece('lamp') && !isPiece('stall_chai'));
});
test('the animals are groomed: coat and eyes, every movement the game asks for, colours for all', () => {
  for (const k of ['cat', 'dog_a', 'dog_b', 'cow']) {
    const f = readFileSync(`public/assets/models/${k}.glb`), j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString()), names = j.animations.map((a: { name: string }) => a.name) as string[]; assert.ok(f.length < 260_000, `${k} is ${f.length} bytes`);
    for (const want of [/^Idle$/, /^Idle_2$/, /^Idle_(2_)?Head[Ll]ow$/, /^Eating$/, /^Walk$/, ...(k === 'cow' ? [] : [/^Attack$/])]) assert.ok(names.some(n => want.test(n)), `${k} cannot ${want}`);
    const parts = j.meshes.flatMap((m: { primitives: { attributes: Record<string, number>; material: number }[] }) => m.primitives); assert.deepEqual(parts.map((p: { material: number }) => j.materials[p.material].name).sort(), ['eyes', 'fur'], k); for (const p of parts) for (const a of ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0']) assert.ok(a in p.attributes, `${k} lacks ${a}`);
    assert.ok(COATS[k].length >= 3); for (const c of COATS[k]) { for (const q of c.slice(0, 4)) assert.match(q as string, /^#[0-9a-f]{6}$/); assert.ok([0, 1, 2, 3].includes(c[4])); }
  }
});
