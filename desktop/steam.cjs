// Everything the game does with Steam. It stays off, and says why in the log, until the game has an App ID of its own:
//   - steam.json next to this file gets the App ID when the Steam folder is made (npm run steam -- --app-id=<your App ID>)
//   - while developing, a steam_appid.txt next to the program does the same
// The Steamworks library (steamworks.js, MIT, with Valve's steam_api64.dll) lies in resources/steamworks and is only there in builds with an App ID.
const fs = require('node:fs'), path = require('node:path');
const off = why => ({ on: false, why, name: null, again: false, now() {}, won() {} });
const number = t => { const n = Number(String(t ?? '').trim()); return Number.isInteger(n) && n > 0 && n < 2 ** 32 ? n : 0; };
const text = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

/** The App ID: from the build, or from steam_appid.txt beside the program (developers only). */
exports.appId = (here, beside) => { let n = 0; try { n = number(JSON.parse(text(path.join(here, 'steam.json')) || '{}').appId); } catch { /* not a build for Steam */ } return { id: n || number(text(path.join(beside, 'steam_appid.txt'))), built: !!n }; };

/**
 * Connects to the Steam client. Must run before the window is opened: the overlay hooks into the picture.
 * `load` returns the library; `again` in the answer means: Steam starts the game anew, so end this process.
 */
exports.start = ({ here, beside, load, log }) => {
  const { id, built } = exports.appId(here, beside); if (!id) return off('this build has no Steam App ID');
  let lib; try { lib = load(); } catch (e) { return off('the Steamworks library is missing: ' + String(e?.message || e).split('\n')[0]); }
  try { if (built && lib.restartAppIfNecessary(id)) return { ...off('started outside Steam'), again: true }; } catch (e) { log('steam: could not ask for a restart:', e); }
  let api; try { api = lib.init(id); } catch (e) { return off('Steam is not running, or this account does not own the game: ' + String(e?.message || e).split('\n')[0]); }
  try { lib.electronEnableSteamOverlay(); } catch (e) { log('steam: no overlay:', e); }
  const safe = f => { try { return f(); } catch (e) { log('steam:', e); return null; } }, rich = (k, v) => safe(() => api.localplayer.setRichPresence(k, v || null));
  return {
    on: true, why: '', again: false, name: safe(() => api.localplayer.getName()),
    /** What friends read under the player's name. With a room, "Join game" in their friends list starts the game with --join=CODE. */
    now: s => { rich('steam_display', '#' + s.where); rich('status', s.text); rich('connect', s.room ? '--join=' + s.room : ''); rich('steam_player_group', s.room || ''); rich('steam_player_group_size', s.room ? String(s.size) : ''); },
    won: ids => { for (const i of ids) safe(() => { if (!api.achievement.isActivated(i)) api.achievement.activate(i); }); },
  };
};
