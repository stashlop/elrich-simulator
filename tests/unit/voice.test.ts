import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import { BTN, MEDIC_SAYS, QUICK_CHAT } from '../../shared/constants'; import { begun, events, hold, put, run } from './kit';

test('the medic calls out when somebody falls, while helping and afterwards; the others do not', () => {
  const { m, out } = begun(), a = m.get('A')!, said = () => events(out, 'chat', 'B').map(e => [e.d.id, e.d.text]); put(m, 'A', 300, 75); m.knock(a); run(m, 1); assert.deepEqual(said(), []); run(m, 1.5); assert.deepEqual(said(), [['D', MEDIC_SAYS.coming]]);
  put(m, 'D', 301, 75); hold(m, 'D', BTN.interact, 2.3); assert.equal(a.st.down, 0); assert.deepEqual(said().slice(1), [['D', MEDIC_SAYS.still], ['D', MEDIC_SAYS.up]]); assert.equal(m.get('D')!.bubble!.text, MEDIC_SAYS.up);
  put(m, 'D', 110, -75); out.length = 0; put(m, 'B', 301, 75); a.safeUntil = 0; m.knock(a); hold(m, 'B', BTN.interact, 4.5); assert.equal(a.st.down, 0); assert.deepEqual(said(), [], 'already being helped, by somebody else');
});
test('letting go and starting over does not repeat the line', () => { const { m, out } = begun(), a = m.get('A')!; put(m, 'A', 300, 75); m.knock(a); put(m, 'D', 301, 75); for (let i = 0; i < 4; i++) { hold(m, 'D', BTN.interact, 0.3); hold(m, 'D', 0, 0.1); } assert.equal(events(out, 'chat', 'A').filter(e => e.d.text === MEDIC_SAYS.still).length, 1); });
test('a medic on the ground says nothing', () => { const { m, out } = begun(); m.knock(m.get('D')!); m.knock(m.get('A')!); run(m, 3); assert.equal(events(out, 'chat').length, 0); });
test('every line has its recording', () => {
  const src = readFileSync('client/src/audio/AudioEngine.ts', 'utf8'); for (let i = 0; i < QUICK_CHAT.length; i++) { const names = src.match(new RegExp(`\\[QUICK_CHAT\\[${i}\\]\\]: \\[([^\\]]+)\\]`))![1].match(/\w+/g)!; for (const n of names) assert.ok(existsSync(`public/assets/audio/say_${n}.ogg`), n); } for (const k of Object.keys(MEDIC_SAYS)) assert.ok(existsSync(`public/assets/audio/say_${k}.ogg`), k);
});
