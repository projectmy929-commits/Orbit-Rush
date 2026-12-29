import * as THREE from './three.module.js';
import { fetchWithRetry } from './retry-logic.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as cloneSkeleton } from './SkeletonUtils.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';
import { applyCharacterOutfit, updateCharacterOutfitPhysics } from './character-outfits.js';

export const MODEL_KEYS = ['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura'];
const originals = new Map();
const active = new Set();
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

async function loadGlbWithRetry(path) {
  const response = await fetchWithRetry(path, { cache: 'default' }, {
    attempts: 3,
    timeoutMs: 30000,
    baseDelayMs: 250,
    maxDelayMs: 2000,
    onRetry: (error, attempt, maxAttempts) => {
      console.warn('[Lucknow Run] Retrying GLB request', path, attempt + 1, 'of', maxAttempts, error);
    }
  });
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  const data = await response.arrayBuffer();
  const basePath = new URL('.', new URL(path, document.baseURI)).href;
  return new Promise((resolve, reject) => loader.parse(data, basePath, resolve, reject));
}

function targetHeightFor(key) {
  return key === 'boss-bhura' ? 1.98 : key === 'bike-rider' ? 1.82 : key === 'meera' ? 1.74 : 1.86;
}

function cloneMaterials(scene, tint = null) {
  const owned = [];
  scene.traverse(node => {
    if (!node.isMesh || !node.material) return;
    const cloneOne = material => {
      const copy = material.clone();
      // Preserve Rocketbox skin, hair, opacity, colour, normal and roughness maps.
      if ('envMapIntensity' in copy) copy.envMapIntensity = 0.85;
      // Rocketbox separates body/clothing from head/face materials; tint only the body material.
      if (tint && /_body$/i.test(copy.name || '') && copy.color) copy.color.multiply(new THREE.Color(tint));
      copy.needsUpdate = true;
      owned.push(copy);
      return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(cloneOne) : cloneOne(node.material);
  });
  return owned;
}

function fitToRunner(scene, targetHeight = 1.86) {
  const bounds = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  bounds.getSize(size);
  if (Number.isFinite(size.y) && size.y > 0.001) scene.scale.multiplyScalar(targetHeight / size.y);
  const fitted = new THREE.Box3().setFromObject(scene);
  scene.position.y -= fitted.min.y;
  scene.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
}

function inspectSkinBindings(root) {
  const report = {
    meshCount: 0,
    vertexCount: 0,
    invalidInfluences: 0,
    invalidWeights: 0,
    negativeWeights: 0,
    unweightedVertices: 0,
    nonNormalizedVertices: 0,
    maxJointIndex: 0,
    minWeightSum: Infinity,
    maxWeightSum: 0
  };
  const component = (attribute, vertex, index) => {
    if (index === 0) return attribute.getX(vertex);
    if (index === 1) return attribute.getY(vertex);
    if (index === 2) return attribute.getZ(vertex);
    return attribute.getW(vertex);
  };
  root.traverse(node => {
    if (!node.isSkinnedMesh) return;
    report.meshCount++;
    const skinIndex = node.geometry?.getAttribute('skinIndex');
    const skinWeight = node.geometry?.getAttribute('skinWeight');
    const boneCount = node.skeleton?.bones?.length || 0;
    if (!skinIndex || !skinWeight || skinIndex.itemSize !== 4 || skinWeight.itemSize !== 4) {
      throw new Error('Skinned mesh '+node.name+' is missing four-component skinIndex/skinWeight bindings');
    }
    if (!boneCount || skinIndex.count !== skinWeight.count) {
      throw new Error('Skinned mesh '+node.name+' has an invalid skeleton or mismatched joint/weight vertex counts');
    }
    report.vertexCount += skinIndex.count;
    for (let vertex = 0; vertex < skinIndex.count; vertex++) {
      let weightSum = 0;
      for (let influence = 0; influence < 4; influence++) {
        const joint = component(skinIndex, vertex, influence);
        const weight = component(skinWeight, vertex, influence);
        if (!Number.isFinite(weight)) {
          report.invalidWeights++;
          continue;
        }
        if (weight < -0.000001) {
          report.negativeWeights++;
          continue;
        }
        if (weight > 0.000001) {
          if (!Number.isInteger(joint) || joint < 0 || joint >= boneCount) report.invalidInfluences++;
          report.maxJointIndex = Math.max(report.maxJointIndex, joint);
          weightSum += weight;
        }
      }
      if (weightSum <= 0.000001) report.unweightedVertices++;
      if (Math.abs(weightSum - 1) > 0.01) report.nonNormalizedVertices++;
      report.minWeightSum = Math.min(report.minWeightSum, weightSum);
      report.maxWeightSum = Math.max(report.maxWeightSum, weightSum);
    }
  });
  if (!Number.isFinite(report.minWeightSum)) report.minWeightSum = 0;
  if (!report.meshCount || report.invalidInfluences || report.invalidWeights || report.negativeWeights || report.unweightedVertices || report.nonNormalizedVertices) {
    throw new Error('Invalid mesh-to-skeleton bindings or skin weights: '+JSON.stringify(report));
  }
  return report;
}

const RIG_BONE_PARENT_RULES = [
  ['Bip01 Spine', 'Bip01 Pelvis'], ['Bip01 Spine1', 'Bip01 Spine'],
  ['Bip01 Spine2', 'Bip01 Spine1'], ['Bip01 Neck', 'Bip01 Spine2'],
  ['Bip01 Head', 'Bip01 Neck'], ['Bip01 MJaw', 'Bip01 Head'],
  ['Bip01 L Clavicle', 'Bip01 Spine2'], ['Bip01 L UpperArm', 'Bip01 L Clavicle'],
  ['Bip01 L Forearm', 'Bip01 L UpperArm'], ['Bip01 L Hand', 'Bip01 L Forearm'],
  ['Bip01 R Clavicle', 'Bip01 Spine2'], ['Bip01 R UpperArm', 'Bip01 R Clavicle'],
  ['Bip01 R Forearm', 'Bip01 R UpperArm'], ['Bip01 R Hand', 'Bip01 R Forearm'],
  ['Bip01 L Thigh', 'Bip01 Pelvis'], ['Bip01 L Calf', 'Bip01 L Thigh'],
  ['Bip01 L Foot', 'Bip01 L Calf'], ['Bip01 L Toe0', 'Bip01 L Foot'],
  ['Bip01 R Thigh', 'Bip01 Pelvis'], ['Bip01 R Calf', 'Bip01 R Thigh'],
  ['Bip01 R Foot', 'Bip01 R Calf'], ['Bip01 R Toe0', 'Bip01 R Foot'],
  ['Bip01 L Finger0', 'Bip01 L Hand'], ['Bip01 R Finger0', 'Bip01 R Hand']
];
const canonicalRigBoneName = name => String(name || '').replace(/_/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase();

function inspectRigHierarchy(root) {
  const bones = new Map();
  root.traverse(node => { if (node.isBone) bones.set(canonicalRigBoneName(node.name), node); });
  const errors = [];
  for (const [childName, parentName] of RIG_BONE_PARENT_RULES) {
    const child = bones.get(canonicalRigBoneName(childName));
    const parent = bones.get(canonicalRigBoneName(parentName));
    if (!child || !parent) {
      errors.push('Missing hierarchy joint ' + childName + ' or ' + parentName);
      continue;
    }
    let ancestor = child.parent;
    let connected = false;
    while (ancestor) {
      if (ancestor === parent) { connected = true; break; }
      ancestor = ancestor.parent;
    }
    if (!connected) errors.push(childName + ' must remain below ' + parentName + ' in the humanoid hierarchy');
  }
  return { valid: errors.length === 0, checkedRelations: RIG_BONE_PARENT_RULES.length, errors };
}

function stripRootTravel(clip) {
  const copy = clip.clone();
  for (const track of copy.tracks) {
    // GLTFLoader sanitizes node spaces into underscores; accept both spellings.
    if (!/Bip01[ _]Pelvis\.position$/i.test(track.name)) continue;
    const values = Float32Array.from(track.values);
    if (values.length < 3) continue;
    const firstX = values[0], firstZ = values[2];
    for (let i = 0; i < values.length; i += 3) {
      values[i] = firstX;
      values[i + 2] = firstZ;
    }
    track.values = values;
  }
  return copy;
}


function collectFaceMorphs(model) {
  const result = [];
  const targetNames = [
    'AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight',
    'AK_15_EyeLookOutLeft', 'AK_16_EyeLookOutRight',
    'AK_25_JawOpen', 'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight'
  ];
  model.traverse(node => {
    if (!node.isSkinnedMesh || !node.morphTargetDictionary || !node.morphTargetInfluences) return;
    const indices = Object.fromEntries(targetNames
      .filter(name => Number.isInteger(node.morphTargetDictionary[name]))
      .map(name => [name, node.morphTargetDictionary[name]]));
    if (Object.keys(indices).length) result.push({ mesh: node, indices });
  });
  return result;
}

function updateCharacterFace(root, delta, quality) {
  const faces = root.userData.faceMorphs || [];
  if (!faces.length || !Number.isFinite(delta) || delta <= 0 || quality === 'low') return;
  const interval = quality === 'high' ? 1 / 60 : 0.05;
  root.userData.faceUpdateAccumulator = (root.userData.faceUpdateAccumulator || 0) + delta;
  if (root.userData.faceUpdateAccumulator < interval) return;
  root.userData.faceUpdateAccumulator %= interval;
  const time = (root.userData.modelMixer?.time || 0) + (root.userData.facePhase || 0);
  const blinkPhase = time % 3.35;
  const blink = blinkPhase < 0.14 ? Math.sin(Math.PI * blinkPhase / 0.14) : 0;
  const state = root.userData.modelCurrentAction || 'run';
  const jaw = ['stumble', 'fall', 'catch', 'defeat'].includes(state) ? 0.10 : state === 'victory' ? 0.035 : 0;
  const smile = state === 'victory' ? 0.22 : 0;
  const look = Math.sin(time * 0.7) * 0.035;
  for (const entry of faces) {
    const influences = entry.mesh.morphTargetInfluences;
    const set = (name, value) => {
      const index = entry.indices[name];
      if (Number.isInteger(index) && index < influences.length) influences[index] = value;
    };
    set('AK_09_EyeBlinkLeft', blink);
    set('AK_10_EyeBlinkRight', blink);
    set('AK_15_EyeLookOutLeft', Math.max(0, look));
    set('AK_16_EyeLookOutRight', Math.max(0, -look));
    set('AK_25_JawOpen', jaw);
    set('AK_44_MouthSmileLeft', smile);
    set('AK_45_MouthSmileRight', smile);
  }
}

function makeProceduralClips(model) {
  const canonicalBoneName = name => String(name || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const bones = new Map();
  model.traverse(node => {
    if (!node.isBone) return;
    // Keep both GLTFLoader's sanitized node name and the original glTF name.
    bones.set(canonicalBoneName(node.name), node);
    if (node.userData?.name) bones.set(canonicalBoneName(node.userData.name), node);
  });
  const times = [0, 0.18, 0.42, 0.72];
  const once = (name, rotations, positions = {}, duration = times[times.length - 1]) => {
    const tracks = [];
    for (const [boneName, frames] of Object.entries(rotations)) {
      const bone = bones.get(canonicalBoneName(boneName));
      if (!bone) continue;
      const values = [];
      for (const euler of frames) {
        const offset = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2]));
        const q = bone.quaternion.clone().multiply(offset);
        values.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(bone.name + '.quaternion', times, values));
    }
    for (const [boneName, offsets] of Object.entries(positions)) {
      const bone = bones.get(canonicalBoneName(boneName));
      if (!bone) continue;
      const values = [];
      for (const offset of offsets) values.push(bone.position.x, bone.position.y + offset, bone.position.z);
      tracks.push(new THREE.VectorKeyframeTrack(bone.name + '.position', times, values));
    }
    return tracks.length ? new THREE.AnimationClip(name, duration, tracks) : null;
  };

  const zero = [0, 0, 0];
  const runTimes = [0, 0.18, 0.36, 0.54, 0.72];
  const loop = (name, rotations) => {
    const tracks = [];
    for (const [boneName, frames] of Object.entries(rotations)) {
      const bone = bones.get(canonicalBoneName(boneName));
      if (!bone) continue;
      const values = [];
      for (const euler of frames) {
        const offset = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2]));
        const q = bone.quaternion.clone().multiply(offset);
        values.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(bone.name + '.quaternion', runTimes, values));
    }
    return tracks.length ? new THREE.AnimationClip(name, runTimes[runTimes.length - 1], tracks) : null;
  };
  // A continuous bone-driven run cycle; the source pack does not contain a dedicated run clip.
  const run = loop('run', {
    'Bip01 Spine': [[0.12,0,0],[0.16,0,0],[0.12,0,0],[0.08,0,0],[0.12,0,0]],
    'Bip01 L Thigh': [zero,[-0.72,0,0],zero,[0.72,0,0],zero],
    'Bip01 R Thigh': [zero,[0.72,0,0],zero,[-0.72,0,0],zero],
    'Bip01 L Calf': [zero,[0.72,0,0],[0.12,0,0],[0.18,0,0],zero],
    'Bip01 R Calf': [zero,[0.18,0,0],[0.12,0,0],[0.72,0,0],zero],
    'Bip01 L UpperArm': [zero,[0.52,0,-0.12],zero,[-0.52,0,-0.12],zero],
    'Bip01 R UpperArm': [zero,[-0.52,0,0.12],zero,[0.52,0,0.12],zero],
    'Bip01 L Forearm': [zero,[-0.18,0,0],zero,[-0.18,0,0],zero],
    'Bip01 R Forearm': [zero,[-0.18,0,0],zero,[-0.18,0,0],zero]
  });
  const jump = once('jump', {
    'Bip01 L Thigh': [zero, [-0.2,0,0], [-0.4,0,0], zero],
    'Bip01 R Thigh': [zero, [-0.2,0,0], [-0.4,0,0], zero],
    'Bip01 L Calf': [zero, [0.25,0,0], [0.3,0,0], zero],
    'Bip01 R Calf': [zero, [0.25,0,0], [0.3,0,0], zero],
    'Bip01 L UpperArm': [zero, [-0.2,0,-0.25], [-0.45,0,-0.35], zero],
    'Bip01 R UpperArm': [zero, [-0.2,0,0.25], [-0.45,0,0.35], zero]
  });
  const slide = once('slide', {
    'Bip01 Spine': [zero, [0.18,0,0], [0.34,0,0], zero],
    'Bip01 Spine1': [zero, [0.22,0,0], [0.38,0,0], zero],
    'Bip01 L Thigh': [zero, [0.28,0,0], [0.52,0,0], [0.05,0,0]],
    'Bip01 R Thigh': [zero, [0.28,0,0], [0.52,0,0], [0.05,0,0]],
    'Bip01 L Calf': [zero, [-0.42,0,0], [-0.78,0,0], zero],
    'Bip01 R Calf': [zero, [-0.42,0,0], [-0.78,0,0], zero],
    'Bip01 L UpperArm': [zero, [-0.12,0,-0.12], [-0.22,0,-0.18], zero],
    'Bip01 R UpperArm': [zero, [-0.12,0,0.12], [-0.22,0,0.18], zero]
  });

  const land = once('land', {
    'Bip01 Spine': [zero, [0.12,0,0], [0.24,0,0], zero],
    'Bip01 Spine1': [zero, [0.08,0,0], [0.16,0,0], zero],
    'Bip01 L Thigh': [zero, [0.16,0,0], [0.3,0,0], zero],
    'Bip01 R Thigh': [zero, [0.16,0,0], [0.3,0,0], zero],
    'Bip01 L Calf': [zero, [-0.28,0,0], [-0.5,0,0], zero],
    'Bip01 R Calf': [zero, [-0.28,0,0], [-0.5,0,0], zero],
    'Bip01 L UpperArm': [zero, [-0.12,0,-0.12], [-0.2,0,-0.18], zero],
    'Bip01 R UpperArm': [zero, [-0.12,0,0.12], [-0.2,0,0.18], zero]
  }, {}, 0.58);

  const stumble = once('stumble', {
    'Bip01 Spine': [zero, [0.16,0,0.16], [0.34,0,0.28], [0.06,0,0.04]],
    'Bip01 Spine1': [zero, [0.12,0,0.12], [0.28,0,0.2], zero],
    'Bip01 L UpperArm': [zero, [-0.12,0,-0.5], [-0.12,0,-0.72], zero],
    'Bip01 R UpperArm': [zero, [-0.12,0,0.5], [-0.12,0,0.72], zero],
    'Bip01 L Thigh': [zero, [0.12,0,0], [0.2,0,0], zero],
    'Bip01 R Thigh': [zero, [-0.12,0,0], [-0.2,0,0], zero]
  });
  const fall = once('fall', {
    'Bip01 Spine': [zero, [0.18,0,0], [0.58,0,0], [0.78,0,0]],
    'Bip01 Spine1': [zero, [0.12,0,0], [0.42,0,0], [0.58,0,0]],
    'Bip01 L UpperArm': [zero, [0,0,-0.35], [0,0,-0.75], [0,0,-0.82]],
    'Bip01 R UpperArm': [zero, [0,0,0.35], [0,0,0.75], [0,0,0.82]],
    'Bip01 L Thigh': [zero, [0.12,0,0], [0.2,0,0], [0.2,0,0]],
    'Bip01 R Thigh': [zero, [0.12,0,0], [0.2,0,0], [0.2,0,0]]
  }, { 'Bip01 Pelvis': [0, -0.04, -0.12, -0.16] }, 0.9);
  const caught = once('catch', {
    'Bip01 Spine': [zero, [0.2,0,0], [0.72,0,0], [0.92,0,0]],
    'Bip01 Spine1': [zero, [0.15,0,0], [0.5,0,0], [0.68,0,0]],
    'Bip01 L UpperArm': [zero, [0,0,-0.4], [0,0,-0.85], [0,0,-0.9]],
    'Bip01 R UpperArm': [zero, [0,0,0.4], [0,0,0.85], [0,0,0.9]],
    'Bip01 L Calf': [zero, [-0.15,0,0], [-0.3,0,0], [-0.3,0,0]],
    'Bip01 R Calf': [zero, [-0.15,0,0], [-0.3,0,0], [-0.3,0,0]]
  }, { 'Bip01 Pelvis': [0, -0.06, -0.16, -0.2] }, 0.9);
  const recovery = once('recovery', {
    'Bip01 Spine': [[0.7,0,0], [0.42,0,0], [0.12,0,0], zero],
    'Bip01 Spine1': [[0.45,0,0], [0.26,0,0], [0.08,0,0], zero],
    'Bip01 L UpperArm': [[0,0,-0.6], [0,0,-0.35], [0,0,-0.1], zero],
    'Bip01 R UpperArm': [[0,0,0.6], [0,0,0.35], [0,0,0.1], zero],
    'Bip01 L Thigh': [[0.12,0,0], [0.08,0,0], [0.02,0,0], zero],
    'Bip01 R Thigh': [[0.12,0,0], [0.08,0,0], [0.02,0,0], zero]
  }, { 'Bip01 Pelvis': [-0.16, -0.1, -0.03, 0] }, 0.72);

  const ride = loop('ride', {
    'Bip01 Spine': [[0.14,0,0],[0.16,0,0],[0.14,0,0],[0.12,0,0],[0.14,0,0]],
    'Bip01 Spine1': [[0.08,0,0],[0.1,0,0],[0.08,0,0],[0.06,0,0],[0.08,0,0]],
    'Bip01 L UpperArm': [[-0.28,0,-0.12],[-0.3,0,-0.12],[-0.28,0,-0.12],[-0.26,0,-0.12],[-0.28,0,-0.12]],
    'Bip01 R UpperArm': [[-0.28,0,0.12],[-0.3,0,0.12],[-0.28,0,0.12],[-0.26,0,0.12],[-0.28,0,0.12]],
    'Bip01 L Forearm': [[-0.24,0,0],[-0.2,0,0],[-0.24,0,0],[-0.28,0,0],[-0.24,0,0]],
    'Bip01 R Forearm': [[-0.24,0,0],[-0.2,0,0],[-0.24,0,0],[-0.28,0,0],[-0.24,0,0]],
    'Bip01 L Thigh': [[-0.3,0,0],[-0.18,0,0],[0.02,0,0],[-0.18,0,0],[-0.3,0,0]],
    'Bip01 R Thigh': [[0.02,0,0],[-0.18,0,0],[-0.3,0,0],[-0.18,0,0],[0.02,0,0]],
    'Bip01 L Calf': [[0.35,0,0],[0.12,0,0],[0.04,0,0],[0.22,0,0],[0.35,0,0]],
    'Bip01 R Calf': [[0.04,0,0],[0.22,0,0],[0.35,0,0],[0.22,0,0],[0.04,0,0]]
  });
  const turnLeft = once('turn_left', {
    'Bip01 Spine': [zero, [0,-0.08,0.06], [0,-0.18,0.1], zero],
    'Bip01 Spine1': [zero, [0,-0.1,0.04], [0,-0.2,0.08], zero],
    'Bip01 L UpperArm': [zero, [0,0,-0.12], [0,0,-0.2], zero],
    'Bip01 R UpperArm': [zero, [0,0,0.12], [0,0,0.2], zero]
  });
  const victory = once('victory', {
    'Bip01 Spine': [zero, [-0.08,0,0], [-0.18,0,0], [-0.08,0,0]],
    'Bip01 Spine1': [zero, [-0.05,0,0], [-0.12,0,0], [-0.05,0,0]],
    'Bip01 L UpperArm': [zero, [-0.68,0,-0.18], [-1.05,0,-0.28], [-0.82,0,-0.2]],
    'Bip01 R UpperArm': [zero, [-0.68,0,0.18], [-1.05,0,0.28], [-0.82,0,0.2]],
    'Bip01 L Forearm': [zero, [-0.12,0,0], [-0.28,0,0], [-0.16,0,0]],
    'Bip01 R Forearm': [zero, [-0.12,0,0], [-0.28,0,0], [-0.16,0,0]],
    'Bip01 L Thigh': [zero, [-0.08,0,0], [-0.18,0,0], [-0.05,0,0]],
    'Bip01 R Thigh': [zero, [0.08,0,0], [0.18,0,0], [0.05,0,0]]
  });
  const throwAttack = once('throw', {
    'Bip01 Spine': [zero, [0.12,0,0.1], [0.24,0,0.28], [0.08,0,0.1]],
    'Bip01 Spine1': [zero, [0.08,0,0.06], [0.18,0,0.18], [0.06,0,0.06]],
    'Bip01 R UpperArm': [zero, [-0.22,0,0.16], [-1.08,0,0.28], [-0.42,0,0.14]],
    'Bip01 R Forearm': [zero, [-0.32,0,0], [-1.0,0,0], [-0.18,0,0]],
    'Bip01 L UpperArm': [zero, [-0.08,0,-0.1], [-0.3,0,-0.2], zero],
    'Bip01 L Forearm': [zero, [-0.08,0,0], [-0.18,0,0], zero]
  }, {}, 1.15);

  const turnRight = once('turn_right', {
    'Bip01 Spine': [zero, [0,0.08,-0.06], [0,0.18,-0.1], zero],
    'Bip01 Spine1': [zero, [0,0.1,-0.04], [0,0.2,-0.08], zero],
    'Bip01 L UpperArm': [zero, [0,0,0.12], [0,0,0.2], zero],
    'Bip01 R UpperArm': [zero, [0,0,-0.12], [0,0,-0.2], zero]
  });

  return Object.fromEntries([run, ride, jump, land, slide, stumble, fall, caught, recovery, victory, throwAttack, turnLeft, turnRight].filter(Boolean).map(clip => [clip.name, clip]));
}

