import { ANIM, DT, FLASH, HEAD_START, LADY_RULE, LIGHT, RAIN, STILL_RULE } from '../../../shared/constants';
import { LADY, STILL } from '../../../shared/types';
import { PHOTO, type Shot } from '../../../shared/photos';
import { angDiff, clamp } from '../../../shared/rng';
import { Body } from './Body';
import type { Match, MPlayer } from './Match';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Something else that walks at night. What it wants differs, but nobody is ever told where it is unless the server knows they can see it. */
abstract class Prowler {
  abstract readonly id: string; readonly body: Body; here = false; target: MPlayer | null = null; next: number; stunned = 0; protected born = 0; private seen = new Map<string, number>(); private told = new Set<string>();
  constructor(protected m: Match, first: number) { this.body = new Body(m, 0, 0); this.body.firm = RAIN.haunt / RAIN.wade; this.next = HEAD_START + first * { easy: 1, normal: 0.85, hard: 0.58, nightmare: 0.45 }[m.settings.level ?? 'normal'] * (0.85 + Math.random() * 0.4); }
  get st() { return this.body.st; }
  abstract get anim(): number; abstract get angry(): boolean; protected abstract readonly hint: [string, string]; protected abstract readonly open: boolean;
  shows(f: MPlayer) { return this.here && (this.seen.get(f.id) ?? -1) > this.m.t; }
  gap(f: MPlayer) { return Math.hypot(f.st.x - this.st.x, f.st.z - this.st.z); }
  fear(f: MPlayer) { if (!this.here || f.st.down === 2) return 0; return Math.round(clamp(0.8 - this.gap(f) / 34, 0, 1) * 20) / 20; }
  hunting(f: MPlayer) { return this.here && this.angry && this.target === f; }
  protected sight(f: MPlayer, h = 1.4) { const s = this.st, p = f.st; return this.m.world.raycast(p.x, p.y + (p.down ? 0.5 : 1.6), p.z, s.x, s.y + h, s.z) >= 1; }
  protected facing(f: MPlayer, angle: number) { return Math.abs(angDiff(Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z), f.camYaw)) < angle; }
  protected closest() { return this.m.up.filter(f => this.m.haunt.free(f)).sort((a, b) => this.gap(a) - this.gap(b))[0] as MPlayer | undefined; }
  leave(pause = 1) {
    if (!this.here) return; const { m, st: s } = this; for (const f of m.players) if (this.shows(f) || this.gap(f) < 20) m.ev(f, { k: 'poof', x: s.x, y: s.y, z: s.z, burned: false });
    this.here = false; this.target = null; this.stunned = 0; this.seen.clear(); this.next = m.t + mix(66, 36, m.haunt.anger) * pause * (0.8 + Math.random() * 0.4) * (m.wanted(this.id as 'lady' | 'still') ? 0.75 : 1);
  }
  /** One at a time, and not while the anomaly is already after somebody. On a bad night they no longer wait for each other. */
  private busy() { const m = this.m; return m.haunt.anger < 0.7 && (m.haunt.mode === 'hunt' || m.others.some(o => o.id !== this.id && o.here)); }
  /** In Chaos they only want those who look for Elrich: he and the shapeshifter walk past them. */
  appear(f = this.m.haunt.choose(this.m.up)) { const m = this.m; if (!f || !m.haunt.arrive(f, this.open, this.body)) { this.next = m.t + 4; return false; } this.here = true; this.target = f; this.born = m.t; this.stunned = 0; this.begin(f); return true; }
  protected abstract begin(f: MPlayer): void; protected abstract act(): void;
  /** What a photo taken right now shows. */
  shot(f: MPlayer): Shot | null { const d = this.gap(f), off = Math.abs(angDiff(Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z), f.camYaw)); return !this.here || d > PHOTO.range || off > PHOTO.view || !(this.sight(f) || this.sight(f, 0.7)) ? null : { of: this.id as 'lady' | 'still', d, off, hunt: this.angry }; }
  flash(f: MPlayer): boolean { if (!this.here || this.gap(f) > FLASH.range || !this.facing(f, 0.75) || !this.sight(f)) return false; this.leave(); return true; }
  tick() {
    const m = this.m; if (m.t < HEAD_START) return; if (!this.here) { if (m.t >= this.next) { if (this.busy()) this.next = m.t + 5; else this.appear(); } return; }
    for (const f of m.players) if (f.connected && f.st.down < 2 && this.gap(f) < 60 && (this.sight(f) || this.sight(f, 0.7))) { this.seen.set(f.id, m.t + 0.35); if (f !== m.beast && f !== m.boy && !this.told.has(f.id) && this.gap(f) < 28 && this.facing(f, 0.6)) { this.told.add(f.id); m.ev(f, { k: 'toast', title: this.hint[0], text: this.hint[1], tone: 'bad' }); } }
    this.act();
  }
}

