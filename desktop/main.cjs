// The Windows app: the game's files and a game server on this PC, shown in a window of their own.
const { app, BrowserWindow, dialog, ipcMain, Menu, screen, session, shell, utilityProcess } = require('electron');
const fs = require('node:fs'), net = require('node:net'), os = require('node:os'), path = require('node:path');
const steamworks = require('./steam.cjs'), { read } = require('./args.cjs');

const ONLINE = process.env.ELRICH_SERVER || 'https://elrich-simulator.onrender.com', PORT = 8787, DOWNLOAD = 'https://github.com/stashlop/elrich-simulator/releases/latest/download/Elrich-Simulator-Setup.exe', TITLE = 'Elrich Simulator', MIN = { width: 900, height: 600 };
if (process.env.ELRICH_DATA) app.setPath('userData', path.resolve(process.env.ELRICH_DATA)); // tests keep out of the player's own files
const first = app.requestSingleInstanceLock(), asked = read(process.argv), HOME = app.getPath('userData'), SAVE = path.join(HOME, 'save', 'progress.json'), VIEW = path.join(HOME, 'window.json');
const { log, dir: LOGS } = first ? require('./log.cjs').open(path.join(HOME, 'logs')) : { log() {}, dir: '' };
let win = null, server = null, lan = null, port = 0, closing = false, invited = asked.join, steam = { on: false, why: 'not started', now() {}, won() {} };
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.env.ELRICH_DEBUG_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.ELRICH_DEBUG_PORT);

/** Written beside the old one and then renamed: a power cut leaves the old file, never half a new one. */
const write = (f, t) => { try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.new', t); fs.renameSync(f + '.new', f); } catch (e) { log('could not save', path.basename(f), e); } }, load = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
/** This PC's address on the home network, preferring real adapters over virtual ones. */
function address() { const l = Object.entries(os.networkInterfaces()).flatMap(([n, a]) => (a || []).filter(i => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map(i => ({ n, ip: i.address }))); const real = l.filter(i => !/vethernet|virtual|vmware|wsl|docker|hyper-v/i.test(i.n)), home = real.find(i => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(i.ip)); return (home || real[0] || l[0])?.ip || null; }
const free = (p, host) => new Promise(r => { const s = net.createServer().once('error', () => r(0)).once('listening', () => { const n = s.address().port; s.close(() => r(n)); }).listen(p, host); });
const oops = t => dialog.showErrorBox(TITLE, `${t}\n\nWhat happened is written down in\n${LOGS}`);
const fail = e => { log('fatal', e); if (!closing) oops(String(e?.message || e)); app.quit(); };

/** Private to this PC unless the player chose to host, and only then does Windows ask about the firewall. */
async function serve(host, again = false) {
  if (server) { const old = server; server = null; await new Promise(r => { old.once('exit', r); old.kill(); setTimeout(r, 5000); }); }
  const bind = host ? '0.0.0.0' : '127.0.0.1'; port = (await free(PORT, bind)) || (await free(0, bind)); const ip = host ? address() : null; lan = ip ? `http://${ip}:${port}` : null;
  const mine = server = utilityProcess.fork(path.join(__dirname, 'app/server/index.mjs'), [`--port=${port}`], { env: { ...process.env, NODE_ENV: 'production', HOST: bind }, stdio: 'pipe', serviceName: 'Elrich Simulator server' });
  for (const s of [mine.stdout, mine.stderr]) s?.on('data', d => log('server:', String(d)));
  mine.once('exit', code => { if (server !== mine || closing) return; server = null; log('server stopped by itself, code', code); oops('The game stopped working in the background. Please start it again.'); app.quit(); });
  // usually ready in half a second. A busy PC, or a virus scanner that looks at every new file, can take much longer; and a process that never woke up gets a second chance
  const t0 = Date.now(), wait = again ? 120_000 : 45_000; while (Date.now() - t0 < wait) { try { if ((await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(3000) })).ok) { const s = (Date.now() - t0) / 1000; if (s > 5 || again) log(`the server needed ${s.toFixed(1)} s to start`); return; } } catch { /* still starting */ } if (server !== mine) throw new Error('The game stopped while it was starting.'); await new Promise(r => setTimeout(r, 25)); }
  log(`the server does not answer after ${wait / 1000} s`, again ? '' : 'and is started once more'); if (!again) return serve(host, true); throw new Error('This PC is too busy to start the game, or something blocks it, such as a virus scanner. Please try again in a moment.');
}

/** How the window was left. A place on a monitor that is no longer there does not count. */
function left() { let v = {}; try { v = JSON.parse(load(VIEW) || '{}'); } catch { /* damaged: start afresh */ } const b = v.bounds, seen = b && [b.x, b.y, b.width, b.height].every(Number.isFinite) && screen.getAllDisplays().some(({ workArea: a }) => b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80); return { full: v.full !== false, max: v.max !== false, bounds: seen ? b : null }; }
const keepView = () => { if (win && !win.isDestroyed() && !win.isMinimized()) write(VIEW, JSON.stringify({ full: win.isFullScreen(), max: win.isMaximized(), bounds: win.getNormalBounds() })); };

