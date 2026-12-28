# Orbit Rush — Godot 4 Native Runner

This is a separate native Godot 4 project. It does not replace the existing Three.js/PWA game.

## Run in Godot

1. Install Godot 4.4 or a compatible Godot 4.x release.
2. Open this folder's `project.godot`.
3. Press F6/F5 (or select **Run Project**).

## Current playable slice

- Portrait 3D endless runner with three lanes.
- Keyboard and touchscreen swipe lane switching, jump and slide.
- Acceleration curve, gravity, lane interpolation and slide collider.
- Procedurally generated Indian-city-inspired road segments, sidewalks, shop/building facades, windows, trees and streetlights.
- Recycled road segments, randomized jump/slide obstacles and collectible coins.
- Smooth third-person follow camera.
- Start, pause, resume, restart and game-over flows.
- High-distance persistence using Godot's user data directory.
- Low/medium/high render-scale presets.
- Procedural generated audio tones/ambience; no paid APIs or asset downloads.

## Controls

- Swipe left/right: change lane.
- Swipe up: jump.
- Swipe down: slide.
- Desktop: arrow keys and Space.

## Android export

Open **Project → Export**, install the matching Godot export templates, add an Android preset, and configure the Android SDK/JDK in Editor Settings. The project is configured for portrait orientation and the Mobile renderer. Android export is not claimed until a signed or debug APK has been built and installed on a device.

## Scope notes

This native project is an independently playable foundation, not yet a feature-complete replacement for the existing campaign game. Imported character GLBs, full character animation clips, traffic/pedestrian simulation, weather particles, missions/skins, and on-device Android performance certification remain follow-up work. The existing web edition retains its original content and update flow.
