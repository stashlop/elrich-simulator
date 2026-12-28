import { ROLES, type Level, type RoleId } from '../../../shared/constants';
import type { MatchResult, TimeOfDay } from '../../../shared/types';
import { desktop, DOWNLOAD, installer, onWindows } from '../game/desktop';
import { prefs, savePrefs, type Solo } from '../game/prefs';
import type { NetStatus } from '../multiplayer/Net';
import { h, mmss } from './dom';
import { MATE_COLOR, type MapView } from './MapView';

/** Everything a player sees before and after a match: loading, menu, queue, the short wait and the result. */
export interface MenuActions { play(): void; solo(): void; create(): void; explore(): void; join(code: string): Promise<string | null>; how(): void; settings(): void; credits(): void; name(v: string): void }

const TIPS = ['Dad’s location is always old. Ask where Elrich could have walked since then.', 'Elrich: with your torch off, friends have to come close to see you.', 'Friends: a CCTV camera tells you when he last walked past it.', 'Elrich: swap shirts with a stranger and they take far longer to recognise you.', 'Some people in the crowd dress exactly like Elrich. Do not grab uncles.', 'Elrich: a power bank shows your friends on the map for 15 seconds.', 'Elrich: your clone runs the way you are looking. Turn around and go the other way.', 'Friends: if you see two Elrichs, split up. One of them is a clone.', 'Friends: an auto gets you across town, but you cannot grab from inside.', 'Elrich: throw a stone and they will run to the wrong lane.', 'The Search Expert checks a hiding place more than twice as fast.', 'A cutting chai brings back all your stamina for ₹10.'];
/** One tip at a time, changing by itself until the screen is gone. */
function tips(role?: RoleId) { const list = TIPS.filter(t => !role || !(role === 'elrich' ? /^(Friends:|The Search|Some people|Dad)/ : /^Elrich:/).test(t)); let i = Math.floor(Math.random() * list.length); const p = h('p.tip', null, list[i]), t = setInterval(() => { if (!p.isConnected) { clearInterval(t); return; } p.textContent = list[i = (i + 1) % list.length]; }, 6000); return p; }

const STOPS = ['Churchgate', 'Dadar', 'Andheri', 'Borivali', 'Bhayandar', 'Vasai Road', 'Virar'];
/** The Western line to Virar with a small train on it. Without a position the train just keeps running. */
function line() {
  const train = h('div.train', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), stops = STOPS.map((s, i) => h('li', { style: `left:${i / (STOPS.length - 1) * 100}%` }, s));
  return { root: h('div.rline', null, h('div.rails', null, train), h('ol', null, stops)), at(p: number) { train.style.left = p * 100 + '%'; stops.forEach((s, i) => s.classList.toggle('past', p >= i / (STOPS.length - 1) - 0.005)); } };
}

