# MLBBHub Companion (`v2.0.0`)

Built on the exact **WRF v4.7.0 / HOKFIRE v2.6.6** flagship Android architecture — 144Hz hardware acceleration, native 3-mode Floating Overlay HUD (`ORB / BAR / DRAFT`), Quick Settings Tile, Hot-OTA Engine, and all **8 MLBBHub Hero Tabs** across all 134 Heroes.

## How it updates itself

- `.github/workflows/` runs every day at 04:00 UTC, reads MLBBHub, checks the result and commits `master_mlbb.json`. If pages are missing or a section disappears, the run fails and phones keep the last good data.
- Phones download that file, and a newer `mlbb_companion.html` when its `OTA_ENGINE_VER` is higher, when the app is opened or returned to (at most every 12 hours, retried after 30 minutes if it fails).
- `scripts/matchup_model.py` estimates the hero pairs MLBBHub has no measured data for. Its accuracy on pairs it was not trained on is stored in `meta.matchupModel`.

- The same daily run adds new pro games from the MPL pages of MLBBHub to `data/mpl_games.json` and puts what the pros buy into the database.

## Changing the app's page

Phones download one file, `app/src/main/assets/mlbb_companion.html`. Do not edit it: it is built from the small files in `web/`.

- `web/page.html` is the frame. Each `@include` line pulls in one file.
- `web/engine/` picks counters and builds. It never touches the page, so the tests load it alone.
- `web/ui/` draws the tabs and talks to Android.
- `web/styles/` holds the CSS. Tailwind classes are compiled into `web/page.html`; colours are in `tailwind.config.js`.

After a change:

1. Raise `OTA_ENGINE_VER` on line 2 of `web/page.html`, or phones will ignore the change.
2. Run `npm run page`. After using a Tailwind class that is not there yet, run `npm install` once and then `npm run build`.
3. Run `python3 -m unittest discover -s tests` and `node --test tests/*.test.js`. They fail if the built page is out of date or the engine gets less accurate.
4. Commit `web/` together with the built page.

[eval/README.md](eval/README.md) shows how good the picks and builds are on real games, and how to measure a change.

A `MLBBHub-Android-*.zip` in the repository root is only unpacked if its `OTA_ENGINE_VER` is higher than the one here. It would replace the built page but not `web/`, so make changes in `web/` instead. Its signing key and `app/build.gradle.kts` are always skipped.

## The floating window

Its code is in `overlay/` and is shared with the Wild Rift app. Change it there, not here: [overlay/README.md](overlay/README.md).

## Hero and skin pictures

The APK holds the largest published picture of every hero and skin (1640 x 1020 or 1780 x 1000, about 280 MB together) in `icons/art/`, byte for byte as published. They are downloaded when the APK is built and are not in the repository. Each file is named after its address, so a new hero or skin, or one whose art changed later, is not found in the APK and loads online until the next APK. `web/ui/art-focus.js` says which part of the art to keep in view on narrow screens.

## Getting the APK

Install it from the [Releases page](https://github.com/SirrAli/MLBBHubCompanion/releases). Signing and publishing are explained in [RELEASING.md](RELEASING.md).
