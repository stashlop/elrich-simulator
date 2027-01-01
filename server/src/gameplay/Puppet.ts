import { ANIM, BTN, DT, HEAD_START, LIGHT, SPEED, VIEW_RANGE } from '../../../shared/constants';
import { CHAOS } from '../../../shared/chaos';
import { ELRICH, type ShifterHud } from '../../../shared/types';
import { clamp } from '../../../shared/rng';
import type { Haunt } from './Haunt';
import type { Match, MPlayer } from './Match';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
type Why = keyof typeof CHAOS.wait;

/**
 * Chaos: the anomaly in the hands of a player. It is the same anomaly with the same body, levels and weaknesses, only that a person decides
 * where it goes, whose face it has on and when it hunts. Without that person, `Haunt` goes on by itself.
 */
export class Puppet {
  /** Whose face it takes on next: nobody's, Elrich's or that of a friend. */ face = ''; /** When the hunt is over. */ ends = 0; torch = true; /** When it can call again. */ calls = 0; private from = 0; private masked = false; private told = new Set<string>();
  constructor(private m: Match, private h: Haunt, readonly p: MPlayer) { h.next = HEAD_START + CHAOS.wait.first; }
  private tell(title: string, text: string, tone: 'info' | 'good' | 'bad' = 'info') { this.m.ev(this.p, { k: 'toast', title, text, tone }); }
  /** Explained once, when it happens for the first time. */
  private once(key: string, title: string, text: string) { if (this.told.has(key)) return; this.told.add(key); this.tell(title, text); }

