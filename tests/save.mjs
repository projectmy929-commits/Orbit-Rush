import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem(key) { return store.has(key) ? store.get(key) : null; },
  setItem(key, value) { store.set(key, String(value)); },
  removeItem(key) { store.delete(key); }
};

const { loadGameSave, saveGameSave } = await import('../save.js');
const fresh = loadGameSave();
assert.equal(fresh.level, 1);
assert.equal(fresh.powerUpgrade, 0);
assert.equal(fresh.endlessUnlocked, false);
assert.equal(fresh.tutorialSeen, false);
assert.deepEqual(fresh.levelStars, []);

fresh.wallet = 2450;
fresh.level = 4;
fresh.levelStars = [3, 2, 1, 0];
fresh.powerUpgrade = 2;
fresh.endlessUnlocked = true;
fresh.tutorialSeen = true;
assert.equal(saveGameSave(fresh), true);

const restored = loadGameSave();
assert.equal(restored.wallet, 2450);
assert.equal(restored.level, 4);
assert.deepEqual(restored.levelStars, [3, 2, 1, 0]);
assert.equal(restored.powerUpgrade, 2);
assert.equal(restored.endlessUnlocked, true);
assert.equal(restored.tutorialSeen, true);

store.set('lucknow-run-v1', JSON.stringify({ level: 99, powerUpgrade: 9, wallet: -5, levelStars: [5, -2, 1, 2, 3, 4, 5] }));
const sanitized = loadGameSave();
assert.equal(sanitized.level, 6);
assert.equal(sanitized.powerUpgrade, 3);
assert.equal(sanitized.wallet, 0);
assert.deepEqual(sanitized.levelStars, [3, 0, 1, 2, 3, 3]);
console.log('Lucknow Run save QA PASS: new game defaults, persistent campaign progress, upgrades, stars, Endless and value sanitization.');
