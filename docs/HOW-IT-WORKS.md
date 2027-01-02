# How it works

Salt & Solder is plain JavaScript. There is no build step, no package to install and no server: the files in `web/` are the game. The website serves them as they are, and the Android and iOS apps carry the same files inside.

## The files

Each file in `web/js/` adds something to one global object, `SS`. `index.html` loads them in this order.

| File | What it does |
| --- | --- |
| `data.js` | Every number and name: goods, prices, stations, what unlocks when, upgrades, outfits, moods, letters, customers |
| `kit.js` | Small geometry makers for painted wood: planks, turned shapes, boards |
| `icons.js` | The painted icons, as SVG |
| `models.js` | Birds, goods, benches, shelves, tills, signs and bubbles |
| `fx.js` | Bursts of sparks, stars, hearts and notes |
| `world.js` | The harbour: sea, pier, hills, lighthouse, ferry, sky and light |
| `voice.js` | A small speech synthesiser for "Please hurry!" and the other calls |
| `audio.js` | Music and sound effects, made live with Web Audio |
| `input.js` | Keys, mouse and the touch stick, turned into one direction |
| `sim.js` | The rules of the game, with no drawing in it at all |
| `ui.js` | Title, counters, ledger, wardrobe, letters and cards |
| `save.js` | Local saves and checks for optional iOS backups |
| `view.js` | Draws the state of the game: camera, birds, goods and all the movement |
| `main.js` | Starts everything and runs the loop |

## Rules and pictures are separate

`sim.js` knows the rules and nothing about the screen, so it runs in Node just as well as in a browser. That is how the tests can play a whole game in a few seconds.

```js
const sim = SS.createSim({ save, seed });
sim.update(dt, { x, z });     // move time forward, with the direction Pim walks in
sim.state;                    // everything there is to draw: player, customers, staff, stations, ferry, coins
sim.on('hurry', e => { });    // news: sold, built, hurry, ferry, level and so on
sim.buyUpgrade('pack');       // the ledger
sim.buyShift('hand1');        // five more minutes from a crew member
sim.buyOutfit('captain');     // a new outfit for Pim, who puts it on at once
sim.wear('mender');           // back into one Pim already has
sim.serialize();              // a plain object to save, which goes back in as `save`
```

`view.js` and `ui.js` read `sim.state` and listen to its events. They never change it.

## A few numbers worth knowing

All of them are in `data.js`, or at the top of `sim.js`.

* **Arrivals.** About six customers a minute with one shelf, about twenty with all six. After dark only a third of them come.
* **Baskets.** A customer wants one, two or three things. One is the most common.
* **Moods.** A customer's joy runs from 1 down to 0. Standing at a bare shelf takes it away, and so does a slow line. It shows as a face: glad, fine, fed up, cross. Some birds are in more of a hurry than others.
* **Patience.** A customer who has waited a while calls out, then again later. If the shelf stays empty they give up on that item, and a till queue that never moves sends them home.
* **The score.** Everybody who leaves has their say, and the score out of 100 follows the last fifteen or so. Glad customers tip a fifth and count double for the star. Below 50, fewer come.
* **Outfits.** Nine of them. All but the first have a perk, and an outfit Pim owns keeps its perk whichever one is on. Pim's pack and boots change with their upgrades.
* **Salvage.** Opening the Boardwalk or Lantern End adds a nearby pickup with six parcels, including for older shops. The east dock remains a separate upgrade. The crew can collect from any stocked dock.
* **Shifts.** A five-minute shift comes with each hire. Cashiers cost 90 coins to hire and 20 to return or extend. Hands cost 310 and 60. The “Longer shifts” upgrade adds time. Old deposits above the new prices return their excess to the shop.
* **Day and night.** The device’s local clock sets the sky, lighting and quieter night traffic. Dawn runs from 5 to 6 am and dusk from 6 to 7 pm. No location is needed. The lighthouse briefly borrows the night for its ending. Elapsed play time still controls shifts, ferry arrivals and work. Tests without a clock run accelerated seven-minute days.
* **While you are away.** The crew earns a little, for two hours at most.

## Drawing

Three.js does the 3D. Models use simple shapes, vertex colours and merged geometry. A seeded canvas draws wood grain and knots across the decks. Shelf signs pair product names with icons and fade when they would hide Pim. All textures work offline. Goods on shelves are instanced. The renderer draws wardrobe portraits into a corner and copies them before painting the harbour. If a phone cannot keep up, the picture is drawn at a slightly lower resolution until it can. The **Low** picture setting draws fewer pixels and coarser shadows from the start.

## Saving

`save.js` keeps the shop in the browser's local storage. Inside the apps there is a second copy, because a phone may clear what a web page has stored. The app offers the page an object called `SSApp` with `load()` and `save(text)`. Android puts the text in shared preferences and iOS in user defaults. The newer of the two copies wins.

