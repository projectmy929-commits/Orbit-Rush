import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const exists = path => assert.ok(fs.existsSync(new URL('../' + path, import.meta.url)), 'Missing file: ' + path);

const required = [
  'index.html','style.css','game.js','three.module.js','audio-system.js',
  'asset-loader.js','player.js','enemy.js','map.js','ui.js','save.js','object-pool.js','GLTFLoader.js','BufferGeometryUtils.js','SkeletonUtils.js',
  'manifest.webmanifest','sw.js','lucknow-run-icon.svg','icon-192.png','icon-512.png',
  'models/manifest.json','models/README.md','README.md','ASSET-CREDITS.md','OFFLINE-TEST.md'
];
for (const path of required) exists(path);

const html = read('index.html');
const css = read('style.css');
const game = read('game.js');
const audio = read('audio-system.js');
const loader = read('asset-loader.js');
const player = read('player.js');
const enemy = read('enemy.js');
const mapModule = read('map.js');
const ui = read('ui.js');
const saveModule = read('save.js');
const pool = read('object-pool.js');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));
const modelManifest = JSON.parse(read('models/manifest.json'));

for (const id of [
  'game','loadingScreen','loadingBar','loadingPercent','loadingStatus','loadingRetry',
  'musicVolume','muteAudioBtn','start','pauseBtn','mapPanel','mapOverlay',
  'rushBtn','shieldBtn','magnetBtn','mini','fullMap','cutsceneOverlay','reviveOverlay','reviveBtn','skipRevive'
]) assert.ok(html.includes('id="' + id + '"'), 'Missing HTML id: ' + id);

