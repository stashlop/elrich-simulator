// A diary of what went wrong, kept on this PC only: %APPDATA%\elrich-simulator-desktop\logs\game.log. The run before is in game.old.log.
const fs = require('node:fs'), path = require('node:path');
const MAX = 2_000_000;
exports.open = dir => {
  const file = path.join(dir, 'game.log'); let left = MAX, last = '', times = 0, out = null;
  try { fs.mkdirSync(dir, { recursive: true }); if (fs.existsSync(file)) fs.renameSync(file, path.join(dir, 'game.old.log')); out = fs.openSync(file, 'a'); } catch { /* a full or locked disk must not stop the game */ }
  const put = t => { if (out === null || left <= 0) return; left -= t.length; try { fs.writeSync(out, t); } catch { out = null; } };
  /** One line. The same line again and again is only counted. */
  const log = (...a) => { const t = a.map(x => x instanceof Error ? x.stack || x.message : typeof x === 'string' ? x : JSON.stringify(x)).join(' ').trim(); if (!t) return; if (t === last) { times++; return; } if (times) put(`  (${times} more times)\r\n`); last = t; times = 0; put(`${new Date().toISOString()} ${t.slice(0, 4000)}\r\n`); };
  return { log, file, dir };
};
