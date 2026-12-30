import fs from 'node:fs';
import assert from 'node:assert/strict';
import { getObstacleCollisionBounds, overlapsRunner, sweptOverlapsRunner, canClearObstacle } from '../collision.js';
import { GOON_PROFILES, BOSS_PROFILE, getChaseFormation, getChaseWarning, getFacingYaw, smoothYaw } from '../enemy.js';
import { SHADOW_POWER_DEFINITIONS, createShadowPowerState, activateShadowPower, tickShadowPowerState, getShadowPowerStatus } from '../shadow-powers.js';
import {
  MAP_PLACES, CAMPAIGN_LEVELS, ROUTE_TOTAL_METRES,
  getTutorial, getLevelIntro, getEndingCutscene
} from '../map.js';
import { createMapTilerEmbedUrl, getStoredMapTilerKey, storeMapTilerKey, clearStoredMapTilerKey, MAP_ATTRIBUTION } from '../map-provider.js';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const nativeProjectSettings = read('godot/project.godot');
assert.ok(nativeProjectSettings.includes('config/icon="res://icon.svg"'), 'The native Android package must include its own launcher icon');
assert.ok(nativeProjectSettings.includes('textures/vram_compression/import_etc2_astc=true'), 'Godot Android exports must import ETC2/ASTC-compatible texture variants before headless export');
const nativeAndroidWorkflow = read('.github/workflows/godot-android-apk.yml');
assert.ok(nativeAndroidWorkflow.includes('APKANALYZER=') && nativeAndroidWorkflow.includes('manifest application-id') && nativeAndroidWorkflow.includes('manifest target-sdk'), 'Native APK verification must inspect the manifest with apkanalyzer, not the legacy aapt badging parser');
const nativeHud = read('godot/scripts/hud.gd');
const nativeGame = read('godot/scripts/game.gd');
const nativeReadme = read('godot/README.md');
const nativeSmoke = read('godot/tests/smoke_test_runner.gd');
assert.ok(nativeHud.includes('var safe_chapter := clampi(chapter') && nativeHud.includes('CHAPTER_TITLES[safe_chapter]'), 'Every Story intro title lookup must use the clamped chapter index');
assert.ok(nativeHud.includes('Ignored story completion UI for invalid chapter') && nativeHud.includes('Ignored story reward UI for invalid chapter') && nativeHud.includes('Ignored story failure UI for invalid chapter'), 'Story reward/failure UI must reject invalid chapter indices safely');
assert.ok(nativeReadme.includes('five sequential chapters') && nativeReadme.includes('prepare_character_assets.mjs') && nativeReadme.includes('COMING SOON'), 'Native documentation must describe the five-chapter Story, asset preprocessing and locked Open World accurately');
assert.ok(nativeGame.includes('pending_secret_reward = false') && !nativeGame.includes('pending_secret_reward = true'), 'Native Story must not award a secret-cache bonus without a real cache pickup');
assert.ok(nativeProjectSettings.includes('general/text_to_speech=true'), 'Godot project must enable native TTS support');
const nativeAudio = read('godot/scripts/audio_manager.gd');
assert.ok(['start','jump','slide','coin','chapter_complete','game_over'].every(event => nativeAudio.includes('"'+event+'":')), 'Native Hindi TTS must cover start, jump, slide, coin, chapter completion and game-over events');
assert.ok(nativeAudio.includes('dialogue_last_time[event] = now') && nativeAudio.includes('DIALOGUE_COOLDOWNS_MS') && nativeAudio.includes('DisplayServer.tts_stop()'), 'Native TTS cooldowns must be per-event and pause/mute must stop active speech');
assert.ok(nativeAudio.includes('func get_audio_diagnostics()') && nativeAudio.includes('func set_muted(value: bool)'), 'Native audio runtime must expose testable stream, volume, mute and TTS diagnostics');
assert.ok(nativeAudio.includes('tts_get_voices_for_language("hi")') && nativeAudio.includes('dialogue_voice_id.is_empty()'), 'Native spoken dialogue must select a Hindi voice and skip speech when none is installed');
assert.ok(nativeAudio.includes('roundi(master_gain * 100.0)'), 'Normalized native volume must be converted into Godot TTS percentage units');
assert.ok(nativeGame.includes('_unlock_achievement("chapter_relics", total_collectibles >= 2)') && nativeGame.includes('achievements.erase("secret_finder")'), 'Native achievements must award the real chapter-relic milestone instead of an impossible secret-finder badge');
assert.ok(nativeSmoke.includes('_advance_run_distance') && nativeSmoke.includes('_collect_real_coins') && nativeSmoke.includes('_collide_with_traffic'), 'Native smoke must exercise production distance progression, real Area3D coin pickups and a traffic collision');
assert.ok(!nativeSmoke.includes('game.set("distance"') && !nativeSmoke.includes('game.set("story_coins"') && !nativeSmoke.includes('game.call("_on_coin_collected")'), 'Native smoke must not fake mission completion by mutating distance, Story tokens or private coin handlers');

const fakeMapStorage = {
  values: new Map(),
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; },
  setItem(key, value) { this.values.set(key, String(value)); },
  removeItem(key) { this.values.delete(key); }
};
assert.equal(getStoredMapTilerKey(fakeMapStorage), '');
assert.equal(storeMapTilerKey('test_public_key_123', fakeMapStorage), 'test_public_key_123');
assert.equal(getStoredMapTilerKey(fakeMapStorage), 'test_public_key_123');
const satelliteUrl = new URL(createMapTilerEmbedUrl({key:getStoredMapTilerKey(fakeMapStorage),style:'satellite-v4'}));
assert.equal(satelliteUrl.hostname, 'api.maptiler.com');
assert.equal(satelliteUrl.pathname, '/maps/satellite-v4/');
assert.equal(satelliteUrl.searchParams.get('key'), 'test_public_key_123');
const hybridUrl = new URL(createMapTilerEmbedUrl({key:'test_public_key_123',style:'hybrid-v4'}));
assert.equal(hybridUrl.pathname, '/maps/hybrid-v4/');
assert.throws(() => createMapTilerEmbedUrl({key:'x',style:'unknown'}));
assert.throws(() => storeMapTilerKey('bad key', fakeMapStorage));
assert.equal(clearStoredMapTilerKey(fakeMapStorage), true);
assert.equal(getStoredMapTilerKey(fakeMapStorage), '');
assert.ok(MAP_ATTRIBUTION.includes('OpenStreetMap contributors'));

const exists = path => assert.ok(fs.existsSync(new URL('../' + path, import.meta.url)), 'Missing file: ' + path);

