# Lucknow Run — Three.js PWA

Original, mobile-first 3D endless runner set across a simplified Lucknow landmark route. Characters, street facades, auto-rickshaws, e-rickshaws, carts, cows, coins, obstacles and sound cues are generated procedurally; no external models or image assets are used.

## Play / publish
Upload the repository root to GitHub Pages (Settings → Pages → Deploy from branch → main → /root). Open the HTTPS site. Android Chrome: ⋮ → Install app / Add to Home screen. The first online load caches all app files including the local Three.js module for subsequent offline runs.

## Controls
Swipe left/right to change lanes, up to jump, down to slide. Double-tap for Rush (two uses, then 15-second recharge). Use the Shield and Magnet buttons. Desktop: arrow keys, Space to jump, R for Rush, P/Escape to pause.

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
