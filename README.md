# Salt & Solder

[![Pim the puffin's repair shop on the pier](store/google-play/feature-graphic.jpg)](https://salt-and-solder.vercel.app)

A cosy shop game about fixing things. Pim the puffin hauls broken gadgets out of the tide, mends them, sells them and saves up to relight the old lighthouse.

**[Play it in your browser](https://salt-and-solder.vercel.app)**

It runs on phones, tablets and computers. There are no ads, no accounts and nothing to buy, and it collects no data.

| | | | |
| --- | --- | --- | --- |
| ![Mend what the tide brings in](store/google-play/phone/1-shop.jpg) | ![Keep them smiling](store/google-play/phone/2-joy.jpg) | ![Dress up for the job](store/google-play/phone/3-outfits.jpg) | ![Relight the lighthouse](store/google-play/phone/8-light.jpg) |

## How to play

Drag anywhere to walk, or use the arrow keys or WASD. Stand close to something and Pim gets to work.

1. Gather salvage from the nearest dock. Each new deck comes with a pickup.
2. Drop it at a bench and wait for it to be mended.
3. Match the finished goods to the name and picture above their shelf.
4. Stand behind the till to serve.

Customers want one, two or three things at a time. The face over their head shows how they feel. Glad ones tip, and cross ones go home and tell their friends. Day and night follow your device’s clock. Nights are quiet, so use them to catch up.

Spend the coins on benches, decks, upgrades, a crew and new outfits for Pim. The crew works five-minute shifts. Press **Pause** (or P) whenever you need a break.

## Run it yourself

There is nothing to install or build. Any web server will do:

```bash
python3 -m http.server 8000 --directory web
```

Then open <http://localhost:8000>.

## The apps

The Android and iOS apps carry the same files inside and work without an internet connection.

The game saves automatically on the device. On iPhone and iPad, open **Pause → Shop backups** to turn on optional iCloud backups or keep a separate copy in Files. To move to another device, restore a copy there and check the date and coins before confirming. You can undo the last restore.

**Android** needs JDK 17 and the Android SDK. With a phone connected by USB:

```bash
cd android && ./gradlew installDebug
```

**iPhone and iPad** need a Mac with Xcode. Open `ios/SaltAndSolder.xcodeproj`, choose a simulator or your own device, and press Run.

[Releasing](docs/RELEASING.md) explains signing and the stores. The listing texts, screenshots and form answers are in [store](store).

## What is where

| Folder | What it holds |
| --- | --- |
| [web](web) | The game itself, with the privacy policy and terms |
| [android](android) | The Android app, in Java, with no libraries |
| [ios](ios) | The iPhone and iPad app, in Swift, with no packages |
| [store](store) | Listings for Google Play and the App Store |
| [tools](tools) | Tests, and the scripts that draw the icons and store pictures |
| [docs](docs) | [How it works](docs/HOW-IT-WORKS.md) and [Releasing](docs/RELEASING.md) |

## Tests

```bash
node tools/test.mjs
```

This needs Node 22 and Chrome. It plays the whole game with a robot player, then tries the real page with touch, mouse and keys.

Each app has a test of its own, which plays the finished app on a simulated phone. [How it works](docs/HOW-IT-WORKS.md#the-apps-on-simulated-phones) explains what they need.

```bash
node tools/android-check.mjs
node tools/iphone-check.mjs
```

GitHub runs all of these on every pull request. A change can only reach `main`, and with it the live site, once they all pass.

## Licence

The code and art are under the [MIT License](LICENSE). Three.js and the two fonts keep [their own licences](THIRD_PARTY.md). If you release your own version, please give it its own name and icon.

[Help](https://salt-and-solder.vercel.app/support) · [Privacy policy](https://salt-and-solder.vercel.app/privacy) · [Terms of use](https://salt-and-solder.vercel.app/terms)