const required = [
  'index.html','style.css','game.js','open-world-controller.js','open-world-session.js','tests/free-roam.mjs','map-provider.js','city-coordinate.js','osm-to-geojson.js','city-world.js','district-streamer.js','scripts/gis/build-lucknow-city.mjs','tests/city-gis.mjs','city-data/manifest.json','city-data/mission-sites.json','city-data/extraction-report.json','update-manager.js','app-version.json','graphics-pipeline.js','environment-textures.js','procedural-geometry.js','retry-logic.js','collision.js','three.module.js','audio-system.js',
  'asset-loader.js','player.js','enemy.js','map.js','ui.js','save.js','object-pool.js','shadow-powers.js','cinematic-scenes.js',
  'GLTFLoader.js','BufferGeometryUtils.js','SkeletonUtils.js',
  'manifest.webmanifest','sw.js','lucknow-run-icon.svg','icon-192.png','icon-512.png',
  'MESHOPT-LICENSE.txt','models/manifest.json','models/README.md','models/animations/rocketbox-anims-male.glb','models/animations/rocketbox-anims-female.glb','models/LICENSE-ROCKETBOX.md','models/LICENSE-ROCKETBOX-THREEJS.md','models/CREDITS-ROCKETBOX.md','meshopt_decoder.module.js','README.md','ASSET-CREDITS.md','OFFLINE-TEST.md',
  'tests/input.mjs','tests/pool.mjs','tests/save.mjs','tests/models.mjs','tests/retry.mjs','tests/updates.mjs',
  'godot/scripts/character_rig_manager.gd','godot/tools/prepare_character_assets.mjs','godot/icon.svg'
];
for (const path of required) exists(path);

const html = read('index.html');
const css = read('style.css');
const game = read('game.js');
const graphics = read('graphics-pipeline.js');
const environment = read('environment-textures.js');
const proceduralGeometry = read('procedural-geometry.js');
const outfits = read('character-outfits.js');
const retry = read('retry-logic.js');
const audio = read('audio-system.js');
const loader = read('asset-loader.js');
const rigManager = read('godot/scripts/character_rig_manager.gd');
const godotQaWorkflow = read('.github/workflows/godot-native-qa.yml');
assert.ok(rigManager.includes('BONE_PARENT_RULES') && rigManager.includes('_validate_bone_hierarchy') && rigManager.includes('hierarchyValid'), 'Godot must validate connected humanoid bone parent relationships');
assert.ok(godotQaWorkflow.includes('node godot/tools/prepare_character_assets.mjs'), 'Godot QA must preprocess compressed GLBs into supported runtime assets');
assert.ok(loader.includes('RIG_BONE_PARENT_RULES') && loader.includes('inspectRigHierarchy') && loader.includes('let ancestor = child.parent') && loader.includes('ancestor === parent'), 'Three.js must validate connected humanoid bone parent relationships');
const player = read('player.js');
const map = read('map.js');
const enemy = read('enemy.js');
const ui = read('ui.js');
const saveModule = read('save.js');
const pool = read('object-pool.js');
const sw = read('sw.js');
const workflow = read('.github/workflows/lucknow-run-qa.yml');
const importWorkflow = read('.github/workflows/import-rocketbox-characters.yml');
const manifest = JSON.parse(read('manifest.webmanifest'));
const modelManifest = JSON.parse(read('models/manifest.json'));
const cinematicModule = read('cinematic-scenes.js');
const shadowModule = read('shadow-powers.js');

for (const id of [
  'game','updateBanner','updateMessage','applyUpdateBtn','dismissUpdateBtn','checkUpdatesBtn','appVersion','loadingScreen','loadingBar','loadingPercent','loadingStatus','loadingRetry',
  'musicVolume','muteAudioBtn','start','pauseBtn','mapPanel','mapOverlay',
  'rushBtn','shieldBtn','magnetBtn','mini','fullMap','cutsceneOverlay',
  'reviveOverlay','reviveBtn','skipRevive','shieldCost','magnetCost','endlessBtn',
  'powerUpgradeState','graphicsQuality','fpsMonitor','cutscene3d','shadowKingBtn','shadowKingStatus','shadowVeilBtn','shadowVeilStatus','phantomDecoyBtn','phantomDecoyStatus','darkPulseBtn','darkPulseStatus'
]) assert.ok(html.includes('id="' + id + '"'), 'Missing HTML id: ' + id);

for (const id of ['data-upgrade="1"','data-upgrade="2"','data-upgrade="3"']) {
  assert.ok(html.includes(id), 'Missing power upgrade control: ' + id);
}
for (const fn of ['preloadGame','move','jump','slide','rush','shield','magnet','openMap','closeMap','start','pause','resume','buyPowerUpgrade']) {
  assert.ok(game.includes('function ' + fn + '(') || game.includes('async function ' + fn + '('), 'Missing game function: ' + fn);
}

assert.ok(game.includes("from './map-provider.js'") && game.includes("from './map.js'"), 'Live map provider integration must be loaded');
assert.ok(html.includes('id="satelliteMapBtn"') && html.includes('id="hybridMapBtn"') && html.includes('id="cityMapFrame"') && html.includes('id="mapTilerKey"'), 'The map overlay must expose route, satellite and hybrid layers');
assert.ok(game.includes('storeMapTilerKey') && game.includes('setMapLayer') && game.includes('createMapTilerEmbedUrl'), 'Satellite and hybrid map layers must be selectable and keyed locally');
assert.ok(sw.includes("'./map-provider.js'"), 'The local map provider module must be in the offline shell cache');
assert.ok(game.includes("import { MAP_PLACES, CAMPAIGN_LEVELS") && game.includes("from './map.js'"));
assert.ok(game.includes("from './asset-loader.js'"));
assert.ok(game.includes("from './player.js'") && game.includes("from './enemy.js'"));
assert.ok(game.includes("from './save.js'") && game.includes("from './object-pool.js'"));
assert.ok(game.includes('createInputController') && game.includes('input.tick()'));
assert.ok(game.includes('swipeThreshold:25') && game.includes('bufferMs:150'));
assert.ok(game.includes('laneDelayMs:60') && game.includes('doubleTapMs:300'));
assert.ok(game.includes('12+runTime*.25') && game.includes('maxSpeed:20') && game.includes('maxSpeed:26') && game.includes('maxSpeed:30'));
assert.ok(game.includes('speed*1.45+Math.random()*6')&&game.includes('Math.max(26,difficultyGap)'), 'Obstacle rows retain a minimum 26m spacing across difficulty settings');
assert.ok(game.includes('box(g,0,-.14,0,11.4,.26,42,M.road)') && game.includes('for(let q=-20;q<=20;q+=8)'), 'Road, sidewalks and lane markings must extend under the runner and camera without a foreground gap');
assert.ok(game.includes('scoreNow()') && game.includes('doubleScoreT=10'), '10-second score boost must affect the score function');
assert.ok(game.includes('rushN=2') && game.includes('rushCD=15') && game.includes('rushFactor=2'), 'Rush must have two charges, a 15-second recharge and 2x speed');
assert.ok(game.includes("selected==='rush'?1.5:1"), 'Arjun must have the longer Rush duration');
assert.ok(game.includes("selected==='shield'?8:5") && game.includes('shieldCD=20'), 'Shield must have 5s/8s durations and 20s recharge');
assert.ok(game.includes("selected==='magnet'?12:8") && game.includes('magnetCD=20'), 'Magnet must have 8s/12s durations and 20s recharge');
assert.ok(game.includes('buyPowerUpgrade') && game.includes('costs=[500,1000,2000]'), 'Sequential power upgrade prices must be implemented');
assert.ok(game.includes('save.endlessUnlocked=true') && game.includes("start(true)"), 'Endless mode must unlock after campaign completion');

