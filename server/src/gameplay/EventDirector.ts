import { HEAD_START } from '../../../shared/constants';
import { CROSS, LONG } from '../../../shared/world';
import { angDiff } from '../../../shared/rng';
import { pick, type Match } from './Match';

/** Picks funny-but-fair random events that make sense for the current situation. */
export class EventDirector {
  jamUntil = 0; private next = HEAD_START + 20; private last = ''; private together = 0; private togetherCd = 0; private yawRef = 0; private turnCd = 0;
  readonly log: string[] = [];
  constructor(private m: Match) {}

  tick() {
    const m = this.m, e = m.elrich.st; if (m.t < HEAD_START) return;
    // friends accidentally searching the same road
    const f = m.friends.filter(p => p.connected); const close = f.some((a, i) => f.some((b, j) => j > i && Math.hypot(a.st.x - b.st.x, a.st.z - b.st.z) < 14));
    this.together = close && m.t > m.spottedUntil + 10 ? this.together + 1 / 30 : 0; if (this.together > 18 && m.t > this.togetherCd) { this.togetherCd = m.t + 90; this.note('same-road'); m.toFriends({ k: 'toast', title: 'GENIUS SEARCH PATTERN', text: 'You are all searching the same road. Maybe split up?', tone: 'funny' }); }
    // a location update lands exactly as Elrich changes direction
    if (Math.hypot(e.vx, e.vz) > 2) { const y = Math.atan2(e.vx, e.vz); if (Math.abs(angDiff(y, this.yawRef)) > 2.3 && m.t > this.turnCd && m.nextLoc - m.t > 8 && m.nextLoc - m.t < 22 && m.stats.locationUpdates > 0) { this.turnCd = m.t + 80; if (Math.random() < 0.5) { this.note('turned'); m.shareLocation(); } } this.yawRef += angDiff(y, this.yawRef) * 0.03; }
    if (m.t < this.next) return; this.next = m.t + 24 + Math.random() * 18;
    const pool = Object.keys(this.events).filter(k => k !== this.last).sort(() => Math.random() - 0.5); for (const k of pool) if (this.events[k]()) { this.last = k; this.note(k); return; }
  }
  private note(k: string) { this.log.push(k); this.m.stats.events++; }
  private atJunction() { const e = this.m.elrich.st; return CROSS.some(c => Math.abs(c - e.x) < 11) && LONG.some(z => Math.abs(z - e.z) < 13); }

  private events: Record<string, () => boolean> = {
    dadAgain: () => { const m = this.m; if (m.stats.locationUpdates < 1 || m.nextLoc - m.t < 9) return false; m.toFriends({ k: 'toast', title: 'DAD FORWARDED A LOCATION', text: '"Beta, WhatsApp was loading. Here it is." It is even older than usual.', tone: 'dad' }); m.shareLocation(m.tracker.delay * 0.5); return true; },
    wrongWay: () => { const m = this.m, p = pick(m.friends), a = pick(m.world.areas); m.ev(p, { k: 'toast', title: 'HELPFUL UNCLE', text: `"Tall boy with a bag? He went to ${a.name}, one hundred percent." He sounds very sure.`, tone: 'funny' }); m.toFriends({ k: 'mark', id: 'npc', by: 'Helpful uncle', x: a.x, z: a.z, kind: 'npc', ttl: 35 }); return true; },
    dog: () => { const m = this.m, e = m.elrich.st; if (m.dog || e.hidden >= 0 || e.x < 70 || e.ride > 0) return false; const back = Math.atan2(e.vx, e.vz) + Math.PI, x = e.x + Math.sin(back) * 14, z = e.z + Math.cos(back) * 14; m.dog = { x, z, yaw: 0, until: m.t + 13, bitten: false }; m.ev(m.elrich, { k: 'toast', title: 'STREET DOG', text: 'It does not like your bag. Run, or hide!', tone: 'bad' }); m.ev(m.elrich, { k: 'sfx', s: 'dog' }); return true; },
    mistake: () => { const m = this.m, o = { x: 0, z: 0, yaw: 0 }; for (const f of m.friends.filter(q => q.connected && !q.bot && q.seesUntil < m.t)) { const n = m.ambient.people(m.night).find(q => { if (q.female || q.loop < 0) return false; m.ambient.npcAt(q, m.t, o); const d = Math.hypot(o.x - f.st.x, o.z - f.st.z); return d > 6 && d < 45 && m.world.raycast(f.st.x, 1.6, f.st.z, o.x, 1.2, o.z) >= 1; }); if (n) { m.ev(f, { k: 'mistake', npc: n.id, ms: 6500 }); return true; } } return false; },
    offer: () => { const m = this.m, e = m.elrich.st; if (e.hidden >= 0 || m.cash < 20 || e.ride > 0 || !m.world.onRoad(e.x, e.z)) return false; m.offerUntil = m.t + 9; m.ev(m.elrich, { k: 'offer', ms: 9000 }); return true; },
    jam: () => { const m = this.m; this.jamUntil = m.t + 11; m.toFriends({ k: 'jam', ms: 11000 }); m.toFriends({ k: 'toast', title: 'HEAVY TRAFFIC', text: 'The road is jammed. Use the lanes and alleys to move faster.', tone: 'bad' }); return true; },
    clue: () => { const m = this.m, l = m.locations[m.locations.length - 1]; if (!l) return false; m.toFriends({ k: 'toast', title: 'CHAIWALA', text: `"Haan, one tired boy asked for water near ${l.area}. That was a while ago."`, tone: 'info' }); return true; },
    confused: () => { const m = this.m; if (!this.atJunction() || m.elrich.st.hidden >= 0) return false; m.ev(m.elrich, { k: 'confused', ms: 7000 }); m.ev(m.elrich, { k: 'toast', title: 'WHICH WAY?', text: 'Every road looks the same. Your sense of direction is recalculating.', tone: 'funny' }); return true; },
    train: () => { const m = this.m; const text = pick(['The Churchgate fast local on platform number one is late by fifteen minutes. The inconvenience is deeply regretted.', 'Attention please. The next train to arrive on platform number two does not halt anywhere useful.', 'Passengers are requested to stop looking for their friend and stand behind the yellow line.']); m.toFriends({ k: 'announce', text }); m.ev(m.elrich, { k: 'sfx', s: 'trainhorn' }); return true; },
  };
}
