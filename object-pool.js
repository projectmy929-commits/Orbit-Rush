export function createObjectPool(factory, reset = () => {}, maxSize = 80, onDiscard = () => {}) {
  const free = [];
  const freeSet = new Set();
  const discarded = new WeakSet();
  const capacity = Number.isFinite(Number(maxSize))
    ? Math.max(0, Math.floor(Number(maxSize)))
    : 80;
  let created = 0;

  return {
    acquire(...args) {
      let item = free.pop();
      if (item) freeSet.delete(item);
      else {
        item = factory();
        if (!item) throw new Error('Object pool factory returned no item');
        created++;
      }
      item.visible = true;
      reset(item, ...args);
      return item;
    },
    release(item) {
      if (!item || (typeof item !== 'object' && typeof item !== 'function') || freeSet.has(item) || discarded.has(item)) return false;
      item.visible = false;
      item.parent?.remove(item);
      if (free.length >= capacity) {
        discarded.add(item);
        onDiscard(item);
        return false;
      }
      free.push(item);
      freeSet.add(item);
      return true;
    },
    get stats() { return { created, available: free.length, maxSize: capacity }; },
    clear(dispose = onDiscard) {
      for (const item of free) {
        freeSet.delete(item);
        dispose(item);
      }
      free.length = 0;
    }
  };
}