assert.equal(CAMPAIGN_LEVELS.length, 6, 'Campaign must have six stages');
assert.deepEqual(CAMPAIGN_LEVELS.map(level => level.length), [800,1000,1200,1400,1600,1800]);
assert.equal(ROUTE_TOTAL_METRES, 7800, 'Six campaign stage lengths must total 7800m');
assert.deepEqual(MAP_PLACES.slice(0,7).map(point => [point[2],point[3]]), [
  [26.831,80.923],[26.847,80.928],[26.866,80.907],[26.869,80.913],
  [26.861,80.913],[26.850,80.949],[26.850,80.999]
], 'All seven supplied Lucknow coordinates must be preserved');
assert.ok(getLevelIntro(1).subtitle.includes('सुबह'));
assert.ok(getLevelIntro(6).subtitle.includes('बारिश'));
assert.ok(getTutorial().text.includes('1.5 सेकंड'));
assert.ok(getEndingCutscene().text.includes('भूरा भाई'));
assert.equal(getLevelIntro(5).storyBeat, 'corrupt-police-reveal', 'Level 5 must reveal the corrupt police officer');
assert.equal(getLevelIntro(6).storyBeat, 'evidence-on-tv', 'Final level must show the pen-drive evidence on TV');
assert.equal(getLevelIntro(1).duration, 10000, 'Every level intro must request a ten-second cinematic');
assert.ok(getEndingCutscene().text.includes('TV पर दिखाते हैं'), 'Campaign ending must explicitly reveal evidence on TV');

