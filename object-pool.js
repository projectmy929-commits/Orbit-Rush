export function createObjectPool(factory, reset = () => {}, maxSize = 80) {
  const free = [];
  let created = 0;
  return {
    acquire(...args) {
      const item = free.pop() || (created++, factory());
      item.visible = true;
      reset(item, ...args);
      return item;
    },
    release(item) {
      if (!item || free.length >= maxSize) return false;
      item.visible = false;
      item.parent?.remove(item);
      free.push(item);
      return true;
    },
    get stats() { return { created, available: free.length, maxSize }; },
    clear(dispose = () => {}) {
      for (const item of free) dispose(item);
      free.length = 0;
    }
  };
}
