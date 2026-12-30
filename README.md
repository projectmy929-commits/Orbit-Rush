# Lucknow Run — Three.js mobile PWA

An original portrait-first 3D runner through a simplified Lucknow route. Built with local Three.js r170 modules, procedural city props and characters, original Web Audio sound, a saved campaign, and an installable/offline-capable PWA.

## Native Godot 4 edition

A separate Godot 4 project is available in [godot/](godot/README.md). It preserves the existing web/PWA game and provides a native playable runner foundation with its own headless CI smoke test. See the Godot README for current scope and Android export requirements.

## Play and install

Open the GitHub Pages HTTPS site. In Android Chrome, use **⋮ → Install app / Add to Home screen**. The service worker precaches the local game shell and assets for later offline launches. The first installation still needs an online load.

## Automatic game updates

The PWA checks for a new service-worker release when it opens, when the app returns to the foreground, and when the player taps **अपडेट जाँचें** in the menu. A ready update is held until the player taps **अभी अपडेट करें**; **बाद में** keeps the current run/session intact. Applying an update activates the new offline cache and reloads the game once. Version metadata is fetched network-first and falls back to the cached copy offline. The first install needs an online connection.

## Controls

Swipe left/right to change lane, up to jump and down to slide. Double-tap to activate Rush. The map can be tapped to open the full route map and pause the run. Desktop: arrow keys, Space, R and P/Escape.

## Six-stage Lucknow campaign

| Level | Route | Distance | Time / local setting |
|---|---|---:|---|
| 1 | Charbagh → Aminabad | 800 m | Morning — station, rickshaws and coolie trolleys |
| 2 | Aminabad → Chowk | 1,000 m | Day — market crowd, vendor carts and clothes lines |
| 3 | Chowk → Bara Imambara | 1,200 m | Noon — narrow lanes, chikan shops and cycles |
| 4 | Bara Imambara → Hazratganj | 1,400 m | Evening — Rumi Darwaza and tongas |
| 5 | Hazratganj → Gomti Nagar | 1,600 m | Night — shops, street lamps and cars |
| 6 | Gomti Nagar → Police Station | 1,800 m | Rain — bridge, wet-road highlights and Bhura Bhai boss |

The six stages total 7,800 m. Each stage opens with a skippable Hindi story card. The one-time tutorial explains swipe, jump, slide, Rush and the route shortcut. Finishing the final story stage unlocks Endless Mode.

## Route map

The mini-map plots the supplied approximate coordinates for Charbagh (26.831, 80.923), Aminabad (26.847, 80.928), Chowk (26.866, 80.907), Bara Imambara (26.869, 80.913), Rumi Darwaza (26.861, 80.913), Hazratganj (26.850, 80.949), and Gomti Nagar (26.850, 80.999). It shows the runner, goon markers, a yellow safe-point marker and a dotted alternate shortcut. The fictional Gomti Nagar police-station endpoint is an approximate in-game point (26.852, 80.985). Roads are simplified and are not for real navigation.

## Live Lucknow satellite and hybrid map

The full map dialog now has three layers: the original game route, a satellite image layer, and a satellite-plus-labels hybrid layer. The satellite/hybrid layers stream from MapTiler and therefore need an internet connection and a MapTiler public API key. Select Satellite or Satellite + labels in the map dialog, paste the key and save it on that device. The key is kept in browser local storage and is not written into the repository. In the MapTiler dashboard, restrict its Allowed HTTP Origin to `projectmy929-commits.github.io`; use a public browser key only. MapTiler's iframe embed format and key-origin protection are documented by MapTiler.

Map imagery remains an online viewer: it is not downloaded into the PWA cache and is not converted into 3D meshes. The current runner streets and landmarks are still procedural approximations. To make actual free-roam 3D blocks, import OpenStreetMap building footprints and road geometry as a separate ODbL-attributed dataset, validate coverage, and generate optimized local geometry for each streamed district. OSM data coverage can vary by neighbourhood. The route canvas remains available offline as a simplified gameplay aid, not a navigation map.

Map attribution: © MapTiler · © OpenStreetMap contributors. See the linked attribution inside the map dialog. Satellite imagery is provided by MapTiler's live service, subject to its current plan and usage terms.

## Lucknow city GIS reconstruction — foundation in progress

The repository now includes an isolated GIS foundation for a district-streamed city build:
- WGS84 latitude/longitude to local metre-space projection.
- OSM way and multipolygon conversion to GeoJSON, including named-site matching.
- Three.js building footprints, road ribbons, parks and waterways from GeoJSON.
- Per-zone load/unload controller and an Overpass/DataMeet extraction script.
- Source-specific attribution and explicit height/road-width confidence metadata.
- A manually triggered GitHub Actions workflow to generate GIS data as an artifact.