/** The woman who cries on the road with her back to you. Leave her in the dark and walk past. Light on her, somebody too close, or voices right next to her, and she turns round. */
export class Lady extends Prowler {
  readonly id = LADY; protected readonly hint: [string, string] = ['SOMEBODY IS CRYING', 'Keep your light off her, keep your distance, and keep quiet.']; protected readonly open = true; bother = 0; private rage = 0; private sob = 0;
  constructor(m: Match) { super(m, 65); }
  get angry() { return this.rage > 0; }
  get anim() { return this.rage && this.m.t > this.rage + LADY_RULE.turn ? ANIM.sprint : ANIM.idle; }
  protected begin(f: MPlayer) { this.bother = 0; this.rage = 0; this.sob = 0; this.st.yaw = Math.atan2(this.st.x - f.st.x, this.st.z - f.st.z); }
  /** She has noticed. */
  provoke(f: MPlayer) { if (this.rage) return; const m = this.m, s = this.st; this.rage = m.t; this.target = f; m.stats.hunts++; for (const q of m.players) if (this.gap(q) < 70) m.ev(q, { k: 'sfx', s: 'scream', x: s.x, z: s.z }); }
  protected act() {
    const { m, body, st: s } = this;
    if (!this.rage) {
      body.still(s.yaw); if (m.t > this.sob) { this.sob = m.t + 4.6; for (const q of m.players) if (this.gap(q) < 60) m.ev(q, { k: 'sfx', s: 'crying', x: s.x, z: s.z }); }
      let by: MPlayer | null = null; for (const f of m.up) { if (!m.haunt.free(f)) continue; const d = this.gap(f), lit = d < LADY_RULE.range && m.shining(f) && this.facing(f, LIGHT.angle) && this.sight(f), near = d < (f.st.bike >= 0 && Math.hypot(f.st.vx, f.st.vz) > 2 ? LADY_RULE.engine : LADY_RULE.near), loud = d < LADY_RULE.voice && m.ears.of(f) > 0.25; if (lit || near || loud) { by = f; this.bother += DT * (near ? 2 : 1); } }
      if (!by) this.bother = Math.max(0, this.bother - DT * 0.5); else if (this.bother > mix(2.2, 1.2, m.haunt.anger)) this.provoke(by); if (m.t - this.born > 40 || !m.up.some(f => this.gap(f) < 65)) this.leave(0.6); return;
    }
    let f = this.target!; if (!m.haunt.free(f)) { const q = this.closest(); if (!q || this.gap(q) > 14) return this.leave(); f = this.target = q; }
    if (m.t < this.rage + LADY_RULE.turn) return body.look(f.st.x, f.st.z); if (m.t > this.rage + LADY_RULE.turn + LADY_RULE.rush) return this.leave();
    if (!body.go(f.st.x, f.st.z, mix(7, 8.6, m.haunt.anger), 90)) return this.leave(0.6); if (this.gap(f) < 1.4 && Math.abs(f.st.y - s.y) < 1.5) { m.knock(f, LADY); this.leave(); }
  }
}

/** A plaster figure that is never seen to move. It comes closer whenever nobody is looking. */
export class Still extends Prowler {
  readonly id = STILL; protected readonly hint: [string, string] = ['DO NOT LOOK AWAY', 'It only moves when nobody is looking. The camera flash breaks it.']; protected readonly open = false; private calm = 0;
  constructor(m: Match) { super(m, 120); }
  get angry() { return false; }
  get anim() { return ANIM.idle; }
  protected begin() { this.calm = 0; }
  /** Somebody has it in their picture right now. In the dark, without a torch, only from close by. */
  watched() { return this.m.friends.some(f => f.connected && f.st.down < 2 && f.st.hidden < 0 && this.gap(f) < (this.m.shining(f) ? 45 : 12) && this.facing(f, STILL_RULE.view) && (this.sight(f) || this.sight(f, 0.7))); }
  protected act() {
    const { m, body, st: s } = this, f = this.closest(); if (!f || this.gap(f) > 75 || m.t - this.born > STILL_RULE.stay) return this.leave(); this.target = f;
    // it stops dead: nobody may ever catch it sliding to a halt
    const stop = () => { s.vx = s.vz = 0; body.still(s.yaw); }; if (this.watched()) { this.calm = STILL_RULE.pause; return stop(); } if ((this.calm -= DT) > 0) return stop();
    if (!body.go(f.st.x, f.st.z, mix(4.6, 6.6, m.haunt.anger), 100)) return this.leave(0.5); if (this.gap(f) < 1.3 && Math.abs(f.st.y - s.y) < 1.5) { m.knock(f, STILL); this.leave(); }
  }
}