export async function loadOptionalModels(onProgress = () => {}) {
  const result = { loaded: [], fallback: [], errors: [], animationSets: [] };
  let manifest = { available: [] };
  try {
    const response = await fetchWithRetry('./models/manifest.json', { cache: 'no-cache' }, {
      attempts: 3,
      timeoutMs: 12000,
      baseDelayMs: 200,
      maxDelayMs: 1200,
      onRetry: (error, attempt, maxAttempts) => console.warn('[Lucknow Run] Retrying model manifest', attempt + 1, 'of', maxAttempts, error)
    });
    if (!response.ok) throw new Error('models/manifest.json HTTP ' + response.status);
    manifest = await response.json();
  } catch (error) {
    result.errors.push(String(error));
  }
  const declared = new Set(Array.isArray(manifest.available) ? manifest.available : []);
  const fileInfo = new Map((manifest.files || []).map(item => [item.key, item]));
  const total = MODEL_KEYS.length + 2;
  let done = 0;
  await MeshoptDecoder.ready;
  for (const key of MODEL_KEYS) {
    if (!declared.has(key)) {
      result.fallback.push(key);
      result.errors.push('Required model is not declared in models/manifest.json: ' + key + '.glb');
      done++;
      onProgress({ done, total, key, status: 'fallback' });
      continue;
    }
    const path = './models/' + key + '.glb';
    try {
      onProgress({ done, total, key, status: 'downloading', loadedBytes: 0, totalBytes: 0 });
      const gltf = await loadGlbWithRetry(path);
      fitToRunner(gltf.scene, targetHeightFor(key));
      const rigNodes = [];
      let skinnedMeshCount = 0;
      gltf.scene.traverse(node => {
        if (node.isBone) rigNodes.push(node.name);
        if (node.isSkinnedMesh) skinnedMeshCount++;
      });
      const expectedJoints = Number(manifest.rig?.minJointCount) || 80;
      if (rigNodes.length < expectedJoints) throw new Error('Expected at least ' + expectedJoints + ' rig bones, found ' + rigNodes.length);
      if (!skinnedMeshCount) throw new Error('No skinned meshes found in GLB');
      const skinBinding = inspectSkinBindings(gltf.scene);
      const rigHierarchy = inspectRigHierarchy(gltf.scene);
      if (!rigHierarchy.valid) throw new Error('Disconnected or incorrectly parented humanoid rig: ' + rigHierarchy.errors.join('; '));
      const fittedBounds = new THREE.Box3().setFromObject(gltf.scene);
      const fittedSize = fittedBounds.getSize(new THREE.Vector3());
      const info = fileInfo.get(key);
      originals.set(key, {
        scene: gltf.scene,
        animations: [],
        gender: info?.gender || 'male',
        source: info?.source || key,
        jointCount: rigNodes.length,
        meshCount: gltf.scene.children.length,
        skinnedMeshCount,
        skinBinding,
        rigHierarchy,
        materialCount: info?.materials || 0,
        fittedHeight: fittedSize.y,
        fittedMinY: fittedBounds.min.y
      });
      result.loaded.push(key);
      done++;
      onProgress({ done, total, key, status: 'loaded' });
    } catch (error) {
      result.fallback.push(key);
      result.errors.push(key + ': ' + String(error));
      done++;
      onProgress({ done, total, key, status: 'fallback' });
    }
  }

  for (const gender of ['male', 'female']) {
    const path = manifest.animations?.[gender]?.file;
    if (!path) {
      result.errors.push('Missing ' + gender + ' animation file declaration');
      done++;
      continue;
    }
    try {
      onProgress({ done, total, key: gender + '-animations', status: 'downloading', loadedBytes: 0, totalBytes: 0 });
      const gltf = await loadGlbWithRetry('./' + path);
      const clips = gltf.animations.map(stripRootTravel);
      const requiredClips = ['idle','walk','turn_left_90','turn_right_90'];
      const missingClips = requiredClips.filter(name => !clips.some(clip => clip.name.toLowerCase() === name));
      if (missingClips.length) throw new Error('Required native clips are missing: ' + missingClips.join(', '));
      for (const source of originals.values()) {
        if (source.gender === gender) source.animations = clips;
      }
      result.animationSets.push(gender);
      done++;
      onProgress({ done, total, key: gender + '-animations', status: 'loaded' });
    } catch (error) {
      result.errors.push(gender + ' animations: ' + String(error));
      done++;
      onProgress({ done, total, key: gender + '-animations', status: 'fallback' });
    }
  }
  return result;
}

