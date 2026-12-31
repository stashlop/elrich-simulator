import { CREW, FRIEND_ROLES, ROLES, SEATS, SPECTATORS, type Level, type RoleId } from '../../../shared/constants';
import { ability, DAWN, MODE_NAME, MODES, nightClock, type Best, type Mode } from '../../../shared/dawn';
import type { MatchResult, TimeOfDay } from '../../../shared/types';
import { desktop, DOWNLOAD, installer, onWindows } from '../game/desktop';
import { SUBJECTS, TASKS, count } from '../../../shared/photos';
import { album, worth, type Photo } from '../game/photos';
import { prefs, savePrefs, type Solo } from '../game/prefs';
import type { NetStatus } from '../multiplayer/Net';
import { h, mmss } from './dom';
import { handheld, touch } from '../game/touch';
import { MATE_COLOR, type MapView } from './MapView';
import { SHORT } from './roles';

/** Everything a player sees before and after a match: loading, menu, the short wait and the result. */
export interface MenuActions { solo(): void; create(): void; explore(): void; join(code: string): Promise<string | null>; how(): void; settings(): void; specs(): void; goals(): void; book(): void; credits(): void; name(v: string): void }

const ALL = ['Dad’s location is always old. Ask where Elrich could have walked since then.', 'Hold your torch on it. Light slows it down, and enough light burns it away.', 'The camera flash stops it for a moment. Then it needs 40 seconds to charge.', 'Every photo of something that should not be there scores points. Closer is better, if you dare.', 'Blood at the edges of what you see means it is close.', 'It gets stronger every few visits. Later on it makes your torch flicker, too.', 'If the crickets go quiet, turn around.', 'It can look like Elrich. The real one never asks you to come closer.', 'Shine a torch at him before you take his hand.', 'A friend on the ground has a minute. The second time it is less.', 'Nobody can help themselves up. Do not walk alone.', 'Somebody should hold a light while somebody else helps a friend up.', 'It cannot see you inside a hiding place unless it watched you go in.', 'You cannot stay hidden for longer than 20 seconds.', 'Elrich follows whoever took his hand. Leave him alone and he runs.', 'A CCTV camera tells you when he last walked past it.', 'The Search Expert checks a hiding place more than twice as fast.', 'The Medic gets people up twice as fast.', 'The Lightkeeper’s torch burns it away twice as fast. Keep them close.', 'If somebody is crying, switch your torch off and walk past.', 'Do not turn your back on the plaster figure.', 'Two motorbikes stand beside the bus stand. Whatever is out there can hear them.', 'A bike is quick, but Elrich has to be walked home.', 'It listens. The louder you talk, the sooner it comes.', 'If a friend calls you, check the list at the top left. It shows who is really talking.', 'Call out near a hiding place. If he is in there, he knocks.', 'In the monsoon the rain covers your voice.', 'Go around deep water. It slows you down, but not what follows you.'];
/** Tips for the search that mean nothing when Elrich is at home, and those for the night without him. */
const SEARCH_ONLY = /Elrich|Dad|hiding place more|CCTV|every few visits|real one|If he is in|before you take his hand/, DAWN_TIPS = ['A torch lasts about a minute and a half. Switch it off while nothing is near.', 'Food stalls have batteries. Every hour there are new ones.', 'One of you holds the light, the others save theirs.', 'Ring the bell at the lamp and every torch is full again.', 'Whoever was taken comes back when somebody rings the bell at the lamp.', 'The lamp goes out when the hour is over. Leave early.', 'Every hour it is one level stronger, and it comes back sooner.', 'Take a motorbike to the lamp when time is short.', 'The Tracker sees on the map where it walked.', 'Any temple bell drives it off. It also tells it where you are.', 'Elrich is at home tonight. If you see him, it is not him.'];
/** One tip at a time, changing by itself until the screen is gone. */
function tips(mode?: Mode) { const TIPS = mode === 'dawn' ? [...DAWN_TIPS, ...ALL.filter(t => !SEARCH_ONLY.test(t))] : ALL; let i = Math.floor(Math.random() * TIPS.length); const p = h('p.tip', null, TIPS[i]), t = setInterval(() => { if (!p.isConnected) { clearInterval(t); return; } p.textContent = TIPS[i = (i + 1) % TIPS.length]; }, 6000); return p; }

