export const GOON_PROFILES = [
  { id: "goon-1", modelKey: "goon-1", name: "Pappu", cloth: 0x8f3544, tint: 0x9b5260, scale: 0.96, build: "lean", outfitKey: "goon-1", outfit: "Maroon street hoodie and dark trousers" },
  { id: "goon-2", modelKey: "goon-2", name: "Raghu", cloth: 0x405e79, tint: 0x557b9c, scale: 1.08, build: "tall", outfitKey: "goon-2", outfit: "Slate bomber jacket and tan cargo trousers" },
  { id: "goon-3", modelKey: "goon-3", name: "Nadeem", cloth: 0x4b4b4b, tint: 0x696969, scale: 1.02, build: "broad", outfitKey: "goon-3", outfit: "Charcoal street jacket and blue trousers" }
];

export const BOSS_PROFILE = {
  id: "bhura-bhai",
  modelKey: "boss-bhura",
  name: "Bhura Bhai",
  cloth: 0x202020,
  tint: 0x8c7164,
  scale: 1.18,
  build: "heavy",
  outfitKey: "boss-bhura",
  outfit: "Black long kurta and black trousers"
};

export function getEnemyDisplayName(index) {
  return GOON_PROFILES[index]?.name ?? "Gang member";
}
