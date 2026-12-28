import * as THREE from './three.module.js';

const OUTFITS = {
  arjun: {
    label: 'Black oversized skull-back T-shirt, baggy washed light-blue denim jeans, white sneakers and rig-mounted canvas backpack',
    top: 0x173f2c, pants: 0x111416, trim: 0x315b42,
    torso: 0.178, sleeve: 0.074, leg: 0.105, depth: 0.78,
    longTop: 0, cargo: false, jacket: false
  },
  meera: {
    label: 'Turquoise Indian kurta, dark denim jeans and white sneakers',
    top: 0x247b78, pants: 0x27384f, trim: 0xd6b36b,
    torso: 0.168, sleeve: 0.068, leg: 0.096, depth: 0.76,
    longTop: 0.32, cargo: false, jacket: false
  },
  kabir: {
    label: 'Dark jacket, cargo trousers and white sneakers',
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


function makeFabricTexture(base, fibre, seed, denim = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable for outfit fabric texture');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < 6200; i++) {
    const x = Math.floor(random() * 512);
    const y = Math.floor(random() * 512);
    const alpha = 0.025 + random() * (denim ? 0.075 : 0.045);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = fibre;
    ctx.lineWidth = denim ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (denim ? 3 : 1), y + (denim ? 5 : 2));
    ctx.stroke();
  }
  if (denim) {
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#d5e1e6';
    ctx.lineWidth = 3;
    for (let y = 28; y < 512; y += 62) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y + 8);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = Math.min(4, 8);
  return texture;
}

function makeSkullPrintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable for skull print');
  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = '#f4f2ec';
  ctx.beginPath();
  ctx.ellipse(256, 205, 145, 154, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(148, 292);
  ctx.quadraticCurveTo(256, 344, 364, 292);
  ctx.lineTo(346, 390);
  ctx.quadraticCurveTo(256, 433, 166, 390);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#111214';
  ctx.beginPath();
  ctx.ellipse(194, 220, 52, 64, -0.14, 0, Math.PI * 2);
  ctx.ellipse(318, 220, 52, 64, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(256, 267);
  ctx.lineTo(226, 315);
  ctx.lineTo(286, 315);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(182, 356, 148, 30);
  ctx.fillStyle = '#f4f2ec';
  for (let x = 198; x <= 310; x += 28) ctx.fillRect(x, 350, 8, 44);
  ctx.fillStyle = '#111214';
  ctx.fillRect(0, 0, 28, 512);
  ctx.fillRect(484, 0, 28, 512);
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillRect(0, 488, 512, 24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, 8);
  return texture;
}

function addStreetSegment(parentBone, endVector, material, name, radiusStart, radiusEnd, depthScale = 0.9, widthScale = 1) {
  const length = endVector.length();
  if (!Number.isFinite(length) || length < 0.025) return null;
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length + 0.035, 28, 8, false);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(endVector).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endVector.clone().normalize());
  // CylinderGeometry's local X/Z axes become the depth/width of the garment cross-section.
  mesh.scale.set(depthScale, 1, widthScale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isCharacterOutfitMesh = true;
  parentBone.add(mesh);
  return mesh;
}

function addStreetCuff(parentBone, endVector, material, name, radius) {
  const length = endVector.length();
  if (length < 0.025) return null;
  const geometry = new THREE.CylinderGeometry(radius * 0.99, radius * 1.01, 0.035, 24, 1, true);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(endVector).multiplyScalar(0.92);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endVector.clone().normalize());
  mesh.scale.set(0.9, 1, 1);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isCharacterOutfitMesh = true;
  parentBone.add(mesh);
  return mesh;
}

function makePrintPlane(name, texture, width, height, outwardSign) {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.025,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.name = name;
  mesh.renderOrder = 3;
  mesh.userData.isCharacterOutfitMesh = true;
  const xAxis = new THREE.Vector3(0, 0, outwardSign < 0 ? -1 : 1);
  const yAxis = new THREE.Vector3(1, 0, 0);
  const zAxis = new THREE.Vector3(0, outwardSign, 0);
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  mesh.quaternion.setFromRotationMatrix(basis);
  return mesh;
}

