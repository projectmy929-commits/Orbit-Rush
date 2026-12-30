import * as THREE from './three.module.js';
import { createLocalProjection } from './city-coordinate.js';
import { createDistrictStreamer } from './district-streamer.js';

const $ = id => document.getElementById(id);
let session = null;

function addExplorerUI() {
  const card = document.querySelector('#menu .card');
  if (!card || $('cityExplorerBtn')) return;
  const button = document.createElement('button');
  button.id = 'cityExplorerBtn';
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = 'LUCKNOW FREE ROAM · 3D CITY';
  card.insertBefore(button, $('missionBtn'));
  button.addEventListener('click', openExplorer);
}

function createOverlay() {
  let root = $('cityExplorerOverlay');
  if (root) return root;
  root = document.createElement('section');
  root.id = 'cityExplorerOverlay';
  root.className = 'cityExplorerOverlay hidden';
  root.innerHTML = `
    <header class="cityExplorerHead"><div><b>LUCKNOW · FREE ROAM</b><small id="cityExplorerStatus">City GIS data check ho raha hai…</small></div><button id="cityExplorerClose" type="button" aria-label="Close free roam">✕</button></header>
    <canvas id="cityExplorerCanvas" aria-label="Playable 3D Lucknow city exploration"></canvas>
    <div class="cityExplorerHelp">WASD / Arrow keys · Mobile: neeche controls · Shift: fast</div>
    <div class="cityExplorerPad"><button data-move="forward">▲</button><div><button data-move="left">◀</button><button data-move="back">▼</button><button data-move="right">▶</button></div></div>
  `;
  document.querySelector('#stage').append(root);
  $('cityExplorerClose').addEventListener('click', closeExplorer);
  return root;
}

function closeExplorer() {
  if (session) session.stop();
  session = null;
  $('cityExplorerOverlay')?.classList.add('hidden');
  $('menu')?.classList.remove('hidden');
}

