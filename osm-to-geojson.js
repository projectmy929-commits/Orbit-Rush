const samePoint = (a, b, epsilon = 1e-7) =>
  Math.abs(a[0] - b[0]) <= epsilon && Math.abs(a[1] - b[1]) <= epsilon;

function validCoordinate(point) {
  return Array.isArray(point) && point.length >= 2 &&
    Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])) &&
    Number(point[0]) >= -180 && Number(point[0]) <= 180 &&
    Number(point[1]) >= -90 && Number(point[1]) <= 90;
}

function normaliseGeometry(geometry) {
  if (!Array.isArray(geometry)) return [];
  return geometry.map(point => [Number(point.lon), Number(point.lat)]).filter(validCoordinate);
}

function closeRing(points) {
  if (points.length < 3) return null;
  const ring = points.map(point => [...point]);
  if (!samePoint(ring[0], ring[ring.length - 1])) ring.push([...ring[0]]);
  return ring.length >= 4 ? ring : null;
}

function stitchMemberWays(members, role) {
  const paths = members
    .filter(member => member.type === 'way' && (member.role || 'outer') === role)
    .map(member => normaliseGeometry(member.geometry))
    .filter(path => path.length >= 2)
    .map(path => path.map(point => [...point]));
  const rings = [];

  while (paths.length) {
    let chain = paths.pop();
    let joined = true;
    while (joined && !samePoint(chain[0], chain[chain.length - 1])) {
      joined = false;
      for (let index = 0; index < paths.length; index++) {
        const candidate = paths[index];
        if (samePoint(chain[chain.length - 1], candidate[0])) {
          chain.push(...candidate.slice(1)); paths.splice(index, 1); joined = true; break;
        }
        if (samePoint(chain[chain.length - 1], candidate[candidate.length - 1])) {
          chain.push(...candidate.slice(0, -1).reverse()); paths.splice(index, 1); joined = true; break;
        }
        if (samePoint(chain[0], candidate[candidate.length - 1])) {
          chain = [...candidate.slice(0, -1), ...chain]; paths.splice(index, 1); joined = true; break;
        }
        if (samePoint(chain[0], candidate[0])) {
          chain = [...candidate.slice(1).reverse(), ...chain]; paths.splice(index, 1); joined = true; break;
        }
      }
    }
    const ring = closeRing(chain);
    if (ring) rings.push(ring);
  }
  return rings;
}

function pointInRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersects = ((yi > point[1]) !== (yj > point[1])) &&
      (point[0] < ((xj - xi) * (point[1] - yi)) / ((yj - yi) || Number.EPSILON) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

function relationPolygon(members) {
  const outers = stitchMemberWays(members, 'outer');
  const inners = stitchMemberWays(members, 'inner');
  if (!outers.length) return null;
  const polygons = outers.map(outer => [outer]);
  for (const inner of inners) {
    const containingIndex = outers.findIndex(outer => pointInRing(inner[0], outer));
    if (containingIndex >= 0) polygons[containingIndex].push(inner);
  }
  return polygons.length === 1
    ? { type: 'Polygon', coordinates: polygons[0] }
    : { type: 'MultiPolygon', coordinates: polygons };
}

export function osmElementsToFeatureCollection(elements) {
  if (!Array.isArray(elements)) throw new TypeError('OSM elements must be an array.');
  const features = [];
  const relationMemberWayIds = new Set();

  for (const element of elements) {
    if (element?.type !== 'relation' || element.tags?.type !== 'multipolygon') continue;
    const geometry = relationPolygon(element.members || []);
    if (!geometry) continue;
    for (const member of element.members || []) {
      if (member.type === 'way') relationMemberWayIds.add(member.ref);
    }
    features.push({
      type: 'Feature',
      id: `osm/relation/${element.id}`,
      geometry,
      properties: { osm_type: 'relation', osm_id: element.id, tags: element.tags || {}, geometry_source: 'osm-multipolygon' }
    });
  }

  for (const element of elements) {
    const tags = element?.tags || {};
    if (element?.type === 'node' && Number.isFinite(Number(element.lat)) && Number.isFinite(Number(element.lon))) {
      if (!tags.name && !tags.historic && !tags.tourism && !tags.shop && !tags.amenity) continue;
      features.push({
        type: 'Feature', id: `osm/node/${element.id}`,
        geometry: { type: 'Point', coordinates: [Number(element.lon), Number(element.lat)] },
        properties: { osm_type: 'node', osm_id: element.id, tags, geometry_source: 'osm-node' }
      });
      continue;
    }
    if (element?.type !== 'way' || relationMemberWayIds.has(element.id)) continue;
    const coordinates = normaliseGeometry(element.geometry);
    if (coordinates.length < 2) continue;
    const isClosed = coordinates.length >= 4 && samePoint(coordinates[0], coordinates[coordinates.length - 1]);
    const isArea = isClosed && Boolean(tags.building || tags.landuse || tags.leisure || tags.shop || tags.amenity || tags.natural === 'water' || tags.waterway);
    features.push({
      type: 'Feature',
      id: `osm/way/${element.id}`,
      geometry: isArea
        ? { type: 'Polygon', coordinates: [closeRing(coordinates)] }
        : { type: 'LineString', coordinates },
      properties: { osm_type: 'way', osm_id: element.id, tags, geometry_source: isArea ? 'osm-closed-way' : 'osm-way' }
    });
  }

  return { type: 'FeatureCollection', features };
}

export function getFeatureName(feature) {
  const tags = feature?.properties?.tags || {};
  return String(tags['name:en'] || tags.name || tags.official_name || tags.alt_name || '').trim();
}

export function resolveNamedSites(features, sites) {
  const source = Array.isArray(features) ? features : [];
  return (Array.isArray(sites) ? sites : []).map(site => {
    const aliases = [site.name, ...(site.aliases || [])]
      .map(value => String(value || '').trim().toLocaleLowerCase('en'))
      .filter(Boolean);
    const matches = source.filter(feature => {
      const tags = feature?.properties?.tags || {};
      const primaryNames = [tags['name:en'], tags.name, tags.official_name]
        .flatMap(value => String(value || '').split(';'))
        .map(value => value.trim().toLocaleLowerCase('en'))
        .filter(Boolean);
      const secondaryNames = [tags.alt_name, tags['short_name']]
        .flatMap(value => String(value || '').split(';'))
        .map(value => value.trim().toLocaleLowerCase('en'))
        .filter(Boolean);
      return aliases.some(alias => primaryNames.includes(alias)) ||
        (!source.some(candidate => {
          const candidateTags = candidate?.properties?.tags || {};
          return [candidateTags['name:en'], candidateTags.name, candidateTags.official_name]
            .flatMap(value => String(value || '').split(';'))
            .some(value => aliases.includes(value.trim().toLocaleLowerCase('en')));
        }) && aliases.some(alias => secondaryNames.includes(alias)));
    });
    return {
      id: site.id,
      name: site.name,
      status: matches.length === 1 ? 'matched' : matches.length > 1 ? 'ambiguous' : 'unmatched',
      matchedFeatureIds: matches.map(feature => feature.id || null)
    };
  });
}