export function makeModelInstance(key, parent, scale = 1, options = {}) {
  const source = originals.get(key);
  if (!source) return null;
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  parent.add(root);
  const model = cloneSkeleton(source.scene);
  const ownedMaterials = cloneMaterials(model, options.tint || null);
  root.add(model);
  const outfit = options.outfit === false ? null : applyCharacterOutfit(model, key);
  // Refit after rig-attached garments and footwear so the lowest sole vertex sits on the road.
  if (outfit) fitToRunner(model, targetHeightFor(key));
  const fittedBounds = new THREE.Box3().setFromObject(model);
  const fittedSize = fittedBounds.getSize(new THREE.Vector3());
  const ownedOutfitMaterials = outfit?.ownedMaterials || [];
  const ownedOutfitTextures = outfit?.ownedTextures || [];
  const ownedOutfitGeometries = (outfit?.meshes || []).map(mesh => mesh.geometry).filter(Boolean);
  const bones = [];
  model.traverse(node => { if (node.isBone) bones.push(node); });
  const poseBoneNames = ['Bip01_Pelvis','Bip01_Spine','Bip01_L_Thigh','Bip01_R_Thigh','Bip01_L_UpperArm','Bip01_R_UpperArm'];
  root.userData.modelPoseBones = Object.fromEntries(
    poseBoneNames.map(name => [name, bones.find(bone => bone.name === name)]).filter(([, bone]) => !!bone)
  );
  root.userData.outfit = outfit;
  root.userData.clothPreviousWorldPosition = null;
  root.userData.modelMixer = new THREE.AnimationMixer(model);
  root.userData.faceMorphs = collectFaceMorphs(model);
  root.userData.facePhase = ((key.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) * 0.173) % 3.2);
  root.userData.faceUpdateAccumulator = 0;
  root.userData.modelClips = source.animations || [];
  root.userData.proceduralClips = makeProceduralClips(model);
  root.userData.modelActions = new Map();
  root.userData.modelCurrentAction = '';
  root.userData.modelKey = key;
  root.userData.modelVariantTint = options.tint || null;
  root.userData.modelGender = source.gender;
  root.userData.modelSource = source.source;
  root.userData.modelJointCount = bones.length;
  root.userData.modelBoneNames = bones.map(bone => bone.name);
  root.userData.modelMeshCount = source.meshCount;
  root.userData.modelMaterialCount = source.materialCount;
  root.userData.modelSkinBinding = source.skinBinding;
  root.userData.modelRigHierarchy = source.rigHierarchy;
  root.userData.modelHeight = fittedSize.y;
  root.userData.modelMinY = fittedBounds.min.y;
  root.userData.modelBounds = { min: fittedBounds.min.toArray(), max: fittedBounds.max.toArray() };
  root.userData.ownedMaterials = [...ownedMaterials, ...ownedOutfitMaterials];
  root.userData.ownedGeometries = ownedOutfitGeometries;
  root.userData.ownedTextures = ownedOutfitTextures;
  root.userData.outfitInfo = outfit ? {
    key: outfit.key,
    label: outfit.label,
    meshCount: outfit.meshCount,
    meshNames: outfit.meshNames,
    riggedToBones: outfit.riggedToBones
  } : null;
  active.add(root);
  setModelAnimation(root, 'run');
  return root;
}