async function open(host) {
  await serve(host); const old = win, was = left(), a = screen.getPrimaryDisplay().workAreaSize, size = asked.size ?? { width: Math.min(1366, a.width), height: Math.min(800, a.height) };
  win = new BrowserWindow({ ...size, ...(asked.size ? {} : was.bounds ?? {}), minWidth: Math.min(MIN.width, a.width), minHeight: Math.min(MIN.height, a.height), backgroundColor: '#14110c', title: TITLE, show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, v8CacheOptions: 'bypassHeatCheck' /* keep compiled code from the first start on */ } });
  if (old) { win.setBounds(old.getBounds()); if (old.isFullScreen()) win.setFullScreen(true); else if (old.isMaximized()) win.maximize(); } else { if (!asked.size && was.max) win.maximize(); if (asked.full ?? was.full) win.setFullScreen(true); }
  const me = win, page = me.webContents, home = `http://127.0.0.1:${port}`; let crashes = 0;
  page.setWindowOpenHandler(({ url }) => { if (url === DOWNLOAD) void shell.openExternal(url); return { action: 'deny' }; }); page.on('will-navigate', (e, url) => { if (new URL(url).origin !== home) e.preventDefault(); });
  page.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && (i.key === 'F11' || i.key === 'Enter' && i.alt)) { me.setFullScreen(!me.isFullScreen()); e.preventDefault(); } }); for (const on of [true, false]) me.on(on ? 'enter-full-screen' : 'leave-full-screen', () => { page.send('full', on); if (win === me && me.isVisible()) keepView(); }); me.on('close', keepView);
  page.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') log(`page ${e.level}:`, e.message, e.sourceId ? `(${path.basename(e.sourceId)}:${e.lineNumber})` : ''); }); me.on('unresponsive', () => log('the window does not answer')); me.on('responsive', () => log('the window answers again'));
  page.on('render-process-gone', (_e, d) => { log('the picture stopped:', d.reason, d.exitCode); if (closing || d.reason === 'clean-exit' || me.isDestroyed()) return; if (++crashes > 2) { oops('The game keeps stopping. A newer graphics driver often helps.'); return app.quit(); } /* the seat is kept for a minute */ page.reload(); });
  me.once('ready-to-show', () => { me.show(); if (old && !old.isDestroyed()) old.destroy(); }); await me.loadURL(home + (process.env.ELRICH_DEBUG_PORT ? '/?debug' : '/'));
}

if (!first) app.quit(); // the game is running already: it gets the command line instead
else {
  process.on('uncaughtException', fail); process.on('unhandledRejection', e => log('unhandled', e instanceof Error ? e : String(e))); app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && !closing) log('helper stopped:', d.type, d.name || '', d.reason, d.exitCode); });
  log(`${TITLE} ${app.getVersion()} on Windows ${os.release()}, Electron ${process.versions.electron}, ${os.cpus()[0]?.model.trim()}, ${Math.round(os.totalmem() / 2 ** 30)} GB`);
  steam = steamworks.start({ here: __dirname, beside: path.dirname(process.execPath), log, load: () => require(path.join(process.resourcesPath, 'steamworks', 'index.js')) }); log(steam.on ? 'steam: connected' : 'steam: off, ' + steam.why);
  if (steam.again) app.quit();
  else {
    app.on('second-instance', (_e, argv) => { const j = read(argv).join; if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); if (j) win.webContents.send('join', j); });
    let busy = false; const known = e => win && e.sender === win.webContents, on = (k, f) => ipcMain.on(k, (e, v) => { if (known(e)) f(v, e); });
    on('host', v => { if (busy) return; busy = true; open(!!v).catch(fail).finally(() => { busy = false; }); }); on('quit', () => app.quit()); on('full', v => win.setFullScreen(!!v)); on('is-full', (_v, e) => { e.returnValue = win.isFullScreen(); }); on('logs', () => void shell.openPath(LOGS));
    on('info', (_v, e) => { e.returnValue = { lan, online: ONLINE, save: load(SAVE), steam: steam.on, version: app.getVersion() }; }); on('keep', t => { if (t.length < 200_000) write(SAVE, t); }); on('ready', () => { if (invited) win.webContents.send('join', invited); invited = null; }); on('now', s => steam.now(s)); on('won', l => steam.won(l));
    app.whenReady().then(() => { Menu.setApplicationMenu(null); const ok = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write']); /* the microphone for voice chat, never the camera */ session.defaultSession.setPermissionRequestHandler((_w, p, cb, d) => cb(ok.has(p) || (p === 'media' && !!d.mediaTypes?.length && d.mediaTypes.every(t => t === 'audio')))); return open(false); }).then(() => log('window open, server on port', String(port), JSON.stringify(app.getGPUFeatureStatus().webgl2 ?? app.getGPUFeatureStatus().webgl))).catch(fail);
    app.on('before-quit', () => { closing = true; server?.kill(); }); app.on('will-quit', () => log('closed')); app.on('window-all-closed', () => app.quit());
  }
}
