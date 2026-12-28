import assert from 'node:assert/strict';
import { createObjectPool } from '../object-pool.js';

const discarded = [];
const makeItem = () => ({
  visible: true,
  parent: null,
  resource: { disposed: 0, dispose() { this.disposed++; } }
});
const pool = createObjectPool(
  makeItem,
  item => { item.reset = (item.reset || 0) + 1; },
  1,
  item => { item.resource.dispose(); discarded.push(item); }
);

const first = pool.acquire();
const parent = {
  children: [first],
  remove(item) {
    this.children = this.children.filter(child => child !== item);
    item.parent = null;
  }
};
first.parent = parent;
assert.equal(pool.release(first), true, 'First item should enter the free list');
assert.equal(first.visible, false);
assert.equal(first.parent, null, 'Released objects must be detached from their scene parent');
assert.deepEqual(parent.children, []);
assert.equal(pool.release(first), false, 'Releasing the same pooled item twice must be rejected');
assert.equal(pool.stats.available, 1, 'Duplicate release must not insert the same item twice');

const reused = pool.acquire();
assert.equal(reused, first, 'Acquire should reuse the most recently released object');
assert.equal(reused.visible, true);
assert.equal(reused.reset, 2, 'Reset callback must run again when an item is reused');
assert.equal(pool.stats.available, 0);

const overflow = pool.acquire();
overflow.parent = parent;
parent.children.push(overflow);
assert.equal(pool.release(reused), true, 'Pool should retain one free item up to its configured limit');
assert.equal(pool.release(overflow), false, 'Pool overflow should discard rather than retain another item');
assert.equal(overflow.visible, false, 'Overflow objects must be hidden');
assert.equal(overflow.parent, null, 'Overflow objects must be detached, not left in the live scene');
assert.deepEqual(parent.children, [], 'Overflow objects must not remain rendered after release');
assert.equal(overflow.resource.disposed, 1, 'Overflow disposal callback must release owned GPU resources');
assert.equal(pool.release(overflow), false, 'A discarded item must not be disposed a second time');
assert.equal(overflow.resource.disposed, 1, 'A repeated overflow release must not double-dispose GPU resources');
assert.deepEqual(discarded, [overflow]);
assert.deepEqual(pool.stats, { created: 2, available: 1, maxSize: 1 });

pool.clear();
assert.equal(pool.stats.available, 0);
assert.equal(reused.resource.disposed, 1, 'Clearing the free list must dispose retained resources');
assert.equal(pool.stats.created, 2, 'Pool diagnostics should retain the cumulative creation count');

console.log('Lucknow Run object-pool QA PASS: reuse, duplicate-release protection, overflow detachment/disposal and clear.');
