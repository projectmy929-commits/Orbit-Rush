const EARTH_RADIUS_METERS = 6378137;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function isValidLatLon(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function createLocalProjection(origin) {
  const latitude = Number(origin?.lat);
  const longitude = Number(origin?.lon);
  if (!isValidLatLon(latitude, longitude)) {
    throw new TypeError('Projection origin must contain valid { lat, lon } coordinates.');
  }

  const latitudeRadians = latitude * DEG_TO_RAD;
  const longitudeScale = Math.cos(latitudeRadians) * EARTH_RADIUS_METERS;
  const latitudeScale = EARTH_RADIUS_METERS;

  return Object.freeze({
    origin: Object.freeze({ lat: latitude, lon: longitude }),
    project(lat, lon) {
      const safeLat = Number(lat);
      const safeLon = Number(lon);
      if (!isValidLatLon(safeLat, safeLon)) throw new TypeError('Invalid latitude/longitude.');
      return {
        x: (safeLon - longitude) * DEG_TO_RAD * longitudeScale,
        z: -(safeLat - latitude) * DEG_TO_RAD * latitudeScale
      };
    },
    unproject(x, z) {
      const east = Number(x);
      const south = Number(z);
      if (!Number.isFinite(east) || !Number.isFinite(south)) throw new TypeError('Local coordinates must be finite.');
      return {
        lat: latitude - (south / latitudeScale) * RAD_TO_DEG,
        lon: longitude + (east / longitudeScale) * RAD_TO_DEG
      };
    }
  });
}

export function haversineMeters(a, b) {
  if (!isValidLatLon(Number(a?.lat), Number(a?.lon)) ||
      !isValidLatLon(Number(b?.lat), Number(b?.lon))) {
    throw new TypeError('Both points must contain valid { lat, lon } coordinates.');
  }
  const lat1 = Number(a.lat) * DEG_TO_RAD;
  const lat2 = Number(b.lat) * DEG_TO_RAD;
  const dLat = lat2 - lat1;
  const dLon = (Number(b.lon) - Number(a.lon)) * DEG_TO_RAD;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function getGeometryBounds(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) return null;
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  const visit = value => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) {
      const lon = Number(value[0]), lat = Number(value[1]);
      if (!isValidLatLon(lat, lon)) return;
      minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
      return;
    }
    for (const item of value) visit(item);
  };
  visit(geometry.coordinates);
  if (!Number.isFinite(minLon)) return null;
  return [minLon, minLat, maxLon, maxLat];
}

export function boundsCenter(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)) {
    throw new TypeError('Bounds must be [minLon, minLat, maxLon, maxLat].');
  }
  return { lat: (bounds[1] + bounds[3]) / 2, lon: (bounds[0] + bounds[2]) / 2 };
}

export function distanceToBoundsMeters(point, bounds) {
  if (!isValidLatLon(Number(point?.lat), Number(point?.lon)) ||
      !Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)) {
    throw new TypeError('A valid point and [minLon, minLat, maxLon, maxLat] bounds are required.');
  }
  const lon = Math.min(bounds[2], Math.max(bounds[0], Number(point.lon)));
  const lat = Math.min(bounds[3], Math.max(bounds[1], Number(point.lat)));
  return haversineMeters(point, { lat, lon });
}
