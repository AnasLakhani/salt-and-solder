# Releasing

The website updates itself whenever a change lands on `main`. The apps need your own developer accounts and signing keys, which are never part of this repository.

## Before every release

1. Put the change in a pull request. GitHub runs every check, plays both apps on simulated phones, and only lets the change into `main` when all of it passes. To run the checks on your own computer first: `node tools/test.mjs` and `node tools/store-check.mjs`, and for the apps `node tools/android-check.mjs` and `node tools/iphone-check.mjs`.
2. Raise the version. Android: `versionCode` and `versionName` in `android/app/build.gradle`. iOS: `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in `ios/project.yml`, then run `xcodegen` in `ios/`. The stores refuse a build number they have seen before.
3. If anything about data has changed, update `web/privacy.html` and its date first.

## Website (Vercel)

Vercel follows this repository. A change on `main` goes live by itself, and every other branch gets a preview address of its own, so you can try a change before it goes live.

`vercel.json` tells Vercel to serve the `web/` folder as it is. There is nothing to build.

You can also publish straight from your computer, without GitHub:

```bash
vercel deploy --prod
```

Try `vercel deploy --dry` first: it lists the files that would be sent. The Vercel command line does not read `.gitignore`, so `.vercelignore` repeats the same rules.

## Android (Google Play)

You need JDK 17 or newer, the Android SDK with platform 36, and a Play Console account.

### 1. Make an upload key, once

```bash
keytool -genkeypair -v -keystore ~/salt-and-solder-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Keep the file and its password somewhere safe, outside this folder. Then create `android/keystore.properties`, which git ignores:

```properties
storeFile=/full/path/to/salt-and-solder-upload.jks
storePassword=your password
keyAlias=upload
keyPassword=your password
```

### 2. Build

```bash
cd android && ./gradlew bundleRelease
```

The file to upload is `android/app/build/outputs/bundle/release/app-release.aab`. Without `keystore.properties` the same command makes an unsigned bundle, which Play refuses.

To try the game on your own phone first, `./gradlew installDebug` puts it on a phone connected by USB.

### 3. Upload

Create the app in the [Play Console](https://play.google.com/console) and fill in the listing and the forms from [store/google-play](../store/google-play/README.md). A personal developer account made after 13 November 2023 must first run a closed test with at least 12 testers for 14 days in a row before Google allows a public release ([Google's rules](https://support.google.com/googleplay/android-developer/answer/14151465)).

The application id is `io.github.anaslakhani.saltandsolder`. You can change it in `android/app/build.gradle` until the first upload, and never after that.

## iPhone and iPad (App Store)

You need a Mac with Xcode and a paid Apple Developer Program membership.

1. Open `ios/SaltAndSolder.xcodeproj`. Under **Signing & Capabilities**, choose your team. To keep that choice when the project is made again, set `DEVELOPMENT_TEAM` in `ios/project.yml`.
2. Create the app in [App Store Connect](https://appstoreconnect.apple.com) with the bundle ID `io.github.anaslakhani.saltandsolder`. You can change the ID in `ios/project.yml` until the first upload.
3. In Xcode, choose **Any iOS Device**, then **Product > Archive**, then **Distribute App**.
4. Fill in the listing and the questions from [store/app-store](../store/app-store/README.md), then submit.

## Making the pictures again

```bash
node tools/make-store.mjs
```

This plays the real game in Chrome and makes all 32 screenshots, Google's banner and the picture that links to the website show. It takes about three minutes. To make fewer, name what you want (`phone`, `tablet`, `iphone`, `ipad`, `banner`) or pick a scene (`--only=shop,crew`).

`node tools/shot.mjs "tools/icon.html?quiet" --script=tools/make-icons.mjs` draws every app icon again.