function createSecondaryClothPanel(parentBone, material, name, width, length, depth) {
  const columns = 5, rows = 6;
  const rest = [], current = [], previous = [], indices = [];
  const flat = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const point = new THREE.Vector3(
        (column / columns - 0.5) * width,
        -(row / rows) * length,
        -depth
      );
      rest.push(point.clone());
      current.push(point.clone());
      previous.push(point.clone());
      flat.push(point.x, point.y, point.z);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.isCharacterOutfitMesh = true;
  mesh.userData.isSecondaryCloth = true;
  parentBone.add(mesh);
  let phase = 0;
  for (let i = 0; i < name.length; i++) phase = (phase * 31 + name.charCodeAt(i)) >>> 0;
  return { mesh, rest, current, previous, columns, rows, width, length, depth, phase: (phase % 997) / 997, maxDisplacement: 0 };
}

function solveClothPair(current, restLength, a, b, fixedA, fixedB) {
  const delta = new THREE.Vector3().subVectors(current[b], current[a]);
  const length = delta.length();
  if (length < 1e-6) return;
  const correction = delta.multiplyScalar((length - restLength) / length);
  if (fixedA && fixedB) return;
  if (fixedA) current[b].addScaledVector(correction, -1);
  else if (fixedB) current[a].add(correction);
  else {
    current[a].addScaledVector(correction, 0.5);
    current[b].addScaledVector(correction, -0.5);
  }
}

/** Delta-time Verlet cloth with pinned waist vertices and a conservative body keep-out plane. */
export function updateCharacterOutfitPhysics(outfit, delta, motion = {}, quality = 'medium') {
  if (!outfit?.clothPanels?.length || !Number.isFinite(delta) || delta <= 0) return;
  const tier = quality === 'high' ? 'high' : quality === 'low' ? 'low' : 'medium';
  const substeps = tier === 'high' ? 3 : tier === 'medium' ? 2 : 1;
  const iterations = tier === 'high' ? 6 : tier === 'medium' ? 4 : 2;
  const step = Math.min(0.025, Math.max(0.001, Math.min(delta, 0.06) / substeps));
  const velocityX = THREE.MathUtils.clamp(Number(motion.velocityX) || 0, -8, 8);
  const speed = THREE.MathUtils.clamp(Number(motion.speed) || 0, 0, 10);
  const time = Number(motion.time) || 0;
  const action = String(motion.action || '');
  for (const panel of outfit.clothPanels) {
    const { columns, rows, current, previous, rest } = panel;
    const stride = columns + 1;
    const damping = tier === 'low' ? 0.955 : tier === 'medium' ? 0.972 : 0.982;
    const wind = Math.sin(time * 1.65 + panel.phase * Math.PI * 2) * (0.20 + speed * 0.025);
    const turnForce = -velocityX * 0.055;
    const jumpForce = action === 'jump' ? 0.55 : action === 'fall' || action === 'catch' ? -0.18 : 0;
    for (let substep = 0; substep < substeps; substep++) {
      for (let row = 1; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
          const index = row * stride + column;
          const point = current[index], old = previous[index];
          const vx = (point.x - old.x) * damping;
          const vy = (point.y - old.y) * damping;
          const vz = (point.z - old.z) * damping;
          old.copy(point);
          point.x += vx + (turnForce + wind * 0.32) * step * step;
          point.y += vy + (-2.8 + jumpForce) * step * step;
          point.z += vz + wind * 0.22 * step * step;
        }
      }
      for (let iteration = 0; iteration < iterations; iteration++) {
        for (let row = 0; row <= rows; row++) {
          for (let column = 0; column <= columns; column++) {
            const index = row * stride + column;
            const fixed = row === 0;
            if (column < columns) {
              const right = index + 1;
              solveClothPair(current, panel.width / columns, index, right, fixed, row === 0);
            }
            if (row < rows) {
              const below = index + stride;
              solveClothPair(current, panel.length / rows, index, below, fixed, false);
            }
          }
        }
        for (let column = 0; column <= columns; column++) {
          const pinned = column;
          current[pinned].copy(rest[pinned]);
        }
      }
      for (let row = 1; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
          const point = current[row * stride + column];
          // The fabric stays behind the torso; this is a stable capsule-like keep-out approximation.
          if (point.z > -panel.depth * 0.28) point.z = -panel.depth * 0.28;
        }
      }
    }
    const attribute = panel.mesh.geometry.attributes.position;
    let maxDisplacement = 0;
    for (let index = 0; index < current.length; index++) {
      const point = current[index];
      attribute.setXYZ(index, point.x, point.y, point.z);
      maxDisplacement = Math.max(maxDisplacement, point.distanceTo(rest[index]));
    }
    attribute.needsUpdate = true;
    panel.mesh.geometry.computeVertexNormals();
    panel.maxDisplacement = maxDisplacement;
  }
}

