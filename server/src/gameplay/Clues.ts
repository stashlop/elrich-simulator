import { CLUE, CLUES, HEAD_START, RINGS } from '../../../shared/constants';
import type { Match, MPlayer } from './Match';
import { pick } from './Match';

interface Clue { kind: number; x: number; z: number; /** When he lost it. */ at: number; /** The hiding place he was on his way to. */ to: number; taken: boolean; told: Set<string> }

/**
 * What Elrich leaves behind: things that fall out of his bag on the way from one hiding place to the next, and the ringtone of his phone.
 * A thing can only be found once it is as old as dad's locations, so it never says where he is now. It says where he was going.
 */
export class Clues {
  readonly list: Clue[] = []; private spare = CLUES.map((_, i) => i).sort(() => Math.random() - 0.5); private nextRing = HEAD_START + 25 + Math.random() * 30; private heard = new Set<string>(); private ticks = 0;
  constructor(private m: Match) {}
  /** He loses something here. */
  drop(x: number, z: number, to: number, at = this.m.t) { const kind = this.spare.pop(); if (kind !== undefined) this.list.push({ kind, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, at, to, taken: false, told: new Set() }); }
  /** The way he came before the search began: three things between the station and his first hiding place. */
  lay(to: number) {
    const m = this.m, h = m.world.hides[to], left = m.nav.distAt(m.field, h.ox, h.oz); let { x, z } = m.world.spawns.friends[0], d = m.nav.distAt(m.field, x, z); const all = d - left; let n = 1; if (!(all > 60)) return;
    for (let i = 0; i < 4000 && n < 4; i++) { const w = m.nav.steer(m.field, x, z), g = Math.hypot(w.x - x, w.z - z); if (g < 0.01) break; const k = Math.min(1, 1 / g); x += (w.x - x) * k; z += (w.z - z) * k; d = m.nav.distAt(m.field, x, z); if (d - left < all * (1 - n / 4) - 0.5) { this.drop(x, z, to, -m.tracker.delay - (4 - n) * 90); n++; } }
  }
  /** Something of his that this player could pick up. */
  near(p: MPlayer) { return this.list.findIndex(c => !c.taken && c.told.has(p.id) && Math.hypot(c.x - p.st.x, c.z - p.st.z) < CLUE.reach && p.st.y < 1.2); }
  take(p: MPlayer, i: number) {
    const m = this.m, c = this.list[i], h = m.world.hides[c.to], [name, note] = CLUES[c.kind], ago = Math.round(m.t - c.at), place = m.world.areaName(h.ox, h.oz); c.taken = true; m.stats.clues++; p.clues++; m.toFriends({ k: 'clue', i, kind: -1, x: c.x, z: c.z });
    // what fell last says most; older things only say which way he went
    const last = !this.list.some(q => q.at > c.at + 1 && m.t - q.at >= m.tracker.delay), x = last ? h.ox : (h.ox + c.x) / 2, z = last ? h.oz : (h.oz + c.z) / 2;
    m.toFriends({ k: 'toast', title: `${p.name.toUpperCase()} FOUND ${name.toUpperCase()}`, text: `${note} ${ago > 170 ? `${Math.round(ago / 60)} minutes old.` : `${ago} seconds old.`} The tracks lead ${last ? `to a place ${h.label}, ${place}.` : `towards ${place}.`}`, tone: 'good' }); m.toFriends({ k: 'mark', id: 'clue', by: 'His tracks', x: Math.round(x), z: Math.round(z), kind: 'clue', ttl: CLUE.ttl });
  }
  /** What the player they now watch has found lying around. */
  show(w: { id: string; of: string }) { this.list.forEach((c, i) => { if (!c.taken && c.told.has(w.of)) this.m.tell(w.id, { k: 'clue', i, kind: c.kind, x: c.x, z: c.z }); }); }
  /** After a reconnect everything in sight is told again. */
  forget(id: string) { for (const c of this.list) c.told.delete(id); }
  tick() {
    const m = this.m; if (m.t < HEAD_START || m.lost.found) return; if (this.ticks++ % 10 === 0) for (let i = 0; i < this.list.length; i++) { const c = this.list[i]; if (c.taken || m.t - c.at < m.tracker.delay) continue; for (const f of m.friends) if (f.connected && !c.told.has(f.id) && Math.hypot(f.st.x - c.x, f.st.z - c.z) < (f.role === 'tracker' ? CLUE.tracker : CLUE.see)) { c.told.add(f.id); m.ev(f, { k: 'clue', i, kind: c.kind, x: c.x, z: c.z }); } }
    if (m.t >= this.nextRing) this.ring();
  }
  /** His dad calls him. Whoever is close enough hears it ring. Once the anomaly has learned enough, it can sound like a phone as well. */
  ring() {
    const m = this.m, R = m.rain ? RINGS.rain : RINGS.range, [a, b] = RINGS.pause; this.nextRing = m.t + a + Math.random() * (b - a); let at = m.lost.at; const far = !m.friends.some(f => Math.hypot(f.st.x - at.x, f.st.z - at.z) < R * 1.6);
    if (far) { const f = m.up.find(q => !q.bot); if (!f || m.haunt.phase < 3 || Math.random() > 0.35) return; const c = m.world.hides.filter(h => { const d = Math.hypot(h.ox - f.st.x, h.oz - f.st.z); return d > 18 && d < R * 0.8; }); if (!c.length) return; const h = pick(c); at = { x: h.ox, z: h.oz }; }
    /* an echo between the houses: it says where to look, not behind which wall */ const dx = (Math.random() - 0.5) * 6, dz = (Math.random() - 0.5) * 6;
    for (const f of m.players) if (f.connected && f.st.down < 2 && Math.hypot(f.st.x - at.x, f.st.z - at.z) < R) { const his = f === m.boy; if (his && far) continue; m.ev(f, { k: 'sfx', s: 'phone', x: Math.round(at.x + (his ? 0 : dx)), z: Math.round(at.z + (his ? 0 : dz)) }); if (!this.heard.has(f.id)) { this.heard.add(f.id); m.ev(f, { k: 'toast', title: his ? 'YOUR PHONE IS RINGING' : 'A PHONE IS RINGING', text: his ? `It is dad. Everybody within ${R} metres hears it, and so does the shapeshifter.` : 'His dad is calling him. Follow the sound before it stops.', tone: 'dad' }); } }
  }
}
