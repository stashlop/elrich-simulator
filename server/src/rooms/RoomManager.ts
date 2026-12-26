import { randomInt } from 'node:crypto';
import { Room, type Emit, type Member } from './Room';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alike characters
export class RoomManager {
  readonly rooms = new Map<string, Room>();
  constructor(private emit: Emit) { setInterval(() => this.cleanup(), 10_000).unref(); }
  create(isPublic = false): Room { if (this.rooms.size > 400) throw new Error('Server is full, try again soon.'); let code: string; do code = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); while (this.rooms.has(code)); const r = new Room(code, isPublic, this.emit); this.rooms.set(code, r); return r; }
  get(code: string) { return this.rooms.get(String(code).trim().toUpperCase()); }
  findByToken(token: string): { room: Room; member: Member } | null { for (const room of this.rooms.values()) { const member = room.members.find(m => !m.bot && m.token === token); if (member) return { room, member }; } return null; }
  tick() { for (const r of this.rooms.values()) { try { r.tick(); } catch (e) { console.error('[room %s] tick failed', r.code, e); r.phase = 'lobby'; r.match = null; r.sync(); } } }
  cleanup() { for (const [c, r] of this.rooms) { r.sweep(); if (!r.dead) continue; this.rooms.delete(c); for (const m of r.humans) if (m.connected) this.emit(m.id, 'lobby', null); console.log('[rooms] removed', c); } }
}
