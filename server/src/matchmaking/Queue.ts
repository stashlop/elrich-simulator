import type { RoomManager } from '../rooms/RoomManager';
import type { Emit, Member, Room } from '../rooms/Room';

type Waiting = Pick<Member, 'id' | 'name' | 'look' | 'token'> & { since: number };
export const QUEUE_TIMEOUT = 120;

/** Public matchmaking: the first four people waiting get a room and a short countdown. Never filled with bots. */
export class Queue {
  private q: Waiting[] = [];
  constructor(private rooms: RoomManager, private emit: Emit, private joined: (id: string, code: string) => void) { setInterval(() => this.tick(), 1000).unref(); }
  has(id: string) { return this.q.some(w => w.id === id); }
  add(w: Omit<Waiting, 'since'>) { if (!this.has(w.id)) this.q.push({ ...w, since: Date.now() }); this.tick(); }
  remove(id: string) { this.q = this.q.filter(w => w.id !== id); }
  private seat(room: Room, w: Waiting) { if (!room.add(w).ok) return false; this.joined(w.id, room.code); room.setReady(w.id, true); this.emit(w.id, 'queue', null); return true; }
  private starting = new Set<Room>();
  /** Public rooms have no start button: four people in the lobby start by themselves, also for the next round. */
  private countdown(room: Room) {
    const full = () => room.humans.filter(h => h.connected).length >= 4; if (this.starting.has(room) || !full()) return; this.starting.add(room);
    setTimeout(() => { this.starting.delete(room); if (room.phase !== 'lobby' || !full()) return; const r = room.start(null); if (!r.ok) console.log('[queue] room waits for players', room.code, r.error); }, room.rounds ? 12000 : 6000);
  }
  private tick() {
    while (this.q.length >= 4) { const four = this.q.splice(0, 4), room = this.rooms.create(true); for (const w of four) this.seat(room, w); }
    for (const room of this.rooms.rooms.values()) { if (!room.isPublic || room.phase !== 'lobby') continue; while (this.q.length && room.humans.length < 4 && this.seat(room, this.q[0])) this.q.shift(); this.countdown(room); } // an empty seat goes to whoever is waiting
    for (const w of [...this.q]) { const elapsed = Math.floor((Date.now() - w.since) / 1000), timedOut = elapsed >= QUEUE_TIMEOUT; this.emit(w.id, 'queue', { waiting: this.q.length, elapsed, timedOut }); if (timedOut) this.remove(w.id); }
  }
}
