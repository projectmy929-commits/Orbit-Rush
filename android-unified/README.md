# ORBIT RUSH — Unified Android host

This module is the proposed single-package Android host for both existing editions.

- One launcher activity and package ID: `com.orbitrush.unified`.
- Native edition: Godot 4.8 stable embedded with the official Godot Android library and a project AAR.
- Web edition: bundled local web assets served through AndroidX WebViewAssetLoader (no remote game URL).
- Separate native and web save namespaces are retained; launcher preference is isolated under `orbit_launcher`.

## Build pipeline

The CI workflow installs Godot 4.8 stable and its matching Android Gradle template, exports the Godot project as a release AAR, stages the repository's web game assets into `app/src/main/assets/www`, then builds one APK with Gradle.

The Godot export preset is named **Android AAR** and uses Gradle Build with Export Format set to Export AAR. The project AAR is generated under `godot/exportedAARs` and consumed by the Android host; plugin AAR dependencies are loaded from the adjacent `aar_deps` folder.

## Important verification notes

This host is an integration candidate, not a certified release. A green Gradle build does not replace on-device validation of Godot fragment lifecycle, Android back handling, WebView offline behavior, audio focus, orientation and save migration. Do not publish as release until those device checks pass.
