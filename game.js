import * as THREE from './three.module.js';
import { fetchWithRetry } from './retry-logic.js';
import { createAudioSystem } from './audio-system.js';
import { MODEL_KEYS, loadOptionalModels, makeModelInstance, setModelAnimation, updateModelAnimations, disposeModelInstance, getModelDebugInfo } from './asset-loader.js';
import { PLAYER_PROFILES, createInputController } from './player.js';
import { GOON_PROFILES, BOSS_PROFILE, getChaseFormation, getChaseWarning, getFacingYaw, smoothYaw } from './enemy.js';
import { MAP_PLACES, CAMPAIGN_LEVELS, ROUTE_TOTAL_METRES, getTutorial, getLevelIntro, getAreaCutscene, getEndingCutscene } from './map.js';
import { createMapTilerEmbedUrl, getStoredMapTilerKey, storeMapTilerKey, clearStoredMapTilerKey } from './map-provider.js';
import { showCutscene, setGameState } from './ui.js';
import { loadGameSave, saveGameSave } from './save.js';
import { createObjectPool } from './object-pool.js';
import { getObstacleCollisionBounds, overlapsRunner, sweptOverlapsRunner, canClearObstacle } from './collision.js';
import { createShadowPowerState, activateShadowPower as activateShadowPowerState, tickShadowPowerState, getShadowPowerStatus, SHADOW_POWER_DEFINITIONS } from './shadow-powers.js';
import { createCinematicStage } from './cinematic-scenes.js';
import { createCinematicGraphics } from './graphics-pipeline.js';
import { createEnvironmentTextures } from './environment-textures.js';
import { createFacadeDetailGeometry } from './procedural-geometry.js';
import { createFreeRoamController } from './open-world-controller.js';
import { createOpenWorldSession } from './open-world-session.js';
const $=id=>document.getElementById(id),canvas=$('game'),map=$('mini'),mc=map.getContext('2d'),fullMap=$('fullMap');
const audio=createAudioSystem();
let mapReturnState='menu',modelLoadReport=null,loadingReady=false,bootStarted=false,endlessMode=false,qaAnimationOverride=false,activeMapLayer='route';
const places=MAP_PLACES,levels=CAMPAIGN_LEVELS;
const LEVEL_COUNT=levels.length;
const levelLength=index=>levels[Math.max(0,Math.min(LEVEL_COUNT-1,index))].length;
const levelStartDistance=index=>levels.slice(0,Math.max(0,index)).reduce((sum,level)=>sum+level.length,0);
const currentLevelLength=()=>endlessMode?Infinity:levelLength(levelStartIndex);
const modes={easy:{maxSpeed:20,chase:.4,hp:3},normal:{maxSpeed:26,chase:.72,hp:2},hard:{maxSpeed:30,chase:1.03,hp:1}};
let save=loadGameSave();let selected=save.selected||'rush';let levelStartIndex=0;
const persist=()=>saveGameSave(save);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x91b6a0);scene.fog=new THREE.Fog(0x91b6a0,110,180);
const camera=new THREE.PerspectiveCamera(52,1,.1,220);camera.position.set(0,6.1,15.5);camera.lookAt(0,.9,-4.2);
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const graphics=createCinematicGraphics(THREE,renderer,scene,camera);
const environmentTextures=createEnvironmentTextures(THREE,renderer);
const cinematicStage=createCinematicStage($('cutscene3d'));
const qualityLevels={low:{pixel:1,shadows:false,shadowSize:512},medium:{pixel:1.1,shadows:true,shadowSize:512},high:{pixel:1.35,shadows:true,shadowSize:1024}};let adaptivePixelScale=1,adaptiveShadows=true,fpsWindowTime=0,fpsFrameCount=0,fpsAverage=60,frameTimeAverage=16.7;let graphicsQuality=localStorage.getItem('lucknow-graphics')||save.settings?.graphics||'medium';if(!qualityLevels[graphicsQuality])graphicsQuality='medium';
const ambient=new THREE.HemisphereLight(0xffefdb,0x435c4b,1.8);scene.add(ambient);const sun=new THREE.DirectionalLight(0xffdfb2,2);sun.position.set(-8,15,8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00012;sun.shadow.normalBias=.022;sun.shadow.radius=2.4;sun.shadow.camera.left=-22;sun.shadow.camera.right=22;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;sun.shadow.camera.near=.5;sun.shadow.camera.far=70;scene.add(sun);const fill=new THREE.DirectionalLight(0xb6dbff,.5);fill.position.set(8,8,-15);scene.add(fill);const streetLights=[],puddleMeshes=[],roadMeshes=[];const lightningFlash=new THREE.DirectionalLight(0xc8e5ff,0);lightningFlash.position.set(-3,18,-25);scene.add(lightningFlash);let lightningTimer=8,lightningRemaining=0;
const material=(c,r=.82,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const roadStandardMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92,metalness:0});const roadHighMaterial=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.92,metalness:0,clearcoat:.02,clearcoatRoughness:.64});const M={road:roadStandardMaterial,side:material(0xffffff),cream:material(0xffffff),brick:material(0xffffff),green:material(0x28513e),wood:material(0xffffff),yellow:material(0xffcd61),black:material(0x1c2521),rubber:material(0x111716),auto:new THREE.MeshPhysicalMaterial({color:0x2d815b,roughness:.43,metalness:.18,clearcoat:.36,clearcoatRoughness:.32}),rick:new THREE.MeshPhysicalMaterial({color:0xd0ac46,roughness:.46,metalness:.16,clearcoat:.32,clearcoatRoughness:.36}),red:material(0xb94b38),skin:material(0x986044),shirt:material(0x3e7958),pants:material(0x263a37),coin:material(0xffd34f,.24,.75),water:material(0x267c8b,.3,.2),metal:material(0x77817a,.49,.68)};
function applyEnvironmentSurface(target,surface,normalScale=.2,bumpScale=.018){target.map=surface.map;target.roughnessMap=surface.roughnessMap;target.normalMap=surface.normalMap;target.normalScale.set(normalScale,normalScale);target.bumpMap=surface.roughnessMap;target.bumpScale=bumpScale;target.needsUpdate=true;}
for(const roadMaterial of [roadStandardMaterial,roadHighMaterial])applyEnvironmentSurface(roadMaterial,environmentTextures.asphalt,.28,.022);
function applyRoadMaterialQuality(){const next=graphicsQuality==='high'?roadHighMaterial:roadStandardMaterial;if(M.road===next)return;M.road=next;roadMeshes.forEach(mesh=>{mesh.material=next;});next.needsUpdate=true;}applyRoadMaterialQuality();
M.glass=new THREE.MeshPhysicalMaterial({color:0x527b7b,roughness:.2,metalness:.08,transparent:true,opacity:.82,clearcoat:.9,clearcoatRoughness:.12});
applyEnvironmentSurface(M.metal,environmentTextures.metal,.14,.009);
const windowMaterials=[
 new THREE.MeshStandardMaterial({color:0xffc98e,emissive:0xffa74d,emissiveIntensity:0,roughness:.72,metalness:0}),
 new THREE.MeshStandardMaterial({color:0xa8c8df,emissive:0x7fb9e8,emissiveIntensity:0,roughness:.76,metalness:0}),
 new THREE.MeshStandardMaterial({color:0xc5d4c3,emissive:0x9bdab3,emissiveIntensity:0,roughness:.74,metalness:0})
];
applyEnvironmentSurface(M.side,environmentTextures.concrete,.16,.012);
applyEnvironmentSurface(M.cream,environmentTextures.plaster,.2,.014);
applyEnvironmentSurface(M.brick,environmentTextures.brick,.24,.018);
applyEnvironmentSurface(M.wood,environmentTextures.timber,.2,.016);
const shopSignLabels=['अमीनाबाद बाजार','चौक चिकनकारी','लखनऊ चाट भंडार','अवध वस्त्रालय','इत्र की दुकान','हज़रतगंज'];
const shopSignMaterials=shopSignLabels.map((label,index)=>{const sign=document.createElement('canvas');sign.width=512;sign.height=128;const ctx=sign.getContext('2d');ctx.fillStyle=['#6b2922','#244f40','#8b4c20','#32465c','#5b3b67','#725326'][index];ctx.fillRect(0,0,512,128);ctx.strokeStyle='#f4d39a';ctx.lineWidth=9;ctx.strokeRect(8,8,496,112);ctx.fillStyle='#fff0cf';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 42px "Noto Sans Devanagari",system-ui,sans-serif';ctx.fillText(label,256,66,470);const texture=new THREE.CanvasTexture(sign);texture.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:0,roughness:.82,metalness:0});});
const shopArchGeometry=new THREE.TorusGeometry(1.05,.09,6,24,Math.PI);
const facadeDetailGeometries=[0,1,2].map(variant=>createFacadeDetailGeometry(THREE,variant));
const cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,12,9);const puddleMaterial=graphics.createPuddleMaterial();const headlightMaterial=new THREE.MeshStandardMaterial({color:0xfff0b7,emissive:0xffd56f,emissiveIntensity:.9,roughness:.18});const neonMaterial=new THREE.MeshStandardMaterial({color:0x52eadb,emissive:0x12a99d,emissiveIntensity:0,roughness:.34});
function box(p,x,y,z,sx,sy,sz,m){let o=new THREE.Mesh(cube,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
function sphere(p,x,y,z,r,m){let o=new THREE.Mesh(ball,m);o.position.set(x,y,z);o.scale.setScalar(r);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
function cyl(p,x,y,z,r1,r2,h,m,n=12){let o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,n),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
function person(parent,cloth=0x39744f,scale=1,modelKey='arjun',modelOptions={}){const imported=makeModelInstance(modelKey,parent,scale,modelOptions);if(imported)return imported;if(MODEL_KEYS.includes(modelKey))throw new Error('[Lucknow Run] Required GLB model unavailable: models/'+modelKey+'.glb');const g=new THREE.Group();g.scale.setScalar(scale);parent.add(g);const shirt=material(cloth),skin=M.skin,pants=M.pants,hair=material(0x211b18);const capsule=(p,r,len,x,y,z,mat)=>{const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(r,len,6,12),mat);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;p.add(mesh);return mesh;};capsule(g,.235,.54,0,1.24,0,shirt);cyl(g,0,1.55,0,.095,.095,.18,skin);sphere(g,0,1.83,0,.225,skin);sphere(g,0,1.98,-.035,.205,hair);const arms=[],legs=[];for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.29,1.48,0);g.add(arm);sphere(arm,0,0,0,.115,shirt);capsule(arm,.085,.24,0,-.17,0,shirt);capsule(arm,.075,.23,0,-.43,0,skin);sphere(arm,0,-.59,0,.085,skin);arms.push(arm);const leg=new THREE.Group();leg.position.set(side*.14,.88,0);g.add(leg);capsule(leg,.105,.31,0,-.22,0,pants);capsule(leg,.085,.25,0,-.52,0,pants);const shoe=capsule(leg,.085,.13,0,-.72,.07,M.black);shoe.rotation.x=Math.PI/2;legs.push(leg);}g.userData={arms,legs};return g;}
function animateHuman(g,t,s=1,clip='run'){if(g?.userData?.modelMixer){g.userData.modelMixer.timeScale=Math.max(.75,Math.min(1.6,Number(s)||1));setModelAnimation(g,clip);return;}if(!g?.userData?.legs)return;g.userData.arms.forEach((a,i)=>a.rotation.x=Math.sin(t*11+i*Math.PI)*.72*s);g.userData.legs.forEach((l,i)=>l.rotation.x=Math.sin(t*11+i*Math.PI+Math.PI)*.78*s);}
function building(parent,x,z,i){x=Math.sign(x||1)*Math.max(13.5,Math.abs(x));let g=new THREE.Group();g.position.set(x,0,z);parent.add(g);let cols=[M.cream,M.brick,M.green,material(0xd7c6a4)];let w=5.8,h=7+(i%3),d=7;box(g,0,h/2,0,w,h,d,cols[i%4]);const facadeDetails=new THREE.Mesh(facadeDetailGeometries[Math.abs(i)%facadeDetailGeometries.length],M.cream);facadeDetails.name='procedural-lucknow-facade-details';facadeDetails.scale.set(w/5.8,h/8,d/7);facadeDetails.castShadow=true;facadeDetails.receiveShadow=true;g.add(facadeDetails);box(g,0,h+.15,0,w+.2,.28,d+.2,M.wood);box(g,0,h+.38,0,w+.38,.14,d+.38,M.brick);for(let side of [-1,1]){box(g,side*(w/2-.18),h/2,-3.58,.18,h,.16,M.brick);box(g,side*(w/2-.18),h/2,-3.7,.27,h,.08,M.cream);}for(let y of [2.2,4.5])for(let k=-1;k<=1;k++){const windowVariant=Math.abs(i*7+(x>0?3:0)+(y>3?5:0)+(k+1)*2)%windowMaterials.length;box(g,k*1.55,y,-3.56,.8,1.2,.1,windowMaterials[windowVariant]);box(g,k*1.55,y+.68,-3.62,.94,.11,.1,M.cream);box(g,k*1.55,y-.66,-3.62,.98,.09,.1,M.brick);box(g,k*1.55-.49,y,-3.62,.08,1.3,.1,M.cream);box(g,k*1.55+.49,y,-3.62,.08,1.3,.1,M.cream);}box(g,0,1.48,-3.7,w*.7,.98,.13,M.red);const entryArch=new THREE.Mesh(shopArchGeometry,M.brick);entryArch.position.set(0,2.08,-3.7);entryArch.rotation.z=Math.PI;g.add(entryArch);const sign=new THREE.Mesh(new THREE.PlaneGeometry(w*.72,.55),shopSignMaterials[Math.abs(i)%shopSignMaterials.length]);sign.position.set(0,1.48,-3.79);sign.castShadow=false;sign.receiveShadow=false;g.add(sign);box(g,1.65,1.52,-3.86,1.05,.12,.035,neonMaterial);box(g,0,2.58,-4.02,w*.76,.16,.72,i%2?M.green:M.red);for(let side of [-1,1])box(g,side*w*.34,2.42,-3.78,.07,.42,.07,M.wood);if(i%2===0){cyl(g,0,h+.6,0,1.1,.75,.85,M.brick,16);sphere(g,0,h+1.25,0,.82,M.cream);}return g;}
const staticBatchStats={segments:0,sourceMeshes:0,batches:0};
function batchStaticSegment(root){
 root.updateWorldMatrix(true,true);
 const inverseRoot=new THREE.Matrix4().copy(root.matrixWorld).invert();
 const groups=new Map();
 const batchGeometry=new Set([cube,ball,shopArchGeometry,...facadeDetailGeometries]);
 root.traverse(object=>{
  if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||!batchGeometry.has(object.geometry))return;
  const mat=object.material;
  if(!mat||Array.isArray(mat)||mat.transparent||mat.depthWrite===false||mat.visible===false||object.visible===false)return;
  if(object.morphTargetInfluences?.length||object.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender)return;
  const key=[object.geometry.uuid,mat.uuid,object.castShadow?1:0,object.receiveShadow?1:0,object.renderOrder,object.layers.mask].join('|');
  let group=groups.get(key);
  if(!group){group=[];groups.set(key,group);}
  group.push(object);
 });
 for(const items of groups.values()){
  if(items.length<2)continue;
  const first=items[0],batch=new THREE.InstancedMesh(first.geometry,first.material,items.length);
  batch.name='static-geometry-batch';
  batch.castShadow=first.castShadow;
  batch.receiveShadow=first.receiveShadow;
  batch.renderOrder=first.renderOrder;
  batch.layers.mask=first.layers.mask;
  const relative=new THREE.Matrix4();
  for(let index=0;index<items.length;index++){
   relative.multiplyMatrices(inverseRoot,items[index].matrixWorld);
   batch.setMatrixAt(index,relative);
   items[index].parent?.remove(items[index]);
  }
  batch.instanceMatrix.needsUpdate=true;
  batch.computeBoundingBox();
  batch.computeBoundingSphere();
  root.add(batch);
  staticBatchStats.sourceMeshes+=items.length;
  staticBatchStats.batches++;
 }
 staticBatchStats.segments++;
}
function streetSegment(z,i){let g=new THREE.Group();g.position.z=z;scene.add(g);const road=box(g,0,-.14,0,11.4,.26,42,M.road);road.receiveShadow=true;roadMeshes.push(road);for(let p=0;p<5;p++){const puddle=new THREE.Mesh(new THREE.CircleGeometry(.72+(p%3)*.22,18),puddleMaterial);puddle.rotation.x=-Math.PI/2;puddle.scale.set(1.9,.58,1);puddle.position.set((p%2?1:-1)*(1.4+(p%3)*1.2),-.006,-5-p*7);puddle.visible=false;puddle.receiveShadow=true;g.add(puddle);puddleMeshes.push(puddle);}box(g,-7.05,-.08,0,2.7,.16,42,M.side);box(g,7.05,-.08,0,2.7,.16,42,M.side);box(g,-8.48,.03,0,.16,.3,42,M.cream);box(g,8.48,.03,0,.16,.3,42,M.cream);for(let q=-20;q<=20;q+=8){box(g,0,.02,q,.12,.025,3.3,M.yellow);box(g,-1.84,.018,q,.075,.022,3.3,M.cream);box(g,1.84,.018,q,.075,.022,3.3,M.cream);}
for(let s of [-1,1]){building(g,s*14.9,-14,i+(s===1?1:0));if(i%2===0){cyl(g,s*9.35,1.1,-25,.22,.32,2.2,M.wood);sphere(g,s*9.35,3,-25,1.2,M.green);}
const pole=cyl(g,s*7.9,2.65,-31,.075,.075,5.3,M.metal);pole.castShadow=true;let arm=box(g,s*7.58,5.15,-31,.72,.08,.08,M.metal);let lamp=sphere(g,s*7.25,5.03,-31,.19,material(0xffd995,.2,.1));const glow=new THREE.PointLight(0xffc77b,0,19,2);glow.position.set(s*7.25,4.85,-31);g.add(glow);graphics.createVolumetricBeam(g,s*7.25,4.85,-31);streetLights.push({glow,lamp});}batchStaticSegment(g);return g;}
let segments=[];for(let i=0;i<6;i++)segments.push(streetSegment(-42*i,i));
const crowdAnimations=['idle','idle_breathe','idle_look_around','walk','phone_text','talk','wave'];
function populateCrowd(){const keys=['arjun','meera','kabir','goon-1','goon-2','goon-3'],cloth=[0x9a653d,0x527a73,0x9b5141,0x416849,0x9a7a45,0x665b83];segments.forEach((segment,segmentIndex)=>{for(const side of [-1,1]){const crowdIndex=segmentIndex*2+(side===1?1:0),ambientAnimation=crowdAnimations[crowdIndex%crowdAnimations.length];const instance=person(segment,cloth[crowdIndex%6],.91,keys[crowdIndex%6],{outfit:crowdIndex%6===1||crowdIndex%6===2});instance.position.set(side*(8.05+(crowdIndex%2)*.22),0,-8-(crowdIndex%3)*1.15);instance.userData={...instance.userData,decor:true,phase:crowdIndex,ambientAnimation};setModelAnimation(instance,ambientAnimation);}});}
function createHeroShadowAura(root){
 const aura=new THREE.Group();
 const material=new THREE.MeshBasicMaterial({color:0x9b72ff,transparent:true,opacity:.78,depthWrite:false,side:THREE.DoubleSide});
 const floorRing=new THREE.Mesh(new THREE.TorusGeometry(.86,.055,7,40),material.clone());floorRing.rotation.x=Math.PI/2;floorRing.position.y=.08;aura.add(floorRing);
 const orbitRing=new THREE.Mesh(new THREE.TorusGeometry(.62,.035,7,36),material.clone());orbitRing.position.y=.92;orbitRing.rotation.x=Math.PI/2.8;aura.add(orbitRing);
 const upperRing=new THREE.Mesh(new THREE.TorusGeometry(.44,.025,6,32),material.clone());upperRing.position.y=1.55;upperRing.rotation.y=Math.PI/2;aura.add(upperRing);
 aura.visible=false;root.add(aura);return aura;
}
function heroModel(kind){
 const profile=PLAYER_PROFILES[kind]||PLAYER_PROFILES.rush;
 const root=new THREE.Group();
 root.position.set(0,0,4.2);
 scene.add(root);
 const torso=new THREE.Group();
 torso.position.y=0;
 root.add(torso);
 const imported=makeModelInstance(profile.modelKey,torso,1);
 if(!imported){
  scene.remove(root);
  throw new Error('[Lucknow Run] Required Arjun rigged character is unavailable; cartoon placeholder fallback is disabled.');
 }
 imported.rotation.y=Math.PI;
 const aura=new THREE.PointLight(0xffbb55,0,5);
 root.add(aura);
 const shadowAura=createHeroShadowAura(root);
 return {root,torso,arms:[],legs:[],aura,shadowAura,model:imported,profile};
}
function auto(parent,x,z,type){const imported=makeModelInstance(type==='car'?'car':'auto',parent,1);if(imported){imported.position.set(x,0,z);return imported;}let g=new THREE.Group();g.position.set(x,0,z);parent.add(g);let body=type==='erickshaw'?M.rick:M.auto;box(g,0,.65,0,1.35,.72,2,body);box(g,0,1.1,-.22,1.1,.55,1,M.black);for(let s of [-1,1])for(let q of [-.65,.65]){let w=cyl(g,s*.56,.3,q,.25,.25,.15,M.rubber);w.rotation.z=Math.PI/2;}for(let s of [-1,1])sphere(g,s*.42,.85,-1.02,.105,headlightMaterial);return g;}
function cow(parent){const imported=makeModelInstance('cow',parent,1);if(imported)return imported;let g=new THREE.Group();parent.add(g);box(g,0,.8,0,.72,.72,1.28,M.cream);sphere(g,0,.92,-.68,.29,M.cream);for(let s of [-1,1]){cyl(g,s*.2,.34,-.34,.07,.08,.6,M.cream);cyl(g,s*.2,.34,.36,.07,.08,.6,M.cream);sphere(g,s*.11,1.12,-.83,.08,M.red);}return g;}
function obstacle(type,lane,z){let g=new THREE.Group();g.position.set(lanePosition(lane),0,z);scene.add(g);let trafficSide=null;if(['auto','erickshaw','car','bus','tanga'].includes(type)){auto(g,0,0,type);const oncoming=lane===laneCount()-1;trafficSide=oncoming?'oncoming-right':'same-direction-left';g.rotation.y=oncoming?Math.PI:0;}else if(type==='cow')cow(g);else if(type==='cycle'){for(let wz of [-.65,.65]){const wheel=new THREE.Mesh(new THREE.TorusGeometry(.34,.045,7,18),M.rubber);wheel.position.set(0,.42,wz);wheel.rotation.y=Math.PI/2;g.add(wheel);}box(g,0,.68,0,.08,.08,1.15,M.red);box(g,0,.94,-.12,.12,.5,.12,M.metal);const rider=person(g,0x47736b,.55);rider.position.y=.48;}else if(type==='cart'||type==='trolley'){box(g,0,.74,0,1.25,.55,1,M.wood);box(g,0,1.15,0,1.4,.12,1.2,M.red);for(let side of [-1,1]){let w=cyl(g,side*.58,.3,.32,.19,.19,.14,M.rubber);w.rotation.z=Math.PI/2;}}else if(type==='pit'||type==='drain'){let h=new THREE.Mesh(new THREE.CircleGeometry(.78,20),material(0x101614));h.rotation.x=-Math.PI/2;h.position.y=.025;g.add(h);}else if(type==='branch'){box(g,0,2.1,0,1.8,.38,.34,M.green);box(g,0,2.1,.2,1.3,.09,.04,M.yellow);}else if(type==='banner'||type==='bamboo'||type==='half-shutter'){const y=type==='half-shutter'?1.55:type==='banner'?2.05:1.95;box(g,0,y,0,1.9,.24,.2,type==='banner'?M.red:M.wood);for(let side of [-1,1])cyl(g,side*.86,1.2,0,.055,.055,2.4,M.wood);if(type==='banner')box(g,0,y,.12,1.5,.08,.04,M.yellow);}else{box(g,0,.56,0,1.6,1.08,.35,M.red);for(let side of [-1,0,1])box(g,side*.5,.56,.19,.12,.85,.04,M.yellow);}const jumpTypes=['pit','drain','barrier','barricade','cart','trolley'];const slideTypes=['branch','banner','bamboo','half-shutter'];g.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(g);const size=bounds.getSize(new THREE.Vector3());g.userData={z,lane,type,passed:false,trafficSide,kind:jumpTypes.includes(type)?'jump':slideTypes.includes(type)?'slide':'dodge',hitbox:getObstacleCollisionBounds(size,bounds.min.y)};obstacles.push(g);}
const coinPool=createObjectPool(()=>{const group=new THREE.Group();const ring=new THREE.Mesh(new THREE.TorusGeometry(.24,.085,8,16),M.coin);ring.name='pooledCoinRing';ring.rotation.y=Math.PI/2;group.add(ring);return group;},group=>{group.position.set(0,1.1,0);group.rotation.set(0,0,0);},120,group=>group.traverse(node=>node.geometry?.dispose()));
function coin(lane,z,arcIndex=0,arcCount=1){let g=coinPool.acquire();const arc=arcCount>1?Math.sin((arcIndex/(arcCount-1))*Math.PI)*.78:0;const baseY=1.1+arc;g.position.set(lanePosition(lane),baseY,z);scene.add(g);g.userData={z,lane,phase:Math.random()*6,baseY};coins.push(g);}
function pickup(lane,z,type){let g=new THREE.Group();g.position.set(lanePosition(lane),1.25,z);scene.add(g);sphere(g,0,0,0,.38,material(type==='shield'?0x57c3ed:type==='magnet'?0xb47ce7:0xffad45,.3,.3));g.userData={z,lane,type};pickups.push(g);}
let hero=null,foes=[],bike=null,boss=null,obstacles=[],coins=[],pickups=[],rain=null,rainSplashes=[],rainSplashTimer=0,landmarks=[],bossDrums=[],bossWarnings=[],fxParticles=[];
const enemyWorldPosition=new THREE.Vector3();
const playerWorldPosition=new THREE.Vector3();
// The GLB AnimationMixer targets the model child, not this outer scene root.
// Keep chase yaw here so walk clips cannot overwrite world-space steering.
function facePlayer(root,dt,turnSpeed=12){
 if(!root||!hero?.root)return;
 root.getWorldPosition(enemyWorldPosition);
 hero.root.getWorldPosition(playerWorldPosition);
 const desiredYaw=getFacingYaw(enemyWorldPosition.x,enemyWorldPosition.z,playerWorldPosition.x,playerWorldPosition.z);
 if(desiredYaw===null)return;
 root.rotation.y=smoothYaw(root.rotation.y,desiredYaw,dt,turnSpeed);
}
function makeBikeChaser(){const root=new THREE.Group();scene.add(root);const wheelMat=M.rubber;for(let z of [-.72,.72]){let w=cyl(root,0,.34,z,.33,.33,.15,wheelMat,16);w.rotation.z=Math.PI/2;sphere(root,0,.34,z,.12,M.metal);}box(root,0,.72,0,.42,.28,1.25,M.black);box(root,0,1.02,-.1,.55,.28,.5,M.red);const rider=makeModelInstance('bike-rider',root,.78)||person(root,0x353b38,.78,'bike-rider');rider.position.y=.32;setModelAnimation(rider,'ride');return {root,rider};}
function setCharacters(){if(hero){hero.shadowAura?.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});if(hero.model)disposeModelInstance(hero.model);scene.remove(hero.root);}foes.forEach(x=>{disposeModelInstance(x.root);scene.remove(x.root);});if(bike){disposeModelInstance(bike.root);if(bike.rider)disposeModelInstance(bike.rider);scene.remove(bike.root);}if(boss){disposeModelInstance(boss.root);scene.remove(boss.root);}hero=heroModel(selected);foes=GOON_PROFILES.map((profile,index)=>({root:person(scene,profile.cloth,profile.scale,profile.modelKey,{tint:profile.tint}),kind:profile.id,name:profile.name,lastTurnLane:index,turnTimer:0,turnDirection:0}));bike=makeBikeChaser();bike.root.position.set(0,0,150);bike.root.visible=false;boss={root:person(scene,BOSS_PROFILE.cloth,BOSS_PROFILE.scale,BOSS_PROFILE.modelKey,{tint:BOSS_PROFILE.tint}),name:BOSS_PROFILE.name};const [bossScaleX,bossScaleY,bossScaleZ]=BOSS_PROFILE.bodyScale||[1,1,1];boss.root.scale.set(BOSS_PROFILE.scale*bossScaleX,BOSS_PROFILE.scale*bossScaleY,BOSS_PROFILE.scale*bossScaleZ);boss.root.rotation.y=-Math.PI/2;boss.root.position.set(0,0,150);boss.root.visible=false;setModelAnimation(boss.root,'idle');foes.forEach((e,i)=>{e.root.position.set([-2.35,0,2.35][i],0,28+i*3.2);e.root.rotation.y=Math.PI/2;e.root.visible=false;setModelAnimation(e.root,'run');});}
function landmark(name){
 let g=new THREE.Group();scene.add(g);
 if(name==='चारबाग़'){
  g.position.set(-14.8,0,-92);box(g,0,2.45,0,10,4.9,3,M.cream);box(g,0,5.02,0,10.5,.3,3.3,M.brick);
  for(let x=-3.4;x<=3.4;x+=1.7)box(g,x,2,1.58,.92,2.65,.12,M.green);box(g,0,4.3,1.62,5.8,.3,.12,M.yellow);auto(g,7.2,1.2,'erickshaw');auto(g,7.3,-3,'auto');
 }else if(name==='अमीनाबाद'||name==='चौक'){
  g.position.set(14.9,0,-92);for(let i=-1;i<=1;i++){let x=i*3.4;box(g,x,2.6,0,3.05,5.2,3.8,M.cream);box(g,x,5.3,0,3.2,.28,4,M.brick);box(g,x,1.45,1.95,2.25,2.65,.12,M.green);box(g,x,3.35,2.04,2.8,.42,.15,M.red);}
  for(let x=-3.2;x<=3.2;x+=3.2){box(g,x,1.3,5.2,2.1,.14,1.4,M.wood);box(g,x,2.2,5.2,2.25,.16,1.5,M.yellow);box(g,x,1.85,4.75,1.8,.65,.08,M.red);}
 }else if(name==='हज़रतगंज'){
  g.position.set(-15.2,0,-92);for(let i=-1;i<=1;i++){let x=i*3.5;box(g,x,3.1,0,3.1,6.2,4,material(0xf0e9d9));box(g,x,6.3,0,3.25,.3,4.2,M.cream);for(let y=1.6;y<5;y+=1.65)box(g,x,y,2.05,2.2,1.15,.12,M.water);}
  for(let x of [-5.8,5.8]){cyl(g,x,1.65,2.3,.075,.11,3.3,M.metal);sphere(g,x,3.35,2.3,.26,M.yellow);}
 }else if(name==='रूमी दरवाज़ा'){
  g.position.set(-15,0,-92);box(g,0,3,0,8,6,1,M.cream);box(g,0,1.65,.55,2.25,3.5,.16,M.green);box(g,0,6.1,0,9,.3,1.2,M.brick);for(let s of [-1,1]){cyl(g,s*3.25,6.5,0,.35,.52,1,M.brick);sphere(g,s*3.25,7,0,.4,M.yellow);}
 }else if(name==='बड़ा इमामबाड़ा'){
  g.position.set(15.4,0,-92);box(g,0,2.2,0,11.5,4.4,4,M.cream);for(let s=-2;s<=2;s++)box(g,s*2.05,2,2.08,1,3.1,.16,M.green);for(let s of [-3.8,0,3.8]){cyl(g,s,5.25,0,1,.8,1.5,M.cream);sphere(g,s,6.05,0,.7,M.brick);}
 }else if(name==='गोमती नगर'){
  g.position.set(-17,0,-92);box(g,0,-.1,0,12,.16,16,M.water);for(let z=-6;z<=6;z+=3){box(g,6,.45,z,1.8,.16,.35,M.cream);cyl(g,5.3,.9,z,.07,.07,.9,M.metal);}box(g,5.5,.2,0,7,.24,2,M.cream);box(g,5.5,.5,-.8,7,.16,.16,M.brick);
 }else if(name==='गोमती नगर पुलिस स्टेशन'){
  g.position.set(14.8,0,-92);const facade=material(0xd7dfd7),blue=material(0x284e72),white=material(0xf0eadb);box(g,0,2.4,0,10,4.8,4,facade);box(g,0,4.95,0,10.4,.3,4.3,blue);box(g,0,2.15,2.08,3.2,3.9,.18,blue);box(g,0,3.7,2.2,2.6,.5,.08,white);for(let s of [-1,1]){box(g,s*3.5,2.5,2.08,1.25,2.1,.16,white);box(g,s*3.5,2.5,2.18,.95,1.8,.08,blue);}const beacon=new THREE.PointLight(0x4c9fff,2.2,18);beacon.position.set(0,5.8,1.2);g.add(beacon);sphere(g,0,5.1,1.8,.22,material(0x4c9fff,.2,.2));
 }else{g.position.set(15,0,-92);}
 return g;
}
let mode='normal',modeData=modes.normal,state='menu',lane=1,target=1,laneStartX=0,laneMoveT=.15,laneDirection=0,laneTurnT=0,laneTurnDirection=0,dist=0,score=0,runCoins=0,elapsed=0,last=0,spawn=1.2,enemyGap=10,hp=2,jumpT=0,landT=0,slideT=0,rushT=0,rushN=2,rushCD=0,shieldT=0,shieldCD=0,magnetT=0,magnetCD=0,weather=0,nextTurn=640,turnOpenAt=0,turn=false,turnsUsed=0,shortcutTaken=false,stumbles=0,shortcutUntil=0,doubleScoreT=0,checkpointReached=false,landmarkIndex=-1,currentStars=0,missions=[{id:'coins',name:'25 coins',goal:25,progress:0,reward:45},{id:'distance',name:'1000 m',goal:1000,progress:0,reward:55},{id:'dodge',name:'10 saves',goal:10,progress:0,reward:40},{id:'coins200',name:'200 coins jodo',goal:200,progress:0,reward:120}],ac=null;
let qaDisableRandomSpawns=false;
let animationSpeedFactor=1;
let hitWindow=0,stumbleT=0,recoveryT=0,caught=false,resultWon=false,rushFactor=2,bossStarted=false,bossThrowTimer=0,bossActionT=0,bossPasses=0,bossRestT=0,bossDefeated=false,bikeWarningT=0,bikeAttackActive=false,bikeLane=1,bikeNextAt=340,runTime=0,reviveUsed=false,reviveOffered=false;
let shadowPowerState=createShadowPowerState(),shadowDecoyLane=null,shadowDecoyFx=null;
function routeDistance(){return levelStartDistance(levelStartIndex)+dist;}
function laneCount(){return dist<shortcutUntil?2:3;}
function lanePosition(i){const lanes=dist<shortcutUntil?[-1.05,1.05]:[-2.35,0,2.35];const position=Math.max(0,Math.min(lanes.length-1,Number(i)||0));const lower=Math.floor(position),upper=Math.min(lanes.length-1,lower+1);return lanes[lower]+(lanes[upper]-lanes[lower])*(position-lower);}
function scoreNow(){return (Math.floor(dist)+runCoins*10)*(doubleScoreT>0?2:1);}
function beep(kind){audio.playSfx(kind);if(['crash','coin','jump','slide','victory','power'].includes(kind))audio.speak(kind==='power'?'power':kind);}
function showStoryCutscene(data={}){cinematicStage?.setScene(data.scene||'station');const playback=showCutscene(data);cinematicStage?.resize();return playback;}
function disposeSceneModels(object){if(!object?.traverse)return;object.traverse(node=>{if(node.userData?.modelMixer)disposeModelInstance(node);});}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),1100);}
function renderMenu(){ $('best').textContent=save.best||0;$('wallet').textContent=(save.wallet||0)+' 🪙';$('shieldCost').textContent=save.unlocked.includes('shield')?'UNLOCKED':'1500 🪙';$('magnetCost').textContent=save.unlocked.includes('magnet')?'UNLOCKED':'3000 🪙';$('endlessBtn')?.classList.toggle('hidden',!save.endlessUnlocked);document.querySelectorAll('.char').forEach(b=>{let k=b.dataset.char;b.classList.toggle('selected',k===selected);});document.querySelectorAll('.upgrade').forEach(b=>{const level=Number(b.dataset.upgrade);b.disabled=(Number(save.powerUpgrade)||0)>=level;b.classList.toggle('selected',(Number(save.powerUpgrade)||0)>=level);});$('powerUpgradeState')&&($('powerUpgradeState').textContent='Power Upgrade '+(Number(save.powerUpgrade)||0)+'/3');}
function selectChar(k){if(save.unlocked.includes(k)){selected=k;save.selected=k;persist();if(hero)setCharacters();renderMenu();return;}let cost=k==='shield'?1500:3000;if(save.wallet>=cost){save.wallet-=cost;save.unlocked.push(k);selected=k;save.selected=k;persist();if(hero)setCharacters();renderMenu();toast('नया कैरेक्टर खुल गया!');}else toast('और '+(cost-save.wallet)+' coins चाहिए');}
function buyPowerUpgrade(level){const current=Number(save.powerUpgrade)||0,costs=[500,1000,2000];if(level!==current+1||level<1||level>3){toast('पहले पिछला upgrade खरीदो।');return;}const cost=costs[level-1];if((save.wallet||0)<cost){toast('इस upgrade के लिए '+cost+' coins चाहिए।');return;}save.wallet-=cost;save.powerUpgrade=level;persist();renderMenu();toast('Power Upgrade '+level+' चालू!');}
function hud(){ $('score').textContent=Math.floor(score);$('dist').textContent=Math.floor(dist)+' m';$('coins').textContent=runCoins;$('rushStatus').textContent=rushT>0?'DASH '+rushT.toFixed(1)+'s':rushCD>0?'RECHARGE '+Math.ceil(rushCD)+'s':rushN+'/2 CHARGE';$('shieldStatus').textContent=shieldT>0?'ON '+Math.ceil(shieldT)+'s':shieldCD>0?'RECHARGE '+Math.ceil(shieldCD)+'s':'READY';$('magnetStatus').textContent=magnetT>0?'ON '+Math.ceil(magnetT)+'s':magnetCD>0?'RECHARGE '+Math.ceil(magnetCD)+'s':'READY';$('rushBtn').disabled=rushN<=0||rushT>0||rushCD>0;$('shieldBtn').disabled=shieldCD>0||shieldT>0;$('magnetBtn').disabled=magnetCD>0||magnetT>0;$('rushBtn').classList.toggle('active',rushT>0);$('shieldBtn').classList.toggle('active',shieldT>0);$('magnetBtn').classList.toggle('active',magnetT>0);
 for(const id of Object.keys(SHADOW_POWER_DEFINITIONS)){const status=getShadowPowerStatus(shadowPowerState,id);const button=$(id+'Btn'),label=$(id+'Status');if(label)label.textContent=status.label;if(button){button.disabled=state!=='play'||!status.ready;button.classList.toggle('active',status.active);}}
}
function clearRun(){[...obstacles,...pickups,...landmarks,...bossDrums].forEach(x=>{disposeSceneModels(x);scene.remove(x);});coins.forEach(c=>coinPool.release(c));bossWarnings.forEach(x=>{scene.remove(x.mesh);x.mesh.geometry.dispose();x.mesh.material.dispose();});fxParticles.forEach(x=>{scene.remove(x.points);x.points.geometry.dispose();x.points.material.dispose();});obstacles=[];coins=[];pickups=[];landmarks=[];bossDrums=[];bossWarnings=[];fxParticles=[];bossPasses=0;bossDefeated=false;segments.forEach((s,i)=>s.position.z=-42*i);if(bike){bike.root.visible=false;bike.root.position.z=150;}if(boss){boss.root.visible=false;boss.root.position.z=150;}}
async function start(useEndless=false){
 endlessMode=!!useEndless&&!!save.endlessUnlocked;
 if(!loadingReady)return;
 input.clear();
 state='intro';setGameState('intro');$('menu').classList.add('hidden');audio.unlock();audio.pause();
 $('over').classList.add('hidden');$('pause').classList.add('hidden');$('mapOverlay').classList.add('hidden');$('reviveOverlay').classList.add('hidden');
 if(!save.tutorialSeen){await showStoryCutscene(getTutorial());save.tutorialSeen=true;persist();}
 if(endlessMode)await showStoryCutscene({title:'ENDLESS MODE',subtitle:'बिना सीमा की दौड़',text:'कहानी पूरी हो चुकी है। अब अपनी best distance और score बनाओ।',hint:'किसी भी समय pause कर सकते हो।'});
 else await showStoryCutscene(getLevelIntro(save.level||1));
 if(state!=='intro')return;
 audio.resume();audio.speak('start');audio.setTheme('adventure');audio.setArea('street');audio.setRain(false);
 shadowPowerState=createShadowPowerState();shadowDecoyLane=null;disposeShadowDecoy();
 modeData=modes[mode];
 levelStartIndex=endlessMode?LEVEL_COUNT-1:Math.max(0,Math.min(LEVEL_COUNT-1,Math.max(1,Number(save.level)||1)-1));
 state='play';setGameState('running');dist=score=runCoins=0;runTime=0;lane=target=1;laneStartX=0;laneMoveT=.15;laneDirection=0;laneTurnT=0;laneTurnDirection=0;
 hp=modeData.hp;enemyGap=10;jumpT=slideT=rushT=shieldT=magnetT=stumbleT=recoveryT=hitWindow=0;rushN=2;rushCD=shieldCD=magnetCD=0;rushFactor=2;
 caught=false;reviveUsed=false;reviveOffered=false;bossStarted=false;bossThrowTimer=0;bossActionT=0;bossPasses=0;bossRestT=0;
 bikeWarningT=0;bikeAttackActive=false;bikeLane=1;bikeNextAt=340;spawn=1.1;
 nextTurn=endlessMode?280:Math.max(220,levelLength(levelStartIndex)*.28);turnOpenAt=nextTurn-18;turnsUsed=0;turn=false;
 shortcutTaken=false;stumbles=0;shortcutUntil=0;doubleScoreT=0;checkpointReached=false;currentStars=0;
 weather=levelStartIndex;landmarkIndex=levels[levelStartIndex].from;missions.forEach(m=>m.progress=0);
 clearRun();setCharacters();
 if(levelStartDistance(levelStartIndex)>=4100){checkpointReached=true;enemyGap=23;foes.forEach(e=>{e.root.visible=false;});}
 $('district').textContent=places[levels[levelStartIndex].from][1];
 spawnLandmark(levels[levelStartIndex].from);
 if(levelStartIndex===LEVEL_COUNT-1&&!endlessMode)spawnLandmark(7);
 setWeather();updateMap();toast('भागो! पेन ड्राइव पुलिस स्टेशन पहुँचानी है!');hud();
}
async function finish(win){
 if(state!=='play')return;
 input.clear();
 const finalArea=!endlessMode&&levelStartIndex===LEVEL_COUNT-1;
 if(!win&&!reviveOffered&&!reviveUsed&&((save.wallet||0)+runCoins)>=100){reviveOffered=true;state='revive';setGameState('revive');audio.pause();$('reviveOverlay').classList.remove('hidden');return;}
 if(win){
  state='result';setGameState('result');audio.pause();score=scoreNow();
  if(!endlessMode){
   currentStars=Math.min(3,1+(stumbles===0?1:0)+(shortcutTaken?1:0));
   save.levelStars=Array.isArray(save.levelStars)?save.levelStars:[];
   save.levelStars[levelStartIndex]=Math.max(save.levelStars[levelStartIndex]||0,currentStars);
   if(currentStars===3){save.wallet=(save.wallet||0)+100;toast('3 STAR! +100 🪙');}
  }
  if(finalArea){await showStoryCutscene(getEndingCutscene());save.campaignsCompleted=(save.campaignsCompleted||0)+1;save.endlessUnlocked=true;save.level=1;}
  else if(!endlessMode){
   const nextArea=levels[levelStartIndex+1]?.name||'गोमती नगर पुलिस स्टेशन';
   await showStoryCutscene({title:'इलाका पूरा हुआ',subtitle:nextArea,text:'तुमने '+levels[levelStartIndex].name+' पार कर लिया है। अब '+nextArea+' की ओर बढ़ो।',hint:'अगला Level अनलॉक हो गया।'});
   save.level=Math.min(LEVEL_COUNT,(save.level||1)+1);
  }
  toast(finalArea?'पूरा अभियान समाप्त!':'अगला Level '+save.level+' खुल गया!');
 }
 resultWon=!!win;state='over';setGameState(win?'next-level':'result');audio.setTheme(win?'victory':'chase');
 save.best=Math.max(save.best,Math.floor(score));save.wallet=(save.wallet||0)+runCoins;persist();renderMenu();
 $('endTitle').textContent=win?(finalArea?'मिशन पूरा!':'बच गए!'):caught?'पकड़े गए!':'गोण्डे पास आ गए!';
 $('endText').textContent=(win?(finalArea?'पेन ड्राइव सुरक्षित। भूरा भाई पुलिस की गिरफ्त में है।':endlessMode?'Endless run पूरा!':'इस इलाके का रास्ता साफ़ हुआ। अगला इलाका खुल गया है.'):caught?'पाँच सेकंड में दूसरी टक्कर हुई — गोण्डों ने पकड़ लिया।':'अगली बार traffic और गलियों से बचकर निकलो।')+(win&&!endlessMode?' · '+currentStars+'★':'');
 $('finalScore').textContent=Math.floor(score);$('finalCoins').textContent=runCoins;$('finalDist').textContent=Math.floor(dist)+' m';$('finalBest').textContent=save.best;
 $('over').classList.remove('hidden');beep(win?'victory':'crash');if(win&&finalArea)beep('police');
}
function crash(source='traffic'){if(shieldT>0){shieldT=0;toast('SHIELD ने टक्कर रोक दी!');beep('power');hud();return;}if(hitWindow>0){caught=true;toast('पकड़े गए! गोण्डों ने घेर लिया!');finish(false);return;}hitWindow=5;stumbles++;spawnBurst(hero?.root.position.x||0,.18,4.2,weather===5?0x66cfe6:0xc58c4f,22);stumbleT=1.05;setGameState('crash');hp=Math.max(1,hp-1);enemyGap=Math.max(2.1,enemyGap-6.2);$('danger').classList.remove('show');void $('danger').offsetWidth;$('danger').classList.add('show');beep('crash');toast(source==='bike'?'बाइक से टक्कर! लड़खड़ाए — पीछे देखो!':'टक्कर! लड़खड़ाए — पीछे देखो!');hud();}
function move(d){if(state!=='play'||stumbleT>0)return false;if(turn){if(dist>=turnOpenAt){choose(d<0?'shortcut':'main');return true;}return false;}const next=Math.max(0,Math.min(laneCount()-1,target+d));if(next===target)return false;laneStartX=hero?.root.position.x??lanePosition(target);laneDirection=Math.sign(lanePosition(next)-laneStartX);laneTurnDirection=d<0?-1:1;laneTurnT=.72;laneMoveT=0;target=next;return true;}
function choose(which){turn=false;$('junction').classList.add('hidden');if(which==='shortcut'){const reduction=Math.round(levelLength(levelStartIndex)*.3);dist=Math.min(levelLength(levelStartIndex)-35,dist+reduction);shortcutUntil=dist+135;enemyGap=Math.max(0,enemyGap-4);shortcutTaken=true;toast('शॉर्टकट गली — 30% छोटा रास्ता, ज़्यादा रुकावट!');$('junction').dataset.route='shortcut';}else{$('junction').dataset.route='main';toast('मुख्य सड़क चुनी');}turnsUsed++;if(turnsUsed<2&&!endlessMode)nextTurn=Math.min(levelLength(levelStartIndex)-55,nextTurn+levelLength(levelStartIndex)*.42);else nextTurn=Infinity;turnOpenAt=nextTurn-18;updateMap();}
function jump(){if(state!=='play'||jumpT||slideT)return false;jumpT=.7;beep('jump');return true;}
function slide(){if(state!=='play'||slideT)return false;if(jumpT>0)jumpT=0;slideT=.7;beep('slide');return true;}
function rush(){if(state!=='play'||rushN<=0||rushT||rushCD>0)return false;rushN--;if(!rushN)rushCD=15;rushT=(selected==='rush'?1.5:1)+(Number(save.powerUpgrade)||0)*.1;rushFactor=2;enemyGap=Math.min(23,enemyGap+2.5);beep('rush');toast('RUSH DASH! 2x SPEED — रुकावट पार!');hud();return true;}
function shield(){if(state!=='play'||shieldCD||shieldT)return;shieldT=(selected==='shield'?8:5)+(Number(save.powerUpgrade)||0)*.5;shieldCD=20;beep('power');toast('SHIELD ON — टक्कर से सुरक्षा!');hud();}
function magnet(){if(state!=='play'||magnetCD||magnetT)return;magnetT=(selected==='magnet'?12:8)+(Number(save.powerUpgrade)||0)*.5;magnetCD=20;beep('power');toast('MAGNET ON — coins खिंचेंगे!');hud();}
function disposeShadowDecoy(){if(!shadowDecoyFx)return;shadowDecoyFx.traverse(node=>{node.geometry?.dispose();if(node.material){const materials=Array.isArray(node.material)?node.material:[node.material];materials.forEach(item=>item.dispose());}});scene.remove(shadowDecoyFx);shadowDecoyFx=null;}
function createShadowDecoy(laneIndex){disposeShadowDecoy();const group=new THREE.Group();const core=new THREE.Mesh(new THREE.SphereGeometry(.34,16,12),new THREE.MeshBasicMaterial({color:0xa77cff,transparent:true,opacity:.72}));core.position.y=1.08;group.add(core);const ring=new THREE.Mesh(new THREE.TorusGeometry(.62,.06,8,32),new THREE.MeshBasicMaterial({color:0xd0a8ff,transparent:true,opacity:.88}));ring.rotation.x=Math.PI/2;ring.position.y=.12;group.add(ring);const halo=new THREE.Mesh(new THREE.TorusGeometry(.4,.035,7,28),new THREE.MeshBasicMaterial({color:0x7253da,transparent:true,opacity:.8}));halo.position.y=1.08;halo.rotation.x=Math.PI/2.4;group.add(halo);group.position.set(lanePosition(laneIndex),0,2.15);scene.add(group);shadowDecoyFx=group;}
function clearBossHazards(){bossWarnings.splice(0).forEach(item=>{scene.remove(item.mesh);item.mesh.geometry?.dispose();item.mesh.material?.dispose();});bossDrums.splice(0).forEach(item=>{item.traverse?.(node=>{node.geometry?.dispose();if(node.material){const materials=Array.isArray(node.material)?node.material:[node.material];materials.forEach(material=>material.dispose());}});scene.remove(item);});}
function activateShadowPower(id){if(state!=='play')return false;const result=activateShadowPowerState(shadowPowerState,id);if(!result.activated){toast(result.reason==='cooldown'?'यह Shadow Power अभी recharge हो रही है।':'Shadow Power पहले से active है।');return false;}shadowPowerState=result.state;
 if(id==='shadowKing'){enemyGap=23;foes.forEach(foe=>foe.root.visible=false);clearBossHazards();beep('shadowKing');toast('SHADOW KING — chase freeze!');}
 else if(id==='shadowVeil'){enemyGap=Math.max(enemyGap,10);beep('shadowVeil');toast('SHADOW VEIL — गोण्डे तुम्हें पकड़ नहीं पाएँगे!');}
 else if(id==='phantomDecoy'){const lanes=Array.from({length:laneCount()},(_,index)=>index).filter(index=>index!==target);shadowDecoyLane=lanes[Math.floor(Math.random()*lanes.length)]??((target+1)%laneCount());createShadowDecoy(shadowDecoyLane);beep('phantomDecoy');toast('PHANTOM DECOY — छाया दूसरी lane में!');}
 else if(id==='darkPulse'){enemyGap=Math.min(23,enemyGap+8);clearBossHazards();spawnBurst(hero.root.position.x,.2,4.2,0x9b72ff,44);beep('darkPulse');toast('DARK PULSE — chase पीछे धकेली!');}
 hud();return true;}
