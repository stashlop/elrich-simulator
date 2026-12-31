import { ANIM, REACH } from '../../../shared/constants';
import { ELRICH } from '../../../shared/types';
import { Body } from './Body';
import { pick, type Match, type MPlayer } from './Match';

/** Metres from the door that he never gets closer to alone: he does not know which house it is. */
const NEVER = 95;
/** In no hiding place that there is. */
const AWAY = 1e6;

/** Elrich, whom nobody plays. Lost and scared, he goes from one hiding place to the next until somebody takes his hand; from then on he follows. */
export class Lost {
  readonly body: Body; leader: MPlayer | null = null; /** The motorbike he sits on, behind whoever leads him, or -1. */ on = -1; found = false; bubble: { text: string; until: number } | null = null; private until: number; private spot = -1; private used: number[] = []; private alone = 0; private shy = 0; private near = 0; /** Metres until something falls out of his bag. */ private loses = -1;
  constructor(private m: Match) {
    if (m.dawn) { /* he is asleep in his friend's house */ const d = m.dest; this.body = new Body(m, d.doorX, d.doorZ); this.st.hidden = AWAY; this.until = 1e9; return; }
    // well on his way already when the search begins, always in some hiding place
    const D0 = m.D0, ok = m.world.hides.filter(h => { const d = m.nav.distAt(m.field, h.ox, h.oz); return d > D0 * 0.45 && d < D0 * 0.72; }), h = pick(ok.length ? ok : m.world.hides); this.body = new Body(m, h.ox, h.oz); this.enter(h.id); this.until = 18 + Math.random() * 14; m.clues.lay(h.id);
  }
  get st() { return this.body.st; }
  /** Where he is for the record: in front of the hiding place, not inside it. */
  get at() { const h = this.st.hidden >= 0 && !this.m.dawn ? this.m.world.hides[this.st.hidden] : null; return h ? { x: h.ox, z: h.oz } : this.st; }
  get anim() { return this.on >= 0 ? ANIM.pillion : this.found && !this.leader ? ANIM.crouchIdle : this.body.anim; }
  private say(text: string) { if (!this.bubble || this.bubble.until < this.m.t) this.bubble = { text, until: this.m.t + 3.5 }; }
  private enter(id: number) { const h = this.m.world.hides[id], s = this.st; this.body.place(h.x, h.z); s.hidden = id; this.spot = -1; this.near = 0; this.used = [...this.used, id].slice(-6); this.until = this.m.t + 30 + Math.random() * 25; }
  private leave() { const p = this.at; if (this.st.hidden < 0) return; this.st.hidden = -1; this.body.place(p.x, p.z); }
  /** The next place: a street or two away, and usually a little closer to home. */
  private choose(far = false) {
    const { m } = this, s = this.at, now = m.nav.distAt(m.field, s.x, s.z); let best = -1e9; this.spot = -1;
    for (const h of m.world.hides) { const d = Math.hypot(h.ox - s.x, h.oz - s.z); if (d < (far ? 70 : 40) || d > 150 || this.used.includes(h.id)) continue; const left = m.nav.distAt(m.field, h.ox, h.oz); if (left > 1e8 || left < NEVER) continue; const q = Math.random() * 70 - Math.abs(now - left - (now < NEVER + 90 ? -40 : 30)) + (far ? Math.min(60, ...m.up.map(f => Math.hypot(f.st.x - h.ox, f.st.z - h.oz))) * 2 : 0); if (q > best) { best = q; this.spot = h.id; } }
    if (this.spot < 0) { this.used = []; this.until = m.t + 5; } else this.loses = 9 + Math.random() * 20;
  }
  /** Behind his leader on a motorbike, for as long as they ride it. */
  private riding(L: MPlayer | null): boolean {
    const { m, st: s } = this; if (this.on < 0) { const i = L?.st.bike ?? -1, b = m.bikes[i]; if (!L || !b || b.back || L.st.back || Math.hypot(L.st.vx, L.st.vz) > 3 || Math.hypot(L.st.x - s.x, L.st.z - s.z) > 3) return false; this.on = i; b.back = ELRICH; m.bikeNews(i); }
    const b = m.bikes[this.on]; if (!L || L.st.bike !== this.on) { if (b.back === ELRICH) { b.back = ''; m.bikeNews(this.on); } this.on = -1; const y = s.y; m.aside(s, -1); this.body.place(s.x, s.z); s.y = y; return false; }
    const r = L.st; s.x = r.x; s.y = r.y; s.z = r.z; s.vx = r.vx; s.vz = r.vz; s.yaw = r.yaw; return true;
  }
  /** Somebody has him by the hand. */
  take(p: MPlayer) { const first = !this.found; this.leave(); this.leader = p; this.found = true; this.alone = 0; this.spot = -1; this.bubble = null; this.say(first ? 'It has my face... It has MY face!' : 'Do not let go again!'); return first; }

