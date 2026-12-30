const STORAGE_KEY = 'orbit-rush-maptiler-public-key-v1';
const MAP_STYLES = new Set(['satellite-v4', 'hybrid-v4']);

function resolveStorage(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage; }
  catch { return null; }
}

export function getStoredMapTilerKey(storage) {
  const target = resolveStorage(storage);
  if (!target) return '';
  try { return String(target.getItem(STORAGE_KEY) || '').trim(); }
  catch { return ''; }
}

export function storeMapTilerKey(value, storage) {
  const key = String(value ?? '').trim();
  if (!key || key.length > 200 || /\\s/.test(key)) {
    throw new Error('Valid MapTiler public key daalo. Key mein spaces nahi hone chahiye.');
  }
  const target = resolveStorage(storage);
  if (!target) throw new Error('Is browser mein local storage available nahi hai.');
  try { target.setItem(STORAGE_KEY, key); }
  catch { throw new Error('Key is device par save nahi ho paayi. Browser storage check karo.'); }
  return key;
}

export function clearStoredMapTilerKey(storage) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try { target.removeItem(STORAGE_KEY); return true; }
  catch { return false; }
}

export function createMapTilerEmbedUrl({ key, style = 'hybrid-v4', zoom = 12.2, latitude = 26.8467, longitude = 80.9462, bearing = 0, pitch = 35 } = {}) {
  const safeKey = String(key ?? '').trim();
  if (!safeKey) throw new Error('MapTiler public key required hai.');
  if (!MAP_STYLES.has(style)) throw new Error('Unsupported map style.');
  const values = [zoom, latitude, longitude, bearing, pitch].map(Number);
  if (!values.every(Number.isFinite)) throw new Error('Map camera coordinates invalid hain.');
  const [safeZoom, safeLat, safeLon, safeBearing, safePitch] = values;
  if (safeZoom < 1 || safeZoom > 20 || safeLat < -90 || safeLat > 90 || safeLon < -180 || safeLon > 180 || safePitch < 0 || safePitch > 60) {
    throw new Error('Map camera values allowed range se bahar hain.');
  }
  const url = new URL('https://api.maptiler.com/maps/' + style + '/');
  url.searchParams.set('key', safeKey);
  url.hash = [safeZoom, safeLat, safeLon, safeBearing, safePitch].join('/');
  return url.toString();
}

export const MAP_ATTRIBUTION = '© MapTiler · © OpenStreetMap contributors';
