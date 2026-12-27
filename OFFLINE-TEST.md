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
- Any third-party GLB binary. No external GLB model is currently bundled; all model entities use procedural fallback models.

## Known scope

The game is a Three.js procedural 3D endless runner. Optional local GLB loading is supported through `models/manifest.json`. The manifest currently lists no GLB files, so models are intentionally not fetched from external hosts. Audio/music/ambience is generated at runtime through Web Audio and needs a first user gesture to unlock on mobile browsers.

## Recorded CI results

- Source commit with loading-retry recovery and QA assertion: `eeec4a820a536468bf251954859fcae89d9d9826`
- GitHub Actions `Lucknow Run QA`: run #5, `52169590694` — **completed / success**.
- JavaScript syntax checks: **success**.
- Repository, PWA and offline-integrity checks: **success**.
- GitHub Pages build and deployment: run #49, `52169588922` — **completed / success**. Jekyll build, artifact upload, and Deploy to GitHub Pages all completed successfully.

These are CI and Pages deployment pipeline results, not Android-device or browser gameplay results.
