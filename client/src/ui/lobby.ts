import { CREW, DELAYS, SEATS, SPECTATORS, type RoleId } from '../../../shared/constants';
import { CHAOS, helpers, rolesIn } from '../../../shared/chaos';
import { ability, MODE_NAME, MODES, type Mode } from '../../../shared/dawn';
import { REACH_DEFAULT } from '../../../shared/speech';
import type { LobbyPlayer, LobbyState, Look, RoomSettings } from '../../../shared/types';
import type { Voice } from '../audio/Voice';
import { DEFAULT_LOOK, HER, PEOPLE, PERSON } from '../characters/looks';
import { publicUrl } from '../game/desktop';
import { prefs } from '../game/prefs';
import type { NetStatus } from '../multiplayer/Net';
import { cls, h, text } from './dom';
import { levelText, MODE_TEXT, WEATHER_TEXT } from './front';
import { roleIcon, SHORT } from './roles';
import { drawIcon, micChoice, micIcon, muteButton } from './voice';

/** What the room sounds like: somebody comes in, goes, or gives the sign. */
export type Cue = 'join' | 'leave' | 'ready' | 'host';
export interface LobbyActions { ready(v: boolean): void; role(r: RoleId | null): void; settings(s: Partial<RoomSettings>): void; start(): Promise<string | null>; leave(): void; kick(id: string): void; /** Make somebody else the host. */ host(id: string): void; /** Take a free seat, or give yours up and watch. */ seat(play: boolean): void; look(l: Look): void; toast(t: string): void; /** Microphone and volumes. */ voices(): void; cue(c: Cue): void }

const SW = { top: ['#d39a2d', '#1f7a6d', '#8f2f35', '#3c4a66', '#e4ddcb', '#2b2d30', '#7c4a86', '#4e7a3a', '#c25a2a', '#5d9ab5'], bottom: ['#33476b', '#22262c', '#4a4438', '#6a6558', '#7a5a3a', '#8b8f92'], shoe: ['#3c4b5c', '#d7432b', '#26282b', '#59636e', '#b9b2a2', '#2f6b57'], hair: ['#17110d', '#3a2417', '#5b5a58', '#7a2f1f'] };
type Pick = [value: number, name: string][];
const list = (...n: string[]): Pick => n.map((t, i) => [i, t]);
/** What there is to wear: his wardrobe and hers. */
const HIS = { top: list('T-shirt', 'Shirt', 'Hoodie', 'Kurta', 'Sleeveless'), bottom: list('Jeans', 'Shorts', 'Joggers', 'Cargo pants'), hair: list('Side part', 'Buzz cut', 'Cap', 'Curls', 'Fringe', 'Swept', 'Crop', 'Cap, back'), beard: list('None', 'Beard', 'Stubble', 'Moustache', 'Short beard') };
const HERS: typeof HIS = { top: [[0, 'T-shirt'], [1, 'Shirt'], [3, 'Kurta']], bottom: [[0, 'Jeans'], [2, 'Joggers']], hair: list('Long', 'Braid', 'Ponytail'), beard: [] };
const PATTERN = list('Plain', 'Stripes', 'Checks', 'Chest band', 'Dots', 'Spider', 'Badge', 'Waffle', 'Raglan');

