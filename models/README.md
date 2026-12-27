# Optional Rigged GLB Character Folder

Lucknow Run supports local, offline .glb loading with GLTFLoader, skeleton-safe cloning and AnimationMixer.

## Exact character slots

- arjun.glb — Arjun, age 21, shirt, jeans, sneakers and backpack; Rush.
- meera.glb — Meera, age 22, kurta, jeans and sneakers; Shield.
- kabir.glb — Kabir, age 24, jacket, cargo trousers and sneakers; Magnet.
- goon-1.glb, goon-2.glb, goon-3.glb — three visually distinct gang members.
- boss-bhura.glb — Bhura Bhai, heavy build, black kurta.
- bike-rider.glb — bike rider.
- bike.glb, auto.glb, car.glb, cow.glb, pedestrian.glb — environment entities.

## Import process

1. Add the actual model file in this directory.
2. Verify the source page, creator, licence, redistribution permission and embedded textures.
3. Record attribution in ASSET-CREDITS.md.
4. Add the exact basename to models/manifest.json → available.
5. Confirm the model is humanoid, correctly scaled, rigged and has compatible animation clips (run/jump/slide/fall).

**Current repository status:** no rigged human GLB binaries are included. The game keeps local procedural fallback models so existing gameplay still runs. Those fallbacks are not claimed to satisfy the realistic-human requirement.
