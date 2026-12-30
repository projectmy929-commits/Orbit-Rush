import { createLocalProjection } from './city-coordinate.js';

function tagsOf(feature) {
  return feature?.properties?.tags || {};
}

function parseMeters(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(String(value).replace(/m$/i, '').trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function estimateBuildingHeight(tags = {}) {
  const explicit = parseMeters(tags.height);
  if (explicit) return { height: Math.min(180, explicit), source: 'osm-height' };
  const levels = Number(tags['building:levels']);
  if (Number.isFinite(levels) && levels > 0) {
    return { height: Math.min(180, levels * 3.2), source: 'osm-building-levels' };
  }
  const type = String(tags.building || '').toLowerCase();
  const defaults = {
    house: 6.5, residential: 8, apartments: 15, commercial: 12,
    retail: 7, industrial: 8, warehouse: 7, garage: 3.2,
    school: 9, public: 11, hospital: 15, hotel: 18
  };
  return { height: defaults[type] || 7, source: 'estimated-default' };
}

export function estimateRoadWidth(tags = {}) {
  const explicit = parseMeters(tags.width);
  if (explicit) return { width: Math.min(60, explicit), source: 'osm-width' };
  const type = String(tags.highway || '').toLowerCase();
  const widths = {
    motorway: 18, trunk: 15, primary: 12, secondary: 9,
    tertiary: 7, residential: 5.5, unclassified: 4.5,
    service: 3.5, living_street: 4, pedestrian: 4,
    footway: 1.8, path: 1.6, cycleway: 2.2
  };
  return { width: widths[type] || 4, source: 'estimated-road-class' };
}

export function classifyCityFeature(feature) {
  const tags = tagsOf(feature);
  if (tags.building) return 'building';
  if (tags.highway) return 'road';
  if (tags.waterway || tags.natural === 'water' || tags.landuse === 'reservoir') return 'water';
  if (tags.leisure === 'park' || tags.leisure === 'garden' ||
      ['grass', 'forest', 'recreation_ground', 'village_green'].includes(tags.landuse)) return 'green-space';
  if (tags.historic || tags.tourism || tags.amenity || tags.shop) return 'named-place';
  return 'other';
}

function makeBuildingShape(THREE, polygon, projection) {
  if (!Array.isArray(polygon) || !polygon.length || polygon[0].length < 4) return null;
  const convertRing = ring => ring.map(([lon, lat]) => {
    const point = projection.project(lat, lon);
    return [point.x, -point.z];
  });
  const outer = convertRing(polygon[0]);
  const shape = new THREE.Shape();
  shape.moveTo(outer[0][0], outer[0][1]);
  for (let index = 1; index < outer.length - 1; index++) shape.lineTo(outer[index][0], outer[index][1]);
  shape.closePath();
  for (const holeRing of polygon.slice(1)) {
    if (!Array.isArray(holeRing) || holeRing.length < 4) continue;
    const holeCoords = convertRing(holeRing);
    const hole = new THREE.Path();
    hole.moveTo(holeCoords[0][0], holeCoords[0][1]);
    for (let index = 1; index < holeCoords.length - 1; index++) hole.lineTo(holeCoords[index][0], holeCoords[index][1]);
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

function makeBuildingMesh(THREE, feature, projection, materials, options = {}) {
  const geometry = feature.geometry;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] :
    geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  if (!polygons.length) return [];
  const tags = tagsOf(feature);
  const heightInfo = estimateBuildingHeight(tags);
  const meshes = [];
  for (const polygon of polygons) {
    const shape = makeBuildingShape(THREE, polygon, projection);
    if (!shape) continue;
    const outerPoints = polygon[0].map(([lon, lat]) => projection.project(lat, lon));
    const minX = Math.min(...outerPoints.map(point => point.x));
    const maxX = Math.max(...outerPoints.map(point => point.x));
    const minZ = Math.min(...outerPoints.map(point => point.z));
    const maxZ = Math.max(...outerPoints.map(point => point.z));
    const centreX = (minX + maxX) / 2;
    const centreZ = (minZ + maxZ) / 2;
    const meshGeometry = new THREE.ExtrudeGeometry(shape, {
      depth: heightInfo.height, bevelEnabled: false, steps: 1, curveSegments: 1
    });
    meshGeometry.rotateX(-Math.PI / 2);
    meshGeometry.computeVertexNormals();
    meshGeometry.translate(-centreX, 0, -centreZ);
    const mesh = new THREE.Mesh(meshGeometry, materials.building);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const width = Math.max(0.5, maxX - minX);
    const depth = Math.max(0.5, maxZ - minZ);
    const proxyGeometry = new THREE.BoxGeometry(width, heightInfo.height, depth);
    const proxy = new THREE.Mesh(proxyGeometry, materials.buildingLow);
    proxy.position.set(0, heightInfo.height / 2, 0);
    proxy.castShadow = false;
    proxy.receiveShadow = true;
    proxy.userData.lodProxy = true;
    const lod = new THREE.LOD();
    lod.position.set(centreX, 0, centreZ);
    lod.addLevel(mesh, 0);
    lod.addLevel(proxy, options.lodDistance || 120);
    lod.userData = {
      featureId: feature.id || null,
      source: feature.properties?.geometry_source || 'unknown',
      heightMeters: heightInfo.height,
      heightSource: heightInfo.source,
      buildingType: tags.building || 'unknown',
      boundsMeters: { minX, maxX, minZ, maxZ }
    };
    meshes.push(lod);
  }
  return meshes;
}

function makeRoadMesh(THREE, feature, projection, material) {
  if (feature.geometry?.type !== 'LineString' || !Array.isArray(feature.geometry.coordinates)) return null;
  const tags = tagsOf(feature);
  const widthInfo = estimateRoadWidth(tags);
  const points = feature.geometry.coordinates
    .map(([lon, lat]) => projection.project(lat, lon))
    .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
  if (points.length < 2) return null;

  const positions = [];
  const indices = [];
  for (let index = 0; index < points.length - 1; index++) {
    const a = points[index], b = points[index + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.15) continue;
    const px = (-dz / length) * widthInfo.width / 2;
    const pz = (dx / length) * widthInfo.width / 2;
    const base = positions.length / 3;
    positions.push(
      a.x + px, 0.035, a.z + pz,
      a.x - px, 0.035, a.z - pz,
      b.x + px, 0.035, b.z + pz,
      b.x - px, 0.035, b.z - pz
    );
    indices.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
  }
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.userData = {
    featureId: feature.id || null,
    roadClass: tags.highway || 'unknown',
    widthMeters: widthInfo.width,
    widthSource: widthInfo.source,
    oneWay: tags.oneway === 'yes'
  };
  return mesh;
}

function makeAreaMeshes(THREE, feature, projection, material) {
  const type = feature.geometry?.type;
  const polygons = type === 'Polygon' ? [feature.geometry.coordinates] :
    type === 'MultiPolygon' ? feature.geometry.coordinates : [];
  const meshes = [];
  for (const polygon of polygons) {
    const shape = makeBuildingShape(THREE, polygon, projection);
    if (!shape) continue;
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.02;
    mesh.receiveShadow = true;
    mesh.userData.featureId = feature.id || null;
    mesh.userData.areaType = classifyCityFeature(feature);
    meshes.push(mesh);
  }
  if (!meshes.length && type === 'LineString' && tagsOf(feature).waterway) {
    const waterTags = tagsOf(feature);
    const width = parseMeters(waterTags.width) || 9;
    const points = feature.geometry.coordinates.map(([lon, lat]) => projection.project(lat, lon));
    const positions = [], indices = [];
    for (let index = 0; index < points.length - 1; index++) {
      const a = points[index], b = points[index + 1];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < 0.15) continue;
      const px = (-dz / length) * width / 2, pz = (dx / length) * width / 2;
      const base = positions.length / 3;
      positions.push(a.x+px,-0.015,a.z+pz,a.x-px,-0.015,a.z-pz,b.x+px,-0.015,b.z+pz,b.x-px,-0.015,b.z-pz);
      indices.push(base,base+2,base+1,base+2,base+3,base+1);
    }
    if (positions.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry,material);
      mesh.userData.featureId = feature.id || null;
      mesh.userData.areaType = 'waterway';
      meshes.push(mesh);
    }
  }
  return meshes;
}

export function createCityWorld(THREE, featureCollection, options = {}) {
  if (!THREE?.Group || !THREE?.ExtrudeGeometry) throw new TypeError('A compatible Three.js namespace is required.');
  if (featureCollection?.type !== 'FeatureCollection' || !Array.isArray(featureCollection.features)) {
    throw new TypeError('City data must be a GeoJSON FeatureCollection.');
  }
  const origin = options.origin || { lat: 26.8467, lon: 80.9462 };
  const projection = createLocalProjection(origin);
  const group = new THREE.Group();
  group.name = options.name || 'lucknow-city-district';
  const materials = {
    building: new THREE.MeshStandardMaterial({ color: 0xc7bba5, roughness: 0.9, metalness: 0.02 }),
    buildingLow: new THREE.MeshStandardMaterial({ color: 0xb8ae9c, roughness: 1, metalness: 0 }),
    road: new THREE.MeshStandardMaterial({ color: 0x343936, roughness: 0.96, metalness: 0 }),
    green: new THREE.MeshStandardMaterial({ color: 0x47714c, roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x387e8c, roughness: 0.38, metalness: 0.04 })
  };
  const stats = { buildings: 0, roads: 0, greenSpaces: 0, waterFeatures: 0, namedPlaces: 0, estimatedHeights: 0 };
  const buildingFeatures = featureCollection.features.filter(feature => classifyCityFeature(feature) === 'building');
  const roadFeatures = featureCollection.features.filter(feature => classifyCityFeature(feature) === 'road');
  const areaFeatures = featureCollection.features.filter(feature => ['green-space', 'water'].includes(classifyCityFeature(feature)));

  for (const feature of buildingFeatures) {
    const meshes = makeBuildingMesh(THREE, feature, projection, materials, options);
    for (const mesh of meshes) {
      group.add(mesh);
      stats.buildings++;
      if (mesh.userData.heightSource === 'estimated-default') stats.estimatedHeights++;
    }
  }
  const roadPositions = [];
  const roadIndices = [];
  for (const feature of roadFeatures) {
    const mesh = makeRoadMesh(THREE, feature, projection, materials.road);
    if (!mesh) continue;
    const positionArray = mesh.geometry.getAttribute('position').array;
    const indexArray = mesh.geometry.index?.array || [];
    const vertexOffset = roadPositions.length / 3;
    for (const value of positionArray) roadPositions.push(value);
    for (const index of indexArray) roadIndices.push(index + vertexOffset);
    mesh.geometry.dispose();
    stats.roads++;
  }
  if (roadPositions.length) {
    const roadGeometry = new THREE.BufferGeometry();
    roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeometry.setIndex(new Uint32Array(roadIndices));
    roadGeometry.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeometry, materials.road);
    roadMesh.receiveShadow = true;
    roadMesh.userData.mergedRoadFeatures = stats.roads;
    group.add(roadMesh);
  }
  for (const feature of areaFeatures) {
    const isWater = classifyCityFeature(feature) === 'water';
    const meshes = makeAreaMeshes(THREE, feature, projection, isWater ? materials.water : materials.green);
    if (!meshes.length) continue;
    for (const mesh of meshes) group.add(mesh);
    if (isWater) stats.waterFeatures += meshes.length; else stats.greenSpaces += meshes.length;
  }
  stats.namedPlaces = featureCollection.features.filter(feature => classifyCityFeature(feature) === 'named-place').length;
  group.userData.cityStats = stats;
  group.userData.projectionOrigin = { ...origin };
  group.userData.sourceLicense = 'Open Database License (ODbL) — OpenStreetMap contributors';
  return group;
}

export function disposeCityWorld(group) {
  if (!group?.traverse) return;
  const geometries = new Set();
  const materials = new Set();
  group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (material) materials.add(material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  group.clear();
}