Run `npm run gis:validate` for the offline GIS unit tests. Run `npm run gis:build` only when network access to the published boundary files and a fair-use Overpass endpoint is available. The builder writes generated data under `city-data/generated/`; that output is intentionally git-ignored pending geometry, coverage and licence review.

**This is not yet the playable open-world city.** The GIS modules are not wired into the active game scene. The existing six-stage runner, characters, powers, saves and menus remain the runtime experience. The city data manifest currently says `source-configured-not-yet-extracted`; no real city-wide road/building tiles have been imported into this repository yet. Generated building heights and road widths are marked as estimates when OSM tags do not provide them.

The available DataMeet Lucknow planning-zone collection is a legacy municipal reference. LDA currently publishes a Master Plan 2031 reference page, but this project has not yet ingested a georeferenced LDA boundary under a verified redistribution licence. Do not treat those older municipal zones as the current full LDA development area or claim the mall/outer-corridor targets are covered until the extracted manifest proves it.

Attribution/licensing: **© OpenStreetMap contributors — ODbL 1.0**; **Lucknow municipal spatial data by DataMeet India community — CC BY 4.0**. Satellite imagery remains a separate online MapTiler viewer and is not used to generate game geometry.

## Shortcuts, obstacles and pursuers

Each stage offers up to two route decisions. The game warns at 40 m; the left shortcut can be selected during the last 1.5 seconds before the fork. Missing the window keeps the runner on the main road without a penalty. A shortcut removes about 30% of the remaining route, temporarily narrows the road to two lanes, increases hazards and moves goons closer.

Jump obstacles include carts, trolleys, barricades, potholes and drains. Slide obstacles include banners, bamboo and half-shutters. Autos, cars, buses, cows, tongas and cycles require lane changes. A biker warns with a horn and a 1.5-second visual alert. Obstacle rows reserve a safe lane.

Goon runners begin about 10 m behind. A stumble starts a five-second capture window; a second collision during it means caught. A clean five seconds widens the gap again. The Hazratganj checkpoint stops the goon chase. In the final stage, Bhura Bhai warns with a lane shadow before throwing drums; pass him three times and the police catch him.

## Characters, powers and economy

Arjun, Meera and Kabir retain separate playable character profiles, powers and source-model identities; the current Rocketbox outfits are not the exact custom outfit concepts. All three can use all three power buttons. Arjun's Rush lasts 1.5 seconds; other runners get 1 second. Rush is 2× speed, ignores obstacle collisions while active, has two charges and recharges 15 seconds after both charges are spent. Shield lasts 5 seconds (8 for Meera) and recharges in 20 seconds. Magnet lasts 8 seconds (12 for Kabir) and recharges in 20 seconds. A score pickup doubles points for 10 seconds and restores one Rush charge.

Meera unlocks at 1,500 coins, Kabir at 3,000. Power upgrades cost 500, 1,000 and 2,000 coins, one tier at a time. Finishing a level without a stumble and using at least one shortcut earns three stars and 100 bonus coins. Wallet, best score, unlocked characters, level, stars, tutorial state, upgrades and settings are saved locally.

## Graphics and performance

The Three.js renderer uses PBR MeshStandardMaterials, ACES filmic tone mapping, directional shadows, deterministic procedural asphalt/plaster/brick/timber/concrete/brushed-metal maps, stage-specific lighting, street-lamp glow, emissive shop signs and vehicle headlight details. Building windows use deterministic warm/cool emissive variants at dusk and night, existing Hindi shop-sign canvases become emissive without changing their labels, and the bloom/offscreen target scale follows Low/Medium/High graphics quality. The separate Godot 4 mobile renderer now shares mapped metallic rail/pole materials, emissive window/sign/lamp variants, a maximum of one night fill light per recycled road segment, and a smooth four-stage ambience blend; it keeps its existing scene, road collision and player controls. The road, plaster, brick, timber and sidewalk now use locally generated, deterministic CanvasTexture albedo/roughness/normal-map sets; no external texture CDN, paid credits or extra download is required, and the module is precached for offline play. The rain stage uses tapered particle rain, animated splash particles, a lightning flash and Low/Medium mapped MeshStandardMaterial asphalt for mobile efficiency; High switches road surfaces to MeshPhysicalMaterial with low-metalness clearcoat during rain. Puddles use low-resolution planar reflections from a reflected camera, refreshed every three frames while wet; the renderer does not use screen-space reflections (SSR). Bloom is a lightweight bright-pass/neighbor-sample post-process rather than a multi-resolution bloom pyramid. Atmospheric fog uses three depth-layered shader planes and translucent streetlight beams; these are volumetric-style lighting effects, not a true ray-marched volumetric fog solution. Six static street segments batch repeated cubes, spheres and arches into InstancedMesh draws while retaining transforms, materials and shadow flags. Graphics quality has Low/Medium/High presets with pixel-ratio and shadow-map caps; High uses 1024px directional shadows with tuned depth/normal bias and a soft PCF radius. The HUD displays one-second average FPS/frame time; adaptive render scale reduces/increases pixel ratio (down to 42%) based on observed frame rate, and very low FPS disables shadows until performance recovers. This fallback does not alter gameplay speed or collisions, and no fixed FPS is promised across devices.

