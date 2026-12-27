export function setGameState(state) {
  document.documentElement.dataset.gameState = String(state || "menu");
}

export function showCutscene(data = {}) {
  const overlay = document.getElementById("cutsceneOverlay");
  if (!overlay) return Promise.resolve();
  const title = overlay.querySelector("[data-cutscene-title]");
  const subtitle = overlay.querySelector("[data-cutscene-subtitle]");
  const text = overlay.querySelector("[data-cutscene-text]");
  const hint = overlay.querySelector("[data-cutscene-hint]");
  const skip = overlay.querySelector("[data-cutscene-skip]");
  if (title) title.textContent = data.title || "LUCKNOW RUN";
  if (subtitle) subtitle.textContent = data.subtitle || "";
  if (text) text.textContent = data.text || "";
  if (hint) hint.textContent = data.hint || "";
  overlay.classList.remove("hidden");

  return new Promise(resolve => {
    let done = false;
    const close = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      skip?.removeEventListener("click", close);
      overlay.classList.add("hidden");
      resolve();
    };
    const timer = setTimeout(close, Math.max(1800, Number(data.duration) || 3000));
    skip?.addEventListener("click", close, { once: true });
  });
}
