export function setGameState(state) {
  document.documentElement.dataset.gameState = String(state || "menu");
}

let activeCutscene = null;

export function showCutscene(data = {}) {
  const overlay = document.getElementById("cutsceneOverlay");
  if (!overlay) return Promise.resolve({ skipped: false, unavailable: true });

  // A second request replaces the first one cleanly; only one timer and one
  // skip listener can own the overlay at a time.
  if (activeCutscene) activeCutscene.finish({ replaced: true });

  const title = overlay.querySelector("[data-cutscene-title]");
  const subtitle = overlay.querySelector("[data-cutscene-subtitle]");
  const text = overlay.querySelector("[data-cutscene-text]");
  const hint = overlay.querySelector("[data-cutscene-hint]");
  const dialogue = overlay.querySelector("[data-cutscene-dialogue]");
  const scene = overlay.querySelector("[data-cutscene-scene]");
  const location = overlay.querySelector("[data-cutscene-location]");
  const chapter = overlay.querySelector("[data-cutscene-chapter]");
  const skip = overlay.querySelector("[data-cutscene-skip]");
  if (title) title.textContent = data.title || "LUCKNOW RUN";
  if (subtitle) subtitle.textContent = data.subtitle || "";
  if (text) text.textContent = data.text || "";
  if (hint) hint.textContent = data.hint || "";
  if (dialogue) dialogue.textContent = data.dialogue || "";
  if (scene) scene.dataset.cutsceneScene = data.scene || "station";
  if (location) location.textContent = data.location || "LUCKNOW · UTTAR PRADESH";
  if (chapter) chapter.textContent = data.chapter || "STORY CHAPTER";
  overlay.classList.remove("hidden");

  return new Promise(resolve => {
    let done = false;
    const duration = Math.max(1000, Number(data.duration) || 10000);
    const finish = result => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      skip?.removeEventListener("click", onSkip);
      overlay.classList.add("hidden");
      if (activeCutscene?.finish === finish) activeCutscene = null;
      resolve(result || { skipped: false });
    };
    const onSkip = () => finish({ skipped: true });
    const timer = setTimeout(() => finish({ skipped: false, elapsed: duration }), duration);
    activeCutscene = { finish };
    skip?.addEventListener("click", onSkip, { once: true });
  });
}

export function cancelCutscene() {
  if (activeCutscene) activeCutscene.finish({ cancelled: true });
}
