import * as THREE from './three.module.js';

const OUTFITS = {
  arjun: {
    label: 'Dark green sweatshirt and black trousers',
    top: 0x173f2c, pants: 0x111416, trim: 0x315b42,
    torso: 0.178, sleeve: 0.074, leg: 0.105, depth: 0.78,
    longTop: 0, cargo: false, jacket: false
  },
  meera: {
    label: 'Indian casual long kurta and trousers',
    top: 0x247b78, pants: 0x27384f, trim: 0xd6b36b,
    torso: 0.168, sleeve: 0.068, leg: 0.096, depth: 0.76,
    longTop: 0.32, cargo: false, jacket: false
  },
  kabir: {
    label: 'Casual jacket and cargo trousers',
    top: 0x303b50, pants: 0x343d32, trim: 0x9d8051,
    torso: 0.183, sleeve: 0.079, leg: 0.108, depth: 0.8,
    longTop: 0.02, cargo: true, jacket: true
  },
  'goon-1': {
    label: 'Maroon street hoodie and dark trousers',
    top: 0x692f35, pants: 0x202328, trim: 0x9b5653,
    torso: 0.18, sleeve: 0.08, leg: 0.105, depth: 0.8,
    longTop: 0, cargo: false, jacket: false
  },
  'goon-2': {
    label: 'Slate bomber jacket and tan cargo trousers',
    top: 0x48545b, pants: 0x66583d, trim: 0x242a2d,
    torso: 0.185, sleeve: 0.082, leg: 0.109, depth: 0.82,
    longTop: 0.04, cargo: true, jacket: true
  },
  'goon-3': {
    label: 'Charcoal street jacket and blue trousers',
    top: 0x34363c, pants: 0x263449, trim: 0x737a80,
    torso: 0.178, sleeve: 0.078, leg: 0.103, depth: 0.79,
    longTop: 0, cargo: false, jacket: true
  },
  'bike-rider': {
    label: 'Muted delivery jacket and utility trousers',
    top: 0x58624b, pants: 0x272c2b, trim: 0xb18d4a,
    torso: 0.176, sleeve: 0.076, leg: 0.102, depth: 0.8,
    longTop: 0, cargo: true, jacket: true
  },
  'boss-bhura': {
    label: 'Black long kurta and black trousers',
    top: 0x17191a, pants: 0x202122, trim: 0x55504b,
    torso: 0.194, sleeve: 0.084, leg: 0.116, depth: 0.82,
    longTop: 0.43, cargo: false, jacket: false
  }
};

const CANONICAL = value => String(value || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

function makeFabricMaterial(color, name) {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.92,
    metalness: 0.015,
    side: THREE.DoubleSide
  });
  material.name = name;
  return material;
}

function addTube(parentBone, endVector, material, name, radiusStart, radiusEnd, depthScale = 0.8) {
  const length = endVector.length();
  if (!Number.isFinite(length) || length < 0.018) return null;

  const direction = endVector.clone().normalize();
  const geometry = new THREE.CylinderGeometry(
    radiusEnd,
    radiusStart,
    length + 0.025,
    18,
    3,
    false
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(endVector).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  mesh.scale.set(1, 1, depthScale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isCharacterOutfitMesh = true;
  parentBone.add(mesh);
  return mesh;
}

function addCuff(parentBone, endVector, material, name, radius) {
  const length = endVector.length();
  if (length < 0.02) return null;
  const direction = endVector.clone().normalize();
  const geometry = new THREE.CylinderGeometry(radius * 0.94, radius * 1.06, 0.045, 16, 1, false);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(endVector).multiplyScalar(0.88);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  mesh.scale.z = 0.82;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isCharacterOutfitMesh = true;
  parentBone.add(mesh);
  return mesh;
}

function addCargoPocket(parentBone, endVector, material, name, radius) {
  const direction = endVector.clone().normalize();
  const helper = Math.abs(direction.z) < 0.8
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(0, 1, 0);
  const lateral = new THREE.Vector3().crossVectors(direction, helper).normalize();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.145, 0.045), material);
  mesh.name = name;
  mesh.position.copy(endVector).multiplyScalar(0.47).addScaledVector(lateral, radius * 0.78);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isCharacterOutfitMesh = true;
  parentBone.add(mesh);
  return mesh;
}

/**
 * Adds separate, real Three.js garment meshes to the existing Rocketbox biped.
 * Each piece is parented to the matching deform bone, so it follows the source rig
 * without replacing the source skin, skeleton, animation mixer or collision capsule.
 */
