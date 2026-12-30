import { words } from '../game/touch';
import { PHOTO, SUBJECTS, TASKS, count } from '../../../shared/photos';
import type { Film } from '../../../shared/types';
import { covers, worth, type Photo } from '../game/photos';
import { h } from './dom';

const nice = (n: number) => n.toLocaleString('en-IN'), TURN = 620, RIFFLE = 230;
export interface BookOptions { photos: Photo[]; points: number; /** The mission of the match that is running or just over. Without it the page counts every night. */ film?: Film; /** Open at the newest photo instead of showing the cover. */ newest?: boolean }

/**
 * The photo book: a station register with every picture taped in, two pages at a time. A sheet has a front and a back and turns around
 * the spine. Only the sheets in sight exist, so a book of a thousand photos opens as fast as an empty one.
 */
export function bookScreen(close: () => void, o: BookOptions) {
  const { photos, film } = o, urls = new Map<number, string>(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const url = (i: number) => { let u = urls.get(i); if (!u) { urls.set(i, u = URL.createObjectURL(photos[i].pic)); if (urls.size > 24) { const k = urls.keys().next().value!; URL.revokeObjectURL(urls.get(k)!); urls.delete(k); } } return u; };
  // pages: cover, mission, one for each photo, an empty one if the number would be odd, back cover
  const inner = Math.max(2, photos.length + 1), pages = 2 + inner + (inner % 2), leaves = pages / 2; let open = o.newest && photos.length ? Math.floor((photos.length + 2) / 2) : film ? 1 : 0, busy: (() => void) | null = null, riffle = 0;

  const cover = () => h('div.sheet-page.cover', null, h('div.plate', null, h('h2', null, 'Photo book'), h('p', null, 'Virar, after midnight'), h('dl', null, h('dt', null, 'Photos'), h('dd', null, nice(photos.length)), h('dt', null, 'Points'), h('dd', null, nice(o.points)))));
  const mission = () => h('div.sheet-page.left', null, h('h3', null, film ? 'Tonight’s photo mission' : 'The photo mission'), h('p.lead', null, film ? `Your team has ${count(film.got)} of ${TASKS.length} pictures and ${nice(film.pts)} points.` : words('Six pictures to get in one night, together. Right click takes a photo.')),
    h('ol.tasks', null, TASKS.map((t, i) => { const n = photos.filter(p => covers(p, i)).length, done = film ? !!(film.got >> i & 1) : n > 0; return h('li', { 'data-done': done ? 'yes' : 'no' }, h('i', { 'aria-label': done ? 'Done' : 'Still missing' }, done ? '✓' : ''), h('div', null, h('b', null, t.name), h('span', null, t.hint)), h('em', null, film ? '+' + PHOTO.first : n ? `${n} ${n === 1 ? 'photo' : 'photos'}` : 'none yet')); })), h('p.foot-note', null, `The first photo of each kind pays ${PHOTO.first} points extra. All six in one night pay ${PHOTO.all} more.`));
  const photo = (i: number, side: string) => { const p = photos[i], pts = worth(p), tilt = ((p.at % 7) - 3) * 0.35, day = new Date(p.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    return h('div.sheet-page.' + side, null, h('figure', { style: `--tilt:${tilt.toFixed(2)}deg` }, h('img', { src: url(i), alt: `${SUBJECTS[p.of].name}, ${p.area}`, draggable: 'false' })), h('h3', null, SUBJECTS[p.of].name), h('p.lead', null, `${p.area}, ${p.clock}`), h('ul.tally', null, p.parts.map(([t, n]) => h('li', null, h('span', null, t), h('b', null, String(n))))), h('strong.stamp', { 'aria-label': `${pts} points` }, '+' + nice(pts)), h('small.day', null, day), h('small.no', null, `${i + 1}`)); };
  const blank = (side: string, first: boolean) => h('div.sheet-page.' + side, null, first ? h('p.empty', null, h('b', null, 'No photos yet.'), words(' Point your phone at the anomaly, or at anything else that should not be there, and press the right mouse button. The picture lands on this page.')) : null);
  const page = (n: number): HTMLElement | null => { if (n < 0 || n >= pages) return null; if (n === 0) return cover(); if (n === pages - 1) return h('div.sheet-page.cover.back'); if (n === 1) return mission(); const side = n % 2 ? 'left' : 'right', i = n - 2; return i < photos.length ? photo(i, side) : blank(side, !photos.length && i === 0); };

  const L = h('div.half.l'), R = h('div.half.r'), book = h('div.book', null, L, R), where = h('span.where', { 'aria-live': 'polite' });
  const prev = h('button', { onclick: () => { stop(); turn(-1); } }, 'Previous page'), next = h('button.primary', { onclick: () => { stop(); turn(1); } }, 'Next page'), play = h('button', { onclick: () => (riffle ? stop() : flick()) }, 'Flick through');
  const fill = (el: HTMLElement, p: HTMLElement | null) => { el.replaceChildren(...(p ? [p] : [])); };
  const label = () => { const a = 2 * open - 2, seen = [a, a + 1].filter(i => i > 0 && i <= photos.length); /* photo numbers on this spread */ where.textContent = !open ? 'Cover' : open === leaves ? 'Back cover' : seen.length ? `${seen.length > 1 ? 'Photos' : 'Photo'} ${seen.join(' and ')} of ${photos.length}` : 'The mission'; prev.disabled = open === 0; next.disabled = open === leaves; next.textContent = open ? 'Next page' : 'Open the book'; play.hidden = photos.length < 3; book.dataset.at = open === 0 ? 'front' : open === leaves ? 'back' : 'open'; };
  const settle = () => { fill(L, page(2 * open - 1)); fill(R, page(2 * open)); label(); };
  /** One sheet goes over. A second turn before it has landed lets it land at once. */
  function turn(dir: 1 | -1, ms = TURN) {
    busy?.(); const to = open + dir; if (to < 0 || to > leaves) return false; const s = dir > 0 ? open : to, front = page(2 * s)!, back = page(2 * s + 1)!, leaf = h('div.leaf', null, h('div.face', null, front), h('div.face.behind', null, back)); open = to; label(); onTurn(); if (calm) { settle(); return true; }
    if (dir > 0) fill(R, page(2 * open)); else fill(L, page(2 * open - 1)); book.append(leaf); const a = leaf.animate([{ transform: `rotateY(${dir > 0 ? 0 : -180}deg)` }, { transform: `rotateY(${dir > 0 ? -180 : 0}deg)` }], { duration: ms, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' });
    const land = () => { if (busy !== land) return; busy = null; settle(); leaf.remove(); a.cancel(); }; busy = land; a.onfinish = land; return true;
  }
  /** Like a flip book: every page, one after the other, from the start. */
  function flick() { busy?.(); if (open >= leaves - 1) { open = 0; settle(); } play.textContent = 'Stop'; const go = () => { if (open >= leaves - 1 || !turn(1, RIFFLE)) return stop(); }; riffle = window.setInterval(go, calm ? 700 : RIFFLE + 60); go(); }
  function stop() { clearInterval(riffle); riffle = 0; play.textContent = 'Flick through'; }
  let onTurn: () => void = () => {};
  const key = (e: KeyboardEvent) => { if (!root.isConnected) return done(); const k = e.code; if (k === 'ArrowRight' || k === 'KeyD' || k === 'PageDown') { stop(); turn(1); } else if (k === 'ArrowLeft' || k === 'KeyA' || k === 'PageUp') { stop(); turn(-1); } else if (k === 'KeyB') { if (!e.repeat) close(); } else return; e.preventDefault(); e.stopPropagation(); };
  const done = () => { removeEventListener('keydown', key, true); stop(); for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); };
  let rolled = 0; const root = h('div.screen.bookish', { role: 'dialog', 'aria-label': 'Photo book', onclick: (e: Event) => { if (e.target === root) close(); }, onwheel: (e: WheelEvent) => { const t = performance.now(); if (Math.abs(e.deltaY) < 4 || t - rolled < 260) return; rolled = t; stop(); turn(e.deltaY > 0 ? 1 : -1); } }, h('button.x', { onclick: close }, 'Close'), book, h('footer', null, prev, where, play, next));
  book.onclick = e => { const r = book.getBoundingClientRect(); stop(); turn(e.clientX > r.left + r.width / 2 ? 1 : -1); }; settle(); addEventListener('keydown', key, true);
  return { root, done, onTurn(f: () => void) { onTurn = f; }, focus() { (next.disabled ? prev : next).focus({ preventScroll: true }); } };
}
