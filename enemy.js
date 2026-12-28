export const GOON_PROFILES = [
  { id: "goon-1", modelKey: "goon-1", name: "Pappu", cloth: 0x8f3544, tint: 0x9b5260, scale: 0.96, build: "lean", outfitKey: "goon-1", outfit: "Casual-man GLB · maroon tint" },
  { id: "goon-2", modelKey: "goon-2", name: "Raghu", cloth: 0x405e79, tint: 0x557b9c, scale: 1.08, build: "tall", outfitKey: "goon-2", outfit: "Casual-man GLB · blue tint" },
  { id: "goon-3", modelKey: "goon-3", name: "Nadeem", cloth: 0x4b4b4b, tint: 0x696969, scale: 1.02, build: "broad", outfitKey: "goon-3", outfit: "Casual-man GLB · charcoal tint" }
];

export const BOSS_PROFILE = {
  id: "bhura-bhai",
  modelKey: "boss-bhura",
  name: "Bhura Bhai",
  cloth: 0x202020,
  tint: 0x454545,
  scale: 1.08,
  bodyScale: [1.2, 1.12, 1.18],
  outfitKey: "boss-bhura",
  outfit: "Black long kurta, black trousers · dedicated Security_Male_01 GLB"
};

export function getEnemyDisplayName(index) {
  return GOON_PROFILES[index]?.name ?? "Gang member";
}

// Inspected Rocketbox GLBs (all three goons and Bhura Bhai): the head's
// local +Z face normal composes through the Bip01 bone hierarchy to model-root
// +X. Three.js Y rotation maps that +X forward vector to (cos(yaw), 0, -sin(yaw)).
export function getFacingYaw(fromX, fromZ, toX, toZ) {
  const dx = Number(toX) - Number(fromX);
  const dz = Number(toZ) - Number(fromZ);
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || dx * dx + dz * dz < 1e-8) return null;
  return Math.atan2(-dz, dx);
}

// Interpolate over the shortest angular path. This prevents the +PI/-PI
// boundary from producing a full-turn snap when a player crosses lanes.
export function smoothYaw(currentYaw, targetYaw, deltaSeconds, turnSpeed = 12) {
  const current = Number(currentYaw);
  const target = Number(targetYaw);
  if (!Number.isFinite(target)) return Number.isFinite(current) ? current : 0;
  if (!Number.isFinite(current)) return target;
  const dt = Math.max(0, Number(deltaSeconds) || 0);
  const rate = Math.max(0, Number(turnSpeed) || 0);
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const alpha = 1 - Math.exp(-dt * rate);
  return current + difference * alpha;
}

// Stable, staggered pursuit formation: the three rigged goons fan across the
// available lanes and tighten their spacing as the chase pressure rises.
export function getChaseFormation(index, distance, gap, laneCount = 3) {
  const count = Math.max(1, Math.floor(Number(laneCount) || 1));
  const slot = Math.max(0, Math.floor(Number(index) || 0)) % 3;
  const travel = Math.max(0, Number(distance) || 0);
  const phaseLength = 75;
  const phase = Math.floor(travel / phaseLength);
  const phaseProgress = (travel % phaseLength) / phaseLength;
  const currentLane = (slot + phase) % count;
  const nextLane = (currentLane + 1) % count;
  // Move between pursuit lanes over a short eased window rather than teleporting
  // all three rigged characters when the distance phase changes.
  const transition = Math.max(0, Math.min(1, (phaseProgress - 0.62) / 0.28));
  const eased = transition * transition * (3 - 2 * transition);
  const laneIndex = currentLane + (nextLane - currentLane) * eased;
  const pressure = Math.max(0, Math.min(1, (12 - (Number(gap) || 0)) / 10));
  return {
    laneIndex,
    zOffset: slot * (2.4 - pressure * 0.55),
    pressure,
    runScale: 1.05 + pressure * 0.35
  };
}

export function getChaseWarning(gap) {
  const distance = Number(gap);
  if (!Number.isFinite(distance)) return 'distant';
  if (distance <= 3.2) return 'critical';
  if (distance <= 5.5) return 'close';
  if (distance <= 8) return 'near';
  return 'distant';
}