/** Changing clothes, with the person on the platform as the mirror. */
function wardrobe(wear: (l: Look) => void) {
  const root = h('aside.wardrobe', { 'aria-label': 'Outfit' }); let l: Look = prefs.look; root.hidden = true;
  const put = (k: keyof Look, v: unknown) => { l = { ...l, [k]: v } as Look; wear(l); draw(); root.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus(); };
  const pick = (label: string, o: Pick, k: keyof Look) => { if (o.length < 2) return null; const i = Math.max(0, o.findIndex(q => q[0] === l[k])); return h('div.pick', null, h('span', null, label), h('button', { 'aria-label': 'Previous ' + label, onclick: () => put(k, o[(i + o.length - 1) % o.length][0]) }, '‹'), h('b', null, o[i][1]), h('button', { 'data-k': k, 'aria-label': 'Next ' + label, onclick: () => put(k, o[(i + 1) % o.length][0]) }, '›')); };
  const sw = (label: string, colours: string[], k: keyof Look) => h('div.sw', null, h('span', null, label), h('div', null, colours.map(c => h('button', { style: 'background:' + c, 'aria-label': `${label} ${c}`, 'aria-pressed': c === l[k] ? 'true' : 'false', onclick: () => put(k, c) }))));
  const draw = () => { const W = l.who === HER ? HERS : HIS; root.replaceChildren(h('h3', null, 'Your outfit'), h('div.people', { role: 'group', 'aria-label': 'Character' }, PEOPLE.map(p => h('button', { 'aria-pressed': p.who === l.who ? 'true' : 'false', onclick: () => { l = { ...p }; wear(l); draw(); } }, PERSON[p.who]))), h('button', { onclick: () => { wear({ ...DEFAULT_LOOK }); root.hidden = true; } }, 'Match my role'),
    ...[pick('Top', W.top, 'top'), pick('Pattern', PATTERN, 'pattern'), sw('Top colour', SW.top, 'topColor'), sw('Second colour', SW.top, 'topAccent'), pick('Bottom', W.bottom, 'bottom'), sw('Bottom colour', SW.bottom, 'bottomColor'), sw('Shoes', SW.shoe, 'shoeColor'), pick('Hair', W.hair, 'hair'), sw('Hair colour', SW.hair, 'hairColor'), pick('Skin', list('1', '2', '3', '4'), 'skin'), pick('Glasses', list('None', 'Clear', 'Dark'), 'glasses'), pick('Facial hair', W.beard, 'beard')].filter(q => q !== null), h('p', null, 'Body type and face belong to the character.'), h('button.primary', { onclick: () => { root.hidden = true; } }, 'Done')); };
  return { root, open(on: Look) { l = on; draw(); root.hidden = false; } };
}

