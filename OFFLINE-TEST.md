# Lucknow Run — Step 4 Part 5 QA & Offline Report

## Automated repository checks

The GitHub Actions workflow `Lucknow Run QA` runs on pushes to `main`, pull requests, and manual dispatch. It performs JavaScript syntax checks and repository integrity assertions for the local imports, UI controls, model manifest, PWA manifest and service-worker cache list.

Status at commit time:
- Source structure and required IDs: checked by the automated QA script.
- JavaScript parsing: checked by `node --check` in the Actions workflow.
- PWA manifest JSON: parsed by the QA script.
- Model manifest JSON and safe model names: parsed by the QA script.
- Service-worker required-file list: checked by the QA script.

The results of the latest GitHub Actions run must be read from the Actions tab for the pushed commit; this document does not claim a run passed before GitHub reports it.

## Not tested in this repository session

- Fresh install on Android Chrome / Samsung device.
- Real device audio playback, audio focus, volume slider and mute behaviour.
- Actual offline reload after first online install, airplane-mode launch and cache update lifecycle.
- Live GitHub Pages rendering and Add to Home Screen prompt.
- Gameplay balance, touch latency, GPU frame rate, thermal/memory pressure and long-session leak testing.
- Samsung Galaxy M15 physical testing, Android offline reload and long-session GPU profiling are not performed by CI.
- The eight bundled GLBs are structurally validated by Node tests; this is not a visual or in-browser animation playthrough.

## Known scope

The game is a Three.js procedural 3D endless runner. Optional local GLB loading is supported through `models/manifest.json`. The manifest lists eight local CC0 GLBs. The service worker fetches and caches those models from the same origin during installation; the loader uses GET so cached responses remain available offline. Audio/music/ambience is generated at runtime through Web Audio and needs a first user gesture to unlock on mobile browsers.

## Recorded CI results

- Source commit with loading-retry recovery and QA assertion: `eeec4a820a536468bf251954859fcae89d9d9826`
- GitHub Actions `Lucknow Run QA`: run #5, `52169590694` — **completed / success**.
- JavaScript syntax checks: **success**.
- Repository, PWA and offline-integrity checks: **success**.
- GitHub Pages build and deployment: run #49, `52169588922` — **completed / success**. Jekyll build, artifact upload, and Deploy to GitHub Pages all completed successfully.

These are CI and Pages deployment pipeline results, not Android-device or browser gameplay results.

## Current model verification scope

- Automated file checks: GLB v2 header and declared length, one skin, 22 joints, one skinned mesh, two embedded image references, and ten named clips per model.
- Animation mapping: run/jump source clips; fall for stumble; death for catch. The source pack does not contain a slide clip, so slide is a procedural crouch overlay. Browser verification of all eight animation poses is still required.
- The source meshes are stylized fantasy/blocky models and do not match the specific Lucknow outfits exactly. Do not describe them as photorealistic or wardrobe-matched.
- Offline PWA validation still requires one manual online install followed by airplane-mode reload; the automated repository test checks cache registration/source, not physical offline operation.