function updateShadowEffects(dt){const activeId=['shadowKing','shadowVeil','phantomDecoy','darkPulse'].find(id=>getShadowPowerStatus(shadowPowerState,id).active);const aura=hero?.shadowAura;if(aura){aura.visible=!!activeId;if(activeId){const colors={shadowKing:0xe0b5ff,shadowVeil:0x72d8ff,phantomDecoy:0xa77cff,darkPulse:0x9873ff};aura.children.forEach((ring,index)=>{ring.material.color.setHex(colors[activeId]);ring.material.opacity=index===0 ? .8 : .62;ring.rotation.y+=dt*(index%2?1.8:-1.2);ring.rotation.z+=dt*(index%2?-.7:.45);});aura.scale.setScalar(1+Math.sin(elapsed*7)*.055);}}if(shadowDecoyFx){shadowDecoyFx.position.x=lanePosition(Math.min(laneCount()-1,shadowDecoyLane??0));shadowDecoyFx.position.y=.06+Math.sin(elapsed*5)*.12;shadowDecoyFx.rotation.y+=dt*1.8;shadowDecoyFx.children[1].rotation.z+=dt*1.6;}}
function spawnRow(){const count=laneCount(),safe=Math.floor(Math.random()*count),alley=count===2;const types=alley?['cart','trolley','cow','pit','drain','branch','barrier','erickshaw','banner','bamboo','half-shutter']:['auto','erickshaw','car','bus','tanga','cycle','cart','cow','pit','drain','branch','barrier','barricade','banner','bamboo','half-shutter'];for(let i=0;i<count;i++)if(i!==safe){const type=types[Math.floor(Math.random()*types.length)];obstacle(type,i,-88-Math.random()*4);}if(alley&&Math.random()<.78){const extra=1-safe;obstacle(['cart','barrier','branch','pit','banner','bamboo','drain','half-shutter'][Math.floor(Math.random()*8)],extra,-116-Math.random()*5);}for(let i=0;i<6;i++)coin(safe,-90-i*2,i,6);if(Math.random()<.42)pickup(safe,-108,['shield','magnet','rush','score'][Math.floor(Math.random()*4)]);}
function throwDrum(lane,z=-88){let g=new THREE.Group();g.position.set(lanePosition(lane),0,z);scene.add(g);cyl(g,0,.52,0,.46,.46,1.04,material(0x75452d));for(let y of [.12,.92]){let ring=new THREE.Mesh(new THREE.TorusGeometry(.43,.045,8,18),M.metal);ring.rotation.x=Math.PI/2;ring.position.y=y;g.add(ring);}g.userData={lane,z,passed:false};bossDrums.push(g);}
function warnDrum(lane){const shadow=new THREE.Mesh(new THREE.CircleGeometry(.85,24),new THREE.MeshBasicMaterial({color:0x080b0b,transparent:true,opacity:.62,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.15,.7,1);shadow.position.set(lanePosition(lane),.035,-88);scene.add(shadow);bossWarnings.push({mesh:shadow,lane,z:-88,timer:1.15});}
function drawRouteMap(targetCanvas){
 const c=targetCanvas.getContext('2d'),w=targetCanvas.width,h=targetCanvas.height,full=w>600,p=full?72:28;
 c.clearRect(0,0,w,h);c.fillStyle='#0d241e';c.fillRect(0,0,w,h);
 const minLon=80.900,maxLon=81.005,minLat=26.826,maxLat=26.874;
 const project=pt=>({x:p+(pt[3]-minLon)/(maxLon-minLon)*(w-2*p),y:h-p-(pt[2]-minLat)/(maxLat-minLat)*(h-2*p)});
 c.beginPath();c.moveTo(w*.84,h*.08);c.bezierCurveTo(w*.72,h*.29,w*.91,h*.52,w*.73,h*.91);c.strokeStyle='#267c91';c.globalAlpha=.35;c.lineWidth=full?54:22;c.stroke();c.globalAlpha=1;
 const coords=places.map(project);
 c.beginPath();coords.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));c.lineWidth=full?14:6;c.strokeStyle='#536c60';c.stroke();
 c.beginPath();coords.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));c.lineWidth=full?6:3;c.strokeStyle='#d8c79b';c.setLineDash(full?[12,9]:[6,4]);c.stroke();c.setLineDash([]);
 const pointAtDistance=meters=>{const d=Math.max(0,Math.min(ROUTE_TOTAL_METRES,meters));let i=0;while(i<places.length-2&&d>places[i+1][4])i++;const a=places[i],b=places[i+1],span=Math.max(1,b[4]-a[4]),t=Math.max(0,Math.min(1,(d-a[4])/span));return project(['p','',a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t]);};
 const worldDistance=routeDistance(),current=pointAtDistance(worldDistance);
 c.beginPath();c.moveTo(coords[0].x,coords[0].y);
 for(let i=1;i<places.length;i++){if(places[i][4]<=worldDistance)c.lineTo(coords[i].x,coords[i].y);else{c.lineTo(current.x,current.y);break;}}
 c.strokeStyle='#64e7bd';c.lineWidth=full?9:4;c.shadowColor='#64e7bd';c.shadowBlur=full?18:8;c.stroke();c.shadowBlur=0;
 let routeIndex=0;while(routeIndex<places.length-2&&worldDistance>places[routeIndex+1][4])routeIndex++;
 const routeA=coords[routeIndex],routeB=coords[routeIndex+1],sx=(routeA.x+routeB.x)/2,sy=(routeA.y+routeB.y)/2;
 c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(sx+(full?38:12),sy-(full?50:16),sx+(full?75:24),sy);
 c.strokeStyle=dist<shortcutUntil?'#54cfff':'#398aa1';c.lineWidth=full?7:3;c.setLineDash([full?10:5,full?8:4]);c.shadowColor='#54cfff';c.shadowBlur=dist<shortcutUntil?18:0;c.stroke();c.shadowBlur=0;c.setLineDash([]);
 const labels=['चारबाग़','अमीनाबाद','चौक','बड़ा इमामबाड़ा','रूमी दरवाज़ा','हज़रतगंज','गोमती नगर','पुलिस स्टेशन'];
 coords.forEach((q,i)=>{c.beginPath();c.arc(q.x,q.y,i===5||i===7?(full?11:6):(full?8:4),0,Math.PI*2);c.fillStyle=i===5||i===7?'#ffd477':'#e5d4a7';c.fill();c.font=full?'bold 20px system-ui':'bold 17px system-ui';c.textAlign=q.x>w*.68?'right':'left';c.fillStyle='#fff0d0';c.fillText(labels[i],q.x+(q.x>w*.68?-14:14),q.y+(i%2?18:-12));});
 c.font=full?'bold 16px system-ui':'bold 10px system-ui';c.fillStyle='#ffd477';c.fillText('पुलिस चौकी',coords[5].x+12,coords[5].y+(full?34:20));
 c.beginPath();c.arc(current.x,current.y,full?12:6,0,Math.PI*2);c.fillStyle='#63f4c2';c.shadowColor='#63f4c2';c.shadowBlur=full?20:10;c.fill();c.shadowBlur=0;
 for(let n=0;n<3;n++){const enemy=pointAtDistance(Math.max(0,worldDistance-(enemyGap+n*2.4)));c.beginPath();c.arc(enemy.x,enemy.y,full?10:5,0,Math.PI*2);c.fillStyle=Date.now()%440<220?'#ff3e3e':'#9e2525';c.shadowColor='#ff3030';c.shadowBlur=full?13:6;c.fill();c.shadowBlur=0;}
}
function updateMap(){drawRouteMap(map);if(!$('mapOverlay').classList.contains('hidden')&&activeMapLayer==='route')drawRouteMap(fullMap);}
function setMapLayer(layer){
 const validLayer=['route','satellite-v4','hybrid-v4'].includes(layer)?layer:'route';
 activeMapLayer=validLayer;
 const routeMode=validLayer==='route';
 const iframe=$('cityMapFrame'),setup=$('mapProviderSetup'),keyInput=$('mapTilerKey');
 const buttons=[['routeMapBtn','route'],['satelliteMapBtn','satellite-v4'],['hybridMapBtn','hybrid-v4']];
 buttons.forEach(([id,idLayer])=>$(id).classList.toggle('selected',idLayer===validLayer));
 setup.classList.add('hidden');
 iframe.classList.add('hidden');
 if(routeMode){
  iframe.removeAttribute('src');
  fullMap.classList.remove('hidden');
  $('routeMapLegend').classList.remove('hidden');
  $('mapFootnote').classList.remove('hidden');
  drawRouteMap(fullMap);
  return true;
 }
 const key=getStoredMapTilerKey();
 if(!key){
  fullMap.classList.remove('hidden');
  $('routeMapLegend').classList.remove('hidden');
  $('mapFootnote').classList.remove('hidden');
  keyInput.value='';
  $('mapProviderMessage').textContent='Satellite layer ke liye restricted MapTiler public key chahiye. Key add hone tak game route map neeche dikhega.';
  setup.classList.remove('hidden');
  drawRouteMap(fullMap);
  return false;
 }
 try{
  iframe.src=createMapTilerEmbedUrl({key,style:validLayer});
  fullMap.classList.add('hidden');
  $('routeMapLegend').classList.add('hidden');
  $('mapFootnote').classList.add('hidden');
  setup.classList.add('hidden');
  iframe.classList.remove('hidden');
  return true;
 }catch(error){
  $('mapProviderMessage').textContent=error.message||'Satellite map load nahi hua.';
  setup.classList.remove('hidden');
  fullMap.classList.remove('hidden');
  $('routeMapLegend').classList.remove('hidden');
  $('mapFootnote').classList.remove('hidden');
  return false;
 }
}
function openMap(){mapReturnState=state;if(state==='play'){audio.pause();state='paused';setGameState('pause');$('pause').classList.remove('hidden');}document.documentElement.classList.add('map-mode');document.body.classList.add('map-mode');$('stage').classList.add('map-mode');$('mapOverlay').classList.remove('hidden');setMapLayer('route');}
function closeMap(){$('mapOverlay').classList.add('hidden');$('cityMapFrame').removeAttribute('src');document.documentElement.classList.remove('map-mode');document.body.classList.remove('map-mode');$('stage').classList.remove('map-mode');if(mapReturnState==='play'){state='paused';$('pause').classList.remove('hidden');}else{state=mapReturnState;}}
function ensureRain(){if(!rain){const count=graphicsQuality==='high'?720:graphicsQuality==='low'?260:460,positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*18;positions[i*3+1]=Math.random()*12;positions[i*3+2]=-Math.random()*95;}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const rainMaterial=new THREE.ShaderMaterial({uniforms:{uColor:{value:new THREE.Color(0xb6dff2)},uOpacity:{value:.76}},vertexShader:`uniform float uOpacity;varying float vFade;void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mvPosition;gl_PointSize=clamp(3.6*(55.0/max(1.0,-mvPosition.z)),1.35,4.8);vFade=clamp(1.0-(-mvPosition.z/125.0),.22,1.0);}`,fragmentShader:`uniform vec3 uColor;uniform float uOpacity;varying float vFade;void main(){vec2 p=gl_PointCoord-vec2(.5);float streak=1.0-smoothstep(.035,.13,abs(p.x+p.y*.34));float ends=smoothstep(0.02,.18,gl_PointCoord.y)*(1.0-smoothstep(.78,.99,gl_PointCoord.y));float alpha=streak*ends*uOpacity*vFade;if(alpha<.025)discard;gl_FragColor=vec4(uColor,alpha);}`,transparent:true,depthWrite:false,toneMapped:false});rainMaterial.userData.rainStyle='screen-space-streaks';rain=new THREE.Points(geo,rainMaterial);scene.add(rain);const ringGeometry=new THREE.RingGeometry(.035,.12,12);for(let i=0;i<28;i++){const mesh=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({color:0x8bd4e6,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.visible=false;scene.add(mesh);rainSplashes.push({mesh,life:0});}}rain.visible=weather===5;}
function updateRain(dt){if(!rain?.visible){lightningFlash.intensity=0;rainSplashes.forEach(s=>{s.mesh.visible=false;s.life=0;});return;}const attr=rain.geometry.attributes.position;for(let i=0;i<attr.count;i++){let y=attr.getY(i)-25*dt,z=attr.getZ(i)+4.8*dt;if(y<0){y=10+Math.random()*3;z=-Math.random()*95;}attr.setY(i,y);attr.setZ(i,z);}attr.needsUpdate=true;rainSplashTimer-=dt;if(rainSplashTimer<=0){rainSplashTimer=.065;const splash=rainSplashes.find(item=>item.life<=0);if(splash){splash.life=.32;splash.mesh.visible=true;splash.mesh.position.set((Math.random()-.5)*10,.025,-3-Math.random()*30);splash.mesh.scale.setScalar(.55);splash.mesh.material.opacity=.62;}}for(const splash of rainSplashes){if(splash.life<=0)continue;splash.life-=dt;const progress=1-Math.max(0,splash.life)/.32;splash.mesh.scale.setScalar(.55+progress*1.15);splash.mesh.material.opacity=Math.max(0,splash.life/.32)*.62;if(splash.life<=0)splash.mesh.visible=false;}lightningTimer-=dt;if(lightningTimer<=0){lightningRemaining=.16;lightningTimer=7+Math.random()*9;}if(lightningRemaining>0){lightningRemaining-=dt;lightningFlash.intensity=lightningRemaining>0?2.8:0;}else lightningFlash.intensity=0;}
function spawnBurst(x,y,z,color=0xc58c4f,count=18){const geo=new THREE.BufferGeometry(),positions=new Float32Array(count*3),velocity=[];for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*.3;positions[i*3+1]=0;positions[i*3+2]=(Math.random()-.5)*.3;velocity.push([(Math.random()-.5)*3,Math.random()*3+1,(Math.random()-.5)*2]);}geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const points=new THREE.Points(geo,new THREE.PointsMaterial({color,size:.11,transparent:true,opacity:.85,depthWrite:false}));points.position.set(x,y,z);scene.add(points);fxParticles.push({points,velocity,life:.65});}
function updateFx(dt){for(let i=fxParticles.length-1;i>=0;i--){const fx=fxParticles[i];fx.life-=dt;const attr=fx.points.geometry.attributes.position;for(let n=0;n<fx.velocity.length;n++){const v=fx.velocity[n];attr.setXYZ(n,attr.getX(n)+v[0]*dt,attr.getY(n)+v[1]*dt,attr.getZ(n)+v[2]*dt);v[1]-=6*dt;}attr.needsUpdate=true;fx.points.material.opacity=Math.max(0,fx.life/.65);if(fx.life<=0){scene.remove(fx.points);fx.points.geometry.dispose();fx.points.material.dispose();fxParticles.splice(i,1);}}}
function setWeather(){
 applyRoadMaterialQuality();
 const w=Math.max(0,Math.min(5,weather));
 scene.fog.near=graphicsQuality==='low'?105:115;
 scene.fog.far=graphicsQuality==='low'?165:180;
 const palettes=[0x91b6a0,0x9ab59b,0xb0ac92,0x805b55,0x182b38,0x203748];
 scene.background.set(palettes[w]);
 scene.fog.color.set(palettes[w]);
 graphics.setWeather(w);
 if(w<=2){
  sun.color.set(w===2?0xffedcc:0xffdfb2);
  sun.intensity=w===0?2.25:w===1?2.05:1.8;
  ambient.intensity=1.65;
  M.road.roughness=.88;M.road.metalness=0;
 }else if(w===3){
  sun.color.set(0xff9a68);sun.intensity=1.25;ambient.intensity=1.15;
  M.road.roughness=.48;M.road.metalness=.03;
 }else{
  sun.color.set(0x9bb8ff);sun.intensity=w===5?.28:.38;ambient.intensity=.62;
  M.road.roughness=w===5?.13:.22;M.road.metalness=w===5?.035:.05;
 }
 if(M.road.isMeshPhysicalMaterial){
  M.road.clearcoat=w===5?.84:w===4?.48:w===3?.16:.02;
  M.road.clearcoatRoughness=w===5?.075:w===4?.12:w===3?.34:.64;
 }
 const qualityGlow=graphicsQuality==='low'?.74:graphicsQuality==='medium'?1:1.12;
 const nightGlow=w===3?.24:w>=4?(w===5?.82:.76):0;
 windowMaterials.forEach(material=>{material.emissiveIntensity=nightGlow*qualityGlow;});
 shopSignMaterials.forEach(material=>{material.emissiveIntensity=nightGlow*.88*qualityGlow;});
 neonMaterial.emissiveIntensity=nightGlow*.92*qualityGlow;
 streetLights.forEach(x=>{
  x.glow.intensity=w>=3?(graphicsQuality==='low'?1.05:1.55):0;
  x.lamp.material.emissive.setHex(w>=3?0xffc77b:0x000000);
  x.lamp.material.emissiveIntensity=w>=3?1.35*qualityGlow:0;
 });
 puddleMeshes.forEach(p=>p.visible=w===5);
 M.road.needsUpdate=true;
 audio.setRain(w===5);
 ensureRain();
}
function spawnLandmark(i){if(i>=8)return;let g=landmark(places[i][0]);if(i===7)g.position.z=-240;landmarks.push(g);}
function update(dt){
 runTime+=dt;
 const powerBoost=rushT>0?rushFactor:1;
 const speed=Math.min(12+runTime*.25,modeData.maxSpeed)*powerBoost;
 animationSpeedFactor=speed/12;
 const step=speed*dt;
 dist+=step;score=scoreNow();audio.tick(dt,speed);
 segments.forEach(segment=>{segment.position.z+=step;if(segment.position.z>42)segment.position.z-=segments.length*42;});
 for(let i=landmarks.length-1;i>=0;i--){const item=landmarks[i];item.position.z+=step;if(item.position.z>15){scene.remove(item);landmarks.splice(i,1);}}
 if(!qaDisableRandomSpawns){spawn-=dt;if(spawn<=0){spawnRow();const gap=speed*1.45+Math.random()*6;const difficultyGap=gap*(mode==='easy'?1.18:mode==='hard'?.92:1);spawn=Math.max(26,difficultyGap)/Math.max(speed,.1);}}
 obstacles.forEach(o=>{o.userData.previousZ=o.userData.z;o.userData.z+=step;o.position.z=o.userData.z;o.position.x=lanePosition(o.userData.lane)+(o.userData.type==='cycle'?Math.sin(elapsed*1.7+o.userData.z*.03)*.38:0);});
 for(let i=obstacles.length-1;i>=0;i--){const o=obstacles[i];if(o.userData.z>12){disposeSceneModels(o);scene.remove(o);obstacles.splice(i,1);continue;}const hitbox=o.userData.hitbox||{halfWidth:.65,halfDepth:.65,height:1};if(!o.userData.passed&&(overlapsRunner({obstacleX:o.position.x,obstacleZ:o.userData.z,playerX:hero.root.position.x,playerZ:hero.root.position.z,bounds:hitbox})||sweptOverlapsRunner({obstacleX:o.position.x,previousZ:o.userData.previousZ,obstacleZ:o.userData.z,playerX:hero.root.position.x,playerZ:hero.root.position.z,bounds:hitbox}))){o.userData.passed=true;const safe=canClearObstacle({kind:o.userData.kind,height:hitbox.height,jumpHeight:hero.torso.position.y,jumpActive:jumpT>.18,slideActive:slideT>.12,rushActive:rushT>0});if(safe)missions[2].progress++;else if(['auto','erickshaw','car','bus','tanga','cow','cycle'].includes(o.userData.type)){if(shieldT>0)crash('traffic');else{finish(false);return;}}else crash('traffic');}}
 if(state!=='play')return;
 const decoyWasActive=getShadowPowerStatus(shadowPowerState,'phantomDecoy').active;
 shadowPowerState=tickShadowPowerState(shadowPowerState,dt);
 if(decoyWasActive&&!getShadowPowerStatus(shadowPowerState,'phantomDecoy').active){shadowDecoyLane=null;disposeShadowDecoy();}
 if(!bossStarted&&!endlessMode&&levelStartIndex===LEVEL_COUNT-1&&dist>=260){bossStarted=true;bossThrowTimer=.75;bossActionT=0;boss.root.visible=true;boss.root.position.set(0,0,-92);setModelAnimation(boss.root,'run');toast('भूरा भाई सामने है! ढोल की परछाईं देखो!');audio.setTheme('boss');beep('boss');}
 if(bossStarted&&!bossDefeated){
  if(boss.root.visible){
   boss.root.position.z+=step;if(boss.root.position.z<=hero.root.position.z)facePlayer(boss.root,dt,8);if(bossActionT>0){bossActionT=Math.max(0,bossActionT-dt);if(bossActionT===0)setModelAnimation(boss.root,'run');}animateHuman(boss.root,elapsed,1.25,bossActionT>0?'throw':'run');
   if(boss.root.position.z>14){bossPasses++;boss.root.visible=false;bossActionT=0;if(bossPasses>=3){bossDefeated=true;boss.root.visible=true;boss.root.position.set(0,0,-10);setModelAnimation(boss.root,'victory');bossWarnings.forEach(w=>{scene.remove(w.mesh);w.mesh.geometry.dispose();w.mesh.material.dispose();});bossWarnings=[];foes.forEach(e=>e.root.visible=false);toast('तीन बार बॉस को पार किया! पुलिस ने भूरा भाई को पकड़ लिया!');audio.setTheme('victory');beep('police');}else{setModelAnimation(boss.root,'idle');bossRestT=1.25;toast('भूरा भाई थककर रुका है — एक बार और पार करो!');}}
   if(!getShadowPowerStatus(shadowPowerState,'shadowKing').active)bossThrowTimer-=dt;if(boss.root.visible&&!getShadowPowerStatus(shadowPowerState,'shadowKing').active&&bossThrowTimer<=0){const aim=Math.random()<.62?target:Math.floor(Math.random()*laneCount());warnDrum(aim);bossActionT=1.15;setModelAnimation(boss.root,'throw');bossThrowTimer=2.35;beep('drum');}
  }else if(!bossDefeated){bossRestT-=dt;if(bossRestT<=0){boss.root.visible=true;boss.root.position.set(0,0,-92);bossActionT=0;setModelAnimation(boss.root,'run');bossThrowTimer=.65;}}
 }
 for(let i=bossWarnings.length-1;i>=0;i--){const w=bossWarnings[i];w.timer-=dt;w.z+=step;w.mesh.position.z=w.z;w.mesh.position.x=lanePosition(w.lane);w.mesh.material.opacity=Math.max(.22,.68*(w.timer/1.15));if(w.timer<=0){const lane=w.lane,z=w.z;scene.remove(w.mesh);w.mesh.geometry.dispose();w.mesh.material.dispose();bossWarnings.splice(i,1);throwDrum(lane,z);}}
 for(let i=bossDrums.length-1;i>=0;i--){const d=bossDrums[i];d.userData.z+=step;d.position.z=d.userData.z;d.position.x=lanePosition(d.userData.lane);if(d.userData.z>12){scene.remove(d);bossDrums.splice(i,1);continue;}if(!d.userData.passed&&Math.abs(d.userData.z-4.2)<1.15&&Math.abs(hero.root.position.x-d.position.x)<.9){d.userData.passed=true;if(rushT>0||jumpT>.18){toast('ढोल पार किया!');beep('power');}else crash('drum');scene.remove(d);bossDrums.splice(i,1);if(state!=='play')return;}}
 coins.forEach(c=>{c.userData.z+=step;c.position.z=c.userData.z;const laneX=lanePosition(c.userData.lane);if(magnetT>0&&Math.abs(c.userData.z-4.2)<12)c.position.x+=(hero.root.position.x-c.position.x)*Math.min(1,dt*4);else c.position.x=laneX;c.position.y=(c.userData.baseY??1.1)+Math.sin(elapsed*3+c.userData.phase)*.08;c.rotation.y+=dt*2;});
 for(let i=coins.length-1;i>=0;i--){const c=coins[i];if(c.userData.z>12){coinPool.release(c);coins.splice(i,1);continue;}if(Math.abs(c.userData.z-4.2)<1.2&&Math.abs(c.position.x-hero.root.position.x)<(magnetT>0?1.8:.85)){runCoins++;score=scoreNow();missions[0].progress=runCoins;coinPool.release(c);coins.splice(i,1);beep('coin');}}
 pickups.forEach(p=>{p.userData.z+=step;p.position.z=p.userData.z;p.position.x=lanePosition(p.userData.lane);p.rotation.y+=dt*1.5;});
 for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];if(p.userData.z>12){scene.remove(p);pickups.splice(i,1);continue;}if(Math.abs(p.userData.z-4.2)<1.2&&Math.abs(p.position.x-hero.root.position.x)<.9){const upgrade=Number(save.powerUpgrade)||0;if(p.userData.type==='shield')shieldT=(selected==='shield'?8:5)+upgrade*.5;if(p.userData.type==='magnet')magnetT=(selected==='magnet'?12:8)+upgrade*.5;if(p.userData.type==='rush'){rushN=Math.min(2,rushN+1);rushCD=0;}if(p.userData.type==='score'){doubleScoreT=10;rushN=Math.min(2,rushN+1);rushCD=0;toast('DOUBLE SCORE · 10 sec + 1 RUSH!');}scene.remove(p);pickups.splice(i,1);beep('power');}}
 const chaseRate=modeData.chase*(1+dist/2400)*(dist<shortcutUntil?1.4:1);
 const kingActive=getShadowPowerStatus(shadowPowerState,'shadowKing').active,veilActive=getShadowPowerStatus(shadowPowerState,'shadowVeil').active,decoyActive=getShadowPowerStatus(shadowPowerState,'phantomDecoy').active;
 if(hitWindow>0){hitWindow=Math.max(0,hitWindow-dt);if(!kingActive&&!veilActive&&!decoyActive)enemyGap=Math.max(1.9,enemyGap-dt*chaseRate*.22);if(hitWindow===0){hp=modeData.hp;enemyGap=Math.max(enemyGap,10);toast('5 सेकंड साफ़ दौड़े! गोण्डे फिर 10m पीछे।');}}
 else if(!kingActive&&!veilActive&&!decoyActive&&!checkpointReached&&!bossDefeated)enemyGap=Math.max(1.8,enemyGap-dt*chaseRate);
 foes.forEach((e,i)=>{const pursuit=getChaseFormation(i,dist,enemyGap,laneCount());e.root.visible=!checkpointReached&&!bossDefeated&&!kingActive;const desiredLane=decoyActive?Math.min(laneCount()-1,shadowDecoyLane??0):pursuit.laneIndex;const desiredX=lanePosition(desiredLane);if(Math.abs(desiredLane-e.lastTurnLane)>.72){e.turnDirection=desiredLane<e.lastTurnLane?-1:1;e.turnTimer=.72;e.lastTurnLane=desiredLane;}e.root.position.z=4.2+enemyGap+pursuit.zOffset;e.root.position.x+=(desiredX-e.root.position.x)*Math.min(1,dt*5);facePlayer(e.root,dt);const enemyAnimation=e.turnTimer>0?(e.turnDirection<0?'turn_left':'turn_right'):'run';e.turnTimer=Math.max(0,e.turnTimer-dt);animateHuman(e.root,elapsed,pursuit.runScale+(decoyActive ? .08 : 0),enemyAnimation);});
 animateHuman(bike.rider,elapsed,1.25,'ride');
 if(!bikeAttackActive&&bikeWarningT<=0&&dist>=bikeNextAt){bikeWarningT=1.5;bikeLane=Math.random()<.65?target:Math.floor(Math.random()*laneCount());beep('horn');$('danger').classList.remove('show');void $('danger').offsetWidth;$('danger').classList.add('show');toast('हॉर्न! 1.5 सेकंड में बाइक तुम्हारी लेन में आएगी!');}
 if(bikeWarningT>0){bikeWarningT=Math.max(0,bikeWarningT-dt);if(bikeWarningT===0){bikeAttackActive=true;bike.root.visible=true;bike.root.position.set(lanePosition(bikeLane),0,-88);toast('बाइक तुम्हारी लेन में आ गई!');}}
 if(bikeAttackActive){bike.root.position.x=lanePosition(bikeLane);bike.root.position.z+=step;if(Math.abs(bike.root.position.z-4.2)<1.15&&Math.abs(hero.root.position.x-bike.root.position.x)<.9){if(rushT>0)toast('RUSH से बाइक को चकमा दिया!');else crash('bike');bikeAttackActive=false;bike.root.visible=false;bikeNextAt=dist+560;if(state!=='play')return;}else if(bike.root.position.z>12){bikeAttackActive=false;bike.root.visible=false;bikeNextAt=dist+560;}}
 if(enemyGap<8&&!bossStarted&&!checkpointReached)audio.setTheme('chase');else if(!bossStarted&&audio.getState().theme==='chase')audio.setTheme('adventure');
 const chaseWarning=getChaseWarning(enemyGap);if(chaseWarning==='critical'&&Math.random()<dt*2.2)toast('गोण्डे बहुत पास हैं — अभी लेन बदलो!');else if(chaseWarning==='close'&&Math.random()<dt*1.5)toast('गोण्डे करीब आ रहे हैं!');else if(chaseWarning==='near'&&Math.random()<dt*.8)toast('पीछे से पीछा तेज़ हो रहा है!');
 if(enemyGap<1.8&&hitWindow<=0&&!checkpointReached&&!bossDefeated&&!kingActive&&!veilActive){finish(false);return;}
 if(laneMoveT<.15){laneMoveT=Math.min(.15,laneMoveT+dt);const alpha=laneMoveT/.15;hero.root.position.x=laneStartX+(lanePosition(target)-laneStartX)*alpha;}else hero.root.position.x=lanePosition(target);
 const wasJumping=jumpT>0;jumpT=Math.max(0,jumpT-dt);if(wasJumping&&jumpT===0){landT=.18;if(weather===5)spawnBurst(hero.root.position.x,.025,4.2,0x67cbe8,18);}landT=Math.max(0,landT-dt);
 slideT=Math.max(0,slideT-dt);laneTurnT=Math.max(0,laneTurnT-dt);rushT=Math.max(0,rushT-dt);doubleScoreT=Math.max(0,doubleScoreT-dt);
 hero.torso.position.y=(jumpT?Math.sin((.7-jumpT)/.7*Math.PI)*1.7:0)-(hero.model?0:(slideT?.36:0));hero.torso.scale.y=hero.model?1:(slideT?.78:1);hero.root.rotation.z=stumbleT>0?Math.sin(elapsed*31)*.15:-laneDirection*Math.sin(Math.min(1,laneMoveT/.15)*Math.PI)*.1;hero.torso.rotation.x=stumbleT>0?.16:0;
 const wasStumbling=stumbleT>0;stumbleT=Math.max(0,stumbleT-dt);if(wasStumbling&&stumbleT===0&&state==='play'){recoveryT=.72;setGameState('running');}recoveryT=Math.max(0,recoveryT-dt);
 if(hero.model){if(!qaAnimationOverride)setModelAnimation(hero.model,stumbleT>0?'stumble':jumpT>0?(jumpT>.35?'jump':'fall'):slideT>0?'slide':landT>0?'land':recoveryT>0?'recovery':laneTurnT>0?(laneTurnDirection<0?'turn_left':'turn_right'):'run');hero.model.scale.y=1;hero.model.position.y=0;}else animateHuman({userData:{arms:hero.arms,legs:hero.legs}},elapsed,stumbleT>0?1.35:1);
 hero.aura.intensity=rushT?2:shieldT?1.2:magnetT?.8:0;updateShadowEffects(dt);
 if(rushCD>0){rushCD-=dt;if(rushCD<=0){rushN=2;rushCD=0;toast('RUSH फिर तैयार!');}}
 shieldCD=Math.max(0,shieldCD-dt);shieldT=Math.max(0,shieldT-dt);magnetCD=Math.max(0,magnetCD-dt);magnetT=Math.max(0,magnetT-dt);
 // Each campaign area keeps its authored morning/day/noon/evening/night/rain mood.
 if(routeDistance()>=4100&&!checkpointReached){checkpointReached=true;enemyGap=23;foes.forEach(e=>e.root.visible=false);toast('पुलिस चौकी! गोण्डे पीछे हट गए।');}
 const nextWaypoint=places.findIndex((place,i)=>i<places.length-1&&routeDistance()<places[i+1][4]);
 const idx=nextWaypoint<0?places.length-1:nextWaypoint;
 if(idx!==landmarkIndex){landmarkIndex=idx;$('district').textContent=places[idx][1];audio.setArea(idx===1||idx===2?'market':idx>=5?'gomti':'street');toast(places[idx][0]);spawnLandmark(idx);}
 turnOpenAt=nextTurn-Math.min(40,speed*1.5);
 if(!turn&&turnsUsed<2&&dist>=nextTurn-40&&dist<nextTurn){turn=true;$('junction').classList.remove('hidden');$('junction').innerHTML='<b>40m में मोड़ — बाएँ swipe</b><br>बायाँ: 30% छोटा · 2 लेन · ज़्यादा coins/रुकावटें<br>दायाँ: मुख्य सड़क';toast('40m बाद मोड़ — आख़िरी 1.5 सेकंड में swipe!');}
 if(turn&&dist>=nextTurn)choose('main');
 missions[1].progress=routeDistance();missions[3].progress=(save.wallet||0)+runCoins;
 missions.forEach(m=>{if(m.progress>=m.goal&&!save.missions.includes(m.id)){save.missions.push(m.id);save.wallet=(save.wallet||0)+m.reward;persist();toast('मिशन पूरा! +'+m.reward+' coins');}});
 score=scoreNow();hud();updateMap();
 const finalBossLevel=!endlessMode&&levelStartIndex===LEVEL_COUNT-1;
 if(!endlessMode&&dist>=currentLevelLength()&&(!finalBossLevel||bossDefeated)){toast(finalBossLevel?'बच गए! पुलिस स्टेशन पहुँच गए!':'बच गए! अगला इलाका खुल रहा है।');finish(true);return;}
}

