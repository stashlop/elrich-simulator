import test from 'node:test'; import assert from 'node:assert/strict'; import { BTN, DT } from '../../shared/constants'; import { stepPlayer } from '../../shared/physics'; import { World } from '../../shared/world'; import { Leap } from '../../client/src/game/Leap'; import type { MoveState } from '../../shared/physics';

const mk = (x: number, z: number): MoveState => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true, stamina: 100, tired: false, speedMul: 1, frozen: false, hidden: -1, ride: 0 });
/** Jumps, presses again that many ticks before landing, and says how often the feet left the ground. */
function jumps(early: number) { const w = new World(), s = mk(200, 0), l = new Leap(); for (let i = 0; i < 20; i++) stepPlayer(s, 0, 0, DT, w, 'medic'); let n = 0; const press = new Set([5, 5 + air(w) - early]); for (let i = 0; i < 70; i++) { const b = l.add(press.has(i) ? BTN.jump : 0), up = !s.ground; stepPlayer(s, b, 0, DT, w, 'medic'); l.done(up, !s.ground, b); if (!up && !s.ground) n++; } return n; }
function air(w: World) { const s = mk(200, 0); for (let i = 0; i < 20; i++) stepPlayer(s, 0, 0, DT, w, 'medic'); let n = 0; stepPlayer(s, BTN.jump, 0, DT, w, 'medic'); while (!s.ground && n < 90) { stepPlayer(s, 0, 0, DT, w, 'medic'); n++; } return n; }

test('a jump pressed a moment before landing still counts, and only once', () => { for (const e of [0, 1, 2, 3, 4]) assert.equal(jumps(e), 2, `${e} ticks before landing`); assert.equal(jumps(10), 1, 'a press high up in the air is too early'); });
