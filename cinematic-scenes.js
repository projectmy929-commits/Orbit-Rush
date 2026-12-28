import * as THREE from './three.module.js';

const SCENES = {
  station: { sky: 0x263c4c, ground: 0x514b3e, light: 0xffd7a0 },
  market: { sky: 0x506a70, ground: 0x66513c, light: 0xffd18b },
  'old-city': { sky: 0x344d5b, ground: 0x524638, light: 0xf4c48a },
  heritage: { sky: 0x526477, ground: 0x665341, light: 0xffd49a },
  night: { sky: 0x101d38, ground: 0x252f3c, light: 0x9ec6ff },
  'rain-boss': { sky: 0x142a3a, ground: 0x35474a, light: 0xaadcf0 }
};

function makeMaterial(color, roughness = 0.82, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addBox(parent, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, material, x, y, z, radiusTop, radiusBottom, height, segments = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addDome(parent, material, x, y, z, radius = 0.8) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  addCylinder(parent, material, x, y - 0.12, z, radius * 0.76, radius * 0.82, 0.24);
  return mesh;
}

function addArch(parent, stone, x, y, z, width = 2.2, height = 3.1) {
  addBox(parent, stone, x - width * 0.46, y + height * 0.42, z, width * 0.13, height * 0.84, 0.42);
  addBox(parent, stone, x + width * 0.46, y + height * 0.42, z, width * 0.13, height * 0.84, 0.42);
  addBox(parent, stone, x, y + height * 0.91, z, width * 0.98, height * 0.16, 0.42);
  const curve = new THREE.Mesh(
    new THREE.TorusGeometry(width * 0.42, 0.12, 8, 28, Math.PI),
    stone
  );
  curve.position.set(x, y + height * 0.84, z);
  curve.rotation.z = Math.PI;
  parent.add(curve);
}

function addLamp(parent, poleMaterial, glowMaterial, x, z, height = 3.2) {
  addCylinder(parent, poleMaterial, x, height / 2, z, 0.055, 0.075, height);
  const arm = addBox(parent, poleMaterial, x + 0.22, height, z, 0.5, 0.07, 0.08);
  arm.rotation.z = -0.12;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), glowMaterial);
  bulb.position.set(x + 0.42, height - 0.1, z);
  parent.add(bulb);
}

function addMarketShop(parent, x, z, width, wall, trim, awning) {
  addBox(parent, wall, x, 1.7, z, width, 3.4, 1.25);
  addBox(parent, trim, x, 3.45, z - 0.03, width + 0.18, 0.16, 1.38);
  addBox(parent, awning, x, 2.35, z - 0.72, width * 0.88, 0.52, 0.52);
  addBox(parent, trim, x, 1.08, z - 0.67, width * 0.66, 1.08, 0.12);
  for (let i = -1; i <= 1; i++) addBox(parent, wall, x + i * width * 0.22, 1.1, z - 0.75, 0.045, 1.18, 0.05);
}

