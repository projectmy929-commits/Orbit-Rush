const STORAGE_KEY = "lucknow-run-v1";
const DEFAULT_SAVE = Object.freeze({
  wallet: 0,
  best: 0,
  level: 1,
  levelStars: [],
  powerUpgrade: 0,
  endlessUnlocked: false,
  tutorialSeen: false,
  unlocked: ["rush"],
  selected: "rush",
  missions: [],
  settings: { graphics: "medium", musicVolume: 0.52, muted: false }
});

export function loadGameSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const value = { ...DEFAULT_SAVE, ...raw };
    value.wallet = Math.max(0, Number(value.wallet) || 0);
    value.best = Math.max(0, Number(value.best) || 0);
    value.level = Math.max(1, Math.min(6, Number(value.level) || 1));
    value.levelStars = Array.isArray(value.levelStars) ? value.levelStars.slice(0, 6).map(n => Math.max(0, Math.min(3, Number(n) || 0))) : [];
    value.powerUpgrade = Math.max(0, Math.min(3, Number(value.powerUpgrade) || 0));
    value.endlessUnlocked = Boolean(value.endlessUnlocked);
    value.tutorialSeen = Boolean(value.tutorialSeen);
    value.unlocked = Array.isArray(value.unlocked) ? value.unlocked : ["rush"];
    value.missions = Array.isArray(value.missions) ? value.missions : [];
    value.settings = { ...DEFAULT_SAVE.settings, ...(value.settings || {}) };
    if (!value.unlocked.includes("rush")) value.unlocked.unshift("rush");
    if (!["rush", "shield", "magnet"].includes(value.selected)) value.selected = "rush";
    return value;
  } catch {
    return { ...DEFAULT_SAVE, unlocked: ["rush"], missions: [], settings: { ...DEFAULT_SAVE.settings } };
  }
}

export function saveGameSave(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn("[Lucknow Run] save failed", error);
    return false;
  }
}
