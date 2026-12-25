import type { RoomManager } from '../rooms/RoomManager';
import type { Emit, Member } from '../rooms/Room';

type Waiting = Pick<Member, 'id' | 'name' | 'look' | 'token'> & { since: number };
export const QUEUE_TIMEOUT = 120;

/** Public matchmaking: the first four people waiting get a room and a short countdown. Never filled with bots. */
export class Queue {
  private q: Waiting[] = [];
  constructor(private rooms: RoomManager, private emit: Emit, private joined: (id: string, code: string) => void) { setInterval(() => this.tick(), 1000).unref(); }
  has(id: string) { return this.q.some(w => w.id === id); }
  add(w: Omit<Waiting, 'since'>) { if (!this.has(w.id)) this.q.push({ ...w, since: Date.now() }); this.tick(); }
  remove(id: string) { this.q = this.q.filter(w => w.id !== id); }
  private tick() {
    while (this.q.length >= 4) { const four = this.q.splice(0, 4), room = this.rooms.create(true); for (const w of four) { room.add(w); this.joined(w.id, room.code); this.emit(w.id, 'queue', null); } room.members.forEach(m => m.ready = true); room.sync(); setTimeout(() => { const r = room.start(null); if (!r.ok) console.log('[queue] room waits for players', room.code, r.error); }, 6000); }
    for (const w of [...this.q]) { const elapsed = Math.floor((Date.now() - w.since) / 1000), timedOut = elapsed >= QUEUE_TIMEOUT; this.emit(w.id, 'queue', { waiting: this.q.length, elapsed, timedOut }); if (timedOut) this.remove(w.id); }
  }
}
