import { PHASE, ANIM, DT, FLASH, HEAD_START, HEAR, LIGHT, RAIN } from '../../../shared/constants';
import { DAWN, hourAt } from '../../../shared/dawn';
import { CHAOS } from '../../../shared/chaos';
import { ELRICH } from '../../../shared/types';
import { PHOTO, type Shot } from '../../../shared/photos';
import { angDiff, clamp } from '../../../shared/rng';
import { Body } from './Body';
import { Puppet } from './Puppet';
import { pick, type Match, type MPlayer } from './Match';

export type HauntMode = 'gone' | 'stalk' | 'mimic' | 'hunt';
/** How far into its anger it starts the night. Nightmare begins a whole level higher as well (`PHASE.first`). */
const LEVEL = { easy: 0.09, normal: 0.26, hard: 0.47, nightmare: 0.56 } as const;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The anomaly. It is not in the world all the time: it appears somewhere out of sight, creeps up on whoever is most alone, or waits
 * looking exactly like Elrich, and then it hunts. Torches held on it slow it and burn it away; a camera flash stops it for a moment.
 * It hears people talk: that brings it back sooner, draws it to whoever is loudest, and gives hiding places away.
 */
export class Haunt {
  readonly body: Body; mode: HauntMode = 'gone'; target: MPlayer | null = null; next = HEAD_START + 20 + Math.random() * 14; burn = 0; stunned = 0; lit = 0; /** Whose face it has on when it is not itself: Elrich, or in Chaos anybody. */ mask: string = ELRICH; /** Chaos: the player who decides what it does. */ readonly puppet: Puppet | null = null; /** Shown as Elrich: how far somebody is with believing it. */ alert = 0; believed = -99; /** What it says while it looks like Elrich. The real one never calls anybody over. */ bubble: { text: string; until: number } | null = null; private born = 0; private stared = 0; private lost = 0; wait = 0; private last: HauntMode = 'gone'; choked = false; /** Seconds of talking it has listened to on this visit. */ private heat = 0; /** Since when it has been standing outside a hiding place. */ private stood = 0; private called = false; private baited = 0; private seen = new Map<string, number>();
  constructor(private m: Match) { this.body = new Body(m, 0, 0); this.body.firm = RAIN.haunt / RAIN.wade; if (m.settings.level === 'nightmare') this.next = HEAD_START + 12 + Math.random() * 8; if (m.beast) this.puppet = new Puppet(m, this, m.beast); }
  /** The player who has it in hand right now. Somebody who lost the connection for longer leaves it to itself. */
  get by() { const p = this.puppet?.p; return p && (p.connected || p.gone < 8) ? this.puppet : null; }
  get st() { return this.body.st; }
  get here() { return this.mode !== 'gone'; }
  /** 0 at the start of an easy night, 1 at its worst. */
  get anger() { const m = this.m; return clamp((m.t - HEAD_START) / m.length * 0.85 + LEVEL[m.settings.level ?? 'normal'] + (m.lost.found ? 0.22 : 0), 0, 1); }
  /** How often it has come and gone. */ visits = 0;
  /** Which of its five levels it has reached. It gets there by coming back, or, until dawn, with every hour. */
  get phase() { const l = this.m.settings.level ?? 'normal'; if (this.m.dawn) return Math.min(PHASE.last, PHASE.first[l] + Math.max(0, hourAt(this.m.t))); return Math.min(PHASE.last, PHASE.first[l] + Math.floor(this.visits / PHASE.visits[l])); }
  /** How much light it takes to burn it away, in torch seconds. */
  get tough() { return (2.4 + 3.6 * this.anger + 0.7 * this.m.up.length) * (this.by ? CHAOS.tough[this.m.settings.level ?? 'normal'] : 1); }
  get anim() { const v = Math.hypot(this.st.vx, this.st.vz); return this.mode === 'mimic' ? (this.by ? this.m.animOf(this.by.p) : ANIM.idle) : this.stunned > this.m.t ? ANIM.tired : v < 0.3 ? ANIM.idle : v < 4.4 ? ANIM.creep : ANIM.sprint; }
  near(x: number, z: number) { return this.here && this.mode !== 'mimic' ? Math.hypot(this.st.x - x, this.st.z - z) : 1e9; }
  /** The server's own line-of-sight test decides who is told where it is. */
  shows(f: MPlayer) { return this.here && (this.seen.get(f.id) ?? -1) > this.m.t; }
  /** How near it feels, without saying where. */
  fear(f: MPlayer) { if (f.st.down === 2 || f === this.puppet?.p) return 0; if (!this.here) return this.by && this.m.t > HEAD_START && this.gap(f) < 13 ? /* mist has no shape, but the air turns cold */ 0.2 : 0; const d = Math.hypot(this.st.x - f.st.x, this.st.z - f.st.z), k = clamp(1.05 - d / 42, 0, 1) * (this.mode !== 'mimic' ? 1 : this.mask === ELRICH ? 0.45 : 0.3); return Math.round(Math.min(1, k + (this.mode === 'hunt' && this.target === f ? 0.3 : 0)) * 20) / 20; }

