# Salt & Solder: notes for coding agents

A cosy idle shop game. Pim the puffin mends what the tide brings in, sells it and saves up to relight the lighthouse. It is plain JavaScript and Three.js with no build step. The files in `web/` are the website, and both phone apps carry the same files inside.

Read these before changing anything:

* `README.md`: how to run the game and what is where
* `docs/HOW-IT-WORKS.md`: the files, the rules, saving, the apps and the tests
* `docs/RELEASING.md`: the website, Google Play and the App Store

## How a change goes out

1. Start from an up-to-date `main` (`git pull`) and make a branch. GitHub refuses direct pushes to `main`.
2. Make the change and test it, as described below.
3. Push the branch and open a pull request. GitHub then plays the web game and both apps, which takes 5 to 25 minutes.
4. **Ask the owner before merging.** Whatever reaches `main` goes live on https://salt-and-solder.vercel.app by itself, within a minute or so.
5. After merging, open the live game and check it.

## Tests

* `node tools/test.mjs` before every pull request. It needs Node 22 and Chrome, and takes two to three minutes. `node tools/test.mjs rules` checks the rules alone, in seconds.
* `node tools/android-check.mjs` and `node tools/iphone-check.mjs` after a change to `android/`, `ios/` or the way the game saves.
* `node tools/store-check.mjs` after a change to `store/`.
* The page tests start Chrome and a small web server on this computer, so they may need permission to run outside a sandbox.
* Look at the game as well: at phone size, upright and sideways, and on a computer.

## What the owner wants the game to be like

* A calm pace: about 6 customers a minute with one shelf, and about 19 with all six. An earlier version had twice as many, and that was too hectic.
* Customers show how they feel: the faces, the score, and a few words about what went wrong.
* Every main button carries a word, not only an icon. Pause has to be easy to find.
* Menus open in the middle of the screen, not as a bar along the bottom.
* Upgrades can be seen, on Pim or in the shop.
* Customers want one, two or three things and call out when they have waited too long. The crew works in shifts, not for ever.

## Never

* Break old saved shops. Anything new in a save needs a safe value for the shops that do not have it yet.
* Publish `dev/` (scratch files), saved games, signing keys, or the owner's email address or other private details. The repository is public. Commits use the GitHub no-reply address that is set in this copy's Git config.
* Use names, characters, logos or art from other games.
* Add ads, purchases, accounts or data collection. The game, its privacy page and both store listings say there are none.