async function openExplorer() {
  if (session) return;
  const root = createOverlay();
  root.classList.remove('hidden');
  $('menu')?.classList.add('hidden');
  $('cityExplorerStatus').textContent = 'Lucknow GIS manifest load ho raha hai…';
  try {
    const response = await fetch('./city-data/generated/manifest.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('GIS_DATA_NOT_PUBLISHED');
    const manifest = await response.json();
    const districts = (manifest.districts || []).filter(item => item.geojson && item.origin);
    if (!districts.length) throw new Error('GIS_DISTRICTS_EMPTY');
    const landmarkSites = Object.create(null);
    for (const site of manifest.missionSiteResolution || []) {
      if (site.status !== 'matched' || site.matchedFeatureIds?.length !== 1) continue;
      landmarkSites[site.matchedFeatureIds[0]] = { id: site.id, name: site.name };
    }
    session = await startWorld(districts, manifest.worldOrigin, landmarkSites);
  } catch (error) {
    $('cityExplorerStatus').textContent = error.message === 'GIS_DATA_NOT_PUBLISHED' || error.message === 'GIS_DISTRICTS_EMPTY'
      ? 'GIS data abhi publish nahi hua. Verified district GeoJSON build aur publish karna baaki hai.'
      : 'City load nahi hui: ' + (error.message || 'unknown error');
  }
}

async function startWorld(districts, manifestWorldOrigin, landmarkSites = {}) {
  const canvas = $('cityExplorerCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb8b4);
  scene.fog = new THREE.Fog(0x9bb8b4, 180, 650);
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 1200);
  scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x59634f, 2.1));
  const sun = new THREE.DirectionalLight(0xffe4bd, 2.2);
  sun.position.set(-100, 180, 80);
  sun.castShadow = true;
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x78866f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.12;
  ground.receiveShadow = true;
  scene.add(ground);

  const worldOrigin = manifestWorldOrigin || districts[0].origin;
  const projection = createLocalProjection(worldOrigin);
  const colliders = new Map();
  const streamer = createDistrictStreamer({
    THREE, scene, worldOrigin,
    landmarkSites,
    baseUrl: './city-data/generated/',
    loadRadiusMeters: 2600,
    maxActive: 3,
    onDistrictLoaded: (id, stats, group) => {
      colliders.set(id, group.children.map(child => child.userData.boundsMeters).filter(Boolean));
      $('cityExplorerStatus').textContent = 'Loaded ' + id + ' · ' + stats.buildings + ' buildings · ' + stats.roads + ' roads · ' + (stats.landmarks || 0) + ' landmarks';
    },
    onDistrictUnloaded: id => colliders.delete(id)
  });

  const player = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.48, .8, 5, 10), new THREE.MeshStandardMaterial({ color: 0x27664b, roughness: .8 }));
  body.position.y = 1.05; body.castShadow = true; player.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.34, 12, 10), new THREE.MeshStandardMaterial({ color: 0x986044, roughness: .8 }));
  head.position.y = 1.82; player.add(head);
  scene.add(player);
  const initialPosition = projection.unproject(player.position.x, player.position.z);
  const initialLoad = await streamer.update(initialPosition, districts);
  if (initialLoad.errors.length) throw new Error(initialLoad.errors.join('; '));
  if (!initialLoad.loaded.length) throw new Error('No district data intersects the initial spawn area.');

  let yaw = 0, running = true, frame = 0, last = performance.now(), streamElapsed = 0, streamBusy = false;
  const keys = new Set(), padState = new Set(), padHandlers = [];
  const onKeyDown = event => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(event.key)) event.preventDefault();
    keys.add(event.key.toLowerCase());
  };
  const onKeyUp = event => keys.delete(event.key.toLowerCase());
  const onResize = () => {
    const width = canvas.clientWidth || window.innerWidth, height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);
  for (const button of document.querySelectorAll('#cityExplorerOverlay [data-move]')) {
    const move = button.dataset.move;
    const down = event => { event.preventDefault(); padState.add(move); };
    const up = () => padState.delete(move);
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
    padHandlers.push(() => {
      button.removeEventListener('pointerdown', down); button.removeEventListener('pointerup', up);
      button.removeEventListener('pointercancel', up); button.removeEventListener('pointerleave', up);
    });
  }

  const animate = now => {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    streamElapsed += dt;
    if (streamElapsed > 1.25 && !streamBusy) {
      streamElapsed = 0; streamBusy = true;
      const position = projection.unproject(player.position.x, player.position.z);
      streamer.update(position, districts).then(result => {
        if (result.errors.length) $('cityExplorerStatus').textContent = 'District stream warning: ' + result.errors[0];
      }).finally(() => { streamBusy = false; });
    }
    const forward = (keys.has('w') || keys.has('arrowup') || padState.has('forward') ? 1 : 0) -
      (keys.has('s') || keys.has('arrowdown') || padState.has('back') ? 1 : 0);
    const side = (keys.has('d') || keys.has('arrowright') || padState.has('right') ? 1 : 0) -
      (keys.has('a') || keys.has('arrowleft') || padState.has('left') ? 1 : 0);
    const speed = keys.has('shift') ? 25 : 13;
    const nextX = player.position.x + (Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed * dt;
    const nextZ = player.position.z + (-Math.cos(yaw) * forward + Math.sin(yaw) * side) * speed * dt;
    let blocked = false;
    for (const boundsList of colliders.values()) {
      for (const bounds of boundsList) {
        const margin = .72;
        const nextInside = nextX > bounds.minX - margin && nextX < bounds.maxX + margin &&
          nextZ > bounds.minZ - margin && nextZ < bounds.maxZ + margin;
        if (!nextInside) continue;
        const currentInside = player.position.x > bounds.minX - margin && player.position.x < bounds.maxX + margin &&
          player.position.z > bounds.minZ - margin && player.position.z < bounds.maxZ + margin;
        const centreX = (bounds.minX + bounds.maxX) / 2, centreZ = (bounds.minZ + bounds.maxZ) / 2;
        const currentDistance = (player.position.x - centreX) ** 2 + (player.position.z - centreZ) ** 2;
        const nextDistance = (nextX - centreX) ** 2 + (nextZ - centreZ) ** 2;
        if (!currentInside || nextDistance < currentDistance) { blocked = true; break; }
      }
      if (blocked) break;
    }
    if (!blocked) { player.position.x = nextX; player.position.z = nextZ; }
    if (side) yaw += side * dt * 1.4;
    player.rotation.y = yaw;
    camera.position.lerp(new THREE.Vector3(player.position.x + Math.sin(yaw) * 8, 6.4, player.position.z + Math.cos(yaw) * 10), .09);
    camera.lookAt(player.position.x, 1.2, player.position.z);
    renderer.render(scene, camera);
  };
  onResize();
  frame = requestAnimationFrame(animate);
  return {
    stop() {
      running = false; cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize); padHandlers.forEach(fn => fn());
      streamer.dispose();
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => material.dispose());
      });
      renderer.dispose();
    }
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addExplorerUI, { once: true });
else addExplorerUI();