  sight(f: MPlayer, h = 1.5) { const s = this.st, p = f.st; return this.m.world.raycast(p.x, p.y + (p.down ? 0.5 : 1.6), p.z, s.x, s.y + h, s.z) >= 1; }
  facing(f: MPlayer, angle: number) { return Math.abs(angDiff(Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z), f.camYaw)) < angle; }
  /** Somebody who can be hurt right now. */
  free(f: MPlayer) { return f.connected && !f.st.down && f.st.hidden < 0 && f.safeUntil < this.m.t && f.st.ride <= 0; }
  leave(pause = 1, burned = false) {
    if (!this.here) return; if (this.by) return this.by.gone('bell'); const { m } = this; this.fade(burned); const crew = m.friends.length; this.next = m.t + mix(25, 9, this.anger) * (m.dawn ? DAWN.rest[Math.max(0, hourAt(m.t))] * DAWN.haste[m.settings.level ?? 'normal'] : 1) * pause * (crew < 3 ? 1.35 : crew > 4 ? 0.9 : 1) * (0.8 + Math.random() * 0.4);
  }
  /** It falls to dust. `counts`: this visit brings it closer to its next level. */
  fade(burned: boolean, counts = true) {
    const { m, st: s } = this, was = this.phase; if (counts) this.visits++; if (this.phase > was) m.toAll({ k: 'phase', p: this.phase }); for (const f of m.players) if (f === this.puppet?.p || this.shows(f) || Math.hypot(f.st.x - s.x, f.st.z - s.z) < 25) m.ev(f, { k: 'poof', x: s.x, y: s.y, z: s.z, burned });
    this.last = this.mode; this.mode = 'gone'; this.target = null; this.seen.clear(); this.alert = this.burn = 0; this.bubble = null;
  }
  /** A new visit: nothing of the last one counts any more. */
  begin() { this.born = this.m.t; this.burn = this.stared = this.lost = this.lit = this.alert = 0; this.stunned = this.wait = 0; this.choked = this.called = false; this.heat = this.stood = 0; this.bubble = null; }
  /** Somewhere a street away. `open` asks for a place the target can see; otherwise nobody may see it arrive. */
  arrive(f: MPlayer, open: boolean, body = this.body): boolean {
    const { m } = this, s = f.st, D = m.nav.field(s.x, s.z, 95); let best = -1e9, at: { x: number; z: number } | null = null;
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, r = open ? 20 + Math.random() * 18 : 24 + Math.random() * 26, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r, k = m.nav.idx(x, z); if (m.nav.blocked[k] || D[k] > 90) continue; const p = m.nav.pos(k); if (m.side.some(q => q.st.down < 2 && Math.hypot(q.st.x - p.x, q.st.z - p.z) < 15)) continue;
      const seen = m.side.some(q => q.st.down < 2 && Math.hypot(q.st.x - p.x, q.st.z - p.z) < 60 && m.world.raycast(q.st.x, 1.6, q.st.z, p.x, 1.4, p.z) >= 1); if (seen !== open) continue;
      const q = Math.random() * 14 - Math.abs(D[k] - r) + Math.cos(angDiff(a, f.camYaw)) * (open ? 16 : -16); if (q > best) { best = q; at = p; }
    }
    if (!at) return false; body.place(at.x, at.z); return true;
  }
  /** It prefers people who are on their own or who have talked a lot, and an engine can be heard from far away. */
  choose(from = this.m.prey): MPlayer | null { const m = this.m, c = from.filter(f => this.free(f)); let best = -1, to: MPlayer | null = null; for (const f of c) { const mate = Math.min(60, ...m.side.filter(q => q !== f && !q.st.down).map(q => Math.hypot(q.st.x - f.st.x, q.st.z - f.st.z))), q = 12 + mate + (f.st.bike >= 0 ? 25 : 0) + f.noise * 11 + Math.random() * 45; if (q > best) { best = q; to = f; } } return to; }
  appear(as?: 'stalk' | 'mimic', at?: MPlayer) {
    const { m } = this, f = at ?? this.choose(); if (!f) { this.next = m.t + 3; return; } const face = m.chaos ? this.face(f) : m.lost.found ? '' : ELRICH, mode = as ?? ((this.phase > 1 || this.visits > 1) && face && this.last !== 'mimic' && Math.random() < 0.3 + (m.wanted('mimic') ? 0.3 * clamp((m.t - HEAD_START) / 360, 0, 1) : 0) ? 'mimic' : 'stalk');
    if (!this.arrive(f, mode === 'mimic')) { this.next = m.t + 2.5; return; } this.mode = mode; this.mask = face || ELRICH; this.target = f; this.begin(); if (mode !== 'mimic') { this.barked(); if (f.noise > 2) this.tell(f); } if (mode === 'mimic') { m.shuffle(); this.st.yaw = Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z) + (Math.random() - 0.5); }
  }
  /** Chaos: the face that would fool this person: Elrich while he is lost, or a friend who is somewhere else. */
  private face(f: MPlayer) { const m = this.m, c = m.friends.filter(q => q !== f && q.connected && !q.st.down && Math.hypot(q.st.x - f.st.x, q.st.z - f.st.z) > 22).map(q => q.id); if (!m.lost.found && f !== m.boy) c.push(ELRICH); return c.length ? pick(c) : ''; }
  private warned = new Set<string>();
  /** Street dogs notice it first. Where they bark from is about where it comes from. */
  barked() {
    const { m, st: s } = this; if (Math.random() > 0.7) return; for (const f of m.side) { const x = s.x - f.st.x, z = s.z - f.st.z, d = Math.hypot(x, z); if (f.bot || !f.connected || f.st.down === 2 || d > 60) continue; const k = 0.55 + Math.random() * 0.2, j = () => (Math.random() - 0.5) * 8; m.ev(f, { k: 'sfx', s: 'bark', x: Math.round(f.st.x + x * k + j()), z: Math.round(f.st.z + z * k + j()) }); if (!this.warned.has(f.id)) { this.warned.add(f.id); m.ev(f, { k: 'toast', title: 'A DOG IS BARKING', text: 'They notice it before you do. It comes from about there.', tone: 'info' }); } }
  }
  private told = new Map<string, number>();
  /** Lets somebody know that their own voice gave them away. */
  private tell(f: MPlayer) { if ((this.told.get(f.id) ?? -99) + 8 > this.m.t) return; this.told.set(f.id, this.m.t); this.m.ev(f, { k: 'heard' }); }
  /** Who it hears best right now, out of everybody it could go for. */
  private heard(but?: MPlayer) { const { m, st: s } = this; return m.prey.filter(q => q !== but && this.free(q) && m.ears.from(q, s.x, s.z)).sort((a, b) => m.ears.of(b) - m.ears.of(a) - (this.gap(b) - this.gap(a)) * 0.02)[0] as MPlayer | undefined; }
  /** It calls somebody with a voice they know, from about where it stands. The one whose voice it is hears nothing. */
  parrot(f: MPlayer, x = this.st.x, z = this.st.z, as = '') {
    const m = this.m, c = m.friends.filter(q => q !== f); if (!c.length) return false; const of = c.find(q => q.id === as) ?? c.sort((a, b) => b.noise - a.noise + (Math.random() - 0.5) * 3)[0], say = pick(m.dawn ? [2, 3, 7] : [0, 2, 3, 7]), e = { k: 'parrot' as const, of: of.id, x: Math.round(x + (Math.random() - 0.5) * 7), z: Math.round(z + (Math.random() - 0.5) * 7), say };
    for (const q of m.players) if (q !== of && Math.hypot(q.st.x - x, q.st.z - z) < 45) m.ev(q, e); return true;
  }
  /** Somebody hid right in front of it. It comes to the place, stands there and listens, and one word is enough. False when it has nothing more to do here. */
  private outside(f: MPlayer): boolean {
    const { m, body } = this; if (this.mode !== 'hunt' || !f.connected || f.st.down || f.st.hidden < 0 || this.phase < HEAR.listen[m.settings.level ?? 'normal']) return false;
    if (!this.stood) { this.stood = m.t; m.ev(f, { k: 'toast', title: 'NOT A WORD', text: 'It is coming to where you hide, and it is listening.', tone: 'bad' }); }
    const d = this.gap(f); if (m.ears.of(f) > 0 && d < HEAR.hide) { this.tell(f); m.caught(f); this.stood = 0; this.leave(0.75); return true; }
    const other = m.prey.filter(q => q !== f && this.free(q)).sort((a, b) => this.gap(a) - this.gap(b))[0]; if (other && (this.gap(other) < 9 || this.lit)) { this.target = other; this.stood = this.lost = 0; return true; }
    if (m.t - this.stood > HEAR.stand + (d > 5 ? 4 : 0) || (d > 3.6 && !body.go(f.hideExit.x, f.hideExit.z, 3.4, 60))) return false; if (d <= 3.6) body.look(f.st.x, f.st.z); return true;
  }
  /** From now on it runs. */
  rush(f: MPlayer | null, delay = 0.7) {
    const { m, st: s } = this, was = this.mode; this.mode = 'hunt'; this.target = f; this.born = m.t; this.wait = m.t + delay; this.lost = 0; m.stats.hunts++; this.by?.began(was === 'mimic', delay); this.bubble = null;
    if (was === 'mimic') for (const q of m.side) if (this.shows(q)) { m.ev(q, { k: 'scare', s: 'reveal' }); m.ev(q, { k: 'toast', title: `THAT IS NOT ${this.mask === ELRICH ? 'ELRICH' : this.mask === q.id ? 'YOU' : (m.get(this.mask)?.name ?? 'YOUR FRIEND').toUpperCase()}`, text: m.dawn ? 'He is asleep at home. Run, or put your light on it!' : 'Run, or put your light on it!', tone: 'bad' }); }
    for (const q of m.players) if (Math.hypot(q.st.x - s.x, q.st.z - s.z) < 70) m.ev(q, { k: 'sfx', s: 'scream', x: s.x, z: s.z }); if (f && this.phase > 2 && Math.random() < 0.3) { f.torchDead = m.t + 3.5; m.ev(f, { k: 'toast', text: 'Your torch dies in your hand.', tone: 'bad' }); }
  }
  /** What a photo taken right now shows. Looking like Elrich it only counts where the flash gives it away as well, or a photo from far off would be a safe way to tell the two apart. */
  shot(f: MPlayer): Shot | null { const mask = this.mode === 'mimic', d = this.gap(f), off = Math.abs(angDiff(Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z), f.camYaw)); return !this.here || d > (mask ? FLASH.range : PHOTO.range) || off > PHOTO.view || !(this.sight(f) || (!mask && this.sight(f, 0.7))) ? null : { of: mask ? 'mimic' : 'anomaly', d, off, hunt: this.mode === 'hunt' }; }
  flash(f: MPlayer): boolean { if (!this.here || Math.hypot(this.st.x - f.st.x, this.st.z - f.st.z) > FLASH.range || !this.facing(f, 0.75) || !this.sight(f)) return false; if (this.mode !== 'hunt') this.rush(f, 0); this.stunned = this.m.t + FLASH.stun; this.burn += 1.4; return true; }

  tick() {
    const { m, body, st: s } = this; if (this.by) return m.t < HEAD_START ? this.by.body() : this.by.tick(); if (this.puppet) this.let(); if (m.t < HEAD_START) return; if (!this.here) { this.next -= DT * m.ears.pull; if (m.t >= this.next) this.appear(); return; }
    this.look(); const lights = this.lights(); this.lit = lights.length; if (lights.length) { for (const f of lights) { const k = f.role === 'keeper' ? LIGHT.keeper : 1; this.burn += DT * k; f.burned += DT * k; } } else this.burn = Math.max(0, this.burn - DT * 0.4);
    let f = this.target!; if (this.burn < this.tough && this.stunned < m.t && this.outside(f)) return; if (this.stood && f.st.hidden >= 0) return this.leave(0.8); this.stood = 0; if (!m.side.includes(f) || (!this.free(f) && this.mode !== 'mimic')) { const q = this.mode === 'hunt' ? m.prey.filter(o => this.free(o)).sort((a, b) => this.gap(a) - this.gap(b))[0] : null; if (q && this.gap(q) < 22) { this.target = f = q; this.lost = 0; } else return this.leave(); }
    if (this.mode === 'mimic') {
      const n = [...m.prey].sort((a, b) => this.gap(a) - this.gap(b))[0]; body.still(); this.looked(); if (this.alert > 55 && (!this.bubble || this.bubble.until + 6 < m.t)) this.bubble = { text: pick(this.mask === ELRICH ? ['I am here. Come closer.', 'You found me.', 'Over here. Hurry.', 'Give me your hand.'] : ['Over here!', 'Come here. I found something.', 'Where is everybody?', 'Wait for me.']), until: m.t + 4 };
      if (n && (this.gap(n) < 4.6 || this.burn > 2.2)) this.rush(n, 0.9); else if (m.t - this.born > 45) this.leave(0.6); return;
    }
    if (this.mode === 'stalk') {
      const h = this.heard(); if (h) { this.target = f = h; this.heat += DT * (0.5 + m.ears.of(h)); if (this.heat > HEAR.rush * mix(1.2, 0.6, this.anger)) { this.tell(h); return this.rush(h, 0.5); } }
      if (!this.called && this.phase > 1 && !this.shows(f) && this.gap(f) < 32 && m.t - this.born > 1.5 && Math.random() < DT * 0.45) { this.called = true; this.parrot(f); }
    }
    const d = this.gap(f);
    if (this.mode === 'stalk') {
      const eyes = m.prey.some(q => this.shows(q) && this.facing(q, 0.6) && this.gap(q) < (m.shining(q) ? 34 : 12)); if (eyes) { this.stared += DT; body.look(f.st.x, f.st.z); if (this.stared > mix(3.4, 1.4, this.anger)) this.rush(f); }
      else { if (!body.go(f.st.x, f.st.z, mix(5.6, 7.1, this.anger), 130)) return this.leave(0.4); } if (d < 8.5) this.rush(f, eyes ? 0.4 : 0.6); else if (m.t - this.born > 18) { if (d < 45) this.rush(f); else this.leave(0.3); } return;
    }
    if (this.burn >= this.tough) { m.stats.burned++; m.toFriends({ k: 'toast', title: 'IT BURNED AWAY', text: 'The light drove it off. It will be back.', tone: 'good' }); return this.leave(1.35, true); }
    this.choke(lights);
    if (this.stunned > m.t || this.wait > m.t) return body.look(f.st.x, f.st.z);
    const other = m.prey.filter(q => q !== f && this.free(q)).sort((a, b) => this.gap(a) - this.gap(b))[0]; if (other && this.gap(other) < d - 5) { this.target = other; return; }
    // a shout from close by draws it off whoever it is after, until it no longer lets go of anybody
    if (this.phase <= HEAR.bait.last && m.t > this.baited) { const q = this.heard(f); if (q && m.ears.of(q) >= HEAR.bait.loud && this.gap(q) < HEAR.bait.near) { this.baited = m.t + HEAR.bait.pause; this.target = q; this.lost = 0; this.tell(q); return; } }
    if (this.sight(f) || m.ears.from(f, s.x, s.z)) this.lost = 0; else if ((this.lost += DT) > 5.5) return this.leave(0.7); if (m.t - this.born > 24) return this.leave();
    if (!body.go(f.st.x, f.st.z, mix(6.4, 8, this.anger) * (this.lit ? LIGHT.slow : 1), 130)) return this.leave(0.5);
    if (d < 1.4 && Math.abs(f.st.y - s.y) < 1.5) { m.caught(f); if (m.over) return; const n = m.prey.filter(q => this.free(q)).sort((a, b) => this.gap(a) - this.gap(b))[0]; if (n && this.gap(n) < 20 && this.phase > 3 && /* with two of them, taking both at once would end the night */ !(m.dawn && m.friends.length < 3)) { this.target = n; this.wait = m.t + mix(2.6, 1.4, this.anger); this.choked = false; this.born = m.t; this.burn = 0; } else this.leave(0.75); }
  }
  /** Who sees it right now. */
  look() { const { m, st: s } = this; for (const f of m.side) if (f.connected && f.st.down < 2 && Math.hypot(f.st.x - s.x, f.st.z - s.z) < 60 && (this.sight(f) || this.sight(f, 0.7))) this.seen.set(f.id, m.t + 0.35); }
  /** Everybody whose torch is on it. */
  lights() { const { m, st: s } = this; return m.up.filter(f => f.st.hidden < 0 && m.shining(f) && Math.hypot(f.st.x - s.x, f.st.z - s.z) < LIGHT.range * (m.rain ? RAIN.light : 1) && this.facing(f, LIGHT.angle) && this.sight(f)); }
  /** With Elrich's face: how far they are with believing it. Once they do, they hear the same as when they see him. */
  looked() { const m = this.m, q = m.noticed(this.st); if (q.gain > 0) this.alert = Math.min(100, this.alert + q.gain * DT); else this.alert = Math.max(0, this.alert - 10 * DT); if (this.alert >= 100 && q.seer && this.mask === ELRICH) { if (m.t > this.believed) m.sighting(q.seer); this.believed = m.t + 5; } }
  /** Half burned, it chokes the torches that hold it: standing still and shining is not enough, they have to move or flash. */
  choke(lights: MPlayer[]) { const m = this.m; if (this.choked || !this.lit || this.phase < 3 || this.burn <= this.tough * 0.45) return; this.choked = true; for (const q of lights) { q.torchDead = m.t + mix(1.6, 3, this.anger); m.ev(q, { k: 'sfx', s: 'choke' }); } }
  /** Nobody has it in hand any more: it goes on by itself, from where it is. */
  private let() { const s = this.st; if (!s.wild && this.target) return; s.wild = s.frozen = false; if (this.here && !this.target) { const f = this.choose(); if (f) this.target = f; else this.leave(); } else if (!this.here) this.next = Math.min(this.next, this.m.t + 20); }
  gap(f: MPlayer) { return Math.hypot(f.st.x - this.st.x, f.st.z - this.st.z); }
}