assert.ok(game.includes('levelStartDistance') && game.includes('currentLevelLength()'));
assert.ok(!game.includes('LEVEL_LENGTH') && !game.includes('dist>=5000') && !game.includes('routeDistance()>=4200'));
assert.ok(game.includes('turnOpenAt=nextTurn-Math.min(40,speed*1.5)'), 'Shortcut input window must be 1.5 seconds before the turn');
assert.ok(game.includes('dist>=nextTurn-40'), 'Shortcut warning must appear 40m before the turn');
assert.ok(game.includes('Math.round(levelLength(levelStartIndex)*.3)'), 'Shortcut must shorten the stage by 30%');
assert.ok(game.includes('dist<shortcutUntil?[-1.05,1.05]'), 'Shortcut lane must narrow to two lanes');
assert.ok(game.includes("if(turn&&dist>=nextTurn)choose('main')"), 'Missing shortcut selection must default to the main road');
assert.ok(game.includes('bossPasses>=3') && game.includes('warnDrum'), 'Boss must show shadow warnings and require three passes');
assert.ok(game.includes('bikeWarningT=1.5'), 'Bike must warn 1.5 seconds before the lane attack');
assert.ok(game.includes('routeDistance()>=4100') && game.includes('checkpointReached'), 'Police checkpoint must stop the goon chase');
assert.ok(game.includes('stumbles===0') && game.includes('shortcutTaken') && game.includes('currentStars'), 'Three-star rules must be recorded');
assert.ok(game.includes('getTutorial') && game.includes('save.tutorialSeen'), 'Tutorial must appear once and persist');
assert.ok(game.includes("['pit','drain','barrier','barricade','cart','trolley']"));
assert.ok(game.includes("['branch','banner','bamboo','half-shutter']"));
assert.ok(game.includes("'bus'") && game.includes("'tanga'") && game.includes("'cycle'"));
assert.ok(game.includes('const count=laneCount(),safe=Math.floor(Math.random()*count)'), 'Obstacle rows must preserve at least one safe lane in two- and three-lane roads');
assert.ok(game.includes('createObjectPool') && game.includes('coinPool.release'));
assert.ok(game.includes('function ensureRain') && game.includes('function updateRain') && game.includes('updateRain(dt)'));
assert.ok(game.includes('function spawnBurst') && game.includes('updateFx(dt)'));
assert.ok(game.includes('puddleMeshes.forEach(p=>p.visible=w===5)'), 'Rain stage must show wet-road puddles');
assert.ok(game.includes('headlightMaterial') && game.includes('neonMaterial'), 'Vehicle headlights and storefront glow must exist');
assert.ok(game.includes('ACESFilmicToneMapping') && game.includes('shadowMap.enabled=true'));
assert.ok(game.includes('sun.shadow.bias=-.00012') && game.includes('sun.shadow.normalBias=.022') && game.includes('sun.shadow.radius=2.4') && game.includes('shadowSize:1024'), 'High-tier directional shadows must use tuned acne bias, soft PCF radius and a 1024 map');
assert.ok(game.includes('function scheduleResize()') && game.includes('resizeQueued'), 'Viewport and orientation resize events must be coalesced into one animation-frame resize');
assert.ok(game.includes('window.__LUCKNOW_QA_PERF__') && game.includes('rendererMemory'), 'QA must expose real renderer, pixel ratio, drawing buffer and memory measurements');
assert.ok(graphics.includes('state.renderStats.calls') && graphics.includes('captureRenderStats()'), 'Renderer diagnostics must count draw calls across reflection, scene and post-process passes');
assert.ok(game.includes("from './graphics-pipeline.js'") && game.includes('createCinematicGraphics(THREE,renderer,scene,camera)'), 'The existing renderer must use the cinematic graphics pipeline');
assert.ok(retry.includes('RETRYABLE_HTTP_STATUS') && retry.includes('Math.min(5') && retry.includes('timeoutMs'), 'Network retry must be bounded, transient-status-only and timeout-protected');
assert.ok(game.includes('fetchWithRetry(path') && game.includes("'./retry-logic.js'"), 'Startup files must use bounded retry and precache the helper');
assert.ok(loader.includes('fetchWithRetry') && loader.includes('loadGlbWithRetry'), 'GLB and animation downloads must use bounded retry before parsing');
assert.ok(sw.includes('fetchWithRetry') && sw.includes('lucknow-run-r32-city-map-viewer'), 'Service worker must retry transient failures and use the new cache namespace');
const pinnedCheckout = 'actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6';
const pinnedSetupNode = 'actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7';
const pinnedUploadArtifact = 'actions/upload-artifact@b7c566a772e6b6bfb58ed0dc250532a479d7789f # v6';
assert.ok(workflow.includes(pinnedCheckout) && workflow.includes(pinnedSetupNode) && workflow.includes(pinnedUploadArtifact), 'QA workflow actions must retain the reviewed Node 24-compatible major versions using immutable full-SHA pins');
assert.ok(importWorkflow.includes(pinnedCheckout), 'Rocketbox import workflow must retain the reviewed immutable checkout SHA pin');
for (const source of [workflow, importWorkflow]) {
  const refs = source.split('\n').filter(line => line.trimStart().startsWith('uses:')).map(line => line.trim().split(/\s+/)[1]);
  assert.ok(refs.every(ref => /^[^@]+@[0-9a-f]{40}$/.test(ref)), 'Every external GitHub Action must be pinned to a full commit SHA');
}
assert.ok(game.includes('function batchStaticSegment(root)') && game.includes('new THREE.InstancedMesh') && game.includes('staticBatchStats'), 'Static street geometry must be batched into InstancedMesh objects without losing shadow flags');
assert.ok(proceduralGeometry.includes('createFacadeDetailGeometry') && proceduralGeometry.includes('orbitProceduralStatic') && proceduralGeometry.includes('computeVertexNormals') && proceduralGeometry.includes("setAttribute('uv'"), 'Procedural facade geometry must be deterministic, UV-mapped, normal-correct and batchable');
assert.ok(game.includes('createFacadeDetailGeometry(THREE,variant)') && game.includes('procedural-lucknow-facade-details') && game.includes('...facadeDetailGeometries'), 'Generated Lucknow facade details must be integrated into the existing batched city segments');
assert.ok(outfits.includes('createSecondaryClothPanel') && outfits.includes('updateCharacterOutfitPhysics') && outfits.includes('solveClothPair') && outfits.includes('Verlet cloth'), 'Rigged GLB outfits must include pinned, constrained, delta-time secondary cloth');
assert.ok(loader.includes('updateCharacterOutfitPhysics') && loader.includes('clothPreviousWorldPosition') && loader.includes('updateModelAnimations(dt, quality'), 'Cloth must update after the existing GLB animation mixer with motion and quality inputs');
assert.ok(game.includes('updateModelAnimations(dt,graphicsQuality,animationSpeedFactor)') && game.includes('animationSpeedFactor=speed/12'), 'Web cloth solver must receive the selected Low/Medium/High graphics tier');
assert.ok(sw.includes('lucknow-run-r32-city-map-viewer') && sw.includes("'./procedural-geometry.js'"), 'PWA must version and precache the procedural geometry module');
assert.ok(graphics.includes('createPuddleMaterial') && graphics.includes('uReflectionMatrix') && graphics.includes('reflectionTarget'), 'Wet-road puddles must use a camera-projected planar reflection target');
assert.ok(graphics.includes('uBloomStrength') && graphics.includes('bright(vec3 c)') && graphics.includes('uContrast') && graphics.includes('uSaturation'), 'Selective emissive bloom and cinematic color grading must be active');
assert.ok(graphics.includes('makeFogLayer(-22') && graphics.includes('createVolumetricBeam') && graphics.includes('uDensity') && graphics.includes('uDepth') && graphics.includes('smoothstep(12.0, 92.0, uDepth)'), 'Layered atmospheric fog must blend by scene depth and height with streetlight scattering beams');
assert.ok(graphics.includes('finally {') && graphics.includes('reflectionObjects[i].visible = wasVisible[i]') && graphics.includes('renderer.setRenderTarget(oldTarget)'), 'Planar reflection passes must restore hidden meshes and render targets even when a render pass throws');
assert.ok(game.includes('applyEnvironmentSurface(roadMaterial,environmentTextures.asphalt') && game.includes('applyEnvironmentSurface(M.side,environmentTextures.concrete') && game.includes('applyEnvironmentSurface(M.cream,environmentTextures.plaster'), 'Road and architecture materials must bind the generated PBR map sets');
assert.ok(environment.includes('const metal = makeSurface(') && environment.includes('return { asphalt, plaster, brick, timber, concrete, metal }'), 'Procedural PBR set must include a deterministic brushed-metal surface');
assert.ok(game.includes('applyEnvironmentSurface(M.metal,environmentTextures.metal') && game.includes('metalness:.18') && game.includes('clearcoat:.36'), 'Metal props and vehicle paint must use mapped, moderately rough PBR response');
assert.ok(game.includes('windowMaterials') && game.includes('windowVariant=') && game.includes('emissiveMap:texture'), 'City windows and existing Hindi shop signs must use deterministic night emissive materials');
assert.ok(game.includes('windowEmission:windowMaterials.map') && game.includes('signboardEmission:shopSignMaterials.map'), 'Graphics QA must expose active window and sign emissive intensity');
assert.ok(graphics.includes('function setQuality(preset)') && graphics.includes("state.quality === 'low' ? 0.14") && graphics.includes('qualityScale'), 'Bloom and offscreen rendering cost must scale with Low/Medium/High graphics quality');
assert.ok(game.includes('graphics.setQuality(graphicsQuality)'), 'Game graphics preset must propagate to the cinematic post-process pipeline');
assert.ok(game.includes('rainSplashes') && game.includes('lightningFlash') && game.includes('graphics.render({wet:weather===5') && game.includes('screen-space-streaks') && game.includes('gl_PointCoord'), 'Rain must render tapered streak particles, ground splashes, lightning and wet reflections');
assert.ok(game.includes('__LUCKNOW_QA_GRAPHICS__') && game.includes('__LUCKNOW_QA_SET_WEATHER__'), 'Graphics pipeline must expose deterministic QA diagnostics');
assert.ok(sw.includes('lucknow-run-r32-city-map-viewer') && sw.includes("'./graphics-pipeline.js'") && sw.includes("'./environment-textures.js'"), 'PWA must precache both cinematic and procedural PBR graphics modules');
assert.ok(game.includes('adaptivePixelScale') && game.includes('fpsWindowTime') && game.includes('frameTimeAverage') && game.includes('q.pixel*adaptivePixelScale'), 'Adaptive pixel ratio and FPS/frame-time monitoring must be active');
assert.ok(game.includes('adaptiveShadows') && game.includes('Math.max(.42,adaptivePixelScale-.12)') && game.includes('fpsAverage<28') && game.includes('q.shadows&&adaptiveShadows'), 'Low-frame-rate fallback must reduce render scale and temporarily disable shadows without changing the selected quality preset');
assert.ok(game.includes("from './environment-textures.js'") && game.includes('createEnvironmentTextures(THREE,renderer)'), 'The game must create local procedural PBR textures without network dependencies');
assert.ok(['asphalt','plaster','brick','timber','concrete'].every(key => environment.includes(key)), 'The environment texture module must define every shared surface type');
assert.ok(environment.includes('CanvasTexture') && environment.includes('roughnessMap') && environment.includes('normalMap'), 'Generated surfaces must provide albedo, roughness and tangent-space normal maps');
assert.ok(game.includes('environmentTextures.asphalt') && game.includes('environmentTextures.plaster') && game.includes('environmentTextures.brick') && game.includes('environmentTextures.timber') && game.includes('environmentTextures.concrete'), 'Road, facade, brick, timber and sidewalk materials must use the generated PBR surfaces');
assert.ok(game.includes('roadStandardMaterial=new THREE.MeshStandardMaterial') && game.includes('roadHighMaterial=new THREE.MeshPhysicalMaterial') && game.includes("graphicsQuality==='high'?roadHighMaterial:roadStandardMaterial"), 'Low/medium road must use the lighter Standard material; High alone uses the physical clearcoat material');
assert.ok(game.includes('Fog(0x91b6a0,110,180)') && game.includes('PerspectiveCamera(52,1,.1,220)') && game.includes('camera.position.set(0,6.1,15.5)') && game.includes('Math.max(13.5,Math.abs(x))') && game.includes('camera.position.x=safePlayerX') && game.includes('camera.lookAt(safePlayerX,.9,-4.2)') && game.includes('viewport?.width') && game.includes('camera.fov=w>h?58:52'));
assert.ok(game.includes("scene.fog.near=graphicsQuality==='low'?105:115") && game.includes("scene.fog.far=graphicsQuality==='low'?165:180"), 'Level weather must not overwrite the short, light fog range');
assert.ok(game.includes('shopSignLabels') && game.includes('अमीनाबाद बाजार') && game.includes('चौक चिकनकारी') && game.includes('shopSignMaterials') && game.includes('shopArchGeometry'), 'Street storefronts must carry readable Lucknow Hindi signs');
assert.ok(game.includes('getObstacleCollisionBounds') && game.includes('overlapsRunner') && game.includes('canClearObstacle'), 'Obstacle collision must use measured visual bounds and action clearance');
assert.ok(game.includes("trafficSide=oncoming?'oncoming-right':'same-direction-left'") && game.includes('g.rotation.y=oncoming?Math.PI:0'), 'Vehicle orientation must follow left-hand traffic flow');
assert.ok(game.includes('torso.position.y=0') && game.includes('hero.model.position.y=0'), 'Player model pivot and feet must stay on the road');
assert.ok(game.includes('laneDirection=Math.sign') && game.includes('Math.sin(Math.min(1,laneMoveT/.15)*Math.PI)'), 'Lane transitions must include smooth directional lean');
assert.ok(game.includes('setWeather()') && game.includes('weather=levelStartIndex'), 'Stage time/weather must be stage-specific, not random cycling');

