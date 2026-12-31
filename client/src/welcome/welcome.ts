/** The landing page, the front page of the website. The game is at /play. It loads nothing of the game itself: pictures, two fonts and the few lines below. */
import '@fontsource/khand/500.css'; import '@fontsource/khand/600.css'; import '@fontsource/khand/700.css';
import '@fontsource/mukta/400.css';
import './welcome.css';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!, hero = $('.hero'), night = $('.night'), clock = $('.clock b'), level = $('.clock i'), views = [...document.querySelectorAll('.views picture')], N = views.length;

/** Scrolling through the night moves the clock. Every full hour has its own picture. */
let hour = 0, shown = '', asked = false;
function tick() {
  asked = false; const H = innerHeight; document.body.classList.toggle('past', scrollY > hero.offsetHeight - 90);
  const top = night.getBoundingClientRect().top, step = night.offsetHeight / N, t = Math.max(0, Math.min(N - 1, -top / step)), h = Math.min(N - 1, Math.floor(t + 0.42));
  if (h !== hour) { views[hour].classList.remove('on'); views[h].classList.add('on'); hour = h; level.dataset.level = String(h > 4 ? 0 : h + 1); }
  // it stands at the full hour while there is something to read, and runs between two of them
  const min = h * 60 + (h < N - 1 ? Math.round(Math.max(0, Math.min(1, (t - h - 0.1) / 0.48)) * 59) : 0), text = `${Math.floor(min / 60) || 12}:${String(min % 60).padStart(2, '0')} AM`; if (text !== shown && top < H) clock.textContent = shown = text;
}
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(tick); } };
addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); tick();

// the pictures of the night are fetched just before they are needed, all of them, so that no hour comes up black
new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); for (const i of night.querySelectorAll('img')) i.loading = 'eager'; } }, { rootMargin: '150% 0px' }).observe(night);

// the installer is of no use on anything but Windows
if (!/Windows/.test(navigator.userAgent)) for (const a of document.querySelectorAll<HTMLElement>('[data-get]')) a.hidden = /Android|iPhone|iPad|Mobile/.test(navigator.userAgent) || navigator.maxTouchPoints > 1;

const song = $<HTMLButtonElement>('.song'), play = song.textContent!; let audio: HTMLAudioElement | null = null;
if (document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"')) {
  song.hidden = false; const say = () => { song.textContent = audio && !audio.paused ? 'Stop the song' : play; };
  song.addEventListener('click', () => { if (!audio) { audio = new Audio('/assets/audio/music_home.ogg'); audio.volume = 0.7; for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, say); } if (audio.paused) { audio.currentTime = 0; void audio.play().catch(say); } else audio.pause(); });
}
