const geometryCache = new Map();

const FACE_CORNERS = [
  [[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],
  [[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]],
  [[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],
  [[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
  [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
  [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]
];

function appendBox(positions, uvs, indices, center, size) {
  const half = size.map(value => value * 0.5);
  for (const face of FACE_CORNERS) {
    const offset = positions.length / 3;
    for (let i = 0; i < 4; i++) {
      const corner = face[i];
      positions.push(
        center[0] + corner[0] * half[0],
        center[1] + corner[1] * half[1],
        center[2] + corner[2] * half[2]
      );
      uvs.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
    }
    indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }
}

/**
 * Shared, seeded Lucknow facade detail geometry. Dimensions are authored in a
 * 5.8 × 8 × 7 metre building space and scaled by the caller. Geometry is
 * immutable and reused by InstancedMesh batching; it contains no colliders.
 */
export function createFacadeDetailGeometry(THREE, variant = 0) {
  const key = Math.abs(Math.trunc(Number(variant) || 0)) % 3;
  if (geometryCache.has(key)) return geometryCache.get(key);

  const positions = [], uvs = [], indices = [];
  // Cornices and vertical pilasters frame the existing shopfront/window layout.
  appendBox(positions, uvs, indices, [0, 7.78, -3.57], [5.72, 0.20, 0.20]);
  appendBox(positions, uvs, indices, [0, 0.28, -3.57], [5.72, 0.16, 0.18]);
  for (const x of [-2.76, 2.76]) {
    appendBox(positions, uvs, indices, [x, 4.02, -3.58], [0.16, 7.55, 0.18]);
  }

  // Narrow side balconies stay clear of the three existing window bays.
  const balconyY = key === 2 ? [2.95, 5.18] : [3.02];
  for (const y of balconyY) {
    for (const x of [-2.05, 2.05]) {
      appendBox(positions, uvs, indices, [x, y, -3.86], [0.82, 0.12, 0.52]);
      appendBox(positions, uvs, indices, [x, y + 0.34, -4.10], [0.82, 0.065, 0.065]);
      for (const railX of [-0.34, 0, 0.34]) {
        appendBox(positions, uvs, indices, [x + railX, y + 0.19, -4.10], [0.045, 0.32, 0.045]);
      }
      appendBox(positions, uvs, indices, [x - 0.37, y + 0.18, -3.88], [0.045, 0.30, 0.40]);
      appendBox(positions, uvs, indices, [x + 0.37, y + 0.18, -3.88], [0.045, 0.30, 0.40]);
    }
  }

  // Rooftop parapet, water-tank plinth and compact utility housings.
  appendBox(positions, uvs, indices, [0, 8.04, 0], [5.82, 0.24, 7.08]);
  appendBox(positions, uvs, indices, [0, 8.25, 0], [5.42, 0.18, 6.62]);
  appendBox(positions, uvs, indices, [key === 1 ? 1.2 : -1.1, 8.48, 0.8], [1.05, 0.42, 1.12]);
  if (key !== 0) {
    appendBox(positions, uvs, indices, [-1.65, 8.40, -0.9], [0.72, 0.28, 0.86]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData.orbitProceduralStatic = true;
  geometry.userData.orbitVariant = key;
  geometryCache.set(key, geometry);
  return geometry;
}
