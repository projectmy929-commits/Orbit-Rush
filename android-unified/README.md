# ORBIT RUSH — Unified Android host

This module is the proposed single-package Android host for both existing editions.

- One launcher activity and package ID: `com.orbitrush.unified`.
- Native edition: Godot 4.4.1 embedded with the official Godot Android library and a project AAR.
- Web edition: bundled local web assets served through AndroidX WebViewAssetLoader (no remote game URL).
- Separate native and web save namespaces are retained; launcher preference is isolated under `orbit_launcher`.

## Build pipeline

The CI workflow preprocesses the Godot GLB assets, exports the Godot project as an AAR, stages the repository's web game assets into `app/src/main/assets/www`, then builds one APK with Gradle.

The Godot export preset is named **Android AAR**. The AAR is generated under `godot/exportedAARs` and consumed by the Android host.

## Important verification notes

This host is an integration candidate, not a certified release. A green Gradle build does not replace on-device validation of Godot fragment lifecycle, Android back handling, WebView service-worker/offline behavior, audio focus, orientation and save migration. Do not publish as release until those device checks pass.