On iOS **Pause → Shop backups** uses the app’s native backup bridge. The Files picker exports a dated JSON file with a checksum and accepts a copy for validation. Automatic backup is off by default. If enabled, `CloudBackup.swift` stages a small shop snapshot in the player’s iCloud key-value store about once a minute and on backgrounding. The date refers to the snapshot. Apple handles delivery asynchronously. A changed account or an unexpected backup stops further writes.

Restoring is always a player choice. The game checks the file in a separate simulation, shows the date and coins, and keeps the previous shop on the device for Undo. Restore and Start over stop automatic backups on that device and preserve the iCloud copy. Start over clears Undo as well.

To check iCloud logic locally on a Mac without an account, run the following from the project root.

```sh
mkdir -p dev
swiftc ios/SaltAndSolder/CloudBackup.swift tools/icloud-check.swift -o dev/icloud-check
dev/icloud-check
```

## The apps

Both apps are thin. They show `web/` in the system's own web view, keep the second copy of the save, open outside links in the browser, and bring the game back if the web view is shut down by the system.

* `android/app/src/main/java/…/MainActivity.java`: one activity, no libraries, no permissions.
* `ios/SaltAndSolder/GameView.swift`: one view, no packages.

## Tests

You need Node 22 and Chrome.

```bash
node tools/test.mjs
```

That runs every check, about two minutes in all. `node tools/test.mjs rules` runs only the ones that need no browser. The checks include:

* the rules: arrivals, moods, tips, basket sizes, shifts, outfits, and a whole game played from start to finish by a robot player
* the real page in Chrome: touch, mouse and keys, saving, pausing, buying and wearing outfits, happy and cross customers, turning the phone, tiny screens, menus in the middle of the screen, starting over, the ferry, the ending
* memory, and how long the shop's rules take per frame when it is busy

`tools/shot.mjs` is the driver. It starts its own Chrome with an empty profile, so it never touches yours.

```bash
node tools/shot.mjs web/index.html picture.png --mobile --w=390 --h=844
```

### The apps, on simulated phones

The tests above already play the whole game. These two play the finished apps, and look at what only the apps do: hand the page its files, fill the screen, turn with the phone, pause when you leave, keep the shop safe outside the page, answer the back button and open links in the browser. Each starts a phone of its own and throws it away afterwards, so your own simulators and phones are left alone.

```bash
node tools/android-check.mjs
```

That builds the Android app the way the store gets it, and plays it. It needs JDK 17 and the Android SDK, with a phone to play on: `sdkmanager emulator "system-images;android-36;google_apis;arm64-v8a"` on an Apple Silicon Mac, or `x86_64` at the end on any other computer. `--android=31` plays on another version of Android, if you have it. A phone without a graphics card paints about three pictures a second, so the game paints only while the test takes its picture, and the test waits until each new screen is there before it touches anything.

```bash
node tools/iphone-check.mjs
```

That builds the iPhone app and plays it with a finger. It needs a Mac with Xcode. `--device="iPad (A16)"` plays on another device. The story it follows is in `ios/SaltAndSolderUITests/PlayTest.swift`, and Product > Test in Xcode runs it too, on the simulator chosen there. Delete the game from that simulator first, because the test expects a new shop.

### On GitHub

`.github/workflows/tests.yml` runs all of this on every pull request, shared between several computers:

* **Rules and store listing**, which is `node tools/test.mjs rules` and `node tools/store-check.mjs`.
* **Game**, in four parts. These computers have no graphics card, so the page runs in full but paints nothing (`--nodraw`), except in the one test that checks the harbour is really drawn.
* **Android app**: builds what Google Play gets, then plays it on a phone with Android 12 and on one with Android 17.
* **iPhone app**: builds the app for real iPhones, then plays it on a simulated one.

The last job, **All tests**, passes only when every part has passed. A rule on `main` refuses any change without it, because `main` goes live by itself. The rule is under Settings, Rules, Rulesets.

When a part fails, open it from the pull request. The end of its log shows the whole story of each failed check. The two app tests also keep what they saw, at the bottom of the run's own page, under Artifacts: the Android test its last screen and the phone's own log, the iPhone test its pictures, which open in Xcode on a Mac, and everything Xcode said.

**When no Mac comes.** GitHub has too few Macs, and gives up on a job after 15 minutes without one. The iPhone test then asks once more, for another kind of Mac. If the app passes there, All tests passes too, and the first iPhone job just stays marked as cancelled. When that Mac stays away as well, All tests fails although nothing is broken: the iPhone job says "The job was not acquired by Runner". Open the run and choose Re-run jobs, Re-run failed jobs.
