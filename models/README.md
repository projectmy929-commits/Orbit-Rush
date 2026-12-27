# Optional GLB model folder

The game works without downloaded models. It uses original procedural Three.js fallbacks for every entity.

To opt into a local GLB, place the file in this folder using one of these exact names:

- `hero.glb`
- `goon.glb`
- `bike.glb`
- `auto.glb`
- `car.glb`
- `cow.glb`
- `pedestrian.glb`
- `boss.glb`

Then add only that basename (without `.glb`) to `models/manifest.json` → `available`. The local GLTFLoader checks the file, loads it, normalizes its height, clones skinned meshes safely and plays matching clips whose names contain `run`, `jump`, `slide` or `fall`. If a file is absent or invalid, the matching procedural model remains in use.

Do not add an asset until its exact model page and license have been reviewed. Keep the attribution and license evidence in `ASSET-CREDITS.md`.
