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

The Rocketbox source avatars are generic adult human avatars, not specifically Indian facial scans. Runtime clothing overlays add the requested streetwear, kurta and jacket silhouettes; they do not alter the source facial identity or create custom Indian facial sculpts. Arjun uses a casual Rocketbox adult male, Meera uses a Rocketbox female adult model, and Bhura Bhai uses a Security_Male_01 base avatar with a rig-attached black long-kurta and black-trouser overlay. These clothing overlays do not alter the original facial identity; there is no claim of a custom Indian face sculpt.

## Licence and provenance

The original Microsoft Rocketbox human models and animations are MIT licensed. Keep LICENSE-ROCKETBOX.md with the assets. The Three.js conversion and loader source are separately MIT licensed; see LICENSE-ROCKETBOX-THREEJS.md and CREDITS-ROCKETBOX.md.


## Runtime character assignments

- Arjun: `arjun.glb` — casual-man.
- Meera: `meera.glb` — casual-woman.
- Kabir: `kabir.glb` — business-man.
- Three goons and Bhura Bhai use their own distinct Rocketbox GLBs, individual body-material tints and scale variants. Their separate rig-attached street clothing overlays are enabled; Bhura Bhai receives a black long-kurta silhouette and a broader body scale.
- The game uses a dedicated five-keyframe bone-driven run loop. Jump, slide and stumble are also bone-driven procedural clips.
- Additional 3D asset attribution: **vinish.dev**, CC BY 4.0. See the About / Credits panel and `ASSET-CREDITS.md`.
