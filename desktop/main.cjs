// The Windows app: the game's files and a game server on this PC, shown in a window of their own.
const { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, utilityProcess } = require('electron');
const net = require('node:net'), os = require('node:os'), path = require('node:path');

const ONLINE = process.env.ELRICH_SERVER || 'https://elrich-simulator.onrender.com', PORT = 8787, DOWNLOAD = 'https://github.com/stashlop/elrich-simulator/releases/latest/download/Elrich-Simulator-Setup.exe';
let win = null, server = null, lan = null, port = 0, closing = false;
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.env.ELRICH_DEBUG_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.ELRICH_DEBUG_PORT);

/** This PC's address on the home network, preferring real adapters over virtual ones. */
function address() { const l = Object.entries(os.networkInterfaces()).flatMap(([n, a]) => (a || []).filter(i => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map(i => ({ n, ip: i.address }))); const real = l.filter(i => !/vethernet|virtual|vmware|wsl|docker|hyper-v/i.test(i.n)), home = real.find(i => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(i.ip)); return (home || real[0] || l[0])?.ip || null; }
const free = (p, host) => new Promise(r => { const s = net.createServer().once('error', () => r(0)).once('listening', () => { const n = s.address().port; s.close(() => r(n)); }).listen(p, host); });

/** Private to this PC unless the player chose to host, and only then does Windows ask about the firewall. */
async function serve(host) {
  if (server) { const old = server; server = null; await new Promise(r => { old.once('exit', r); old.kill(); }); }
  const bind = host ? '0.0.0.0' : '127.0.0.1'; port = (await free(PORT, bind)) || (await free(0, bind)); const ip = host ? address() : null; lan = ip ? `http://${ip}:${port}` : null;
  const mine = server = utilityProcess.fork(path.join(__dirname, 'app/server/index.mjs'), [`--port=${port}`], { env: { ...process.env, NODE_ENV: 'production', HOST: bind }, stdio: 'ignore' });
  mine.once('exit', () => { if (server !== mine || closing) return; server = null; dialog.showErrorBox('Elrich Simulator', 'The game stopped working in the background. Please start it again.'); app.quit(); });
  for (let i = 0; i < 600; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return; } catch { /* still starting */ } await new Promise(r => setTimeout(r, 20)); } throw new Error('The game could not start its local server.');
}
async function open(host) {
  await serve(host); const old = win;
  win = new BrowserWindow({ width: 1366, height: 800, minWidth: 900, minHeight: 600, backgroundColor: '#14110c', title: 'Elrich Simulator', show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, v8CacheOptions: 'bypassHeatCheck' /* keep compiled code from the first start on */, additionalArguments: ['--elrich=' + Buffer.from(JSON.stringify({ lan, online: ONLINE })).toString('base64')] } });
  if (old) { win.setBounds(old.getBounds()); if (old.isFullScreen()) win.setFullScreen(true); else if (old.isMaximized()) win.maximize(); } else win.maximize();
  const me = win, home = `http://127.0.0.1:${port}`; me.webContents.setWindowOpenHandler(({ url }) => { if (url === DOWNLOAD) void shell.openExternal(url); return { action: 'deny' }; }); me.webContents.on('will-navigate', (e, url) => { if (new URL(url).origin !== home) e.preventDefault(); });
  me.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { me.setFullScreen(!me.isFullScreen()); e.preventDefault(); } }); me.once('ready-to-show', () => { me.show(); old?.destroy(); }); await me.loadURL(home + (process.env.ELRICH_DEBUG_PORT ? '/?debug' : '/'));
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  const fail = e => { dialog.showErrorBox('Elrich Simulator', String(e?.message || e)); app.quit(); }; let busy = false;
  const known = e => win && e.sender === win.webContents; ipcMain.on('host', (e, on) => { if (!known(e) || busy) return; busy = true; open(!!on).catch(fail).finally(() => { busy = false; }); }); ipcMain.on('quit', e => { if (known(e)) app.quit(); });
  app.whenReady().then(() => { Menu.setApplicationMenu(null); const ok = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write']); /* the microphone for voice chat, never the camera */ session.defaultSession.setPermissionRequestHandler((_w, p, cb, d) => cb(ok.has(p) || (p === 'media' && !!d.mediaTypes?.length && d.mediaTypes.every(t => t === 'audio')))); return open(false); }).catch(fail);
  app.on('before-quit', () => { closing = true; server?.kill(); }); app.on('window-all-closed', () => app.quit());
}
