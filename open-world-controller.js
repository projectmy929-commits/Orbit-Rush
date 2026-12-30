const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createFreeRoamController({
  hero,
  camera,
  canvas,
  onExit = () => {},
  speed = 5.2,
  bounds = { minX: -7.5, maxX: 7.5, minZ: -118, maxZ: 10 },
  controls = []
} = {}) {
  if (!hero?.root || !camera || !canvas) {
    throw new TypeError('Free-roam controller requires a hero root, camera and canvas.');
  }

  const keys = new Set();
  const vector = { x: 0, z: 0 };
  let disposed = false;
  let enabled = true;
  let lastFacing = 0;

  const keyMap = new Map([
    ['w', [0, -1]], ['arrowup', [0, -1]],
    ['s', [0, 1]], ['arrowdown', [0, 1]],
    ['a', [-1, 0]], ['arrowleft', [-1, 0]],
    ['d', [1, 0]], ['arrowright', [1, 0]]
  ]);

  function onKeyDown(event) {
    if (disposed || !enabled) return;
    const key = String(event.key || '').toLowerCase();
    if (key === 'escape') {
      event.preventDefault();
      onExit();
      return;
    }
    if (!keyMap.has(key)) return;
    event.preventDefault();
    keys.add(key);
  }

  function onKeyUp(event) {
    keys.delete(String(event.key || '').toLowerCase());
  }

  function onBlur() {
    keys.clear();
    vector.x = 0;
    vector.z = 0;
  }

  function setDirection(x, z) {
    vector.x = clamp(Number(x) || 0, -1, 1);
    vector.z = clamp(Number(z) || 0, -1, 1);
  }

  function stop() {
    keys.clear();
    vector.x = 0;
    vector.z = 0;
  }

  function update(dt) {
    if (disposed || !enabled) return false;
    let x = vector.x;
    let z = vector.z;
    for (const key of keys) {
      const direction = keyMap.get(key);
      if (!direction) continue;
      x += direction[0];
      z += direction[1];
    }
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }

    const delta = clamp(Number(dt) || 0, 0, 0.05);
    if (length > 0.001) {
      hero.root.position.x = clamp(hero.root.position.x + x * speed * delta, bounds.minX, bounds.maxX);
      hero.root.position.z = clamp(hero.root.position.z + z * speed * delta, bounds.minZ, bounds.maxZ);
      lastFacing = Math.atan2(x, z);
      hero.root.rotation.y = lastFacing;
      if (hero.model) hero.model.userData.freeRoamMoving = true;
    } else if (hero.model) {
      hero.model.userData.freeRoamMoving = false;
    }

    const px = hero.root.position.x;
    const pz = hero.root.position.z;
    camera.position.x += (px - camera.position.x) * Math.min(1, delta * 5);
    camera.position.y += (6.2 - camera.position.y) * Math.min(1, delta * 3);
    camera.position.z += (pz + 10 - camera.position.z) * Math.min(1, delta * 5);
    camera.lookAt(px, 1.05, pz - 1.8);
    return length > 0.001;
  }

  function setEnabled(value) {
    enabled = !!value;
    if (!enabled) stop();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    for (const control of controls) {
      control.removeEventListener('pointerdown', control._freeRoamDown);
      control.removeEventListener('pointerup', control._freeRoamUp);
      control.removeEventListener('pointercancel', control._freeRoamUp);
      control.removeEventListener('lostpointercapture', control._freeRoamUp);
    }
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  for (const control of controls) {
    const x = Number(control.dataset?.moveX) || 0;
    const z = Number(control.dataset?.moveZ) || 0;
    const down = event => {
      event.preventDefault();
      control.setPointerCapture?.(event.pointerId);
      setDirection(x, z);
    };
    const up = () => setDirection(0, 0);
    control._freeRoamDown = down;
    control._freeRoamUp = up;
    control.addEventListener('pointerdown', down, { passive: false });
    control.addEventListener('pointerup', up);
    control.addEventListener('pointercancel', up);
    control.addEventListener('lostpointercapture', up);
  }

  return Object.freeze({ update, setDirection, stop, setEnabled, dispose });
}
