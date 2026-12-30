import { SILENT, TROUBLE, type Mic, type Voice } from '../audio/Voice';
import { desktop } from '../game/desktop';
import { prefs, savePrefs } from '../game/prefs';
import { cls, css, h, text } from './dom';
import { touch, words } from '../game/touch';

/** Somebody to talk to. `mic` is false while theirs is switched off. */
export interface Mate { id: string; name: string; connected: boolean; mic?: boolean }
const HINT: Record<Mic, string> = { off: 'Your microphone is off. You still hear your friends.', push: 'Hold G while you talk. The anomaly hears you too.', open: 'You are heard whenever you talk, by the anomaly too. Press G to mute yourself.' };
const SAFE: Record<Mic, string> = { ...HINT, push: 'Hold G while you talk. The anomaly does not hear spectators.', open: 'You are heard whenever you talk, but never by the anomaly. Press G to mute yourself.' };
/** A small microphone that fills up while somebody talks, and is crossed out while theirs is off. */
export const micIcon = () => h('em.mi', { 'aria-hidden': 'true' });
export function drawIcon(e: HTMLElement, on: boolean, loud: number) { cls(e, 'crossed', !on); css(e, '--lv', (loud * 100).toFixed(0) + '%'); }
/** Does something with every picture for as long as this is on the page. */
function live(root: HTMLElement, f: () => void, gone: () => void) { let seen = false; const step = () => { if (root.isConnected) { seen = true; f(); } else if (seen) return gone(); requestAnimationFrame(step); }; requestAnimationFrame(step); }

/** Off, push to talk or always on, with a needle that shows what the microphone picks up and words for whatever stands in the way. */
export function micChoice(v: Voice, who: string, label: Node | string = 'Voice chat') {
  const needle = h('i', { 'aria-hidden': 'true' }, h('b')), note = h('p', { role: 'status' }), seg = h('div.seg', { role: 'group', 'aria-label': 'Voice chat' }, ([['off', 'Off'], ['push', touch.on ? 'Hold to talk' : 'Hold G'], ['open', 'Always on']] as [Mic, string][]).map(([m, t]) => h('button', { type: 'button', 'data-m': m, onclick: () => { /* the same choice once more asks for the microphone again */ if (prefs.mic === m && m !== 'off') { prefs.mic = 'off'; savePrefs(); } savePrefs({ mic: m }); draw(); } }, t)));
  const root = h('div.mic', null, typeof label === 'string' ? h('span', null, label) : label, seg, needle, note), draw = () => { for (const b of seg.children as unknown as HTMLElement[]) b.setAttribute('aria-pressed', String(b.dataset.m === prefs.mic)); const bad = TROUBLE[v.state] ?? (v.silent ? SILENT : undefined); root.classList.toggle('bad', !!bad); root.classList.toggle('live', v.state === 'on'); text(note, words(bad ?? (v.state === 'asking' ? desktop ? 'Starting the microphone…' : 'Allow the microphone when the browser asks.' : v.live && v.hushed ? 'You are muted. Press G to talk again.' : (v.guest ? SAFE : HINT)[prefs.mic]))); };
  const off = v.watch(draw); draw(); v.want(who, true); const bar = needle.firstChild as HTMLElement; live(root, () => { css(bar, 'width', (v.state === 'on' ? v.level * 100 : 0).toFixed(0) + '%'); }, () => { off(); v.want(who, false); }); return root;
}
/** Silences somebody for the rest of this room, on this computer only. */
export function muteButton(v: Voice, id: string, name: string) { const b = h('button', { onclick: () => { v.mute(id, !v.muted.has(id)); draw(); } }), draw = () => { const on = v.muted.has(id); b.textContent = on ? 'Unmute' : 'Mute'; b.setAttribute('aria-label', `${on ? 'Unmute' : 'Mute'} ${name}`); b.setAttribute('aria-pressed', String(on)); }; draw(); return b; }

