import { distanceToBoundsMeters } from './city-coordinate.js';
import { createCityWorld, disposeCityWorld } from './city-world.js';

export function selectNearbyDistricts(position, districts, options = {}) {
  const loadRadiusMeters = Math.max(100, Number(options.loadRadiusMeters) || 2200);
  const maxActive = Math.max(1, Math.min(8, Math.floor(Number(options.maxActive) || 3)));
  return (Array.isArray(districts) ? districts : [])
    .filter(district => district && Array.isArray(district.bounds))
    .map(district => ({ district, distance: distanceToBoundsMeters(position, district.bounds) }))
    .filter(item => item.distance <= loadRadiusMeters)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, maxActive)
    .map(item => item.district);
}

export function createDistrictStreamer(options = {}) {
  const { THREE, scene } = options;
  if (!THREE?.Group || !scene?.add || !scene?.remove) throw new TypeError('Three.js and a scene are required.');
  const fetcher = options.fetcher || globalThis.fetch?.bind(globalThis);
  if (typeof fetcher !== 'function') throw new TypeError('A fetch implementation is required.');
  const baseUrl = new URL(String(options.baseUrl || './city-data/generated/').replace(/\/?$/, '/'), globalThis.location?.href || 'http://localhost/');
  const maxActive = Math.max(1, Math.min(8, Math.floor(Number(options.maxActive) || 3)));
  const loadRadiusMeters = Math.max(100, Number(options.loadRadiusMeters) || 2200);
  const loaded = new Map();
  const pending = new Map();
  let disposed = false;
  let desiredIds = new Set();

  async function loadDistrict(district) {
    if (loaded.has(district.id) || pending.has(district.id) || disposed) return;
    const task = (async () => {
      const response = await fetcher(new URL(district.geojson, baseUrl).toString());
      if (!response?.ok) throw new Error(`District ${district.id} data request failed: HTTP ${response?.status || 0}`);
      const data = await response.json();
      if (disposed || !desiredIds.has(district.id)) return;
      const group = createCityWorld(THREE, data, {
        origin: options.worldOrigin || district.origin || options.origin,
        landmarkSites: options.landmarkSites || {},
        name: `lucknow-${district.id}`
      });
      if (disposed || !desiredIds.has(district.id)) {
        disposeCityWorld(group);
        return;
      }
      scene.add(group);
      loaded.set(district.id, group);
      options.onDistrictLoaded?.(district.id, group.userData.cityStats, group);
    })();
    pending.set(district.id, task);
    try { await task; }
    finally { pending.delete(district.id); }
  }

  async function update(position, districts) {
    if (disposed) return { loaded: [], unloaded: [], active: [] };
    const desired = selectNearbyDistricts(position, districts, { loadRadiusMeters, maxActive });
    desiredIds = new Set(desired.map(district => district.id));
    const unloaded = [];
    for (const [id, group] of loaded) {
      if (desiredIds.has(id)) continue;
      scene.remove(group);
      disposeCityWorld(group);
      loaded.delete(id);
      unloaded.push(id);
      options.onDistrictUnloaded?.(id);
    }
    const results = await Promise.allSettled(desired.map(district => loadDistrict(district)));
    const errors = results.filter(result => result.status === 'rejected').map(result => result.reason?.message || String(result.reason));
    return { loaded: [...loaded.keys()], unloaded, active: desired.map(district => district.id), errors };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    desiredIds.clear();
    for (const [id, group] of loaded) {
      scene.remove(group);
      disposeCityWorld(group);
      options.onDistrictUnloaded?.(id);
    }
    loaded.clear();
  }

  return Object.freeze({
    update,
    dispose,
    getStats() {
      return {
        loadedDistricts: [...loaded.keys()],
        pendingDistricts: [...pending.keys()],
        activeMeshCount: [...loaded.values()].reduce((sum, group) => sum + group.children.length, 0)
      };
    }
  });
}
