# Lucknow Run — Asset Credits & Licence Register

## Realistic rigged Rocketbox human models

Eight genuine human GLB v2 models from the Microsoft Rocketbox Avatar Library are bundled at the low/mobile LOD. These are adult human character meshes with detailed face/hair/clothing materials and a full Biped skeleton, not the former blocky fantasy sample models.

- Original creator: **Microsoft**
- Original repository: https://github.com/microsoft/Microsoft-Rocketbox
- Source conversion: https://github.com/ch-bas/rocketbox-threejs
- Conversion release: `v0.1.0`
- Licence: **MIT**, Copyright (c) 2020 Microsoft
- Original Microsoft licence: `models/LICENSE-ROCKETBOX.md`
- Converter/loader MIT licence: `models/LICENSE-ROCKETBOX-THREEJS.md`
- Converter credits and research citation: `models/CREDITS-ROCKETBOX.md`
- Mobile GLB compression: Meshopt geometry and WebP textures; local decoder `meshopt_decoder.module.js`.
- Meshoptimizer decoder license: MIT; full notice is preserved in `MESHOPT-LICENSE.txt` (Copyright (c) 2016–2024 Arseny Kapoulkine).

| Local file | Microsoft Rocketbox source | Game role | Size | Rig |
|---|---|---|---:|---:|
| `models/arjun.glb` | `Male_Adult_01` | Arjun / player | 553,100 bytes | 80 joints |
| `models/meera.glb` | `Female_Adult_01` | Meera | 577,888 bytes | 80 joints |
| `models/kabir.glb` | `Male_Adult_02` | Kabir | 488,212 bytes | 80 joints |
| `models/goon-1.glb` | `Male_Adult_04` | Goon 1 | 551,536 bytes | 80 joints |
| `models/goon-2.glb` | `Male_Adult_07` | Goon 2 | 465,012 bytes | 80 joints |
| `models/goon-3.glb` | `Male_Adult_11` | Goon 3 | 392,280 bytes | 80 joints |
| `models/bike-rider.glb` | `Delivery_Male_01` | Bike rider | 462,252 bytes | 80 joints |
| `models/boss-bhura.glb` | `Security_Male_01` | Bhura Bhai | 500,756 bytes | 80 joints |

Each character includes two skins/meshes, two or three PBR materials and embedded body/head/opacity textures. The local model manifest records each model's source identity, file size, skin, mesh, material, image, joint and compression metadata.

## Shared animation packs

- `models/animations/rocketbox-anims-male.glb`: 1,532,664 bytes, 25 clips.
- `models/animations/rocketbox-anims-female.glb`: 1,379,516 bytes, 25 clips.
- Native shared clips: idle, idle_breathe, idle_look_around, yawn, walk, stroll, walk_start, walk_stop, turn_left_90, turn_right_90, sit_down_chair, sit_chair_idle, stand_up_chair, sit_down_table, sit_table_idle, stand_up_table, talk, listen, wave, phone_talk, phone_text, drink, newspaper, knock_door and work_table.
- Game mappings: native `idle`, `walk` (used as an accelerated run gait), and native left/right turns; procedural jump, slide, stumble, fall, catch and recovery.

The source pack contains 25 native clips per gender, including idle, walk and turn clips. The runtime maps native `walk` to the `run` state at 1.32× and removes horizontal pelvis root travel to keep the player in place on the runner track. Jump, slide, stumble, fall, catch, recovery and victory are procedural bone animations; they are not described as motion-captured clips.

## Outfit and likeness limitations

The eight source GLBs are distinct adult human avatars, each with an 80-joint Biped skeleton, two skinned meshes, PBR materials and embedded WebP textures. Runtime garment overlays now add the requested hero and enemy wardrobe details: Arjun's black shirt, washed jeans, white sneakers and backpack; Meera's kurta, denim jeans and sneakers; Kabir's jacket, cargo trousers and sneakers; individual goon outfits; and Bhura Bhai's black long kurta with a larger body scale. These are rig-attached procedural garments rather than photogrammetry or exact likenesses. No global tint is applied to the head/face materials.

## Previous sample pack

The earlier eight CC0 low-poly fantasy models have been replaced in the runtime manifest and are no longer the character files referenced by the game. Their former licence register is not the licence for the Rocketbox models.

## Original game content

- City façades, landmarks, traffic props, coins, obstacle geometry, puddles and particles: generated in game source.
- Music, crowd/market/traffic/rain ambience, horns and sound effects: synthesized at runtime with the Web Audio API.
- Road and wall textures: generated procedurally.

## Three.js runtime

- Three.js core r170: https://github.com/mrdoob/three.js
- GLTFLoader.js, BufferGeometryUtils.js and SkeletonUtils.js: vendored from official Three.js r170 examples.
- Licence: MIT. The licence text is included in `THREE-LICENSE.txt`.


## Additional 3D asset attribution

- Creator/source: **vinish.dev** — https://vinish.dev
- Licence: **Creative Commons Attribution 4.0 International (CC BY 4.0)** — https://creativecommons.org/licenses/by/4.0/
- Attribution is also displayed in the in-game **About / Credits** panel.
