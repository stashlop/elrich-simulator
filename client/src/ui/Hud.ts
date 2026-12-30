import { QUICK_CHAT, ROLES } from '../../../shared/constants';
import type { LobbyPlayer, World } from './types';
import { MapView, type MapItem } from './MapView';
import { cls, css, h, mmss, text } from './dom';
import { TASKS, count, SUBJECTS } from '../../../shared/photos';
import { PHASE } from '../../../shared/constants';
import type { Film } from '../../../shared/types';
import type { Photo } from '../game/photos';
import { spread } from './spread';
import { forPad, press, touch, words } from '../game/touch';

export interface Label { id: string; x: number; y: number; text: string; sub?: string; kind: string; bubble?: string; edge?: boolean; /** Speaking right now. */ talk?: boolean }
export interface Goal { title: string; text: string; num: string; unit: string; /** Changes whenever there is something new on the board. */ stamp: number; /** What to do about it, for those who play for the first time. */ tip: string }
export interface HudState { stamina: number; tired: boolean; crouch: boolean; /** Percent left in the tank while riding. */ fuel?: number; clock: number; film?: Film; late: string; head: number; prompt?: string; hold: number; what?: 'search' | 'revive'; flashCd: number; flashMax: number; goal: Goal; down: { taken: boolean; left: number; max: number; help: number; over: string } | null; team: { p: LobbyPlayer; status: string; dist: number | null; bad: number; talk: boolean }[]; /** Level of the anomaly, 1 to 5. */ level: number; /** How much attention this player's voice has drawn, 0 to 1. */ noise: number; mic: { on: boolean; live: boolean; level: number }; wade: number; me: { x: number; z: number; yaw: number }; items: MapItem[] }

/** In-game overlay. The top bar borrows from the departure board of a Mumbai local. */
export class Hud {
  readonly root = h('div.hud'); private $: Record<string, HTMLElement> = {}; private mini = h('canvas.mini', { width: 420, height: 420 }); private big = h('canvas.big'); private labels = new Map<string, { el: HTMLElement; t: HTMLElement; s: HTMLElement; b: HTMLElement; /** Size, and what it was measured for. */ w: number; h: number; of: string; /** How far it has moved out of another one's way. */ off: number }>(); private items: MapItem[] = []; mapOpen = false; chatOpen = false; private bannerT = 0; private captionT = 0; private teamRows = new Map<string, HTMLElement[]>();
  onMark: (x: number, z: number) => void = () => {}; onChat: (i: number) => void = () => {}; onAnswer: () => void = () => {}; onCloseMap: () => void = () => {}; onSkip: () => void = () => {};
  constructor(parent: HTMLElement, private map: MapView) {
    const $ = this.$, r = (k: string, sel: string, ...c: (Node | string)[]): HTMLElement => ($[k] = h(sel, null, ...c));
    this.root.append(r('black', 'div.black'), r('white', 'div.white'), h('i.aim'), h('div.route.led', null, h('div', null, r('goal', 'small', ''), r('area', 'strong', '')), h('div.age', null, r('age', 'strong', '--'), r('unit', 'small', '')), r('tip', 'p.tip')), h('div.clock', null, r('clock', 'strong', '15:00'), r('clockL', 'small', ''), r('ghost', 'div.ghost', r('ghostT', 'span'), ...Array.from({ length: PHASE.last }, () => h('i')))), r('team', 'div.team'),
      h('div.corner', null, h('div.disc', { onclick: () => press('KeyM') }, this.mini, r('north', 'div.north', 'N')), h('div.vitals', null, h('div.bar.stamina', { 'aria-label': 'Stamina' }, h('span', null, 'STAMINA'), h('i', null, r('stamina', 'b'))), r('noiseW', 'div.bar.noise', h('span', null, 'IT HEARS YOU'), h('i', null, r('noise', 'b'))), r('stance', 'small.stance'))),
      h('div.act', null, r('ring', 'div.ring', r('ringT', 'span')), r('prompt', 'div.prompt')), r('fell', 'div.fell', r('fellT', 'strong'), r('fellS', 'span'), h('div.blood', null, r('blood', 'b'))), r('skill', 'div.skill'), r('toasts', 'div.toasts'), r('log', 'div.log'), r('chat', 'div.chatmenu'), r('call', 'div.call'), r('print', 'div.print'), r('labels', 'div.labels'), r('banner', 'div.banner'), r('whisper', 'div.whisper'), r('caption', 'div.caption'), r('head', 'div.headstart', r('headT', 'span'), r('skip', 'button.skip')), r('dbg', 'pre.dbg'), r('net', 'div.netwarn', 'Connection lost. Reconnecting, your seat is saved…'),
      r('mapw', 'div.mapw', h('header', null, h('h2', null, 'Search map'), h('p', null, words('Click anywhere to mark it as suspicious for the team.')), h('button.x', { onclick: () => this.onCloseMap(), 'aria-label': 'Close map' }, 'Close', h('span.pc', null, '  M'))), this.big));
    this.big.onclick = e => { const p = this.map.pick(this.big, e); this.onMark(p.x, p.z); }; for (const [i, t] of QUICK_CHAT.entries()) $.chat.append(h('button', { onclick: () => this.onChat(i) }, h('kbd', null, String(i + 1)), t)); $.skip.addEventListener('click', () => this.onSkip()); this.skipping(0, 0); parent.append(this.root);
    $.skill.replaceChildren(...[['RMB', 'Camera flash', 'flash'], ['G', 'Talk', 'mic'], ['LMB', 'Torch', ''], ['H', 'Hide', ''], ['V', 'Mark spot', ''], ['M', 'Map', ''], ['B', 'Photos', 'book'], ['T', 'Team chat', '']].map(([k, n, id]) => { const el = h('div.key', null, h('kbd', null, k), id === 'book' ? ($.film = h('span', null, n)) : n, h('i')); if (id) $[id] = el; return el; }));
  }

