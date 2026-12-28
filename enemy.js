export const GOON_PROFILES = [
  { id: "goon-1", modelKey: "goon-1", name: "Pappu", cloth: 0x692f35, scale: 0.96, build: "lean", outfit: "Maroon street hoodie mesh" },
  { id: "goon-2", modelKey: "goon-2", name: "Raghu", cloth: 0x48545b, scale: 1.08, build: "tall", outfit: "Slate bomber jacket and cargo trouser meshes" },
  { id: "goon-3", modelKey: "goon-3", name: "Nadeem", cloth: 0x34363c, scale: 1.02, build: "broad", outfit: "Charcoal street jacket mesh" }
];

export const BOSS_PROFILE = {
  id: "bhura-bhai",
  modelKey: "boss-bhura",
  name: "Bhura Bhai",
  cloth: 0x171717,
  scale: 1.34,
  outfit: "Black long-kurta mesh and black trouser mesh"
};

export function getEnemyDisplayName(index) {
  return GOON_PROFILES[index]?.name ?? "Gang member";
}
