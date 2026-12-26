# How it works

Salt & Solder is plain JavaScript. There is no build step, no package to install and no server: the files in `web/` are the game. The website serves them as they are, and the Android and iOS apps carry the same files inside.

## The files

Each file in `web/js/` adds something to one global object, `SS`. `index.html` loads them in this order.

| File | What it does |
| --- | --- |
| `data.js` | Every number and name: goods, prices, stations, what unlocks when, upgrades, letters, customers |
| `kit.js` | Small geometry makers for painted wood: planks, turned shapes, boards |
| `icons.js` | The painted icons, as SVG |
| `models.js` | Birds, goods, benches, shelves, tills, signs and bubbles |
| `fx.js` | Bursts of sparks, stars, hearts and notes |
| `world.js` | The harbour: sea, pier, hills, lighthouse, ferry, sky and light |
| `voice.js` | A small speech synthesiser for "Please hurry!" and the other calls |
| `audio.js` | Music and sound effects, made live with Web Audio |
| `input.js` | Keys, mouse and the touch stick, turned into one direction |
| `sim.js` | The rules of the game, with no drawing in it at all |
| `ui.js` | Title, counters, ledger, letters and cards |
| `save.js` | Saving on the device |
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
sim.serialize();              // a plain object to save, which goes back in as `save`
```

`view.js` and `ui.js` read `sim.state` and listen to its events. They never change it.

## A few numbers worth knowing

All of them are in `data.js`, or at the top of `sim.js`.

* **Baskets.** A customer wants one, two or three of the same thing. One is the most common.
* **Patience.** A customer who has waited a while calls out, then again later. If the shelf stays empty they give up on that item, and a till queue that never moves sends them home.
* **Shifts.** A crew member works for five minutes, goes home, and comes back when paid. The "Longer shifts" upgrade adds time.
* **Day and night.** One day in the harbour lasts seven minutes.
* **While you are away.** The crew earns a little, for two hours at most.

## Drawing

Three.js does the 3D. Every model is built from simple shapes, painted with vertex colours and merged, so there are no textures to load apart from the few signs drawn into a canvas. Goods on shelves are instanced. If a phone cannot keep up, the picture is drawn at a slightly lower resolution until it can. The **Low** picture setting draws fewer pixels and coarser shadows from the start.

## Saving

`save.js` keeps the shop in the browser's local storage. Inside the apps there is a second copy, because a phone may clear what a web page has stored. The app offers the page an object called `SSApp` with `load()` and `save(text)`. Android puts the text in shared preferences and iOS in user defaults. The newer of the two copies wins.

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

* the rules: basket sizes, shifts, prices, and a whole game played from start to finish by a robot player
* the real page in Chrome: touch, mouse and keys, saving, turning the phone, tiny screens, menus in the middle of the screen, starting over, the ferry, the ending
* memory, and how long the shop's rules take per frame when it is busy

`tools/shot.mjs` is the driver. It starts its own Chrome with an empty profile, so it never touches yours.

```bash
node tools/shot.mjs web/index.html picture.png --mobile --w=390 --h=844
```

### On GitHub

`.github/workflows/tests.yml` runs the same checks on every pull request, shared between several computers, and `node tools/store-check.mjs` as well. Those computers have no graphics card, so there the page runs in full but paints nothing (`--nodraw`), except in the one test that checks the harbour is really drawn. The last job, **All tests**, passes only when every part has passed. A rule on `main` refuses any change without it, because `main` goes live by itself. The rule is under Settings, Rules, Rulesets.

When a part fails, open it from the pull request. The end of its log shows the whole story of each failed check.
