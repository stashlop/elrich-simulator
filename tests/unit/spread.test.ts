import { test } from 'node:test'; import assert from 'node:assert/strict'; import { spread, type Sign } from '../../client/src/ui/spread';
const S = (x: number, y: number, w = 120, h = 40): Sign => ({ x, y, w, h });
const clear = (l: Sign[], top = 90) => { const d = spread(l, top), at = l.map((s, i) => ({ ...s, y: s.y + d[i] })); for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) { const a = at[i], b = at[j]; assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || a.y <= b.y - b.h || a.y - a.h >= b.y, `sign ${i} covers sign ${j}`); } return d; };
test('signs apart from each other stay where they are', () => assert.deepEqual(clear([S(100, 300), S(400, 300), S(100, 400)]), [0, 0, 0]));
test('a sign in the same direction goes above the first', () => { const [a, b] = clear([S(575, 340, 83), S(660, 340, 170)]); assert.equal(a, 0); assert.ok(b < 0 && b > -60); });
test('near the top edge it goes below instead', () => { const [a, b] = clear([S(500, 130), S(510, 132)]); assert.equal(a, 0); assert.ok(b > 0); });
test('ten signs on one spot can all be read', () => { clear(Array.from({ length: 10 }, (_, i) => S(600 + i * 3, 300 + i, 90 + i * 11))); });
