// How the Windows app writes its files.
const fs = require('node:fs'), path = require('node:path');

const PAUSE = 200, TRIES = 25, waiting = new Map();
/**
 * Written beside the old one and then renamed: a power cut leaves the old file, never half a new one.
 * Windows refuses that while another program, such as a virus scanner, is looking at the file. Then it is tried again for five seconds, always with the newest text.
 */
function write(f, t, log, n = 0) {
  clearTimeout(waiting.get(f)?.timer); waiting.delete(f);
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.new', t); fs.renameSync(f + '.new', f); if (n) log('saved', path.basename(f), 'after', n, n > 1 ? 'more tries' : 'more try'); }
  catch (e) { if (n < TRIES) waiting.set(f, { timer: setTimeout(write, PAUSE, f, t, log, n + 1), last: () => write(f, t, log, TRIES) }); else log('could not save', path.basename(f), e); }
}
/** The program is about to end: whatever still waits gets its last chance now. */
const flush = () => { for (const q of [...waiting.values()]) q.last(); };
module.exports = { write, flush, PAUSE, TRIES };
