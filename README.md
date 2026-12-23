# MLBBHub Companion (`v2.0.0`)

Built on the exact **WRF v4.7.0 / HOKFIRE v2.6.6** flagship Android architecture — 144Hz hardware acceleration, native 3-mode Floating Overlay HUD (`ORB / BAR / DRAFT`), Quick Settings Tile, Hot-OTA Engine, and all **8 MLBBHub Hero Tabs** across all 134 Heroes.

## How it updates itself

- `.github/workflows/` runs every day at 04:00 UTC, reads MLBBHub, checks the result and commits `master_mlbb.json`. If pages are missing or a section disappears, the run fails and phones keep the last good data.
- Phones download that file, and a newer `mlbb_companion.html` when its `OTA_ENGINE_VER` is higher, when the app is opened or returned to (at most every 12 hours, retried after 30 minutes if it fails).
- `scripts/matchup_model.py` estimates the hero pairs MLBBHub has no measured data for. Its accuracy on pairs it was not trained on is stored in `meta.matchupModel`.

## Changing the engine

Raise `OTA_ENGINE_VER` on line 2 of `mlbb_companion.html`, or phones will ignore the change. A `MLBBHub-Android-*.zip` in the repository root is only unpacked if its `OTA_ENGINE_VER` is higher than the one here. Its signing key and `app/build.gradle.kts` are always skipped.

The page's CSS is compiled into the file. After using a Tailwind class that is not there yet, run `npm install` once and then `npm run css`. Colours are in `tailwind.config.js`.

Tests: `python3 -m unittest discover -s tests` and `node --test tests/*.test.js`.

## Getting the APK

Install it from the [Releases page](https://github.com/SirrAli/MLBBHubCompanion/releases). Signing and publishing are explained in [RELEASING.md](RELEASING.md).