  tick() {
    const { m, body, st: s } = this, H = m.haunt, danger = H.near(s.x, s.z);
    if (this.found) {
      const L = this.leader; if (L && (L.st.down || !L.connected)) { this.leader = null; this.say('No no no no...'); } if (this.riding(this.leader)) { if (danger < 14) this.say('Faster! It is here!'); return; }
      if (this.leader) { const f = this.leader.st, d = Math.hypot(f.x - s.x, f.z - s.z); if (d > 2.4) { if (!body.go(f.x, f.z, d > 9 ? 7.5 : d > 4 ? Math.max(3.9, Math.min(7.2, Math.hypot(f.vx, f.vz) + 0.8)) : 3.5) && d > 60) this.leader = null; } else body.look(f.x, f.z); if (danger < 14) this.say('It is here!'); return; }
      body.still(); if (m.up.some(f => Math.hypot(f.st.x - s.x, f.st.z - s.z) < 18)) this.alone = 0; else if ((this.alone += 1 / 30) > 14) { this.found = false; this.choose(true); m.ranOff(); }
      return;
    }
    if (s.hidden >= 0) { if (m.t > this.until && danger > 22 && !m.up.some(f => f.hold2?.spot === s.hidden)) { this.leave(); this.choose(); if (this.spot < 0) this.enter(this.used[this.used.length - 1] ?? 0); } return; }
    // a torch in his face: he stops and stares, and somebody can reach him
    const f = m.up.find(q => q.seesUntil > m.t && Math.hypot(q.st.x - s.x, q.st.z - s.z) < 9); if (f && this.shy < 6 && danger > 16) { this.shy += 1 / 30; body.look(f.st.x, f.st.z); this.say(pick(['Who is that?', 'Are you... real?', 'Say my name!'])); return; } if (!f) this.shy = Math.max(0, this.shy - 1 / 60);
    if (this.spot < 0) { this.choose(); if (this.spot < 0) return body.still(); }
    // close enough: some entrances are too narrow to stand right in front of
    const h = m.world.hides[this.spot], d = Math.hypot(h.ox - s.x, h.oz - s.z); this.near = d < 4.5 ? this.near + 1 / 30 : 0; if (d < 1.3 || this.near > 4) return this.enter(this.spot); const px = s.x, pz = s.z; if (!body.go(h.ox, h.oz, danger < 30 ? 5 : 1.55, 260)) this.spot = -1; else if (this.loses > 0 && (this.loses -= Math.hypot(s.x - px, s.z - pz)) <= 0) m.clues.drop(s.x, s.z, h.id);
  }
  reachable(p: MPlayer) { const s = this.st; return s.hidden < 0 && this.on < 0 && this.leader !== p && Math.hypot(s.x - p.st.x, s.z - p.st.z) < REACH && this.m.world.raycast(p.st.x, p.st.y + 1.2, p.st.z, s.x, s.y + 0.9, s.z) >= 1; }
}
