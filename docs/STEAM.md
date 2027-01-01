# Steam: what is ready, what is missing

**Status:** the game can be packed for Steam, but it is not on Steam. There is no Steam App ID yet, so nothing in this repository pretends to have one, and everything that talks to Steam is switched off until you give it yours.

| | Status |
|---|---|
| `Steam_Release/` runs on its own, without Steam and without being installed | Built and played on Windows by GitHub's test machine |
| No App ID: the Steam part stays off and says why in `game.log` | Tested |
| Built with the Steamworks library, but Steam is not running: the game says so in `game.log` and starts all the same | Tested on Windows, with the real library and Valve's number for tests (480) |
| The rules for achievements, Rich Presence and starting through Steam | Tested with a stand-in for the Steam library |
| Achievements, Rich Presence and the overlay in the real Steam client | **Not tested.** Needs an App ID and an account that owns the game |
| Joining a friend from the Steam friends list | **Not tested**, for the same reason |
| Steam Cloud | Needs a setting on the Steamworks page, see below |
| Steam's own lobbies and networking | Left out on purpose, see below |

## Make the folder

On Windows, with [Node.js](https://nodejs.org) 20 or newer:

```
npm install
npm run build
cd desktop
npm install
npm run steam -- --app-id=YOUR_APP_ID
```

Without `--app-id` you get the same game without the Steam part. The command stops if a file that players should not get (source code, tests, keys, logs, `steam_appid.txt`) is in the folder.

```
Steam_Release/
  Elrich Simulator.exe     the program
  resources/app.asar       the game, its server and all its assets
  resources/steamworks/    Valve's library, only with an App ID
  *.dll, *.pak, locales/   Electron and Chromium, which the program runs on
  README.txt               for players
  LICENSES/                Electron, Chromium, code libraries, models, sounds, music
```

The names of the files next to the program are fixed by Electron. Do not rename them.

## On the Steamworks page

1. **Create the app.** That costs Valve's fee and gives you the App ID and a depot ID.
2. **Installation > General:** executable `Elrich Simulator.exe`, Windows, 64-bit. No launch arguments are needed. No redistributables are needed either.
3. **Achievements:** create the thirteen below with exactly these API names.
4. **Community > Rich Presence Localization:** upload `desktop/steam/rich_presence.vdf`.
5. **Steam Cloud, Auto-Cloud:** root `WinAppDataRoaming`, subdirectory `elrich-simulator-desktop/save`, pattern `progress.json`. 1 MB and 5 files are plenty. It holds settings, best nights and achievements. Photos stay on the PC they were taken on.
6. **Upload:** put your numbers into `desktop/steam/app_build.vdf` and run the `steamcmd` line at its top.
7. **Store page:** say that the game is online co-op, that it contains flashing light and sudden scares, and that voice chat between players is possible.

| API name | Name | How |
|---|---|---|
| `HOME` | He is home | Walk Elrich to his friend’s door. |
| `HOME_ALL` | Nobody left behind | Bring him home with all of you still standing. |
| `HOME_HARD` | The long way round | Bring him home on Hard or Nightmare. |
| `HOME_NIGHTMARE` | It knew your names | Bring him home on Nightmare. |
| `DAWN` | First train | Survive till dawn. |
| `DAWN_HARD` | Eyes open | Survive till dawn on Hard or Nightmare. |
| `LAMPS` | Five lamps | Reach every temple lamp in one night. |
| `MONSOON` | Wet shoes | Win a match in the monsoon. |
| `FULL_HOUSE` | Five torches | Win a match as a team of five people. |
| `SHIFTER` | Nobody knew | Win a match of Chaos as the shapeshifter. |
| `ELRICH` | I am Elrich | Get home in Chaos while you play Elrich. |
| `PICTURE` | Proof | Take one of the six mission photos. |
| `PICTURES` | Case file | Own all six mission photos. |

## Try it before release

`npm run steam -- --app-id=YOUR_APP_ID --dev` also writes `steam_appid.txt`, so that the program finds the Steam client without being started from it. That file is for your own PC. `app_build.vdf` leaves it out of uploads.

Then check, with Steam running and an account that owns the app:

1. `game.log` says `steam: connected`.
2. Shift+Tab opens the overlay over the game.
3. A friend sees "In the lobby" under your name, and **Join game** brings them into your room.
4. Winning a match unlocks **He is home**.
5. Started from Explorer instead of Steam, the program closes and Steam opens it again.

## Decisions

- **The game keeps its own server** instead of Steam lobbies and Steam networking. People in a browser, on a phone and on Steam play in the same rooms, and the server is what keeps Elrich's place secret. Steam networking would lock everybody without Steam out.
- **Invitations** use Steam's Rich Presence with `--join=CODE`. Steam starts the program with it. If the game is already open, the second start hands the code to the first one and closes. This second part is tested without Steam, but the library that is used cannot be told by Steam directly.
- **The library** is [steamworks.js](https://github.com/ceifa/steamworks.js) 0.4.0 (MIT). It is only downloaded when you build with an App ID.