const STOPS = ['Churchgate', 'Dadar', 'Andheri', 'Borivali', 'Bhayandar', 'Vasai Road', 'Virar'];
/** The Western line to Virar with a small train on it. Without a position the train just keeps running. */
function line() {
  const train = h('div.train', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), stops = STOPS.map((s, i) => h('li', { style: `left:${i / (STOPS.length - 1) * 100}%` }, s));
  return { root: h('div.rline', null, h('div.rails', null, train), h('ol', null, stops)), at(p: number) { train.style.left = p * 100 + '%'; stops.forEach((s, i) => s.classList.toggle('past', p >= i / (STOPS.length - 1) - 0.005)); } };
}

export function loadingScreen() {
  const l = line(), what = h('span', null, 'Finding a seat near the window'), pc = h('b', null, '0%'), bar = h('div.what', { role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': 0, 'aria-valuemax': 100 }, what, pc); l.at(0);
  return { root: h('div.screen.loading', null, h('div.board', null, h('span', { lang: 'mr' }, 'विरार'), h('strong', null, 'VIRAR'), h('small', null, 'LAST STATION. NOBODY WALKS HOME FROM HERE.')), l.root, bar, tips()), set(p: number, t?: string) { l.at(p); const n = Math.round(p * 100); pc.textContent = n + '%'; bar.setAttribute('aria-valuenow', String(n)); if (t) what.textContent = t; } };
}

const GOAL: Record<RoleId, string> = { elrich: '', runner: 'Find Elrich and walk him home. When it comes, nobody runs faster than you.', tracker: 'Find Elrich and walk him home. You can read the trail of his old locations.', expert: 'Find Elrich and walk him home. You search hiding places fastest.', medic: 'Find Elrich and walk him home. You get fallen friends up fastest.', keeper: 'Find Elrich and walk him home. Your torch burns it away twice as fast.' };
const GOAL_DAWN: Record<RoleId, string> = { elrich: '', runner: 'Stay alive until 5 AM. When it comes, nobody runs faster than you.', tracker: 'Stay alive until 5 AM. You see on the map where the anomaly walked.', expert: 'Stay alive until 5 AM. You find twice as many batteries.', medic: 'Stay alive until 5 AM. You get fallen friends up fastest.', keeper: 'Stay alive until 5 AM. Your torch is the strongest, and lasts the longest.' };
/** Shown while the town changes to the right time of day before a match. */
export function waitScreen(role: RoleId, guest = false, mode?: Mode) { const l = line(); l.root.classList.add('run'); return h('div.screen.wait', { role: 'status' }, h('small', null, 'YOU ARE'), h('h1', null, guest ? 'Watching' : ROLES[role].tag), h('p.goal', null, guest ? 'You see what your friends see, and you can talk to them. The anomaly does not hear you.' : (mode === 'dawn' ? GOAL_DAWN : GOAL)[role]), l.root, tips(mode)); }

export function menuScreen(a: MenuActions, prefill = '') {
  const status = h('div.status', { role: 'status' }), err = h('p.err', { role: 'alert' }), code = h('input.code', { id: 'code', maxlength: 5, placeholder: 'CODE', autocomplete: 'off', spellcheck: 'false', value: prefill }); const name = h('input.name', { maxlength: 16, placeholder: 'Your name', 'aria-label': 'Your name', value: prefs.name, autocomplete: 'off', oninput: () => a.name(name.value) });
  const go = async (e?: Event) => { e?.preventDefault(); err.textContent = ''; if (code.value.trim().length < 4) { err.textContent = 'Type the room code your friend sent you.'; code.focus(); return; } const r = await a.join(code.value.trim().toUpperCase()); if (r) err.textContent = r; };
  const row = (sel: 'button.go.dep' | 'button.dep', name: string, note: string, onclick: () => void) => h(sel, { type: 'button', onclick }, h('b', null, name), h('em', null, note)), link = (t: string, onclick: () => void) => h('button.link', { onclick }, t), book = link('Photo book', a.book); album.watch(() => { book.textContent = album.list.length ? `Photo book (${album.list.length})` : 'Photo book'; });
  const app = desktop && h('div.host', null, h('span', null, 'Game server'), h('div.seg', null, h('button', { 'aria-pressed': String(!desktop.lan), onclick: () => desktop!.lan && desktop!.host(false) }, 'Online'), h('button', { 'aria-pressed': String(!!desktop.lan), onclick: () => desktop!.lan || desktop!.host(true) }, 'This PC')), desktop.lan ? h('p', null, 'Friends on your Wi-Fi open ', h('b', null, desktop.lan), ' in Chrome or Edge.') : null);
  const inst = link(handheld ? 'Install on this phone' : 'Install on this PC', () => void installer.run()); installer.watch(() => { inst.hidden = !installer.ready; });
  const create = row('button.go.dep', 'Create room', `Up to ${SEATS} play, ${SPECTATORS} more can watch`, a.create), join = h('form.join', { onsubmit: go }, h('label', { for: 'code' }, 'Join room'), code, h('button', { type: 'submit' }, 'Join'));
  const list = [create, join, row('button.dep', 'Play solo', `You and ${CREW - 1} bots`, a.solo), row('button.dep', 'Explore Virar', 'Alone, no timer, nothing hunts you', a.explore)];
  /** The yellow plate sits on one choice at a time and follows the mouse, the keyboard and the arrow keys. */ const pick = (e: Element | null) => { if (e) for (const q of list) q.classList.toggle('on', q === e); }, own = (e: Event) => pick(list.find(q => q.contains(e.target as Node)) ?? null);
  const arrows = (e: KeyboardEvent) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); const q = list[(list.findIndex(x => x.classList.contains('on')) + d + list.length) % list.length]; pick(q); (q === join ? code : q).focus(); };
  const root = h('div.screen.side.menu', { onkeydown: arrows },
    h('div.title', null, h('h1', null, h('span', null, 'ELRICH'), ' ', h('span', null, 'SIMULATOR')), h('p', null, 'Something Answered')),
    h('nav.choices', { 'aria-label': 'Play', onpointerover: own }, list), err,
    h('div.links', null, link('How to play', a.how), book, link('Achievements', a.goals), link('Settings', a.settings), link('Requirements', a.specs), link('Credits', a.credits), inst, !desktop && onWindows && link('Download for Windows', () => { location.href = DOWNLOAD; }), desktop && link('Quit', () => desktop!.quit())), app,
    h('footer', null, h('label.who', null, 'Your name', name), status));
  root.querySelector('.choices')!.addEventListener('focusin', own); pick(prefill ? join : create);
  if (!touch.on) setTimeout(() => (prefill ? root.querySelector('.join button') as HTMLElement | null : create)?.focus({ preventScroll: true }));
  return { root, error(t: string) { err.textContent = t; }, net(s: NetStatus) { status.dataset.s = s; status.textContent = s === 'online' ? 'Connected' : s === 'connecting' ? 'Waking the game server…' : s === 'closed' ? 'Disconnected by the server' : 'Server unreachable. Retrying…'; } };
}

