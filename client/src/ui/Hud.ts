import { ELRICH_CHAT, QUICK_CHAT, ROLES, type RoleId } from '../../../shared/constants';
import type { LobbyPlayer, World } from './types';
import { MapView, type MapItem } from './MapView';
import { cls, css, h, mmss, text } from './dom';

export interface Label { id: string; x: number; y: number; text: string; sub?: string; kind: string; bubble?: string; edge?: boolean }
export interface HudState { stamina: number; tired: boolean; crouch: boolean; clock: number; late?: string; head: number; prompt?: string; elrich?: { alert: number; dist: number; health: number; cash: number; hideLeft: number; throwCd: number }; friend?: { searching: number; catchCd: number; gateBlocked: boolean }; loc?: { area: string; age: number } | null; nextHint?: string; team: { p: LobbyPlayer; status: string; dist: number | null }[]; me: { x: number; z: number; yaw: number }; items: MapItem[]; confused: boolean }

/** In-game overlay. The top bar borrows from the route indicator inside a Mumbai local. */
export class Hud {
  readonly root = h('div.hud'); private $: Record<string, HTMLElement> = {}; private mini = h('canvas.mini', { width: 420, height: 420 }); private big = h('canvas.big'); private labels = new Map<string, { el: HTMLElement; t: HTMLElement; s: HTMLElement; b: HTMLElement }>(); private items: MapItem[] = []; mapOpen = false; chatOpen = false; private bannerT = 0; private captionT = 0; private teamRows = new Map<string, HTMLElement[]>();
  onMark: (x: number, z: number) => void = () => {}; onChat: (i: number) => void = () => {}; onAnswer: () => void = () => {}; onRide: () => void = () => {}; onCloseMap: () => void = () => {};
  constructor(parent: HTMLElement, readonly role: RoleId, private map: MapView) {
    const E = role === 'elrich', $ = this.$, r = (k: string, sel: string, ...c: (Node | string)[]): HTMLElement => ($[k] = h(sel, null, ...c)); const bar = (k: string, name: string) => h('div.bar.' + k, { 'aria-label': name }, h('span', null, name), h('i', null, r(k, 'b')));
    const top = E ? h('div.route', null, h('span.stn', null, h('em', { lang: 'mr' }, 'विरार'), 'VIRAR'), h('div.rail', null, r('done', 'u'), r('pos', 's')), h('span.stn.home', null, h('em', { lang: 'mr' }, 'घर'), 'HOME'), h('div.km', null, r('km', 'strong', '7.0'), h('small', null, 'KM LEFT')))
      : h('div.route.led', null, h('div', null, h('small', null, 'LAST KNOWN LOCATION'), r('area', 'strong', 'WAITING FOR DAD')), h('div.age', null, r('age', 'strong', '--'), h('small', null, 'SECONDS OLD')));
    this.root.append(h('i.aim'), top, h('div.clock', null, r('clock', 'strong', '15:00'), r('clockL', 'small', E ? 'BEFORE SUNRISE' : 'SEARCH TIME LEFT')),
      E ? r('alert', 'div.alert', h('div.eye', null, h('i')), h('div.meter', null, r('alertB', 'b')), r('alertT', 'small', 'UNSEEN')) : r('team', 'div.team'),
      h('div.corner', null, h('div.disc', null, this.mini, r('north', 'div.north', 'N')), h('div.vitals', null, E ? bar('health', 'HEALTH') : null, bar('stamina', 'STAMINA'), E ? h('div.cash', null, h('small', null, 'CASH'), r('cash', 'strong', '₹50')) : null, r('stance', 'small.stance'))),
      E ? h('div.phone', null, h('div.scr', null, h('div.bat', null, h('i')), h('b', null, '0%'), h('small', null, 'Connect charger'))) : '',
      h('div.act', null, r('ring', 'div.ring', r('ringT', 'span')), r('prompt', 'div.prompt')), r('skill', 'div.skill'), r('toasts', 'div.toasts'), r('log', 'div.log'), r('chat', 'div.chatmenu'), r('call', 'div.call'), r('offer', 'div.offer'), r('labels', 'div.labels'), r('banner', 'div.banner'), r('caption', 'div.caption'), r('head', 'div.headstart'), r('dbg', 'pre.dbg'), r('net', 'div.netwarn', 'Connection lost. Reconnecting, your seat is saved…'),
      r('mapw', 'div.mapw', h('header', null, h('h2', null, E ? 'The way home' : 'Search map'), h('p', null, E ? 'You can see the town, not your friends.' : 'Click anywhere to mark it as suspicious for the team.'), h('button.x', { onclick: () => this.onCloseMap(), 'aria-label': 'Close map' }, 'Close  M')), this.big));
    this.big.onclick = e => { if (!E) { const p = this.map.pick(this.big, e); this.onMark(p.x, p.z); } }; for (const [i, t] of (E ? ELRICH_CHAT : QUICK_CHAT).entries()) $.chat.append(h('button', { onclick: () => this.onChat(i) }, h('kbd', null, String(i + 1)), t)); parent.append(this.root); this.objective();
  }
  private objective() { const E = this.role === 'elrich'; this.$.skill.replaceChildren(...(E ? [['G', 'Throw stone', 'stone'], ['C', 'Crouch', 'crouch'], ['Q', 'Walk casually', ''], ['L', 'Torch', 'torch'], ['T', 'Talk', '']] : [['LMB', 'Grab', 'grab'], ['V', 'Mark spot', ''], ['L', 'Torch', 'torch'], ['M', 'Map', ''], ['T', 'Team chat', '']]).map(([k, n, id]) => { const el = h('div.key', null, h('kbd', null, k), n, h('i')); if (id) this.$[id] = el; return el; })); }

