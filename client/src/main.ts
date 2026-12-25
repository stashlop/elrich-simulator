import '@fontsource/khand/500.css'; import '@fontsource/khand/600.css'; import '@fontsource/khand/700.css';
import '@fontsource/mukta/400.css'; import '@fontsource/mukta/600.css'; import '@fontsource/mukta/700.css';
import './styles.css';

const canvas = document.getElementById('view') as HTMLCanvasElement;
await Promise.all(['700 40px "Khand"', '600 40px "Khand"', '700 40px "Mukta"'].flatMap(f => [document.fonts.load(f, 'ABC'), document.fonts.load(f, 'विरार')]));
if (new URLSearchParams(location.search).has('view')) void (await import('./dev/viewer')).viewer(canvas); else void new (await import('./game/App')).App().run(canvas);