export function applyCharacterOutfit(modelRoot, key) {
  const style = OUTFITS[key];
  if (!style || !modelRoot) return null;

  const bones = new Map();
  modelRoot.traverse(node => {
    if (node.isBone) bones.set(CANONICAL(node.name), node);
  });
  const bone = name => bones.get(CANONICAL(name)) || null;
  const ownedMaterials = [
    makeFabricMaterial(style.top, key + ' fabric top'),
    makeFabricMaterial(style.pants, key + ' fabric trousers'),
    makeFabricMaterial(style.trim, key + ' garment trim')
  ];
  const [topMaterial, pantsMaterial, trimMaterial] = ownedMaterials;
  const meshes = [];
  const keep = mesh => { if (mesh) meshes.push(mesh); return mesh; };

  // Torso shell: connected garment segments follow the pelvis/spine chain.
  const torsoChain = [
    ['Bip01 Pelvis', 'Bip01 Spine', 1.04, 1.04],
    ['Bip01 Spine', 'Bip01 Spine1', 1.04, 1.03],
    ['Bip01 Spine1', 'Bip01 Spine2', 1.03, 0.96],
    ['Bip01 Spine2', 'Bip01 Neck', 0.96, 0.86]
  ];
  for (let i = 0; i < torsoChain.length; i++) {
    const [fromName, toName, startScale, endScale] = torsoChain[i];
    const from = bone(fromName), to = bone(toName);
    if (!from || !to) continue;
    keep(addTube(
      from, to.position.clone(), topMaterial,
      'outfit-' + key + '-torso-' + i,
      style.torso * startScale, style.torso * endScale, style.depth
    ));
  }

  // Longer silhouettes for the kurta/tunic roles, anchored to the pelvis bone.
  if (style.longTop > 0) {
    const pelvis = bone('Bip01 Pelvis'), spine = bone('Bip01 Spine');
    if (pelvis && spine && spine.position.length() > 0.01) {
      const down = spine.position.clone().normalize().multiplyScalar(-style.longTop);
      keep(addTube(
        pelvis, down, topMaterial, 'outfit-' + key + '-tunic-extension',
        style.torso * 1.03, style.torso * 1.12, style.depth
      ));
      keep(addTube(
        pelvis, down.clone().multiplyScalar(0.98), trimMaterial,
        'outfit-' + key + '-tunic-hem',
        style.torso * 1.14, style.torso * 1.14, style.depth * 1.01
      ));
    }
  }

  // Sleeves and forearm sections are attached to the existing shoulder/arm rig.
  for (const side of ['L', 'R']) {
    const upper = bone('Bip01 ' + side + ' UpperArm');
    const forearm = bone('Bip01 ' + side + ' Forearm');
    const hand = bone('Bip01 ' + side + ' Hand');
    if (upper && forearm) {
      keep(addTube(upper, forearm.position.clone(), topMaterial,
        'outfit-' + key + '-sleeve-' + side + '-upper',
        style.sleeve * 1.1, style.sleeve, 0.9));
    }
    if (forearm && hand) {
      keep(addTube(forearm, hand.position.clone(), topMaterial,
        'outfit-' + key + '-sleeve-' + side + '-forearm',
        style.sleeve, style.sleeve * 0.72, 0.88));
      keep(addCuff(forearm, hand.position.clone(), trimMaterial,
        'outfit-' + key + '-cuff-' + side, style.sleeve * 0.73));
    }
  }

  // Trousers cover both upper and lower leg segments; cargo roles receive real pocket meshes.
  for (const side of ['L', 'R']) {
    const thigh = bone('Bip01 ' + side + ' Thigh');
    const calf = bone('Bip01 ' + side + ' Calf');
    const foot = bone('Bip01 ' + side + ' Foot');
    if (thigh && calf) {
      const vector = calf.position.clone();
      keep(addTube(thigh, vector, pantsMaterial,
        'outfit-' + key + '-trouser-' + side + '-thigh',
        style.leg * 1.12, style.leg * 0.92, 0.86));
      if (style.cargo) keep(addCargoPocket(thigh, vector, trimMaterial,
        'outfit-' + key + '-cargo-pocket-' + side, style.leg));
    }
    if (calf && foot) {
      keep(addTube(calf, foot.position.clone(), pantsMaterial,
        'outfit-' + key + '-trouser-' + side + '-calf',
        style.leg * 0.86, style.leg * 0.62, 0.86));
    }
  }

  // Jacket roles receive shoulder/collar trim as actual geometry, not a color-only material swap.
  if (style.jacket) {
    const neck = bone('Bip01 Neck'), head = bone('Bip01 Head');
    if (neck && head) {
      keep(addCuff(neck, head.position.clone(), trimMaterial,
        'outfit-' + key + '-collar', Math.max(0.055, style.sleeve * 0.9)));
    }
  }

  const result = {
    key,
    label: style.label,
    meshCount: meshes.length,
    meshNames: meshes.map(mesh => mesh.name),
    riggedToBones: meshes.every(mesh => mesh.parent?.isBone),
    ownedMaterials
  };
  return result;
}

export const CHARACTER_OUTFIT_KEYS = Object.keys(OUTFITS);
