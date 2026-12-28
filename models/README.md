# Realistic Rigged Human Characters

Eight genuine Microsoft Rocketbox humanoid GLB v2 models are bundled at the low mobile LOD. Each file is checked for a humanoid skin, 50+ joints, PBR materials, embedded textures and Meshopt compression.

| Local file | Source avatar | Role | Joints | File size |
|---|---|---|---:|---:|
| models/arjun.glb | Male_Adult_01 | Main player | 80 | 540 KB |
| models/meera.glb | Female_Adult_01 | Story character | 80 | 564 KB |
| models/kabir.glb | Male_Adult_02 | Story character | 80 | 477 KB |
| models/goon-1.glb | Male_Adult_04 | Chaser | 80 | 539 KB |
| models/goon-2.glb | Male_Adult_07 | Chaser | 80 | 454 KB |
| models/goon-3.glb | Male_Adult_11 | Chaser | 80 | 383 KB |
| models/bike-rider.glb | Delivery_Male_01 | Bike rider | 80 | 451 KB |
| models/boss-bhura.glb | Security_Male_01 | Final boss | 80 | 489 KB |

## Playable player character — Arjun

The game now uses the same Arjun player identity in all three power modes (RUSH, SHIELD and MAGNET). The original `models/arjun.glb` remains the licensed Microsoft Rocketbox base avatar with its 80-joint humanoid rig. The requested streetwear is added at runtime by `character-outfits.js` as separate bone-attached Three.js geometry: oversized black cotton T-shirt, white skull back print, loose light-blue washed denim, white chunky trainers, silver chain and black wristwatch.

The garments and accessory meshes follow the existing arm, spine, leg, foot, neck and forearm bones. Fabric/print maps are procedural 512×512 canvas textures. This is not a separately authored or exported clothing GLB, 4K scanned PBR texture set, custom face sculpt, or custom hair-card model; the source avatar's face and hair remain the Rocketbox base. No cartoon player fallback is used if the required Arjun GLB fails to load.

## Shared animation sets

- male: models/animations/rocketbox-anims-male.glb — 25 clips (idle, idle_breathe, idle_look_around, yawn, walk, stroll, walk_start, walk_stop, turn_left_90, turn_right_90, sit_down_chair, sit_chair_idle, stand_up_chair, sit_down_table, sit_table_idle, stand_up_table, talk, listen, wave, phone_talk, phone_text, drink, newspaper, knock_door, work_table).
- female: models/animations/rocketbox-anims-female.glb — 25 clips (idle, idle_breathe, idle_look_around, yawn, walk, stroll, walk_start, walk_stop, turn_left_90, turn_right_90, sit_down_chair, sit_chair_idle, stand_up_chair, sit_down_table, sit_table_idle, stand_up_table, talk, listen, wave, phone_talk, phone_text, drink, newspaper, knock_door, work_table).

The original models do not exactly reproduce the uploaded reference photograph or the custom Arjun/Meera/Kabir outfits. Arjun uses a casual Rocketbox adult male, Meera uses a Rocketbox female adult model, and Bhura Bhai uses a dark-uniform Security model rather than a custom black kurta. These differences are explicit; there is no claim of exact outfit matching.

## Licence and provenance

The original Microsoft Rocketbox human models and animations are MIT licensed. Keep LICENSE-ROCKETBOX.md with the assets. The Three.js conversion and loader source are separately MIT licensed; see LICENSE-ROCKETBOX-THREEJS.md and CREDITS-ROCKETBOX.md.


## Runtime character assignments

- Arjun: `arjun.glb` — casual-man.
- Meera: `meera.glb` — casual-woman.
- Kabir: `kabir.glb` — business-man.
- Goon 1: `goon-1.glb`; Goon 2: `goon-2.glb`; Goon 3: `goon-3.glb`. Each uses its own face/identity, material tint and scale.
- Bhura Bhai: `boss-bhura.glb`, a dedicated adult male asset with a larger scale and black long-kurta garment overlay. The runtime does not reuse `arjun.glb` for goons or boss.
- Bike pursuer: `bike-rider.glb` with its own clothing overlay.
- All eight models are required runtime assets. If a declared character GLB is missing or fails rig validation, the loading screen reports the exact path and does not silently replace the character with a procedural human.
- Native `idle`, `walk` and left/right turn clips are used from the shared male/female animation packs. Native `walk` is mapped to the `run` state at 1.32× speed. Jump, slide, stumble, fall, catch, recovery and victory are bone-driven procedural clips.
- Additional 3D asset attribution: **vinish.dev**, CC BY 4.0. See the About / Credits panel and `ASSET-CREDITS.md`.
