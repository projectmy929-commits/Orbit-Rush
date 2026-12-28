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
let laneAccepted = true;
const handlers = {
  lane(value) { received.push(['lane', value]); return laneAccepted; },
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

// Clearing between runs must discard buffered gestures and reset double-tap timing.
now += 250;
tap();
assert.equal(received.length, 0, 'A single tap must not activate Rush');
input.clear();
now += 100;
tap();
assert.equal(received.length, 0, 'A tap after clear must not combine with a pre-restart tap');

// A lane command held in the short input buffer must not leak into the next run.
now += 400;
laneAccepted = false;
swipe(-40);
assert.deepEqual(received.pop(), ['lane', -1], 'The rejected lane handler is called once and remains buffered');
input.clear();
laneAccepted = true;
input.tick();
assert.equal(received.length, 0, 'Cleared lane commands must not replay after restart');

// Pointer state must also be released when a run is cleared mid-gesture.
canvasListeners.get('pointerdown')({ isPrimary: true, pointerId: 2, clientX: 100, clientY: 100 });
input.clear();
canvasListeners.get('pointerup')({ pointerId: 2, clientX: 40, clientY: 100 });
assert.equal(received.length, 0, 'A pointer gesture must not complete across a restart');

input.dispose();
assert.equal(canvasListeners.size, 0, 'dispose removes canvas listeners');
assert.equal(windowListeners.size, 0, 'dispose removes keyboard listener');
console.log('Lucknow Run input QA PASS: swipe lanes, jump, slide, double-tap Rush, keyboard and listener cleanup.');
