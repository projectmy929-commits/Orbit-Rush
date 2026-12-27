import assert from 'node:assert/strict';
import { createInputController } from '../player.js';

let now = 1000;
Object.defineProperty(globalThis, 'performance', {
  configurable: true,
  value: { now: () => now }
});

const canvasListeners = new Map();
const windowListeners = new Map();
globalThis.window = {
  addEventListener(type, fn) { windowListeners.set(type, fn); },
  removeEventListener(type) { windowListeners.delete(type); }
};
const canvas = {
  addEventListener(type, fn) { canvasListeners.set(type, fn); },
  removeEventListener(type) { canvasListeners.delete(type); }
};

const received = [];
const handlers = {
  lane(value) { received.push(['lane', value]); return true; },
  jump() { received.push(['jump']); return true; },
  slide() { received.push(['slide']); return true; },
  rush() { received.push(['rush']); return true; },
  pause() { received.push(['pause']); }
};
const input = createInputController(canvas, handlers, {
  swipeThreshold: 25,
  bufferMs: 150,
  laneDelayMs: 150,
  doubleTapMs: 300
});

function swipe(dx, dy = 0) {
  const down = canvasListeners.get('pointerdown');
  const up = canvasListeners.get('pointerup');
  down({ isPrimary: true, pointerId: 1, clientX: 100, clientY: 100 });
  up({ pointerId: 1, clientX: 100 + dx, clientY: 100 + dy });
}
function tap() { swipe(0, 0); }

swipe(-40);
assert.deepEqual(received.pop(), ['lane', -1], 'left swipe changes lane');
now += 200;
swipe(40);
assert.deepEqual(received.pop(), ['lane', 1], 'right swipe changes lane');
now += 200;
swipe(0, -40);
assert.deepEqual(received.pop(), ['jump'], 'up swipe jumps');
now += 200;
swipe(0, 40);
assert.deepEqual(received.pop(), ['slide'], 'down swipe slides');
now += 200;
tap();
now += 100;
tap();
assert.deepEqual(received.pop(), ['rush'], 'double tap activates Rush');

windowListeners.get('keydown')({ key: 'ArrowUp', repeat: false, preventDefault() {} });
assert.deepEqual(received.pop(), ['jump'], 'keyboard up arrow jumps');
windowListeners.get('keydown')({ key: 'ArrowDown', repeat: false, preventDefault() {} });
assert.deepEqual(received.pop(), ['slide'], 'keyboard down arrow slides');
windowListeners.get('keydown')({ key: 'p', repeat: false, preventDefault() {} });
assert.deepEqual(received.pop(), ['pause'], 'P pauses the game');

input.dispose();
assert.equal(canvasListeners.size, 0, 'dispose removes canvas listeners');
assert.equal(windowListeners.size, 0, 'dispose removes keyboard listener');
console.log('Lucknow Run input QA PASS: swipe lanes, jump, slide, double-tap Rush, keyboard and listener cleanup.');
