import { createLocalProjection } from './city-coordinate.js';

function tagsOf(feature) {
  return feature?.properties?.tags || {};
}

export function classifyLandmark(feature, preferredName = '') {
  const tags = tagsOf(feature);
  const name = [preferredName, tags.name, tags['name:en'], tags.alt_name, tags.official_name]
    .filter(Boolean).join(' ').toLowerCase();
  if (tags.historic === 'city_gate' || ['rumi gate', 'rumi darwaza', 'turkish gate'].some(term => name.includes(term))) return 'city-gate';
  if (['imambara', 'imambada', 'residency'].some(term => name.includes(term))) return 'heritage';
  if (tags.building === 'train_station' || tags.railway === 'station' || name.includes('charbagh station') || name.includes('gomti nagar railway')) return 'station';
  if (tags.shop === 'mall' || name.includes('mall')) return 'mall';
  if (tags.government === 'legislative' || tags.office === 'government' || /vidhan sabha/.test(name)) return 'civic';
  if (/hazratganj|aminabad/.test(name)) return 'market';
  return null;
}

function makeLandmarkDetails(THREE, type, width, depth, height, materials) {
  const root = new THREE.Group();
  const addBox = (x, y, z, sx, sy, sz, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const addDome = (x, z, radius, baseY) => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius * .72, radius * .82, Math.max(.7, radius * .55), 12), materials.landmarkTrim);
    drum.position.set(x, baseY + radius * .27, z);
    drum.castShadow = true;
    root.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), materials.landmarkRoof);
    dome.position.set(x, baseY + radius * .55, z);
    dome.castShadow = true;
    dome.receiveShadow = true;
    root.add(dome);
  };

  const span = Math.max(6, Math.max(width, depth));
  const thin = Math.max(3, Math.min(width, depth));
  if (type === 'city-gate') {
    const alongX = width >= depth;
    const opening = Math.max(4, span * .34);
    const pillarWidth = Math.max(1.3, Math.min(3.1, span * .1));
    const pillarDepth = Math.max(1.6, Math.min(4, thin * .62));
    const frontZ = alongX ? thin * .32 : 0;
    const sideX = alongX ? 0 : thin * .32;
    for (const side of [-1, 1]) {
      addBox(alongX ? side * span * .31 : sideX, height * .43,
        alongX ? frontZ : side * span * .31,
        alongX ? pillarWidth : pillarDepth, height * .86,
        alongX ? pillarDepth : pillarWidth, materials.landmarkStone);
      addBox(alongX ? side * span * .31 : sideX, height * .88,
        alongX ? frontZ : side * span * .31,
        alongX ? pillarWidth * 1.34 : pillarDepth * 1.34, Math.max(.8, height * .08),
        alongX ? pillarDepth * 1.34 : pillarWidth * 1.34, materials.landmarkTrim);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(opening * .5, Math.max(.32, thin * .035), 8, 28, Math.PI), materials.landmarkTrim);
    arch.position.set(alongX ? 0 : sideX, height * .57, alongX ? frontZ + pillarDepth * .12 : 0);
    if (!alongX) arch.rotation.y = Math.PI / 2;
    arch.castShadow = true;
    root.add(arch);
    addBox(alongX ? 0 : sideX, height * .96, alongX ? frontZ : 0,
      alongX ? span * .82 : thin * .78, Math.max(.8, height * .08),
      alongX ? thin * .72 : span * .82, materials.landmarkTrim);
    addDome(0, 0, Math.max(1.2, Math.min(3.4, thin * .22)), height * .96);
  } else if (type === 'heritage') {
    const radius = Math.max(1.3, Math.min(4.5, Math.min(width, depth) * .22));
    addDome(0, 0, radius, height);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const px = x * Math.max(1, width * .34), pz = z * Math.max(1, depth * .34);
      const towerHeight = Math.max(4, Math.min(11, height * .62));
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(.38, .62, towerHeight, 10), materials.landmarkStone);
      tower.position.set(px, height * .45 + towerHeight * .25, pz);
      tower.castShadow = true;
      root.add(tower);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(.68, 1.9, 10), materials.landmarkTrim);
      finial.position.set(px, height * .45 + towerHeight * .25 + towerHeight * .5 + .8, pz);
      finial.castShadow = true;
      root.add(finial);
    }
  } else if (type === 'station') {
    const radius = Math.max(1.3, Math.min(3.8, Math.min(width, depth) * .14));
    addDome(-width * .28, 0, radius, height);
    addDome(width * .28, 0, radius, height);
    addBox(0, height * .88, 0, width * .82, Math.max(.45, height * .055), depth * .9, materials.landmarkTrim);
    addBox(0, height * .66, depth * .47, width * .66, Math.max(.25, height * .035), .28, materials.landmarkAccent);
  } else if (type === 'mall') {
    const bandHeight = Math.max(1.2, height * .14);
    for (const side of [-1, 1]) {
      addBox(0, height * .72, side * depth * .505, width * .94, bandHeight, .22, materials.landmarkAccent);
      addBox(side * width * .505, height * .72, 0, .22, bandHeight, depth * .94, materials.landmarkAccent);
    }
    const columns = Math.max(3, Math.min(10, Math.floor(width / 8)));
    for (let index = 0; index <= columns; index++) {
      const x = -width * .44 + (width * .88 * index / columns);
      addBox(x, height * .43, depth * .505, .18, height * .66, .18, materials.landmarkTrim);
    }
    addBox(0, height + .55, 0, width * .84, .55, depth * .82, materials.landmarkTrim);
  } else if (type === 'civic') {
    const columns = Math.max(3, Math.min(8, Math.floor(width / 7)));
    for (let index = 0; index < columns; index++) {
      const x = (index - (columns - 1) / 2) * (width * .68 / Math.max(1, columns - 1));
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.28, .38, height * .68, 10), materials.landmarkTrim);
      pillar.position.set(x, height * .34, depth * .505);
      pillar.castShadow = true;
      root.add(pillar);
    }
    addBox(0, height * .72, depth * .505, width * .82, .7, .8, materials.landmarkTrim);
    addDome(0, 0, Math.max(1.2, Math.min(3, thin * .16)), height);
  }
  return root;
}

