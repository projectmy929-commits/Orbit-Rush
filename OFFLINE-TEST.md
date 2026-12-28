# Lucknow Run — current QA and offline checklist

## Automated test commands

Use Node 24:

- `npm run qa` — repository structure, gameplay-source assertions, controls, object pool, save data, GLB/animation files and bounded retry tests.
- `npm run qa:browser` — live Three.js gameplay in Playwright Chromium, character/rig loading, controls, collisions, power-ups, coins, boss flow, viewport/performance diagnostics, service-worker cache and offline reload.
- `npm run qa:cross-browser` — responsive HTML/CSS shell and PWA-manifest checks in Chromium, Firefox and WebKit at desktop, mobile portrait and mobile landscape sizes. This test stubs `game.js`; it does not claim cross-browser WebGL gameplay.

The browser test starts online, waits for the service worker to control the page, then emulates offline network conditions for a reload. This verifies the already-installed browser cache. It does not simulate a fresh install while offline.

## Current verified CI record

At the audit starting point, commit `a64e62c4f4e28e1f4875fd1ae554f4c48dca16e3` had a completed successful `Lucknow Run QA` workflow (run #281) and a completed successful GitHub Pages build/deploy (run #268). Those are the baseline results. Check the Actions run attached to the new audit-branch commit for results after the pool changes.

## Offline/PWA manual checklist

1. Open the HTTPS GitHub Pages site while online and wait for the loading screen to finish.
2. Confirm the service worker is active and the game shell, eight character GLBs, both shared animation GLBs, Meshopt decoder and licence/credit files are cached.
3. Install/add the app to the home screen while online.
4. Close the browser/app, enable airplane mode, and relaunch from the installed icon.
5. Confirm the menu, one run, character models and story intro load without a network connection.
6. Restore connectivity, reload, and confirm the active service worker upgrades its cache without leaving a blank screen.

## Device and release limitations

- CI Chromium uses SwiftShader software rendering. FPS from CI is not physical Android, iOS or desktop GPU performance.
- The cross-browser suite validates the responsive shell; Firefox did not expose a WebGL context in its CI runner, and the full 3D game is not asserted in Firefox or WebKit.
- Fresh-install/offline relaunch, Add to Home Screen UI, speaker output/audio focus, thermal behaviour, touch latency and a long-session memory soak are manual-device checks.
- The automated model suite validates GLB structure, rigs and animation bindings; visual fidelity and sustained animation quality still require human review on target devices.

Record the device model, OS/browser version, graphics preset, viewport, average FPS/frame time, and test duration when adding physical-device results. Do not replace these manual checks with software-renderer estimates.
