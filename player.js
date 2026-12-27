export const PLAYER_PROFILES = {
  rush: {
    id: "arjun", name: "Arjun", age: 21, modelKey: "arjun",
    power: "RUSH", outfit: "Rocketbox casual adult male (not the exact dark-green sweatshirt/black-pants reference)",
    cloth: 0xc96e3e, pants: 0x263b53, backpack: true
  },
  shield: {
    id: "meera", name: "Meera", age: 22, modelKey: "meera",
    power: "SHIELD", outfit: "Rocketbox adult female casual outfit (not a custom kurta)",
    cloth: 0x287c79, pants: 0x273d51, backpack: false
  },
  magnet: {
    id: "kabir", name: "Kabir", age: 24, modelKey: "kabir",
    power: "MAGNET", outfit: "Rocketbox casual adult male outfit (not a custom jacket/cargo set)",
    cloth: 0x454b69, pants: 0x343b3a, backpack: false
  }
};

export function createInputController(canvas, handlers, options = {}) {
  const threshold = options.swipeThreshold ?? 25;
  const bufferMs = options.bufferMs ?? 150;
  const laneDelayMs = options.laneDelayMs ?? 150;
  const doubleTapMs = options.doubleTapMs ?? 300;
  const pending = [];
  let pointer = null;
  let lastTap = 0;
  let lastLane = -Infinity;
  let disposed = false;

  const enqueue = (type, value) => {
    if (disposed) return;
    pending.push({ type, value, expires: performance.now() + bufferMs });
    flush();
  };
  const flush = () => {
    const now = performance.now();
    while (pending.length) {
      const item = pending[0];
      if (now > item.expires) { pending.shift(); continue; }
      if (item.type === "lane" && now - lastLane < laneDelayMs) return;
      const handler = handlers[item.type];
      if (typeof handler !== "function") { pending.shift(); continue; }
      let accepted = false;
      try { accepted = handler(item.value) === true; } catch (error) {
        console.warn("[Lucknow Run] input handler failed", error);
      }
      if (!accepted) return;
      if (item.type === "lane") lastLane = now;
      pending.shift();
    }
  };

  const onPointerDown = event => {
    if (disposed || !event.isPrimary) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onPointerUp = event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer = null;
    if (Math.hypot(dx, dy) >= threshold) {
      if (Math.abs(dx) >= Math.abs(dy)) enqueue("lane", dx < 0 ? -1 : 1);
      else enqueue(dy < 0 ? "jump" : "slide");
      return;
    }
    const now = performance.now();
    if (now - lastTap <= doubleTapMs) {
      lastTap = 0;
      enqueue("rush");
    } else lastTap = now;
  };
  const onPointerCancel = () => { pointer = null; };
  const onKeyDown = event => {
    if (event.repeat || disposed) return;
    const key = event.key;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(key)) event.preventDefault();
    if (key === "ArrowLeft") enqueue("lane", -1);
    else if (key === "ArrowRight") enqueue("lane", 1);
    else if (key === "ArrowUp" || key === " ") enqueue("jump");
    else if (key === "ArrowDown") enqueue("slide");
    else if (key.toLowerCase() === "r") enqueue("rush");
    else if (key.toLowerCase() === "p" || key === "Escape") handlers.pause?.();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("keydown", onKeyDown);

  return {
    tick: flush,
    clear() { pending.length = 0; pointer = null; },
    dispose() {
      disposed = true;
      pending.length = 0;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown);
    }
  };
}
