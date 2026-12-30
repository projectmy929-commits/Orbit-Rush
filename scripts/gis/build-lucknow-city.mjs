import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { osmElementsToFeatureCollection, resolveNamedSites } from '../../osm-to-geojson.js';
import { getGeometryBounds, boundsCenter } from '../../city-coordinate.js';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '../..');
const DATA_ROOT = path.join(ROOT, 'city-data');
const DEFAULT_OUTPUT = path.join(DATA_ROOT, 'generated');
const DATAMEET_BASE = 'https://raw.githubusercontent.com/datameet/Municipal_Spatial_Data/master/Lucknow';
const DEFAULT_OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
const USER_AGENT = 'Orbit-Rush-Lucknow-GIS-Builder/1.0 (https://github.com/projectmy929-commits/Orbit-Rush)';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function parseArgs(argv) {
  const args = { outputDir: DEFAULT_OUTPUT, overpassUrl: null, skipOsm: false };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i];
    if (value === '--output-dir') args.outputDir = path.resolve(argv[++i] || '');
    else if (value === '--overpass-url') args.overpassUrl = argv[++i] || null;
    else if (value === '--skip-osm') args.skipOsm = true;
    else if (value === '--help' || value === '-h') args.help = true;
    else throw new Error('Unknown argument: ' + value);
  }
  return args;
}

async function fetchJson(url, options = {}, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: { 'User-Agent': USER_AGENT, ...(options.headers || {}) },
        signal: AbortSignal.timeout(options.timeoutMs || 120000)
      });
      if (!response.ok) throw new Error('HTTP ' + response.status + ' from ' + url);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) await pause(Math.min(8000, 1200 * (2 ** attempt)));
    }
  }
  throw lastError || new Error('GIS request failed.');
}

function pointInRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (!a || !b) continue;
    const intersects = ((a[1] > point[1]) !== (b[1] > point[1])) &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / ((b[1] - a[1]) || Number.EPSILON) + a[0];
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygon(point, geometry) {
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates] :
    geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  for (const polygon of polygons) {
    if (!polygon?.length || !pointInRing(point, polygon[0])) continue;
    if (!polygon.slice(1).some(hole => pointInRing(point, hole))) return true;
  }
  return false;
}

function representativePoint(feature) {
  const geometry = feature?.geometry;
  if (!geometry) return null;
  if (geometry.type === 'Point') return geometry.coordinates;
  const bounds = getGeometryBounds(geometry);
  if (!bounds) return null;
  const center = [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2];
  if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') {
    if (pointInPolygon(center, geometry)) return center;
    const ring = geometry.type === 'Polygon' ? geometry.coordinates[0] : geometry.coordinates[0]?.[0];
    return ring?.[0] || center;
  }
  const coords = geometry.type === 'LineString' ? geometry.coordinates :
    geometry.type === 'MultiLineString' ? geometry.coordinates.flat() : [];
  return coords[Math.floor(coords.length / 2)] || center;
}

function keepFeatureInZone(feature, zoneGeometry) {
  const point = representativePoint(feature);
  if (!point) return false;
  if (feature.geometry.type === 'LineString' || feature.geometry.type === 'MultiLineString') {
    const linePoints = feature.geometry.type === 'LineString' ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
    return linePoints.some(coordinate => pointInPolygon(coordinate, zoneGeometry)) ||
      pointInPolygon(point, zoneGeometry);
  }
  return pointInPolygon(point, zoneGeometry);
}

function getOverpassQuery(bounds) {
  const minLon = bounds[0], minLat = bounds[1], maxLon = bounds[2], maxLat = bounds[3];
  const bbox = '(' + minLat.toFixed(6) + ',' + minLon.toFixed(6) + ',' +
    maxLat.toFixed(6) + ',' + maxLon.toFixed(6) + ')';
  return '[out:json][timeout:120];\n(\n' +
    '  way["highway"]' + bbox + ';\n' +
    '  way["building"]' + bbox + ';\n' +
    '  relation["type"="multipolygon"]["building"]' + bbox + ';\n' +
    '  way["leisure"~"park|garden"]' + bbox + ';\n' +
    '  way["landuse"~"residential|commercial|retail|industrial|grass|forest|recreation_ground"]' + bbox + ';\n' +
    '  way["natural"="water"]' + bbox + ';\n' +
    '  way["waterway"]' + bbox + ';\n' +
    '  nwr["name"]["tourism"]' + bbox + ';\n' +
    '  nwr["name"]["historic"]' + bbox + ';\n' +
    '  nwr["name"]["shop"~"mall|supermarket|department_store"]' + bbox + ';\n' +
    '  nwr["name"]["amenity"~"marketplace|bus_station|railway_station"]' + bbox + ';\n' +
    ');\nout geom;';
}

