// A build with Valve's library inside, on a PC without Steam: the library loads, the game says in its log that Steam is not there, and opens all the same.
// usage: npm run steam -- --app-id=480 --dev   (in desktop/; 480 is the number that Valve gives everybody for trying things out, never upload that build)
//        node tests/e2e/steam-library.mjs "Steam_Release/Elrich Simulator.exe"
import { execSync, spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const exe = path.resolve(process.argv[2]), data = fs.mkdtempSync(path.join(os.tmpdir(), 'elrich-steam-')), log = path.join(data, 'logs/game.log'), read = () => { try { return fs.readFileSync(log, 'utf8'); } catch { return ''; } };
const p = spawn(exe, ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'], { cwd: path.dirname(exe), env: { ...process.env, ELRICH_DATA: data }, stdio: 'ignore' }); let ended; p.on('exit', c => { ended = c; });
for (let i = 0; i < 120 && ended === undefined && !/window open/.test(read()); i++) await new Promise(r => setTimeout(r, 1000)); await new Promise(r => setTimeout(r, 3000)); const t = read(), alive = ended === undefined; console.log(t || 'no log');
if (alive) { if (process.platform === 'win32') execSync(`taskkill /pid ${p.pid} /T /F`, { stdio: 'ignore' }); else p.kill(); } let failed = 0; const ok = (c, n) => { if (!c) failed++; console.log(c ? 'ok  ' : 'FAIL', n); };
ok(!/library is missing/.test(t), 'the library is in the build and loads'); ok(/steam: off, Steam is not running/.test(t), 'without Steam it says so in the log'); ok(/window open/.test(t) && alive, `and the game opens all the same${alive ? '' : ` (it ended with ${ended})`}`); process.exit(failed ? 1 : 0);
