import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as cloneSkeleton } from './SkeletonUtils.js';

export const MODEL_KEYS = ['hero','goon','bike','auto','car','cow','pedestrian','boss','arjun','meera','kabir','goon-1','goon-2','goon-3','boss-bhura','bike-rider'];
const originals = new Map();
const active = new Set();
const loader = new GLTFLoader();

const CHARACTER_TINTS = Object.freeze({ arjun: 0xc96e3e, meera: 0x287c79, kabir: 0x454b69, 'goon-1': 0x6c3932, 'goon-2': 0x344b43, 'goon-3': 0x34394d, 'bike-rider': 0x353b38, 'boss-bhura': 0x171717 });

function targetHeightFor(key) { return key === 'boss-bhura' ? 2.05 : key === 'bike-rider' ? 1.82 : 1.86; }

function cloneMaterialsAndTint(scene, key) {
  const owned = [], tint = CHARACTER_TINTS[key];
  scene.traverse(node => {
    if (!node.isMesh || !node.material) return;
    const cloneOne = material => {
      const copy = material.clone();
      if (tint !== undefined && copy.color) copy.color.setHex(tint);
      if ('roughness' in copy) copy.roughness = Math.max(.48, copy.roughness ?? .72);
      if ('metalness' in copy) copy.metalness = Math.min(.22, copy.metalness ?? 0);
      copy.needsUpdate = true; owned.push(copy); return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(cloneOne) : cloneOne(node.material);
  });
  return owned;
}

function fitToRunner(scene, targetHeight = 1.86) {
  const bounds = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  bounds.getSize(size);
  if (Number.isFinite(size.y) && size.y > 0.001) {
    scene.scale.multiplyScalar(targetHeight / size.y);
  }
  const fitted = new THREE.Box3().setFromObject(scene);
  scene.position.y -= fitted.min.y;
  scene.traverse(node => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if ('envMapIntensity' in mat) mat.envMapIntensity = 0.8;
        }
      }
    }
  });
}

export async function loadOptionalModels(onProgress = () => {}) {
  const result = { loaded: [], fallback: [], errors: [] };
  let manifest = { available: [] };
  try {
    const response = await fetch('./models/manifest.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('models/manifest.json HTTP ' + response.status);
    manifest = await response.json();
  } catch (error) {
    result.errors.push(String(error));
  }
  const declared = new Set(Array.isArray(manifest.available) ? manifest.available : []);
  let done = 0;
  for (const key of MODEL_KEYS) {
    if (!declared.has(key)) {
      result.fallback.push(key);
      done++;
      onProgress({ done, total: MODEL_KEYS.length, key, status: 'fallback' });
      continue;
    }
    const path = './models/' + key + '.glb';
    try {
      // GET is intercepted by the service worker's offline cache; HEAD is not.
      const gltf = await new Promise((resolve, reject) => {
        loader.load(path, resolve, event => {
          onProgress({
            done,
            total: MODEL_KEYS.length,
            key,
            status: 'downloading',
            loadedBytes: event.loaded || 0,
            totalBytes: event.total || 0
          });
        }, reject);
      });
      fitToRunner(gltf.scene, targetHeightFor(key));
      originals.set(key, { scene: gltf.scene, animations: gltf.animations || [] });
      result.loaded.push(key);
      done++;
      onProgress({ done, total: MODEL_KEYS.length, key, status: 'loaded' });
    } catch (error) {
      result.fallback.push(key);
      result.errors.push(key + ': ' + String(error));
      done++;
      onProgress({ done, total: MODEL_KEYS.length, key, status: 'fallback' });
    }
  }
  return result;
}

export function makeModelInstance(key, parent, scale = 1) {
  const source = originals.get(key);
  if (!source) return null;
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  parent.add(root);
  const model = cloneSkeleton(source.scene);
  const ownedMaterials = cloneMaterialsAndTint(model, key);
  root.add(model);
  root.userData.modelMixer = new THREE.AnimationMixer(model);
  root.userData.modelClips = source.animations;
  root.userData.modelActions = new Map();
  root.userData.modelCurrentAction = '';
  root.userData.modelKey = key;
  root.userData.ownedMaterials = ownedMaterials;
  active.add(root);
  setModelAnimation(root, 'run');
  return root;
}

export function setModelAnimation(root, name = 'run') {
  if (!root?.userData?.modelMixer) return false;
  const clips = root.userData.modelClips || [];
  const requested = String(name).toLowerCase();
  const aliases = { stumble: 'fall', caught: 'death', catch: 'death', capture: 'death' };
  const key = aliases[requested] || requested;
  // Source GLBs have no slide clip; game.js applies a crouch transform with run continuing.
  if (requested === 'slide') return false;
  const clip = clips.find(item => item.name.toLowerCase() === key) ||
    clips.find(item => item.name.toLowerCase().includes(key)) ||
    (key !== 'run' ? clips.find(item => item.name.toLowerCase().includes('run')) : null);
  if (!clip) return false;
  const ud = root.userData;
  let action = ud.modelActions.get(clip.name);
  if (!action) {
    action = ud.modelMixer.clipAction(clip);
    const once = ['jump','fall','death'].includes(clip.name.toLowerCase());
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = once;
    ud.modelActions.set(clip.name, action);
  }
  if (ud.modelCurrentAction !== clip.name) {
    for (const other of ud.modelActions.values()) if (other !== action) other.fadeOut(0.12);
    action.reset().fadeIn(0.12).play();
    ud.modelCurrentAction = clip.name;
  }
  return true;
}

export function updateModelAnimations(dt) {
  for (const root of active) root.userData.modelMixer?.update(dt);
}

export function disposeModelInstance(root) {
  if (!root?.userData?.modelMixer) return;
  root.userData.modelMixer.stopAllAction();
  active.delete(root);
  for (const material of root.userData.ownedMaterials || []) material.dispose();
  root.userData.ownedMaterials = [];
}
