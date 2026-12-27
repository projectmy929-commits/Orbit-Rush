# Bundled Rigged Character Models

Eight genuine GLB v2 files are included in this folder. They come from the same CC0 pack and share a 22-joint humanoid skeleton and the same animation names.

| Local file | Actual source character | Lucknow Run role |
|---|---|---|
| arjun.glb | Hero | Arjun |
| meera.glb | Princess | Meera |
| kabir.glb | Pirate | Kabir |
| goon-1.glb | Knight | Goon 1 |
| goon-2.glb | Wizard | Goon 2 |
| goon-3.glb | Zombie | Goon 3 |
| bike-rider.glb | Astronaut | Bike rider |
| boss-bhura.glb | Robot | Bhura Bhai |

**Art limitation:** these are stylized low-poly/blocky fantasy characters. They are not realistic human scans and do not natively wear the specified shirt/jeans/backpack, kurta, cargo pants or black kurta outfits. Runtime tint distinguishes the roles but does not remodel the mesh into those outfits. Do not describe them as photorealistic or outfit-matched assets.

## Verified structure

Each binary is GLB v2: one skin, 22 joints, one skinned mesh and two embedded image textures. Ten source animation clips are present: `idle`, `walk`, `run`, `jump`, `fall`, `wave`, `punch`, `death`, `cheer`, `dance`.

## Animation mapping

- Run: source `run` clip.
- Jump: source `jump` clip.
- Stumble: source `fall` clip.
- Catch: source `death` clip.
- Slide: the pack has no slide clip. The game uses a procedural crouch transform while the run clip continues. This is not a source GLB slide animation.

## Licence and source

Creator: Vuena  
Source repository: https://github.com/Vuena/free-low-poly-characters-cc0  
Licence: CC0 1.0 Universal  
Licence copy: [CC0-LICENSE.txt](./CC0-LICENSE.txt)  
Attribution is not required by CC0; credit is retained to document provenance.
