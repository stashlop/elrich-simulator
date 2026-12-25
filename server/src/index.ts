import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import { Server } from 'socket.io';
import type { ClientToServer, ServerToClient } from '../../shared/types';
import { TICK_RATE } from '../../shared/constants';
import { attachGateway } from './networking/gateway';
import { sharedWorld } from './gameplay/Match';

const PORT = Number(process.argv.find(a => a.startsWith('--port='))?.slice(7) || process.env.PORT || 8787);
// comma-separated list of allowed frontends; the same origin is always allowed when this server hosts the client
const ORIGINS = (process.env.CLIENT_ORIGIN || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
const here = path.dirname(fileURLToPath(import.meta.url)), STATIC = path.resolve(here, '../client');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.hdr': 'application/octet-stream', '.json': 'application/json', '.woff2': 'font/woff2' };
const gzip = compression({ filter: (_q, r) => /javascript|css|html|json|gltf|octet|svg|wav/.test(String(r.getHeader('Content-Type'))) }) as unknown as (a: http.IncomingMessage, b: http.ServerResponse, n: () => void) => void;

const server = http.createServer((req, res) => {
  let url: string; try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400).end(); return; }
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }).end(JSON.stringify({ ok: true, rooms: gate.rooms.rooms.size, players: gate.players.size, uptime: Math.round(process.uptime()), tickMs: +tickMs.toFixed(2) })); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let file = path.join(STATIC, path.normalize(url)); if (!file.startsWith(STATIC)) { res.writeHead(403).end(); return; }
  if (!path.extname(file)) file = path.join(STATIC, 'index.html');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream'); res.setHeader('Cache-Control', /[\\/]build[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : file.endsWith('.html') ? 'no-cache' : 'public, max-age=86400'); res.setHeader('X-Content-Type-Options', 'nosniff');
    gzip(req, res, () => { res.statusCode = 200; if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res); });
  });
});
const io = new Server<ClientToServer, ServerToClient>(server, { cors: { origin: ORIGINS.length ? ORIGINS : process.env.NODE_ENV === 'production' ? false : true }, pingInterval: 8000, pingTimeout: 12000, maxHttpBufferSize: 20_000, perMessageDeflate: false });
const gate = attachGateway(io); sharedWorld();

let tickMs = 0, next = performance.now(); const step = 1000 / TICK_RATE;
function loop() { const now = performance.now(); let n = 0; while (now >= next && n < 5) { const a = performance.now(); gate.rooms.tick(); tickMs += (performance.now() - a - tickMs) * 0.02; next += step; n++; } if (n === 5) next = now + step; setTimeout(loop, Math.max(1, next - performance.now())); }
loop();
server.listen(PORT, () => console.log(`[elrich] server on :${PORT}${fs.existsSync(STATIC) ? ' (hosting client)' : ''}${ORIGINS.length ? ' origins ' + ORIGINS.join(', ') : ''}`));
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { io.close(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
