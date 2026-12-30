import { TROUBLE, type Mic, type Voice } from '../audio/Voice';
import { desktop } from '../game/desktop';
import { prefs, savePrefs } from '../game/prefs';
import { h, text } from './dom';
import { touch, words } from '../game/touch';

const HINT: Record<Mic, string> = { off: 'Your microphone is off. You still hear your friends.', push: 'Hold G while you talk. The anomaly hears you too.', open: 'You are heard whenever you talk, by the anomaly too. Headphones help.' };
const SAFE: Record<Mic, string> = { ...HINT, push: 'Hold G while you talk. The anomaly does not hear spectators.', open: 'You are heard whenever you talk, but never by the anomaly.' };
/** Off, push to talk or always on, with a needle that shows what the microphone picks up and words for whatever stands in the way. */
export function micChoice(v: Voice, who: string) {
  const needle = h('i', { 'aria-hidden': 'true' }, h('b')), note = h('p', { role: 'status' }), seg = h('div.seg', { role: 'group', 'aria-label': 'Voice chat' }, ([['off', 'Off'], ['push', touch.on ? 'Hold to talk' : 'Hold G'], ['open', 'Always on']] as [Mic, string][]).map(([m, t]) => h('button', { type: 'button', 'data-m': m, onclick: () => { /* the same choice once more asks for the microphone again */ if (prefs.mic === m && m !== 'off') { prefs.mic = 'off'; savePrefs(); } savePrefs({ mic: m }); draw(); } }, t)));
  const root = h('div.mic', null, h('span', null, who === 'settings' ? 'Microphone' : 'Voice chat'), seg, needle, note), draw = () => { for (const b of seg.children as unknown as HTMLElement[]) b.setAttribute('aria-pressed', String(b.dataset.m === prefs.mic)); const bad = TROUBLE[v.state]; root.classList.toggle('bad', !!bad); root.classList.toggle('live', v.state === 'on'); text(note, words(bad ?? (v.state === 'asking' ? desktop ? 'Starting the microphone…' : 'Allow the microphone when the browser asks.' : (v.guest ? SAFE : HINT)[prefs.mic]))); };
  const off = v.watch(draw); draw(); v.want(who, true); let seen = false; const bar = needle.firstChild as HTMLElement, step = () => { if (root.isConnected) seen = true; else if (seen) { off(); v.want(who, false); return; } bar.style.width = (v.state === 'on' ? v.level * 100 : 0).toFixed(0) + '%'; requestAnimationFrame(step); }; requestAnimationFrame(step); return root;
}
/** Silences somebody for the rest of this room, on this computer only. */
export function muteButton(v: Voice, id: string, name: string) { const b = h('button', { onclick: () => { v.mute(id, !v.muted.has(id)); draw(); } }), draw = () => { const on = v.muted.has(id); b.textContent = on ? 'Unmute' : 'Mute'; b.setAttribute('aria-label', `${on ? 'Unmute' : 'Mute'} ${name}`); b.setAttribute('aria-pressed', String(on)); }; draw(); return b; }
