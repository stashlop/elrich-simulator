import type http from 'node:http'; import { createReadStream, promises as fs } from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.hdr': 'application/octet-stream', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const stat = async (f: string) => { try { const s = await fs.stat(f); return s.isFile() ? s : null; } catch { return null; } };

const tags = new Map<string, Promise<string>>();
/** A name for what is in a file. Every new version of the website gives all files a new date, but most of them have not changed, and players should not have to fetch those again. */
function tagOf(file: string, st: { size: number; mtimeMs: number }) {
  const k = `${file}|${st.size}|${st.mtimeMs}`; let t = tags.get(k); if (!t) { t = new Promise<string>((ok, no) => { const h = createHash('sha1'), s = createReadStream(file); s.on('data', d => h.update(d)); s.on('error', no); s.on('end', () => ok(`"${h.digest('base64url')}"`)); }); t.catch(() => tags.delete(k)); tags.set(k, t); } return t;
}

/** The website opens with the landing page, and the game is at /play. An invite link (/?room=CODE) and the tests (/?debug, /?view) go straight to the game, and so does everything in the Windows app, which has no landing page. */
const landing = async (root: string, url: string, asked = '') => (url === '/' ? !/[?&](room|debug|view)\b/.test(asked) : /^\/welcome\/?$/.test(url)) && !!await stat(path.join(root, 'welcome.html'));

/**
 * Sends the built client. Files were compressed once at build time (scripts/precompress.mjs), so serving a player
 * costs the game loop almost nothing, and a returning player's unchanged files are answered with an empty 304.
 */
export async function serveStatic(root: string, url: string, req: http.IncomingMessage, res: http.ServerResponse) {
  let file = path.join(root, path.normalize(url)); if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  if (!path.extname(file)) file = path.join(root, await landing(root, url, req.url) ? 'welcome.html' : 'index.html'); const st = await stat(file), ext = path.extname(file); if (!st || ext === '.br' || ext === '.gz') { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
  const tag = await tagOf(file, st); res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('ETag', tag); res.setHeader('Vary', 'Accept-Encoding'); res.setHeader('Cache-Control', /[\\/]build[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : ext === '.html' ? 'no-cache' : 'public, max-age=86400, stale-while-revalidate=604800');
  if (req.headers['if-none-match']?.split(/,\s*/).some(t => t.replace(/^W\//, '') === tag)) { res.writeHead(304).end(); return; }
  let size = st.size, from = 0, to = st.size - 1; const audio = /ogg|mp3/.test(ext), range = audio ? /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') : null; if (audio) res.setHeader('Accept-Ranges', 'bytes');
  if (range) { from = +range[1]; if (range[2]) to = Math.min(to, +range[2]); if (from > to) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; } res.statusCode = 206; res.setHeader('Content-Range', `bytes ${from}-${to}/${st.size}`); size = to - from + 1; }
  else { const ok = String(req.headers['accept-encoding'] ?? ''); for (const [enc, e] of [['br', '.br'], ['gzip', '.gz']]) if (new RegExp(`\\b${enc}\\b`).test(ok)) { const z = await stat(file + e); if (z && z.mtimeMs >= st.mtimeMs) { file += e; size = z.size; to = size - 1; res.setHeader('Content-Encoding', enc); break; } } }
  res.setHeader('Content-Length', size); if (req.method === 'HEAD') { res.end(); return; } const s = createReadStream(file, { start: from, end: to }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
}
