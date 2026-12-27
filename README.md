# Lucknow Run — Three.js PWA

Original, mobile-first 3D endless runner set across a simplified Lucknow landmark route. Characters, street facades, auto-rickshaws, e-rickshaws, carts, cows, coins, obstacles and sound cues are generated procedurally; no external models or image assets are used.

## Play / publish
Upload the repository root to GitHub Pages (Settings → Pages → Deploy from branch → main → /root). Open the HTTPS site. Android Chrome: ⋮ → Install app / Add to Home screen. The first online load caches all app files including the local Three.js module for subsequent offline runs.

## Controls
Swipe left/right to change lanes, up to jump, down to slide. Double-tap for Rush (two uses, then 15-second recharge). Use the Shield and Magnet buttons. Desktop: arrow keys, Space to jump, R for Rush, P/Escape to pause.

## Updated story and gameplay rules

- Story: Arjun finds a pen drive at Charbagh station containing evidence against a gang; Arjun, Meera and Kabir work to carry it to Gomti Nagar Police Station. The final cutscene confirms Bhura Bhai is arrested.
- Short Hindi cutscenes appear at level start and at area transitions, each with a Skip button.
- Campaign progression is split into seven 650 m area levels: Charbagh, Aminabad, Hazratganj, Rumi Darwaza, Bara Imambara, Chowk and Gomti Nagar. Each level has its own Hindi intro; the final Gomti Nagar level triggers the Bhura Bhai boss encounter and ending.
- Character identities: Arjun (21, shirt/jeans/backpack, Rush), Meera (22, kurta/jeans/sneakers, Shield), Kabir (24, jacket/cargo/sneakers, Magnet). Distinct local rigged GLB slots are registered but no character GLB binaries are included yet.
- Three visually configured gang profiles, a black-kurta Bhura Bhai boss profile, and a one-time 100-coin revive are wired into gameplay.
- Speed starts at 12 m/s, accelerates by 0.25 m/s per run-second, and caps at 20/26/30 m/s for Easy/Normal/Hard. Obstacle rows have at least one open lane and are spaced by approximately speed × 1.1 + 0–5 m.
- Cart/barrier require jump; hanging banner/bamboo require slide; cars/autos/cows require lane changes.
- At each area fork, the left risky shortcut skips 90 m but adds hazards and a closer chase; the right main road is longer and safer. A direct vehicle collision ends the run; two ordinary collisions within five seconds trigger capture.
- Score is distance in metres plus 10 points per coin. Lane movement targets a 150 ms transition; swipe threshold is 25 px with a 150 ms input buffer and a 300 ms double-tap Rush gesture.
- Gameplay utilities are split into player.js, enemy.js, map.js, ui.js, save.js and object-pool.js; existing audio-system.js remains intact. Coin groups are pooled and the main loop remains delta-time based.

## Features
Easy / Normal / Hard, score and best score, coins and character unlocks, missions, three original character outfits, 3D procedural city traffic and pedestrians, cows, shops and stalls, day/evening/rain cycle, mini-map, goon runners and bike pursuer, main-road vs risky shortcut choices, sound cues, pause/restart and offline PWA.

## Map note
Mini-map points use the approximate game coordinates specified for this build: Charbagh (26.831, 80.923), Aminabad (26.847, 80.928), Hazratganj (26.850, 80.949), Rumi Darwaza (26.861, 80.913), Bara Imambara (26.869, 80.913), Chowk (26.866, 80.907), and Gomti Nagar (26.850, 80.999). The police chowki is a fictional safe-zone point. The in-game roads are simplified and are not for navigation; the final police chowki is fictional.

## Local test
Serve this directory over HTTP (not file://), e.g. python -m http.server 8000.


## Step 2 visual and map update
- True viewport-edge full-screen canvas and larger tappable mini-map.
- Tap the mini-map to pause and open the full-screen Lucknow route map.
- Buildings and landmark facades are placed outside the road and footpath.
- Reduced fog and adjusted camera pitch to show more of the road.
- Added connected shoulder joints and hands to the hero/crowd models.
- Shortcut alleys narrow lane spacing and spawn extra hazards; selected route is highlighted on the map.
- Area scenes: Charbagh station and rickshaws, Aminabad/Chowk market stalls, Hazratganj white shops and lamps, Rumi Darwaza, Bara Imambara and Gomti-side bridge/water.
- Reaching the police chowki displays “बच गए!” and unlocks the next level.


## Step 3 — chase, boss and power systems
- Three separate goons now chase behind the runner and blink red on both maps.
- First collision causes a visible stumble, closes the chase gap and starts a five-second danger window; another collision during that window means caught.
- The bike gives a generated two-tone horn warning before entering a lane.
- A boss encounter begins near the end of the route and throws lane-targeted drums.
- Rush has two charges, one-second dash and a 15-second recharge after both charges are used. The Rush hero gets a stronger dash.
- Shield lasts five seconds with a 20-second recharge; the Shield hero gets a stronger duration.
- Magnet lasts eight seconds with a 20-second recharge; the Magnet hero gets a stronger duration.
- Power buttons show active/recharge timers and glow while active. Gameplay timers only tick while the run is active, so pause freezes them.
- Added a 200-coin mission. Existing score, wallet, unlocked heroes, difficulties, controls, landmarks, shortcuts and PWA remain.


## Step 3.1 fixes
- Corrected the mini-map longitude projection to use the same 80.x longitude values as the supplied Lucknow coordinates.
- If the five-second post-collision danger window expires without a second collision, the runner gets away from the immediate capture distance; a later chase can still catch up naturally.


## Step 4 Part 5 — original audio, model loading and PWA QA

- Original Web Audio adventure, chase, boss and victory music; synthesized crowd, market, traffic, rain, horn, footsteps and gameplay effects. Audio starts after the first Play gesture and supports pause/resume, volume and mute controls.
- Startup loading panel reads each local app resource and reports file-stream progress. A failed required resource shows a retry action rather than starting an incomplete game.
- Optional local GLB pipeline uses vendored Three.js r170 GLTFLoader and SkeletonUtils. AnimationMixer uses matching run/jump/slide/fall animation clips when a supplied GLB contains them.
- Current `models/manifest.json` is intentionally empty. No third-party GLB has been bundled yet; all entities continue to use the original procedural fallback models.
- Models go in `models/` as `hero.glb`, `goon.glb`, `bike.glb`, `auto.glb`, `car.glb`, `cow.glb`, `pedestrian.glb`, and `boss.glb`. After checking each model's current licence and recording its credit in `ASSET-CREDITS.md`, add its basename (without extension) to the manifest's `available` array.
- The service worker precaches local code, audio, Three.js loader modules, icons, manifests and docs; declared optional local GLBs are cached on install when available.
- PWA settings include 192×192 and 512×512 PNG icons and standalone display. Publish with GitHub Pages from `main / (root)`, then install from Android Chrome over HTTPS.
- Automated checks: `npm run qa`. GitHub Actions workflow: `Lucknow Run QA`.

### QA boundary

Repository/CI checks do not replace an Android browser play test. Read [OFFLINE-TEST.md](./OFFLINE-TEST.md) for the explicit PASS and NOT TESTED scope. Real device audio, offline first-install/reload, GPU frame rate, touch feel, and live Pages deployment still require device/browser verification.