for (const fn of ['preloadGame','move','jump','slide','rush','shield','magnet','openMap','closeMap','start','pause','resume']) {
  assert.ok(game.includes('function ' + fn + '('), 'Missing game function: ' + fn);
}
for (const marker of ['createAudioSystem','loadOptionalModels','setModelAnimation','updateModelAnimations','AudioContext','loadingReady']) {
  assert.ok(game.includes(marker) || audio.includes(marker) || loader.includes(marker), 'Missing integration marker: ' + marker);
}
assert.ok(game.includes("import { createAudioSystem } from './audio-system.js'"));
assert.ok(game.includes("from './asset-loader.js'"));
assert.ok(game.includes("from './player.js'") && game.includes("from './enemy.js'"));
assert.ok(game.includes("from './map.js'") && game.includes("from './ui.js'"));
assert.ok(game.includes("from './save.js'") && game.includes("from './object-pool.js'"));
assert.ok(game.includes('createInputController') && game.includes('input.tick()'));
assert.ok(game.includes('swipeThreshold:25') && game.includes('bufferMs:150'));
assert.ok(game.includes('laneDelayMs:150') && game.includes('doubleTapMs:300'));
assert.ok(game.includes('12+runTime*.25') && game.includes('maxSpeed:20') && game.includes('maxSpeed:26') && game.includes('maxSpeed:30'));
assert.ok(game.includes('speed*1.1+Math.random()*5'));
assert.ok(game.includes('runCoins*10'));
assert.ok(game.includes('const LEVEL_LENGTH=650,LEVEL_COUNT=places.length-1'));
assert.ok(game.includes('if(dist>=LEVEL_LENGTH)'), 'Each campaign level must finish at its own area boundary');
assert.ok(game.includes('dist=Math.min(LEVEL_LENGTH-90,dist+90)'), 'Risky shortcut must advance the route by 90m');
assert.ok(game.includes('routeDistance()>=4200'), 'Boss encounter must be reserved for the final area');
assert.ok(game.includes('const finalArea=levelStartIndex===LEVEL_COUNT-1'));
assert.ok(game.includes("name==='गोमती नगर पुलिस स्टेशन'"), 'Final safe-zone landmark must exist');
assert.ok(game.includes('if(levelStartIndex===LEVEL_COUNT-1)spawnLandmark(7)'), 'Final level must spawn the police station landmark');
assert.ok(game.includes('eg/(LEVEL_LENGTH*LEVEL_COUNT)*7'), 'Chase markers must use the full seven-area route scale');
assert.ok(game.includes('Fog(0x91b6a0,250,680)'), 'Default fog must not hide the road too early');
assert.ok(game.includes("far=graphicsQuality==='low'?600:680"), 'Fog distance must remain visible in every quality mode');
assert.ok(game.includes("camera.lookAt(hero.root.position.x*.2,.5,-12)"), 'Runner camera must frame more road and less sky');
assert.ok(game.includes('missions[1].progress=routeDistance()'));
assert.ok(!game.includes('dist>=5000'), 'The game must not force every level to replay the full 5000m route');
assert.ok(game.includes('jumpT=.7') && game.includes('slideT=.7') && game.includes('Math.sin((.7-jumpT)/.7*Math.PI)*1.7'));
assert.ok(game.includes('reviveUsed') && game.includes('save.wallet=bank-fromBank') && game.includes('runCoins=Math.max(0,runCoins-fromRun)'));
assert.ok(game.includes("['auto','erickshaw','car'].includes(o.userData.type)"));
assert.ok(game.includes("['pit','barrier','cart']") && game.includes("['branch','banner','bamboo']"));
assert.ok(game.includes('createObjectPool') && game.includes('coinPool.release'));
assert.ok(game.includes('getLevelIntro') && game.includes('getAreaCutscene') && game.includes('getEndingCutscene'));
assert.ok(game.includes('setGameState') && game.includes("setGameState('crash')"));
assert.ok(!game.includes('init();init();'), 'Game init must run exactly once');
assert.ok(game.includes('function completeBoot()') && game.includes("onclick=async()=>{if(await preloadGame())completeBoot();}"), 'Loading retry must continue boot after successful recovery');
assert.ok(audio.includes('adventure') && audio.includes('chase') && audio.includes('boss') && audio.includes('victory'));
assert.ok(audio.includes('toggleMute') && audio.includes('setMusicVolume') && audio.includes('setRain'));
assert.ok(loader.includes('GLTFLoader') && loader.includes('AnimationMixer') && loader.includes('fallback'));
assert.ok(loader.includes("'arjun'") && loader.includes("'meera'") && loader.includes("'kabir'"));
assert.ok(player.includes('Arjun') && player.includes('Meera') && player.includes('Kabir'));
assert.ok(player.includes('swipeThreshold') && player.includes('bufferMs') && player.includes('doubleTapMs'));
assert.ok(enemy.includes('Pappu') && enemy.includes('Raghu') && enemy.includes('Nadeem') && enemy.includes('Bhura Bhai'));
assert.ok(mapModule.includes('पेन ड्राइव') && mapModule.includes('गोमती नगर पुलिस स्टेशन'));
assert.ok(ui.includes('data-cutscene-skip'));
assert.ok(saveModule.includes('lucknow-run-v1') && saveModule.includes('settings'));
assert.ok(pool.includes('acquire(') && pool.includes('release('));
assert.ok(!/https?:\/\/(?!localhost)/.test(game), 'Game JS must not require remote assets');
assert.ok(!/from\s+['"]three['"]/.test(loader), 'GLTF loader must use the vendored local Three.js module');

assert.equal(manifest.display, 'standalone');
assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
assert.ok(Array.isArray(modelManifest.available));
const allowedModels = new Set(['hero','goon','bike','auto','car','cow','pedestrian','boss','arjun','meera','kabir','goon-1','goon-2','goon-3','boss-bhura','bike-rider']);
for (const name of modelManifest.available) assert.ok(allowedModels.has(name), 'Unsafe/unknown model key: ' + name);
for (const name of allowedModels) assert.ok(sw.includes("'" + name + "'"), 'Service worker cannot cache optional model slot: ' + name);

for (const path of required) {
  if (['README.md','ASSET-CREDITS.md','OFFLINE-TEST.md'].includes(path)) {
    assert.ok(sw.includes('./' + path), 'Not precached by service worker: ' + path);
  }
}
for (const path of ['audio-system.js','asset-loader.js','player.js','enemy.js','map.js','ui.js','save.js','object-pool.js','GLTFLoader.js','BufferGeometryUtils.js','SkeletonUtils.js','three.module.js','icon-192.png','icon-512.png','manifest.webmanifest']) {
  assert.ok(sw.includes('./' + path), 'Not precached: ' + path);
}
assert.ok(html.includes("navigator.serviceWorker.register('./sw.js')"));
assert.ok(css.includes('.loadingScreen') && css.includes('#musicVolume'));
assert.ok(css.includes('.loadingBar'));

// A declared model must exist as a real GLB; never let an empty or fictional slot pass as installed.
for (const name of modelManifest.available) exists('models/' + name + '.glb');
assert.ok(modelManifest.available.length === 0 || modelManifest.available.every(name => allowedModels.has(name)), 'Only known, explicitly declared GLB models may be loaded');
assert.ok(loader.includes("fetch('./models/manifest.json'"), 'Model manifest must be fetched before loading optional GLBs');
assert.ok(loader.includes("status: 'fallback'"), 'Missing models must use an explicit fallback path');
assert.ok(game.includes('new THREE.MeshStandardMaterial'), 'Environment materials must use PBR MeshStandardMaterial');
assert.ok(game.includes('ACESFilmicToneMapping') && game.includes('shadowMap.enabled=true'), 'ACES tone mapping and shadow pipeline must remain enabled');
assert.ok(game.includes('proceduralTexture(') && game.includes('roadTexture') && game.includes('wallTexture'), 'Road and wall textures must remain configured');
assert.ok(game.includes('function setWeather()') && game.includes('weather%3') && game.includes('sun.intensity'), 'Day/sunset/night lighting states must remain configured');

console.log('Lucknow Run QA PASS: required files, UI hooks, local modules, PWA manifests, audio/model integration and offline precache list.');
