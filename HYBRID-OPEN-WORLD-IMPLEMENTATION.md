# Orbit Rush — Hybrid Open-World Story Missions

Status: implementation blueprint; this document does not claim that free-roam gameplay is already implemented.

## Product decision

Keep the existing six-stage Lucknow campaign, story cards, playable characters, powers, chase systems, scoring, save data, and current runner as the stable foundation. Add a hybrid mission layer that alternates authored runner sequences with bounded free-movement street spaces. Do not replace the current game or remove the original runner.

## Player experience

Each chapter has three connected beats:

1. **Runner approach** — retain the existing forward-running segment and its obstacle/chase pacing.
2. **Free-roam pocket** — transition at a marked junction into a compact, connected Lucknow street block. The player can move forward/backward and strafe, turn into alleys, enter courtyards/market passages, and choose more than one route.
3. **Runner escape** — rejoin a clearly marked road and return to the existing runner controls, chase pressure, and chapter progression.

The transition must be seamless in story terms, but may use a short camera/scene transition while the free-roam environment is streamed or activated.

## Chapter mission outline

| Chapter | Location | Free-roam objective | Route choice / consequence |
|---|---|---|---|
| 1 | Charbagh → Aminabad | Find the contact near the station exit and recover the evidence lead | Main road is safer; service lane is shorter with more obstacles |
| 2 | Aminabad → Chowk | Reach Meera and Kabir through the market | Market aisle is crowded; side alley is shorter |
| 3 | Chowk → Bara Imambara | Cross the old-city block and avoid the gang patrol | Courtyard route has cover; narrow lane has tighter navigation |
| 4 | Bara Imambara → Hazratganj | Reach the rendezvous past the heritage landmark | Open boulevard is longer; side street is shorter |
| 5 | Hazratganj → Gomti Nagar | Verify the suspicious police contact and secure the next clue | Choose a visible public route or a backstreet route |
| 6 | Gomti Nagar → Police Station | Deliver the evidence and complete the Bhura Bhai chase finale | Route choice changes hazards and chase spacing, not story canon |

## Technical architecture

### Preserve the existing runner

Current game.js is built around a forward-scrolling road, three lanes, lane-indexed obstacles/pickups, and distance-driven stage progression. The existing move(d) handler changes lane targets; it is not a free-roam controller. Do not simply widen the lane bounds and call that open world: collision, enemy navigation, camera, world streaming, objectives, and route progression all need world-space coordinates.

### Add an isolated free-roam subsystem

Create open-world.js with pure/testable helpers and a controller API:

- createFreeRoamState(config) — player world position, velocity, heading, active mission, checkpoint, route choice, and mode.
- stepFreeRoam(state, input, dt, world) — normalized 2D movement, acceleration/deceleration, diagonal normalization, turn smoothing, and bounded dt.
- resolveWorldCollision(position, radius, colliders) — circle/AABB collision with deterministic sliding along walls.
- findNearbyInteractable(position, interactables, radius) — nearest eligible mission interaction.
- selectRoute(routeId, missionState) — validate route availability and record the chosen branch.
- getFreeRoamObjectiveProgress(state, objectives) — deterministic objective progress.

Keep Three.js scene creation and rendering in a separate open-world-scene.js module. The controller must not depend on DOM globals or Three.js so it can be unit tested in Node.

### Mode transitions

Use explicit states: runner, transition-to-roam, free-roam, transition-to-runner, paused, intro, and over. Define a single transition function that validates legal transitions and resets input buffers. Never allow runner lane input and free-roam movement input to execute simultaneously.

The mission state must be separate from the current runner dist variable. Preserve campaign level completion and score semantics; add a mission completion flag and a validated exit gate that returns to runner mode.

### Input

- Desktop: WASD / arrow keys move; Space jumps; E interacts; Esc pauses.
- Touch: a virtual left thumbstick for movement, a context-sensitive interact button, and the existing jump/action buttons.
- Keep the existing swipe-to-lane behavior in runner mode.
- Ignore repeated keydown events for one-shot interactions; clear held inputs on blur, pause, cutscene, and mode transition.
- Clamp movement dt and normalize diagonal input to avoid faster diagonal travel.

### World and mission design

- Build small connected blocks with reusable modular street pieces, collision proxies, named exits, and a lightweight nav graph.
- Every alley must have a walkable entrance and exit, clear signage/visual landmarks, and a recoverable route back to the mission path.
- Use a local Lucknow visual vocabulary: Charbagh station frontage, Aminabad market shutters and awnings, Chowk lanes, Bara Imambara/Rumi Darwaza silhouettes, Hazratganj storefronts, and Gomti Nagar streets.
- Treat landmarks as stylized game representations, not precise real-world navigation data.
- Add mission triggers and checkpoints with readable Hindi/English prompts and accessibility-safe contrast.

### Pursuers

Reuse existing goon character assets and animation functions, but do not reuse lane-only pursuit formation in free-roam. Pursuers should follow a nav graph with path recalculation on route changes, collision-aware steering, bounded catch-up speed, and a fair catch-distance indicator. If no path exists, they must move to a valid fallback waypoint rather than teleporting or clipping through buildings.

### Performance

- Stream or activate one compact block at a time; pool repeated props and effects.
- Use low-cost collider proxies rather than per-frame mesh raycasts for every object.
- Cap active pursuers, ambient actors, particles, and dynamic lights on mobile.
- Respect existing LOW / MEDIUM / HIGH settings and adaptive render scale.
- Dispose geometries, materials, and mixers when a block is unloaded.

## Acceptance criteria

1. Existing runner campaign can still be completed with the free-roam feature disabled or unavailable.
2. Each of the six chapters has a valid entry, objective, at least two traversable route choices, and an exit back to runner mode.
3. Player movement works in all directions; diagonal speed is not faster; player cannot pass through walls or leave the playable block.
4. Touch controls work on Android portrait; keyboard controls work on desktop.
5. Route choices affect route length, hazards, rewards, or chase spacing and persist for the current mission.
6. Pursuers navigate around obstacles and never teleport through geometry.
7. Pause/resume, cutscene skip, restart, death/revive, and chapter completion clean up held input and mission state.
8. Existing save files remain readable; new mission fields are optional and versioned.
9. Add unit tests for movement, diagonal normalization, collision sliding, route selection, legal state transitions, and mission completion.
10. Run npm run qa, npm run qa:browser, and npm run qa:cross-browser; report actual results. Do not claim tests passed unless commands were executed successfully.

## Delivery order

1. Implement and test pure free-roam controller helpers.
2. Build one vertical-slice block (Charbagh station frontage) with two exits.
3. Wire the state machine and mobile/desktop controls into game.js.
4. Integrate one goon nav-graph pursuit and mission checkpoint.
5. Validate mobile performance and regressions.
6. Expand the tested vertical slice to the remaining five chapters.

## Non-goals for the first release

- No unrestricted, city-scale seamless map.
- No real-world GPS navigation.
- No removal of existing runner levels, characters, powers, cutscenes, or save progress.
- No claims of full open-world behavior until all acceptance criteria are verified.