function draw(){requestAnimationFrame(draw);let now=performance.now()/1000,rawDt=Math.max(.001,now-last||.016),dt=Math.min(.04,rawDt);last=now;elapsed+=dt;fpsWindowTime+=rawDt;fpsFrameCount++;if(fpsWindowTime>=1){fpsAverage=fpsFrameCount/fpsWindowTime;frameTimeAverage=1000/fpsAverage;$('fpsMonitor').textContent='FPS '+Math.round(fpsAverage)+' · '+frameTimeAverage.toFixed(1)+' ms';let nextScale=adaptivePixelScale;if(fpsAverage<28)nextScale=Math.max(.42,adaptivePixelScale-.12);else if(fpsAverage<45)nextScale=Math.max(.42,adaptivePixelScale-.06);else if(fpsAverage>58)nextScale=Math.min(1,adaptivePixelScale+.02);let nextShadows=adaptiveShadows;if(fpsAverage<28)nextShadows=false;else if(fpsAverage>50)nextShadows=true;if(Math.abs(nextScale-adaptivePixelScale)>.005||nextShadows!==adaptiveShadows){adaptivePixelScale=nextScale;adaptiveShadows=nextShadows;applyGraphicsQuality();graphics.resize();}$('fpsMonitor').title='Average over one second; adaptive render scale '+Math.round(adaptivePixelScale*100)+'% · shadows '+(adaptiveShadows?'on':'auto-off')+'; quality preset '+graphicsQuality.toUpperCase();fpsWindowTime=0;fpsFrameCount=0;}input.tick();if(state==='play')update(dt);else if(state==='free-roam'){const moving=freeRoamController?.update(dt)||false;if(freeRoamSession&&hero)freeRoamSession.updateFromLocal(hero.root.position.x,hero.root.position.z);if(hero?.model){if(!qaAnimationOverride)setModelAnimation(hero.model,moving?'walk':'idle');hero.model.scale.y=1;hero.model.position.y=0;}}else if(hero){if(hero.model){if(!qaAnimationOverride)setModelAnimation(hero.model,state==='over'?(resultWon?'victory':caught?'catch':'fall'):'idle');hero.model.scale.y=1;hero.model.position.y=0;}else animateHuman({userData:{arms:hero.arms,legs:hero.legs}},elapsed,.15);}
if(hero&&state!=='free-roam'){const safePlayerX=THREE.MathUtils.clamp(hero.root.position.x,-2.35,2.35);hero.root.position.x=safePlayerX;/* Match camera X to the smoothly interpolated runner X so every lane stays centred in portrait and landscape. */camera.position.x=safePlayerX;camera.position.y+=(6.1-camera.position.y)*Math.min(1,dt*2);camera.position.z+=(15.5-camera.position.z)*Math.min(1,dt*2);camera.lookAt(safePlayerX,.9,-4.2);}segments.forEach(g=>g.children.forEach(o=>{if(o.userData?.decor){if(o.userData.modelMixer)animateHuman(o,elapsed,.82+(o.userData.phase%4)*.04,o.userData.ambientAnimation||'idle');else animateHuman(o,elapsed,.45,o.userData.ambientAnimation||'idle');}}));updateRain(dt);updateFx(dt);updateModelAnimations(dt,graphicsQuality,animationSpeedFactor);graphics.render({wet:weather===5,elapsed,reflectionObjects:puddleMeshes});if(!$('cutsceneOverlay').classList.contains('hidden'))cinematicStage?.render(elapsed);}
function applyGraphicsQuality(){const q=qualityLevels[graphicsQuality];renderer.setPixelRatio(Math.min(devicePixelRatio||1,q.pixel*adaptivePixelScale,1.4));graphics.setQuality(graphicsQuality);const useShadows=q.shadows&&adaptiveShadows;renderer.shadowMap.enabled=useShadows;sun.castShadow=useShadows;sun.shadow.mapSize.set(q.shadowSize,q.shadowSize);$('graphicsQuality').value=graphicsQuality;save.settings={...(save.settings||{}),graphics:graphicsQuality};persist();try{localStorage.setItem('lucknow-graphics',graphicsQuality);}catch{}}
$('graphicsQuality').addEventListener('change',e=>{graphicsQuality=qualityLevels[e.target.value]?e.target.value:'medium';applyGraphicsQuality();graphics.resize();setWeather();toast('Graphics: '+graphicsQuality.toUpperCase());});
function resize(){const viewport=window.visualViewport,w=Math.max(1,Math.round(viewport?.width||document.documentElement.clientWidth||innerWidth)),h=Math.max(1,Math.round(viewport?.height||document.documentElement.clientHeight||innerHeight)),playerX=hero?.root.position.x??0;applyGraphicsQuality();renderer.setSize(w,h,false);graphics.resize();camera.aspect=w/h;camera.fov=w>h?58:52;camera.position.set(playerX,6.1,15.5);camera.updateProjectionMatrix();camera.lookAt(playerX,.9,-4.2);cinematicStage?.resize();}
let resizeQueued=false;function scheduleResize(){if(resizeQueued)return;resizeQueued=true;requestAnimationFrame(()=>{resizeQueued=false;resize();});}
addEventListener('resize',scheduleResize,{passive:true});window.visualViewport?.addEventListener('resize',scheduleResize,{passive:true});screen.orientation?.addEventListener?.('change',scheduleResize);resize();
const input=createInputController(canvas,{lane:move,jump,slide,rush,pause:()=>state==='play'?pause():state==='paused'?resume():false},{swipeThreshold:25,bufferMs:150,laneDelayMs:60,doubleTapMs:300});

