# Orbit Rush — Godot 4 Native Runner

Orbit Rush contains two separate playable editions: this Godot 4 native project and the Three.js Lucknow Run web/PWA edition. They have separate runtime code, campaign logic, saves and release workflows.

## Godot version and character asset preparation

The native project is tested with Godot 4.4.1. The source character and animation GLBs live in the repository-level `models/` folder. They use Meshopt compression and quantized attributes that Godot 4.4.1 does not import directly. Before opening/running this project locally, generate Godot-compatible runtime copies:

1. Install Node.js 22 and Godot 4.4.1.
2. From the repository root, install the same glTF preprocessing dependencies used by CI:
   ```sh
   npm install --no-save --no-package-lock @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@0.22.0
   node godot/tools/prepare_character_assets.mjs
   ```
3. Open `godot/project.godot` in Godot 4.4.1 and allow the editor to import the generated `godot/models/runtime/` GLBs.

The runtime copies are generated build inputs and are not committed. Repeat preprocessing after changing any source character or animation GLB. Source model credits and licences are documented in `models/README.md`, `models/CREDITS-ROCKETBOX.md` and the model licence files.

## Current native gameplay

- Portrait 3D runner with three smoothly interpolated lanes, swipe/keyboard movement, jump, slide and landing.
- Accelerating run speed, gravity, slide collision capsule, collectible coins, jump/slide obstacles and laterally moving traffic obstacles.
- Procedural Indian-city-inspired road, sidewalks, facades, windows, trees and streetlights; recycled road segments and batched city details.
- Third-person camera, distance fog, filmic tonemapping, emissive vehicle lamps, rain and Low/Medium/High quality settings.
- Start, pause, resume, restart and game-over flows.
- Best distance, persistent wallet, one-time Endless distance/coin missions and coin rewards.
- Rigged Rocketbox humanoid character integration with Skeleton3D, AnimationTree, shared animation packs, procedural gameplay states and spring-driven garment secondary motion. The native importer currently does not expose source GLB facial morph targets as Mesh blend shapes; jaw/eye bones are retained and reported, but native facial blend-shape animation is not claimed.
- Original generated sound effects and Hindi TTS reactions, with saved volume and mute settings. Native TTS selects an installed Hindi (`hi`) voice; when no Hindi voice is installed, spoken lines are skipped and sound effects remain available. Actual voice quality and pronunciation depend on the Android device's installed TTS engine.

## Native game modes

- **Endless Runner:** infinite three-lane city run with increasing speed, coins, one-time distance and coin missions, persistent best distance and wallet.
- **Story Runner:** five sequential chapters. Each chapter has separate distance and route-token objectives, an introduction, retry/failure flow, a pending reward claim and persistent chapter unlocks in `user://orbit_rush_save.cfg`. Rewards include coins, XP, unlockable cosmetic skins and abilities.
- **Open World:** a visible locked preview card marked **COMING SOON**. It is disabled and cannot launch; it is not an implemented playable mode.

The native Story Runner reuses the player, camera, environment and obstacle systems while keeping chapter objectives and progression isolated from Endless missions.

## Controls

- Swipe left/right: change lane.
- Swipe up: jump.
- Swipe down: slide.
- Desktop: arrow keys and Space.

## Android debug export

The Android export preset targets ARM64 in portrait mode. CI uses Godot 4.4.1 export templates, Java 17, Android SDK Platform 34, Build Tools 34.0.0, NDK 23.2.8568313 and CMake 3.10.2.4988404. The project enables ETC2/ASTC texture import for Android compatibility. The workflow creates a temporary debug keystore, exports the native APK, verifies its signature and package ID, then uploads the artifact only if verification passes.

A CI debug keystore is ephemeral and is not a production signing identity. Do not commit private release-signing credentials.

## Tests and limitations

The native smoke workflow checks editor import and script parsing, rig hierarchy and animation state, cloth quality, generated environment materials, Endless run start, movement, jump/landing, slide, pause/resume, coin/missions, game-over and Story reward progression. CI APK export is not a substitute for physical-device installation and play testing.

The native art and environments remain stylized procedural game art rather than photorealistic assets. Full-body physical cloth, production foot IK, native facial morph animation, crowds, production recorded music and physical-device FPS/thermal/memory certification are not claimed as complete. The native project and web/PWA project must be tested separately.
