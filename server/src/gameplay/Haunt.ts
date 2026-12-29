import { PHASE, ANIM, DT, FLASH, HEAD_START, LIGHT } from '../../../shared/constants';
import { PHOTO, type Shot } from '../../../shared/photos';
import { angDiff, clamp } from '../../../shared/rng';
import { Body } from './Body';
import { pick, type Match, type MPlayer } from './Match';

export type HauntMode = 'gone' | 'stalk' | 'mimic' | 'hunt';
const LEVEL = { easy: 0, normal: 0.17, hard: 0.42 } as const;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The anomaly. It is not in the world all the time: it appears somewhere out of sight, creeps up on whoever is most alone, or waits
 * looking exactly like Elrich, and then it hunts. Torches held on it slow it and burn it away; a camera flash stops it for a moment.
 */
export class Haunt {
  readonly body: Body; mode: HauntMode = 'gone'; target: MPlayer | null = null; next = HEAD_START + 20 + Math.random() * 14; burn = 0; stunned = 0; lit = 0; /** Shown as Elrich: how far somebody is with believing it. */ alert = 0; believed = -99; /** What it says while it looks like Elrich. The real one never calls anybody over. */ bubble: { text: string; until: number } | null = null; private born = 0; private stared = 0; private lost = 0; private wait = 0; private last: HauntMode = 'gone'; private choked = false; private seen = new Map<string, number>();
  constructor(private m: Match) { this.body = new Body(m, 0, 0); }
  get st() { return this.body.st; }
  get here() { return this.mode !== 'gone'; }
  /** 0 at the start of an easy night, 1 at its worst. */
  get anger() { const m = this.m; return clamp((m.t - HEAD_START) / (m.settings.minutes * 60) * 0.85 + LEVEL[m.settings.level ?? 'normal'] + (m.lost.found ? 0.22 : 0), 0, 1); }
  private visits = 0;
  /** Which of the five phases it is in. It starts small on every level and gets there by coming back. */
  get phase() { return Math.min(PHASE.last, 1 + Math.floor(this.visits / PHASE.visits[this.m.settings.level ?? 'normal'])); }
  /** How much light it takes to burn it away, in torch seconds. */
  get tough() { return 2.4 + 3.6 * this.anger + 0.7 * this.m.up.length; }
  get anim() { const v = Math.hypot(this.st.vx, this.st.vz); return this.mode === 'mimic' ? ANIM.idle : this.stunned > this.m.t ? ANIM.tired : v < 0.3 ? ANIM.idle : v < 4.4 ? ANIM.creep : ANIM.sprint; }
  near(x: number, z: number) { return this.here && this.mode !== 'mimic' ? Math.hypot(this.st.x - x, this.st.z - z) : 1e9; }
  /** The server's own line-of-sight test decides who is told where it is. */
  shows(f: MPlayer) { return this.here && (this.seen.get(f.id) ?? -1) > this.m.t; }
  /** How near it feels, without saying where. */
  fear(f: MPlayer) { if (!this.here || f.st.down === 2) return 0; const d = Math.hypot(this.st.x - f.st.x, this.st.z - f.st.z), k = clamp(1.05 - d / 42, 0, 1) * (this.mode === 'mimic' ? 0.45 : 1); return Math.round(Math.min(1, k + (this.mode === 'hunt' && this.target === f ? 0.3 : 0)) * 20) / 20; }