assert.ok(game.includes('setGameState') && game.includes("setGameState('crash')"));
assert.ok(game.includes('reviveUsed') && game.includes('save.wallet=bank-fromBank'));
assert.ok(audio.includes('adventure') && audio.includes('chase') && audio.includes('boss') && audio.includes('victory'));
assert.ok(audio.includes('toggleMute') && audio.includes('setMusicVolume') && audio.includes('setRain'));
assert.ok(loader.includes('GLTFLoader') && loader.includes('AnimationMixer') && loader.includes('fallback'));
assert.ok(loader.includes("once('victory'") && loader.includes("'victory'") && game.includes("resultWon?'victory'"), 'Victory must be a rigged bone animation and play after a successful level');
assert.ok(loader.includes("'arjun'") && loader.includes("'meera'") && loader.includes("'kabir'"));
assert.ok(player.includes('Arjun') && player.includes('Meera') && player.includes('Kabir'));
assert.ok(enemy.includes('Pappu') && enemy.includes('Raghu') && enemy.includes('Nadeem') && enemy.includes('Bhura Bhai'));
const straightHeading=getFacingYaw(0,15,0,4.2);
assert.ok(Math.abs(straightHeading-Math.PI/2)<1e-9,'The inspected Rocketbox +X forward axis must face straight down the road toward the player');
for(const targetX of [-2,2]){
  const heading=getFacingYaw(0,15,targetX,4.2),dx=targetX,dz=4.2-15,distance=Math.hypot(dx,dz);
  assert.ok(Math.abs(Math.cos(heading)-dx/distance)<1e-9,'Rocketbox +X forward must align with the player’s world-space X direction');
  assert.ok(Math.abs(-Math.sin(heading)-dz/distance)<1e-9,'Rocketbox +X forward must align with the player’s world-space Z direction');
}
assert.equal(getFacingYaw(0,4.2,0,4.2),null,'Coincident positions must preserve the existing safe heading');
const wrapSafeYaw=smoothYaw(Math.PI-.1,-Math.PI+.1,.1,10);
assert.ok(wrapSafeYaw>Math.PI-.1&&wrapSafeYaw<Math.PI+.1,'Yaw smoothing must cross the +/-PI boundary by the short path');
assert.ok(Math.abs(smoothYaw(0,Math.PI,0,10))<1e-9,'Zero delta time must not rotate the chaser');
const pursuitA=getChaseFormation(0,0,10,3),pursuitB=getChaseFormation(1,0,3,3);
assert.equal(pursuitA.laneIndex,0,'Pursuit formation starts with a deterministic lane slot');
assert.ok(pursuitB.zOffset<2.4&&pursuitB.runScale>1.05,'Goons tighten their stagger and increase run intensity as they approach');
const chaseBefore=getChaseFormation(0,74.9,3,3),chaseAfter=getChaseFormation(0,75.1,3,3);
assert.ok(Math.abs(chaseAfter.laneIndex-chaseBefore.laneIndex)<0.02,'Pursuit lane phase boundaries must not teleport the goons');
assert.equal(getChaseWarning(7),'near');assert.equal(getChaseWarning(5),'close');assert.equal(getChaseWarning(2),'critical');
assert.deepEqual(BOSS_PROFILE.bodyScale,[1.2,1.12,1.18],'Bhura Bhai body scale must match the declared character profile');
assert.ok(game.includes('getChaseFormation')&&game.includes('getChaseWarning'),'Runtime must use the escalating rigged goon pursuit formation');
assert.ok(game.includes("e.root.visible=false;setModelAnimation(e.root,'run')"),'Goon rigs must start hidden until the chase update and receive a run animation before appearing');
assert.ok(game.includes('facePlayer(e.root,dt)')&&game.includes('facePlayer(boss.root,dt,8)')&&game.includes('getWorldPosition(playerWorldPosition)'),'All goons and the approaching boss must steer toward the player using world-space positions');
assert.ok(game.includes('e.root.rotation.y=Math.PI/2')&&game.includes('boss.root.rotation.y=-Math.PI/2'),'Goons and the boss must start with the inspected GLB forward axis aligned to their initial approach directions');
assert.ok(loader.includes('new THREE.AnimationMixer(model)'),'Animation mixers must remain on the GLB child so chase-root yaw is not overwritten by animation clips');
assert.ok(game.includes('smoothYaw(root.rotation.y,desiredYaw,dt,turnSpeed)'),'Chase-root rotation must use wrap-safe smoothed yaw');
assert.ok(enemy.includes('Math.atan2(-dz, dx)')&&enemy.includes('local +Z face normal composes through the Bip01 bone hierarchy'),'Chase yaw must match the inspected Rocketbox GLB +X forward axis');
assert.ok(game.includes("setModelAnimation(instance,ambientAnimation)")&&game.includes("o.userData.ambientAnimation||'idle'"),'Roadside NPCs must use supported native idle/walk/social animations assigned per crowd instance');
assert.ok(game.includes('arcCount>1?Math.sin((arcIndex/(arcCount-1))*Math.PI)*.78:0')&&game.includes('c.userData.baseY??1.1'),'Coin rows must use a smooth vertical arc with stable pooled-coin reset data');
assert.ok(css.includes('bottom:calc(env(safe-area-inset-bottom) + 14px)')&&css.includes('top:max(72px,calc(env(safe-area-inset-top) + 62px))'),'Power tray and hints must respect mobile safe areas and avoid occupying the same bottom strip');
assert.ok(css.includes('top:max(19%,calc(env(safe-area-inset-top) + 82px))')&&css.includes('top:max(29%,calc(env(safe-area-inset-top) + 142px))'),'Toast and route prompt must occupy separate non-blocking vertical bands');
assert.ok(game.includes('modelMixer.timeScale=Math.max(.75,Math.min(1.6,Number(s)||1))'),'Rigged chase animation must apply its intensity multiplier');
assert.ok(game.includes('boss.root.scale.set(BOSS_PROFILE.scale*bossScaleX'),'Bhura Bhai must combine global and body scale instead of overwriting one');
const shadowIds=['shadowKing','shadowVeil','phantomDecoy','darkPulse'];
assert.deepEqual(Object.keys(SHADOW_POWER_DEFINITIONS),shadowIds,'Four distinct Shadow powers must be registered in a stable order');
for(const id of shadowIds){assert.ok(SHADOW_POWER_DEFINITIONS[id].duration>0&&SHADOW_POWER_DEFINITIONS[id].cooldown>0,'Shadow power '+id+' must have a real active duration and cooldown');assert.ok(game.includes("activateShadowPower('"+id+"')"),'Runtime must wire Shadow power '+id);assert.ok(audio.includes(id+': [['),'Audio system must define an original SFX cue for '+id);}
let shadowState=createShadowPowerState();
for(const id of shadowIds){const activated=activateShadowPower(shadowState,id);assert.equal(activated.activated,true,'First activation should succeed for '+id);shadowState=activated.state;assert.equal(getShadowPowerStatus(shadowState,id).active,true,'Power should become active: '+id);assert.equal(activateShadowPower(shadowState,id).reason,'cooldown','Power should enter cooldown after activation: '+id);}
for(let second=0;second<31;second++)shadowState=tickShadowPowerState(shadowState,1);
assert.ok(shadowIds.every(id=>getShadowPowerStatus(shadowState,id).ready),'All Shadow powers should become ready after their cooldown expires');
assert.ok(game.includes('enemyGap=23')&&game.includes('clearBossHazards()')&&game.includes('shadowDecoyLane'),'Shadow King, Dark Pulse and Phantom Decoy must affect live chase state');
assert.ok(game.includes('!kingActive&&!veilActive&&!decoyActive'),'King, Veil and Decoy must suppress goon catch pressure while active');
assert.ok(game.includes('data.ready')||cinematicModule.includes("canvas.dataset.ready = 'true'"),'3D cutscene renderer must expose runtime readiness');

