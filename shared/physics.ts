// One movement step, shared verbatim by the server (authority) and the client (prediction).
import { BIKE, BTN, CROUCH_HEIGHT, GRAVITY, JUMP_SPEED, MOVE, PLAYER_HEIGHT, PLAYER_RADIUS, RAIN, SPEED, STAMINA, STEP_HEIGHT, type RoleId } from './constants';
import type { SelfState } from './types';
import { BOUNDS, type Box, type World } from './world';

export type MoveState = Pick<SelfState, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'yaw' | 'ground' | 'stamina' | 'tired' | 'speedMul' | 'frozen' | 'hidden' | 'ride'> & { wild?: boolean; down?: number; bike?: number; back?: boolean; fuel?: number };

/** `wade` is how deep the water is here, 0 to 1. `wet` tar is slippery under a motorbike. */
export function stepPlayer(s: MoveState, b: number, yaw: number, dt: number, world: World, role: RoleId, wade = 0, wet = false): void {
  if (s.down) b &= ~(BTN.sprint | BTN.jump | BTN.crouch);
  if (s.frozen || s.hidden >= 0 || s.down === 2) { s.vx = s.vz = 0; s.vy = 0; s.stamina = Math.min(STAMINA.max, s.stamina + STAMINA.regenStill * dt); if (s.stamina > 25) s.tired = false; return; }
  if (s.back) { s.stamina = Math.min(STAMINA.max, s.stamina + STAMINA.regen * dt); if (s.stamina > 25) s.tired = false; return; } // goes where the rider goes
  if ((s.bike ?? -1) >= 0) return drive(s, b, yaw, dt, world, wade, wet);
  const fx = (b & BTN.right ? 1 : 0) - (b & BTN.left ? 1 : 0), fz = (b & BTN.fwd ? 1 : 0) - (b & BTN.back ? 1 : 0);
  const moving = fx !== 0 || fz !== 0, crouch = (b & BTN.crouch) !== 0 && s.ground;
  const sprint = fz > 0 && !crouch && (b & BTN.sprint) !== 0 && !s.tired && s.stamina > 0 && s.ride <= 0 && !s.wild;
  let sp = s.ride > 0 ? SPEED.ride : crouch ? SPEED.crouch : s.tired ? SPEED.tired : sprint ? (role === 'elrich' ? SPEED.sprint : SPEED.friendSprint * (role === 'runner' ? 1.14 : 1)) : b & BTN.stroll ? SPEED.stroll : role === 'elrich' ? SPEED.jog : SPEED.friendJog; // Elrich already had a long day
  sp *= s.speedMul * (1 - RAIN.wade * wade) * (fz < 0 && s.ride <= 0 ? MOVE.back : 1); if (s.down) sp = SPEED.crawl;
  let tx = 0, tz = 0;
  if (moving) { const l = Math.hypot(fx, fz), sn = Math.sin(yaw), cs = Math.cos(yaw); /* yaw 0 looks down +z */ tx = (sn * fz - cs * fx) / l * sp; tz = (cs * fz + sn * fx) / l * sp; s.yaw = Math.atan2(tx, tz); }
  // the first step comes at once, and a body still takes a moment to reach a sprint, to turn round in one, and to stop
  const ex = tx - s.vx, ez = tz - s.vz, e = Math.sqrt(ex * ex + ez * ez), k = 1 - Math.exp(-(s.ground ? 13 : 3.5) * dt), most = (s.ground ? (moving ? MOVE.gain : MOVE.stop) : MOVE.air) * dt, g = e * k > most ? most / e : k; s.vx += ex * g; s.vz += ez * g;
  if (s.ride > 0) s.ride = Math.max(0, s.ride - dt);
  if (sprint) { s.stamina -= STAMINA.drain * dt; if (s.stamina <= 0) { s.stamina = 0; s.tired = true; } } else { s.stamina = Math.min(STAMINA.max, s.stamina + (moving ? STAMINA.regen : STAMINA.regenStill) * dt); if (s.stamina > 25) s.tired = false; }
  if (b & BTN.jump && s.ground && !crouch && s.ride <= 0 && s.stamina > STAMINA.jump) { s.vy = JUMP_SPEED; s.ground = false; s.stamina -= STAMINA.jump; }
  s.vy -= GRAVITY * dt;
  s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;
  collide(s, world, crouch ? CROUCH_HEIGHT : PLAYER_HEIGHT);
}

