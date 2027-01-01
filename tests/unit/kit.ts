import { Match } from '../../server/src/gameplay/Match';
import { BTN, HEAD_START, type Level, type RoleId } from '../../shared/constants';
import type { LobbyPlayer, RoomSettings } from '../../shared/types';

export interface Sent { id: string; ev: string; d: any }
export const lp = (id: string, role: RoleId, bot = false): LobbyPlayer => ({ id, name: id, role, ready: true, host: false, connected: true, bot, look: {} as never });
/** A match with four friends called A (runner), B (tracker), C (search expert) and D (medic), and with E (lightkeeper) when there are five seats. In Chaos S is the shapeshifter and L is Elrich, if `parts` names them. */
export function make(o: Partial<RoomSettings> & { bots?: boolean; seats?: number; level?: Level; parts?: string } = {}) {
  const out: Sent[] = [], seats = [lp('A', 'runner', !!o.bots), lp('B', 'tracker', !!o.bots), lp('C', 'expert', !!o.bots), lp('D', 'medic', !!o.bots), lp('E', 'keeper', !!o.bots)].slice(0, o.seats ?? 4); if (o.parts?.includes('S')) seats.push(lp('S', 'shifter')); if (o.parts?.includes('L')) seats.push(lp('L', 'elrich'));
  const m = new Match(seats, { ...(o.mode ? { mode: o.mode } : {}), difficulty: o.difficulty ?? 'normal', time: o.time ?? 'night', minutes: o.minutes ?? 15, destination: o.destination ?? 0, bots: !!o.bots, level: o.level ?? 'normal' }, (id, ev, d) => out.push({ id, ev, d: structuredClone(d) }), () => {}); return { m, out };
}
export const run = (m: Match, s: number) => { for (let i = 0; i < Math.round(s * 30) && !m.over; i++) m.tick(); };
export const put = (m: Match, id: string, x: number, z: number, yaw = 0) => { const p = m.get(id)!, s = p.st; s.x = x; s.z = z; s.y = 0; s.vx = s.vz = 0; p.camYaw = s.yaw = yaw; };
/** Everybody out of everybody's sight. */
export const apart = (m: Match) => { put(m, 'A', 100, -75); put(m, 'B', 100, 75); put(m, 'C', 110, 75); put(m, 'D', 110, -75); };
/** Past the head start, the anomaly kept away, Elrich staying in his hiding place. */
export function begun(o: Parameters<typeof make>[0] = {}) { const q = make(o); q.m.haunt.next = 1e9; for (const o of q.m.others) o.next = 1e9; stay(q.m); run(q.m, HEAD_START + 1); apart(q.m); q.m.tick(); q.out.length = 0; return q; }
export const stay = (m: Match) => { (m.lost as unknown as { until: number }).until = 1e9; };
let seq = 1;
export const hold = (m: Match, id: string, b: number, secs: number, yaw = 0) => { for (let i = 0; i < Math.round(secs * 30) && !m.over; i++) { m.input(id, [{ seq: seq++, b, yaw }]); m.tick(); } };
export const press = (m: Match, id: string) => { hold(m, id, 0, 1 / 30); hold(m, id, BTN.interact, 1 / 30); };
export const events = (out: Sent[], k: string, id?: string) => out.filter(o => o.ev === 'ev' && o.d.k === k && (!id || o.id === id));
/** Elrich out in the open. */
export const lure = (m: Match, x: number, z: number) => { m.lost.st.hidden = -1; m.lost.body.place(x, z); };
