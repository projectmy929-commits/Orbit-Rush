import { createLocalProjection } from './city-coordinate.js';
import { createDistrictStreamer } from './district-streamer.js';

export async function createOpenWorldSession({
  THREE,
  scene,
  baseUrl = './city-data/generated/',
  fetcher = globalThis.fetch?.bind(globalThis),
  loadRadiusMeters = 2200,
  maxActive = 3,
  onDistrictLoaded,
  onDistrictUnloaded
} = {}) {
  if (typeof fetcher !== 'function') throw new TypeError('A fetch implementation is required.');
  const rootUrl = new URL(String(baseUrl).replace(/\/?$/, '/'), globalThis.location?.href || 'http://localhost/');
  const response = await fetcher(new URL('manifest.json', rootUrl).toString());
  if (!response?.ok) throw new Error('Real Lucknow GIS manifest is not available yet.');
  const manifest = await response.json();
  if (!Array.isArray(manifest.districts) || !manifest.districts.length) {
    throw new Error('Lucknow GIS manifest has no generated district data.');
  }
  const origin = manifest.districts[0].origin;
  if (!origin || !Number.isFinite(Number(origin.lat)) || !Number.isFinite(Number(origin.lon))) {
    throw new Error('Lucknow GIS manifest has no valid shared world origin.');
  }
  const projection = createLocalProjection(origin);
  const streamer = createDistrictStreamer({
    THREE, scene, baseUrl: rootUrl.toString(), fetcher, origin,
    loadRadiusMeters, maxActive, onDistrictLoaded, onDistrictUnloaded
  });
  let lastUpdate = 0;
  let disposed = false;

  async function updateFromLocal(x, z, force = false) {
    if (disposed) return { loaded: [], unloaded: [], active: [], errors: [] };
    const now = Date.now();
    if (!force && now - lastUpdate < 650) return { skipped: true, ...streamer.getStats() };
    lastUpdate = now;
    const position = projection.unproject(x, z);
    return streamer.update(position, manifest.districts);
  }

  return Object.freeze({
    manifest,
    origin,
    projection,
    updateFromLocal,
    getStats: () => streamer.getStats(),
    dispose() { if (disposed) return; disposed = true; streamer.dispose(); }
  });
}