let freeRoamController=null,freeRoamSession=null,freeRoamSegmentsHidden=false;
function exitFreeRoam(){
 if(state!=='free-roam')return;
 freeRoamController?.dispose();freeRoamController=null;
 freeRoamSession?.dispose();freeRoamSession=null;
 if(freeRoamSegmentsHidden){segments.forEach(segment=>{segment.visible=true;});freeRoamSegmentsHidden=false;}
 $('freeRoamControls')?.classList.add('hidden');$('powers')?.classList.remove('hidden');
 state='menu';setGameState('menu');$('menu').classList.remove('hidden');
 camera.position.set(hero?.root.position.x||0,6.1,15.5);camera.lookAt(hero?.root.position.x||0,.9,-4.2);
}
async function enterFreeRoam(){
 if(!loadingReady||state==='free-roam')return;
 input.clear();if(!hero)setCharacters();clearRun();
 foes.forEach(foe=>{foe.root.visible=false;});
 if(bike){bike.root.visible=false;bikeAttackActive=false;}if(boss)boss.root.visible=false;
 hero.root.position.set(0,0,0);hero.root.rotation.set(0,Math.PI,0);hero.torso.position.y=0;hero.torso.scale.y=1;
 state='free-roam';setGameState('running');
 $('menu').classList.add('hidden');$('pause').classList.add('hidden');$('over').classList.add('hidden');
 $('powers')?.classList.add('hidden');$('freeRoamControls')?.classList.remove('hidden');
 freeRoamController?.dispose();freeRoamSession?.dispose();freeRoamSession=null;
 try{
  freeRoamSession=await createOpenWorldSession({THREE,scene,baseUrl:'./city-data/generated/',onDistrictLoaded:(id,stats)=>toast(id+' loaded · '+stats.buildings+' buildings'),onDistrictUnloaded:()=>{}});
  const loaded=await freeRoamSession.updateFromLocal(hero.root.position.x,hero.root.position.z,true);
  if(loaded.errors?.length)throw new Error(loaded.errors.join('; '));
  segments.forEach(segment=>{segment.visible=false;});freeRoamSegmentsHidden=true;
  toast('Real Lucknow GIS loaded · '+freeRoamSession.manifest.districts.length+' districts');
 }catch(error){
  freeRoamSession?.dispose();freeRoamSession=null;
  toast('GIS files not installed yet · procedural free-roam preview');
  console.warn('[Lucknow Run] Real GIS world unavailable:',error);
 }
 if(state!=='free-roam')return;
 freeRoamController=createFreeRoamController({hero,camera,canvas,controls:[...document.querySelectorAll('[data-move-x]')],onExit:exitFreeRoam,speed:5.2,bounds:{minX:-12000,maxX:12000,minZ:-12000,maxZ:12000}});
}
function pause(){if(state!=='play')return;input.clear();audio.pause();state='paused';setGameState('pause');$('pause').classList.remove('hidden');}function resume(){if(state!=='paused')return;audio.unlock();audio.resume();state='play';setGameState('running');$('pause').classList.add('hidden');}
$('mapPanel').addEventListener('click',openMap);$('mapPanel').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openMap();}});$('mapCloseBtn').onclick=closeMap;$('mapOverlay').addEventListener('click',e=>{if(e.target===$('mapOverlay'))closeMap();});
$('routeMapBtn').onclick=()=>setMapLayer('route');
$('satelliteMapBtn').onclick=()=>setMapLayer('satellite-v4');
$('hybridMapBtn').onclick=()=>setMapLayer('hybrid-v4');
$('saveMapTilerKeyBtn').onclick=()=>{try{storeMapTilerKey($('mapTilerKey').value);$('mapProviderMessage').textContent='Key is browser mein save ho gayi. Satellite layer load ho rahi hai.';setMapLayer(activeMapLayer==='route'?'hybrid-v4':activeMapLayer);}catch(error){$('mapProviderMessage').textContent=error.message||'Key save nahi hui.';}};
$('removeMapTilerKeyBtn').onclick=()=>{clearStoredMapTilerKey();$('mapTilerKey').value='';$('mapProviderMessage').textContent='Saved key is device se remove kar di gayi.';setMapLayer('route');};
$('openWorldBtn')?.addEventListener('click',enterFreeRoam);$('freeRoamExitBtn')?.addEventListener('click',exitFreeRoam);$('pauseBtn').onclick=pause;$('resumeBtn').onclick=resume;$('restart').onclick=()=>start(endlessMode);$('start').onclick=()=>start(false);$('endlessBtn').onclick=()=>start(true);$('rushBtn').onclick=rush;$('shieldBtn').onclick=shield;$('magnetBtn').onclick=magnet;
$('shadowKingBtn').onclick=()=>activateShadowPower('shadowKing');$('shadowVeilBtn').onclick=()=>activateShadowPower('shadowVeil');$('phantomDecoyBtn').onclick=()=>activateShadowPower('phantomDecoy');$('darkPulseBtn').onclick=()=>activateShadowPower('darkPulse');
const savedMusicVolume=Number.isFinite(Number(save.settings?.musicVolume))?Math.max(0,Math.min(1,Number(save.settings.musicVolume))):audio.getState().musicVolume;audio.setMusicVolume(savedMusicVolume);$('musicVolume').value=String(savedMusicVolume);
function renderMuteButton(muted){$('muteAudioBtn').textContent=muted?'🔇':'🔊';$('muteAudioBtn').setAttribute('aria-label',muted?'Unmute game audio':'Mute game audio');$('muteAudioBtn').title=muted?'Unmute':'Mute';}
if(save.settings?.muted&&!audio.getState().muted)audio.toggleMute();renderMuteButton(audio.getState().muted);
$('musicVolume').addEventListener('input',event=>{audio.setMusicVolume(event.target.value);save.settings={...(save.settings||{}),musicVolume:Number(event.target.value)};persist();});
$('muteAudioBtn').onclick=()=>{const muted=audio.toggleMute();renderMuteButton(muted);save.settings={...(save.settings||{}),muted};persist();if(!muted&&state==='play'){audio.unlock();audio.resume();}};
$('pauseHome').onclick=()=>{input.clear();state='menu';setGameState('menu');$('pause').classList.add('hidden');$('menu').classList.remove('hidden');renderMenu();};$('home').onclick=()=>{input.clear();audio.pause();state='menu';setGameState('menu');$('over').classList.add('hidden');$('menu').classList.remove('hidden');renderMenu();};
$('missionBtn').onclick=()=>{$('missions').classList.remove('hidden');$('missionRows').innerHTML=missions.map(m=>'<div class="mission">'+m.name+' <b style="float:right">'+Math.min(m.goal,Math.floor(m.progress))+'/'+m.goal+' · '+m.reward+'🪙</b></div>').join('');};$('missionClose').onclick=()=> $('missions').classList.add('hidden');
 $('aboutBtn').onclick=()=> $('about').classList.remove('hidden');$('aboutClose').onclick=()=> $('about').classList.add('hidden');$('about').addEventListener('click',event=>{if(event.target===$('about'))$('about').classList.add('hidden');});