assert.ok(cinematicModule.includes('new THREE.WebGLRenderer')&&cinematicModule.includes('function buildScene')&&cinematicModule.includes("'rain-boss'"),'Chapter scenes must be built with actual Three.js geometry and a WebGL renderer');
assert.ok(html.includes('id="cutscene3d"')&&game.includes("createCinematicStage($('cutscene3d'))")&&game.includes("cinematicStage?.render(elapsed)"),'Cutscene story cards must render the live 3D stage');
assert.ok(game.includes("'./shadow-powers.js','./cinematic-scenes.js'"),'PWA startup preload must include the power and cinematic modules');
assert.ok(sw.includes('lucknow-run-r32-city-map-viewer')&&sw.includes("'./shadow-powers.js'")&&sw.includes("'./cinematic-scenes.js'"),'Offline cache must include the new Shadow and 3D scene modules');
assert.ok(getTutorial().text.includes('Shadow King')&&getTutorial().text.includes('Phantom Decoy'),'Tutorial must describe the new enemy-specific powers');

assert.ok(ui.includes('activeCutscene') && ui.includes('clearTimeout(timer)') && ui.includes('cancelCutscene'), 'Cutscene framework must prevent duplicate timers and support clean cancellation');
assert.ok(map.includes('duration: 10000') && map.includes('corrupt-police-reveal') && map.includes('evidence-on-tv'), 'Level intros must provide ten-second story beats including the L5 corrupt-police twist and TV evidence ending');
assert.ok(game.includes("modelKey='arjun'"), 'Crowd helper default must resolve to a manifest-declared GLB rather than missing pedestrian.glb');
assert.ok(saveModule.includes('lucknow-run-v1') && saveModule.includes('levelStars') && saveModule.includes('powerUpgrade') && saveModule.includes('endlessUnlocked'));
assert.ok(pool.includes('acquire(') && pool.includes('release(') && pool.includes('freeSet') && pool.includes('onDiscard'), 'Object pool must track free objects and dispose overflow items safely');
assert.ok(!/https?:\/\/(?!localhost)/.test(game), 'Game JS must not require remote assets');
assert.ok(!/from\s+['"]three['"]/.test(loader), 'GLTF loader must use the vendored local Three.js module');

assert.equal(manifest.display, 'standalone');
assert.equal(manifest.orientation, 'any', 'Installable PWA must permit both portrait and landscape layouts');
assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
assert.ok(Array.isArray(modelManifest.available));
assert.deepEqual([...modelManifest.available].sort(), ['arjun','bike-rider','boss-bhura','goon-1','goon-2','goon-3','kabir','meera'].sort());
assert.equal(modelManifest.license, 'MIT');
assert.ok(modelManifest.rig.minJointCount >= 80);
assert.ok(modelManifest.files.every(file => file.joints >= 80 && file.extensions.includes('EXT_meshopt_compression') && file.extensions.includes('EXT_texture_webp')));
assert.ok(loader.includes('setMeshoptDecoder(MeshoptDecoder)') && loader.includes('MeshoptDecoder.ready'));
assert.deepEqual([...loader.match(/export const MODEL_KEYS = \[(.*?)\];/)?.[1].matchAll(/'([^']+)'/g)||[]].map(match=>match[1]).sort(), [...modelManifest.available].sort(), 'Runtime loader must load every manifest-declared human model');
assert.ok(game.includes("stumbleT>0?'stumble':jumpT>0?(jumpT>.35?'jump':'fall'):slideT>0?'slide':landT>0?'land':recoveryT>0?'recovery':laneTurnT>0?(laneTurnDirection<0?'turn_left':'turn_right'):'run'"), 'Player must drive stumble, rising/falling jump phases, slide, landing, recovery and lane-turn AnimationMixer states');
assert.ok(loader.includes('collectFaceMorphs(model)') && loader.includes('updateCharacterFace(root, dt, quality)') && loader.includes('AK_09_EyeBlinkLeft') && loader.includes('AK_25_JawOpen'), 'Three.js must drive facial blink, gaze and jaw morphs on the imported skinned face');
assert.ok(loader.includes("const land = once('land'") && loader.includes("'jump','land','slide'"), 'Three.js must include a bone-driven landing transition');
assert.ok(loader.includes('manifest.animations?.[gender]?.file') && loader.includes('makeProceduralClips') && loader.includes('stripRootTravel'), 'Manifest-driven shared Rocketbox clips and procedural recovery states must be wired');
assert.ok(loader.includes('canonicalBoneName') && loader.includes('Bip01[ _]Pelvis\\.position'), 'Rocketbox bone names must survive GLTFLoader sanitization and root-motion stripping');
assert.ok(loader.includes('getModelDebugInfo') && game.includes('__LUCKNOW_QA_ANIMATE__') && game.includes('__LUCKNOW_QA_MODELS__') && game.includes('__LUCKNOW_QA_CREATE_MODEL__'));
assert.ok(loader.includes('updateModelAnimations(dt, quality = \'medium\', speedFactor = 1)') && loader.includes('setEffectiveTimeScale(baseSpeed * safeSpeed)') && game.includes('updateModelAnimations(dt,graphicsQuality,animationSpeedFactor)'), 'Three.js animation playback rate must track gameplay run speed');
assert.ok(game.includes("const crowdAnimations=['idle','idle_breathe','idle_look_around','walk','phone_text','talk','wave']") && game.includes('setModelAnimation(instance,ambientAnimation)') && game.includes("o.userData.ambientAnimation||'idle'"), 'Roadside crowd must use varied native ambient clips instead of synchronized run cycles');
assert.ok(!game.includes("setModelAnimation(instance,'run')") && !game.includes("o.userData.phase%4)*.04,'run'"), 'Crowd ambient animation must not be overwritten by the retired run-only controller');
assert.ok(game.includes('lastTurnLane:index') && game.includes('e.turnTimer=.72') && game.includes("e.turnDirection<0?'turn_left':'turn_right'"), 'Goons must blend into turn clips when pursuit lanes change');
assert.ok(game.includes("setModelAnimation(boss.root,'throw')") && game.includes("bossActionT>0?'throw':'run'") && game.includes("setModelAnimation(boss.root,'victory')"), 'Boss must animate its throw, return to run and finish with a visible victory pose');
assert.ok(game.includes('scene.remove(w.mesh);w.mesh.geometry.dispose();w.mesh.material.dispose();'), 'Boss victory must dispose warning meshes through their mesh child safely');
assert.ok(game.includes("setModelAnimation(rider,'ride')") && game.includes("animateHuman(bike.rider,elapsed,1.25,'ride')"), 'Bike rider must use its own riding cycle');
assert.ok(game.includes('__LUCKNOW_QA_SPAWN_OBSTACLE__') && game.includes('__LUCKNOW_QA_SET_WALLET__'), 'QA-only collision triggers must exercise gameplay animation outcomes without changing normal controls');
assert.ok(game.includes("caught?'catch':'fall'"), 'Caught runs must play the rigged catch action instead of a missing death state');
assert.ok(game.includes('input.clear();'), 'Starting or restarting a run must clear buffered gestures');
assert.ok(game.includes('__LUCKNOW_QA_CLEAR_INPUT__=()=>{input.clear();return true;}'), 'Browser pointer fixtures must have a test-only way to reset buffered input without altering production debounce');
assert.ok(game.includes('sweptOverlapsRunner(') && game.includes('previousZ:o.userData.previousZ'), 'Live obstacle collision must detect swept intersections between frames');
assert.ok(game.includes('__LUCKNOW_QA_SPAWN_COIN__') && game.includes('__LUCKNOW_QA_SPAWN_PICKUP__') && game.includes('__LUCKNOW_QA_SET_PROGRESS__') && game.includes('__LUCKNOW_QA_BOSS_PASS__'), 'Gameplay QA must expose deterministic coin, pickup, campaign and boss fixtures');
assert.ok(player.includes('lastTap = 0') && player.includes('lastLane = -Infinity'), 'Input clear must reset double-tap timing and lane debounce state');
assert.ok(game.includes("function pause(){if(state!=='play')return;input.clear();") && game.includes("async function finish(win){\n if(state!=='play')return;\n input.clear();"), 'Pause, finish and home transitions must clear buffered input');
assert.ok(game.includes('if(!qaDisableRandomSpawns){spawn-=dt;') && game.includes('__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__'), 'QA can suppress random obstacle rows without disabling injected collisions');
assert.ok(game.includes('__LUCKNOW_QA_GAMEPLAY__') && game.includes('warnings:bossWarnings.length') && game.includes('__LUCKNOW_QA_SET_DISTANCE__'), 'Gameplay QA exposes live boss warning and distance state');
assert.ok(game.includes('const laneX=lanePosition(c.userData.lane)') && game.includes('else c.position.x=laneX'), 'Magnet attraction accumulates across frames and resets only when inactive');
assert.ok(loader.includes('activeActionRunning') && loader.includes('animationActions: Object.fromEntries') && loader.includes('getEffectiveWeight()') && loader.includes('other.fadeOut(0.14)') && loader.includes('action.reset().fadeIn(0.14).play()') && loader.includes('modelPoseBones') && loader.includes('bonePose'), 'Character diagnostics must expose live action weights and real cross-fade blending');
assert.ok(loader.includes('inspectSkinBindings') && loader.includes('invalidInfluences') && loader.includes('invalidWeights') && loader.includes('negativeWeights') && loader.includes('nonNormalizedVertices') && loader.includes('modelSkinBinding'), 'Runtime loader must reject invalid joints, non-finite/negative weights, unweighted vertices and non-normalized skin weights');
assert.ok(loader.includes("once('turn_left'") && loader.includes("once('turn_right'"), 'Both lane-turn animation clips must exist');
assert.ok(game.includes('laneTurnT=.72') && game.includes("laneTurnT>0?(laneTurnDirection<0?'turn_left':'turn_right')"), 'Lane changes must drive real turn animation states');
const allowedModels = new Set(['hero','goon','bike','auto','car','cow','pedestrian','boss','arjun','meera','kabir','goon-1','goon-2','goon-3','boss-bhura','bike-rider']);
for (const name of modelManifest.available) {
  assert.ok(allowedModels.has(name), 'Unknown model key: ' + name);
  exists('models/' + name + '.glb');
}
for (const name of allowedModels) assert.ok(sw.includes("'" + name + "'"), 'Service worker cannot cache optional model slot: ' + name);
for (const path of ['audio-system.js','asset-loader.js','character-outfits.js','player.js','enemy.js','map.js','ui.js','save.js','object-pool.js','GLTFLoader.js','BufferGeometryUtils.js','SkeletonUtils.js','three.module.js','icon-192.png','icon-512.png','manifest.webmanifest','models/manifest.json']) {
  assert.ok(sw.includes('./' + path), 'Not precached: ' + path);
}
assert.ok(sw.includes('lucknow-run-r32-city-map-viewer'), 'PWA cache version must bump when graphics or offline assets change');
assert.ok(sw.includes("'./collision.js'"), 'Offline PWA must precache the collision module');
for (const path of ['./meshopt_decoder.module.js','./MESHOPT-LICENSE.txt','./models/animations/rocketbox-anims-male.glb','./models/animations/rocketbox-anims-female.glb','./models/LICENSE-ROCKETBOX.md','./models/LICENSE-ROCKETBOX-THREEJS.md','./models/CREDITS-ROCKETBOX.md']) assert.ok(sw.includes(path), 'Offline PWA must cache: '+path);
assert.ok(html.includes('<script type="module" src="./update-manager.js"></script>'),'The game shell must load its dedicated update manager');
const updateManager=read('update-manager.js');
const appVersion=JSON.parse(read('app-version.json'));
assert.equal(appVersion.version,'1.0.2','The app release version must match package.json');
assert.ok(updateManager.includes('registration.update()')&&updateManager.includes('controllerchange'),'The update manager must check for new workers and safely reload after activation');
assert.ok(updateManager.includes('applyUpdateBtn')&&updateManager.includes('dismissUpdateBtn')&&updateManager.includes('checkUpdatesBtn'),'Players must be able to apply, defer and manually check updates');
assert.ok(sw.includes("event.data?.type === 'SKIP_WAITING'")&&!sw.slice(0,sw.indexOf("self.addEventListener('message'")).includes('self.skipWaiting()'),'An installed update must wait for player approval instead of replacing a live session automatically');
assert.ok(sw.includes("url.pathname.endsWith('/app-version.json')")&&sw.includes("'./update-manager.js'")&&sw.includes("'./app-version.json'"),'The service worker must precache the update manager and refresh version metadata network-first');
assert.ok(css.includes('.updateBanner')&&css.includes('#checkUpdatesBtn'),'The update prompt must be styled and responsive');
assert.ok(html.includes('id="appVersion"'),'The app version must be visible in the game menu');
assert.ok(html.includes('id="openWorldBtn"')&&html.includes('id="freeRoamControls"')&&html.includes('data-move-x'),'The playable free-roam prototype must expose a launch button and touch movement controls');
assert.ok(game.includes('createFreeRoamController')&&game.includes("state==='free-roam'")&&game.includes('enterFreeRoam'),'The game scene must wire free-roam movement without replacing campaign mode');
assert.ok(sw.includes("'./open-world-controller.js'"),'The free-roam controller must be cached for offline use');
assert.ok(css.includes('.loadingScreen') && css.includes('#musicVolume') && css.includes('.upgradePanel'));
assert.ok(css.includes('100dvh') && css.includes('safe-area-inset-bottom') && css.includes('safe-area-inset-top') && css.includes('safe-area-inset-left') && css.includes('safe-area-inset-right'));

const sampleBounds=getObstacleCollisionBounds({x:1.4,y:1.2,z:2.1},0);
assert.ok(overlapsRunner({obstacleX:0,obstacleZ:4.2,playerX:0,playerZ:4.2,bounds:sampleBounds}));
assert.ok(!overlapsRunner({obstacleX:2.5,obstacleZ:4.2,playerX:0,playerZ:4.2,bounds:sampleBounds}));
assert.ok(canClearObstacle({kind:'jump',height:1.2,jumpHeight:1.0,jumpActive:true}));
assert.ok(!canClearObstacle({kind:'jump',height:1.2,jumpHeight:.2,jumpActive:true}));
const thinBranchBounds=getObstacleCollisionBounds({x:1.8,y:.38,z:.34},0);
assert.ok(sweptOverlapsRunner({obstacleX:0,previousZ:4.2,obstacleZ:4.75,playerX:0,playerZ:4.2,bounds:thinBranchBounds}), 'Swept collision must catch a thin obstacle crossing between frames');
assert.ok(!sweptOverlapsRunner({obstacleX:5,previousZ:4.2,obstacleZ:4.75,playerX:0,playerZ:4.2,bounds:thinBranchBounds}), 'Swept collision must still respect horizontal bounds');
assert.ok(!sweptOverlapsRunner({obstacleX:0,previousZ:2.5,obstacleZ:3.0,playerX:0,playerZ:4.2,bounds:thinBranchBounds}), 'Swept collision must ignore obstacles that do not reach the player depth');
assert.ok(canClearObstacle({kind:'slide',height:2.1,slideActive:true}));
assert.ok(canClearObstacle({kind:'dodge',height:1.5,rushActive:true}));
console.log('Lucknow Run QA PASS: campaign, controls, powers, boss, graphics, PWA, measured collision bounds and GLB manifest. Binary checks run in tests/models.mjs.');
