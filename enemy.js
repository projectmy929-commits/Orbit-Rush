export const GOON_PROFILES = [
  { id: "goon-1", modelKey: "goon-1", name: "Pappu", cloth: 0x6c3932, scale: 0.96, build: "lean" },
  { id: "goon-2", modelKey: "goon-2", name: "Raghu", cloth: 0x344b43, scale: 1.08, build: "tall" },
  { id: "goon-3", modelKey: "goon-3", name: "Nadeem", cloth: 0x34394d, scale: 1.02, build: "broad" }
];

export const BOSS_PROFILE = {
  id: "bhura-bhai",
  modelKey: "boss-bhura",
  name: "Bhura Bhai",
  cloth: 0x171717,
  scale: 1.34,
  outfit: "Rocketbox Security uniform (not an exact black kurta)"
};

export function getEnemyDisplayName(index) {
  return GOON_PROFILES[index]?.name ?? "Gang member";
}