## Realistic rigged human characters

Eight licensed Microsoft Rocketbox humans replace the former blocky fantasy sample characters. They are delivered as local low-LOD GLB v2 files with 80-joint Biped rigs, two skinned meshes, PBR materials, embedded WebP textures and Meshopt-compressed geometry. The runtime loads the male/female shared animation GLBs and the local Meshopt decoder. See [Asset Credits](./ASSET-CREDITS.md) and [models/README.md](./models/README.md) for exact source identities and file sizes.

| Game role | Local model | Rocketbox source |
|---|---|---|
| Arjun | `models/arjun.glb` | `Male_Adult_01` |
| Meera | `models/meera.glb` | `Female_Adult_01` |
| Kabir | `models/kabir.glb` | `Male_Adult_02` |
| Goon 1 / 2 / 3 | `models/goon-1.glb`, `goon-2.glb`, `goon-3.glb` | `Male_Adult_04`, `Male_Adult_07`, `Male_Adult_11` |
| Bike rider | `models/bike-rider.glb` | `Delivery_Male_01` |
| Bhura Bhai | `models/boss-bhura.glb` | `Security_Male_01` |

**Character implementation:** the eight inspected GLBs are distinct adult human avatars with 80-joint Biped rigs, PBR materials and embedded WebP textures. Rig-attached runtime garments provide Arjun's black shirt, washed jeans, white sneakers and backpack; Meera's kurta, denim jeans and sneakers; Kabir's jacket, cargo trousers and sneakers; unique goon outfits; and Bhura Bhai's black long kurta with a larger scale. Source faces and hair remain the original licensed Rocketbox assets; these are not photogrammetry or exact likenesses.

Native shared clips include idle, walk, stroll and left/right turns, plus talk, gestures and interactions. The source does not contain clips named run, jump or slide. The runtime maps native walk to run at 1.32×, strips horizontal pelvis root travel, and creates rig-aware bone-driven jump, slide, stumble, fall, catch, recovery and victory actions.

The local GLB pipeline uses the Meshopt decoder and WebP support in the Three.js GLTFLoader. Meshoptimizer's MIT notice is preserved in `MESHOPT-LICENSE.txt`. Service-worker caching includes all eight models, both animation packs, decoder and licence notices.

## QA and publishing

Run `npm run qa` with Node 24 for repository, input, object-pool, save, retry and GLB checks. Run `npm run qa:browser` with Playwright Chromium for the live WebGL gameplay/offline smoke suite, and `npm run qa:cross-browser` for Chromium/Firefox/WebKit responsive-shell checks. GitHub Actions runs all three suites, validates JavaScript syntax, and uploads a mobile screenshot. The cross-browser suite intentionally stubs the gameplay module: it verifies the HTML/CSS shell and PWA manifest, not 3D gameplay in Firefox/WebKit.

GitHub Pages publishes the configured root when its build and deployment workflow succeeds. Verify the Pages run for the exact commit before describing a change as live. These automated checks do not replace a full uninterrupted campaign playthrough on target hardware.

## Test limitations

CI's WebGL gameplay run uses Chromium with SwiftShader software rendering, not a physical GPU. The recorded FPS values therefore are not Android/desktop hardware benchmarks. Firefox did not expose WebGL in the tested CI environment. A fresh PWA install, airplane-mode relaunch on a physical device, real speaker/audio-focus testing, thermal/memory pressure and a long-session gameplay soak still require manual device testing. See `OFFLINE-TEST.md` for the checklist.


## Free-roam and streamed Lucknow GIS

A first free-roam prototype is available from the game menu. It supports WASD/arrow-key movement and touch direction controls. When reviewed district files exist under `city-data/generated/`, the runtime loads the GIS manifest and streams nearby OSM-derived building, road, park and water geometry into the Three.js scene. Until the data-import PR is merged, the mode falls back to the existing procedural preview and reports that GIS files are unavailable.

The first six-zone extraction completed with 43,573 retained OSM features (5,340 buildings and 35,840 roads). See `city-data/extraction-report.json` for the source snapshot and incomplete landmark matches. The DataMeet zone boundaries are legacy municipal planning references, not a verified current full-LDA boundary. OpenStreetMap-derived data must retain attribution and comply with ODbL 1.0; DataMeet boundary attribution is CC BY 4.0.