/** On a motorbike: W and S are throttle and brake, and it turns towards where the rider looks, only as fast as a bike can. */
function drive(s: MoveState, b: number, yaw: number, dt: number, world: World, wade: number, wet: boolean) {
  let sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), v = s.vx * sn + s.vz * cs; const gas = (b & BTN.fwd) !== 0 && s.fuel! > 0, brake = (b & BTN.back) !== 0, top = (b & BTN.sprint ? BIKE.fast : BIKE.top) * (1 - RAIN.ride * wade), slow = wet ? RAIN.brake : 1;
  if (brake) v = v > 0 ? Math.max(0, v - 15 * slow * dt) : Math.max(-2, v - 4 * dt); else if (gas) { v = v < top ? Math.min(top, v + BIKE.pull * dt) : Math.max(top, v - (4 + 14 * wade) * dt); s.fuel = Math.max(0, s.fuel! - dt); } else v = v > 0 ? Math.max(0, v - (3.2 + 9 * wade) * dt) : Math.min(0, v + 8 * dt);
  const d = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)), most = BIKE.turn * (wet ? RAIN.turn : 1) * (gas || brake || Math.abs(v) > 0.3 ? Math.max(0.35, Math.min(1, Math.abs(v) / 3)) : 0) * (1 - 0.3 * Math.min(1, Math.abs(v) / BIKE.fast)) * dt; s.yaw += Math.max(-most, Math.min(most, d));
  sn = Math.sin(s.yaw); cs = Math.cos(s.yaw); s.vx = sn * v; s.vz = cs * v; s.stamina = Math.min(STAMINA.max, s.stamina + STAMINA.regen * dt); if (s.stamina > 25) s.tired = false;
  s.vy -= GRAVITY * dt; s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; collide(s, world, PLAYER_HEIGHT, 0.45);
}

export function collide(s: MoveState, world: World, height: number, R = PLAYER_RADIUS) {
  let floor = 0;
  for (let it = 0; it < 2; it++) world.near(s.x, s.z, R + 0.02, (b: Box) => {
    if (b.y1 <= s.y + STEP_HEIGHT || b.y0 >= s.y + height) return;
    const cx = Math.max(b.x0, Math.min(s.x, b.x1)), cz = Math.max(b.z0, Math.min(s.z, b.z1)); let dx = s.x - cx, dz = s.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= R * R) return;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, vn = s.vx * nx + s.vz * nz; s.x += nx * (R - d); s.z += nz * (R - d); if (vn < 0) { s.vx -= vn * nx; s.vz -= vn * nz; } } // slide: only the speed into the surface is lost, so corners never snag
    else { const l = s.x - b.x0, r = b.x1 - s.x, n = s.z - b.z0, f = b.z1 - s.z, m = Math.min(l, r, n, f); if (m === l) s.x = b.x0 - R; else if (m === r) s.x = b.x1 + R; else if (m === n) s.z = b.z0 - R; else s.z = b.z1 + R; }
  });
  world.near(s.x, s.z, R * 0.6, (b: Box) => { if (b.y1 <= s.y + STEP_HEIGHT + 0.01 && b.y1 > floor) floor = b.y1; });
  if (s.y <= floor || (s.ground && s.vy <= 0 && s.y - floor < STEP_HEIGHT)) { s.y = floor; s.vy = 0; s.ground = true; } else s.ground = false;
  s.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, s.x)); s.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, s.z));
}