function addArjunStreetwear(bones, key) {
  const bone = name => bones.get(CANONICAL(name)) || null;
  const ownedMaterials = [];
  const ownedTextures = [];
  const meshes = [];
  const clothPanels = [];
  const keep = mesh => { if (mesh) meshes.push(mesh); return mesh; };
  const ownTexture = texture => { ownedTextures.push(texture); return texture; };

  const teeTexture = ownTexture(makeFabricTexture('#111214', '#777b80', 31));
  const denimTexture = ownTexture(makeFabricTexture('#739bc4', '#d4e1ed', 73, true));
  const tee = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: teeTexture, roughness: 0.94, metalness: 0.01,
    bumpMap: teeTexture, bumpScale: 0.012, side: THREE.DoubleSide
  });
  tee.name = 'Arjun oversized black cotton T-shirt';
  const denim = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: denimTexture, roughness: 0.96, metalness: 0,
    bumpMap: denimTexture, bumpScale: 0.022, side: THREE.DoubleSide
  });
  denim.name = 'Arjun faded light-blue washed denim';
  const black = makeFabricMaterial(0x101113, 'Arjun black T-shirt trim');
  const white = new THREE.MeshStandardMaterial({ color: 0xf5f4ef, roughness: 0.76, metalness: 0.02 });
  white.name = 'Arjun white leather sneaker';
  const soleMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e7e0, roughness: 0.9 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.23, metalness: 0.86 });
  const watchBlack = new THREE.MeshStandardMaterial({ color: 0x111315, roughness: 0.32, metalness: 0.28 });
  ownedMaterials.push(tee, denim, black, white, soleMaterial, silver, watchBlack);

  // Oversized cotton tee: four fitted-but-loose torso panels and short, broad sleeves.
  const torso = [
    ['Bip01 Pelvis', 'Bip01 Spine', 0.205, 0.205],
    ['Bip01 Spine', 'Bip01 Spine1', 0.205, 0.211],
    ['Bip01 Spine1', 'Bip01 Spine2', 0.211, 0.205],
    ['Bip01 Spine2', 'Bip01 Neck', 0.205, 0.176]
  ];
  for (let i = 0; i < torso.length; i++) {
    const [fromName, toName, r0, r1] = torso[i];
    const from = bone(fromName), to = bone(toName);
    if (!from || !to) continue;
    keep(addStreetSegment(from, to.position.clone(), tee,
      'outfit-arjun-oversized-tee-torso-' + i, r0, r1, 0.9, 1.08));
  }
  const pelvis = bone('Bip01 Pelvis'), spine = bone('Bip01 Spine');
  if (pelvis && spine) {
    keep(addStreetCuff(pelvis, spine.position.clone(), black,
      'outfit-arjun-tee-bottom-hem', 0.203));
  }
  for (const side of ['L', 'R']) {
    const upper = bone('Bip01 ' + side + ' UpperArm');
    const forearm = bone('Bip01 ' + side + ' Forearm');
    if (upper && forearm) {
      const shortSleeve = forearm.position.clone().multiplyScalar(0.53);
      keep(addStreetSegment(upper, shortSleeve, tee,
        'outfit-arjun-half-sleeve-' + side, 0.103, 0.087, 0.93, 1.02));
      keep(addStreetCuff(upper, shortSleeve, black,
        'outfit-arjun-sleeve-hem-' + side, 0.087));
    }
  }

  // Large back print and compact front chest mark are flat print planes over the cloth surface.
  const spine1 = bone('Bip01 Spine1');
  const spine2 = bone('Bip01 Spine2');
  const skullTexture = ownTexture(makeSkullPrintTexture());
  if (spine1) {
    const skull = makePrintPlane('outfit-arjun-large-white-skull-back-print', skullTexture, 0.255, 0.285, -1);
    skull.position.set(0.025, -0.153, 0);
    spine1.add(skull);
    keep(skull);
  }
  if (spine2) {
    const chestCanvas = document.createElement('canvas');
    chestCanvas.width = chestCanvas.height = 256;
    const ctx = chestCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = '#f3f2ed';
      ctx.font = 'bold 92px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LR', 128, 132);
    }
    const chestTexture = ownTexture(new THREE.CanvasTexture(chestCanvas));
    chestTexture.colorSpace = THREE.SRGBColorSpace;
    const mark = makePrintPlane('outfit-arjun-small-front-chest-mark', chestTexture, 0.07, 0.045, 1);
    mark.position.set(-0.025, 0.166, 0);
    spine2.add(mark);
    keep(mark);
  }

  // Loose washed denim jeans: wider thigh/calf panels, stitched hems and front utility pockets.
  for (const side of ['L', 'R']) {
    const thigh = bone('Bip01 ' + side + ' Thigh');
    const calf = bone('Bip01 ' + side + ' Calf');
    const foot = bone('Bip01 ' + side + ' Foot');
    if (thigh && calf) {
      const legVector = calf.position.clone();
      keep(addStreetSegment(thigh, legVector, denim,
        'outfit-arjun-baggy-jeans-' + side + '-thigh', 0.148, 0.137, 0.9, 1.12));
      keep(addStreetCuff(thigh, legVector, black,
        'outfit-arjun-jeans-thigh-seam-' + side, 0.139));
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.095, 0.025), denim);
      pocket.name = 'outfit-arjun-denim-front-pocket-' + side;
      pocket.position.copy(legVector).multiplyScalar(0.42);
      pocket.position.y += 0.075;
      pocket.position.z += side === 'L' ? -0.105 : 0.105;
      pocket.castShadow = true;
      pocket.receiveShadow = true;
      pocket.userData.isCharacterOutfitMesh = true;
      thigh.add(pocket);
      keep(pocket);
    }
    if (calf && foot) {
      const calfVector = foot.position.clone();
      keep(addStreetSegment(calf, calfVector, denim,
        'outfit-arjun-baggy-jeans-' + side + '-calf', 0.137, 0.111, 0.88, 1.1));
      keep(addStreetCuff(calf, calfVector, denim,
        'outfit-arjun-wide-jeans-ankle-hem-' + side, 0.112));
    }
  }

  // Chunky white trainers follow the foot/toe bones; the sculpted toe and rubber sole stay separate.
  for (const side of ['L', 'R']) {
    const foot = bone('Bip01 ' + side + ' Foot');
    const toe = bone('Bip01 ' + side + ' Toe0');
    if (!foot || !toe) continue;
    const toeVector = toe.position.clone();
    const direction = toeVector.clone().normalize();
    const shoeGroup = new THREE.Group();
    shoeGroup.name = 'outfit-arjun-white-trainer-' + side;
    shoeGroup.position.copy(toeVector).multiplyScalar(0.48);
    shoeGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    foot.add(shoeGroup);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.045), soleMaterial);
    sole.name = 'outfit-arjun-white-trainer-rubber-sole-' + side;
    sole.position.z = -0.045;
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoeGroup.add(sole);
    const upperShoe = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.31, 0.105), white);
    upperShoe.name = 'outfit-arjun-white-trainer-upper-' + side;
    upperShoe.position.z = 0.012;
    upperShoe.castShadow = true;
    upperShoe.receiveShadow = true;
    shoeGroup.add(upperShoe);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), white);
    toeCap.name = 'outfit-arjun-white-trainer-toe-cap-' + side;
    toeCap.scale.set(0.9, 1.05, 0.62);
    toeCap.position.y = 0.13;
    toeCap.position.z = 0.02;
    toeCap.castShadow = true;
    shoeGroup.add(toeCap);
    for (let lace = 0; lace < 4; lace++) {
      const laceMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.012, 0.009), soleMaterial
      );
      laceMesh.name = 'outfit-arjun-white-trainer-lace-' + side + '-' + lace;
      laceMesh.position.set(0, 0.07 - lace * 0.045, 0.07);
      shoeGroup.add(laceMesh);
    }
    meshes.push(sole, upperShoe, toeCap, ...shoeGroup.children.filter(mesh => mesh.name.includes('lace')));
  }

  // Minimal silver chain and a black metal wristwatch.
  const neck = bone('Bip01 Neck');
  if (neck) {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.006, 8, 36), silver);
    chain.name = 'outfit-arjun-silver-neck-chain';
    chain.rotation.y = Math.PI / 2;
    chain.position.x = -0.025;
    chain.castShadow = true;
    neck.add(chain);
    keep(chain);
    const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.034, 0.008), silver);
    pendant.name = 'outfit-arjun-chain-pendant';
    pendant.position.set(-0.075, 0, -0.082);
    neck.add(pendant);
    keep(pendant);
  }
  const leftForearm = bone('Bip01 L Forearm');
  const leftHand = bone('Bip01 L Hand');
  if (leftForearm && leftHand) {
    const watch = new THREE.Group();
    watch.name = 'outfit-arjun-black-wristwatch';
    watch.position.copy(leftHand.position).multiplyScalar(0.8);
    leftForearm.add(watch);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.052, 18, 1, true), watchBlack);
    strap.name = 'outfit-arjun-wristwatch-strap';
    strap.rotation.z = Math.PI / 2;
    watch.add(strap);
    const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.075, 0.025), silver);
    caseMesh.name = 'outfit-arjun-wristwatch-case';
    caseMesh.position.y = 0.01;
    watch.add(caseMesh);
    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.009), watchBlack);
    dial.name = 'outfit-arjun-wristwatch-black-dial';
    dial.position.z = 0.018;
    watch.add(dial);
    meshes.push(strap, caseMesh, dial);
  }

  if (spine1) {
    const packFabric = makeFabricMaterial(0x26313b, 'Arjun charcoal fabric backpack');
    const packTrim = makeFabricMaterial(0x11171c, 'Arjun backpack straps and trim');
    ownedMaterials.push(packFabric, packTrim);
    const bag = (name, geometry, material, position) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.isCharacterOutfitMesh = true;
      spine1.add(mesh);
      keep(mesh);
      return mesh;
    };
    bag('outfit-arjun-backpack-main-shell', new THREE.BoxGeometry(0.34,0.18,0.30), packFabric, [0.03,-0.205,0]);
    bag('outfit-arjun-backpack-top-flap', new THREE.BoxGeometry(0.10,0.195,0.31), packTrim, [0.21,-0.205,0]);
    bag('outfit-arjun-backpack-front-pocket', new THREE.BoxGeometry(0.13,0.035,0.22), packTrim, [-0.075,-0.302,0]);
    for (const side of [-1,1]) bag('outfit-arjun-backpack-strap-'+side, new THREE.BoxGeometry(0.29,0.035,0.038), packTrim, [0.025,-0.105,side*0.105]);
  }

  if (pelvis) {
    const panel = createSecondaryClothPanel(pelvis, tee, 'outfit-arjun-dynamic-back-hem', 0.25, 0.17, 0.16);
    meshes.push(panel.mesh);
    clothPanels.push(panel);
  }

  return {
    key,
    clothPanels,
    label: 'Black oversized skull-back T-shirt, baggy washed light-blue denim jeans, chunky white sneakers, charcoal backpack, silver chain and black wristwatch',
    meshCount: meshes.length,
    meshNames: meshes.map(mesh => mesh.name),
    meshes,
    riggedToBones: meshes.every(mesh => {
      let parent = mesh.parent;
      while (parent && !parent.isBone) parent = parent.parent;
      return !!parent;
    }),
    ownedMaterials,
    ownedTextures
  };
}

