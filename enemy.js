export const GOON_PROFILES = [
  { id: "goon-1", modelKey: "arjun", name: "Pappu", cloth: 0x8f3544, tint: 0x9b5260, scale: 0.94, build: "lean", outfit: "Casual-man GLB · maroon tint" },
  { id: "goon-2", modelKey: "arjun", name: "Raghu", cloth: 0x405e79, tint: 0x557b9c, scale: 1.08, build: "tall", outfit: "Casual-man GLB · blue tint" },
  { id: "goon-3", modelKey: "arjun", name: "Nadeem", cloth: 0x4b4b4b, tint: 0x696969, scale: 1.02, build: "broad", outfit: "Casual-man GLB · charcoal tint" }
];

export const BOSS_PROFILE = {
  id: "bhura-bhai",
  modelKey: "arjun",
  name: "Bhura Bhai",
  cloth: 0x202020,
  tint: 0x454545,
  scale: 1.3,
  outfit: "Casual-man GLB · dark boss tint"
};

export function getEnemyDisplayName(index) {
  return GOON_PROFILES[index]?.name ?? "Gang member";
}
