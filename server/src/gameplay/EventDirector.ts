import { HEAD_START } from '../../../shared/constants';
import { pick, type Match } from './Match';

/** Things that happen in the dark between two visits of the anomaly. Most are harmless, and nobody can be sure which. */
export class EventDirector {
  private next = HEAD_START + 9; private last = ''; readonly log: string[] = [];
  constructor(private m: Match) {}
  tick() {
    const m = this.m; if (m.t < HEAD_START || m.t < this.next) return; this.next = m.t + (14 + Math.random() * 15) * (1 - m.haunt.anger * 0.35); if (m.haunt.mode === 'hunt') return;
    const pool = Object.keys(this.events).filter(k => k !== this.last).sort(() => Math.random() - 0.5); for (const k of pool) if (this.events[k]()) { this.last = k; this.log.push(k); m.stats.events++; return; }
  }
  private one() { const c = this.m.prey.filter(f => !f.bot); return c.length ? pick(c) : null; }
  private behind(d: number) { const f = this.one(); if (!f) return null; const a = f.camYaw + Math.PI + (Math.random() - 0.5) * 1.2; return { f, x: f.st.x + Math.sin(a) * d, z: f.st.z + Math.cos(a) * d }; }

  readonly events: Record<string, () => boolean> = {
    dadAgain: () => { const m = this.m; if (!m.searching || m.stats.locationUpdates < 1 || m.nextLoc - m.t < 9) return false; m.toFriends({ k: 'toast', title: 'DAD FORWARDED A LOCATION', text: '"Beta, WhatsApp was loading. Here it is." It is even older than usual.', tone: 'dad' }); m.shareLocation(m.tracker.delay * 0.5); return true; },
    unknown: () => { const m = this.m; if (m.lost.found) return false; const a = pick(m.world.areas); m.toFriends({ k: 'toast', title: 'UNKNOWN NUMBER', text: `"${pick(m.chaos ? ['I can see your friend.', 'One of you is not who you think.', 'Ask him what his mother is called.'] : m.dawn ? ['I am standing at the lamp.', 'One of you is already here.', 'It is warm in here. Come in.'] : ['I can see your friend.', 'He is with me now.', 'He keeps calling your names.'])} ${a.name}. ${pick(['Come alone.', 'Come quickly.', 'Switch your torch off.'])}"`, tone: 'bad' }); m.toFriends({ k: 'mark', id: 'npc', by: 'Unknown number', x: a.x, z: a.z, kind: 'npc', ttl: 35 }); return true; },
    clue: () => { const m = this.m, l = m.locations[m.locations.length - 1]; if (!l || !m.searching) return false; m.toFriends({ k: 'toast', title: 'NIGHT WATCHMAN', text: `"A tall boy, near ${l.area}. A while ago. Somebody was walking right behind him."`, tone: 'info' }); return true; },
    blackout: () => { const m = this.m; if (m.haunt.phase < 3) return false; m.toAll({ k: 'blackout', ms: 9000 }); m.toFriends({ k: 'toast', text: 'The street lights go out, one after another.', tone: 'bad' }); return true; },
    glimpse: () => {
      const m = this.m, f = this.one(); if (!f || m.haunt.here) return false; for (let i = 0; i < 14; i++) { const a = f.camYaw + (Math.random() - 0.5) * 1.1, r = 13 + Math.random() * 14, k = m.nav.idx(f.st.x + Math.sin(a) * r, f.st.z + Math.cos(a) * r); if (m.nav.blocked[k]) continue; const p = m.nav.pos(k); if (m.world.raycast(f.st.x, 1.6, f.st.z, p.x, 1.4, p.z) < 1) continue; m.ev(f, { k: 'glimpse', x: p.x, z: p.z, ms: 650 }); return true; } return false;
    },
    whisper: () => { if (this.m.haunt.phase < 2) return false; const m = this.m, q = this.behind(3); if (!q) return false; m.ev(q.f, { k: 'sfx', s: 'whisper', x: q.x, z: q.z }); m.ev(q.f, { k: 'whisper', text: pick([`${q.f.name}...`, 'Peeche dekho.', 'One of you is not a friend.', ...(m.dawn ? ['Five o’clock never comes.', 'There is no first train.'] : ['He is not lost. You are.', 'Why did you leave him at the station?'])]) }); return true; },
    called: () => { const m = this.m; if (m.haunt.phase < 2 || m.haunt.here) return false; const q = this.behind(15); return !!q && m.haunt.parrot(q.f, q.x, q.z); },
    steps: () => { const q = this.behind(6); if (!q) return false; this.m.ev(q.f, { k: 'sfx', s: 'steps', x: q.x, z: q.z }); return true; },
    shutter: () => { const q = this.behind(11); if (!q) return false; this.m.ev(q.f, { k: 'sfx', s: 'shutter', x: q.x, z: q.z }); return true; },
    pebble: () => { const q = this.behind(5); if (!q) return false; this.m.ev(q.f, { k: 'sfx', s: 'stone', x: q.x, z: q.z }); return true; },
    crying: () => { const q = this.behind(22); if (!q) return false; this.m.ev(q.f, { k: 'sfx', s: 'crying', x: q.x, z: q.z }); return true; },
    dogs: () => { const m = this.m; m.toAll({ k: 'sfx', s: 'howl' }); m.toFriends({ k: 'toast', text: 'Every dog in the street starts howling. Then all of them stop.', tone: 'info' }); return true; },
    train: () => { this.m.toAll({ k: 'announce', text: pick(['Attention please. The train on platform number two does not stop here any more.', 'Passengers are requested not to answer when somebody calls their name.', 'One passenger is waiting on platform number three. There is no platform number three.']) }); return true; },
  };
}
