import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as cloneSkeleton } from './SkeletonUtils.js';

export const MODEL_KEYS = ['hero','goon','bike','auto','car','cow','pedestrian','boss','arjun','meera','kabir','goon-1','goon-2','goon-3','boss-bhura','bike-rider'];
const originals = new Map();
const active = new Set();
const loader = new GLTFLoader();

function fitToRunner(scene, targetHeight = 1.9) {
  const bounds = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  bounds.getSize(size);
  if (Number.isFinite(size.y) && size.y > 0.001) {
    const scale = targetHeight / size.y;
    scene.scale.multiplyScalar(scale);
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
      const head = await fetch(path, { method: 'HEAD', cache: 'no-cache' });
      if (!head.ok) throw new Error('HTTP ' + head.status);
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
      fitToRunner(gltf.scene);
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
  root.add(model);
  root.userData.modelMixer = new THREE.AnimationMixer(model);
  root.userData.modelClips = source.animations;
  root.userData.modelActions = new Map();
  root.userData.modelCurrentAction = '';
  root.userData.modelKey = key;
  active.add(root);
  setModelAnimation(root, 'run');
  return root;
}

export function setModelAnimation(root, name = 'run') {
  if (!root?.userData?.modelMixer) return false;
  const clips = root.userData.modelClips || [];
  const key = String(name).toLowerCase();
  const clip = clips.find(item => item.name.toLowerCase().includes(key)) ||
    (key !== 'run' ? clips.find(item => item.name.toLowerCase().includes('run')) : null) ||
    clips[0];
  if (!clip) return false;
  const ud = root.userData;
  let action = ud.modelActions.get(clip.name);
  if (!action) {
    action = ud.modelMixer.clipAction(clip);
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
}
