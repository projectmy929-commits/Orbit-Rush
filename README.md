# Lucknow Run — Three.js PWA

Original, mobile-first 3D endless runner set across a simplified Lucknow landmark route. Characters, street facades, auto-rickshaws, e-rickshaws, carts, cows, coins, obstacles and sound cues are generated procedurally; no external models or image assets are used.

## Play / publish
Upload the repository root to GitHub Pages (Settings → Pages → Deploy from branch → main → /root). Open the HTTPS site. Android Chrome: ⋮ → Install app / Add to Home screen. The first online load caches all app files including the local Three.js module for subsequent offline runs.

## Controls
Swipe left/right to change lanes, up to jump, down to slide. Double-tap for Rush (two uses, then 15-second recharge). Use the Shield and Magnet buttons. Desktop: arrow keys, Space to jump, R for Rush, P/Escape to pause.

## Features
Easy / Normal / Hard, score and best score, coins and character unlocks, missions, three original character outfits, 3D procedural city traffic and pedestrians, cows, shops and stalls, day/evening/rain cycle, mini-map, goon runners and bike pursuer, main-road vs risky shortcut choices, sound cues, pause/restart and offline PWA.

## Map note
Mini-map waypoints use approximate published coordinates for Charbagh (26.832343, 80.922989), Aminabad (26.8462576, 80.9263283), Chowk (26.863905, 80.902802), Rumi Darwaza (26.860556, 80.915833), Bara Imambara (26.8684472, 80.9127083), Hazratganj (26.8555511, 80.9429803), and Gomti Riverfront (26.8518687, 80.9713482). The in-game roads are simplified and are not for navigation; the final police chowki is fictional.

## Local test
Serve this directory over HTTP (not file://), e.g. python -m http.server 8000.
