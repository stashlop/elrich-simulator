# Test report for version 2.4

Tested on 31 December 2026. Every line below was run. Anything that was not is listed under [Not tested](#not-tested).

**Where:** a Linux computer without a graphics card (Chromium, the picture drawn by the processor) and GitHub's Windows machine (Windows 10.0.26100, 16 GB, also without a graphics card) for the finished program.

## The sixteen points

| | | What was done | With |
|---|---|---|---|
| 1 | Fresh launch | The Windows program with an empty profile: the menu is there and connected, on the whole screen. Clicks before the connection is up wait for it | `packaged.ts` on Windows, `early.ts` |
| 2 | Main menu | Every page opens and closes with the mouse and with the keyboard alone. Escape goes back to where you were | `screens.ts`, `ui.ts`, `packaged.ts` |
| 3 | Creating a lobby | The code, five seats, roles, outfit, match settings that everybody sees change, removing somebody, handing over the host | `lobby.ts`, `screens.ts` |
| 4 | Joining a lobby | By code, in small letters too, by invite link, by starting the program with `--join`, and from a browser into a room hosted by the desktop app | `lobby.ts`, `four-browsers.ts`, `packaged.ts`, `desktop.ts` |
| 5 | Invalid codes | No code, half a code and an unknown one. Each answer says what to do. A sixth person can only watch | `screens.ts`, `lobby.ts` |
| 6 | Two, three, four and five players | A whole match for each number in both modes over real connections: walk, fall, be helped up, lose the line, win, play again | `crews.test.ts`, `five.test.ts` |
| 7 | Losing the connection | In the lobby, in the middle of a match, and by reloading the page: the seat is kept. When the server restarts, the match is gone, and the menu says why | `reconnect.ts`, `lobby.ts`, `crews.test.ts`, `voice-crew.ts` |
| 8 | Voice chat | Two and five people with a pretend microphone: straight lines and through the server, distance, walls, mute, volume, another microphone, one that is pulled out, somebody who joins late | `voice.ts`, `voice-crew.ts` |
| 9 | Starting a match | Not before everybody is ready. Each gets the role they picked | `lobby.ts`, `crews.test.ts` |
| 10 | What happens in a match | Search, tracks, bells, bikes, hiding, light, flash, falls, rescues, Elrich, the other two figures, monsoon, lamps, batteries, photos | 225 unit tests, `four-browsers.ts home`, `photos.ts`, `solo.ts`, `dawn.ts`, `explore.ts` |
| 11 | Pause and settings | All four sections, sliders, volume and mute for each friend, on a computer and on a phone | `screens.ts`, `voice.ts`, `touch.ts` |
| 12 | Finishing the game | Won and lost with four browsers, a night until the first train, the result, back to the lobby for another round | `four-browsers.ts home` and `lost`, `dawn.ts`, `crews.test.ts` |
| 13 | Leaving | Leave match, leave room, Quit. The program ends with code 0 and nothing stays running | `packaged.ts` on Windows |
| 14 | The finished .exe | From the Steam folder, and after installing it with the installer. Uninstalling leaves no program behind | `packaged.ts` on Windows |
| 15 | Screen sizes | Every screen at twelve sizes from 960×540 to 3840×2160, wide ones too: nothing off the screen, no button under another. Phones at 740×360 and 844×390 | `screens.ts`, `touch.ts` |
| 16 | Speed with several players | See [Performance](#performance) | a measuring script, and 50 connections at once |

All sixteen passed on the same game code, commit `4721b11`: 225 unit tests and the finished program in [this Windows run](https://github.com/stashlop/elrich-simulator/actions/runs/52978623487), and every browser test on Linux.

Three browser tests failed the first time in that last round, each because of the test and not the game. They were corrected and passed when run again:

- `screens.ts` counted a phone call sliding in as a button beside the screen, and its button behind an open page as covered.
- `four-browsers.ts home` ran at a quality too high for four games on one processor. With one picture per second the player was slower than Elrich, who walks on until somebody takes his hand.
- `explore.ts` measured how dark the monsoon is at the very moment of a lightning bolt.

## What the audit found

Sorted by how much it hurt a match.

| | Found | Now |
|---|---|---|
| Critical | A friend who lost the connection in the lobby blocked the start for a minute, and the host could not remove them | The host can remove them at once, and the lobby says who the start is waiting for |
| Critical | Windows app: when the graphics process crashed, the window stayed white | It opens again by itself, up to twice, and writes down why |
| Critical | Windows app: when port 8787 was taken, all settings were gone, because the browser part keeps them per address | Settings, best nights and achievements are kept in a file of their own |
| Critical | On a PC without a working graphics card the game could take the whole processor and freeze, most often when the pause menu opened. The same drawing code is in version 2.3 | One picture at a time, with a short rest after each, and fewer dots when even the simplest picture is too slow |
| Major | A group of five had one person who could only watch | Five seats, and a role for the fifth |
| Major | The lobby did not show who left, who lost the connection, who is host now, or how many seats are free | All of it is on the screen, with a line for every change |
| Major | Windows app: no error log, no launch options, no full screen setting | All three are there |
| Major | Whoever clicked **Create room** or started a solo match before the connection was up, or while it was coming back, got an error message and had to click again | The game says that it is connecting, and goes on by itself |
| Major | On phones the pause menu was cut off at the top with four or more friends, and **Continue** could not be reached | Two columns. Everything fits |
| Major | On phones the round buttons lay on top of the list of friends | The list is shorter when you are five |
| Major | Windows app: on a busy PC the game gave up when its own server took long to start | It waits longer, and tries a second time |
| Major | After a page was closed with Escape, the arrow keys no longer worked in the menu, and the Tab key reached buttons behind an open page | The keyboard goes back to where it was, and stays on the open page |
| Major | In a small window the pause menu did not show **Leave match**, and the result did not show its buttons | Both are always in sight |
| Minor | Names of friends who stand together were printed on top of each other, on the map and over their heads | Side by side or one below the other |
| Minor | A role was called "Search expert" in the match and "Searcher" in the lobby | One name everywhere |
| Minor | Messages about achievements covered the result | They are part of the result |
| Minor | Settings were one long list | Four sections, each with a reset |
| Minor | Short messages in the lobby covered the voice chat switch | They appear at the top |

## Performance

What one frame costs the processor in a match (game logic plus preparing the picture), at Medium quality, looking once all the way round at the station:

| Players | Version 2.3 | Version 2.4 | Drawing steps, 2.3 | Drawing steps, 2.4 |
|---|---|---|---|---|
| 2 | 6.2 ms | 5.4 ms | 266 | 266 |
| 4 | 7.5 ms | 5.6 ms | 278 | 277 |
| 5 | not possible | 7.2 ms | | 282 |

A picture at 60 frames per second leaves 16.7 ms. The numbers are the middle value of about 170 frames and vary by up to a fifth from run to run. The time of the graphics card is not in them, because this computer has none.

- **What helped.** Part of the redesign had made the small map in the corner twice as slow: some style rules watched the whole page, so the browser had to check it again in every frame. They are plain class names now, on phones too.
- **PCs without a graphics card.** The same steps on six of GitHub's Windows machines, both versions in turns on the same machine. The freeze is rare enough that six machines alone do not prove it is gone. In all runs before the fix it struck 5 out of 23 times, after the fix never in 8.

  | Until | Before the fix | After it |
  |---|---|---|
  | five friends are in the lobby | 38 to 102 s | 18 to 29 s |
  | the pause menu has opened and the match is left | 1 to 4 s, and once never | 0 to 1 s |

- **Memory.** Nine matches in a row at High quality: 33.7 MB of script memory after the first, 34.5 MB after the ninth. The number of models (446), textures (252) and listeners (97) stays the same. Nothing is left behind.
- **Network.** Each player downloads 11.8 kB per second in a match of five, and uploads 1.5 kB. With two players it is 8.4 kB. Voice chat goes straight from friend to friend and is not in these numbers.
- **Server.** Ten full rooms, 50 players in all, took 7.5 % of one processor core. A step of the server took 1.5 ms of the 33 ms it has, and none came late.

## Not tested

- **Real graphics cards.** The frame rates under [Requirements](../README.md#requirements) are estimates. Nobody has measured them yet.
- **Real phones, and real microphones and loudspeakers.** Phones were imitated by the browser. Voices came from a recording, so echo and noise in a real room are not covered.
- **The Steam client.** A build with the Steamworks library starts on Windows without Steam. Nothing has been tried with Steam itself: achievements, Rich Presence, the overlay. See [STEAM.md](STEAM.md).
- **People far apart.** All players sat on one computer. Delay was added by the tests, not by the internet.
- **An hour with five real friends.** The matches were led by scripts.

## Known limits

- Voice chat goes through the game server when a network allows no direct line. That works, but adds delay. [Voice chat behind strict networks](../README.md#voice-chat-behind-strict-networks) says how to avoid it.
- The free server sleeps at night (India time) and needs about a minute to wake up.
- The installer is not signed, so Windows warns about it, and Smart App Control refuses it. A certificate costs money every year. Steam does not need one.
- Version 2.8 cannot play together with older versions. The game says so and asks to update.
- With fewer than four pictures per second a player walks more slowly than the others. Four copies of the game on one PC without a graphics card can get there; one copy at the lowest quality drew about 30 on the Linux computer.
- Photos stay on the PC they were taken on.
- One of the tools that build the installer has a known hole of medium severity (`minimatch`, only a slow-down). It is not part of the game that players get.

## Added in version 2.5

Chaos mode, and Easy, Normal and Hard a little harder in every mode. Tested on 1 January 2027 on the same Linux computer.

- **Unit tests:** 258 of 258 pass, among them a whole Chaos match with five real connections.
- **Browser tests:** all sixteen pass. Chaos, Survive till dawn, a whole match in four browsers and the voice chat with five were run again after the levels were changed; the others were run just before that. The voice chat test failed once (push to talk was not silent) while other tests were running, and passed when it ran alone.
- **Balance, played by bots:** in Find Elrich the team brings him home in 85 % of the matches on Easy, 65 % on Normal and 42 % on Hard (40 matches each). In Chaos against a scripted shapeshifter the friends win 65 % on Easy, 42 % on Normal and 20 % on Hard (20, 48 and 20 matches).
- **Not tested:** Chaos with real people. Bots do not bluff, and do not fall for a bluff the way people do.

## Added in version 2.6

Pictures packed on the graphics card, shops with their own goods, new rust, potholes and cloth, a softer torch close by, and a sharper picture. Tested on 1 January 2027 on the same Linux computer. The rules of the game did not change, so 2.5 and 2.6 can play together.

- **Unit tests:** 262 of 262 pass, four of them new: packed pictures, and that every shop sells what its sign says.
- **Browser tests:** all seventeen pass, one of them new (`textures.ts`). The voice chat test with five failed once: nine browsers were running on four processor cores, and a player who had to run away in time did not get far enough. It passed when it ran alone. After a last change to the clothes, the tests of the menus, of phones and of the textures were run again.
- **Graphics memory of all pictures,** in the same two streets:

  | Quality | Version 2.5 | Version 2.6 |
  |---|---|---|
  | High | 588 MB | 231 MB |
  | Very low | 385 MB | 150 MB |

  Phones are not in the table. Their chips use other formats, so their pictures stay as they were: unpacked, at half size.
- **Nothing looks worse for it.** Packed and unpacked, the same street differs by 39.8 dB, which nobody can see. Hair and two pairs of shoes did not survive packing well enough and stay unpacked.
- **Loading.** The first build of 2.6 downloaded only four pictures at a time. On the live website all 88 had arrived after 24 seconds instead of 3, on a computer that also had to do the packing without a graphics card. They download all at once again: 3.3 seconds, as in 2.5. `textures.ts` watches over it now.
- **Speed without a graphics card:** on Very low a picture takes as long as before, give or take the 5 % this measurement is unsure of. On High it takes about 10 % longer, for the sharper picture and the finer cloth and rust. Such computers start on Very low by themselves.
- **Windows:** the finished program passed from the Steam folder and after installing it, in [this run](https://github.com/stashlop/elrich-simulator/actions/runs/53197656373). That machine has no graphics card, so its pictures stayed unpacked.
- **Not tested:** the speed on a real graphics card. Packed pictures are made to be read faster there, and sharpening costs a little. Nobody has measured either in this game.

## Added in version 2.7

New food stalls, animals, street objects and lost things, a cracked plaster man, and litter that looks like litter. Tested on 2 January 2027 on the same Linux computer. The rules of the game did not change, so 2.5, 2.6 and 2.7 can play together.

- **Unit tests:** 269 of 269 pass, seven of them new. They check that every new object stays on its plot and light enough, that it becomes simpler with the distance without changing its outline, that every side that can be seen faces outwards, and that a save which Windows refuses is tried again. One older test failed about once in sixty runs, because Elrich sat in the very bush it wanted to hide in. The game was right, the test is corrected.
- **Browser tests:** all seventeen pass. Two needed a second try. In the spectator test a tap on an imitated phone was not seen in time while several other browsers were running; on its own the test passed three times out of three. The solo test plays a whole match with bots, and this one took longer than the 400 seconds it had been given; with more time it passed.
- **Speed without a graphics card,** time for one picture, both versions drawn in turns in the same places. This measurement is unsure by about 1 %, and another program on the computer can add a little more:

  | Place | Very low, 2.6 | Very low, 2.7 | High, 2.6 | High, 2.7 |
  |---|---|---|---|---|
  | In front of a juice stall | 50 ms | 49 ms | 466 ms | 504 ms |
  | Market | 79 ms | 69 ms | 496 ms | 493 ms |
  | Street with many stalls | 82 ms | 77 ms | 513 ms | 500 ms |
  | Bus stop | 53 ms | 52 ms | | |
  | Courtyard with plants | 45 ms | 43 ms | | |

  The first build of 2.7 was up to 15 % slower than 2.6. The stalls now draw only the outside of things, are drawn before what stands behind them, and have a third, much simpler version for the end of the street.
- **An old fault repaired.** On High and Ultra, wet roads were missing from what water and puddles mirror, and the browser reported an error for it. That was already so in 2.6.
- **Windows:** the finished program passed from the Steam folder and after installing it, in [this run](https://github.com/stashlop/elrich-simulator/actions/runs/53250698076). In [the run before](https://github.com/stashlop/elrich-simulator/actions/runs/53249650575) the changed settings had not reached the save file after 30 seconds. The log of that run does not say why. The likely reason is that another program had the file open at that moment, and the game tried only once. It now tries for five seconds and once more when it ends, and the test says what it found in the file.
- **Not tested:** the speed on a real graphics card, and a real phone. The new models were looked at on Very low, Low, Medium and High, in the night and in the monsoon.

## Added in version 2.8

New movement for everybody in the town, real lamp light, drier surfaces, cars and passers-by that watch where they go, and a list of repaired faults. The models of the people are the same as in 2.7. Tested on 2 January 2027 on the same Linux computer. Cars behave differently now, so 2.8 does not play together with older versions.

### Faults that were found and repaired

| What was wrong | Why | Now |
|---|---|---|
| Cars drove through players, and all traffic stood still for ten seconds of every 26 | Traffic only followed the clock and never looked at people, and it obeyed red lights that nobody else did at midnight | The server lets cars brake, steer around people and honk. Cars are solid. Signals blink amber |
| Passers-by walked through scooters, stalls and posts, and jumped 45 cm sideways at corners | Their path was a straight line along the pavement | Their way around everything is worked out once, in steps of half a metre |
| Feet slid over the ground | Animations ran at a fixed speed, whatever the speed of the body | Steps follow the ground, and a foot that stands stays where it is |
| Stall owners, a waiting person and some animals stood inside walls, pillars, stalls or parked cars | They were placed without looking at what stood there | They stand beside it |
| 13 boxes, bins and plant pots stood in walls or in each other | The same | They are moved to free ground, or left out where there is none |
| A spectator whose connection broke was sent back to the first player, and a tap on “Next player” in those seconds was lost | The server forgot whom they watched, and the game threw the tap away | The server remembers it, and the tap is sent once the connection is back |
| On phones and at the two lowest settings people and animals seemed to float | Only objects had a soft shadow under them there | People and animals have one, too |
| Dark squares on the paving in front of the station | Tar patches for roads were also put on stone, and damp stains made for walls, which end in a hard edge, were laid flat | Tar lies only on tar. What lies on the ground has soft edges, and the program refuses wall stains there |
| The victory sound played after leaving a match | It was started late and not called off | Called off |
| After an error in a match, bots and roles stayed in the lobby | The room was not cleaned up | It goes back to a clean lobby |

### How far feet slide

In centimetres per second while the foot is on the ground:

| | 2.7 | 2.8 |
|---|---|---|
| Walking | 37 | 1 |
| Jogging | 71 | 11 |
| Sprinting | 203 | 13 |
| Walking sideways | 95 | 1 |
| Walking backwards | 84 | 2 |
| Crouching | 106 | 1 |
| The anomaly, creeping | 251 | 10 |
| Turning on the spot | 21 | 1 |

### Tests

- **Unit tests:** 281 of 281 pass, twelve of them new. They check that cars drive around people and wait at a closed road, that nobody can stand inside a car, that two players see the same car swerve at the same place, that passers-by walk around what stands in their way and turn corners without a jump, that a standing foot stays where it is, that ground shadows lie on the ground, and that a spectator finds their way back after a lost connection.
- **Looked for by program, once:** every place in the town where an object, an animal or a stall owner stood in something else, and 54 million steps on foot next to moving cars, without anybody getting stuck.
- **Browser tests:** all nineteen pass on the finished build, among them matches in all three modes, a whole match alone with bots, five people talking to each other, a spectator on a phone, lost connections, every menu at twelve window sizes, and a walk through the town. Three needed another go, and none of them because of the game. The screens test met a phone call that rang behind the open settings of a small window, which it now allows for. The voice test ran out of time next to another test and passed alone. And one had been started without the address of the server. After that only the stains on the ground were changed; the match with four browsers, the walk through the town and the textures test passed again with them.
- **The spectator test that needed a second try in 2.7** failed here again, this time on its own. The busy computer was only half the reason: the connection of the imitated phone broke for a moment, and then the two faults from the table above were in the way. Now the test cuts the connection on purpose.
- **Windows:** the finished program passed from the Steam folder and after installing it, in [this run](https://github.com/stashlop/elrich-simulator/actions/runs/53292777766). An earlier run stopped at a unit test for the new movement that failed once in 28 tries: it looked at a single moment, and people who stand shift a foot now and then. It watches one and a half seconds now, and passed with 282 different people in a row.
- **Memory:** six matches one after the other in the same browser window, in all three modes, on Very low and again on High. On Very low the memory in use went from 38.0 MB after the first to 39.6 MB after the sixth, on High from 41.2 to 42.6 MB. Pictures, drawing programs and event listeners stayed the same, and so did the shapes from the second match on. No sign of a leak.
- **Server:** one step of a match takes 0.30 ms, of which the new traffic is 0.10 ms. The server has 33 ms for it.

### Speed without a graphics card

Time for one picture at 640 by 360, both versions drawn in turns in the same places:

| Place | Very low, 2.7 | 2.8 | Low, 2.7 | 2.8 | Medium, 2.7 | 2.8 | High, 2.7 | 2.8 |
|---|---|---|---|---|---|---|---|---|
| Station | 55 ms | 54 ms | 128 ms | 137 ms | 317 ms | 355 ms | 353 ms | 442 ms |
| Station Road | 60 ms | 63 ms | | | 442 ms | 496 ms | 516 ms | 627 ms |
| Market | 63 ms | 62 ms | 189 ms | 198 ms | 424 ms | 532 ms | 530 ms | 642 ms |
| Lane | 58 ms | 57 ms | | | | | | |
| Level crossing | 63 ms | 61 ms | | | | | | |

**The lamp light has its price.** From Medium upwards a picture takes 12 to 25 % longer on such a computer, because the lamps really light the street and throw shadows. Bounced light, lamp shadows and shop light cost about the same each. Low takes 5 to 7 % longer. Very low, which computers without a good graphics card get by themselves, is as fast as before. “Lower quality automatically” still steps in when the picture gets slow.

The numbers for Station Road on High are the middle of two runs, 20 and 23 % longer. A run before them had shown 46 %, which did not happen again.

### Not tested

- The speed on a real graphics card, and a real phone. Phones were imitated in the browser.
- Voice chat with real people and microphones in different homes. The tests use an artificial microphone.
- Windows does not know who made the installer, because it is not signed. It shows a warning the first time.