export const LEVEL_TEXT: Record<Level, string> = { easy: 'It is slow, and gives up when you shine a light on it.', normal: 'It is as fast as you are, follows you quietly and copies Elrich.', hard: 'It is faster than you, hardly minds the light and comes back soon. Dad is slower too.', nightmare: 'It starts at level 2 and gains one with every visit. It hears you from far away, and no hiding place keeps you for long.' };
export const WEATHER_TEXT: Record<TimeOfDay, string> = { night: 'Quiet streets. Voices carry far.', monsoon: 'Rain covers your voice, but you see less far. Low streets flood, and lightning shows what stands in them.' };
export const MODE_TEXT: Record<Mode, string> = { search: 'He never arrived. Work out where he could be, take his hand and walk him home.', dawn: 'No search tonight. Stay alive until the first train at 5 AM, while the anomaly gains a level every hour.' };
/** What the levels of difficulty change when nobody is looked for. */
export const levelText = (l: Level, mode?: Mode) => (mode === 'dawn' ? { easy: `It is slow, and gives up when you shine a light on it. A full torch lasts ${DAWN.battery.easy} seconds.`, normal: `It is as fast as you are and follows you quietly. A full torch lasts ${DAWN.battery.normal} seconds.`, hard: `It is faster than you and hardly minds the light. A full torch lasts ${DAWN.battery.hard} seconds.`, nightmare: `It starts at level 2 and hears you from far away. A full torch lasts ${DAWN.battery.nightmare} seconds.` }[l] : LEVEL_TEXT[l]);
/** The best night so far, in words. */
const bestText = (b: Best) => b.up ? `Your best night: 5:00 AM with ${b.up} of ${b.of ?? 4} still standing.` : `Your best night: you lasted until ${nightClock(b.secs)}.`;
/** A new best night. */
const bestNews = (l: Level, won: boolean, last?: Best) => { const on = `on ${l[0].toUpperCase() + l.slice(1)}`; return won ? last?.up ? `Your best night ${on}. Last time only ${last.up} of you saw the sun.` : `Your first sunrise ${on}.${last ? ` Until now it was ${nightClock(last.secs)}.` : ''}` : last ? `Your best night ${on}. Until now it was ${nightClock(last.secs)}.` : `Your first night ${on}. This is the time to beat.`; };
/** A match for one person: bots are the rest of the search team. */
export function soloScreen(start: (o: Solo) => void, back: () => void) {
  const o: Solo = { ...prefs.solo }, body = h('div.solo'), set = (p: Partial<Solo>) => { Object.assign(o, p); savePrefs({ solo: { ...o } }); draw(); };
  const seg = <K extends keyof Solo>(label: string, k: K, opts: [Solo[K], string][]) => h('fieldset', null, h('legend', null, label), h('div.seg.wide', null, opts.map(([v, t]) => h('button', { type: 'button', 'data-k': k + v, 'aria-pressed': o[k] === v ? 'true' : 'false', onclick: () => { set({ [k]: v } as Partial<Solo>); (body.querySelector(`[data-k="${k}${v}"]`) as HTMLElement | null)?.focus(); } }, t))));
  const draw = () => { const dawn = o.mode === 'dawn'; body.replaceChildren(
    seg('Tonight', 'mode', MODES.map(m => [m, MODE_NAME[m]])), h('p', null, MODE_TEXT[o.mode]),
    seg('You are', 'role', FRIEND_ROLES.map(r => [r, SHORT[r]])), h('p', null, `${ability(o.role, o.mode)} Three bots ${dawn ? 'come' : 'search'} with you, and get you up when you fall.`),
    seg('The anomaly', 'level', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['nightmare', 'Nightmare']]), h('p', null, levelText(o.level, o.mode), dawn && prefs.best[o.level] ? h('b.best', null, ' ' + bestText(prefs.best[o.level]!)) : null),
    seg('Weather', 'time', [['night', 'Dry'], ['monsoon', 'Monsoon']]), h('p', null, WEATHER_TEXT[o.time])); };
  draw(); return h('div.screen.side.setup', null, h('h2', null, 'Play solo'), body, h('div.acts', null, h('button.primary.big', { onclick: () => start({ ...o }) }, 'Start match'), h('button', { onclick: back }, 'Back to menu')));
}