  private wait = 0; private stamp = -1; private tipT = 0;
  update(s: HudState, dt: number) {
    const $ = this.$; css($.stamina, 'width', s.stamina.toFixed(0) + '%'); cls($.stamina, 'low', s.tired); text($.clock, mmss(s.clock)); text($.clockL, `TIME LEFT · ${s.late}`); cls($.clock, 'hot', s.clock < 60 && s.head <= 0); text($.stance, s.fuel !== undefined ? (s.fuel > 0 ? `FUEL ${s.fuel}%` : 'TANK EMPTY') : s.tired ? 'OUT OF BREATH' : s.wade > 0.3 ? 'DEEP WATER' : s.crouch ? 'CROUCHING' : '');
    text($.prompt, touch.on ? forPad(s.prompt).text : s.prompt ?? ''); cls($.prompt, 'on', !!s.prompt && !s.down); css($.ring, '--p', (s.hold * 100).toFixed(0)); cls($.ring, 'on', s.hold > 0); text($.ringT, s.what === 'revive' ? 'HELPING' : s.hold > 0 ? 'SEARCHING' : ''); css($.flash, '--cd', (s.flashCd / s.flashMax * 100).toFixed(0) + '%'); cls($.flash, 'cooling', s.flashCd > 0); if (s.film) text($.film, `Photos ${count(s.film.got)}/${TASKS.length}`);
    if ($.ghost.dataset.l !== String(s.level)) { $.ghost.dataset.l = String(s.level); text($.ghostT, `ANOMALY LEVEL ${s.level}`); $.ghost.querySelectorAll('i').forEach((e, i) => cls(e, 'on', i < s.level)); }
    cls($.noiseW, 'on', s.noise > 0.02); css($.noise, 'width', (s.noise * 100).toFixed(0) + '%'); cls($.noise, 'high', s.noise > 0.4); cls($.mic, 'off', !s.mic.on); cls($.mic, 'live', s.mic.live); css($.mic, '--cd', (s.mic.on ? s.mic.level * 100 : 0).toFixed(0) + '%');
    text($.goal, s.goal.title); text($.area, s.goal.text); text($.age, s.goal.num); text($.unit, s.goal.unit); if (s.goal.stamp !== this.stamp && s.head <= 0) { const first = this.stamp < 0; this.stamp = s.goal.stamp; const b = $.goal.closest('.route')!; b.classList.remove('news'); if (!first) { void (b as HTMLElement).offsetWidth; b.classList.add('news'); } text($.tip, s.goal.tip); this.tipT = s.goal.tip ? 11 : 0; } const free = this.bannerT <= 0; if (free && this.tipT > 0) this.tipT -= dt; cls($.tip, 'on', free && this.tipT > 0 && !s.down); if (this.later.length && free && $.toasts.children.length < (this.tipT > 0 ? 1 : 2)) this.toast(...this.later.shift()!); this.teamList(s.team); text($.headT, s.head > 0 ? `SEARCH STARTS IN ${Math.ceil(s.head)}` : ''); cls($.head, 'on', s.head > 0);
    const d = s.down; cls($.fell, 'on', !!d); cls(this.root, 'low', !!d); if (d) { text($.fellT, d.taken ? 'IT TOOK YOU' : d.help > 0 ? 'HOLD ON' : 'YOU ARE DOWN'); text($.fellS, d.taken ? (d.over ? `You are watching ${d.over}. ${touch.on ? 'Tap Next friend' : 'Click'} for somebody else. If they find Elrich, they find you.` : 'There is nobody left to watch.') : d.help > 0 ? 'Somebody is getting you up.' : `Crawl to your friends and call them. It comes back in ${Math.ceil(d.left)}s.`); css($.blood, 'width', (d.taken ? 0 : d.help > 0 ? d.help * 100 : d.left / d.max * 100).toFixed(0) + '%'); cls($.blood, 'help', d.help > 0); }
    this.items = s.items; const yaw = s.me.yaw; /* thirty times a second is smooth enough for a disc in the corner */ this.wait -= dt; if (this.wait <= 0) { this.wait = Math.max(0, this.wait + 0.032); this.map.mini(this.mini, s.me.x, s.me.z, yaw, s.items); } css($.north, 'transform', `rotate(${(yaw + Math.PI - this.map.turn(s.me.x)).toFixed(2)}rad)`); if (this.mapOpen) { const b = this.big, q = Math.min(devicePixelRatio, 2), w = Math.round(b.clientWidth * q), v = Math.round(b.clientHeight * q); if (b.width !== w || b.height !== v) { b.width = w; b.height = v; } this.map.full(b, this.items); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $.banner.classList.remove('on'); if (this.captionT > 0 && (this.captionT -= dt) <= 0) $.caption.classList.remove('on');
  }
  private teamList(t: HudState['team']) { for (const { p, status, dist, bad, talk } of t) { let r = this.teamRows.get(p.id); if (!r) { const n = h('b'), s = h('small'), d = h('span'), el = h('div.mate', { 'data-role': p.role }, h('i'), h('div', null, n, s), d); this.$.team.append(el); this.teamRows.set(p.id, r = [n, s, d, el]); } text(r[0], p.name); text(r[1], touch.on ? status : `${ROLES[p.role!].tag} · ${status}`); cls(r[3], 'self', dist === null); text(r[2], dist === null ? 'YOU' : Number.isNaN(dist) ? '' : Math.round(dist) + ' m'); cls(r[3], 'down', bad === 1); cls(r[3], 'gone', bad === 2); cls(r[3], 'talks', talk); } }

  /** What a phone has no room for yet. Warnings never wait. */ private later: [string | undefined, string, string][] = [];
  toast(title: string | undefined, body: string, tone = 'info') { if (touch.on && tone !== 'bad' && (this.bannerT > 0 || this.$.toasts.children.length >= (this.tipT > 0 ? 1 : 2))) { this.later.push([title, body, tone]); if (this.later.length > 3) this.later.shift(); return; } const el = h('div.toast.' + tone, { role: 'status' }, title ? h('b', null, title) : null, h('span', null, words(body))); this.$.toasts.append(el); while (this.$.toasts.children.length > (touch.on ? 2 : 4)) this.$.toasts.firstChild!.remove(); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 3600 + body.length * 45); }
  banner(t: string, sub = '', secs = 2.6, tone = '') { this.$.banner.replaceChildren(h('strong', null, t), sub ? h('span', null, words(sub)) : ''); this.$.banner.className = 'banner on ' + tone; this.bannerT = secs; }
  caption(t: string, secs: number, lang?: string) { this.$.caption.replaceChildren(h('span', lang ? { lang } : null, t)); this.$.caption.classList.add('on'); this.captionT = secs; }
  /** Words that nobody said out loud, somewhere at the edge of the picture. */
  whisper(t: string) { const e = this.$.whisper; e.textContent = t; e.style.left = 12 + Math.random() * 50 + '%'; e.style.top = 25 + Math.random() * 35 + '%'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  /** A flash of light that fades. */
  white(k: number) { const e = this.$.white; e.style.transition = 'none'; e.style.opacity = String(k); void e.offsetWidth; e.style.transition = 'opacity .7s'; e.style.opacity = '0'; }
  /** Everything goes dark and comes back after so many seconds. */
  black(secs: number) { const e = this.$.black; e.getAnimations().forEach(a => a.cancel()); if (secs) e.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.28 }, { opacity: 1, offset: 0.34 }, { opacity: 1, offset: 0.7 }, { opacity: 0, offset: 1 }], secs * 1000); }
  /** The eyes open: the picture comes out of black. */
  wake() { this.$.black.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 850, easing: 'ease-out' }); }
  /** How many of the players want to skip the opening. `of` is 0 until the server has answered. */
  skipping(n: number, of: number) { const b = this.$.skip as HTMLButtonElement; b.disabled = n > 0 && !of; b.replaceChildren(...(n && !of ? ['Skipping…'] : [touch.on ? '' : h('kbd', null, 'Space'), of ? `Skip, ${n} of ${of} want to` : 'Skip'])); }
  private printT = 0;
  /** A photo slides out and develops, with its points counting up. */
  print(p: Photo, pts: number) {
    const url = URL.createObjectURL(p.pic), n = h('strong', null, '+0'), el = h('figure', null, h('img', { src: url, alt: SUBJECTS[p.of].name, onload: () => URL.revokeObjectURL(url) }), h('figcaption', null, h('ul', null, p.parts.map(([t, k]) => h(t.startsWith('Mission') || t.startsWith('All') ? 'li.won' : 'li', null, h('span', null, t), h('b', null, String(k))))), n)); this.$.print.replaceChildren(el); clearTimeout(this.printT);
    const t0 = performance.now(), step = () => { const k = Math.min(1, Math.max(0, performance.now() - t0 - 500) / 900); n.textContent = '+' + Math.round(pts * k); if (k < 1 && el.isConnected) requestAnimationFrame(step); }; step(); this.printT = window.setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 6000);
  }
  chat(from: string, t: string) { const el = h('div', null, h('b', null, from), ' ' + t); this.$.log.append(el); while (this.$.log.children.length > 5) this.$.log.firstChild!.remove(); setTimeout(() => el.remove(), 9000); }
  call(on: boolean) { this.$.call.replaceChildren(); cls(this.$.call, 'on', on); if (on) this.$.call.append(h('small', null, 'INCOMING CALL'), h('div.ava', null, 'पप्पा'), h('strong', null, "ELRICH'S DAD"), h('span', null, 'Mobile'), h('button', { onclick: () => this.onAnswer() }, h('kbd', null, 'F'), 'Answer')); }
  /** On a touchscreen a tap beside the lines puts them away. */
  private away = (e: Event) => { if (this.chatOpen && !(e.target as HTMLElement).closest('.chatmenu,[data-p=chat]')) this.toggleChat(false); };
  toggleChat(v = !this.chatOpen) { this.root.removeEventListener('pointerdown', this.away); if (v) this.root.addEventListener('pointerdown', this.away); this.chatOpen = v; cls(this.$.chat, 'on', v); }
  toggleMap(v = !this.mapOpen) { this.mapOpen = v; cls(this.$.mapw, 'on', v); }
  cinema(on: boolean) { cls(this.root, 'cine', on); }
  /** Nothing to read while it is in your face. */ shock(on: boolean) { cls(this.root, 'shock', on); }
  offline(on: boolean) { this.lost = on; this.warn(); }
  /** Nothing has arrived from the server for a moment. */
  slow(on: boolean) { if (on === this.lag) return; this.lag = on; this.warn(); }
  private lost = false; private lag = false;
  private warn() { const e = this.$.net; text(e, this.lost ? 'Connection lost. Reconnecting, your seat is saved…' : 'Slow connection, catching up…'); cls(e, 'on', this.lost || this.lag); cls(e, 'mild', !this.lost); }
  debug(t: string) { cls(this.$.dbg, 'on', !!t); text(this.$.dbg, t); }
  private spot = { key: '', right: 0, bottom: 0 };
  /** Where the team list ends. Measured again only when it can have changed. */
  private panel() { const key = `${innerWidth} ${innerHeight} ${this.teamRows.size}`; if (this.spot.key !== key) { const r = this.$.team.getBoundingClientRect(); this.spot = { key, right: r.right, bottom: r.bottom }; } return this.spot; }
  setLabels(l: Label[]) { const seen = new Set<string>(), T = this.panel(), places: { q: Label; e: { el: HTMLElement; w: number; h: number; of: string; off: number } }[] = []; for (const q of l) { seen.add(q.id); /* markers slide along below the team list instead of over it */ if (q.sub && q.x < T.right + 60 && q.y - 46 < T.bottom) q.y = T.bottom + 46; let e = this.labels.get(q.id); if (!e) { const t = h('b'), s = h('small'), b = h('p'), el = h('div.lbl', null, b, t, s); this.$.labels.append(el); this.labels.set(q.id, e = { el, t, s, b, w: 0, h: 0, of: '', off: 0 }); } if (e.el.dataset.k !== q.kind) e.el.dataset.k = q.kind; text(e.t, q.text); text(e.s, q.sub ?? ''); text(e.b, q.bubble ?? ''); cls(e.b, 'on', !!q.bubble); cls(e.el, 'talks', !!q.talk); if (q.sub) places.push({ q, e }); else e.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`; }
    for (const { q, e } of places) { const of = q.kind + q.text + q.sub!.length; if (of !== e.of) { e.of = of; e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; } } spread(places.map(({ q, e }) => ({ x: q.x, y: q.y, w: e.w, h: e.h })), 88).forEach((d, i) => { const { q, e } = places[i]; e.off += (d - e.off) * 0.25; e.el.style.transform = `translate(${q.x.toFixed(1)}px,${(q.y + e.off).toFixed(1)}px) translate(-50%,-100%)`; }); cls(this.$.labels, 'under', this.bannerT > 0);
    for (const [id, e] of this.labels) if (!seen.has(id)) { e.el.remove(); this.labels.delete(id); } }
  dispose() { this.root.remove(); }
}
export type { World };
