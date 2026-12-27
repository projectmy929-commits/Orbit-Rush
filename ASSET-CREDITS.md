# Lucknow Run — Asset Credits & Licence Register

## Bundled rigged character GLBs

Eight actual GLB binaries are copied from **Vuena/free-low-poly-characters-cc0**.

- Creator: **Vuena**
- Original repository: https://github.com/Vuena/free-low-poly-characters-cc0
- Licence: **CC0 1.0 Universal**
- Licence page: https://creativecommons.org/publicdomain/zero/1.0/
- Licence source file: `models/CC0-LICENSE.txt`
- The source repository's README expressly identifies these eight sample models as CC0 1.0, allows commercial reuse, modification and redistribution, and says attribution is not required. Credit is retained here to document provenance.
- Every bundled file was inspected as a binary GLB v2: one skin, 22-joint skeleton, one skinned mesh, two embedded images and ten clips: idle, walk, run, jump, fall, wave, punch, death, cheer and dance. Node QA checks these properties against the committed binary files.

| Local file | Original source file | Actual source character | Game role | Licence |
|---|---|---|---|---|
| `models/arjun.glb` | [blocky_01_hero.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_01_hero.glb) | Hero | Arjun | CC0 1.0 |
| `models/meera.glb` | [blocky_19_princess.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_19_princess.glb) | Princess | Meera | CC0 1.0 |
| `models/kabir.glb` | [blocky_06_pirate.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_06_pirate.glb) | Pirate | Kabir | CC0 1.0 |
| `models/goon-1.glb` | [blocky_03_knight.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_03_knight.glb) | Knight | Goon 1 | CC0 1.0 |
| `models/goon-2.glb` | [blocky_05_wizard.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_05_wizard.glb) | Wizard | Goon 2 | CC0 1.0 |
| `models/goon-3.glb` | [blocky_09_zombie.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_09_zombie.glb) | Zombie | Goon 3 | CC0 1.0 |
| `models/bike-rider.glb` | [blocky_07_astronaut.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_07_astronaut.glb) | Astronaut | Bike rider | CC0 1.0 |
| `models/boss-bhura.glb` | [blocky_08_robot.glb](https://github.com/Vuena/free-low-poly-characters-cc0/blob/main/GLB/blocky_08_robot.glb) | Robot | Bhura Bhai | CC0 1.0 |

### Honest art and animation limitations

These are genuine, rigged and licensed GLBs, but they are **stylized low-poly/blocky fantasy characters**, not realistic human scans. Their original meshes are not the requested exact Lucknow outfits. Runtime tints make the game roles distinct, but do not remodel the Princess into a kurta, the Pirate into a jacket/cargo outfit, the Astronaut into a biker or the Robot into a human in a black kurta. That art conversion remains outstanding.

Animation mapping:
- Run and Jump use bundled source clips.
- Stumble uses the bundled `fall` clip.
- Catch/captured uses the bundled `death` clip.
- The pack has no Slide clip. Slide currently uses a separate procedural crouch transform while the run cycle continues; it is not a bundled GLB slide animation.

## Original game content

- City façades, landmarks, traffic props, coins, obstacle geometry, puddles and particles: generated in game source.
- Music, crowd/market/traffic/rain ambience, horns and sound effects: synthesized at runtime with the Web Audio API.
- Road and wall textures: generated procedurally.

## Three.js runtime and loader code

- Three.js core r170: https://github.com/mrdoob/three.js
- GLTFLoader.js, BufferGeometryUtils.js and SkeletonUtils.js: vendored from official Three.js r170 examples.
- Licence: MIT. The licence text is included in `THREE-LICENSE.txt`.