const SPEED = 24;
/** Everybody's walk drawn on the map, revealed only once the match is over. */
function replay(r: MatchResult, map: MapView) {
  const cv = h('canvas', { width: 840, height: 520, role: 'img', 'aria-label': 'Map of where everybody walked' }), end = Math.max(1, r.stats.time), bar = h('input', { type: 'range', min: 0, max: end, step: 0.5, value: 0, 'aria-label': 'Match time', oninput: () => { on = false; t = +bar.value; label(); } }), clock = h('output', null, '0:00'), btn = h('button', { onclick: () => { if (t >= end) t = 0; on = !on; label(); } }, 'Pause');
  let t = 0, on = !matchMedia('(prefers-reduced-motion:reduce)').matches, last = performance.now(), drawn = -1, seen = false; if (!on) t = end; const label = () => { btn.textContent = on ? 'Pause' : t >= end ? 'Replay' : 'Play'; bar.value = String(t); clock.textContent = mmss(t); }; label();
  const frame = (now: number) => { if (cv.isConnected) seen = true; else if (seen) return; const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); /* the first frame can carry a time from before the start */ last = now; if (on) { t = Math.min(end, t + dt * Math.max(SPEED, end / 20)); if (t >= end) on = false; label(); } if (t !== drawn) { drawn = t; map.replay(cv, r, t); } requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  const key = (role: RoleId) => r.names[role] ? h('li', { style: '--c:' + (role === 'elrich' ? '#14110c' : MATE_COLOR[role]) }, r.names[role]) : null;
  return h('figure.replay', null, cv, h('div.play', null, btn, bar, clock), h('ul.who-is', null, (['elrich', ...FRIEND_ROLES] as RoleId[]).map(key)));
}
/** Tonight's photo mission: the six pictures, who scored what, and your own photos. */
function filmRow(f: NonNullable<MatchResult['film']>, mine: Photo[], open: () => void) {
  const n = count(f.got), pics = mine.slice(-6).map(p => { const src = URL.createObjectURL(p.pic); return h('button.pic', { onclick: open, 'aria-label': `${SUBJECTS[p.of].name}, open the photo book` }, h('img', { src, alt: '', onload: () => URL.revokeObjectURL(src) }), h('b', null, '+' + worth(p))); });
  return h('div.filmrow', null, h('div', null, h('h3', null, n === TASKS.length ? 'All six pictures' : `Photo mission: ${n} of ${TASKS.length}`), h('ul', null, TASKS.map((t, i) => h('li', { 'data-done': f.got >> i & 1 ? 'yes' : 'no' }, t.name))), h('p', null, f.by.length ? f.by.map(b => `${b.name}: ${b.pts.toLocaleString('en-IN')} points from ${b.n} ${b.n === 1 ? 'photo' : 'photos'}`).join(', ') : 'Nobody photographed anything tonight.')), h('div.total', null, h('strong', null, f.pts.toLocaleString('en-IN')), h('small', null, 'photo points')), pics.length ? h('div.pics', null, pics) : null);
}
/** `again` is null for somebody who only watched: the players decide when everybody goes on. */
export function resultScreen(r: MatchResult, map: MapView, again: (() => void) | null, menu: () => void, credits: () => void, solo = false, mine: Photo[] = [], book: () => void = () => {}, /** Survive till dawn: this was their best night, and the one before it. */ best = false, last?: Best, /** Achievements that tonight brought. */ news: string[] = []) {
  const won = r.winner === 'friends', none = r.winner === 'none', s = r.stats, D = r.dawn, crew = Object.keys(r.names).length - (D ? 0 : 1), all = r.alive.length === crew, lines = none ? ['MATCH ABANDONED'] : D ? won ? ['5:00 AM', all ? 'All of you are still here.' : `${r.alive.length} of ${crew} of you are still here.`] : [`${nightClock(D.secs)}`, 'Nobody saw the sun.'] : won ? ['ELRICH IS HOME', all ? 'Everybody came back.' : 'Not everybody came back.'] : ['NOBODY CAME HOME', 'Dad is still waiting by the phone.']; const st = (v: string, k: string) => h('div', null, h('strong', null, v), h('small', null, k));
  return h('div.screen.result' + (won ? '.found' : '.lost'), null, h('div.sheet', null, h('div.top', null,
    h('div', null, none ? null : h('span.verdict', null, won ? 'YOU MADE IT' : D ? 'YOU LASTED UNTIL' : 'IT WON'), h('h1', null, lines[0]), lines.slice(1).map(t => h('h2', null, t)), h('p', null, r.reason), D && !none && (best || last) ? h('p.best' + (best ? '.new' : ''), null, best ? bestNews(D.level, won, last) : bestText(last!)) : null, news.length ? h('p.best.new', null, `${news.length > 1 ? 'New achievements' : 'New achievement'}: ${news.join(', ')}`) : null, r.awards?.length ? h('ul.awards', null, r.awards.map(w => h('li', null, h('b', null, w.title), h('span', null, `${w.name}, ${w.why}`)))) : null),
    (D ? Object.values(r.paths ?? {}).some(p => p.length) : r.paths?.elrich?.length) ? replay(r, map) : null),
    h('div.stats', null, D ? st(`${s.lamps ?? 0} of ${D.of}`, 'lamps reached') : st(mmss(s.time), 'match time'), st(s.distanceKm.toFixed(1) + ' km', 'longest walk'), D ? null : st(String(s.locationUpdates), 'late locations'), st(String(s.hunts), 'times it hunted'), st(String(s.knocks), 'knocked down'), st(String(s.revives), 'helped up'), st(String(s.taken), 'taken'), st(String(s.burned), 'driven off'), D ? null : st(String(s.clues), 'tracks found'), st(String(s.bells), 'bells rung')), r.film ? filmRow(r.film, mine, book) : null, h('div.acts', null, again ? h('button.primary.big', { onclick: again }, solo ? 'Play again' : 'Back to lobby') : h('p', null, 'You go back to the lobby together with the players.'), h('button', { onclick: book }, 'Photo book'), h('button', { onclick: credits }, 'Credits'), h('button', { onclick: menu }, 'Leave to menu'))));
}
