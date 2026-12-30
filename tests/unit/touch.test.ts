import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { BTN } from '../../shared/constants';
import { forPad, stick, words } from '../../client/src/game/touch';

test('the stick turns a thumb into the keys for walking', () => {
  const f = BTN.fwd, b = BTN.back, l = BTN.left, r = BTN.right; assert.equal(stick(0, 0), 0); assert.equal(stick(0.1, -0.1), 0, 'a resting thumb stands still');
  for (const [x, y, k] of [[0, -1, f], [0.7, -0.7, f | r], [1, 0, r], [0.7, 0.7, b | r], [0, 1, b], [-0.7, 0.7, b | l], [-1, 0, l], [-0.7, -0.7, f | l]] as const) assert.equal(stick(x, y), k, `${x}, ${y}`);
  assert.equal(stick(0, -0.4), f | BTN.stroll); assert.equal(stick(0, -0.4, false), f, 'flying has no quiet walk'); assert.equal(stick(0, -1.6), f | BTN.sprint); assert.equal(stick(1.1, -1.1), f | r | BTN.sprint); assert.equal(stick(0, 1.6), b, 'nobody sprints backwards');
});
test('what the server suggests names a button instead of a key', () => {
  assert.deepEqual(forPad('HOLD E  Search the old van  or  H  Hide here'), { text: 'Search the old van, or hide here', use: 'hold', hide: true }); assert.deepEqual(forPad('E  Ring the bell'), { text: 'Ring the bell', use: 'tap', hide: false });
  assert.deepEqual(forPad('H  Hide behind the wall'), { text: 'Hide behind the wall', use: null, hide: true }); assert.deepEqual(forPad(), { text: '', use: null, hide: false });
});
/** Every suggestion the server can make, read from its source. */
const src = ['Body', 'Match', 'Haunt', 'Night'].map(n => `../../server/src/gameplay/${n}.ts`).map(f => new URL(f, import.meta.url)).filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
test('no suggestion of the server still names a key on a phone', () => {
  const all = [...src.matchAll(/[`'"]((?:HOLD )?[EH] {2}[^`'"]*)[`'"]/g)].map(m => m[1]); assert.ok(all.length > 4, `found ${all.length}`);
  for (const p of all) { const t = forPad(p); assert.ok(t.use || t.hide, p); assert.doesNotMatch(t.text, /(^|\s)(HOLD )?[EH] {2}/, p); }
});
test('texts that name keys name buttons on a touchscreen, and stay the same elsewhere', () => {
  const t = 'Hold E next to them. Press E to ride.'; assert.equal(words(t, false), t); assert.equal(words(t, true), 'Hold Use next to them. Tap Use to ride.'); assert.equal(words('Voice chat is on. Hold G while you talk.', true), 'Voice chat is on. Hold Talk while you talk.');
  const key = /\b([Hh]old|[Pp]ress) [A-Z]\b|mouse button|\b[Cc]lick/, said = [...src.matchAll(/text: ([`'"])((?:(?!\1).)*)\1/g)].map(m => m[2]); assert.ok(said.length > 5); for (const s of said) assert.doesNotMatch(words(s, true), key, s);
});