function resolveClip(root, requested) {
  const clips = root.userData.modelClips || [];
  const nativeNames = {
    idle: 'idle',
    walk: 'stroll',
    run: 'walk',
    sprint: 'walk',
    turn_left: 'turn_left_90',
    turn_right: 'turn_right_90',
    turn: 'turn_right_90'
  };
  const nativeName = nativeNames[requested] || requested;
  const native = clips.find(item => item.name.toLowerCase() === nativeName);
  if (native) return native;
  return (root.userData.proceduralClips || {})[requested] || null;
}

export function setModelAnimation(root, name = 'run') {
  if (!root?.userData?.modelMixer) return false;
  const requestedName = String(name).toLowerCase();
  const aliases = { stumble: 'stumble', caught: 'catch', death: 'catch', capture: 'catch', fall: 'fall' };
  const requested = aliases[requestedName] || requestedName;
  const clip = resolveClip(root, requested);
  if (!clip) return false;
  const actionKey = requested;
  let action = root.userData.modelActions.get(actionKey);
  if (!action) {
    action = root.userData.modelMixer.clipAction(clip);
    const once = ['jump','land','slide','stumble','fall','catch','recovery','victory','throw','turn','turn_left','turn_right'].includes(requested);
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = once;
    action.timeScale = requested === 'sprint' ? 1.55 : requested === 'run' ? 1.32 : requested === 'walk' ? 0.9 : 1;
    root.userData.modelActions.set(actionKey, action);
  }
  if (root.userData.modelCurrentAction !== actionKey) {
    for (const other of root.userData.modelActions.values()) if (other !== action) other.fadeOut(0.14);
    action.reset().fadeIn(0.14).play();
    root.userData.modelCurrentAction = actionKey;
    root.userData.modelResolvedClip = clip.name;
  }
  return true;
}

