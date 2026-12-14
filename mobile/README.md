# Street Hustle Gang mobile app (Android + iOS)

The game lives in `../site` (the website). This folder wraps it with [Capacitor](https://capacitorjs.com) so the same game ships as an Android app and an iOS app. You never edit the game here: change `../site`, then rebuild.

## How it works

`npm run build` copies `../site` into `www/` and makes the app-only tweaks listed at the top of `scripts/build-www.mjs`:

- three.js is bundled with the app, so it doesn't depend on a CDN.
- There's no service worker, "Get the app" button, Netlify RUM script or web ad pixels.
- The Cash Shop is hidden, because Apple and Google require their own billing for in-game currency. Build with `APP_SHOP=1` to show it.
- Privacy and Terms links open the live site.

## Build

You need Node 24 or newer.

```bash
cd mobile
npm ci
npm run sync        # build www/ and copy it into android/ and ios/
npm run android     # opens Android Studio (Run ▶ to a phone or emulator)
npm run ios         # opens Xcode (Mac only)
```

GitHub Actions (`.github/workflows/mobile-app.yml`) builds a test APK on every push. Download it from the run's **Artifacts** section and install it on an Android phone. The workflow also checks that the iOS app compiles.

## Icons and splash screen

The source images are in `assets/` (`icon-only.png`, `icon-foreground.png`, `icon-background.png`, `splash.png`). Replace them, then run `npm run assets`.

## App IDs

- Android package and iOS bundle ID: `com.streethustlegang.app`. This can't change after the first store upload.
