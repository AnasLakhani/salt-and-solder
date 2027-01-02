# Releasing

The website updates itself whenever a change lands on `main`. The apps need your own developer accounts and signing keys, which are never part of this repository.

## First store submission

* Use the [Google Play](../store/google-play/README.md) and [App Store](../store/app-store/README.md) checklists. Confirm the countries, Google target audience and any trader declarations with the owner. Enter private contact details only in the consoles.
* After the owner approves the merge, check the live [Help](https://salt-and-solder.vercel.app/support) and [Privacy](https://salt-and-solder.vercel.app/privacy) pages. Check that the public support inbox works before submitting.
* Get approval before sending a build to a store or testers. Google [does not offer managed publishing for a first release](https://support.google.com/googleplay/android-developer/answer/9859654), so hold the production submission until the owner is ready to go live. On Apple, select [Manually release this version](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/).
* Use the version and build number in the project for the first upload, provided they have never been uploaded before. Rebuild with signing enabled. An unsigned bundle or archive can verify packaging locally, but cannot be submitted as it stands.

## Before every release

1. Put the change in a pull request. GitHub runs every check, plays both apps on simulated phones, and only lets the change into `main` when all of it passes. To run the checks on your own computer first: `node tools/test.mjs` and `node tools/store-check.mjs`, and for the apps `node tools/android-check.mjs` and `node tools/iphone-check.mjs`.
2. For updates, raise the version. Android uses `versionCode` and `versionName` in `android/app/build.gradle`. iOS uses `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in `ios/project.yml`, then run `xcodegen` in `ios/`. Use a fresh build number for each upload.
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

1. Open `ios/SaltAndSolder.xcodeproj`. Under **Signing & Capabilities**, choose your team locally. Leave signing details out of commits.
2. Use the Salt & Solder record in [App Store Connect](https://appstoreconnect.apple.com) with bundle ID `com.salt.solder`. Keep this ID for future updates, including after an app transfer.
3. In Xcode, choose **Any iOS Device**, then **Product > Archive**, then **Distribute App**.
4. Fill in the listing and the questions from [store/app-store](../store/app-store/README.md). Set the release to manual before submitting for review.

### Checking backups before an iOS update

Use the [iCloud key-value storage entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.ubiquity-kvstore-identifier) for `com.salt.solder`. Check **Signing & Capabilities → iCloud → Key-value storage** with the release team and refresh the provisioning profile if needed. Keep signing information out of the repository. If the game changes owners, follow [Apple’s app transfer instructions](https://developer.apple.com/help/app-store-connect/transfer-an-app/overview-of-app-transfer/) and check the full key-value store identifier in the new profile before shipping.

The simulator verifies the Files picker. Before release, also test on two signed devices with the same test Apple Account and iCloud Drive enabled. Use a disposable shop. Check that automatic backup starts off, enable it, make a sale, background the app and give iCloud time to sync. Restore on the second device, confirm the date and coins, and test Undo. Check that Start over leaves the cloud copy intact. Also test exporting and restoring a file in iCloud Drive, then try playing offline.

## Making the pictures again

```bash
node tools/make-store.mjs
```

This plays the real game in Chrome and makes all 40 screenshots, Google's banner and the picture that links to the website show. To make fewer, name what you want (`phone`, `tablet`, `iphone`, `iphone-medium`, `ipad`, `banner`) or pick a scene (`--only=shop,crew`).

`node tools/make-store.mjs iphone iphone-medium ipad` makes eight pictures for each [App Store display size](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) we use. The large and medium iPhone sets are 1320 × 2868 and 1206 × 2622 respectively. The 13-inch iPad set is 2064 × 2752.

`node tools/make-store.mjs tablet` captures the game at 2560 × 1440 for both Google Play tablet sizes. Keep these pictures free of extra text and frames, as in [Google's large-screen guidance](https://support.google.com/googleplay/android-developer/answer/9866151). The `--frames` option skips tablets.

`node tools/shot.mjs "tools/icon.html?quiet" --script=tools/make-icons.mjs` draws every app icon again. It writes one 1024 × 1024 picture to both the iOS project and the App Store folder. Run `node tools/store-check.mjs` after making pictures to verify sizes and the matching icons.