  update(s: HudState, dt: number) {
    const $ = this.$; css($.stamina, 'width', s.stamina.toFixed(0) + '%'); cls($.stamina, 'low', s.tired); text($.clock, mmss(s.clock)); if (s.late) text($.clockL, `TIME LEFT · ${s.late}`); cls($.clock, 'hot', s.clock < 60 && s.head <= 0); text($.stance, s.tired ? 'OUT OF BREATH' : s.crouch ? 'CROUCHING' : '');
    text($.prompt, s.prompt ?? ''); cls($.prompt, 'on', !!s.prompt);
    if (s.elrich) { const e = s.elrich; text($.km, Math.max(0, e.dist).toFixed(1)); const p = Math.max(0, Math.min(100, (1 - e.dist / 7) * 100)).toFixed(1) + '%'; css($.done, 'width', p); css($.pos, 'left', p); css($.health, 'width', e.health + '%'); cls($.health, 'low', e.health < 35); text($.cash, '₹' + e.cash); css($.alertB, 'width', e.alert + '%'); text($.alertT, e.hideLeft > 0 ? `HIDDEN ${Math.ceil(e.hideLeft)}s` : e.alert >= 100 ? 'SPOTTED! RUN!' : e.alert > 45 ? 'THEY NOTICE YOU' : e.alert > 4 ? 'SOMEONE IS LOOKING' : 'UNSEEN'); $.alert.dataset.lv = e.hideLeft > 0 ? 'hid' : e.alert >= 100 ? '3' : e.alert > 45 ? '2' : e.alert > 4 ? '1' : '0'; this.cool($.stone, e.throwCd, 20); }
    if (s.friend) { const p = s.friend.searching; css($.ring, '--p', (p * 100).toFixed(0)); cls($.ring, 'on', p > 0); text($.ringT, p > 0 ? 'SEARCHING' : ''); this.cool($.grab, s.friend.catchCd, 1.6); text($.area, s.loc ? s.loc.area.toUpperCase() : 'WAITING FOR DAD'); text($.age, s.loc ? String(Math.round(s.loc.age)) : '--'); this.teamList(s.team); }
    text($.head, s.head > 0 ? (this.role === 'elrich' ? `FRIENDS LEAVE IN ${Math.ceil(s.head)}` : `SEARCH STARTS IN ${Math.ceil(s.head)}`) : ''); cls($.head, 'on', s.head > 0);
    this.items = s.items; const yaw = s.confused ? s.me.yaw + performance.now() / 260 : s.me.yaw; this.map.mini(this.mini, s.me.x, s.me.z, yaw, s.items); const R = 44; css($.north, 'transform', `translate(${(Math.sin(yaw - Math.PI) * -R * 0).toFixed(0)}px,0) rotate(${(yaw + Math.PI - this.map.turn(s.me.x)).toFixed(2)}rad)`); if (this.mapOpen) { const b = this.big, d = Math.min(devicePixelRatio, 2), w = Math.round(b.clientWidth * d), q = Math.round(b.clientHeight * d); if (b.width !== w || b.height !== q) { b.width = w; b.height = q; } this.map.full(b, this.items); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $.banner.classList.remove('on'); if (this.captionT > 0 && (this.captionT -= dt) <= 0) $.caption.classList.remove('on');
  }
  private cool(el: HTMLElement | undefined, left: number, total: number) { if (!el) return; css(el, '--cd', (left / total * 100).toFixed(0) + '%'); cls(el, 'cooling', left > 0); }
  private teamList(t: HudState['team']) { for (const { p, status, dist } of t) { let r = this.teamRows.get(p.id); if (!r) { const n = h('b'), s = h('small'), d = h('span'); this.$.team.append(h('div.mate', { 'data-role': p.role }, h('i'), h('div', null, n, s), d)); this.teamRows.set(p.id, r = [n, s, d]); } text(r[0], p.name); text(r[1], `${ROLES[p.role!].tag} · ${status}`); text(r[2], dist === null ? 'YOU' : Math.round(dist) + ' m'); } }

  toast(title: string | undefined, body: string, tone = 'info') { const el = h('div.toast.' + tone, { role: 'status' }, title ? h('b', null, title) : null, h('span', null, body)); this.$.toasts.append(el); while (this.$.toasts.children.length > 4) this.$.toasts.firstChild!.remove(); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 3600 + body.length * 45); }
  banner(t: string, sub = '', secs = 2.6, tone = '') { this.$.banner.replaceChildren(h('strong', null, t), sub ? h('span', null, sub) : ''); this.$.banner.className = 'banner on ' + tone; this.bannerT = secs; }
  caption(t: string, secs: number, lang?: string) { this.$.caption.replaceChildren(h('span', lang ? { lang } : null, t)); this.$.caption.classList.add('on'); this.captionT = secs; }
  chat(from: string, t: string) { const el = h('div', null, h('b', null, from), ' ' + t); this.$.log.append(el); while (this.$.log.children.length > 5) this.$.log.firstChild!.remove(); setTimeout(() => el.remove(), 9000); }
  call(on: boolean) { this.$.call.replaceChildren(); cls(this.$.call, 'on', on); if (on) this.$.call.append(h('small', null, 'INCOMING CALL'), h('div.ava', null, 'पप्पा'), h('strong', null, "ELRICH'S DAD"), h('span', null, 'Mobile'), h('button', { onclick: () => this.onAnswer() }, h('kbd', null, 'F'), 'Answer')); }
  offer(on: boolean) { this.$.offer.replaceChildren(); cls(this.$.offer, 'on', on); if (on) this.$.offer.append(h('b', null, 'AUTO DRIVER'), h('span', null, '"Boss, kidhar? I will drop you a little ahead."'), h('button', { onclick: () => this.onRide() }, h('kbd', null, 'F'), 'Get in (₹20 to ₹50)')); }
  toggleChat(v = !this.chatOpen) { this.chatOpen = v; cls(this.$.chat, 'on', v); }
  toggleMap(v = !this.mapOpen) { this.mapOpen = v; cls(this.$.mapw, 'on', v); }
  torchKey(on: boolean) { this.$.torch.style.display = on ? '' : 'none'; }
  cinema(on: boolean) { cls(this.root, 'cine', on); }
  offline(on: boolean) { cls(this.$.net, 'on', on); }
  debug(t: string) { cls(this.$.dbg, 'on', !!t); text(this.$.dbg, t); }
  setLabels(l: Label[]) { const seen = new Set<string>(); for (const q of l) { seen.add(q.id); let e = this.labels.get(q.id); if (!e) { const t = h('b'), s = h('small'), b = h('p'), el = h('div.lbl', null, b, t, s); this.$.labels.append(el); this.labels.set(q.id, e = { el, t, s, b }); } if (e.el.dataset.k !== q.kind) e.el.dataset.k = q.kind; text(e.t, q.text); text(e.s, q.sub ?? ''); text(e.b, q.bubble ?? ''); cls(e.b, 'on', !!q.bubble); e.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`; } for (const [id, e] of this.labels) if (!seen.has(id)) { e.el.remove(); this.labels.delete(id); } }
  dispose() { this.root.remove(); }
}
export type { World };