  /** Why it cannot take shape here and now. Whoever hides does not count, or this would say where they are. */
  get no(): ShifterHud['no'] {
    const { m, h } = this, s = this.p.st; if (m.t < h.next) return 'wait'; const c = m.side.filter(f => f.connected && f.st.down < 2 && f.st.hidden < 0);
    if (c.some(f => h.gap(f) < CHAOS.near)) return 'near'; return c.some(f => h.gap(f) < CHAOS.seen && h.facing(f, 1) && (m.world.raycast(f.st.x, f.st.y + (f.st.down ? 0.5 : 1.6), f.st.z, s.x, s.y + 1.5, s.z) >= 1)) ? 'seen' : undefined;
  }
  /** `x`: 0 is its own shape, 1 Elrich, then the friends. Only mist can change its mind. */
  shape(x?: number) { const f = this.m.friends[(x ?? 0) - 2]; if (this.h.here) return; if (x === 0) this.face = ''; else if (x === 1) this.face = ELRICH; else if (f) this.face = f.id; }
  /** Out of the mist, or back into it. */
  turn() {
    const { m, h, p } = this; if (h.here) { if (h.mode !== 'hunt' && h.stunned < m.t) this.gone('left'); return; } const no = this.no; if (no) { if (no !== 'wait') this.tell(no === 'near' ? 'TOO CLOSE' : 'SOMEBODY IS LOOKING', no === 'near' ? 'You need ten metres of empty street around you to take shape.' : 'Nobody may see you take shape. Go round a corner.', 'bad'); return; }
    if (this.face !== ELRICH && !m.friends.some(f => f.id === this.face)) this.face = ''; h.mode = this.face ? 'mimic' : 'stalk'; h.mask = this.face || ELRICH; this.from = m.t; h.begin(); this.torch = this.face !== ELRICH; p.st.stamina = 100; if (this.face === ELRICH) m.shuffle(); if (!this.face) h.barked();
    if (this.face) this.once('mask', 'YOU HAVE A FACE NOW', `Anybody who holds a light on you for ${CHAOS.mask} seconds burns it off. Left click: hunt.`); else this.once('own', 'EVERYBODY CAN SEE WHAT YOU ARE', 'In this shape a hunt starts at once and lasts longer. Left click: hunt.');
  }
  /** Back to mist, for so long. Time passes faster while they talk. */
  gone(why: Why) {
    const { m, h } = this; if (!h.here) return; const hunted = h.mode === 'hunt'; h.fade(why === 'burned', hunted || m.t - this.from > 12); h.next = m.t + CHAOS.wait[why] * CHAOS.pace[m.settings.level ?? 'normal']; this.p.hold2 = null; this.p.safeUntil = 0;
    if (why === 'burned') this.tell('THEY BURNED YOU AWAY', 'Too much light. Get somebody who is alone, or come from behind.', 'bad'); else if (why === 'bell') this.tell('THE BELL', 'Nothing like you can stand it. It tore you apart.', 'bad'); else if (why === 'missed') this.once('missed', 'YOU LOST THEM', 'A hunt does not last long. Start the next one from closer by.');
  }
  hunt() { const { m, h } = this; if (!h.here || h.mode === 'hunt' || h.stunned > m.t) return; h.rush(this.near(), CHAOS.delay[h.mode === 'mimic' ? 'mask' : 'own']); }
  /** A hunt has begun, whether they wanted it or the light did. */
  began(mask: boolean, delay: number) { this.masked = mask; this.ends = this.m.t + delay + CHAOS.secs[mask ? 'mask' : 'own']; this.p.hold2 = null; }
  /** Somebody reached for the hand of what they thought was a friend. */
  spring(f: MPlayer) { const { m, h } = this; if (h.mode !== 'mimic' || !h.free(f)) return; m.stats.fooled++; h.rush(f, 0.2); this.bite(f); }
  /** With the voice of a friend, from right where it is. */
  call() { const { m, h } = this, f = this.near(); if (m.t < this.calls || !f) return; const s = this.p.st; if (!h.parrot(f, s.x, s.z, h.here && h.mode === 'mimic' ? h.mask : '')) return; this.calls = m.t + CHAOS.call; this.tell('', m.side.some(q => Math.hypot(q.st.x - s.x, q.st.z - s.z) < 45) ? 'You call out with a voice they know.' : 'You call out. Nobody is close enough to hear it.'); }
  private near(): MPlayer | null { const { m, h } = this; return m.prey.filter(f => h.free(f)).sort((a, b) => h.gap(a) - h.gap(b))[0] ?? null; }
  private bite(f: MPlayer) {
    const { m, h } = this; m.caught(f); if (m.over) return; const q = this.near(); if (h.phase > 3 && q && h.gap(q) < 20) { this.ends = Math.max(this.ends, m.t + 7); h.wait = m.t + 1.2; h.choked = false; h.burn = 0; } else this.gone('caught');
  }
  /** Holding E in front of a hiding place: whoever is in there comes out. It looks exactly like a friend who searches it. */
  private flush() {
    const { m, h, p } = this, s = p.st, spot = h.here && h.mode !== 'hunt' && p.b & BTN.interact && Math.hypot(s.vx, s.vz) < 1.2 ? m.nearHide(p) : -1; if (spot < 0) { p.hold2 = null; return; } if (p.hold2?.spot !== spot) p.hold2 = { spot, mate: '', p: 0 }; if (p.hold2.p < 0) return; p.hold2.p += DT / CHAOS.flush; m.act(p, ANIM.search, 0.3); if (p.hold2.p < 1) return; p.hold2.p = -1;
    const c = m.side.filter(f => f.st.hidden === spot), L = m.lost, him = !m.boy && L.st.hidden === spot; for (const f of c) { m.unhide(f); f.safeUntil = Math.max(f.safeUntil, m.t + 1); m.ev(f, { k: 'toast', title: 'IT PULLS YOU OUT', text: 'Run!', tone: 'bad' }); } if (him) L.flee();
    this.tell('', c.length || him ? `${[...c.map(f => f.name), ...(him ? ['Elrich'] : [])].join(' and ')} was in there.` : 'Empty.', c.length || him ? 'good' : 'info');
  }
  tick() {
    const { m, h, p } = this, s = p.st; if (!h.here) { h.next -= DT * m.ears.pull; h.lit = 0; } else {
      h.look(); const L = h.lights(); h.lit = L.length; if (L.length) h.burn += DT * (h.mode === 'mimic' ? 1 : L.reduce((n, f) => n + (f.role === 'keeper' ? LIGHT.keeper : 1), 0)); else h.burn = Math.max(0, h.burn - DT * 0.3); for (const f of L) f.burned += DT;
      if (h.mode === 'mimic') { if (h.mask === ELRICH) h.looked(); if (h.burn >= CHAOS.mask) { this.tell('YOUR FACE IS GONE', 'They held their light on you for too long. Now they know.', 'bad'); h.rush(L[0] ?? this.near(), 0.8); h.burn = 0; } }
      else if (h.burn >= h.tough) { m.stats.burned++; m.toFriends({ k: 'toast', title: 'IT BURNED AWAY', text: 'The light drove it off. It will be back.', tone: 'good' }); this.gone('burned'); }
      if (h.mode === 'hunt') { h.choke(L); const f = this.near(); h.target = f; if (m.t >= this.ends) this.gone('missed'); else if (f && h.stunned < m.t && h.wait < m.t && h.gap(f) < CHAOS.reach && Math.abs(f.st.y - s.y) < 1.5 && h.sight(f)) this.bite(f); else if (!m.boy && h.stunned < m.t && h.wait < m.t && m.lost.grabbable(s)) { m.drag(); if (!m.over) this.gone('caught'); } }
    }
    this.flush(); this.body();
  }
  /** What it is decides how it moves. Sent along with everything else, so that the player's own game moves the same way. */
  body() {
    const { m, h, p } = this, s = p.st, mode = h.mode; s.frozen = m.t < HEAD_START || (h.here && (h.stunned > m.t || (mode === 'hunt' && h.wait > m.t))); s.wild = mode === 'gone' || mode === 'hunt'; if (mode !== 'mimic') { s.stamina = 100; s.tired = false; }
    s.speedMul = mode === 'gone' ? CHAOS.mist / SPEED.friendJog : mode === 'hunt' ? mix(CHAOS.hunt[0], CHAOS.hunt[1], h.anger) * (h.lit ? LIGHT.slow : 1) / SPEED.friendJog : mode === 'mimic' && h.mask === ELRICH ? SPEED.jog / SPEED.friendJog : 1;
  }
  /** Elrich as it sees him: only with its own eyes, and never through a wall. */
  spies() { const { m, p } = this, e = m.lost.st, s = p.st, d = Math.hypot(e.x - s.x, e.z - s.z); return e.hidden < 0 && d < VIEW_RANGE && m.world.raycast(s.x, s.y + 1.6, s.z, e.x, e.y + 1.4, e.z) >= 1; }
  hud(): ShifterHud {
    const { m, h } = this, r = (v: number) => Math.round(clamp(v, 0, 999) * 10) / 10, mode = h.mode, no = mode === 'gone' ? this.no : undefined;
    return { as: mode === 'gone' ? 'mist' : mode === 'mimic' ? 'mask' : mode === 'hunt' ? 'hunt' : 'own', face: mode === 'mimic' ? h.mask : mode === 'gone' ? this.face : '', left: r(mode === 'gone' ? h.next - m.t : mode === 'hunt' ? this.ends - m.t : 0), burn: mode === 'gone' ? 0 : Math.round(clamp(h.burn / (mode === 'mimic' ? CHAOS.mask : h.tough), 0, 1) * 50) / 50, call: r(this.calls - m.t), stun: h.stunned > m.t, lit: h.lit > 0, ...(no ? { no } : {}) };
  }
  /** What somebody who was hunted by a face is told. */
  get wore() { return this.masked; }
}
