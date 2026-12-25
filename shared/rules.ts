import { GATE_RADIUS } from './constants';
import type { Dest } from './world';
/** Anti-camping rule, shared for prediction: friends may only enter the society while Elrich is being chased. */
export function gatePush(s: { x: number; z: number }, d: Dest, open: boolean): boolean {
  if (open) return false; const dx = s.x - d.doorX, dz = s.z - d.doorZ, l = Math.hypot(dx, dz); if (l >= GATE_RADIUS) return false;
  const k = Math.min(GATE_RADIUS / (l || 1), (l + 0.3) / (l || 1)); s.x = d.doorX + dx * k; s.z = d.doorZ + dz * k; return true;
}