/**
 * Adds separate, real Three.js garment meshes to the existing Rocketbox biped.
 * Each piece is parented to the matching deform bone, so it follows the source rig
 * without replacing the source skin, skeleton, animation mixer or collision capsule.
 */
export function applyCharacterOutfit(modelRoot, key) {
  const style = OUTFITS[key];
  if (!modelRoot) return null;
  const bones = new Map();
  modelRoot.traverse(node => {
    if (node.isBone) bones.set(CANONICAL(node.name), node);
  });
  if (key === 'arjun') return addArjunStreetwear(bones, key);
  if (!style) return null;

  const bone = name => bones.get(CANONICAL(name)) || null;
  const ownedMaterials = [
    makeFabricMaterial(style.top, key + ' fabric top'),
    makeFabricMaterial(style.pants, key + ' fabric trousers'),
    makeFabricMaterial(style.trim, key + ' garment trim')
  ];
  const [topMaterial, pantsMaterial, trimMaterial] = ownedMaterials;
  const meshes = [];
  const clothPanels = [];
  const ownedTextures = [];
  if (key === 'meera') {
    const denim = makeFabricTexture('#253a55', '#9caec0', 219, true);
    pantsMaterial.map = denim;
    pantsMaterial.bumpMap = denim;
    pantsMaterial.bumpScale = 0.018;
    pantsMaterial.needsUpdate = true;
    ownedTextures.push(denim);
  }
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

  // Meera and Kabir receive shoes that follow both foot/toe bones during locomotion.
  if (key === 'meera' || key === 'kabir') {
    const shoeUpper = new THREE.MeshStandardMaterial({ color: key === 'meera' ? 0xf2f0e9 : 0xe4e5e2, roughness: 0.78, metalness: 0.01 });
    const shoeSole = new THREE.MeshStandardMaterial({ color: 0xc8cbc8, roughness: 0.9, metalness: 0.01 });
    ownedMaterials.push(shoeUpper, shoeSole);
    for (const side of ['L','R']) {
      const foot = bone('Bip01 ' + side + ' Foot');
      const toe = bone('Bip01 ' + side + ' Toe0');
      if (!foot || !toe) continue;
      const toeVector = toe.position.clone();
      const shoeGroup = new THREE.Group();
      shoeGroup.name = 'outfit-' + key + '-sneaker-' + side;
      shoeGroup.position.copy(toeVector).multiplyScalar(0.48);
      shoeGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), toeVector.clone().normalize());
      foot.add(shoeGroup);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.19,0.33,0.045), shoeSole);
      sole.name = 'outfit-' + key + '-sneaker-sole-' + side;
      sole.position.z = -0.045;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.17,0.30,0.105), shoeUpper);
      upper.name = 'outfit-' + key + '-sneaker-upper-' + side;
      upper.position.z = 0.012;
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.08,14,10), shoeUpper);
      toeCap.name = 'outfit-' + key + '-sneaker-toe-' + side;
      toeCap.scale.set(0.9,1.05,0.62);
      toeCap.position.set(0,0.13,0.02);
      for (const mesh of [sole,upper,toeCap]) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.isCharacterOutfitMesh = true;
        shoeGroup.add(mesh);
        meshes.push(mesh);
      }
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

  const pelvis = bone('Bip01 Pelvis');
  if (pelvis) {
    const panelLength = style.longTop > 0 ? Math.max(0.18, style.longTop * 0.82) : (style.jacket ? 0.28 : 0.16);
    const panel = createSecondaryClothPanel(
      pelvis, topMaterial, 'outfit-' + key + '-dynamic-back-hem',
      style.torso * 1.52, panelLength, style.torso * style.depth * 0.92
    );
    meshes.push(panel.mesh);
    clothPanels.push(panel);
  }

  const result = {
    key,
    clothPanels,
    label: style.label,
    meshCount: meshes.length,
    meshNames: meshes.map(mesh => mesh.name),
    meshes,
    riggedToBones: meshes.every(mesh => { let parent = mesh.parent; while (parent && !parent.isBone) parent = parent.parent; return !!parent; }),
    ownedMaterials,
    ownedTextures
  };
  return result;
}

export const CHARACTER_OUTFIT_KEYS = Object.keys(OUTFITS);