function buildScene(root, theme) {
  const palette = SCENES[theme] || SCENES.station;
  const stone = makeMaterial(theme === 'night' ? 0x354355 : 0xcbb894);
  const lightStone = makeMaterial(theme === 'rain-boss' ? 0xb7c8c6 : 0xe7d6b4);
  const dark = makeMaterial(0x26312e);
  const brick = makeMaterial(theme === 'night' ? 0x32425a : 0x925c43);
  const trim = makeMaterial(0x72523b, 0.72);
  const green = makeMaterial(0x2c5144);
  const road = makeMaterial(palette.ground, 0.98);
  const gold = new THREE.MeshStandardMaterial({ color: palette.light, emissive: palette.light, emissiveIntensity: 0.55, roughness: 0.3 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), road);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.12;
  root.add(floor);
  addBox(root, road, 0, -0.22, 2.6, 24, 0.18, 5.5);

  if (theme === 'station') {
    addBox(root, lightStone, 0, 1.45, -3.4, 12.2, 3.05, 1.25);
    for (let x = -4.5; x <= 4.5; x += 2.25) {
      addArch(root, brick, x, 0.05, -2.72, 1.7, 2.45);
      addBox(root, dark, x, 1.03, -2.47, 0.68, 1.75, 0.12);
    }
    addBox(root, trim, 0, 3.1, -3.4, 13, 0.28, 1.6);
    addDome(root, brick, -4.2, 3.28, -3.2, 0.92);
    addDome(root, brick, 0, 3.45, -3.2, 1.18);
    addDome(root, brick, 4.2, 3.28, -3.2, 0.92);
    addCylinder(root, gold, 0, 4.2, -3.1, 0.07, 0.07, 0.55);
  } else if (theme === 'market') {
    addMarketShop(root, -4.2, -2.8, 4.1, lightStone, brick, makeMaterial(0xa34c36));
    addMarketShop(root, 0, -3.5, 4.2, stone, green, makeMaterial(0xd0a34d));
    addMarketShop(root, 4.2, -2.8, 4.1, lightStone, brick, makeMaterial(0x456b76));
    for (let x = -4; x <= 4; x += 2) addLamp(root, trim, gold, x, 0.3, 2.8);
    addBox(root, dark, 0, 0.5, -0.1, 0.6, 1, 0.48);
  } else if (theme === 'old-city') {
    addBox(root, brick, -5.5, 2, -3.7, 3.1, 4, 1.5);
    addBox(root, stone, 5.5, 2, -3.7, 3.1, 4, 1.5);
    addArch(root, lightStone, 0, 0, -3.25, 4.1, 3.8);
    addArch(root, trim, -5.1, 0.1, 0.3, 2.5, 3);
    addArch(root, trim, 5.1, 0.1, 0.3, 2.5, 3);
    for (let x of [-4.2, 4.2]) addDome(root, green, x, 3.8, -3.6, 0.58);
    addBox(root, dark, 0, 0.04, 1.4, 3.2, 0.08, 7.5);
  } else if (theme === 'heritage') {
    addBox(root, lightStone, 0, 2.1, -4.2, 10.5, 4.2, 0.85);
    addArch(root, brick, 0, 0.05, -3.65, 5.2, 4.4);
    for (let x of [-4.3, 4.3]) {
      addCylinder(root, stone, x, 2.8, -3.7, 0.42, 0.56, 5.1);
      addDome(root, brick, x, 5.38, -3.7, 0.66);
    }
    addDome(root, lightStone, 0, 4.55, -4.15, 1.25);
    addBox(root, green, -7.1, 1.4, -4, 2.6, 2.8, 1);
    addBox(root, green, 7.1, 1.4, -4, 2.6, 2.8, 1);
  } else if (theme === 'night') {
    for (let x = -6; x <= 6; x += 3) {
      const height = 3.2 + (Math.abs(x) % 4) * 0.35;
      addBox(root, stone, x, height / 2, -4.5, 2.3, height, 1.7);
      for (let y = 1; y < height - 0.5; y += 1.1) addBox(root, gold, x, y, -3.58, 0.34, 0.44, 0.05);
    }
    addLamp(root, trim, gold, -4.4, 0.4, 4.2);
    addLamp(root, trim, gold, 4.4, 0.4, 4.2);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 12), gold);
    moon.position.set(4.7, 5.5, -5.2);
    root.add(moon);
  } else {
    addBox(root, lightStone, 0, 2, -4.1, 11.5, 4, 1.1);
    addBox(root, brick, 0, 4.08, -4.1, 12, 0.22, 1.4);
    addArch(root, green, 0, 0.1, -3.46, 3.6, 3.6);
    addBox(root, dark, -3.5, 1.1, -3.38, 1.2, 1.7, 0.12);
    addBox(root, dark, 3.5, 1.1, -3.38, 1.2, 1.7, 0.12);
    const screenMaterial = new THREE.MeshStandardMaterial({ color: 0x173a45, emissive: 0x167b9a, emissiveIntensity: 1.2, roughness: 0.24, metalness: 0.2 });
    addBox(root, screenMaterial, 0, 2.3, -2.95, 2.25, 1.28, 0.14);
    addBox(root, gold, 0, 2.3, -2.84, 1.75, 0.92, 0.035);
    addLamp(root, trim, gold, -6.2, 0.4, 4.1);
    addLamp(root, trim, gold, 6.2, 0.4, 4.1);
  }

  if (theme === 'rain-boss') {
    const count = 150;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 7;
      positions[i * 3 + 2] = -Math.random() * 12;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rain = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xb5d9e9, size: 0.065, transparent: true, opacity: 0.68 }));
    root.add(rain);
    root.userData.rain = rain;
  }
}

export function createCinematicStage(canvas) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(1, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } catch (error) {
    canvas.dataset.error = String(error?.message || error);
    return null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(0, 4.6, 11.2);
  camera.lookAt(0, 1.45, -1.7);
  const ambient = new THREE.HemisphereLight(0xe8f2ff, 0x455246, 1.35);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xffddb1, 2.1);
  key.position.set(-5, 8, 7);
  scene.add(key);
  let stageRoot = null;
  let theme = 'station';
  let disposed = false;

  function disposeRoot(root) {
    if (!root) return;
    root.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
    });
    scene.remove(root);
  }

  function setScene(nextTheme) {
    theme = SCENES[nextTheme] ? nextTheme : 'station';
    if (stageRoot) disposeRoot(stageRoot);
    stageRoot = new THREE.Group();
    buildScene(stageRoot, theme);
    scene.background = new THREE.Color(SCENES[theme].sky);
    scene.fog = new THREE.Fog(SCENES[theme].sky, 13, 34);
    scene.add(stageRoot);
    canvas.parentElement?.classList.add('has-3d');
    canvas.dataset.ready = 'true';
    resize();
    render(0);
  }

  function resize() {
    if (disposed) return;
    const width = Math.max(1, Math.round(canvas.clientWidth || canvas.parentElement?.clientWidth || 320));
    const height = Math.max(1, Math.round(canvas.clientHeight || canvas.parentElement?.clientHeight || 160));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function render(time = 0) {
    if (disposed || !stageRoot) return;
    stageRoot.rotation.y = Math.sin(time * 0.24) * 0.025;
    stageRoot.position.y = Math.sin(time * 1.15) * 0.025;
    const rain = stageRoot.userData.rain;
    if (rain) {
      const attr = rain.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - 8 * (1 / 60);
        let z = attr.getZ(i) + 1.2 * (1 / 60);
        if (y < 0) { y = 6.8; z = -Math.random() * 12; }
        attr.setY(i, y);
        attr.setZ(i, z);
      }
      attr.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    disposed = true;
    disposeRoot(stageRoot);
    renderer.dispose();
    canvas.parentElement?.classList.remove('has-3d');
    delete canvas.dataset.ready;
  }

  setScene('station');
  return { setScene, resize, render, dispose, getScene: () => theme };
}
