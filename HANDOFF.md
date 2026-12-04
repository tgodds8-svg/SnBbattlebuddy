# Handoff: audit and refine (SnBbattlebuddy + luna)

Branches (nothing is on `main`; a push to `main` triggers the APK builds):
- `tgodds8-svg/snbbattlebuddy` -> `claude/refine-snb` (this repo)
- `tgodds8-svg/luna` (private) -> `claude/refine-luna`

## SnBbattlebuddy: done on `claude/refine-snb`
- CSS polish layer appended to `www/styles.css` (header two rows, readable deck slots,
  `[hidden]` fix, styles for classes the markup used but never defined, rarity colours
  fixed (`rarity-*` vs `r-*`), `.snb-svg` sizing, focus-visible, reduced motion, toasts).
- `index.html`: button types, tab/dialog ARIA, noscript, meta description, inline styles removed.
- `app.js`: modal manager (Escape, scroll lock, focus restore), toasts instead of alert/prompt,
  share/import via dialog with validation (unknown ship rejected), dead Export button wired,
  safe base64 (TextEncoder; SNB1: format unchanged), debounced searches, optimizer busy state,
  explicit data-load error screen, localStorage failure handling.
- `tree.js`: delegated click handler, zoom only updates viewBox, escaping, counter text.
- Tooling: `npm run check` (scripts/check.js), lockfile + `npm ci`, CI check job, permissions,
  concurrency, timeouts, retention, `.gitignore`, README.
- Verified in headless Chromium at 390x844: 32 functional checks pass on both the admin and
  public (`make-public.js`) flavors, 0 page errors. NOT tested on a real device or built as an APK.

## SnBbattlebuddy: still to do
- Open a PR for `claude/refine-snb`, let CI run the check job, then merge to `main` to build APKs.
- Mastery tree legibility: nodes are tiny/dim on phones and the map opens off-center
  (`#tree-svg` min-width 620 inside a scroll box). Consider centering the scroll and a larger
  default zoom. Not changed yet.
- Not yet reviewed in depth: `optimizer.js` (454 lines), `ai.js` (922), `ai-context.js`,
  `ai-fallback.js`, `archetypes.js`, `calculator.js` logic (only skimmed). Look for
  perf (optimizer search size), unescaped HTML, and error handling.
- `first-mate-ui.js`: add `aria-live` handling and focus trap if desired; keep every
  `ADMIN:BEGIN/END` span balanced (`npm run check` verifies).
- Possible: replace remaining emoji icons with SVG; add a Playwright smoke test to the repo.
- No CSP added (Capacitor injects its bridge; untested).

## luna: done on `claude/refine-luna` (hybrid-v1 only)
- Shell redesign + `main.js` split into `web/js/*` modules, three + three-vrm vendored in
  `web/vendor` (offline), `npm run check` (25 checks), bug fixes (joy->happy fallback, blink
  freeze, double model download, pointer capture, fetch timeouts, send guard).
- Rules kept: no API key stored or baked in, VRM 1.0 only, adults only (18+), do not touch
  `assets/luna_head.glb` or `reference/`, never hand-edit `vrm-maker-module/bundled/`.

## luna: still to do
- Polish `vrm-maker-module/` (UI tokens, accessible tabs), then rebuild with
  `python3 vrm-maker-module/bundled/build-bundled.py`.
- `luna-entry/index.html`: modernize, fix stale-bundle text.
- `.github/workflows/build-apk.yml`: add `npm run check`, concurrency, permissions, caching;
  KEEP the `setMixedContentMode(ALWAYS_ALLOW)` patch.
- Update README / hybrid-v1/README.md / INVENTORY (vendoring, `npm run check`).
- After the new APK builds, uninstall the old install first.
