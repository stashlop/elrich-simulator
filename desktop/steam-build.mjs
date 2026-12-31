// Makes the folder Steam_Release: the whole game, ready to run and to upload. Needs "npm run build" in the main folder first, and Windows (or Wine) for the program's icon.
//   npm run steam                        without Steam: no App ID, no Steamworks library
//   npm run steam -- --app-id=<number>   with the App ID that Valve gave you: adds the library and switches the Steam part on
//   ... --dev                            also writes steam_appid.txt, so that the game finds the Steam client when it was not started from it. Never upload that file.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { packages } from './licenses.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), out = path.join(root, 'Steam_Release'), tmp = path.join(root, 'release/steam-raw'), LIB = 'steamworks.js@0.4.0', arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const id = arg('app-id') === undefined ? null : Number(arg('app-id')), dev = process.argv.includes('--dev'); if (id !== null && !(Number.isInteger(id) && id > 0)) throw new Error('--app-id takes the number that Steamworks shows for your game.'); if (dev && !id) throw new Error('--dev needs --app-id.');
const run = (f, a, cwd = here) => execFileSync(process.execPath, [f, ...a], { cwd, stdio: 'inherit' }), conf = path.join(here, 'steam.json'), was = fs.readFileSync(conf, 'utf8');

run('build.mjs', []); fs.rmSync(tmp, { recursive: true, force: true });
try { fs.writeFileSync(conf, JSON.stringify({ appId: id }) + '\n'); run('node_modules/electron-builder/cli.js', ['--win', 'dir', '--x64', '--publish', 'never', `-c.directories.output=${tmp}`]); } finally { fs.writeFileSync(conf, was); }
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(tmp, 'win-unpacked'), out, { recursive: true });

const L = path.join(out, 'LICENSES'), move = (a, b) => { const f = path.join(out, a); if (fs.existsSync(f)) fs.renameSync(f, path.join(L, b)); }; fs.mkdirSync(L);
move('LICENSE.electron.txt', 'Electron.txt'); move('LICENSES.chromium.html', 'Chromium.html'); fs.copyFileSync(path.join(root, 'LICENSE'), path.join(L, 'Elrich-Simulator.txt')); fs.copyFileSync(path.join(root, 'ASSET_CREDITS.md'), path.join(L, 'Models-textures-sounds-music.md'));
fs.writeFileSync(path.join(L, 'Code-libraries.txt'), packages(root, [...Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).dependencies), '@fontsource/khand', '@fontsource/mukta']).join('\n\n' + '='.repeat(100) + '\n\n').replace(/\r?\n/g, '\r\n'));
fs.writeFileSync(path.join(out, 'README.txt'), fs.readFileSync(path.join(here, 'steam/README.txt'), 'utf8').replace(/\r?\n/g, '\r\n'));

if (id) { // the only part that talks to Steam, and only in builds with an App ID
  const get = path.join(root, 'release/steamworks'); fs.rmSync(get, { recursive: true, force: true }); fs.mkdirSync(get, { recursive: true }); fs.writeFileSync(path.join(get, 'package.json'), '{"private":true}'); execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', LIB], { cwd: get, stdio: 'inherit', shell: process.platform === 'win32' });
  const from = path.join(get, 'node_modules/steamworks.js'), to = path.join(out, 'resources/steamworks'); fs.mkdirSync(path.join(to, 'dist/win64'), { recursive: true }); for (const f of ['index.js', 'package.json', 'dist/win64/steam_api64.dll', 'dist/win64/steamworksjs.win32-x64-msvc.node']) fs.copyFileSync(path.join(from, f), path.join(to, f)); fs.copyFileSync(path.join(from, fs.readdirSync(from).find(f => /^license/i.test(f)) ?? 'README.md'), path.join(L, 'steamworks.js.txt'));
  if (dev) fs.writeFileSync(path.join(out, 'steam_appid.txt'), String(id));
}

// ---------- nothing that does not belong to a player ----------
const files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name)), { listPackage } = await import('@electron/asar'), inside = listPackage(path.join(out, 'resources/app.asar'), {}).map(f => f.replaceAll('\\', '/'));
const bad = [...files.map(f => path.relative(out, f).replaceAll('\\', '/')), ...inside].filter(f => /\.(map|ts|tsx|pdb|env|pem|key|p12|pfx|log)$|(^|\/)(\.env|\.git|\.npmrc|node_modules|tests?|src)(\/|$)/i.test(f) || (!dev && /steam_appid\.txt$/.test(f))); if (bad.length) throw new Error('These files do not belong in a release:\n' + bad.join('\n'));
const exe = path.join(out, 'Elrich Simulator.exe'); if (!fs.existsSync(exe)) throw new Error('The program is missing.');
console.log(`\nSteam_Release is ready: ${files.length} files, ${(files.reduce((n, f) => n + fs.statSync(f).size, 0) / 1e6).toFixed(0)} MB, ${inside.length} files of the game packed in resources/app.asar\nSteam: ${id ? `App ID ${id}, library included` : 'off, no App ID given'}${dev ? '\nsteam_appid.txt is for this PC only. Do not upload it.' : ''}`);