/** Everything the host decides about tonight. The others can read it. */
function rules(o: RoomSettings, on: boolean, set: (s: Partial<RoomSettings>) => void) {
  const seg = <T extends string | number>(label: string, cur: T, opts: [T, string][], put: (v: T) => void, note = '') => h('fieldset', on ? null : { disabled: true }, h('legend', null, label), h('div.seg', null, opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': v === cur ? 'true' : 'false', onclick: () => put(v) }, t))), note ? h('p', null, note) : null);
  const dawn = o.mode === 'dawn', chaos = o.mode === 'chaos', reach = o.reach ?? REACH_DEFAULT; return [
    seg('Tonight', o.mode ?? 'search', MODES.map(m => [m, MODE_NAME[m]] as [Mode, string]), v => set({ mode: v }), MODE_TEXT[o.mode ?? 'search']),
    dawn ? '' : seg('Location delay', o.difficulty, [['easy', `Easy ${DELAYS.easy}s`], ['normal', `Normal ${DELAYS.normal}s`], ['hard', `Hard ${DELAYS.hard}s`]], v => set({ difficulty: v }), 'How old each location from Dad is.'),
    seg(chaos ? 'The shapeshifter' : 'The anomaly', o.level ?? 'normal', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['nightmare', 'Nightmare']], v => set({ level: v }), levelText(o.level ?? 'normal', o.mode)),
    seg('Weather', o.time, [['night', 'Dry'], ['monsoon', 'Monsoon']], v => set({ time: v }), WEATHER_TEXT[o.time]),
    dawn ? '' : seg('Time limit', o.minutes, [[10, '10 min'], [15, '15 min'], [20, '20 min']], v => set({ minutes: v })),
    seg('Voice range', reach, [[20, '20 m'], [40, '40 m'], [80, '80 m'], [0, 'Phone']], v => set({ reach: v }), (reach ? `Friends hear each other up to ${reach} metres away, louder when they are closer. Rain and walls take some of it.` : 'Friends hear each other everywhere: close by in the street, further away over the phone.') + (chaos ? ` Nobody has a line to the shapeshifter, or to Elrich before he is found. They are heard up to ${CHAOS.voice} metres.` : '')),
    dawn ? '' : seg('Friend’s house', o.destination, [[0, 'A'], [1, 'B'], [2, 'C']], v => set({ destination: v }), 'Where Elrich has to be walked to.'),
    seg('Practice bots', o.bots ? 1 : 0, [[0, 'Off'], [1, 'On']], v => set({ bots: !!v }), chaos ? `Bots fill the friends up to ${CHAOS.crew}. The game itself plays the shapeshifter or Elrich if nobody does.` : `Bots fill the team up to ${CREW}.`)];
}

/** How many bots would come along. */
const helping = (s: LobbyState) => { const p = s.players.filter(q => !q.bot); return s.settings.mode === 'chaos' ? helpers(p.map(q => q.role)) : Math.max(0, CREW - p.length); };

/** The team waits on the forecourt of Virar station. Everything to read and to press keeps to the edges, one card under each of them. */
export function lobbyScreen(a: LobbyActions, v: Voice) {
  let st: LobbyState | null = null, me = '', net: NetStatus = 'online', busy = false; const drawn = new Map<string, string>();
  /** True when this part has to be drawn again. A button replaced between press and release would lose the click. */ const fresh = (k: string, ...v: unknown[]) => { const s = JSON.stringify(v); if (drawn.get(k) === s) return false; drawn.set(k, s); return true; };

  // the room: its code, who can still come in, and how good the line to the server is
  const code = h('strong', null, '-----'), copy = async (t: string, ok: string) => { try { await navigator.clipboard.writeText(t); a.toast(ok); } catch { a.toast('Copy is blocked by the browser. The code is ' + code.textContent); } };
  const seats = h('div.seats', { role: 'status' }), pips = h('i', { 'aria-hidden': 'true' }, Array.from({ length: SEATS }, () => h('u'))), free = h('span'); seats.append(pips, free);
  const feed = h('div.feed', { 'aria-live': 'polite' }), signal = h('div.status', { role: 'status', 'data-s': 'online' }, 'Connected');
  const room = h('div.room', null, h('button.name-board.small', { 'aria-label': 'Copy the room code', title: 'Copy the room code', onclick: () => copy(code.textContent!, 'Room code copied.') }, h('small', null, 'ROOM CODE'), code), h('div.share', null, h('div', null, h('button.primary', { onclick: () => copy(`${publicUrl()}/?room=${code.textContent}`, 'Invite link copied. Send it to the group.') }, 'Copy invite link'), signal), seats));
  const say = (t: string, tone: 'in' | 'out' | 'go' | '' = '') => { const e = h('p', tone ? { 'data-t': tone } : null, t); feed.append(e); while (feed.children.length > 3) feed.firstChild!.remove(); setTimeout(() => e.classList.add('old'), 4600); setTimeout(() => e.remove(), 5000); };

  // tonight's match, on the board
  const sum = h('dl.sum'), side = h('div.rules'), change = h('button', { 'aria-expanded': 'false', onclick: () => open(!!drawer.hidden) }, 'Match settings'), board = h('div.match', null, sum, change);
  const drawer = h('aside.wardrobe.drawer', { 'aria-label': 'Match settings' }, h('h3', null, 'Match settings'), side, h('button.primary', { onclick: () => open(false) }, 'Done')); drawer.hidden = true;
  const ward = wardrobe(a.look), open = (on: boolean) => { drawer.hidden = !on; change.setAttribute('aria-expanded', String(on)); if (on) ward.root.hidden = true; };

  const cards = Array.from({ length: SEATS }, () => h('article.card')), bench = h('section.bench', { 'aria-label': 'Spectators' }), foot = h('div.foot'), err = h('p.err', { role: 'alert' });
  const mic = micChoice(v, 'lobby', h('button', { onclick: () => a.voices(), 'aria-label': 'Voice chat: microphone and volumes' }, 'Voice chat'));
  const root = h('div.screen.lobby', null, h('header', null, room, feed, board), h('div.cards', null, cards), bench, ward.root, drawer, h('footer', null, err, foot));

  const state = (p: LobbyPlayer) => !p.connected ? ['wait', 'Reconnecting…'] : p.ready ? ['go', 'Ready'] : p.host ? ['host', 'Starts the match'] : ['stop', 'Not ready'];
  const lamp = (p: LobbyPlayer) => { const [s, t] = state(p); return h('span.st', { 'data-s': s }, h('i', { 'aria-hidden': 'true' }), t); };
  const what = (r: RoleId | null, mode?: Mode) => r ? ability(r, mode) : mode === 'chaos' ? 'Pick a role. If you leave it open, you may become the shapeshifter or Elrich.' : 'Pick a role, or get a random one when the match starts.';
  function empty(c: HTMLElement, i: number, s: LobbyState, host: boolean) {
    const room = i < s.players.length + helping(s), bot = s.settings.bots && room, first = i === s.players.length; delete c.dataset.role; c.className = 'card empty';
    c.replaceChildren(h('b', null, bot ? 'Bot' : 'Free seat'), h('small', null, bot ? 'Joins when the match starts' : s.settings.bots ? 'For one more friend' : 'Send a friend the invite link'), ...(first && host && room ? [h('button', { onclick: () => a.settings({ bots: !s.settings.bots }) }, s.settings.bots ? 'Play without bots' : 'Fill empty seats with bots')] : []));
  }
  function own(c: HTMLElement, p: LobbyPlayer, s: LobbyState, taken: Set<RoleId | null>, look: Look) {
    const held = c.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.r : undefined, name = h('span.role', null, p.role ? SHORT[p.role] : 'Any role'), note = h('small', null, what(p.role, s.settings.mode));
    /* pointing at a role explains it before it is picked */ const show = (r: RoleId | null) => { text(name, r ? SHORT[r] : 'Any role'); text(note, r && r !== p.role && taken.has(r) ? `${s.players.find(q => q.role === r)?.name ?? 'Somebody'} has this one.` : what(r, s.settings.mode)); };
    const roles = h('div.roles', { role: 'group', 'aria-label': 'Your role', style: `--n:${rolesIn(s.settings.mode).length}`, onpointerleave: () => show(p.role), onfocusout: () => show(p.role) }, rolesIn(s.settings.mode).map(r => h('button', { 'data-r': r, 'aria-label': SHORT[r], 'aria-disabled': taken.has(r) ? 'true' : null, 'aria-pressed': p.role === r ? 'true' : 'false', onpointerenter: () => show(r), onfocus: () => show(r), onclick: () => { if (!taken.has(r)) a.role(p.role === r ? null : r); } }, roleIcon(r))));
    c.replaceChildren(top(p), roles, name, note, h('div.line', null, lamp(p), h('button', { onclick: () => { if (ward.root.hidden) { open(false); ward.open(look); } else ward.root.hidden = true; } }, 'Outfit'))); if (held) c.querySelector<HTMLElement>(`[data-r=${held}]`)?.focus();
  }
  const top = (p: LobbyPlayer) => h('div.top', null, h('b', null, p.name), p.bot ? null : micIcon(), p.host ? h('span.tag', null, 'HOST') : null, p.id === me ? h('span.tag.you', null, 'YOU') : null);
  function other(c: HTMLElement, p: LobbyPlayer, s: LobbyState, host: boolean) {
    const admin = host && !p.bot ? h('div.admin', null, p.connected ? h('button', { onclick: () => a.host(p.id) }, 'Make host') : null, h('button.danger', { onclick: () => a.kick(p.id), 'aria-label': `Remove ${p.name}` }, 'Remove')) : null, more = admin && h('button.more', { 'aria-expanded': 'false', 'aria-label': `More for ${p.name}`, onclick: () => { const on = c.classList.toggle('manage'); more!.setAttribute('aria-expanded', String(on)); } }, h('i'));
    c.replaceChildren(top(p), h('span.role', null, p.role ? [roleIcon(p.role), SHORT[p.role]] : 'Any role'), h('small', null, p.role ? ability(p.role, s.settings.mode) : 'Gets a random role when the match starts.'), ...(admin ? [admin] : []), h('div.line', null, lamp(p), p.bot ? null : h('span', null, muteButton(v, p.id, p.name), more)));
  }

  /** What has happened in the room since the last time, in words and sounds. */
  function news(was: LobbyState, s: LobbyState) {
    const all = (q: LobbyState) => new Map([...q.players.filter(p => !p.bot), ...(q.watchers ?? [])].map(p => [p.id, p])), A = all(was), B = all(s), sat = new Set(was.players.map(p => p.id)), sits = new Set(s.players.map(p => p.id));
    for (const [id, p] of B) { if (id === me) continue; const q = A.get(id); if (!q) { say(sits.has(id) ? `${p.name} joined` : `${p.name} came to watch`, 'in'); a.cue('join'); } else if (sits.has(id) !== sat.has(id)) say(sits.has(id) ? `${p.name} takes a seat` : `${p.name} watches instead`, 'in'); else if (q.connected !== p.connected) say(p.connected ? `${p.name} is back` : `${p.name} lost the connection`, p.connected ? 'in' : 'out'); }
    for (const [id, p] of A) if (!B.has(id) && id !== me) { say(`${p.name} left`, 'out'); a.cue('leave'); }
    const host = s.players.find(p => p.host); if (host && host.id !== was.players.find(p => p.host)?.id && was.players.length) { say(host.id === me ? 'You are the host now' : `${host.name} is the host now`, 'go'); if (host.id === me) a.cue('host'); }
    for (const p of s.players) if (p.ready && !p.bot && was.players.some(q => q.id === p.id && !q.ready)) { a.cue('ready'); const c = cards[s.players.indexOf(p)]; c.classList.remove('lit'); void c.offsetWidth; c.classList.add('lit'); }
  }

  /** The bottom row: what is missing, and the one button that matters. */
  function actions(s: LobbyState) {
    const mine = s.players.find(p => p.id === me), host = !!mine?.host, guest = !mine, n = s.players.length, others = s.players.filter(p => !p.host && !p.ready).length, bots = s.settings.bots, on = net === 'online', can = on && !busy && (n >= 2 || bots) && !others, open = s.players.filter(p => !p.bot).length < SEATS;
    if (!fresh('foot', n, others, can, bots, host, mine?.ready, guest, open, on, busy)) return;
    const hint = !on ? 'Waiting for the connection' : guest ? open ? 'There is a free seat' : 'You are watching' : n < 2 && !bots ? 'Invite a friend or add bots to start' : others ? `Waiting for ${others} to get ready` : host ? n < 2 ? 'Ready when you are' : 'Everyone is ready' : 'Waiting for the host to start';
    const start = async () => { busy = true; actions(s); const r = await a.start(); busy = false; err.textContent = r ?? ''; if (st) actions(st); };
    foot.replaceChildren(h('button', { onclick: a.leave }, 'Leave room'), mic, h('span.hint', { role: 'status' }, hint), guest ? h('button.primary.big', { disabled: !open || !on, onclick: () => a.seat(true) }, open ? 'Take a seat' : 'No free seat') : host ? h('button.primary.big' + (can ? '.now' : ''), { disabled: !can, onclick: () => void start() }, busy ? 'Starting…' : 'Start game') : h('button.primary.big', { 'aria-pressed': mine?.ready ? 'true' : 'false', disabled: !on, onclick: () => a.ready(!mine?.ready) }, mine?.ready ? 'Not ready' : 'I am ready')); if (can) err.textContent = '';
  }

  return {
    root, cards, error(t: string) { err.textContent = t; },
    /** The line to the server: a lamp, and how long a message takes. */
    net(s: NetStatus, rtt: number) { signal.dataset.s = s; text(signal, s === 'online' ? rtt > 1 ? `Connected, ${Math.round(rtt)} ms` : 'Connected' : s === 'closed' ? 'Disconnected by the server' : 'Connection lost. Reconnecting…'); cls(signal, 'poor', s === 'online' && rtt > 250); if (s !== net) { net = s; cls(root, 'offline', s !== 'online'); if (st) actions(st); } },
    /** Lights up whoever is speaking. */
    talk(f: (id: string) => boolean, loud: (id: string) => number) { const show = (e: HTMLElement, id: string, mic: boolean) => { cls(e, 'talks', f(id)); const i = e.querySelector<HTMLElement>('.mi'); if (i) drawIcon(i, mic, loud(id)); }; cards.forEach((c, i) => { const p = st?.players[i]; if (p) show(c, p.id, !!p.mic); else cls(c, 'talks', false); }); for (const w of st?.watchers ?? []) { const e = bench.querySelector<HTMLElement>(`[data-w="${w.id}"]`); if (e) show(e, w.id, !!w.mic); } },
    set(s: LobbyState, id: string, looks: Look[]) {
      const was = st; st = s; me = id; code.textContent = s.code; const mine = s.players.find(p => p.id === id), host = !!mine?.host, taken = new Set<RoleId | null>(s.players.filter(p => p.id !== id).map(p => p.role)), o = s.settings;
      cards.forEach((c, i) => {
        const p = s.players[i], key = p ? { ...p, mic: 0 } : null; if (!fresh('card' + i, key, p?.id === id, host, p?.id === id ? [...taken] : 0, o.bots, o.mode, looks[i], !!p && v.muted.has(p.id), p ? 0 : helping(s))) return; if (!p) return empty(c, i, s, host);
        const come = c.dataset.id !== p.id; c.dataset.id = p.id; if (p.role) c.dataset.role = p.role; else delete c.dataset.role; c.className = 'card' + (p.ready ? ' ready' : '') + (p.id === id ? ' mine' : '') + (p.connected ? '' : ' away') + (come && was ? ' new' : ''); if (p.id === id) own(c, p, s, taken, looks[i]); else other(c, p, s, host);
      }); for (let i = s.players.length; i < SEATS; i++) delete cards[i].dataset.id;
      const W = s.watchers ?? [], people = s.players.filter(p => !p.bot).length; [...pips.children].forEach((u, i) => { (u as HTMLElement).dataset.s = i < people ? 'on' : o.bots && i < people + helping(s) ? 'bot' : ''; }); text(free, people < SEATS ? `${people} of ${SEATS} seats taken` : W.length < SPECTATORS ? 'All seats taken. More can watch' : 'The room is full');
      if (fresh('rules', o, host)) {
        const cap = (t: string) => t[0].toUpperCase() + t.slice(1), row = (k: string, v: string) => h('div', null, h('dt', null, k), h('dd', null, v)), dawn = o.mode === 'dawn';
        sum.replaceChildren(row('Tonight', MODE_NAME[o.mode ?? 'search']), row(o.mode === 'chaos' ? 'Shapeshifter' : 'The anomaly', cap(o.level ?? 'normal')), row('Weather', o.time === 'monsoon' ? 'Monsoon' : 'Dry'), ...(dawn ? [row('Until', '5 AM')] : [row('Location delay', `${DELAYS[o.difficulty]} s`), row('Time limit', `${o.minutes} min`)])); side.replaceChildren(...rules(o, host, a.settings)); if (was) { board.classList.remove('news'); void board.offsetWidth; board.classList.add('news'); }
      }
      bench.hidden = !W.length && people < 2;
      if (fresh('bench', W.map(w => ({ ...w, mic: 0 })), id, host, people, W.map(w => v.muted.has(w.id)))) bench.replaceChildren(h('h3', null, 'Spectators', h('span', null, ` ${W.length} of ${SPECTATORS}`)), h('ul', null, W.map(w => h('li' + (w.connected ? '' : '.away'), { 'data-w': w.id }, h('b', null, w.name), micIcon(), w.id === id ? h('span.tag.you', null, 'YOU') : [muteButton(v, w.id, w.name), host ? h('button', { onclick: () => a.kick(w.id), 'aria-label': `Remove ${w.name}` }, 'Remove') : null]))),
        h('p', null, !mine ? 'You see the match through your friends and can talk to them. The anomaly does not hear you.' : W.length ? '' : people < SEATS ? 'Friends who only want to watch can do that, and talk to you.' : 'All seats are taken. Whoever joins now can watch and talk.'), mine && people > 1 && W.length < SPECTATORS ? h('button', { onclick: () => a.seat(false) }, 'Watch instead') : '');
      if (was) news(was, s); actions(s);
    },
  };
}
