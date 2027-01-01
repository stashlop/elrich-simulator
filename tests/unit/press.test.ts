import test from 'node:test'; import assert from 'node:assert/strict';
import { meanOf, packable } from '../../client/src/assets/press';
import { SELLS, SHOPS } from '../../client/src/world/signs';
import { GLASS, TRADES, waresUV } from '../../client/src/world/wares';

/** A BC7 block of mode 6 whose sixteen dots all sit on the same step between two colours. */
function block(a: number[], b: number[], pa: number, pb: number, step: number) {
  const out = new Uint8Array(16); let at = 0; const put = (v: number, n: number) => { for (let i = 0; i < n; i++, at++) if (v >> i & 1) out[at >> 3] |= 1 << (at & 7); };
  put(64, 7); for (let c = 0; c < 4; c++) { put(a[c] >> 1, 7); put(b[c] >> 1, 7); } put(pa, 1); put(pb, 1); for (let i = 0; i < 16; i++) put(step, i ? 4 : 3); assert.equal(at, 128); return out;
}
test('the mean colour of a packed picture is read from its smallest version', () => {
  const big = { data: new Uint8Array(64), width: 8, height: 8 }, mean = (b: Uint8Array) => meanOf([big, { data: b, width: 1, height: 1 }]).map(v => Math.round(v * 255));
  assert.deepEqual(mean(block([200, 100, 50, 254], [20, 30, 40, 254], 0, 0, 0)), [200, 100, 50]); assert.deepEqual(mean(block([200, 100, 50, 254], [20, 30, 40, 254], 1, 0, 0)), [201, 101, 51]);
  const half = mean(block([200, 100, 50, 254], [20, 30, 40, 254], 0, 0, 7)); [200 - 180 * 30 / 64, 100 - 70 * 30 / 64, 50 - 10 * 30 / 64].forEach((v, i) => assert.ok(Math.abs(half[i] - v) <= 1, `${half}`));
});
test('only pictures whose smaller versions all fit are packed', () => {
  assert.ok(packable({ width: 1024, height: 1024 })); assert.ok(packable({ width: 2048, height: 512 })); assert.ok(packable({ width: 4, height: 4 }));
  for (const [width, height] of [[1000, 1024], [1024, 683], [2, 2], [0, 0]]) assert.ok(!packable({ width, height }), `${width} x ${height}`);
});
test('every shop sells what its sign says', () => {
  assert.equal(SELLS.length, SHOPS.length); const text = (i: number) => JSON.stringify(SHOPS[i]).toUpperCase(), fits: [RegExp, string][] = [[/MEDICAL/, 'chemist'], [/SWEET/, 'sweets'], [/BAKERY/, 'bakery'], [/SAREE|TAILOR/, 'sarees'], [/FOOTWEAR/, 'shoes'], [/OPTIC/, 'optics'], [/JEWEL/, 'jewels'], [/PHOTO/, 'photos'], [/FISH/, 'fish'], [/MOBILE|CYBER/, 'mobile'], [/CYCLE|HARDWARE/, 'hardware'], [/XEROX|CLASSES/, 'books'], [/BHOJANALAY/, 'canteen']];
  for (const [what, trade] of fits) { const at = SHOPS.map((_, i) => i).filter(i => what.test(text(i))); assert.ok(at.length, String(what)); for (const i of at) assert.equal(SELLS[i], trade, text(i)); }
  for (const t of Object.keys(GLASS)) assert.ok(SELLS.includes(t as never), t);
});
test('the pictures of the trades do not run into each other on their sheet', () => {
  const all = TRADES.map(t => waresUV(t)); for (const a of all) { assert.ok(a.u0 >= 0 && a.u1 <= 1 && a.v0 >= 0 && a.v1 <= 1 && a.u0 < a.u1 && a.v0 < a.v1); for (const b of all) if (a !== b) assert.ok(a.u1 <= b.u0 || b.u1 <= a.u0 || a.v1 <= b.v0 || b.v1 <= a.v0); }
  const whole = waresUV('fish'), part = waresUV('fish', 0.25, 0.75, 0, 0.5); assert.ok(part.u0 > whole.u0 && part.u1 < whole.u1 && Math.abs(part.v0 - whole.v0) < 1e-9 && part.v1 < whole.v1);
});