/** Everybody in the room: who talks, whose microphone is off, how their voice gets here, and how loud it is. */
export function mixer(v: Voice, mates: () => Mate[], server: () => { online: boolean; rtt: number }) {
  const list = h('ul.voices', { 'aria-label': 'Friends' }), rows = new Map<string, () => void>(); let key = '';
  const how = (m: Mate) => { const s = server(), l = v.line(m.id); if (!m.connected || !s.online) return 'Reconnecting…'; if (v.muted.has(m.id)) return 'Muted by you'; if (v.speaking(m.id)) return 'Talking'; const way = l.way === 'direct' ? `${l.relay ? 'Through a relay' : 'Direct'}, ${Math.max(1, Math.round(l.rtt))} ms` : l.way === 'asking' ? 'Connecting…' : `Through the server, ${Math.round(s.rtt)} ms`; return m.mic ? way : `Mic off. ${way}`; };
  const row = (m: Mate) => {
    const icon = micIcon(), st = h('small'), out = h('output'), vol = h('input', { type: 'range', min: 0, max: 2, step: 0.05, value: v.volume(m.id), 'aria-label': `Volume of ${m.name}`, oninput: () => { v.setVolume(m.id, +vol.value); if (v.muted.has(m.id)) { v.mute(m.id, false); again(); } show(); } }), box = h('span'), again = () => { box.replaceChildren(muteButton(v, m.id, m.name)); }, show = () => { text(out, Math.round(v.volume(m.id) * 100) + '%'); }, li = h('li', null, icon, h('div', null, h('b', null, m.name), st), vol, out, box); show(); again();
    let slow = 0; rows.set(m.id, () => { const talks = v.speaking(m.id), now = mates().find(q => q.id === m.id) ?? m; drawIcon(icon, !!now.mic && !v.muted.has(m.id), v.loud(m.id)); cls(li, 'talks', talks); cls(li, 'muted', v.muted.has(m.id)); if (slow++ % 15 === 0 || talks) text(st, how(now)); }); return li;
  };
  const draw = () => { const l = mates(), k = l.map(m => m.id + m.name).join(); if (k !== key) { key = k; rows.clear(); list.replaceChildren(...(l.length ? l.map(row) : [h('li.none', null, 'Friends show up here as soon as they are in your room.')])); } for (const f of rows.values()) f(); }; draw(); live(list, draw, () => {}); return list;
}

/** Which microphone, how it sounds to friends, and how voices travel. */
export function micSetup(v: Voice) {
  const pick = h('select', { 'aria-label': 'Microphone', onchange: () => savePrefs({ micId: pick.value }) }), test = h('button', { type: 'button', onclick: () => void v.test() }), say = h('p.note', { role: 'status' }), direct = h('input', { type: 'checkbox', checked: prefs.direct, onchange: () => savePrefs({ direct: direct.checked }) }); let had = '';
  const draw = () => {
    const l = [{ id: '', name: 'System default' }, ...v.mics, ...(prefs.micId && !v.mics.some(m => m.id === prefs.micId) ? [{ id: prefs.micId, name: v.mics.length ? 'The one you chose (not plugged in)' : 'The one you chose' }] : [])], k = JSON.stringify(l); if (k !== had) { had = k; pick.replaceChildren(...l.map(m => h('option', { value: m.id }, m.name))); } pick.value = prefs.micId;
    text(test, v.trying === 'say' ? 'Say something…' : v.trying ? 'Playing it back…' : 'Test microphone'); test.disabled = !!v.trying; text(say, v.trying === 'say' ? v.state === 'on' ? 'You are being recorded for three seconds. Friends do not hear this.' : TROUBLE[v.state] ?? 'Allow the microphone when the browser asks.' : v.trying ? 'This is how you sound to your friends.' : v.mics.length ? 'Records you for three seconds and plays it back the way friends hear you.' : 'Records you for three seconds and plays it back. Your microphones are listed once you have allowed them.');
  }; const off = v.watch(draw), root = h('div.setup-mic', null, h('div.opt', null, h('span', null, 'Which microphone'), pick), h('div.opt', null, h('span', null, 'How you sound'), test), say, h('label.opt', null, h('span', null, 'Connect straight to friends'), direct), h('p.note', null, 'Straight connections are faster and clearer, but your friends’ computers then see your internet address. Without them, voices go through the game server. Nobody records anything: your friends’ games remember a few seconds for the anomaly to repeat, until they leave the room.')); draw(); live(root, () => {}, off); return root;
}
