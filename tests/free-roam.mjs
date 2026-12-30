import assert from 'node:assert/strict';
import { createFreeRoamController } from '../open-world-controller.js';
import { createOpenWorldSession } from '../open-world-session.js';

const listeners = new Map();
globalThis.window = {
  addEventListener(name, fn) { listeners.set(name, fn); },
  removeEventListener(name) { listeners.delete(name); }
};
const hero = {
  root: {
    position: { x: 0, y: 0, z: 0 },
    rotation: { y: 0 }
  },
  model: { userData: {} }
};
const camera = {
  position: { x: 0, y: 6.2, z: 10 },
  lookAt(x, y, z) { this.target = [x, y, z]; }
};
const controller = createFreeRoamController({ hero, camera, canvas: {}, speed: 5, bounds: {minX:-2,maxX:2,minZ:-3,maxZ:3} });
assert.equal(listeners.has('keydown'), true);
listeners.get('keydown')({ key: 'w', preventDefault() {} });
assert.equal(controller.update(0.1), true);
assert.ok(hero.root.position.z < 0);
assert.equal(hero.model.userData.freeRoamMoving, true);
listeners.get('keyup')({ key: 'w' });
assert.equal(controller.update(0.1), false);
controller.setDirection(1, 0);
for (let frame = 0; frame < 20; frame++) controller.update(0.05);
assert.equal(hero.root.position.x, 2, 'movement must respect the world boundary');
assert.ok(camera.target, 'camera should follow the player');
controller.stop();
assert.equal(controller.update(0.1), false);
controller.dispose();
assert.equal(listeners.size, 0);
await assert.rejects(createOpenWorldSession({fetcher:async()=>({ok:false,status:404})}),/manifest is not available/);
console.log('Free-roam controller QA PASS: keyboard input, movement, bounds, camera follow, disposal and GIS manifest fallback.');