document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll('.mode').forEach(x=>x.classList.toggle('selected',x===b));});document.querySelectorAll('.char').forEach(b=>b.onclick=()=>selectChar(b.dataset.char));document.querySelectorAll('.upgrade').forEach(b=>b.onclick=()=>buyPowerUpgrade(Number(b.dataset.upgrade)));
$('reviveBtn').onclick=()=>{if(state!=='revive'||reviveUsed||((save.wallet||0)+runCoins)<100)return;const bank=Math.max(0,save.wallet||0),fromBank=Math.min(100,bank),fromRun=100-fromBank;save.wallet=bank-fromBank;runCoins=Math.max(0,runCoins-fromRun);score=scoreNow();persist();reviveUsed=true;$('reviveOverlay').classList.add('hidden');state='play';setGameState('running');hitWindow=0;stumbleT=0;enemyGap=10;hp=1;audio.resume();toast('REVIVE! 100 coins खर्च हुए — फिर दौड़ो!');hud();};
$('skipRevive').onclick=()=>{if(state!=='revive')return;$('reviveOverlay').classList.add('hidden');state='play';finish(false);};
const bootFiles=['./index.html','./style.css','./game.js','./retry-logic.js','./collision.js','./three.module.js','./audio-system.js','./asset-loader.js','./procedural-geometry.js','./meshopt_decoder.module.js','./player.js','./enemy.js','./map.js','./map-provider.js','./ui.js','./save.js','./object-pool.js','./GLTFLoader.js','./BufferGeometryUtils.js','./SkeletonUtils.js','./shadow-powers.js','./cinematic-scenes.js','./manifest.webmanifest','./sw.js','./lucknow-run-icon.svg','./icon-192.png','./icon-512.png','./models/manifest.json','./models/animations/rocketbox-anims-male.glb','./models/animations/rocketbox-anims-female.glb','./models/LICENSE-ROCKETBOX.md','./models/LICENSE-ROCKETBOX-THREEJS.md','./models/CREDITS-ROCKETBOX.md'];
function paintLoading(percent,status){const p=Math.max(0,Math.min(100,percent));$('loadingBar').style.width=p.toFixed(1)+'%';$('loadingPercent').textContent=Math.floor(p)+'%';$('loadingStatus').textContent=status;}
async function consumeResponse(response,onProgress){if(!response.ok)throw new Error('HTTP '+response.status);const total=Number(response.headers.get('content-length'))||0;if(response.body?.getReader){const reader=response.body.getReader();let loaded=0;while(true){const part=await reader.read();if(part.done)break;loaded+=part.value.byteLength;onProgress(total?Math.min(.99,loaded/total):0,loaded,total);}return loaded;}const data=await response.arrayBuffer();onProgress(.99,data.byteLength,total||data.byteLength);return data.byteLength;}
async function preloadGame(){const screen=$('loadingScreen');screen.classList.remove('hidden');$('loadingRetry').classList.add('hidden');$('start').disabled=true;paintLoading(0,'गेम की फाइलें जाँची जा रही हैं…');try{let done=0;for(const path of bootFiles){const response=await fetchWithRetry(path,{cache:'default'},{attempts:3,timeoutMs:18000,baseDelayMs:200,maxDelayMs:1400,onRetry:(error,attempt,maxAttempts)=>console.warn('[Lucknow Run] Retrying startup file',path,attempt+1,'of',maxAttempts,error)});await consumeResponse(response,fraction=>paintLoading(((done+fraction)/bootFiles.length)*86,'लोड हो रहा है: '+path.replace('./','')));done++;paintLoading((done/bootFiles.length)*86,'तैयार: '+path.replace('./',''));}modelLoadReport=await loadOptionalModels(info=>{const fraction=info.total?info.done/info.total:1;const detail=info.status==='loaded'?info.key+'.glb तैयार':info.status==='downloading'?info.key+'.glb डाउनलोड हो रहा है':'Procedural fallback: '+info.key;paintLoading(86+fraction*14,'3D मॉडल जाँच: '+detail);});const requiredModels=[...new Set([...Object.values(PLAYER_PROFILES).map(profile=>profile.modelKey),...GOON_PROFILES.map(profile=>profile.modelKey),BOSS_PROFILE.modelKey,'bike-rider'])];const missingModels=requiredModels.filter(key=>!modelLoadReport.loaded.includes(key));if(missingModels.length)throw new Error('ज़रूरी rigged 3D मॉडल लोड नहीं हुए: '+missingModels.join(', '));const missingAnimations=['male','female'].filter(gender=>!modelLoadReport.animationSets.includes(gender));if(missingAnimations.length)throw new Error('ज़रूरी animation packs लोड नहीं हुए: '+missingAnimations.join(', '));if(modelLoadReport.errors.length)throw new Error('3D asset loading reported errors: '+modelLoadReport.errors.join(' | '));paintLoading(100,'सभी आवश्यक 3D मॉडल और animations तैयार हैं।');loadingReady=true;$('start').disabled=false;setTimeout(()=>screen.classList.add('hidden'),220);return true;}catch(error){loadingReady=false;$('start').disabled=true;paintLoading(0,'लोडिंग विफल: '+(error?.message||'फाइल नहीं मिली'));$('loadingRetry').classList.remove('hidden');return false;}}
function completeBoot(){if(bootStarted||!loadingReady)return;try{populateCrowd();setCharacters();}catch(error){bootStarted=false;loadingReady=false;$('start').disabled=true;setGameState('loading-error');$('loadingScreen').classList.remove('hidden');paintLoading(0,'3D पात्र तैयार नहीं हुए: '+(error?.message||'अज्ञात त्रुटि'));$('loadingRetry').classList.remove('hidden');return;}bootStarted=true;if(new URLSearchParams(location.search).has('qa')){window.__LUCKNOW_QA__=()=>{const point=new THREE.Vector3(hero.root.position.x,.95,hero.root.position.z).project(camera),bounds=hero.model?new THREE.Box3().setFromObject(hero.model):null,size=bounds?bounds.getSize(new THREE.Vector3()):null,debug=hero.model?getModelDebugInfo(hero.model):null;return {x:point.x,y:point.y,worldX:hero.root.position.x,cameraX:camera.position.x,lane:target,state,selectedProfile:selected,profileModelKey:PLAYER_PROFILES[selected]?.modelKey||null,laneTurnRemaining:laneTurnT,modelLoaded:!!hero.model,modelKey:hero.model?.userData?.modelKey||null,modelHeight:size?.y??null,feetY:bounds?.min.y??null,visible:hero.root.visible,jointCount:debug?.jointCount??0,modelSource:debug?.source||null,nativeAnimations:debug?.nativeAnimations||[],proceduralAnimations:debug?.proceduralAnimations||[],boneNames:debug?.boneNames||[],currentAnimation:debug?.currentAnimation||'',resolvedClipName:debug?.resolvedClipName||'',activeActionRunning:debug?.activeActionRunning||false,bonePose:debug?.bonePose||{}};};window.__LUCKNOW_QA_ANIMATE__=name=>{qaAnimationOverride=true;laneTurnT=jumpT=slideT=stumbleT=recoveryT=0;return setModelAnimation(hero?.model,name);};window.__LUCKNOW_QA_AUTO_ANIMATE__=()=>{qaAnimationOverride=false;return setModelAnimation(hero?.model,'run');};window.__LUCKNOW_QA_SPAWN_OBSTACLE__=type=>{if(state!=='play'||!['branch','auto'].includes(type))return false;obstacle(type,target,4.2);return true;};window.__LUCKNOW_QA_SET_WALLET__=value=>{save.wallet=Math.max(0,Math.floor(Number(value)||0));runCoins=0;persist();return save.wallet;};
window.__LUCKNOW_QA_GAME__=()=>({state,distance:dist,runCoins,score:scoreNow(),target,rushCharges:rushN,rushCooldown:rushCD,rushActive:rushT,shieldActive:shieldT,magnetActive:magnetT,doubleScore:doubleScoreT,enemyGap,level:levelStartIndex+1,levelLength:currentLevelLength(),bossStarted,bossVisible:!!boss?.root?.visible,bossPasses,bossDefeated,obstacles:obstacles.length,coins:coins.length,pickups:pickups.length});
window.__LUCKNOW_QA_GAMEPLAY__=()=>({state,dist,lane,target,runCoins,score,enemyGap,stumbles,hitWindow,rushN,rushT,rushCD,shieldT,shieldCD,magnetT,magnetCD,doubleScoreT,level:levelStartIndex+1,boss:{started:bossStarted,visible:!!boss?.root.visible,passes:bossPasses,defeated:bossDefeated,warnings:bossWarnings.length,drums:bossDrums.length},obstacles:obstacles.length,coins:coins.length,pickups:pickups.length,reviveUsed});
window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__=value=>{qaDisableRandomSpawns=!!value;return qaDisableRandomSpawns;};
window.__LUCKNOW_QA_SET_DISTANCE__=value=>{if(state!=='play')return false;dist=Math.max(0,Math.min(levelLength(levelStartIndex)-1,Number(value)||0));return dist;};
window.__LUCKNOW_QA_SPAWN_COIN__=(laneOffset=0,z=4.2)=>{if(state!=='play')return false;const coinLane=Math.max(0,Math.min(laneCount()-1,target+Math.trunc(Number(laneOffset)||0)));coin(coinLane,Number.isFinite(Number(z))?Number(z):4.2);return true;};
window.__LUCKNOW_QA_SPAWN_PICKUP__=type=>{if(state!=='play'||!['shield','magnet','rush','score'].includes(type))return false;pickup(target,4.2,type);return true;};
window.__LUCKNOW_QA_SET_PROGRESS__=value=>{if(state!=='play'||endlessMode)return false;dist=Math.max(0,Math.min(levelLength(levelStartIndex),Number(value)||0));return dist;};
window.__LUCKNOW_QA_BOSS_PASS__=()=>{if(state!=='play'||!bossStarted||bossDefeated||!boss?.root?.visible)return false;boss.root.position.z=14.01;return true;};
window.__LUCKNOW_QA_MODELS__=()=>{const crowdEntries=segments.flatMap((segment,segmentIndex)=>segment.children.filter(child=>child.userData?.decor).map((instance,index)=>['crowd-'+segmentIndex+'-'+index,instance]));const entries=[['player',hero?.model],...foes.map((foe,index)=>[foe.kind||'goon-'+(index+1),foe.root]),['bike-rider',bike?.rider],['boss-bhura',boss?.root],...crowdEntries];return {loaded:[...(modelLoadReport?.loaded||[])],fallback:[...(modelLoadReport?.fallback||[])],errors:[...(modelLoadReport?.errors||[])],animationSets:[...(modelLoadReport?.animationSets||[])],instances:entries.map(([role,instance])=>{const debug=getModelDebugInfo(instance);return debug?{role,...debug}:null;}).filter(Boolean)};};window.__LUCKNOW_QA_CREATE_MODEL__=key=>{const holder=new THREE.Group();scene.add(holder);const instance=makeModelInstance(key,holder);const debug=getModelDebugInfo(instance);if(instance)disposeModelInstance(instance);scene.remove(holder);return debug;};window.__LUCKNOW_QA_UNLOCK_ALL__=()=>{save.wallet=10000;save.unlocked=['rush','shield','magnet'];persist();renderMenu();return true;};window.__LUCKNOW_QA_POWERS__=()=>({...Object.fromEntries(Object.keys(SHADOW_POWER_DEFINITIONS).map(id=>[id,getShadowPowerStatus(shadowPowerState,id)])),__runtime:{enemyGap,target,decoyLane:shadowDecoyLane,decoyVisible:!!shadowDecoyFx,goonsVisible:foes.map(foe=>foe.root.visible)}});window.__LUCKNOW_QA_ACTIVATE_POWER__=id=>activateShadowPower(id);window.__LUCKNOW_QA_GRAPHICS__=()=>({...graphics.getDiagnostics(),rainVisible:!!rain?.visible,rainStyle:rain?.material?.userData?.rainStyle||'none',rainParticleCount:rain?.geometry?.attributes?.position?.count||0,wetRoad:M.road.roughness<.25,wetRoadPhysicalMaterial:!!M.road.isMeshPhysicalMaterial,wetRoadClearcoat:M.road.isMeshPhysicalMaterial?M.road.clearcoat:0,wetRoadClearcoatRoughness:M.road.isMeshPhysicalMaterial?M.road.clearcoatRoughness:1,wetRoadMetalness:M.road.metalness,environmentSurfaces:Object.fromEntries(Object.entries(environmentTextures).map(([key,surface])=>[key,{albedo:!!surface.map,roughness:!!surface.roughnessMap,normal:!!surface.normalMap}])),windowEmission:windowMaterials.map(material=>material.emissiveIntensity),signboardEmission:shopSignMaterials.map(material=>material.emissiveIntensity)});window.__LUCKNOW_QA_PERF__=()=>{const buffer=renderer.getDrawingBufferSize(new THREE.Vector2()),diagnostics=graphics.getDiagnostics();return {fps:fpsAverage,frameTimeMs:frameTimeAverage,graphicsQuality,adaptivePixelScale,adaptiveShadows,devicePixelRatio:devicePixelRatio||1,renderPixelRatio:renderer.getPixelRatio(),canvasWidth:canvas.width,canvasHeight:canvas.height,drawingBufferWidth:buffer.x,drawingBufferHeight:buffer.y,drawCalls:diagnostics.drawCalls,triangles:diagnostics.triangles,points:diagnostics.points,rendererMemory:{...renderer.info.memory},shaderPrograms:renderer.info.programs?.length||0,staticBatches:{...staticBatchStats},particles:{rainVertices:rain?.geometry.attributes.position.count||0,rainSplashes:rainSplashes.length,bursts:fxParticles.length},renderTargets:{sceneWidth:diagnostics.sceneTargetWidth,sceneHeight:diagnostics.sceneTargetHeight,reflectionWidth:diagnostics.reflectionTargetWidth,reflectionHeight:diagnostics.reflectionTargetHeight}};};window.__LUCKNOW_QA_SET_WEATHER__=value=>{weather=Math.max(0,Math.min(5,Number(value)||0));setWeather();return window.__LUCKNOW_QA_GRAPHICS__();};window.__LUCKNOW_QA_CLEAR_INPUT__=()=>{input.clear();return true;};window.__LUCKNOW_QA_SET_GRAPHICS__=value=>{graphicsQuality=qualityLevels[value]?value:'medium';applyGraphicsQuality();graphics.resize();setWeather();return window.__LUCKNOW_QA_GRAPHICS__();};}updateMap();setGameState('menu');requestAnimationFrame(draw);}
$('loadingRetry').onclick=async()=>{if(await preloadGame())completeBoot();};
async function init(){selected=save.selected||'rush';renderMenu();applyGraphicsQuality();graphics.resize();setWeather();hud();updateMap();setGameState('loading');if(await preloadGame()){setGameState('menu');completeBoot();}}init();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')pause();});