export function getModelDebugInfo(root) {
  if (!root?.userData?.modelMixer) return null;
  const currentAction = root.userData.modelActions.get(root.userData.modelCurrentAction);
  const bonePose = Object.fromEntries(
    Object.entries(root.userData.modelPoseBones || {}).map(([name, bone]) => [
      name,
      [bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w]
    ])
  );
  return {
    key: root.userData.modelKey,
    scale: root.scale.toArray(),
    source: root.userData.modelSource,
    gender: root.userData.modelGender,
    jointCount: root.userData.modelJointCount,
    boneNames: root.userData.modelBoneNames || [],
    meshCount: root.userData.modelMeshCount,
    materialCount: root.userData.modelMaterialCount,
    skinBinding: root.userData.modelSkinBinding,
    rigHierarchy: root.userData.modelRigHierarchy || null,
    modelHeight: root.userData.modelHeight,
    modelMinY: root.userData.modelMinY,
    modelBounds: root.userData.modelBounds,
    resolvedClipName: root.userData.modelResolvedClip || '',
    activeActionRunning: currentAction?.isRunning() || false,
    activeActionTime: currentAction?.time ?? 0,
    animationActions: Object.fromEntries([...root.userData.modelActions.entries()].map(([name, action]) => [name, { weight: action.getEffectiveWeight(), running: action.isRunning() }])),
    bonePose,
    characterBodyBuild: root.userData.characterBodyBuild || 'standard',
    characterBodyScale: root.userData.characterBodyScale || { x: 1, y: 1, z: 1 },
    nativeAnimations: (root.userData.modelClips || []).map(clip => clip.name),
    proceduralAnimations: Object.keys(root.userData.proceduralClips || {}),
    proceduralTrackCounts: Object.fromEntries(Object.entries(root.userData.proceduralClips || {}).map(([name, clip]) => [name, clip.tracks.length])),
    currentAnimation: root.userData.modelCurrentAction,
    facialMorphMeshCount: root.userData.faceMorphs?.length || 0,
    facialMorphTargetCount: (root.userData.faceMorphs || []).reduce((sum, entry) => sum + Object.keys(entry.indices).length, 0),
    facialTargets: [...new Set((root.userData.faceMorphs || []).flatMap(entry => Object.keys(entry.indices)))],
    outfit: root.userData.outfitInfo || null,
    clothSimulation: { panelCount: root.userData.outfit?.clothPanels?.length || 0, maxDisplacement: Math.max(0, ...(root.userData.outfit?.clothPanels || []).map(panel => panel.maxDisplacement || 0)) },
    variantTint: root.userData.modelVariantTint || null
  };
}

