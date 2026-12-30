import * as THREE from './three.module.js';
import { createLocalProjection } from './city-coordinate.js';
import { createCityWorld } from './city-world.js';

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
    <div class="cityExplorerHelp">WASD / Arrow keys · Mobile: screen par drag karke move karo · Shift: fast</div>
    <div class="cityExplorerPad"><button data-move="forward">▲</button><div><button data-move="left">◀</button><button data-move="back">▼</button><button data-move="right">▶</button></div></div>
  `;
  document.querySelector('#stage').append(root);
  $('cityExplorerClose').addEventListener('click', closeExplorer);
  return root;
}

function closeExplorer() {
  if (!session) return;
  session.stop();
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
    if (!Array.isArray(manifest.districts) || !manifest.districts.length) throw new Error('GIS_DISTRICTS_EMPTY');
    session = await startWorld(manifest);
  } catch (error) {
    $('cityExplorerStatus').textContent = error.message === 'GIS_DATA_NOT_PUBLISHED' || error.message === 'GIS_DISTRICTS_EMPTY'
      ? 'GIS data abhi publish nahi hua. Pehle verified district GeoJSON build aur publish karna baaki hai.'
      : 'City load nahi hui: ' + (error.message || 'unknown error');
  }
}

async function startWorld(manifest) {
  const canvas = $('cityExplorerCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x78866f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.12;
  ground.receiveShadow = true;
  scene.add(ground);

  const districts = manifest.districts.filter(item => item.geojson && item.origin && item.bounds);
  if (!districts.length) throw new Error('GIS manifest has no usable district geometry.');
  const active = districts[0];
  const projection = createLocalProjection(active.origin);
  const spawn = { x: 0, z: 0 };
  const player = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.48, .8, 5, 10), new THREE.MeshStandardMaterial({ color: 0x27664b, roughness: .8 }));
  body.position.y = 1.05;
  body.castShadow = true;
  player.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.34, 12, 10), new THREE.MeshStandardMaterial({ color: 0x986044, roughness: .8 }));
  head.position.y = 1.82;
  player.add(head);
  player.position.set(spawn.x, 0, spawn.z);
  scene.add(player);

  const status = $('cityExplorerStatus');
  status.textContent = 'District: ' + active.name + ' · ' + (active.featureCount || 0) + ' mapped features · OSM';
  let forward = 0, sideways = 0, yaw = 0, running = true, frame = 0, last = performance.now();
  const keys = new Set();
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
  const padButtons = [...rootButtons()];
  const padState = new Set();
  const padHandlers = [];
  for (const button of padButtons) {
    const move = button.dataset.move;
    const down = event => { event.preventDefault(); padState.add(move); };
    const up = () => padState.delete(move);
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
    padHandlers.push(() => { button.removeEventListener('pointerdown', down); button.removeEventListener('pointerup', up); button.removeEventListener('pointercancel', up); button.removeEventListener('pointerleave', up); });
  }
  function rootButtons() { return [...document.querySelectorAll('#cityExplorerOverlay [data-move]')]; }

  const animate = now => {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const forwardInput = (keys.has('w') || keys.has('arrowup') || padState.has('forward') ? 1 : 0) -
      (keys.has('s') || keys.has('arrowdown') || padState.has('back') ? 1 : 0);
    const sideInput = (keys.has('d') || keys.has('arrowright') || padState.has('right') ? 1 : 0) -
      (keys.has('a') || keys.has('arrowleft') || padState.has('left') ? 1 : 0);
    const speed = keys.has('shift') ? 25 : 13;
    const moveX = (Math.sin(yaw) * forwardInput + Math.cos(yaw) * sideInput) * speed * dt;
    const moveZ = (-Math.cos(yaw) * forwardInput + Math.sin(yaw) * sideInput) * speed * dt;
    player.position.x += moveX;
    player.position.z += moveZ;
    if (sideInput) yaw += sideInput * dt * 1.4;
    player.rotation.y = yaw;
    camera.position.lerp(new THREE.Vector3(player.position.x + Math.sin(yaw) * 8, 6.4, player.position.z + Math.cos(yaw) * 10), .09);
    camera.lookAt(player.position.x, 1.2, player.position.z);
    renderer.render(scene, camera);
  };
  onResize();
  frame = requestAnimationFrame(animate);
  return {
    stop() {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      padHandlers.forEach(fn => fn());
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