  private sight(f: MPlayer, h = 1.5) { const s = this.st, p = f.st; return this.m.world.raycast(p.x, p.y + (p.down ? 0.5 : 1.6), p.z, s.x, s.y + h, s.z) >= 1; }
  private facing(f: MPlayer, angle: number) { return Math.abs(angDiff(Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z), f.camYaw)) < angle; }
  /** Somebody who can be hurt right now. */
  free(f: MPlayer) { return f.connected && !f.st.down && f.st.hidden < 0 && f.safeUntil < this.m.t && f.st.ride <= 0; }
  leave(pause = 1, burned = false) {
    if (!this.here) return; const { m, st: s } = this, was = this.phase; this.visits++; if (this.phase > was) m.toFriends({ k: 'phase', p: this.phase }); for (const f of m.friends) if (this.shows(f) || Math.hypot(f.st.x - s.x, f.st.z - s.z) < 25) m.ev(f, { k: 'poof', x: s.x, y: s.y, z: s.z, burned });
    this.last = this.mode; this.mode = 'gone'; this.target = null; this.seen.clear(); this.alert = 0; const crew = m.friends.length; this.next = m.t + mix(25, 9, this.anger) * pause * (crew < 3 ? 1.35 : 1) * (0.8 + Math.random() * 0.4);
  }
  /** Somewhere a street away. `open` asks for a place the target can see; otherwise nobody may see it arrive. */
  arrive(f: MPlayer, open: boolean, body = this.body): boolean {
    const { m } = this, s = f.st, D = m.nav.field(s.x, s.z, 95); let best = -1e9, at: { x: number; z: number } | null = null;
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, r = open ? 20 + Math.random() * 18 : 24 + Math.random() * 26, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r, k = m.nav.idx(x, z); if (m.nav.blocked[k] || D[k] > 90) continue; const p = m.nav.pos(k); if (m.friends.some(q => q.st.down < 2 && Math.hypot(q.st.x - p.x, q.st.z - p.z) < 15)) continue;
      const seen = m.friends.some(q => q.st.down < 2 && Math.hypot(q.st.x - p.x, q.st.z - p.z) < 60 && m.world.raycast(q.st.x, 1.6, q.st.z, p.x, 1.4, p.z) >= 1); if (seen !== open) continue;
      const q = Math.random() * 14 - Math.abs(D[k] - r) + Math.cos(angDiff(a, f.camYaw)) * (open ? 16 : -16); if (q > best) { best = q; at = p; }
    }
    if (!at) return false; body.place(at.x, at.z); return true;
  }
  /** It prefers people who are on their own, and an engine can be heard from far away. */
  choose(): MPlayer | null { const m = this.m, c = m.friends.filter(f => this.free(f)); let best = -1, to: MPlayer | null = null; for (const f of c) { const mate = Math.min(60, ...m.friends.filter(q => q !== f && !q.st.down).map(q => Math.hypot(q.st.x - f.st.x, q.st.z - f.st.z))), q = 12 + mate + (f.st.bike >= 0 ? 25 : 0) + Math.random() * 45; if (q > best) { best = q; to = f; } } return to; }
  appear(as?: 'stalk' | 'mimic', at?: MPlayer) {
    const { m } = this, f = at ?? this.choose(); if (!f) { this.next = m.t + 3; return; } const mode = as ?? (this.phase > 1 && !m.lost.found && this.last !== 'mimic' && Math.random() < 0.3 ? 'mimic' : 'stalk');
    if (!this.arrive(f, mode === 'mimic')) { this.next = m.t + 2.5; return; } this.mode = mode; this.target = f; this.born = m.t; this.burn = this.stared = this.lost = this.lit = this.alert = 0; this.stunned = 0; this.choked = false; this.bubble = null; if (mode === 'mimic') { m.shuffle(); this.st.yaw = Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z) + (Math.random() - 0.5); }
  }
  /** From now on it runs. */
  rush(f: MPlayer, delay = 0.7) {
    const { m, st: s } = this, was = this.mode; this.mode = 'hunt'; this.target = f; this.born = m.t; this.wait = m.t + delay; this.lost = 0; m.stats.hunts++;
    if (was === 'mimic') for (const q of m.friends) if (this.shows(q)) { m.ev(q, { k: 'scare', s: 'reveal' }); m.ev(q, { k: 'toast', title: 'THAT IS NOT ELRICH', text: 'Run, or put your light on it!', tone: 'bad' }); }
    for (const q of m.friends) if (Math.hypot(q.st.x - s.x, q.st.z - s.z) < 70) m.ev(q, { k: 'sfx', s: 'scream', x: s.x, z: s.z }); if (this.phase > 2 && Math.random() < 0.3) { f.torchDead = m.t + 3.5; m.ev(f, { k: 'toast', text: 'Your torch dies in your hand.', tone: 'bad' }); }
  }
  /** What a photo taken right now shows. Looking like Elrich it only counts where the flash gives it away as well, or a photo from far off would be a safe way to tell the two apart. */
  shot(f: MPlayer): Shot | null { const mask = this.mode === 'mimic', d = this.gap(f), off = Math.abs(angDiff(Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z), f.camYaw)); return !this.here || d > (mask ? FLASH.range : PHOTO.range) || off > PHOTO.view || !(this.sight(f) || (!mask && this.sight(f, 0.7))) ? null : { of: mask ? 'mimic' : 'anomaly', d, off, hunt: this.mode === 'hunt' }; }
  flash(f: MPlayer): boolean { if (!this.here || Math.hypot(this.st.x - f.st.x, this.st.z - f.st.z) > FLASH.range || !this.facing(f, 0.75) || !this.sight(f)) return false; if (this.mode !== 'hunt') this.rush(f, 0); this.stunned = this.m.t + FLASH.stun; this.burn += 1.4; return true; }

  tick() {
    const { m, body, st: s } = this; if (m.t < HEAD_START) return; if (!this.here) { if (m.t >= this.next) this.appear(); return; }
    for (const f of m.friends) if (f.connected && f.st.down < 2 && Math.hypot(f.st.x - s.x, f.st.z - s.z) < 60 && (this.sight(f) || this.sight(f, 0.7))) this.seen.set(f.id, m.t + 0.35);
    const lights = m.up.filter(f => f.st.hidden < 0 && m.shining(f) && Math.hypot(f.st.x - s.x, f.st.z - s.z) < LIGHT.range && this.facing(f, LIGHT.angle) && this.sight(f)); this.lit = lights.length; if (lights.length) { this.burn += DT * lights.length; for (const f of lights) f.burned += DT; } else this.burn = Math.max(0, this.burn - DT * 0.4);
    let f = this.target!; if (!m.friends.includes(f) || (!this.free(f) && this.mode !== 'mimic')) { const q = this.mode === 'hunt' ? m.up.filter(o => this.free(o)).sort((a, b) => this.gap(a) - this.gap(b))[0] : null; if (q && this.gap(q) < 22) { this.target = f = q; this.lost = 0; } else return this.leave(); }
    if (this.mode === 'mimic') {
      const n = m.up.sort((a, b) => this.gap(a) - this.gap(b))[0]; body.still(); const q = m.noticed(this.st); if (q.gain > 0) this.alert = Math.min(100, this.alert + q.gain * DT); else this.alert = Math.max(0, this.alert - 10 * DT); if (this.alert > 55 && (!this.bubble || this.bubble.until + 6 < m.t)) this.bubble = { text: pick(['I am here. Come closer.', 'You found me.', 'Over here. Hurry.', 'Give me your hand.']), until: m.t + 4 }; if (this.alert >= 100 && q.seer) { if (m.t > this.believed) m.sighting(q.seer); this.believed = m.t + 5; }
      if (n && (this.gap(n) < 4.6 || this.burn > 2.2)) this.rush(n, 0.9); else if (m.t - this.born > 45) this.leave(0.6); return;
    }
    const d = this.gap(f);
    if (this.mode === 'stalk') {
      const eyes = m.up.some(q => this.shows(q) && this.facing(q, 0.6) && this.gap(q) < (m.shining(q) ? 34 : 12)); if (eyes) { this.stared += DT; body.look(f.st.x, f.st.z); if (this.stared > mix(3.4, 1.4, this.anger)) this.rush(f); }
      else { if (!body.go(f.st.x, f.st.z, mix(5.6, 7.1, this.anger), 130)) return this.leave(0.4); } if (d < 8.5) this.rush(f, eyes ? 0.4 : 0.6); else if (m.t - this.born > 18) { if (d < 45) this.rush(f); else this.leave(0.3); } return;
    }
    if (this.burn >= this.tough) { m.stats.burned++; m.toFriends({ k: 'toast', title: 'IT BURNED AWAY', text: 'The light drove it off. It will be back.', tone: 'good' }); return this.leave(1.35, true); }
    // half burned, it chokes the torches that hold it: standing still and shining is not enough, they have to move or flash
    if (!this.choked && this.lit && this.phase > 2 && this.burn > this.tough * 0.45) { this.choked = true; for (const q of lights) { q.torchDead = m.t + mix(1.6, 3, this.anger); m.ev(q, { k: 'sfx', s: 'choke' }); } }
    if (this.stunned > m.t || this.wait > m.t) return body.look(f.st.x, f.st.z);
    const other = m.up.filter(q => q !== f && this.free(q)).sort((a, b) => this.gap(a) - this.gap(b))[0]; if (other && this.gap(other) < d - 5) { this.target = other; return; }
    if (this.sight(f)) this.lost = 0; else if ((this.lost += DT) > 5.5) return this.leave(0.7); if (m.t - this.born > 24) return this.leave();
    if (!body.go(f.st.x, f.st.z, mix(6.4, 8, this.anger) * (this.lit ? LIGHT.slow : 1), 130)) return this.leave(0.5);
    if (d < 1.4 && Math.abs(f.st.y - s.y) < 1.5) { m.knock(f); const n = m.up.filter(q => this.free(q)).sort((a, b) => this.gap(a) - this.gap(b))[0]; if (n && this.gap(n) < 20 && this.phase > 3) { this.target = n; this.wait = m.t + mix(2.6, 1.4, this.anger); this.choked = false; this.born = m.t; this.burn = 0; } else this.leave(0.75); }
  }
  private gap(f: MPlayer) { return Math.hypot(f.st.x - this.st.x, f.st.z - this.st.z); }
}
