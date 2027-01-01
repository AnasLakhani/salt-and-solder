# Pebble Rally

A one-course RC time trial. Open [the game](../web/pebble-rally.html) in a browser with WebGL, or serve the site with `python3 -m http.server 8000 --directory web` and visit <http://localhost:8000/pebble-rally.html>.

Choose a colour and press **Drive**. The motor runs automatically. Steer through the 30 stars to earn short speed boosts. Hitting the edge slows the car down. The six springboards launch you over gaps even if you brake. The finish screen shows how many stars you found, your time and the best time since you opened the page.

| Action | Touch or mouse | Keyboard |
| --- | --- | --- |
| Start | Drive | Enter |
| Steer | Drag left or right and release to straighten | Left and right arrows or A and D |
| Slow down | Hold Brake | Down arrow, S or Space |
| Pause and resume | Pause, then Resume | P or Escape |

The page uses the local Three.js library, Figtree and the geometry helpers in `web/js/kit.js`. All its other code and artwork live in `web/rally/`. It has its own starting page and never opens the shop save.

* `route.js` describes the centre line, ramps, bridge edges and terrain. `drive.js` advances the car at 120 steps per second.
* `track.js`, `garden.js`, `landmarks.js` and `world.js` build the course. `car.js` builds the model. `view.js` follows it with the camera and draws the run.
* `main.js` handles the controls, menus and game loop. `audio.js` makes the motor and pickup sounds with Web Audio.

The regular test suite includes two rally checks. Run them on their own with

```sh
node tools/rally-check.mjs
node tools/shot.mjs web/pebble-rally.html --mobile --dpr=1 --script=tools/flow-rally.mjs
```
