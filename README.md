# Elrich Simulator: Something Answered

**Elrich never got home. You are going out to find him. Something is already out there.**

A co-op horror game for the browser, phones and Windows, for two to five players, or one player with three bots. Elrich got off the last train at Virar with a dead phone and started walking to a friend's house. It is midnight, the location his dad shares is always out of date, and an anomaly walks the same streets. Find Elrich, take his hand and bring him to the door before it gets all of you. The game plays Elrich and the anomaly, except in [Chaos](#chaos): there, one of you is Elrich and one is the thing that hunts you.

### [Play in the browser](https://elrich-simulator.onrender.com/play) · [Website](https://elrich-simulator.onrender.com) · [Download for Windows](https://github.com/stashlop/elrich-simulator/releases/latest/download/Elrich-Simulator-Setup.exe)

Between 2 am and 10 am India time the free server may be asleep, and the first load can take a minute.

> **Warning:** sudden scares, flashing light and loud noises. Camera shake can be switched off in Settings.

![The anomaly, inches from your face](docs/images/anomaly.jpg)

| | |
|---|---|
| ![A phone on a bed at midnight showing 18 missed calls from Elrich's dad](docs/images/missed-calls.jpg)<br>Midnight. 18 missed calls from Elrich's dad. | ![A tall dark figure standing on an empty road](docs/images/road.jpg)<br>Somebody is standing on the road. |
| ![Lying on the ground, waiting for a friend](docs/images/down.jpg)<br>Knocked down. Crawl, and call for help. | ![Helping a friend up](docs/images/revive.jpg)<br>Hold E to get a friend back on their feet. |
| ![The lobby, with a room code and match settings](docs/images/lobby.jpg)<br>The lobby. | ![The main menu](docs/images/menu.jpg)<br>The menu. |

**Players:** [How it plays](#how-it-plays) · [Start a match](#start-a-match) · [Roles](#roles) · [Controls](#controls) · [Voices](#voices) · [The town](#the-town) · [Install it on a PC](#install-it-on-a-pc)<br>
**Developers:** [Run it from the source](#run-it-from-the-source) · [Tests](#tests) · [Put it online](#put-it-online) · [Release the Windows app](#release-the-windows-app) · [How it works](#how-it-works) · [Project layout](#project-layout)

## What's new in 2.8

- **People move like people.** Walking, running, sneaking, strafing and turning on the spot are new. Feet stay where they are put down instead of sliding, and runners no longer bounce.
- **The town lights itself.** From Medium upwards, shops, food stalls and the station halls really light the street, and street lamps throw shadows. Your torch brightens the walls around what it shines on. On phones and at the two lowest settings, people and animals get a soft shadow under their feet instead.
- **Honest surfaces.** Dry roads and concrete look dry, painted walls crumble, and windows no longer blind you.
- **Cars see you.** At night they brake, steer around you and honk instead of driving through you. They are solid, so look before you cross. The signals blink amber after midnight, and nobody waits at an empty crossing any more.
- **People on the pavement watch their step.** They walk around stalls, scooters, posts and each other, and no longer jump sideways at corners.
- **A tidy town.** Boxes, bins, chairs and plant pots do not stand in walls any more, and stall owners stand behind their counter.
- **Play with the same version.** Because cars behave differently, 2.8 cannot join older versions. The game says so and asks to update.

## What's new in 2.7

- **Six new food stalls.** Sugarcane juice with its iron press, chai, vada pav, paan, fruit and vegetables. Each has its own painted boards, goods and light.
- **Real street animals.** Dogs, cats and zebu cows have fur, stripes and patches in thirteen different coats, eyes that shine in the torchlight, and they look around, sniff and eat.
- **Everything around the houses.** Potted plants, water tanks, drums, satellite dishes, air conditioners, crates, swings, the slide, cricket stumps and the drinks machine at the station are new.
- **The plaster man.** Cracks, missing pieces and stains instead of smooth white skin, and one side of the face has broken away.
- **What Elrich lost.** His notebook, bottle, cap, college card, tiffin, shoe and earphones can be recognised at a glance.
- **Small things.** Posters and a timetable at the bus stops, jute sacks on handcarts, and litter that looks like litter.
- **Better reflections.** Wet roads no longer vanish from what water and puddles mirror on High and Ultra.
- **Safer saving on Windows.** When Windows refuses to write the save file for a moment, the app tries again.

## What's new in 2.6

- **Every shop sells its own things.** Sweets behind glass, sarees in their folds, medicine, shoes, fish on ice, phones, books: sixteen kinds of shop instead of the same shelves everywhere.
- **Sharper pictures.** Shop signs and shelves are drawn twice as sharp on Medium and above, and every quality brings out fine detail a little more.
- **Better surfaces.** Shutters and lamp posts rust in real flakes, potholes show tar and gravel, clothes have folds and a weave, and prints have clean edges.
- **A torch that shows faces.** People and walls close to you keep their colours in the torchlight instead of turning white.
- **Less graphics memory.** On a PC or laptop the pictures take about 60 % less of it, because the graphics card packs them while the game loads.

## What's new in 2.5

- **Chaos.** A third way to spend the night. One player is the shapeshifter, one is Elrich, and the others look for him. Anybody you meet may be somebody else.
- **A monster to play.** Turn to mist, pick a face, walk up to your friends under a name they trust, and start the hunt.
- **Elrich to play.** Alone in the dark, with a phone that tells your friends where you are, and the shapeshifter too.
- **Bots fill what is missing,** so Chaos also works alone, in every part.
- **Two more achievements,** one for each of the new parts.
- **A little harder.** On Easy, Normal and Hard the anomaly is faster, takes more light, hears better and comes back sooner, in every mode. Nightmare stays as it was.

## What's new in 2.4

- **A fifth player.** One more seat, and a role for it: the Lightkeeper, whose torch burns the anomaly away twice as fast.
- **A new lobby.** You all stand in front of the station while the room fills. It shows who is ready, who is talking, who left or lost the connection, how many seats are free and what the start is waiting for.
- **Achievements.** Eleven of them, with their own page on the menu.
- **Settings in four sections,** with full screen, a reset for each section and a line that says what every quality does.
- **Small windows, big screens, keyboard only.** Every screen was checked from 960×540 to 4K, and the whole menu works without a mouse.
- **A better Windows app.** It starts on the whole screen, remembers its window, opens again by itself after a graphics crash, writes an error log, takes [launch options](#launch-options) and keeps your settings safe.
- **Slow PCs.** On a computer without a working graphics card the game no longer takes the whole processor. The menus answer at once, and the freeze is gone that could happen there.
- **Ready for Steam.** One command makes the folder to upload. What is still missing is in [docs/STEAM.md](docs/STEAM.md).

What was tested, what was found and what nobody has tried yet: [docs/QA_REPORT.md](docs/QA_REPORT.md).

## What's new in 2.3

- **Survive till dawn.** A second way to spend the night, alone or with friends. Nobody looks for Elrich. You stay alive until the first train at 5 AM, while the anomaly gains a level every hour.
- **Lamps at the temples.** Every hour one burns somewhere else. Reach it and ring the bell: every torch is full again, and whoever was taken comes back.
- **Light runs out.** In this mode a torch has a battery. Some food stalls have new ones.
- **Your best night** is kept for every difficulty.
- **New roadside temples.** A carved tower, turned pillars, scalloped arches, stone lattice and marigolds. Inside they are empty.

## What's new in 2.2

- **Spectators.** Up to four more people can come into a full room and watch. They look over the shoulder of any player and can talk to everybody.
- **Clear voice chat.** Voices now go straight from friend to friend with about a fifth of the delay, stay clear on a bad connection, and all sound equally loud.
- **Voices have a place.** They get quieter with distance, walls muffle them, and out of range nobody hears you. The host picks the range.
- **Voice panel.** See who is talking and how well you are connected, set a volume for each friend, choose and test your microphone.

## What's new in 2.1

- **Smoother.** Each picture takes about a third less work for the processor, and the game no longer uses more memory with every match. The menu opens sooner, much sooner on a slow line, and after an update players only fetch what has really changed.
- **People move like people.** Feet stay on the ground they step on, bodies turn, lean, land and get their breath back, and friends run in curves instead of small jerks. Whoever stands about shifts their weight and looks around, and nobody's legs freeze while they answer the phone or take a photo on the run.
- **Better to steer.** You gain and lose speed over a moment, and a jump tapped just before you land still counts.
- **His tracks.** Elrich loses things on his way: a notebook, a shoe, his college card. Press `E` on one and it shows where he went next.
- **His phone.** His dad keeps calling him too. When you hear it ring, he is close.
- **Temple bells.** Ring one with `E` and the anomaly leaves you alone for a while. Everything else hears it as well.
- **Skip the opening.** Press `Space`. It ends as soon as everybody wants it to.
- **A wet monsoon.** Lamps and signs shine back from the street, rain shows where light falls on it, and it drums on the roof you hide under.
- **Sound with a place.** Halls and streets echo, houses muffle what is behind them, and tiles, tar and earth each sound different under your feet.

## What's new in 2.0

- **Phones and tablets.** Open the website on a phone, turn it sideways and play with the buttons on the screen. The picture is tuned for small screens: sharp edges and the relief of the streets stay, and textures take about a third of the memory.
- **Voice chat.** Hold `G` to talk to your friends. Close by you hear them where they stand, further away over the phone.
- **It listens.** The anomaly hears you too: a whisper reaches 5 metres, a shout more than 30. From level 2 it calls you with a friend's own voice.
- **Anomaly levels.** Its five levels now show under the clock, and it learns something new on each one.
- **Nightmare.** A fourth difficulty, above Hard.
- **Monsoon matches.** Rain covers your voice, low streets flood, the tar is slippery, and lightning shows what stands in the road.
- **Very low graphics.** A new setting for graphics built into the processor. The game picks it by itself on such a PC.
- **No more Play online.** The queue with strangers is gone. Play with friends by room code, or solo with bots.

## What's new in 1.9

- **Photo mission.** The camera flash takes a real photo. The anomaly, the crying woman and the plaster figure all score points, and your team has six pictures to get in one night.
- **Photo book.** Every photo goes into a flip book. Press `B` in a match, or open it from the menu.
- **Which graphics card?** Settings shows the card that draws the game, and how to switch to the strong one.
- **PC requirements** are listed in the menu.

## What's new in 1.8

- **Virar rebuilt.** Houses have real window openings, balconies, entrances and roofs with tanks, aerials and sheds. Shops are rooms you can look into.
- **Lived-in streets.** Drains, patched tar, litter, torn posters, old boundary walls, new trees and palms, and a proper station yard.
- **Worn surfaces.** Rust, damp, dirt and flaking paint, different on every wall.
- **Lighter to draw.** Far fewer triangles, and nearby streets load without a hitch.

## What's new in 1.7

- **New menu.** The night in Virar fills the screen. Look behind Elrich.
- **New lobby.** The team stands closer, roles are one click away, and one button fills empty seats with bots.

## What's new in 1.6

- **Two on a motorbike.** Sit behind a friend and handle the torch and the flash. Elrich climbs on behind whoever has him by the hand.
- **Nobody is left behind.** The door only opens once everybody is there.
- **The anomaly grows.** It starts with a little blood at the edges of the picture and gets worse in five phases.
- **A song of its own.** "Come Home, Elrich" plays through the game and under the new rolling credits.
- **New mouse buttons.** Left click switches the torch, right click is the camera flash.

Older versions are on the [releases page](https://github.com/stashlop/elrich-simulator/releases).

## How it plays

1. **Find Elrich.** The yellow marker is where he *was*. He moves from one hiding place to the next, so search them (hold `E`), check the CCTV cameras and answer when his dad calls.
2. **Survive the anomaly.** One touch knocks you down. Crawl and call for help: a friend has to hold `E` next to you within 60 seconds (45 the second time, then 30), or it takes you.
3. **Fight it with light.** A torch held on it slows it down and in the end burns it away for a while. The camera flash (right mouse button) stops it at once and then needs 40 seconds. Or break its line of sight and hide (`H`).
4. **Do not trust your eyes, or your ears.** Sometimes it stands there looking exactly like Elrich. Two seconds of torchlight give it away. It also calls you with the voice of a friend. The list at the top left shows who is really talking.
5. **It is not alone.** A woman in white cries with her back to you: switch the torch off (left mouse button or `L`) and walk past, because light or company makes her run at you. A plaster figure only moves when nobody is looking at it. The camera flash drives both away.
6. **Take a motorbike.** Six are parked along the way, two beside the bus stand. `E` gets on and off, `W` is the throttle, `S` the brake, `Shift` goes faster, and the mouse or `A` and `D` steer. The tank lasts a little over a minute, and everything can hear the engine. Two fit on a bike: press `E` next to a friend who has stopped to sit behind them and handle the torch and the flash. If you have Elrich by the hand, he climbs on behind you.
7. **Look and listen.** Things that Elrich lost lie on the ground and point to where he went. His phone rings when his dad calls him. A temple bell drives the anomaly off, and then has to rest for a while.
8. **Bring him home, all of you.** Elrich follows whoever took his hand. If he is left alone he panics and runs. Ring the bell with him at the door and you win, but the door only opens once everybody is there and on their feet. Only friends who were taken or lost their connection are not waited for. Friends who were taken come back the first time somebody finds Elrich.

If blood creeps in from the edges of the picture and the crickets go quiet, it is close.

### Survive till dawn

Elrich is at home, fast asleep, and you missed the last train. Pick **Survive till dawn** under Tonight, in the match settings or on the solo screen.

- The night has five hours of two minutes each, from midnight to 5 AM. If one of you is still standing when the first train comes, you win. If not, the time you lasted until counts, and the game keeps your best night for every difficulty.
- Every hour the anomaly gains a level and comes back sooner.
- Every hour a lamp burns at another temple. The board at the top shows the street and how far it is. Ring its bell with `E` before the hour is over: every torch is full again, and everybody who is down or was taken comes back. If nobody comes, it goes out.
- Light costs power. A full torch lasts 110 seconds on Easy, 88 on Normal, 74 on Hard and 65 on Nightmare, so switch it off while nothing is near.
- Fifteen food stalls have batteries, each once an hour. The map shows which. The others still have tea.
- With only two of you, nothing touches the one who is still standing for nine seconds after the other falls. Use them to help.
- Bikes, hiding places, temple bells, the photo mission and everything else out there work as usual. Only Elrich is not there. If you see him, it is not him.

### Chaos

![A friend with a torch in front of two people who look exactly the same](docs/images/chaos.jpg)

One of you is the shapeshifter, one is Elrich, and the others look for him. Pick **Chaos** under Tonight, in the match settings or on the solo screen, and then your part. If you leave it open, you may be dealt one of the two. The game plays whichever part nobody has, and bots fill the friends up to three.

**The friends** play as in the search for Elrich, with one difference: you only see where somebody is while you can see them. So whoever comes back from around a corner may not be who they look like.

- If two people with the same name stand there, one of them is the shapeshifter. Ask something only your friend can know.
- Five seconds of torchlight burn a stolen face off. The camera flash does it at once.
- Whoever rides a motorbike is real.
- The Elrich you find may be the wrong one. Whoever takes his hand is caught.

**The shapeshifter** wins by catching Elrich three times, by bringing down every friend, or when the time is up.

- As mist you are fast, you see everybody and nobody sees you, but you can touch nobody.
- Choose a face with the number keys: your own, Elrich's or a friend's. `H` or the right mouse button takes shape, ten metres from everybody and out of their sight.
- With a face on, the name above your head is stolen as well. Talk, call out with `F`, and switch your torch with `L`.
- The left mouse button starts the hunt. Touch somebody before the time is up. Without a stolen face the hunt lasts longer, but everybody sees what you are.
- Hold `E` at a hiding place to pull out whoever is in there.
- You read every location that Elrich's dad sends. Light, the flash and temple bells drive you off, and you cannot come close to the door.

**Elrich** wins together with his friends, when somebody rings the bell with him at the door.

- You start far away from them, and never find the door alone.
- `F` sends your location. Your friends get it at once, and so does the shapeshifter. After that the phone needs 45 seconds.
- `E` next to a friend takes their hand. Stay close to them from then on.
- You can hide for 45 seconds at a time. The first two times you are caught, you tear yourself loose somewhere else. The third time it keeps you.

How strong the anomaly is, in the match settings, decides how much light the shapeshifter can take and how long it has to wait as mist. Elrich and the shapeshifter are heard by whoever is near them, up to 40 metres, and never over the phone. At the end everybody learns who was who.

### The photo mission

The camera flash takes a real photo. Every picture of the anomaly, the woman or the plaster figure goes into your **photo book**, a flip book you open with `B` during a match or from the menu. Turn the pages with the arrow keys, the mouse wheel or a click, or press **Flick through** to run them all.

| In the picture | Points |
|---|---|
| The anomaly | 100 |
| The crying woman or the plaster figure | 150 |
| The anomaly looking like Elrich (from 14 metres or closer) | 200 |
| How close you were | up to 100 |
| It was hunting | 100 |
| Well aimed | 50 |

Your team also has six pictures to get in one night: the anomaly, the anomaly within 5 metres, the anomaly while it hunts, the anomaly looking like Elrich, the woman, and the plaster figure. The first of each pays 150 extra, and all six pay 500. The flash still needs its 40 seconds, so choose between a good picture and an escape.

A photo reaches 30 metres, but the flash only stops things within 14. The mission and its points belong to the whole team. The pictures stay on the computer of whoever took them: they are never sent to the server or to other players, and clearing the browser's site data deletes them.

### The anomaly's levels

The anomaly starts small and grows through five levels, shown under the clock. Each adds something to the ones before, and the game tells you when a new one begins (after every 3 visits on Easy, 2 on Normal, 1 or 2 on Hard). On Nightmare it starts at level 2 and gains one with every visit. In Survive till dawn it gains one every hour instead. In Chaos the player has the same levels: each makes the hunt faster and the light weaker.

| Level | What is new when it is near |
|---|---|
| 1 | Blood at the edges of the picture |
| 2 | The colours drain away, whispers, and it copies Elrich's face and your voices |
| 3 | Street lights and torches fail |
| 4 | The picture tears and shakes, it goes from one of you straight to the next, and it waits outside hiding places and listens |
| 5 | Every street light goes out, and all of the above at full strength |

### Voice chat, and what listens

Voice chat is off until you switch it on, in the lobby, in Settings or by pressing `G`. Choose **Hold G**, or **Always on**, where `G` mutes you. **Voice chat** in the lobby and in the pause menu opens the rest: who is talking and how well you are connected, a volume and **Mute** for each friend, which microphone to use, and **Test microphone**, which plays you back the way friends hear you.

Your friends hear you from where you stand: clear close by, quieter with every step, and behind a wall only dully. Beyond the **Voice range** in the match settings nobody hears you, 40 metres unless the host picks 20 or 80. With **Phone** you hear distant friends over the phone instead. A small microphone beside each name shows who can talk and who is talking.

- The anomaly hears you as well. The louder you are, the further it carries, and the bar **It hears you** shows how much gets through.
- Talking brings it back sooner, and it goes for whoever is loudest. The quick chat counts too, and so does your microphone when you play solo.
- Not a word while you hide.
- Up to level 3, a shout from close by draws it off a friend.
- Call out near a hiding place. If Elrich is inside, he knocks.

The sound goes straight to your friends' computers, and through the game server where that does not work. Straight connections let your friends' computers see your internet address; **Connect straight to friends** in Settings switches them off. The server records nothing. Your friends' games remember a few seconds of you for the anomaly to repeat, and forget them when they leave the room. With bots only, just the loudness leaves your computer, never the sound. Voice chat needs Chrome, Edge or the Windows app. Friends who join over the home network with **This PC** cannot use it, because browsers allow a microphone only on secure addresses. Play **Online** to talk.

### Monsoon

Choose **Monsoon** under Weather in the match settings or on the solo screen.

- Rain drowns out voices, so the anomaly hears you only about half as far. Torches and eyes do not reach as far either.
- Low streets fill with water that rises all night. Deep water slows you to half your speed and drags on a motorbike. It hardly slows the anomaly. The map shows where it stands.
- Wet tar is slippery: brake early on a motorbike.
- Lightning shows the whole street for a moment. Look around.

## Start a match

1. Press **Create room**, then **Copy invite link**, and send it to your friends. Five can play. Whoever comes after that can [watch](#more-than-five-friends).
2. Everyone picks a role or leaves it random, then presses **I am ready**.
3. The host presses **Start game**.

The host picks what the night is about in the match settings: **Find Elrich**, [**Survive till dawn**](#survive-till-dawn) or [**Chaos**](#chaos).

**Play solo** is a match for one person. Pick the mode, a role, how strong the anomaly is and the weather, and three bots make up the rest of the team. In Chaos you can also be the shapeshifter or Elrich.

### More than five friends

Whoever joins a full room, or a match that has already begun, becomes a spectator. There are four places.

- Spectators look over the shoulder of a player. A click shows the next one, on a phone the button **Next player**.
- They see only what that player sees, so they cannot give away where Elrich or the anomaly is.
- They can talk to everybody and hear everybody, also those who were taken. The anomaly does not hear spectators.
- In the lobby a player can press **Watch instead**, and a spectator **Take a seat** when one is free.
- When the match ends, the players decide when everybody goes back to the lobby.

**Practice bots** is a host option that fills the empty seats of a private room. Bots are always named `[BOT]`.

The host chooses how old the locations are (30, 90 or 180 seconds), how strong the anomaly is (Easy, Normal, Hard or Nightmare), the weather, the time limit (10, 15 or 20 minutes) and which friend's house is the goal (A, B or C). The anomaly gets worse as the night goes on.

## Roles

| Role | Finding Elrich | Survive till dawn |
|---|---|---|
| Runner | Sprints 14% faster | The same |
| Tracker | Sees the trail and heading of old locations | Sees on the map where the anomaly walked, ten seconds late |
| Searcher | Searches a hiding place in 1.2 s instead of 3 s | Finds twice as many batteries at a stall |
| Medic | Gets a fallen friend up in 2 s instead of 4 s | The same |
| Lightkeeper | Has a torch that burns the anomaly away twice as fast | The same |

In [Chaos](#chaos) there are two more, the **Shapeshifter** and **Elrich**. The friends have the same abilities as in Finding Elrich.

Everybody can check the **CCTV cameras** at the signals, which say when Elrich passed but are never fresher than the location delay, eat at the stalls to get their stamina back, and take a short **auto ride**. After a match the result screen replays everybody's route.

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D`, mouse | Move, look around |
| `Shift` | Sprint |
| `Space` | Jump low walls. Skip the opening |
| `C` | Crouch on or off |
| `Q` | Walk slowly and quietly |
| `E` | Hold to search, help a friend up or take Elrich's hand. Press to eat, ride, ring a bell or look at something on the ground |
| Left mouse button | Torch on or off |
| Right mouse button | Camera flash, which also takes a photo |
| `F` | Answer dad. Camera flash when nobody is calling |
| `L` | Torch on or off, same as the left mouse button |
| `G` | Hold to talk |
| `H` | Hide in the nearest hiding place |
| `V` or middle mouse button | Mark what you are looking at |
| `M` | Map. Scroll to zoom, drag to move |
| `B` | Photo book |
| `T`, then `1` to `8` | Quick chat |
| `Esc` | Pause menu |
| `F3` | Debug overlay |

The same list is in the game under **How to play**. The shapeshifter and Elrich have [keys of their own](#chaos), shown at the bottom of the screen.

### On a phone or a tablet

Hold it sideways. Touch controls appear with the first touch, and go away again when you use a keyboard or a mouse.

| On the screen | Action |
|---|---|
| Left thumb | Walk. The stick appears where your thumb lands. A small push walks quietly, a push far past the ring sprints |
| Right thumb | Look around, also while it holds a button down |
| **Use** | Lights up when there is something to do. It says **Hold** or **Tap** |
| **Hide** | Lights up next to a hiding place |
| **Photo**, **Torch**, **Jump**, **Crouch** | What they say. The camera fills up again while it charges |
| **Talk** | Hold to talk. The first tap switches voice chat on |
| **Mark**, **Chat**, **Book** | Mark what you are looking at, quick chat, photo book |
| The small map | Opens the big one. Pinch to zoom, drag to move, tap to mark a place |

Riding behind somebody, lying on the ground or being taken shows only the buttons that still work. The shapeshifter has **Appear**, **Vanish**, **Hunt** and **Call**, and picks a face by tapping it. Elrich has **Locate**, which sends his location.

## Voices

Press `T` and a number to call out to your friends. They hear you from where you stand, or faintly if you are far away.

| Key | Line | Key | Line |
|---|---|---|---|
| `1` | Found him! Come fast! | `5` | Lights on it, now! |
| `2` | It is behind you! | `6` | That is not Elrich! |
| `3` | Help me up! | `7` | Run! |
| `4` | Stay together! | `8` | Did you hear that? |

The medic also speaks without being asked:

| When | Line |
|---|---|
| A friend has just fallen | "Hold on, I'm coming!" |
| Starting to help | "Stay still, I've got you." |
| Starting to help with an enemy close | "Somebody hold a light on us!" |
| The friend is back up | "Up you get, quickly!" or "You're okay. Keep moving." |

The Effects slider in Settings sets how loud they are.

## The town

The walk follows the real road out of Virar West: Agashi Road from the station, Chhatrapati Shivaji Road, Bolinj Naka, the creek, then the long straight of Agashi Road through open fields to the village. Places come in their real order and on their real side of the road. The 3.9 km are shortened to 1.2 km, streets are straight on foot while the map shows the real bends, and the buildings themselves are invented.

| | |
|---|---|
| ![North-up map of the route from Virar station to Agashi](docs/images/map.jpg)<br>The route, north up. | ![Rain on Agashi Road at night, with lit shops and an auto-rickshaw](docs/images/monsoon.jpg)<br>The main road on a monsoon night. |

**Explore Virar** on the main menu lets you walk the whole map alone, with no match or timer. Press `M` and click the map to jump somewhere, `N` to switch between midnight and a monsoon night, and `F` to fly: `Space` goes up, `Q` down, `Shift` faster.

Beyond the town there are eroded hills in the east and the Arabian Sea in the west, under a sky worked out from real light scattering, with clouds you can fly through. The hills and the shore are invented, not surveyed. The roads have potholes that jolt the view and the traffic but slow nobody down, and in dry weather the air is dusty. Look out for the one rider in a pink half helmet, black mask and cream kurta: he goes up and down the main road all night and stops for nobody. Clouds are left out on Low and Very low, and motion blur (High and Ultra) can be switched off in Settings.

## Requirements

| | Minimum | Recommended | Ultra |
|---|---|---|---|
| Runs at | Very low, 720p, about 30 fps | High, 1080p, about 60 fps | Ultra, 1440p, about 60 fps |
| System | Windows 10 or 11, 64-bit | Windows 10 or 11, 64-bit | Windows 10 or 11, 64-bit |
| Processor | Intel Core i3-8100 or AMD Ryzen 3 2200G | Intel Core i5-10400 or AMD Ryzen 5 3600 | Intel Core i5-12400 or AMD Ryzen 5 5600 |
| Memory | 8 GB | 8 GB | 16 GB |
| Graphics card | Intel UHD 620 or AMD Vega 8, built in | NVIDIA GTX 1650 or AMD RX 6400, 4 GB | NVIDIA RTX 3060 or AMD RX 6600, 8 GB |

- **Browser:** An up-to-date Chrome or Edge works best, Firefox works too. WebGL 2 and graphics acceleration must be on. Mac and Linux play in the browser.
- **Windows app:** The installer is a 135 MB download. It needs 1 GB of free disk space while installing, and the game takes about 360 MB afterwards.
- **Internet:** The browser version always needs it, solo too, and downloads about 27 MB on the first visit. The Windows app plays without it when Game server is set to This PC.
- **Phone or tablet:** Android with Chrome, or an iPhone or iPad with Safari, held sideways. At least 4 GB of memory and a model from about the last five years. The picture is made lighter for it by itself. On an iPhone, Share and then Add to Home Screen gives the game the whole screen.
- **Controls:** A keyboard and a mouse, or a touchscreen.

The frame rates are estimates: the game has not been timed on these cards or on real phones yet. On built-in graphics the picture starts on **Very low**, which leaves out relief, torch shadows and distant detail. **Lower quality automatically when slow** in Settings adjusts the picture to your PC. Phones start on **Very low** or, with a fast chip, on **Low**, and keep the relief of walls and streets on both.

## Install it on a PC

- **Easiest, works on every PC:** open the game in Chrome or Edge and press **Install on this PC** on the menu. It gets its own icon and window, and always stays up to date.
- **Windows app:** [download `Elrich-Simulator-Setup.exe`](https://github.com/stashlop/elrich-simulator/releases/latest/download/Elrich-Simulator-Setup.exe), or press **Download for Windows** on the website's menu. It installs in one click without an administrator password, with the whole game inside. On its menu, **Game server** chooses between **Online** and **This PC**. With **This PC**, friends on the same Wi-Fi open the address it shows, and no internet server is involved.

### Launch options

In a shortcut, or in Steam under **Properties > Launch options**:

| Option | What it does |
|---|---|
| `--fullscreen` | Starts on the whole screen |
| `--windowed` | Starts in a window |
| `--size=1280x720` | Starts in a window of this size, at least 900x600 |
| `--join=CODE` | Goes straight into a friend's room |

`F11` or `Alt+Enter` switches between window and whole screen. **Settings > Controls > Open the error log** shows the folder with `game.log`.

The .exe is not signed with a paid certificate. Windows SmartScreen therefore warns about it (**More info > Run anyway**), and PCs with **Smart App Control** switched on refuse to run it. Use the first way on those.

## Run it from the source

You need [Node.js](https://nodejs.org) 20 or newer and a desktop browser with WebGL 2 (Chrome, Edge or Firefox).

```
npm install
npm run dev
```

Open http://localhost:5173. To try five players on one machine, open five windows. Each tab is its own player.

To run it the way it runs in production, on one port:

```
npm run build
npm start
```

Open http://localhost:8787. Friends on the same Wi-Fi can join at `http://YOUR-PC-ADDRESS:8787` if your firewall allows it.

## Tests

```
npm run typecheck
npm test
npm run build
npm run test:e2e -- home
npm run test:e2e -- lost
npx tsx tests/e2e/reconnect.ts
npx tsx tests/e2e/early.ts http://127.0.0.1:8787
npx tsx tests/e2e/lobby.ts http://127.0.0.1:8787
npx tsx tests/e2e/welcome.ts
npx tsx tests/e2e/invite.ts http://127.0.0.1:8787
npx tsx tests/e2e/screens.ts http://127.0.0.1:8787
npx tsx tests/e2e/photos.ts
npx tsx tests/e2e/textures.ts
npx tsx tests/e2e/voice.ts http://127.0.0.1:8787
npx tsx tests/e2e/voice-crew.ts http://127.0.0.1:8787
npx tsx tests/e2e/spectate.ts http://127.0.0.1:8787
npx tsx tests/e2e/touch.ts http://127.0.0.1:8787
npx tsx tests/e2e/solo.ts medic http://127.0.0.1:8787
npx tsx tests/e2e/dawn.ts http://127.0.0.1:8787
npx tsx tests/e2e/chaos.ts
npx tsx tests/e2e/desktop.ts http://127.0.0.1:8787
```

The end-to-end tests need Google Chrome and a running game (`npm run dev`, or pass an address). `CHROME=/path/to/chrome` uses another browser, without a graphics card. `lobby` fills a room, tries wrong codes, picks roles, removes somebody and lets the host leave. `screens` walks every page with the keyboard alone and looks for buttons that cannot be pressed, at twelve screen sizes. `early` clicks before the connection to the server is up. `home` starts its own server and leads four browsers through a knockdown, a rescue, finding Elrich and the walk to the door in about two minutes. `lost` waits until the anomaly has beaten a team that does not defend itself. `chaos` starts its own server as well: one browser plays a friend, one the shapeshifter and one Elrich, from the lobby through stolen faces, a hunt and a wrong hand to the door, and it checks that nobody is told who is who. `textures` packs pictures on the graphics card, compares them with their files and looks at one street with and without. `photos` starts its own server too: it photographs all four subjects, then checks the points, the photo book and the result. `voice` lets two browsers talk to each other with a pretend microphone, in the lobby and in a monsoon match. `voice-crew` does the same with five: it breaks connections, reloads pages, swaps and unplugs microphones, lets somebody join late and walks people apart. `voice-quality.ts` sends a recording of speech through a good, poor or bad connection and measures what arrives. `spectate` fills all the seats and lets a computer and a phone watch. `desktop.ts` starts the desktop app from its source, opens an invite link, hosts on this PC and lets a browser join. `packaged.ts` plays the finished Windows program instead of the page: `npx tsx tests/e2e/packaged.ts "Steam_Release/Elrich Simulator.exe" pictures`.

## Put it online

The simplest setup is **one Node service** that serves the game and its WebSocket from the same address. HTTPS and WSS come from the host. Rooms live in memory, so run **one instance**, and expect a restart to end running matches.

### Fly.io (recommended for lag-free play)

`fly.toml` sets up one small machine in Singapore that never sleeps. In December 2026 that size (shared CPU, 512 MB) was listed at about $3.70 a month plus traffic; check the [current prices](https://docs.fly.io/about/pricing). You need a Fly.io account with a card.

1. Install [flyctl](https://fly.io/docs/flyctl/install/) and run `fly auth login`.
2. In this folder run `fly launch --copy-config --no-deploy` and pick a free app name.
3. Run `fly deploy --ha=false`. The last option matters: a second machine would split the rooms.

### Render (free, sleeps at night)

1. Push this folder to a GitHub repository.
2. In Render choose **New > Blueprint** and select the repository. `render.yaml` does the rest.
3. Open the `onrender.com` address when the deploy is live.

The free plan sleeps after 15 idle minutes and takes about a minute to wake. To avoid that, the server visits its own address every 10 minutes from 10:00 to 02:00 India time, and `.github/workflows/wake.yml` wakes it each morning (put your own address in that file). `KEEP_AWAKE` changes the hours. Take care with `always`: all free services in a Render workspace share 750 hours a month, one server running non-stop uses up to 744, and when the hours run out Render suspends every free service until the next month. Choose a region near the players; `render.yaml` uses Singapore.

### Voice chat behind strict networks

Voices travel straight between players. Where a network does not allow that, they go through the game server, which works everywhere but waits longer on a poor connection. A relay (TURN) avoids that wait. If you have one, such as your own [coturn](https://github.com/coturn/coturn), set these for the game server:

| Variable | What it is |
|---|---|
| `TURN_URLS` | Its addresses, separated by commas, such as `turn:relay.example.com:3478,turns:relay.example.com:5349` |
| `TURN_SECRET` | coturn's `static-auth-secret`. Players then get passwords that are good for a day |
| `TURN_USER`, `TURN_PASSWORD` | Instead of the secret, a fixed name and password |
| `STUN_URLS` | Servers that tell a computer its public address. Google's and Cloudflare's are used unless you name others; `none` uses none |

### Railway or your own server

Use the `Dockerfile`. The host only has to set `PORT` and allow WebSockets.

### Client on Vercel, server elsewhere

Vercel cannot run the game server, because matches need one long-lived process. It can host the client:

1. Deploy the server as above and set `CLIENT_ORIGIN=https://your-game.vercel.app` on it.
2. Import the repository in Vercel (`vercel.json` is included) and set `VITE_SERVER_URL=https://your-server.onrender.com`, then deploy.

### Environment variables

| Name | Where | Meaning |
|---|---|---|
| `PORT` | server | Port to listen on. Default 8787 |
| `HOST` | server | Address to listen on. Default: all |
| `NODE_ENV` | server | Set to `production` when public |
| `KEEP_AWAKE` | server | On Render only: waking hours in India time such as `10-2` (default), `always` or `off` |
| `CLIENT_ORIGIN` | server | Allowed client addresses, comma separated. Only for a separate client host |
| `VITE_SERVER_URL` | client build | Address of the game server. Leave empty when both share one address |

### Check a deployment

`GET /health` reports rooms, players and tick time. To play a real four-browser match against the public address:

```
npx tsx tests/e2e/four-browsers.ts lost test-results https://your-address
```

## Release the Windows app

1. Raise `version` in `desktop/package.json` (and in `desktop/package-lock.json`) and push it to `main`.
2. On GitHub open **Actions > Windows app**, press **Run workflow** and leave the branch on `main`.

GitHub runs the tests, builds the installer, makes the tag (such as `app-v2.8.0`) and publishes the release. The website's download button always points to the latest one. A version that is already released is refused. Pushing an `app-v*` tag yourself starts the same build.

To build the .exe on your own PC:

```
npm install
npm run build
cd desktop
npm install
npm run dist
```

It appears in `release/`. Set `ELRICH_SERVER` to point it at another online server.

The same workflow started on any other branch builds and tests everything on Windows, but publishes nothing. Its results are under **Artifacts** of the run: the installer, the Steam folder, and pictures and the log of the test.

### The folder for Steam

```
npm run build
cd desktop
npm run steam
```

This makes `Steam_Release/`: the program, everything it needs, `README.txt` and `LICENSES/`. It runs from there without being installed and without Steam. With `npm run steam -- --app-id=YOUR_APP_ID` it also gets achievements, Rich Presence and the overlay. [docs/STEAM.md](docs/STEAM.md) says what works, what is not tested yet, and how to upload it.

## How it works

### Positions stay secret

- The server runs the whole simulation 30 times a second. Clients send key presses, never positions, so teleporting and speed hacks do not work.
- `server/src/location/LocationTracker.ts` keeps Elrich's history. Friends get an entry only once it is at least as old as the chosen delay.
- `Match.snapshotFor()` builds a separate message for each player. Elrich and the anomaly are included only while the server's own line-of-sight test says that player can see them. When the anomaly looks like Elrich, both carry the same fields, and their ids are swapped at random.
- It is always midnight in a match, dry or raining. Everyone carries a torch, toggled with the left mouse button or `L`. Without it, Elrich is only sent to players within 26 m.
- `tests/e2e/four-browsers.ts` records every WebSocket frame the players receive and checks all of this.

### Where things are

- **Elrich and the enemies.** Elrich is `server/src/gameplay/Lost.ts`, the anomaly is `Haunt.ts`, and its body is `client/src/characters/Ghost.ts`. The woman and the plaster figure are `Others.ts` in the same two folders, and are sent only to players who can see them.
- **Survive till dawn.** The numbers and the clock are in `shared/dawn.ts`, for both sides. On the server `Match.ts` runs the hours, lamps, batteries and tracks. The temple itself is `client/src/world/temple.ts`, the oil lamps on it are `client/src/world/Lamp.ts`, and `twilight()` and `morning()` in `Engine.ts` bring the sun up.
- **Chaos.** The numbers, and who gets which part, are in `shared/chaos.ts`. On the server `Puppet.ts` is the anomaly with a player inside, `Match.ts` runs Elrich when somebody plays him, and `Match.snapshotFor()` decides which faces each player is sent. Two bodies with one face have the ids `X` and `X~`, and either can be the real one. In the browser `client/src/game/shifter.ts` holds what the shapeshifter reads on the screen. `npx tsx tests/balance/chaos.ts 12 normal S 15` lets a scripted shapeshifter play twelve matches against the bots and counts who wins.
- **Photos.** The rules and points are in `shared/photos.ts`, and `Match.photo()` on the server judges every shot. The picture itself is an extra frame drawn by `Engine.photo()`, stored by `client/src/game/photos.ts` in the browser's own database and shown by `client/src/ui/book.ts`.
- **Sounds.** `client/src/audio/AudioEngine.ts`. The anomaly's sounds are calculated when the game loads. The song that plays through the whole game, the slow music when something is close, the rising strings, the hit and the bell are composed by `scripts/dread.py`; run it again after changing it.
- **Movement.** `MOVE` in `shared/constants.ts` says how fast people gain and lose speed, and `shared/physics.ts` applies it the same way on both sides. `client/src/animations/Motion.ts` blends standing, walking, jogging and sprinting so that feet keep pace with the ground, and footsteps and the camera follow the same feet. `Actor.path()` draws other players on a smooth curve through the places the server sent.
- **Tracks, his phone and temple bells.** The rules are `server/src/gameplay/Clues.ts`, the numbers `CLUE`, `RINGS` and `BELL` in `shared/constants.ts`, and the things on the ground `client/src/world/Things.ts`. A thing is never sent before it is as old as dad's locations.
- **Roofs and floors.** `client/src/world/ground.ts` knows where it stays dry and what feet walk on. The rain, its sound and the footsteps all ask there.
- **Voice chat.** `client/src/audio/Voice.ts` leads it. `dsp.ts` holds what the microphone and the speakers do to a voice (volume, waiting for late pieces, filling gaps) and runs beside the game in `voice.worklet.ts`. `client/src/multiplayer/Link.ts` keeps one WebRTC line to every friend; introductions and voices without a line go over the game's own connection, where `Room.voice()` passes them on without looking inside. How far friends hear each other is `REACHES` and `carry()` in `shared/speech.ts`, how far the anomaly hears is `HEAR` in `shared/constants.ts`, and `server/src/gameplay/Ears.ts` decides what it and Elrich make of it.
- **Monsoon.** The numbers are `RAIN` in `shared/constants.ts`. `shared/flood.ts` says how deep the water is anywhere at any time, the same on both sides.
- **Phones.** `client/src/game/touch.ts` knows whether somebody plays with their fingers and turns key names into button names, and `client/src/ui/Pad.ts` draws the stick and the buttons, which press the same keys as a keyboard. Phones get half-size textures (`Assets.ts`), a fixed number of dots per picture with smooth edges (`Engine.ts`) and keep the relief in the simpler light (`lite.ts`).
- **Packed pictures.** `client/src/assets/press.ts` turns each picture into BC7 (colours) or BC5 (relief) in a shader while the game loads, on a small WebGL context of its own. It first packs a test picture and compares; where that fails, and on phones, pictures stay as they are. Without a graphics card it is off, unless the address contains `?press`.
- **Shops.** `SHOPS` in `client/src/world/signs.ts` holds the names, `SELLS` below it what each one sells, and `client/src/world/wares.ts` paints the shelves.
- **Stalls and street objects.** `client/src/world/stalls.ts` builds the food stalls, `pieces.ts` the plants, tanks, playgrounds and lost things. Both use the small toolkit in `craft.ts`, which puts a whole object into one mesh, and the painted sheet in `paintings.ts`. Every object has a plainer version for the distance, and the stalls have a third one for the end of the street. Stalls draw only the outside of things, so sheets and bowls get a back of their own. To add one, give it a name in `piece()` and put it into the list in `tests/unit/models.test.ts`.
- **Animals.** `scripts/groom-animals.mjs` rounds off the downloaded dogs, cat and cow and gives them eyes; run it again after `scripts/process-assets.mjs`. Their coats are painted by `client/src/characters/fur.ts`.
- **Very low graphics.** `client/src/world/lite.ts` holds the simpler light, and `firstQuality()` in `client/src/game/gpu.ts` picks the setting for a new PC.
- **Voices.** The words are `QUICK_CHAT` and `MEDIC_SAYS` in `shared/constants.ts`, the recordings are `public/assets/audio/say_*.ogg`, and `VOICE` in `AudioEngine.ts` says which line uses which file. If you change the words of a line, record it again.
- **Characters.** There are five (Fringe, Crop, Curls, Cap, Swept), modelled on the friends the game is about: `client/src/characters/looks.ts` holds their outfits. Bodies, faces, hair and clothes are baked from MakeHuman assets by `scripts/people.mjs` (each person is described in `scripts/people-recipe.mjs`), and `scripts/hide-skin.py` then works out in Blender which skin the clothes cover (run it once after each bake); `body.ts` fits them to the skeleton, `wear.ts` holds skin, hair and cloth materials, and `face.ts` does blinking, glances, speech and moods. Each role starts as one of them, Elrich is always Fringe, and any player can pick any of the five under "Outfit" in the lobby.
- **The landing page.** `client/welcome.html` with `client/src/welcome/`, is the front page of the website; the game is at `/play`. Invite links (`/?room=CODE`) and test addresses (`/?debug`) open the game directly, which `server/src/static.ts` decides. The page introduces the game and loads none of it. In development it is at http://localhost:5173/welcome.html, and `/` is the game. Its pictures are frames of the real game without the display, lit for the camera, and are not packed into the Windows app.
- **Achievements.** `shared/goals.ts` says what counts, `App.earn()` looks at every finished match, and `desktop/steam.cjs` passes them on to Steam.
- **The Windows app.** `desktop/main.cjs` is the program: window, own game server, save file, crash recovery. `args.cjs` reads the launch options, `log.cjs` writes the log, `steam.cjs` is everything that talks to Steam, and `preload.cjs` is all the page may ask the program for.
- **Drawing.** The game is played in first person. Only what the player can see is drawn: `client/src/world/Sight.ts` hides everything outside the view or behind buildings, and parts of town that are hidden and not close by are not built until they come into sight.
- **Destinations.** Friends' houses are invented buildings, not real addresses. To change them, edit the destinations in `shared/world.ts`.

## Project layout

| Folder | Contents |
|---|---|
| `client/src/game` | App flow, match session, input, engine, stage |
| `client/src/world`, `characters`, `animations`, `audio`, `ui` | Rendering, people, sound and interface |
| `client/src/multiplayer` | Socket client |
| `server/src` | Gateway, rooms, match rules, location delay, events, bots |
| `shared` | World layout, physics and rules used by both sides |
| `desktop` | The Windows app and the folder for Steam |
| `scripts` | Asset download, processing and credits, and the Blender step for characters |
| `tests` | Unit, browser, balance and Windows app tests |
| `docs` | [Test report](docs/QA_REPORT.md), [Steam](docs/STEAM.md), pictures |

`/?view` opens a free camera for inspecting the town without a server.

## Licence

The game's own code is under the [MIT licence](LICENSE). It does not cover the third-party models, textures, sounds and fonts, or the map data, which keep their own licences.

Asset licences: [ASSET_CREDITS.md](ASSET_CREDITS.md). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL).