export function loadingScreen() {
  const l = line(), what = h('span', null, 'Finding a seat near the window'), pc = h('b', null, '0%'), bar = h('div.what', { role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': 0, 'aria-valuemax': 100 }, what, pc); l.at(0);
  return { root: h('div.screen.loading', null, h('div.board', null, h('span', { lang: 'mr' }, 'विरार'), h('strong', null, 'VIRAR'), h('small', null, 'LAST STATION. THEN 7 KM ON FOOT.')), l.root, bar, tips()), set(p: number, t?: string) { l.at(p); const n = Math.round(p * 100); pc.textContent = n + '%'; bar.setAttribute('aria-valuenow', String(n)); if (t) what.textContent = t; } };
}

const GOAL: Record<RoleId, string> = { elrich: 'Walk to your friend’s house and ring the bell before they catch you.', runner: 'Grab Elrich before he gets home. Nobody sprints faster than you.', tracker: 'Grab Elrich before he gets home. You can read the trail of his old locations.', expert: 'Grab Elrich before he gets home. You search hiding places fastest.' };
/** Shown while the town changes to the right time of day before a match. */
export function waitScreen(role: RoleId) { const l = line(); l.root.classList.add('run'); return h('div.screen.wait', { role: 'status' }, h('small', null, 'YOU ARE'), h('h1', null, role === 'elrich' ? 'ELRICH' : ROLES[role].tag.toUpperCase()), h('p.goal', null, GOAL[role]), l.root, tips(role)); }

export function menuScreen(a: MenuActions, prefill = '') {
  const status = h('div.status', { role: 'status' }), err = h('p.err', { role: 'alert' }), code = h('input.code', { id: 'code', maxlength: 5, placeholder: 'CODE', autocomplete: 'off', spellcheck: 'false', value: prefill }); const name = h('input.name', { maxlength: 16, placeholder: 'Your name', 'aria-label': 'Your name', value: prefs.name, autocomplete: 'off', oninput: () => a.name(name.value) });
  const go = async (e?: Event) => { e?.preventDefault(); err.textContent = ''; if (code.value.trim().length < 4) { err.textContent = 'Type the room code your friend sent you.'; code.focus(); return; } const r = await a.join(code.value.trim().toUpperCase()); if (r) err.textContent = r; };
  const row = (name: string, note: string, onclick: () => void) => h('button.dep', { onclick }, h('b', null, name), h('em', null, note)), link = (t: string, onclick: () => void) => h('button.link', { onclick }, t);
  const app = desktop && h('div.host', null, h('span', null, 'Game server'), h('div.seg', null, h('button', { 'aria-pressed': String(!desktop.lan), onclick: () => desktop!.lan && desktop!.host(false) }, 'Online'), h('button', { 'aria-pressed': String(!!desktop.lan), onclick: () => desktop!.lan || desktop!.host(true) }, 'This PC')), desktop.lan ? h('p', null, 'Friends on your Wi-Fi open ', h('b', null, desktop.lan), ' in Chrome or Edge.') : null);
  const inst = link('Install on this PC', () => void installer.run()); installer.watch(() => { inst.hidden = !installer.ready; });
  const root = h('div.screen.menu', null,
    h('div.name-board', null, h('span', { lang: 'mr' }, 'एलरिच सिम्युलेटर'), h('h1', null, 'ELRICH SIMULATOR'), h('p', null, 'THE 7 KM ESCAPE')),
    h('p.tagline', null, '3 friends. 1 lost guy. 7 kilometres. 0% battery.'),
    h('div.ticket', null, h('button.go', { onclick: a.create }, h('b', null, 'CREATE ROOM'), h('span', null, 'Get a code for your 3 friends')), h('form.join', { onsubmit: go }, h('label', { for: 'code' }, 'Have a code?'), h('div', null, code, h('button', { type: 'submit' }, 'Join')))), err,
    h('nav.led-board', { 'aria-label': 'Other ways to play' }, row('PLAY SOLO', 'YOU AND 3 BOTS', a.solo), row('PLAY ONLINE', 'WITH 3 STRANGERS', a.play), row('EXPLORE VIRAR', 'ALONE, NO TIMER', a.explore)),
    h('div.links', null, link('How to play', a.how), link('Settings', a.settings), link('Credits', a.credits), inst, !desktop && onWindows && link('Download for Windows', () => { location.href = DOWNLOAD; }), desktop && link('Quit', () => desktop!.quit())), app,
    h('footer', null, h('label.who', null, 'Travelling as', name), status));
  if (prefill) setTimeout(() => (root.querySelector('.join button') as HTMLElement | null)?.focus());
  return { root, error(t: string) { err.textContent = t; }, net(s: NetStatus) { status.dataset.s = s; status.textContent = s === 'online' ? 'Connected' : s === 'connecting' ? 'Waking the game server…' : s === 'closed' ? 'Disconnected by the server' : 'Server unreachable. Retrying…'; } };
}

const LEVEL_TEXT: Record<Level, [string, string]> = { easy: ['They search the wrong lanes, forget quickly and are slow to grab.', 'He walks home without tricks.'], normal: ['They work out where you could be and check the hiding place next to you.', 'He hides, and sends out clones when you find him.'], hard: ['They cut you off, search one hiding place after another and grab at once.', 'He switches his torch off, hides and uses his clones. Dad is slower too.'] };
/** A match for one person: pick a side, and bots play everybody else. */
export function soloScreen(start: (o: Solo) => void, back: () => void) {
  const o: Solo = { ...prefs.solo }, body = h('div.solo'), set = (p: Partial<Solo>) => { Object.assign(o, p); savePrefs({ solo: { ...o } }); draw(); };
  const seg = <K extends keyof Solo>(label: string, k: K, opts: [Solo[K], string][]) => h('fieldset', null, h('legend', null, label), h('div.seg', null, opts.map(([v, t]) => h('button', { type: 'button', 'data-k': k + v, 'aria-pressed': o[k] === v ? 'true' : 'false', onclick: () => { set({ [k]: v } as Partial<Solo>); (body.querySelector(`[data-k="${k}${v}"]`) as HTMLElement | null)?.focus(); } }, t))));
  const draw = () => { const E = o.role === 'elrich'; body.replaceChildren(
    seg('You are', 'role', [['elrich', 'Elrich'], ['runner', 'Fast runner'], ['tracker', 'Tracker'], ['expert', 'Search expert']]), h('p', null, E ? 'Three bots hunt you. Get home before they grab you.' : `Two bots search with you. ${ROLES[o.role].ability}`),
    seg('Difficulty', 'level', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]), h('p', null, LEVEL_TEXT[o.level][E ? 0 : 1]),
    seg<'time'>('Time of day', 'time', [['night', 'Midnight'], ['evening', 'Evening'], ['afternoon', 'Afternoon'], ['monsoon', 'Monsoon']] as [TimeOfDay, string][])); };
  draw(); return h('div.screen.queue', null, h('div.sheet', null, h('h2', null, 'Play solo'), body, h('div.acts', null, h('button.primary', { onclick: () => start({ ...o }) }, 'Start match'), h('button', { onclick: back }, 'Back to menu'))));
}

export interface QueueState { waiting: number; elapsed: number; timedOut: boolean }
export function queueScreen(cancel: () => void, room: () => void, explore: () => void) {
  const seats = [0, 1, 2, 3].map(i => h('li', null, h('i', { 'aria-hidden': 'true' }), h('span', null, i ? 'Empty' : 'You'))), n = h('strong', null, '1 of 4 seats taken'), t = h('span', null, '0:00'), msg = h('p', null, 'The match starts by itself when all four seats are taken.'), alt = h('button.primary', { onclick: room }, 'Create a private room'); alt.hidden = true; const walk = h('button.primary', { onclick: explore }, 'Explore while you wait'), out = h('button', { onclick: cancel }, 'Stop searching');
  return { root: h('div.screen.queue', null, h('div.sheet', null, h('h2', null, 'Finding players'), h('ol.seats', null, seats), h('div.qline', null, n, t), msg, h('div.acts', null, alt, walk, out), tips())), set(s: QueueState) { const k = Math.min(4, s.waiting); seats.forEach((e, i) => { e.classList.toggle('on', i < k); e.lastChild!.textContent = !i ? 'You' : i < k ? 'Taken' : 'Empty'; }); n.textContent = `${k} of 4 seats taken`; t.textContent = mmss(s.elapsed); if (s.timedOut) { n.textContent = 'Search stopped'; msg.textContent = 'Nobody else is searching right now. Matches need four real players, so invite your friends with a room code instead.'; alt.hidden = false; walk.hidden = true; out.textContent = 'Back to menu'; } } };
}
/** The small reminder that a search is still running while the player walks around town. */
export function queueBadge() { const b = h('b', null, '1 of 4'), t = h('span', null, 'Finding players'), root = h('div.qbadge', { role: 'status' }, b, t); return { root, set(s: QueueState) { b.textContent = s.timedOut ? 'No match' : `${Math.min(4, s.waiting)} of 4`; t.textContent = s.timedOut ? 'Nobody else is searching. Press P for the menu.' : 'Finding players, ' + mmss(s.elapsed); } }; }

const SPEED = 24;
/** Everybody's walk drawn on the map, revealed only once the match is over. */
function replay(r: MatchResult, map: MapView) {
  const cv = h('canvas', { width: 840, height: 520, role: 'img', 'aria-label': 'Map of where everybody walked' }), end = Math.max(1, r.stats.time), bar = h('input', { type: 'range', min: 0, max: end, step: 0.5, value: 0, 'aria-label': 'Match time', oninput: () => { on = false; t = +bar.value; label(); } }), clock = h('output', null, '0:00'), btn = h('button', { onclick: () => { if (t >= end) t = 0; on = !on; label(); } }, 'Pause');
  let t = 0, on = !matchMedia('(prefers-reduced-motion:reduce)').matches, last = performance.now(), drawn = -1, seen = false; if (!on) t = end; const label = () => { btn.textContent = on ? 'Pause' : t >= end ? 'Replay' : 'Play'; bar.value = String(t); clock.textContent = mmss(t); }; label();
  const frame = (now: number) => { if (cv.isConnected) seen = true; else if (seen) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; if (on) { t = Math.min(end, t + dt * Math.max(SPEED, end / 20)); if (t >= end) on = false; label(); } if (t !== drawn) { drawn = t; map.replay(cv, r, t); } requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  const key = (role: RoleId) => r.names[role] ? h('li', { style: '--c:' + (role === 'elrich' ? '#14110c' : MATE_COLOR[role]) }, r.names[role]) : null;
  return h('figure.replay', null, cv, h('div.play', null, btn, bar, clock), h('ul.who-is', null, (['elrich', 'runner', 'tracker', 'expert'] as RoleId[]).map(key)));
}
export function resultScreen(r: MatchResult, isElrich: boolean, map: MapView, again: () => void, menu: () => void, solo = false) {
  const e = r.winner === 'elrich', none = r.winner === 'none', won = none ? null : e === isElrich, s = r.stats; const lines = none ? ['MATCH ABANDONED'] : e ? ['ELRICH HAS REACHED HOME!', '7 KM WALK COMPLETED.', '3 FRIENDS. ZERO SUCCESS.'] : ['ELRICH HAS BEEN CAUGHT!', 'THE SEARCH OPERATION WAS SUCCESSFUL.', 'BETTER LUCK NEXT TIME, ELRICH.']; const st = (v: string, k: string) => h('div', null, h('strong', null, v), h('small', null, k));
  return h('div.screen.result' + (e ? '.home' : '.caught'), null, h('div.sheet', null, h('div.top', null,
    h('div', null, won === null ? null : h('span.verdict', null, won ? 'YOU WIN' : 'YOU LOSE'), h('h1', null, lines[0]), lines.slice(1).map(t => h('h2', null, t)), h('p', null, r.reason), r.awards?.length ? h('ul.awards', null, r.awards.map(w => h('li', null, h('b', null, w.title), h('span', null, `${w.name}, ${w.why}`)))) : null),
    r.paths?.elrich?.length ? replay(r, map) : null),
    h('div.stats', null, st(mmss(s.time), 'match time'), st(s.distanceKm.toFixed(1) + ' km', 'walked by Elrich'), st(String(s.locationUpdates), 'late locations'), st(String(s.wrongTurns), 'wrong turns'), st(String(s.hides), 'times hidden'), st(String(s.sightings), 'times spotted'), st(String(s.misses), 'walked past him'), st(String(s.whiffs), 'missed grabs')), h('div.acts', null, h('button.primary.big', { onclick: again }, solo ? 'Play again' : 'Back to lobby'), h('button', { onclick: menu }, 'Leave to menu'))));
}
