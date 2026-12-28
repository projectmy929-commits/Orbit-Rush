# Orbit Rush — Godot 4 Native Runner

This is a separate native Godot 4 project. It does not replace the existing Three.js/PWA game or the earlier native foundation in PR #23.

## Run in Godot

1. Install Godot 4.4.1 (the CI-tested version).
2. Open this folder's project.godot.
3. Press F6/F5 (or select Run Project).

## Current native gameplay

- Portrait 3D endless runner with three smoothly interpolated lanes.
- Keyboard and touchscreen swipe lane switching, jump, slide and landing.
- Acceleration curve, gravity, lane interpolation and slide collision capsule.
- Procedurally generated Indian-city-inspired road, sidewalks, shop/building facades, windows, trees and streetlights.
- Recycled road segments, jump/slide barriers, collectible coins and laterally moving traffic obstacles.
- Third-person camera, atmospheric distance fog, filmic tonemapping, emissive vehicle lamps and quality-scaled rain particles in the weather stage.
- Start, pause, resume, restart and game-over flows.
- Best distance, persistent wallet, one-time distance/coin missions and coin rewards.
- Low/medium/high render scale, shadow and rain-quality settings.
- Original generated sound effects/ambience with saved volume and mute control.
- Runner-selection interface with separate Arjun/Meera/Kabir color profiles.

## Game modes\n\n- **Endless Runner:** infinite three-lane city run with increasing speed, coins, missions and persistent best distance.\n- **Story Runner:** three mission chapters with separate objectives (distance + route tokens), chapter intros, rewards, retry and sequential unlocks saved in `user://orbit_rush_save.cfg`.\n- **Open World:** visible locked preview card marked COMING SOON; disabled and cannot launch.\n\nThe Story Runner reuses the validated player, camera, environment and obstacle systems while keeping its chapter objective/progression logic separate from Endless mode.\n\n## Controls

- Swipe left/right: change lane.
- Swipe up: jump.
- Swipe down: slide.
- Desktop: arrow keys and Space.

## Character asset integration

The player controller exposes an optional PackedScene slot for an imported, properly licensed rigged GLB and configurable run/jump/slide/land animation clip names. If no model is assigned, the procedural character remains active. No third-party GLB is bundled in this native project yet; therefore the selectable character profiles are procedural color variants, not three distinct rigged human models. Add the original asset licence and attribution alongside any future GLB before shipping it.

## Android debug export

The Android export preset is stored in export_presets.cfg and targets ARM64 in portrait mode. The GitHub Actions workflow downloads the matching Godot 4.4.1 export templates, configures the Android SDK/JDK, generates a temporary debug keystore, exports the native APK, verifies its signature/package metadata and uploads the artifact only when every build step succeeds.

Local export prerequisites:
- Godot 4.4.1 editor and matching Android export templates.
- OpenJDK 17.
- Android SDK Platform 34, Build Tools 34.0.0, Platform Tools, Command-line Tools, NDK 23.2.8568313 and CMake 3.10.2.4988404.
- Configure the Java SDK path and Android SDK path in Godot Editor Settings.

From the repository root, select the Android preset and export a debug APK from the Godot editor or with Godot's CLI. A debug keystore is required; do not commit private release-signing credentials. The CI-generated debug keystore is ephemeral and must not be used as a production signing identity.

## Test scope and limitations

Godot CI runs editor import/parser checks and headless gameplay smoke tests for scene load, start, lane switching, floor collision, jump, landing, slide, pause/resume, mission completion, rewards, persistence and collision/game-over. The Android workflow independently checks native APK export, signing and package metadata. A successful CI export does not prove physical-device installation, touchscreen feel, speaker behavior, FPS, thermal performance or memory stability; those still require Android hardware testing.

The current native art remains procedural and stylized rather than photorealistic. High-end real character assets, crowds/pedestrians, detailed traffic simulation, production music/recorded ambience and physical-device performance certification remain future work. The original web game remains in the repository and its separate browser QA workflow is retained.
