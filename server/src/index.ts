import http from 'node:http'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { ClientToServer, ServerToClient } from '../../shared/types';
import { TICK_RATE } from '../../shared/constants';
import { attachGateway } from './networking/gateway';
import { sharedWorld } from './gameplay/Match';
import { serveStatic } from './static';
import { keepAwake } from './awake';

const PORT = Number(process.argv.find(a => a.startsWith('--port='))?.slice(7) || process.env.PORT || 8787);
// comma-separated list of allowed frontends; the same origin is always allowed when this server hosts the client
const ORIGINS = (process.env.CLIENT_ORIGIN || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
const here = path.dirname(fileURLToPath(import.meta.url)), STATIC = path.resolve(here, '../client');

const server = http.createServer((req, res) => {
  let url: string; try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400).end(); return; }
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }).end(JSON.stringify({ ok: true, rooms: gate.rooms.rooms.size, players: gate.players.size, uptime: Math.round(process.uptime()), tickMs: +tickMs.toFixed(2), lostSec: +lost.toFixed(1), worstGapMs: Math.round(gap) })); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  void serveStatic(STATIC, url, req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); });
});
const io = new Server<ClientToServer, ServerToClient>(server, { cors: { origin: ORIGINS.length ? ORIGINS : process.env.NODE_ENV === 'production' ? false : true }, pingInterval: 8000, pingTimeout: 12000, maxHttpBufferSize: 20_000, perMessageDeflate: false });
const gate = attachGateway(io); sharedWorld();

// On a player's own PC, Windows may squeeze busy programs onto a few slow cores to save power. The server needs little time but needs it promptly, or everybody's match runs slow.
if (process.platform === 'win32') try { os.setPriority(os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* it still works, only less smoothly */ }
// lostSec: game time skipped because this computer did not give the server enough time; matches run slow when it grows
let tickMs = 0, lost = 0, gap = 0, ran = performance.now(), next = performance.now(); const step = 1000 / TICK_RATE;
function loop() { const now = performance.now(); let n = 0; gap = Math.max(gap, now - ran); ran = now; while (now >= next && n < 5) { const a = performance.now(); gate.rooms.tick(); tickMs += (performance.now() - a - tickMs) * 0.02; next += step; n++; } if (n === 5 && next < now) { lost += (now - next) / 1000; next = now + step; } setTimeout(loop, Math.max(1, next - performance.now())); }
loop();
keepAwake(process.env.RENDER_EXTERNAL_URL); // set by Render only; does nothing on other hosts
// HOST=127.0.0.1 keeps the Windows app's own server private until the player chooses to host
server.listen(PORT, process.env.HOST || undefined, () => console.log(`[elrich] server on :${PORT}${fs.existsSync(STATIC) ? ' (hosting client)' : ''}${ORIGINS.length ? ' origins ' + ORIGINS.join(', ') : ''}`));
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { io.close(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
