# Lucknow Run — Asset Credits & Licence Register

## Assets actually bundled

### Original game content
- Procedural character shapes, street façades, traffic props, landmarks, coins, obstacles, and particles: generated in the game source for Lucknow Run; no third-party mesh files are currently bundled.
- Music, crowd/market/traffic/rain ambience, horns, footsteps and gameplay sound effects: synthesized at runtime with the Web Audio API; no third-party recordings or music files are bundled.
- Road and wall texture canvases: generated at runtime by the game source.

### Three.js runtime and loader code
- Three.js core r170: https://github.com/mrdoob/three.js
- GLTFLoader.js, BufferGeometryUtils.js, SkeletonUtils.js: vendored from the official Three.js r170 examples source.
- Licence: MIT. The licence text is included in `THREE-LICENSE.txt`. Keep this notice and licence with the distribution.

## Verified free model candidates (NOT bundled yet)

These are possible additions only. They have not been downloaded into `models/` and must not be described as active in-game models.

| Suggested file | Exact source page | Creator / licence | Attribution | Commercial use / redistribution |
| --- | --- | --- | --- | --- |
| `street_lamp_01.glb` (optional scenery prop; convert/download GLTF as GLB if desired) | https://polyhaven.com/a/street_lamp_01 | Josh Dean / CC0 | Not required; appreciated | Commercial use and redistribution allowed under Poly Haven's CC0 terms |
| `car.glb` (covered parked-car scenery only, not a moving traffic vehicle) | https://polyhaven.com/a/covered_car | MP / CC0 | Not required; appreciated | Commercial use and redistribution allowed under Poly Haven's CC0 terms |
| `cow.glb` | https://sketchfab.com/3d-models/realistic-holstein-cow-game-ready-asset-0bd2f1c0c79a4b5b9d36e67f0f700c5e | 3Dima / CC Attribution (CC BY 4.0) | Required: credit 3Dima, link the model page and CC BY 4.0; note any changes | Commercial use allowed; redistribution/adaptation allowed under CC BY 4.0 with attribution and licence notice |

Poly Haven states that its assets are CC0, usable commercially, need no attribution, and may be redistributed. The individual Street Lamp 01 and Covered Car pages list GLTF downloads and CC0. The Sketchfab cow page lists embedded-texture GLB and CC Attribution. Re-check the exact download page and licence at the time of download.

## Character model files still required (NOT bundled)

The following requested realistic, rigged human models are not yet available in this repository: arjun.glb, meera.glb, kabir.glb, goon-1.glb, goon-2.glb, goon-3.glb, boss-bhura.glb, and bike-rider.glb. No model is marked as available in models/manifest.json. Existing gameplay uses stylized procedural fallback geometry until genuine licensed models are added. Do not treat the fallback as final character art.

## Required local filenames

Put only reviewed, licensed files in `models/`:

- `hero.glb`
- `goon.glb`
- `bike.glb`
- `auto.glb`
- `car.glb`
- `cow.glb`
- `pedestrian.glb`
- `boss.glb`

The current `models/manifest.json` intentionally has an empty `available` array. Add a model basename only after the matching GLB exists in this folder and the corresponding licence/attribution is recorded above. For a CC BY model, add the full creator, source URL, licence URL, and change notice in this file. Do not copy models from pages that show a non-commercial, no-derivatives, unclear, or unavailable licence.

## Current model status

**No third-party GLB binaries have been committed.** All eight entities currently use the original procedural fallbacks. The optional loader is local/offline and can load GLBs added later; absent files do not stop the game.

## Additional character model research (NOT bundled)

- Vinish.Dev, **Free Rigged People**: https://vinish.dev/free-3d-models/people
- Listed pack: eight human GLBs (Casual Man/Woman, Business Man/Woman, Construction Worker, Soldier, Doctor and Runner Woman) with an armature and Idle/Walk/Run clips. Creator states the pack is licensed **Creative Commons Attribution 4.0 (CC BY 4.0)**; attribution to vinish.dev and a link to the source are required. Licence text: https://creativecommons.org/licenses/by/4.0/.
- This is a candidate asset source only. The model binary endpoints could not be retrieved in this development environment, and no character GLB was added to the repository. The models' outfits do not all match Arjun/Meera/Kabir/goons/Bhura Bhai, and jump/slide/stumble/catch clips would still need authoring or retargeting. Do not mark any of these as active until a real file is present and validated.