export function updateModelAnimations(dt, quality = 'medium', speedFactor = 1) {
  const safeSpeed = THREE.MathUtils.clamp(Number.isFinite(speedFactor) ? speedFactor : 1, 0.75, 1.6);
  for (const root of active) {
    root.userData.modelMixer?.update(dt);
    const currentAction = root.userData.modelActions.get(root.userData.modelCurrentAction);
    if (currentAction) {
      const state = root.userData.modelCurrentAction;
      const baseSpeed = state === 'sprint' ? 1.55 : state === 'run' ? 1.32 : state === 'walk' ? 0.9 : 1;
      currentAction.setEffectiveTimeScale(baseSpeed * safeSpeed);
    }
    updateCharacterFace(root, dt, quality);
    const outfit = root.userData.outfit;
    if (!outfit?.clothPanels?.length || !Number.isFinite(dt) || dt <= 0) continue;
    root.updateWorldMatrix(true, false);
    const worldPosition = root.getWorldPosition(new THREE.Vector3());
    const previous = root.userData.clothPreviousWorldPosition;
    const velocityX = previous && dt > 0 ? (worldPosition.x - previous.x) / dt : 0;
    const speed = previous && dt > 0 ? worldPosition.distanceTo(previous) / dt : 0;
    root.userData.clothPreviousWorldPosition = worldPosition.clone();
    updateCharacterOutfitPhysics(outfit, dt, {
      velocityX,
      speed,
      time: root.userData.modelMixer?.time || 0,
      action: root.userData.modelCurrentAction || 'run'
    }, quality);
  }
}

export function disposeModelInstance(root) {
  if (!root?.userData?.modelMixer) return;
  root.userData.modelMixer.stopAllAction();
  active.delete(root);
  for (const material of root.userData.ownedMaterials || []) material.dispose();
  for (const geometry of root.userData.ownedGeometries || []) geometry.dispose();
  for (const texture of root.userData.ownedTextures || []) texture.dispose();
  root.userData.ownedMaterials = [];
  root.userData.ownedGeometries = [];
  root.userData.ownedTextures = [];
}
