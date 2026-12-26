import test from 'node:test'; import assert from 'node:assert/strict';
import { Match } from '../../server/src/gameplay/Match'; import { BTN, HEAD_START } from '../../shared/constants';

const start = () => { const roles = ['elrich', 'runner', 'tracker', 'expert'] as const, m = new Match(roles.map(r => ({ id: r, name: r, role: r, ready: true, host: false, connected: true, bot: false, look: {} as never })), { difficulty: 'easy', time: 'night', minutes: 15, destination: 0, bots: false }, () => {}, () => {}); while (m.t < HEAD_START + 1) m.tick(); return m; };

test('after a connection hiccup a player is soon back in step, not late for the rest of the match', () => {
  const m = start(), p = m.get('runner')!; let seq = 0, held: { seq: number; b: number; yaw: number }[] = []; const run = (ticks: number, stalled: boolean) => { for (let i = 0; i < ticks; i++) { held.push({ seq: ++seq, b: BTN.fwd, yaw: 1.35 }); if (!stalled) { for (let k = 0; k < held.length; k += 12) m.input('runner', held.slice(k, k + 12)); held = []; } m.tick(); } };
  run(60, false); assert.ok(seq - p.ack <= 2); run(45, true); run(30, false); assert.ok(seq - p.ack <= 8, `${seq - p.ack} inputs behind`);
});
test('a client that sends faster than real time gains no speed and is not left behind', () => {
  const far = (rate: number) => { const m = start(), p = m.get('runner')!, x = p.st.x, z = p.st.z; let seq = 0; for (let i = 0; i < 120; i++) { for (let k = 0; k < rate; k++) m.input('runner', [{ seq: ++seq, b: BTN.fwd, yaw: 1.35 }]); m.tick(); } return { d: Math.hypot(p.st.x - x, p.st.z - z), behind: seq - p.ack }; };
  const fair = far(1), fast = far(3); assert.ok(fast.d < fair.d * 1.12, `${fast.d.toFixed(1)} m against ${fair.d.toFixed(1)} m`); assert.ok(fast.behind <= 14);
});
test('a key tapped during the hiccup still counts', () => {
  const m = start(), p = m.get('elrich')!; p.credit = 0; m.input('elrich', Array.from({ length: 12 }, (_, i) => ({ seq: i + 1, b: i === 3 ? BTN.jump : 0, yaw: 0 }))); m.tick(); assert.ok(p.ack >= 9); assert.ok(!p.st.ground, 'the jump was lost');
});
