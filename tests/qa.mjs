import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const exists = path => assert.ok(fs.existsSync(new URL('../' + path, import.meta.url)), 'Missing file: ' + path);

const required = [
  'index.html','style.css','game.js','three.module.js','audio-system.js',
  'asset-loader.js','GLTFLoader.js','BufferGeometryUtils.js','SkeletonUtils.js',
  'manifest.webmanifest','sw.js','lucknow-run-icon.svg','icon-192.png','icon-512.png',
  'models/manifest.json','models/README.md','README.md','ASSET-CREDITS.md','OFFLINE-TEST.md'
];
for (const path of required) exists(path);

const html = read('index.html');
const css = read('style.css');
const game = read('game.js');
const audio = read('audio-system.js');
const loader = read('asset-loader.js');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));
const modelManifest = JSON.parse(read('models/manifest.json'));

for (const id of [
  'game','loadingScreen','loadingBar','loadingPercent','loadingStatus','loadingRetry',
  'musicVolume','muteAudioBtn','start','pauseBtn','mapPanel','mapOverlay',
  'rushBtn','shieldBtn','magnetBtn','mini','fullMap'
]) assert.ok(html.includes('id="' + id + '"'), 'Missing HTML id: ' + id);

for (const fn of ['preloadGame','move','jump','slide','rush','shield','magnet','openMap','closeMap','start','pause','resume']) {
  assert.ok(game.includes('function ' + fn + '('), 'Missing game function: ' + fn);
}
for (const marker of ['createAudioSystem','loadOptionalModels','setModelAnimation','updateModelAnimations','AudioContext','loadingReady']) {
  assert.ok(game.includes(marker) || audio.includes(marker) || loader.includes(marker), 'Missing integration marker: ' + marker);
}
assert.ok(game.includes("import { createAudioSystem } from './audio-system.js'"));
assert.ok(game.includes("from './asset-loader.js'"));
assert.ok(game.includes('function completeBoot()') && game.includes("onclick=async()=>{if(await preloadGame())completeBoot();}"), 'Loading retry must continue boot after successful recovery');
assert.ok(audio.includes('adventure') && audio.includes('chase') && audio.includes('boss') && audio.includes('victory'));
assert.ok(audio.includes('toggleMute') && audio.includes('setMusicVolume') && audio.includes('setRain'));
assert.ok(loader.includes('GLTFLoader') && loader.includes('AnimationMixer') && loader.includes('fallback'));
assert.ok(!/https?:\/\/(?!localhost)/.test(game), 'Game JS must not require remote assets');
assert.ok(!/from\s+['"]three['"]/.test(loader), 'GLTF loader must use the vendored local Three.js module');

assert.equal(manifest.display, 'standalone');
assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
assert.ok(Array.isArray(modelManifest.available));
const allowedModels = new Set(['hero','goon','bike','auto','car','cow','pedestrian','boss']);
for (const name of modelManifest.available) assert.ok(allowedModels.has(name), 'Unsafe/unknown model key: ' + name);

for (const path of required) {
  if (['README.md','ASSET-CREDITS.md','OFFLINE-TEST.md'].includes(path)) {
    assert.ok(sw.includes('./' + path), 'Not precached by service worker: ' + path);
  }
}
for (const path of ['audio-system.js','asset-loader.js','GLTFLoader.js','BufferGeometryUtils.js','SkeletonUtils.js','three.module.js','icon-192.png','icon-512.png','manifest.webmanifest']) {
  assert.ok(sw.includes('./' + path), 'Not precached: ' + path);
}
assert.ok(html.includes("navigator.serviceWorker.register('./sw.js')"));
assert.ok(css.includes('.loadingScreen') && css.includes('#musicVolume'));
assert.ok(css.includes('.loadingBar'));

console.log('Lucknow Run QA PASS: required files, UI hooks, local modules, PWA manifests, audio/model integration and offline precache list.');