function featureAnchor(feature, projection) {
  const geometry = feature?.geometry;
  if (!geometry) return null;
  const coordinates = [];
  const visit = value => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])) {
      coordinates.push([value[0], value[1]]);
      return;
    }
    for (const child of value) visit(child);
  };
  visit(geometry.coordinates);
  if (!coordinates.length) return null;
  const filtered = coordinates.length > 1 &&
    coordinates[0][0] === coordinates[coordinates.length - 1][0] &&
    coordinates[0][1] === coordinates[coordinates.length - 1][1]
    ? coordinates.slice(0, -1) : coordinates;
  const lon = filtered.reduce((sum, pair) => sum + pair[0], 0) / filtered.length;
  const lat = filtered.reduce((sum, pair) => sum + pair[1], 0) / filtered.length;
  return projection.project(lat, lon);
}

function makeLandmarkLabel(THREE, name, widthMeters = 14) {
  if (typeof document === 'undefined' || !name) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 112;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = 'rgba(12, 28, 23, 0.92)';
  context.strokeStyle = '#e8c98d';
  context.lineWidth = 5;
  context.beginPath();
  if (typeof context.roundRect === 'function') context.roundRect(8, 8, 624, 96, 24);
  else context.rect(8, 8, 624, 96);
  context.fill();
  context.stroke();
  context.fillStyle = '#fff0ce';
  context.font = 'bold 38px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(name).slice(0, 34), 320, 56, 590);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  const width = Math.max(10, Math.min(28, widthMeters * .95));
  sprite.scale.set(width, width * .19, 1);
  sprite.renderOrder = 20;
  return sprite;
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
  const matchedSite = options.landmarkSites?.[feature.id] || null;
  const landmarkType = classifyLandmark(feature, matchedSite?.name);
  const baseHeight = estimateBuildingHeight(tags);
  const styledHeights = { 'city-gate': 16, heritage: 18, station: 13, mall: 21, civic: 18, market: 8 };
  const heightInfo = baseHeight.source === 'estimated-default' && landmarkType && styledHeights[landmarkType]
    ? { height: styledHeights[landmarkType], source: 'stylized-landmark-estimate' }
    : baseHeight;
  const buildingMaterial = materials.landmarkMaterials[landmarkType] || materials.building;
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
    const width = Math.max(0.5, maxX - minX);
    const depth = Math.max(0.5, maxZ - minZ);
    let mesh;
    if (landmarkType === 'city-gate') {
      mesh = makeLandmarkDetails(THREE, landmarkType, width, depth, heightInfo.height, materials);
    } else {
      const meshGeometry = new THREE.ExtrudeGeometry(shape, {
        depth: heightInfo.height, bevelEnabled: false, steps: 1, curveSegments: 1
      });
      meshGeometry.rotateX(-Math.PI / 2);
      meshGeometry.computeVertexNormals();
      meshGeometry.translate(-centreX, 0, -centreZ);
      mesh = new THREE.Mesh(meshGeometry, buildingMaterial);
      if (landmarkType) mesh.add(makeLandmarkDetails(THREE, landmarkType, width, depth, heightInfo.height, materials));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    mesh.userData.landmarkName = matchedSite?.name || tags.name || tags['name:en'] || null;
    const label = matchedSite ? makeLandmarkLabel(THREE, matchedSite.name, Math.max(width, depth)) : null;
    if (label) {
      label.position.set(0, heightInfo.height + Math.max(4, heightInfo.height * .22), 0);
      mesh.add(label);
    }
    const proxyGeometry = new THREE.BoxGeometry(width, heightInfo.height, depth);
    const proxy = new THREE.Mesh(proxyGeometry, landmarkType ? materials.landmarkMaterials[landmarkType] || materials.buildingLow : materials.buildingLow);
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
      landmarkType,
      landmarkName: matchedSite?.name || tags.name || tags['name:en'] || null,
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
    water: new THREE.MeshStandardMaterial({ color: 0x387e8c, roughness: 0.38, metalness: 0.04 }),
    landmarkStone: new THREE.MeshStandardMaterial({ color: 0xb8895d, roughness: 0.84, metalness: 0.02 }),
    landmarkTrim: new THREE.MeshStandardMaterial({ color: 0xe3c38c, roughness: 0.68, metalness: 0.04 }),
    landmarkRoof: new THREE.MeshStandardMaterial({ color: 0x96704f, roughness: 0.78, metalness: 0.02 }),
    landmarkAccent: new THREE.MeshPhysicalMaterial({ color: 0x7eafb5, roughness: 0.34, metalness: 0.12, clearcoat: 0.48 }),
    landmarkMaterials: {
      heritage: new THREE.MeshStandardMaterial({ color: 0xc9ad82, roughness: 0.88, metalness: 0 }),
      station: new THREE.MeshStandardMaterial({ color: 0xb66b4e, roughness: 0.84, metalness: 0.01 }),
      mall: new THREE.MeshPhysicalMaterial({ color: 0x8ea9b1, roughness: 0.34, metalness: 0.14, clearcoat: 0.4 }),
      civic: new THREE.MeshStandardMaterial({ color: 0xd2c19e, roughness: 0.86, metalness: 0 }),
      market: new THREE.MeshStandardMaterial({ color: 0xb99d79, roughness: 0.9, metalness: 0 })
    }
  };
  const stats = { buildings: 0, roads: 0, greenSpaces: 0, waterFeatures: 0, namedPlaces: 0, estimatedHeights: 0, landmarks: 0, landmarkTypes: {} };
  const buildingFeatures = featureCollection.features.filter(feature => classifyCityFeature(feature) === 'building');
  const roadFeatures = featureCollection.features.filter(feature => classifyCityFeature(feature) === 'road');
  const areaFeatures = featureCollection.features.filter(feature => ['green-space', 'water'].includes(classifyCityFeature(feature)));

  for (const feature of buildingFeatures) {
    const meshes = makeBuildingMesh(THREE, feature, projection, materials, options);
    for (const mesh of meshes) {
      group.add(mesh);
      stats.buildings++;
      if (!['osm-height', 'osm-building-levels'].includes(mesh.userData.heightSource)) stats.estimatedHeights++;
      if (mesh.userData.landmarkType) {
        stats.landmarks++;
        stats.landmarkTypes[mesh.userData.landmarkType] = (stats.landmarkTypes[mesh.userData.landmarkType] || 0) + 1;
      }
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
  const buildingIds = new Set(buildingFeatures.map(feature => feature.id));
  for (const feature of featureCollection.features) {
    if (!feature.id || buildingIds.has(feature.id)) continue;
    const site = options.landmarkSites?.[feature.id];
    if (!site) continue;
    const anchor = featureAnchor(feature, projection);
    if (!anchor) continue;
    const marker = new THREE.Group();
    marker.name = 'verified-lucknow-landmark-marker';
    marker.position.set(anchor.x, 0, anchor.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, 4.8, 8), materials.landmarkTrim);
    pole.position.y = 2.4;
    pole.castShadow = true;
    marker.add(pole);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.52, 12, 8), materials.landmarkRoof);
    cap.position.y = 5.1;
    marker.add(cap);
    const label = makeLandmarkLabel(THREE, site.name, 16);
    if (label) {
      label.position.y = 7.2;
      marker.add(label);
    }
    marker.userData = { featureId: feature.id, landmarkId: site.id, landmarkName: site.name };
    group.add(marker);
    stats.landmarks++;
    const type = classifyLandmark(feature, site.name) || 'named-site';
    stats.landmarkTypes[type] = (stats.landmarkTypes[type] || 0) + 1;
  }
  stats.namedPlaces = featureCollection.features.filter(feature => classifyCityFeature(feature) === 'named-place').length;
  group.userData.ownedMaterials = [
    materials.building, materials.buildingLow, materials.road, materials.green, materials.water,
    materials.landmarkStone, materials.landmarkTrim, materials.landmarkRoof, materials.landmarkAccent,
    ...Object.values(materials.landmarkMaterials)
  ];
  group.userData.cityStats = stats;
  group.userData.projectionOrigin = { ...origin };
  group.userData.sourceLicense = 'Open Database License (ODbL) — OpenStreetMap contributors';
  return group;
}

export function disposeCityWorld(group) {
  if (!group?.traverse) return;
  const geometries = new Set();
  const materials = new Set(group.userData?.ownedMaterials || []);
  const textures = new Set();
  group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  group.clear();
}
