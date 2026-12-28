// Dimension-aware collision helpers shared by runtime gameplay and QA.
export function getObstacleCollisionBounds(size, bottom = 0) {
  const width = Math.max(0, Number(size?.x) || 0);
  const height = Math.max(0, Number(size?.y) || 0);
  const depth = Math.max(0, Number(size?.z) || 0);
  return {
    halfWidth: Math.max(0.08, width * 0.5),
    halfDepth: Math.max(0.08, depth * 0.5),
    height: Math.max(0.08, height),
    bottom: Number.isFinite(bottom) ? bottom : 0
  };
}

export function overlapsRunner({
  obstacleX = 0, obstacleZ = 0, playerX = 0, playerZ = 4.2,
  bounds, playerHalfWidth = 0.42, playerHalfDepth = 0.32
}) {
  if (!bounds) return false;
  return Math.abs(obstacleX - playerX) <= bounds.halfWidth + playerHalfWidth &&
    Math.abs(obstacleZ - playerZ) <= bounds.halfDepth + playerHalfDepth;
}

export function canClearObstacle({
  kind, height = 0, jumpHeight = 0, jumpActive = false,
  slideActive = false, rushActive = false
}) {
  if (rushActive) return true;
  if (kind === 'jump') {
    const requiredHeight = Math.min(1.05, Math.max(0.12, height * 0.72));
    return jumpActive && jumpHeight >= requiredHeight;
  }
  if (kind === 'slide') return slideActive;
  return false;
}

export function overlapsRunnerSwept({
  obstacleX = 0, previousObstacleZ, obstacleZ = 0, playerX = 0, playerZ = 4.2,
  bounds, playerHalfWidth = 0.42, playerHalfDepth = 0.32
}) {
  if (!bounds) return false;
  const halfWidth = bounds.halfWidth + playerHalfWidth;
  const halfDepth = bounds.halfDepth + playerHalfDepth;
  const previousZ = Number.isFinite(previousObstacleZ) ? previousObstacleZ : obstacleZ;
  return Math.abs(obstacleX - playerX) <= halfWidth &&
    Math.min(previousZ, obstacleZ) <= playerZ + halfDepth &&
    Math.max(previousZ, obstacleZ) >= playerZ - halfDepth;
}
