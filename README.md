# SnB Loadouts (S&B Shipbuilder)

Unofficial fan tool for *Skull & Bones*: pick a ship, equip weapons, armor and
furniture, and see estimated sustained DPS and broadside alpha. Includes an
auto-build optimizer, the Y3S2 seasonal mastery tree, saved loadouts, share
codes, and an optional "First Mate" AI helper. Packaged as an Android app with
Capacitor; the web app itself is plain HTML, CSS and JavaScript (no build step).

## Layout

| Path | What it is |
| --- | --- |
| `www/index.html`, `www/styles.css` | App shell and styles |
| `www/js/data.js` | Loads `www/data/*.json`, name lookups and aliases |
| `www/js/calculator.js` | DPS / survivability engine |
| `www/js/optimizer.js`, `archetypes.js` | Auto-build search and archetype tags |
| `www/js/tree.js` | Seasonal mastery tree (SVG, pinch/pan) |
| `www/js/app.js` | UI controller (tabs, slots, modals, saved loadouts, share codes) |
| `www/js/ai*.js`, `first-mate-ui.js` | First Mate chat (Worker or personal key) |
| `scripts/check.js` | Offline sanity checks (`npm run check`) |
| `scripts/make-public.js` | Builds the public flavor (strips `ADMIN:` spans) |

## Develop

```bash
npm run serve   # http://localhost:8080 (static server for www/)
npm run check   # syntax, JSON, ADMIN markers, element ids, secrets
```

## Build the APK

GitHub Actions (`.github/workflows/build-apk.yml`) runs the checks, then builds
two debug APKs on every push to `main`: the admin build and the public build
(`node scripts/make-public.js` removes every `ADMIN:BEGIN` ... `ADMIN:END` span
and uses the id `com.luke.snbloadouts.buddy`). Pull requests run the checks only.

Local build: `npm ci && npx cap add android && npx cap sync android && cd android && ./gradlew assembleDebug`

## Rules worth knowing

- Keep `ADMIN:BEGIN/END` markers balanced and never put the admin secret or any
  API key in the source; `npm run check` fails on both problems.
- DPS numbers are estimates: armor mitigation and stacking rules are
  unpublished, so use Compare for relative rankings.
- Game data lives in `www/data/*.json`; item lookups go through the `DB` helpers
  so aliases keep working.