function zoneLabel(feature, index) {
  const properties = feature.properties || {};
  return String(properties.name || properties.zone_name || properties.ZONE_NAME ||
    properties.zone || properties.ZONE || 'Lucknow planning zone ' + (index + 1));
}

async function downloadBoundaryFile(filename) {
  const url = DATAMEET_BASE + '/' + filename;
  const data = await fetchJson(url, {}, 3);
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('DataMeet source ' + filename + ' is not a valid GeoJSON FeatureCollection.');
  }
  return { data, url };
}

async function requestOverpass(bounds, endpointOverride) {
  const endpoint = endpointOverride || DEFAULT_OVERPASS_ENDPOINT;
  const query = getOverpassQuery(bounds);
  const result = await fetchJson(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: 'data=' + encodeURIComponent(query),
    timeoutMs: 150000
  }, 2);
  if (!Array.isArray(result.elements)) throw new Error('Overpass response did not include an elements array.');
  return { result, endpoint };
}

function flattenSites(manifest) {
  return (manifest.groups || []).flatMap(group =>
    (group.sites || []).map(site => ({ ...site, groupId: group.id, groupName: group.name })));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: npm run gis:build -- [--output-dir city-data/generated] [--overpass-url URL] [--skip-osm]');
    console.log('Default Overpass service: ' + DEFAULT_OVERPASS_ENDPOINT + ' (one serial request stream; no endpoint rotation).');
    return;
  }
  await fs.mkdir(args.outputDir, { recursive: true });

  console.log('[GIS] Downloading DataMeet Lucknow city and planning-zone boundaries (CC BY 4.0)…');
  const boundaryResults = await Promise.all([
    downloadBoundaryFile('Lucknow_city_boundary.geojson'),
    downloadBoundaryFile('Lucknow_zone_boundary.geojson')
  ]);
  const cityBoundarySource = boundaryResults[0];
  const zoneBoundarySource = boundaryResults[1];
  const cityBoundary = cityBoundarySource.data.features[0];
  if (!cityBoundary?.geometry) throw new Error('City boundary dataset has no first polygon feature.');
  const zoneFeatures = zoneBoundarySource.data.features.filter(feature =>
    feature?.geometry && ['Polygon', 'MultiPolygon'].includes(feature.geometry.type));
  if (!zoneFeatures.length) throw new Error('Planning-zone boundary dataset contains no polygon features.');

  const sourceManifest = JSON.parse(await fs.readFile(path.join(DATA_ROOT, 'manifest.json'), 'utf8'));
  const siteManifest = JSON.parse(await fs.readFile(path.join(DATA_ROOT, 'mission-sites.json'), 'utf8'));
  const districts = [];
  const allFeatures = new Map();
  const extractionLog = [];

  if (!args.skipOsm) {
    for (let index = 0; index < zoneFeatures.length; index++) {
      const zoneFeature = zoneFeatures[index];
      const bounds = getGeometryBounds(zoneFeature.geometry);
      if (!bounds) throw new Error('Planning zone ' + (index + 1) + ' has invalid bounds.');
      console.log('[GIS] ' + (index + 1) + '/' + zoneFeatures.length + ': ' +
        zoneLabel(zoneFeature, index) + ' — querying OSM…');
      const response = await requestOverpass(bounds, args.overpassUrl);
      const rawCollection = osmElementsToFeatureCollection(response.result.elements);
      const cityFeatures = rawCollection.features.filter(feature =>
        keepFeatureInZone(feature, zoneFeature.geometry) &&
        keepFeatureInZone(feature, cityBoundary.geometry));
      const zoneCollection = {
        type: 'FeatureCollection',
        name: 'lucknow-zone-' + String(index + 1).padStart(2, '0'),
        features: cityFeatures
      };
      const filename = 'zone-' + String(index + 1).padStart(2, '0') + '.geojson';
      await fs.writeFile(path.join(args.outputDir, filename), JSON.stringify(zoneCollection));
      for (const feature of cityFeatures) allFeatures.set(feature.id, feature);
      const origin = boundsCenter(bounds);
      districts.push({
        id: 'zone-' + String(index + 1).padStart(2, '0'),
        name: zoneLabel(zoneFeature, index),
        bounds,
        origin,
        geojson: filename,
        featureCount: cityFeatures.length,
        source: 'OpenStreetMap',
        license: 'ODbL 1.0'
      });
      extractionLog.push({
        zone: filename,
        overpassEndpoint: response.endpoint,
        osmBaseTimestamp: response.result.osm3s?.timestamp_osm_base || null,
        returnedElements: response.result.elements.length,
        retainedFeatures: cityFeatures.length
      });
      if (index < zoneFeatures.length - 1) await pause(3000);
    }
  } else {
    for (let index = 0; index < zoneFeatures.length; index++) {
      const bounds = getGeometryBounds(zoneFeatures[index].geometry);
      districts.push({
        id: 'zone-' + String(index + 1).padStart(2, '0'),
        name: zoneLabel(zoneFeatures[index], index),
        bounds,
        origin: boundsCenter(bounds),
        geojson: 'zone-' + String(index + 1).padStart(2, '0') + '.geojson',
        featureCount: 0,
        source: 'pending',
        license: 'ODbL 1.0'
      });
    }
  }

  const resolvedSites = resolveNamedSites([...allFeatures.values()], flattenSites(siteManifest));
  const outputManifest = {
    ...sourceManifest,
    status: args.skipOsm ? 'boundaries-downloaded-osm-pending' : 'district-geojson-generated-needs-review',
    generatedAt: new Date().toISOString(),
    cityBoundary: {
      url: cityBoundarySource.url,
      license: 'CC BY 4.0',
      featureCount: cityBoundarySource.data.features.length
    },
    planningZones: {
      url: zoneBoundarySource.url,
      license: 'CC BY 4.0',
      count: zoneFeatures.length
    },
    districts,
    worldOrigin: districts[0]?.origin || null,
    spatialValidation: {
      cityBoundaryFeatures: cityBoundarySource.data.features.length,
      validPlanningZones: zoneFeatures.length,
      districtsWithFeatures: districts.filter(district => district.featureCount > 0).length,
      emptyDistricts: districts.filter(district => district.featureCount === 0).map(district => district.id),
      reviewRequired: true
    },
    featureCounts: {
      osmFeatures: allFeatures.size,
      buildings: [...allFeatures.values()].filter(feature => feature.properties?.tags?.building).length,
      roads: [...allFeatures.values()].filter(feature => feature.properties?.tags?.highway).length
    },
    missionSiteResolution: resolvedSites
  };
  await fs.writeFile(path.join(args.outputDir, 'manifest.json'), JSON.stringify(outputManifest, null, 2) + '\n');
  await fs.writeFile(path.join(args.outputDir, 'attribution.json'), JSON.stringify({
    sources: [
      { name: 'DataMeet India community — Lucknow municipal spatial data', license: 'CC BY 4.0', url: cityBoundarySource.url },
      { name: 'OpenStreetMap contributors', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' }
    ],
    osmExtraction: extractionLog,
    satelliteImagery: 'Not downloaded or included. MapTiler viewer only.'
  }, null, 2) + '\n');
  console.log('[GIS] Wrote ' + districts.length + ' district definitions and ' +
    allFeatures.size + ' OSM features to ' + args.outputDir);
  console.log('[GIS] Mission site matches: ' +
    resolvedSites.filter(site => site.status === 'matched').length + '/' + resolvedSites.length +
    '; ambiguous/unmatched entries remain flagged.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error('[GIS] Build failed:', error.stack || error.message || error);
    process.exitCode = 1;
  });
}

export { getOverpassQuery, keepFeatureInZone, representativePoint, pointInPolygon };
