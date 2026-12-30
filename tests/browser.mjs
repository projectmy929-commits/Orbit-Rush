import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentTypes = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json',
  '.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary',
  '.txt':'text/plain; charset=utf-8'
};
const server = http.createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const relative=pathname==='/'?'index.html':pathname.replace(/^\/+/, '');
    const file=path.resolve(root,relative);
    if(!file.startsWith(root+path.sep)&&file!==path.join(root,'index.html')){res.writeHead(403);res.end('Forbidden');return;}
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('Not found: '+relative);return;}
    res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    fs.createReadStream(file).pipe(res);
  }catch(error){res.writeHead(500);res.end(String(error));}
});
await new Promise(resolve=>server.listen(4188,'127.0.0.1',resolve));

let browser;
try{
  browser=await chromium.launch({headless:true,args:[
    '--no-sandbox','--enable-webgl','--ignore-gpu-blocklist',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'
  ]});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'allow'});
  const page=await context.newPage();
  const pageErrors=[],consoleErrors=[],requestFailures=[],badResponses=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
  page.on('requestfailed',request=>requestFailures.push({url:request.url(),failure:request.failure()?.errorText||'request failed'}));
  page.on('response',response=>{if(response.url().startsWith('http://127.0.0.1:4188/')&&response.status()>=400)badResponses.push({url:response.url(),status:response.status()});});

  const startupStartedAt=Date.now();
  await page.goto('http://127.0.0.1:4188/?qa=1',{waitUntil:'domcontentloaded'});
  try{await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:120000});}catch(error){console.error('Startup diagnostics:',JSON.stringify({pageErrors,consoleErrors,requestFailures,badResponses}));throw error;}
  await page.waitForSelector('#menu:not(.hidden)',{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#appVersion')?.dataset.loaded==='true',null,{timeout:10000});
  assert.equal(await page.locator('#appVersion').textContent(),'v1.0.2','The current semantic app version must load from network-first metadata');
  assert.equal(await page.locator('#updateBanner').isVisible(),false,'First installation should not show an update prompt');
  await page.locator('#checkUpdatesBtn').click();
  await page.waitForFunction(()=>document.querySelector('#checkUpdatesBtn')?.textContent.includes('नवीनतम'),null,{timeout:15000});

  const startupResources=await page.evaluate(()=>{
    const navigation=performance.getEntriesByType('navigation')[0];
    const resources=performance.getEntriesByType('resource').filter(entry=>entry.name.startsWith(location.origin));
    const totals=resources.reduce((sum,entry)=>({encodedBytes:sum.encodedBytes+(entry.encodedBodySize||0),transferBytes:sum.transferBytes+(entry.transferSize||0)}),{encodedBytes:0,transferBytes:0});
    return {navigation:navigation?{domContentLoadedMs:Math.round(navigation.domContentLoadedEventEnd),loadEventMs:Math.round(navigation.loadEventEnd)}:null,resourceCount:resources.length,...totals};
  });
  assert.ok(startupResources.navigation&&startupResources.resourceCount>0,'Startup must expose navigation and same-origin resource timing entries');
  console.log('Cold startup and same-origin asset timing:',JSON.stringify({wallClockMs:Date.now()-startupStartedAt,...startupResources}));
  const modelStatus=await page.evaluate(async()=>{
    const keys=['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura'];
    const result=[];
    for(const key of keys){
      const response=await fetch('./models/'+key+'.glb');
      if(!response.ok){result.push({key,ok:false,status:response.status});continue;}
      const bytes=new Uint8Array(await response.arrayBuffer());
      result.push({key,ok:String.fromCharCode(...bytes.slice(0,4))==='glTF'&&bytes[4]===2&&new DataView(bytes.buffer).getUint32(8,true)===bytes.length,status:response.status,bytes:bytes.length});
    }
    return result;
  });
  assert.ok(modelStatus.every(item=>item.ok),'All eight same-origin GLB files must be served as valid GLB v2 binaries');
  const runtimeModels=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.());
  const requiredModels=['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura'];
  assert.ok(runtimeModels,'QA runtime must expose the loaded character instances');
  assert.ok(requiredModels.every(key=>runtimeModels.loaded.includes(key)),'Every realistic character GLB must load into the Three.js model cache: '+JSON.stringify(runtimeModels));
  assert.ok(requiredModels.every(key=>!runtimeModels.fallback.includes(key)),'No required realistic model may fall back to procedural cartoon geometry: '+JSON.stringify(runtimeModels));
  assert.equal(runtimeModels.errors.length,0,'Character and animation loading must report no errors: '+JSON.stringify(runtimeModels.errors));
  assert.ok(runtimeModels.animationSets.includes('male')&&runtimeModels.animationSets.includes('female'),'Both shared male and female animation sets must load');
  const activeKeys=runtimeModels.instances.map(item=>item.key);
  for(const role of ['player','goon-1','goon-2','goon-3','bike-rider','boss-bhura'])assert.ok(runtimeModels.instances.some(item=>item.role===role),'Gameplay must instantiate role '+role+': '+JSON.stringify(runtimeModels.instances));
  const playerRig=runtimeModels.instances.find(item=>item.role==='player');
  assert.ok(playerRig.rigHierarchy?.valid&&playerRig.rigHierarchy.checkedRelations>=20,'The playable GLB must have a connected humanoid parent hierarchy: '+JSON.stringify(playerRig.rigHierarchy));
  assert.ok(playerRig.facialMorphMeshCount>0&&playerRig.facialMorphTargetCount>=5,'The playable GLB face must expose live blink, gaze, jaw and smile morphs: '+JSON.stringify(playerRig));
  assert.ok(playerRig.facialTargets.includes('AK_09_EyeBlinkLeft')&&playerRig.facialTargets.includes('AK_25_JawOpen'),'Player face diagnostics must include eye blink and jaw controls');
  for(const role of ['player','goon-1','goon-2','goon-3','bike-rider','boss-bhura']){const instance=runtimeModels.instances.find(item=>item.role===role);assert.ok(instance.clothSimulation?.panelCount>=1,'Rigged outfit must include a live secondary-cloth panel for '+role+': '+JSON.stringify(instance.clothSimulation));assert.ok(Number.isFinite(instance.clothSimulation.maxDisplacement)&&instance.clothSimulation.maxDisplacement>=0,'Cloth displacement diagnostics must remain finite for '+role);}
  for(const instance of runtimeModels.instances){
    assert.ok(instance.modelHeight>=1.6&&instance.modelHeight<=2.1,'Every active character must fit the expected human height range: '+JSON.stringify({role:instance.role,height:instance.modelHeight}));
    assert.ok(instance.modelMinY>=-.02&&instance.modelMinY<.08,'Every active character must be grounded after outfit fitting: '+JSON.stringify({role:instance.role,minY:instance.modelMinY}));
    assert.ok(instance.rigHierarchy?.valid&&instance.rigHierarchy.checkedRelations>=20,'Every active character must have a connected humanoid bone hierarchy: '+JSON.stringify({role:instance.role,rigHierarchy:instance.rigHierarchy}));
    assert.ok(instance.skinBinding?.meshCount>=1&&instance.skinBinding.vertexCount>0,'Every active character must expose inspected mesh-to-skeleton bindings: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.equal(instance.skinBinding.invalidInfluences,0,'Skin weights must not reference joints outside the skeleton: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.equal(instance.skinBinding.invalidWeights,0,'Skin weights must be finite: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.equal(instance.skinBinding.negativeWeights,0,'Skin weights must be non-negative: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.equal(instance.skinBinding.unweightedVertices,0,'Every skinned vertex must have a valid joint influence: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.equal(instance.skinBinding.nonNormalizedVertices,0,'Every skinned vertex must have normalized weights: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.ok(instance.skinBinding.minWeightSum>=.99&&instance.skinBinding.maxWeightSum<=1.01,'Skin weight sums must stay within 1% of one: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.ok(instance.skinBinding.maxJointIndex<instance.jointCount,'Maximum weighted joint index must be within the character rig: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding,jointCount:instance.jointCount}));
  }
  const goonTints=runtimeModels.instances.filter(item=>['goon-1','goon-2','goon-3'].includes(item.role)).map(item=>item.variantTint);
  assert.equal(new Set(goonTints).size,3,'Each goon must retain a distinct material tint');
  const menuPlayer=runtimeModels.instances.find(item=>item.role==='player');
  assert.equal(menuPlayer.currentAnimation,'idle','Player must enter the real idle state in the menu');
  assert.equal(menuPlayer.resolvedClipName,'idle','Idle must resolve to the shared native clip');
  assert.equal(menuPlayer.activeActionRunning,true,'Idle AnimationAction must be live, not just listed in diagnostics');
  const bikeRiderInstance=runtimeModels.instances.find(item=>item.role==='bike-rider');
  assert.equal(bikeRiderInstance.currentAnimation,'ride','Bike rider must bind the dedicated riding action');
  assert.equal(bikeRiderInstance.activeActionRunning,true,'Bike riding AnimationAction must be live');
  const bossInstance=runtimeModels.instances.find(item=>item.role==='boss-bhura');
  assert.ok(bossInstance.scale&&Math.abs(bossInstance.scale[0]-1.296)<0.002&&Math.abs(bossInstance.scale[1]-1.2096)<0.002&&Math.abs(bossInstance.scale[2]-1.2744)<0.002,'Bhura Bhai runtime scale must honour the profile and manifest body-scale settings: '+JSON.stringify(bossInstance.scale));
  for(const instance of runtimeModels.instances){
    assert.ok(instance.jointCount>=80,'Every active character must use the full Rocketbox biped rig: '+JSON.stringify(instance));
    if(['goon-1','goon-2','goon-3','boss-bhura'].includes(instance.role))assert.equal(instance.key,instance.role,'Each goon/boss must use its dedicated GLB model');
    if(['goon-1','goon-2','goon-3','boss-bhura'].includes(instance.role)){assert.ok(instance.outfit&&instance.outfit.meshCount>=8&&instance.outfit.riggedToBones,'Each goon/boss must wear its own rig-attached clothing overlay: '+JSON.stringify(instance));assert.ok(instance.variantTint,'Goon/boss must have a distinct body tint');}
    if(instance.role==='player'&&instance.key==='arjun'){
       assert.ok(instance.outfit&&instance.outfit.meshCount>=30,'Arjun player must have actual rig-attached streetwear meshes: '+JSON.stringify(instance));
       assert.equal(instance.outfit.riggedToBones,true,'Arjun streetwear must follow the character rig: '+JSON.stringify(instance));
      assert.match(instance.outfit.label,/black oversized skull-back T-shirt/i,'Arjun must wear the requested black skull-back tee');
      assert.ok(instance.outfit.meshCount>=30,'Arjun outfit must contain the separate shirt, print, denim, shoes and accessories meshes');
      assert.ok(instance.outfit.meshNames.some(name=>name.includes('skull-back-print')),'Arjun back skull print mesh must be present');
      assert.ok(instance.outfit.meshNames.some(name=>name.includes('white-trainer')),'Arjun white trainer meshes must be present');
      assert.ok(instance.outfit.meshNames.some(name=>name.includes('wristwatch')),'Arjun wristwatch must be present');
      assert.ok(instance.outfit.meshNames.some(name=>name.includes('silver-neck-chain')),'Arjun silver chain must be present');
      assert.ok(instance.outfit.meshNames.some(name=>name.includes('backpack-main-shell')),'Arjun must wear the rig-mounted canvas backpack');
    }
    assert.ok(instance.nativeAnimations.includes('walk')&&instance.nativeAnimations.includes('turn_left_90'),'Shared native animation clips must bind to '+instance.key);
    assert.ok(instance.proceduralAnimations.includes('run')&&instance.proceduralAnimations.includes('jump')&&instance.proceduralAnimations.includes('slide')&&instance.proceduralAnimations.includes('stumble')&&instance.proceduralAnimations.includes('recovery')&&instance.proceduralAnimations.includes('victory')&&instance.proceduralAnimations.includes('turn_left')&&instance.proceduralAnimations.includes('turn_right'),'Bone-driven action clips must be registered for '+instance.role);
    for(const clip of ['run','jump','slide','stumble'])assert.ok(instance.proceduralTrackCounts[clip]>0,'Animation '+clip+' must contain actual bone tracks for '+instance.role);
  }
  for(const key of ['meera','kabir']){
    const debug=await page.evaluate(key=>window.__LUCKNOW_QA_CREATE_MODEL__?.(key),key);
    assert.ok(debug&&debug.jointCount>=80,'Story player '+key+' must be cloneable from its realistic 80-joint GLB: '+JSON.stringify(debug));
    assert.ok(debug.nativeAnimations.includes('walk')&&debug.proceduralAnimations.includes('turn_right'),'Story player '+key+' must bind native and procedural animations');
    assert.ok(debug.outfit&&debug.outfit.meshCount>=8&&debug.outfit.riggedToBones,'Story player '+key+' must receive its own rig-attached clothing meshes');
  }
  const swState=await page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready;
    const cacheNames=await caches.keys();
    const scriptUrl=registration.active?.scriptURL;
    const scriptResponse=scriptUrl?await fetch(scriptUrl):null;
    const scriptText=scriptResponse?.ok?await scriptResponse.text():'';
    const cacheName=scriptText.match(/const CACHE=['"]([^'"]+)['"]/)?.[1]||null;
    if(!cacheName||!cacheNames.includes(cacheName))return {active:registration.active?.state||null,controlled:!!navigator.serviceWorker.controller,cacheName:null,modelKeys:[]};
    const keys=await (await caches.open(cacheName)).keys();
    return {active:registration.active?.state||null,controlled:!!navigator.serviceWorker.controller,cacheName,modelKeys:keys.map(request=>new URL(request.url).pathname).filter(path=>path.endsWith('.glb'))};
  });
  assert.equal(swState.active,'activated','Service worker should be active');
  assert.equal(swState.controlled,true,'Page should be controlled by the service worker');
  const requiredOfflineModels=[
    '/models/arjun.glb','/models/meera.glb','/models/kabir.glb',
    '/models/goon-1.glb','/models/goon-2.glb','/models/goon-3.glb',
    '/models/bike-rider.glb','/models/boss-bhura.glb',
    '/models/animations/rocketbox-anims-male.glb',
    '/models/animations/rocketbox-anims-female.glb'
  ];
  assert.ok(requiredOfflineModels.every(modelPath=>swState.modelKeys.includes(modelPath)),'All eight character GLBs and both shared animation GLBs must be in the active service-worker cache: '+JSON.stringify(swState));

  await page.locator('#aboutBtn').click();
  assert.ok(await page.locator('#about').isVisible(),'About / Credits screen should open');
  const aboutText=await page.locator('#about').textContent();
  assert.ok(aboutText.includes('vinish.dev')&&aboutText.includes('CC BY 4.0'),'About screen must show vinish.dev CC BY 4.0 attribution');
  await page.locator('#aboutClose').click();
  await page.evaluate(()=>window.__LUCKNOW_QA_UNLOCK_ALL__?.());
  for(const [button,key] of [['shield','meera'],['magnet','kabir'],['rush','arjun']]){
    await page.locator('[data-char="'+button+'"]').click();
    const selected=await page.evaluate(()=>window.__LUCKNOW_QA__?.());
    assert.equal(selected.modelKey,key,'Selecting '+button+' must rebuild the player with '+key+'.');
    assert.equal(selected.profileModelKey,key,'Profile model mapping must match the selected character.');
    assert.ok(selected.modelLoaded&&selected.jointCount>=80,'Selected '+key+' must instantiate its full rig in the live player slot: '+JSON.stringify(selected));
    assert.ok(selected.feetY>=-.02&&selected.feetY<.08,'Selected '+key+' must remain grounded: '+JSON.stringify(selected));
  }

  // Start the real game; skip the first-time tutorial and Level 1 intro.
  await page.locator('#start').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  const cutsceneCanvas=page.locator('#cutscene3d');
  assert.equal(await cutsceneCanvas.getAttribute('data-ready'),'true','Story chapter canvas must be backed by a live Three.js WebGL renderer');
  assert.equal(await cutsceneCanvas.evaluate(canvas=>canvas.parentElement?.classList.contains('has-3d')),true,'CSS silhouette fallback must be replaced by the actual rendered 3D scene');
  const skip=page.locator('[data-cutscene-skip]');
  if(await skip.isVisible().catch(()=>false))await skip.click();
  if(await skip.isVisible().catch(()=>false))await skip.click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true)),true,'Deterministic QA keeps injected collisions live while pausing random obstacle rows');
  await page.screenshot({path:'lucknow-run-mobile-smoke.png',fullPage:false});
  await page.waitForTimeout(500);
  const crowdAfterStart=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.filter(item=>item.role.startsWith('crowd-'))||[]);
  assert.equal(crowdAfterStart.length,12,'All twelve roadside NPCs should instantiate as rigged human models');
  const crowdStates=new Set(crowdAfterStart.map(item=>item.currentAnimation));
  assert.ok(crowdAfterStart.every(item=>item.jointCount>=80&&item.activeActionRunning&&item.nativeAnimations.includes(item.currentAnimation)),'Roadside NPCs must use valid live native rig clips: '+JSON.stringify(crowdAfterStart));
  assert.ok(crowdStates.size>=6&&!crowdStates.has('run'),'Crowd must use at least six distinct idle, walk and social animations instead of a synchronized run cycle: '+JSON.stringify([...crowdStates]));
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SET_DISTANCE__?.(64)),64,'Deterministic chase phase should enter a lane-change window');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.some(item=>/^goon-/.test(item.role)&&['turn_left','turn_right'].includes(item.currentAnimation)&&item.activeActionRunning),null,{timeout:4000});
  const turningGoon=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>/^goon-/.test(item.role)&&['turn_left','turn_right'].includes(item.currentAnimation)));
  assert.ok(turningGoon&&['turn_left_90','turn_right_90'].includes(turningGoon.resolvedClipName),'Pursuit lane changes must bind a real native turn clip: '+JSON.stringify(turningGoon));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.filter(item=>/^goon-/.test(item.role)).every(item=>item.currentAnimation==='run'),null,{timeout:4000});
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_DISTANCE__?.(0));
  assert.ok(await page.locator('#game').isVisible(),'Game canvas should be visible after Level 1 starts');
  const staticBatches=await page.evaluate(()=>window.__LUCKNOW_QA_PERF__?.().staticBatches);
  assert.ok(staticBatches?.segments===6&&staticBatches.sourceMeshes>0&&staticBatches.batches>0&&staticBatches.sourceMeshes>staticBatches.batches,'All six static street segments must collapse repeated static geometry into instanced batches: '+JSON.stringify(staticBatches));
  await page.waitForFunction(()=>document.querySelector('#fpsMonitor')?.textContent.startsWith('FPS '),null,{timeout:5000});
  const fpsSample=await page.locator('#fpsMonitor').textContent();
  assert.match(fpsSample,/FPS\s+\d+\s+·\s+\d+\.\d+\s+ms/,'FPS monitor should report measured frame rate and frame time');
  console.log('390×844 mobile software-renderer FPS sample:',fpsSample);
  const graphicsInitial=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.ok(graphicsInitial?.ready&&graphicsInitial.bloomEnabled&&graphicsInitial.colorGradeEnabled,'Cinematic post-processing and color grading must initialize: '+JSON.stringify(graphicsInitial));
  assert.ok(graphicsInitial.fogEnabled&&graphicsInitial.fogLayers>=3&&graphicsInitial.volumetricBeams>=12,'Atmospheric fog layers and streetlight scattering beams must be active: '+JSON.stringify(graphicsInitial));
   assert.deepEqual(graphicsInitial.fogDepths,[22,49,76],'Atmospheric fog density must be layered by increasing camera depth');
  if(graphicsInitial.postFrames===0)console.error('Graphics render failure context:',JSON.stringify({pageErrors,consoleErrors,requestFailures,badResponses}));
  assert.ok(graphicsInitial.postFrames>0,'The game must render through the post-processing pipeline: '+JSON.stringify(graphicsInitial));
  const environmentSurfaces=graphicsInitial.environmentSurfaces||{};
  assert.deepEqual(Object.keys(environmentSurfaces).sort(),['asphalt','brick','concrete','metal','plaster','timber'],'All six free procedural environment surfaces, including brushed metal, must initialize: '+JSON.stringify(environmentSurfaces));
  for(const [name,maps] of Object.entries(environmentSurfaces))assert.ok(maps.albedo&&maps.roughness&&maps.normal,'Every '+name+' surface must have albedo, roughness and normal maps: '+JSON.stringify(maps));
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_GRAPHICS__?.('high'));
  const rainyGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(5));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GRAPHICS__?.().reflectionFrames>0,null,{timeout:5000});
  const wetGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.ok(rainyGraphics?.reflectionEnabled&&wetGraphics?.rainVisible&&wetGraphics?.wetRoad,'Rain must enable rain particles and wet PBR road response: '+JSON.stringify(wetGraphics));
  assert.ok(wetGraphics.wetRoadPhysicalMaterial&&wetGraphics.wetRoadClearcoat>=.8&&wetGraphics.wetRoadClearcoatRoughness<=.08&&wetGraphics.wetRoadMetalness<=.06,'High quality wet asphalt must use a clear-coated, low-metalness physical material: '+JSON.stringify(wetGraphics));
   assert.equal(wetGraphics.rainStyle,'screen-space-streaks','Rain particles must render as tapered streaks rather than round point sprites');
   assert.ok(wetGraphics.rainParticleCount>=260,'Rain streak system must allocate the quality-tier particle budget: '+JSON.stringify(wetGraphics));
  assert.ok(wetGraphics.reflectionFrames>0&&!wetGraphics.reflectionPending,'Rain transition must immediately complete a first planar reflection refresh: '+JSON.stringify(wetGraphics));
  assert.equal(wetGraphics.sceneTargetWidth,Math.floor(wetGraphics.renderWidth*.74*.84),'High-quality rain must use the quality-scaled wet scene target');
  assert.equal(wetGraphics.reflectionTargetWidth,Math.floor(wetGraphics.sceneTargetWidth*.52),'Rain transition must resize the planar reflection target with the scene target');
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(0));
  const dryGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.equal(dryGraphics.weather,0,'Weather reset must restore the dry state');
  assert.equal(dryGraphics.sceneTargetWidth,Math.floor(dryGraphics.renderWidth*.74),'High-quality dry mode must use the high-tier scene target');
  assert.equal(dryGraphics.reflectionTargetWidth,Math.floor(dryGraphics.sceneTargetWidth*.52),'Dry transition must resize the planar reflection target with the scene target');
  const previousReflectionFrames=dryGraphics.reflectionFrames;
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(5));
  await page.waitForFunction(previous=>window.__LUCKNOW_QA_GRAPHICS__?.().reflectionFrames>previous,previousReflectionFrames,{timeout:5000});
  const wetAgainGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.equal(wetAgainGraphics.sceneTargetWidth,Math.floor(wetAgainGraphics.renderWidth*.74*.84),'A second rain transition must reapply the high-tier wet scene target');
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(0));
  const mediumGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_SET_GRAPHICS__?.('medium'));
  const mediumWet=await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(5));
  assert.equal(mediumWet.wetRoadPhysicalMaterial,false,'Medium quality must use the lighter MeshStandardMaterial path');
  assert.equal(mediumWet.wetRoadClearcoat,0,'Medium quality must avoid the premium clearcoat shader cost while retaining wet asphalt');
  assert.ok(mediumWet.wetRoad&&mediumWet.wetRoadMetalness<=.06&&mediumWet.reflectionEnabled,'Medium quality must retain normal/roughness maps, wet response and planar reflections');
  assert.equal(mediumWet.quality,'medium','Medium preset must reach the bloom renderer');
  assert.equal(mediumWet.sceneTargetWidth,Math.floor(mediumWet.renderWidth*.66*.84),'Medium preset must use its quality-scaled wet target');
  assert.ok(mediumWet.bloomStrength>0&&mediumWet.bloomStrength<.46,'Medium bloom must be restrained below High');
  assert.ok(mediumWet.windowEmission.every(value=>value>0)&&mediumWet.signboardEmission.every(value=>value>0),'Night stage must emissively light existing windows and Hindi shop signs');
  const lowGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_SET_GRAPHICS__?.('low'));
  assert.equal(lowGraphics.quality,'low','Low preset must reach the post-process renderer');
  assert.equal(lowGraphics.sceneTargetWidth,Math.floor(lowGraphics.renderWidth*.50*.84),'Low preset must use the lowest wet render target scale');
  assert.equal(lowGraphics.bloomStrength,.14,'Low preset must use minimal bloom strength');
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_GRAPHICS__?.('medium'));
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(0));

  // The player must remain inside the portrait camera frustum in all three lanes.
  const projection=()=>page.evaluate(()=>window.__LUCKNOW_QA__?.());
  const pressGameKey=key=>page.evaluate(key=>window.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true})),key);
  const centerProjection=await projection();
  console.log('PLAYER MODEL DEBUG:',JSON.stringify(centerProjection));
  assert.ok(centerProjection&&Math.abs(centerProjection.x)<0.12&&Math.abs(centerProjection.y)<0.95,'Center-lane player should be visible near the horizontal midpoint: '+JSON.stringify(centerProjection));
  assert.equal(centerProjection.visible,true,'Player root must remain visible');
  assert.equal(centerProjection.modelLoaded,true,'A rigged GLB must be active for the player');
  assert.ok(centerProjection.modelHeight>=1.6&&centerProjection.modelHeight<=2.1,'Player model height must remain within the mobile runner scale: '+JSON.stringify(centerProjection));
  assert.ok(centerProjection.jointCount>=80,'Player must use the full Rocketbox humanoid rig: '+JSON.stringify(centerProjection));
  assert.equal(centerProjection.modelKey,'arjun','Default Arjun profile must use the casual-man GLB');
  assert.equal(centerProjection.profileModelKey,'arjun','Default selected profile must map to casual-man');
  for(const clip of ['idle','walk','turn_left_90','turn_right_90'])assert.ok(centerProjection.nativeAnimations.includes(clip),'Shared Rocketbox animation clip missing: '+clip);
  for(const clip of ['run','jump','slide','stumble','fall','catch','recovery'])assert.ok(centerProjection.proceduralAnimations.includes(clip),'Procedural player animation missing: '+clip+' DEBUG '+JSON.stringify(centerProjection));
  assert.ok(centerProjection.feetY>=-0.02&&centerProjection.feetY<0.08,'Player feet must stay on the road instead of below or above it: '+JSON.stringify(centerProjection));
  assert.ok(Math.abs(centerProjection.cameraX-centerProjection.worldX)<0.02,'Camera must track the player X position: '+JSON.stringify(centerProjection));
  await pressGameKey('ArrowLeft');
  try { await page.waitForFunction(()=>{const state=window.__LUCKNOW_QA__?.();return state?.lane===0&&state.currentAnimation==='turn_left';},null,{timeout:6000}); } catch(error) { throw new Error('Left lane input/turn animation failed: '+JSON.stringify(await projection())+'; '+error.message); }
  const leftProjection=await projection();
  assert.equal(leftProjection.lane,0,'Left swipe/key should select the left lane');
  assert.equal(leftProjection.currentAnimation,'turn_left','A left-lane transition must play the left-turn animation');
  assert.ok(Math.abs(leftProjection.x)<0.12&&Math.abs(leftProjection.y)<0.95,'Left-lane player must stay centred and visible in the mobile camera: '+JSON.stringify(leftProjection));
  assert.ok(Math.abs(leftProjection.cameraX-leftProjection.worldX)<0.02,'Camera must follow the left lane without cropping: '+JSON.stringify(leftProjection));
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_CLEAR_INPUT__?.()),true,'QA keyboard fixture should reset lane debounce before the first right turn');
  await pressGameKey('ArrowRight');
  await page.waitForFunction(()=>window.__LUCKNOW_QA__?.().lane===1,null,{timeout:6000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_CLEAR_INPUT__?.()),true,'QA keyboard fixture should reset lane debounce before the second right turn');
  await pressGameKey('ArrowRight');
  try {
    await page.waitForFunction(()=>{const state=window.__LUCKNOW_QA__?.();return state?.lane===2&&state.currentAnimation==='turn_right';},null,{timeout:8000});
  } catch(error) {
    throw new Error('Right lane input/turn animation failed: '+JSON.stringify(await projection())+'; '+error.message);
  }
  const rightProjection=await projection();
  assert.equal(rightProjection.lane,2,'Right swipe/key should select the right lane');
  assert.equal(rightProjection.currentAnimation,'turn_right','A right-lane transition must play the right-turn animation');
  assert.ok(Math.abs(rightProjection.x)<0.12&&Math.abs(rightProjection.y)<0.95,'Right-lane player must stay centred and visible in the mobile camera: '+JSON.stringify(rightProjection));
  assert.ok(Math.abs(rightProjection.cameraX-rightProjection.worldX)<0.02,'Camera must follow the right lane without cropping: '+JSON.stringify(rightProjection));
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_CLEAR_INPUT__?.()),true,'QA keyboard fixture should start outside the prior lane debounce window');
  await pressGameKey('ArrowLeft');
  await page.waitForFunction(()=>{const state=window.__LUCKNOW_QA__?.();return state?.lane===1&&state.currentAnimation==='turn_left';},null,{timeout:5000});
  const returnCenter=await projection();
  assert.equal(returnCenter.lane,1,'The runner should return to the centre lane');
  assert.ok(Math.abs(returnCenter.x)<0.12,'Centre return should remain horizontally centred: '+JSON.stringify(returnCenter));
  // Reset only the QA input buffer/debounce before injecting synthetic touch events.
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_CLEAR_INPUT__?.()),true,'QA pointer fixtures should start outside the prior keyboard debounce window');
  // Exercise the real canvas pointer gesture path in both directions.
  await page.evaluate(()=>{
    const canvas=document.querySelector('#game'),rect=canvas.getBoundingClientRect();
    const x=rect.left+rect.width*.5,y=rect.top+rect.height*.58;
    const send=(type,clientX,id)=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,isPrimary:true,pointerType:'touch',clientX,clientY:y}));
    send('pointerdown',x,71);send('pointerup',x-55,71);
  });
  await page.waitForFunction(()=>window.__LUCKNOW_QA__?.().lane===0,null,{timeout:5000});
  await page.waitForTimeout(220); // Let the 60ms lane debounce expire before the opposite swipe.
  await page.evaluate(()=>{
    const canvas=document.querySelector('#game'),rect=canvas.getBoundingClientRect();
    const x=rect.left+rect.width*.5,y=rect.top+rect.height*.58;
    const send=(type,clientX,id)=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,isPrimary:true,pointerType:'touch',clientX,clientY:y}));
    send('pointerdown',x,72);send('pointerup',x+55,72);
  });
  await page.waitForFunction(()=>window.__LUCKNOW_QA__?.().lane===1,null,{timeout:5000});
  // Vertical touch swipes must trigger jump and slide gameplay states too.
  await page.evaluate(()=>{
    const canvas=document.querySelector('#game'),rect=canvas.getBoundingClientRect();
    const x=rect.left+rect.width*.5,y=rect.top+rect.height*.58;
    canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:73,isPrimary:true,pointerType:'touch',clientX:x,clientY:y}));
    canvas.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:73,isPrimary:true,pointerType:'touch',clientX:x,clientY:y-55}));
  });
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='jump',null,{timeout:5000});
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});
  await page.evaluate(()=>{
    const canvas=document.querySelector('#game'),rect=canvas.getBoundingClientRect();
    const x=rect.left+rect.width*.5,y=rect.top+rect.height*.58;
    canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:74,isPrimary:true,pointerType:'touch',clientX:x,clientY:y}));
    canvas.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:74,isPrimary:true,pointerType:'touch',clientX:x,clientY:y+55}));
  });
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='slide',null,{timeout:5000});
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:2000});

  // Gameplay-driven animation verification: these are real input/collision paths, not forced animation overrides.
  const livePlayer=()=>page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player'));
  const changedPose=(before,after)=>Object.keys(before||{}).some(name=>{
    const a=before[name],b=after?.[name];
    return Array.isArray(a)&&Array.isArray(b)&&a.some((value,index)=>Math.abs(value-b[index])>0.0001);
  });
  let liveAction=await livePlayer();
  assert.equal(liveAction.currentAnimation,'run','Gameplay must switch the player to run');
  assert.equal(liveAction.resolvedClipName,'walk','Run must resolve to the native Rocketbox walk clip');
  assert.equal(liveAction.activeActionRunning,true,'Native walk action must be actively evaluated during gameplay');
  const runPose=liveAction.bonePose;
  await page.waitForTimeout(180);
  liveAction=await livePlayer();
  assert.ok(changedPose(runPose,liveAction.bonePose),'Native walk/run must visibly animate the rig bones over time');

  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='jump',null,{timeout:1500});
  const jumpPose=(await livePlayer()).bonePose;
  await page.waitForTimeout(500);
  assert.ok(changedPose(jumpPose,(await livePlayer()).bonePose),'Gameplay jump input must move the rig, not only change the state label');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});

  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='slide',null,{timeout:1500});
  const slidePose=(await livePlayer()).bonePose;
  await page.waitForTimeout(500);
  assert.ok(changedPose(slidePose,(await livePlayer()).bonePose),'Gameplay slide input must move the rig, not only change the state label');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});

  const liveGame=()=>page.evaluate(()=>window.__LUCKNOW_QA_GAME__?.());
  const coinBaseline=(await liveGame()).runCoins;
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_COIN__?.()),true,'Coin fixture should spawn in the current lane');
  await page.waitForFunction(before=>window.__LUCKNOW_QA_GAME__?.().runCoins>before,coinBaseline,{timeout:6000});
  assert.equal((await liveGame()).runCoins,coinBaseline+1,'Collecting a coin must increment the run wallet');
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_PICKUP__?.('score')),true,'Score pickup fixture should spawn in the current lane');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAME__?.().doubleScore>0,null,{timeout:6000});
  assert.ok((await liveGame()).doubleScore>0,'Score pickup must activate its timed double-score effect');

  await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('branch'));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='stumble',null,{timeout:2000});
  const stumblePose=(await livePlayer()).bonePose;
  await page.waitForTimeout(500);
  assert.ok(changedPose(stumblePose,(await livePlayer()).bonePose),'Collision-driven stumble must deform the live rig');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='recovery',null,{timeout:8000});
  assert.equal((await livePlayer()).activeActionRunning,true,'Collision recovery must run as an active AnimationAction');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});

  // A second collision inside the five-second hit window must take the gameplay catch path.
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WALLET__?.(0));
  await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('branch'));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='catch',null,{timeout:2500});
  assert.equal((await livePlayer()).resolvedClipName,'catch','A caught run must resolve to the catch clip');
  await page.locator('#restart').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  const restartSkip=page.locator('[data-cutscene-skip]');
  if(await restartSkip.isVisible().catch(()=>false))await restartSkip.click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true)),true,'Deterministic QA keeps injected collisions live while pausing random obstacle rows');
  const restartedPlayer=await projection();
  assert.equal(restartedPlayer.lane,1,'Restart must reset the player to the centre lane');
  assert.equal(restartedPlayer.currentAnimation,'run','Restart must restore the gameplay run animation');

  // Exercise native and procedural states through the QA-only override, independent of collision/game-over timing.
  // Exercise every native and procedural animation state on the 80-joint player rig.
  for(const name of ['idle','walk','run','jump','slide','stumble','fall','catch','recovery','victory','turn_left','turn_right']){
    const ok=await page.evaluate(name=>window.__LUCKNOW_QA_ANIMATE__?.(name),name);
    assert.equal(ok,true,'Animation action must resolve and bind: '+name);
    await page.waitForTimeout(90);
    const state=await projection();
    assert.equal(state.currentAnimation,name,'AnimationMixer must switch to '+name);
  }
  await page.evaluate(()=>window.__LUCKNOW_QA_ANIMATE__?.('run'));
  await page.waitForTimeout(75);
  await page.evaluate(()=>window.__LUCKNOW_QA_ANIMATE__?.('jump'));
  await page.waitForTimeout(65);
  const blendMidpoint=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player'));
  const runBlend=blendMidpoint?.animationActions?.run?.weight??0;
  const jumpBlend=blendMidpoint?.animationActions?.jump?.weight??0;
  assert.ok(runBlend>0.02&&runBlend<.98&&jumpBlend>0.02&&jumpBlend<.98,'Run→jump transition must overlap both action weights during the 140ms cross-fade: '+JSON.stringify(blendMidpoint?.animationActions));
  await page.waitForFunction(()=>{
    const actions=window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.animationActions||{};
    return (actions.jump?.weight??0)>.98&&Object.entries(actions).filter(([name])=>name!=='jump').every(([,action])=>action.weight<.02);
  },null,{timeout:5000});
  const blendSettled=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player'));
  assert.ok((blendSettled?.animationActions?.run?.weight??1)<.02&&(blendSettled?.animationActions?.jump?.weight??0)>.98,'Cross-fade must settle to jump after all prior actions fade out: '+JSON.stringify(blendSettled?.animationActions));
  await page.evaluate(()=>window.__LUCKNOW_QA_AUTO_ANIMATE__?.());
  const viewportSamples=[];
  for(const viewport of [{name:'360×800 portrait',width:360,height:800},{name:'390×844 portrait',width:390,height:844},{name:'844×390 landscape',width:844,height:390},{name:'1280×800 desktop',width:1280,height:800}]){
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await page.waitForTimeout(1250); // collect at least one complete one-second FPS window after resize
    const sample=await page.evaluate(()=>{const rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};return {perf:window.__LUCKNOW_QA_PERF__?.(),canvas:rect(document.querySelector('#game')),hud:rect(document.querySelector('.hud')),tray:rect(document.querySelector('.powers')),buttons:[...document.querySelectorAll('.powers .power')].map(rect),viewport:{width:innerWidth,height:innerHeight}};});
    assert.equal(sample.buttons.length,7,viewport.name+' must retain all seven power buttons');
    for(const [label,box] of [['canvas',sample.canvas],['HUD',sample.hud],['power tray',sample.tray],...sample.buttons.map((box,index)=>['power '+index,box])]){
      assert.ok(box.left>=-1&&box.top>=-1&&box.right<=viewport.width+1&&box.bottom<=viewport.height+1,viewport.name+' '+label+' must stay inside viewport: '+JSON.stringify(box));
    }
    assert.ok(Math.abs(sample.canvas.width-viewport.width)<=1&&Math.abs(sample.canvas.height-viewport.height)<=1,viewport.name+' canvas CSS size must follow viewport: '+JSON.stringify(sample.canvas));
    assert.ok(sample.perf?.drawingBufferWidth>0&&sample.perf?.drawingBufferHeight>0,viewport.name+' must have a non-empty WebGL drawing buffer');
    assert.ok(Math.abs(sample.perf.canvasWidth-sample.perf.drawingBufferWidth)<=1&&Math.abs(sample.perf.canvasHeight-sample.perf.drawingBufferHeight)<=1,viewport.name+' canvas backing store must match drawing buffer');
    assert.ok(sample.perf.fps>0&&sample.perf.frameTimeMs>0,viewport.name+' must expose measured FPS/frame time: '+JSON.stringify(sample.perf));
    assert.ok(sample.perf.drawCalls>0&&sample.perf.triangles>0,viewport.name+' must report real Three.js draw/triangle counters: '+JSON.stringify(sample.perf));
    assert.ok(sample.perf.shaderPrograms>0,viewport.name+' must report active compiled shader programs: '+JSON.stringify(sample.perf));
    assert.ok(Math.abs(sample.perf.renderTargets.sceneWidth-Math.floor(sample.perf.drawingBufferWidth*.66))<=1,viewport.name+' scene render target must resize with the drawing buffer: '+JSON.stringify(sample.perf.renderTargets));
    assert.ok(Math.abs(sample.perf.renderTargets.reflectionWidth-Math.floor(sample.perf.renderTargets.sceneWidth*.52))<=1,viewport.name+' reflection target must resize with the scene target: '+JSON.stringify(sample.perf.renderTargets));
    const projectionState=await projection();
    assert.ok(Math.abs(projectionState.x)<0.12&&Math.abs(projectionState.y)<0.95,viewport.name+' camera framing must keep player visible: '+JSON.stringify(projectionState));
    viewportSamples.push({name:viewport.name,fps:sample.perf.fps,frameTimeMs:sample.perf.frameTimeMs,renderPixelRatio:sample.perf.renderPixelRatio,adaptivePixelScale:sample.perf.adaptivePixelScale,shadows:sample.perf.adaptiveShadows,drawCalls:sample.perf.drawCalls,triangles:sample.perf.triangles,shaderPrograms:sample.perf.shaderPrograms,geometries:sample.perf.rendererMemory.geometries,textures:sample.perf.rendererMemory.textures,particles:sample.perf.particles,renderTargets:sample.perf.renderTargets});
  }
  // Pause world streaming before comparing GPU resource counts; otherwise normal gameplay
  // can spawn the next roadside segment while the resize sample is being collected.
  await page.locator('#pauseBtn').click();
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.waitForTimeout(120);
  const memoryBaseline=await page.evaluate(()=>window.__LUCKNOW_QA_PERF__?.());
  // Repeat a prior orientation while simulation is paused to isolate resize-related GPU growth.
  await page.setViewportSize({width:360,height:800});
  await page.waitForTimeout(1250);
  const repeatedPerf=await page.evaluate(()=>window.__LUCKNOW_QA_PERF__?.());
  assert.ok(repeatedPerf.rendererMemory.geometries<=memoryBaseline.rendererMemory.geometries+1,'Repeated paused viewport resize must not keep allocating GPU geometries: '+JSON.stringify({before:memoryBaseline.rendererMemory.geometries,after:repeatedPerf.rendererMemory.geometries}));
  assert.ok(repeatedPerf.rendererMemory.textures<=memoryBaseline.rendererMemory.textures+1,'Repeated paused viewport resize must not keep allocating GPU textures: '+JSON.stringify({before:memoryBaseline.rendererMemory.textures,after:repeatedPerf.rendererMemory.textures}));
  console.log('Repeated paused-resize GPU memory stability:',JSON.stringify({before:{geometries:memoryBaseline.rendererMemory.geometries,textures:memoryBaseline.rendererMemory.textures},after:{geometries:repeatedPerf.rendererMemory.geometries,textures:repeatedPerf.rendererMemory.textures}}));
  await page.locator('#resumeBtn').click();
  await page.waitForFunction(()=>document.querySelector('#pause')?.classList.contains('hidden'),null,{timeout:5000});
  console.log('Portrait, landscape and desktop viewport performance samples (Playwright Chromium + SwiftShader software renderer; not physical devices):',JSON.stringify(viewportSamples));

  // Full map pauses the game, close returns to the pause dialog, Resume returns to play.
  await page.locator('#mapPanel').click();
  await page.waitForSelector('#mapOverlay:not(.hidden)',{timeout:5000});
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.locator('#mapCloseBtn').click();
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.locator('#resumeBtn').click();
  await page.waitForFunction(()=>document.querySelector('#pause')?.classList.contains('hidden'),null,{timeout:5000});

  // Exercise the three in-game power buttons and timers.
  await page.locator('#rushBtn').click();
  await page.waitForFunction(()=>document.querySelector('#rushStatus')?.textContent.includes('DASH'),null,{timeout:6000});
  await page.locator('#shieldBtn').click();
  await page.waitForFunction(()=>document.querySelector('#shieldStatus')?.textContent.includes('ON'),null,{timeout:6000});
  await page.locator('#magnetBtn').click();
  await page.waitForFunction(()=>document.querySelector('#magnetStatus')?.textContent.includes('ON'),null,{timeout:6000});
  const magnetCoinsBefore=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins);
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_COIN__?.(1,-2)),true,'An adjacent-lane coin should enter the live Magnet test');
  await page.waitForFunction(before=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins===before+1,magnetCoinsBefore,{timeout:8000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins),magnetCoinsBefore+1,'Magnet must pull an adjacent-lane coin into the player and collect it');
  // HUD audio settings must work while the pause/menu overlays are closed.
  await page.locator('#musicVolume').evaluate(element=>{element.value='0.31';element.dispatchEvent(new Event('input',{bubbles:true}));});
  let audioSettings=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}').settings);
  assert.ok(Math.abs(audioSettings.musicVolume-.31)<.001,'Music volume setting must persist');
  await page.locator('#muteAudioBtn').click();
  audioSettings=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}').settings);
  assert.equal(audioSettings.muted,true,'Mute toggle must persist its state');
  assert.equal(await page.locator('#muteAudioBtn').getAttribute('aria-label'),'Unmute game audio');
  await page.locator('#muteAudioBtn').click();
  audioSettings=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}').settings);
  assert.equal(audioSettings.muted,false,'Unmute toggle must persist its state');

  // All four Shadow abilities must activate in the live run and enter cooldown.
  const gapBeforePulse=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.().__runtime.enemyGap);
  await page.locator('#darkPulseBtn').click();
  let powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.darkPulse?.active,true,'Dark Pulse must activate from its real HUD button');
  assert.ok(powerState.__runtime.enemyGap>gapBeforePulse,'Dark Pulse must push the goon chase gap backward');
  assert.equal(await page.locator('#darkPulseBtn').isDisabled(),true,'Dark Pulse must enter cooldown after activation');

  await page.locator('#phantomDecoyBtn').click();
  powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.phantomDecoy?.active,true,'Phantom Decoy must activate from its real HUD button');
  assert.equal(powerState.__runtime.decoyVisible,true,'Phantom Decoy must create a visible 3D decoy effect');
  assert.notEqual(powerState.__runtime.decoyLane,powerState.__runtime.target,'Phantom Decoy must divert the goons to a different lane');

  await page.locator('#shadowVeilBtn').click();
  powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.shadowVeil?.active,true,'Shadow Veil must activate from its real HUD button');

  await page.locator('#shadowKingBtn').click();
  powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.shadowKing?.active,true,'Shadow King must activate from its real HUD button');
  assert.equal(powerState.__runtime.enemyGap,23,'Shadow King must push the pursuit safely to its maximum distance');
  assert.ok(powerState.__runtime.goonsVisible.every(visible=>visible===false),'Shadow King must freeze the three visible goons during its active window');

  await page.locator('#pauseBtn').click();
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.locator('#resumeBtn').click();
  await page.waitForFunction(()=>document.querySelector('#pause')?.classList.contains('hidden'),null,{timeout:5000});
  await page.locator('#pauseBtn').click();
  await page.locator('#pauseHome').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:5000});

  // Upgrade purchases must be sequential, affordable, and persisted.
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WALLET__?.(10000));
  await page.locator('[data-upgrade="1"]').click();
  let upgradeState=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(upgradeState.powerUpgrade,1,'Upgrade 1 should purchase successfully');
  assert.equal(upgradeState.wallet,9500,'Upgrade 1 must deduct 500 coins');
  await page.locator('[data-upgrade="3"]').click();
  upgradeState=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(upgradeState.powerUpgrade,1,'Skipping upgrade level 2 must not unlock level 3');
  await page.locator('[data-upgrade="2"]').click();
  await page.locator('[data-upgrade="3"]').click();
  upgradeState=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(upgradeState.powerUpgrade,3,'Sequential purchases should unlock upgrade level 3');

  // Check graphics preset changes and persisted preference.
  for(const quality of ['low','medium','high'])await page.locator('#graphicsQuality').selectOption(quality);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(saved.settings?.graphics,'high','Graphics quality selection must persist');


  // Complete Level 1 through the live distance/update loop and verify saved progression.
  await page.locator('#start').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  await page.locator('[data-cutscene-skip]').click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true)),true,'Deterministic QA keeps injected collisions live while pausing random obstacle rows');
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SET_PROGRESS__?.(799.9)),799.9,'QA campaign distance fixture must target the current level');
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  await page.locator('[data-cutscene-skip]').click();
  await page.waitForSelector('#over:not(.hidden)',{timeout:10000});
  const campaignSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(campaignSave.level,2,'Completing Level 1 must unlock Level 2');
  assert.ok(campaignSave.levelStars?.[0]>=1,'Campaign completion must persist at least one star');
  await page.locator('#home').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:5000});

  // Load each saved campaign level directly and verify its own localized intro appears.
  const levelMoods=['सुबह','दिन','दोपहर','शाम','रात','बारिश'];
  const levelScenes=['station','market','old-city','heritage','night','rain-boss'];
  for(let level=1;level<=6;level++){
    await page.evaluate(level=>{
      const save=JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}');
      save.level=level;save.tutorialSeen=true;
      localStorage.setItem('lucknow-run-v1',JSON.stringify(save));
    },level);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:90000});
    await page.waitForSelector('#menu:not(.hidden)',{timeout:15000});
    await page.locator('#start').click();
    await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
    const subtitle=await page.locator('[data-cutscene-subtitle]').textContent();
    assert.ok(subtitle.includes(levelMoods[level-1]),'Level '+level+' should show its correct authored mood, got: '+subtitle);
    assert.equal(await page.locator('[data-cutscene-scene]').getAttribute('data-cutscene-scene'),levelScenes[level-1],'Level '+level+' must select its own authored 3D diorama scene');
    assert.equal(await page.locator('#cutscene3d').getAttribute('data-ready'),'true','Level '+level+' 3D scene renderer must remain initialized');
    await page.locator('[data-cutscene-skip]').click();
    await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:10000});
    await page.locator('#pauseBtn').click();
    await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
    await page.locator('#pauseHome').click();
    await page.waitForSelector('#menu:not(.hidden)',{timeout:5000});
  }

  // Offline reload: all models should already be served from the active SW cache.
  const cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await page.reload({waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:90000});
  await page.waitForSelector('#menu:not(.hidden)',{timeout:15000});
  const offlineModels=await page.evaluate(async()=>{
    const keys=['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura'];
    const result=[];
    for(const key of keys){const response=await fetch('./models/'+key+'.glb');result.push({key,ok:response.ok,status:response.status});}
    return result;
  });
  assert.ok(offlineModels.every(item=>item.ok),'All eight model GLBs must load through the service-worker cache offline');
  const offlineSupport=await page.evaluate(async()=>{
    const paths=['./meshopt_decoder.module.js','./models/animations/rocketbox-anims-male.glb','./models/animations/rocketbox-anims-female.glb','./models/LICENSE-ROCKETBOX.md','./shadow-powers.js','./cinematic-scenes.js'];
    const entries=[];for(const path of paths){const response=await fetch(path);entries.push({path,ok:response.ok,status:response.status});}return entries;
  });
  assert.ok(offlineSupport.every(item=>item.ok),'Decoder, animation GLBs and Microsoft licence must load offline: '+JSON.stringify(offlineSupport));
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});

  // Exercise the fall state through a real traffic collision in a fresh run.
  await page.locator('#start').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  const finalSkip=page.locator('[data-cutscene-skip]');
  if(await finalSkip.isVisible().catch(()=>false))await finalSkip.click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true)),true,'Deterministic QA keeps injected collisions live while pausing random obstacle rows');
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WALLET__?.(0));
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SET_DISTANCE__?.(260)),260,'Level 6 should advance to the boss encounter threshold');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().boss.started&&window.__LUCKNOW_QA_GAMEPLAY__?.().boss.visible,null,{timeout:15000});
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().boss.warnings>0,null,{timeout:20000});
  const bossAnimation=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='boss-bhura'));
  assert.equal(bossAnimation.currentAnimation,'throw','Bhura Bhai must play the rigged throw action during a drum warning');
  assert.equal(bossAnimation.resolvedClipName,'throw','Boss throw must resolve to its procedural bone clip');
  assert.equal(bossAnimation.activeActionRunning,true,'Boss throw AnimationAction must be live during its telegraph');
  const bossBeforePower=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.());
  assert.equal(bossBeforePower.level,6,'Bhura Bhai encounter must only spawn in the final campaign stage');
  assert.equal(bossBeforePower.boss.passes,0,'Boss encounter must begin before any pass is counted');
  assert.ok(bossBeforePower.boss.warnings>0,'Boss must telegraph a live warning before the counter-power activates');
  await page.locator('#shadowKingBtn').click();
  const bossAfterPower=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.());
  assert.equal(bossAfterPower.boss.started,true,'Shadow King must not cancel the boss encounter');
  assert.equal(bossAfterPower.boss.warnings,0,'Shadow King must clear active boss warning hazards');
  assert.equal((await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.().shadowKing.active)),true,'Shadow King must activate while the boss is present');
  for(let pass=1;pass<=3;pass++){
    await page.waitForFunction(()=>window.__LUCKNOW_QA_GAME__?.().bossVisible,null,{timeout:15000});
    assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_BOSS_PASS__?.()),true,'Boss pass '+pass+' should be accepted while Bhura Bhai is active');
    await page.waitForFunction(expected=>window.__LUCKNOW_QA_GAME__?.().bossPasses===expected,pass,{timeout:7000});
  }
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAME__?.().bossDefeated,null,{timeout:5000});
  const defeatedBoss=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='boss-bhura'));
  assert.equal(defeatedBoss.currentAnimation,'victory','Boss must play a visible victory pose after the third pass');
  await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('auto'));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='fall',null,{timeout:6000});
  const fallPlayer=await livePlayer();
  assert.equal(fallPlayer.resolvedClipName,'fall','Traffic collision must resolve to the fall clip');

  // Enter the real GIS free-roam viewport and verify district GeoJSON becomes a live 3D scene.
  await page.locator('#pauseBtn').click();
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.locator('#pauseHome').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:7000});
  await page.waitForSelector('#cityExplorerBtn',{timeout:5000});
  await page.locator('#cityExplorerBtn').click();
  await page.waitForFunction(
    ()=>/^Loaded zone-/.test(document.querySelector('#cityExplorerStatus')?.textContent||''),
    null,
    {timeout:120000}
  );
  const cityExplorerSmoke=await page.evaluate(()=>{
    const canvas=document.querySelector('#cityExplorerCanvas');
    const status=document.querySelector('#cityExplorerStatus')?.textContent||'';
    return {
      visible:!!canvas&&!document.querySelector('#cityExplorerOverlay')?.classList.contains('hidden'),
      width:canvas?.clientWidth||0,
      height:canvas?.clientHeight||0,
      drawingBufferWidth:canvas?.width||0,
      drawingBufferHeight:canvas?.height||0,
      status,
      webgl2:!!canvas?.getContext('webgl2')
    };
  });
  assert.equal(cityExplorerSmoke.visible,true,'Free-roam viewport must open over the menu');
  assert.ok(cityExplorerSmoke.width>100&&cityExplorerSmoke.height>100,'Free-roam canvas must occupy the mobile viewport');
  assert.ok(cityExplorerSmoke.drawingBufferWidth>0&&cityExplorerSmoke.drawingBufferHeight>0,'Three.js must allocate a live drawing buffer');
  assert.ok(cityExplorerSmoke.webgl2,'Three.js must establish WebGL2 for the streamed city');
  assert.ok(/buildings/.test(cityExplorerSmoke.status)&&/roads/.test(cityExplorerSmoke.status),'A district must report loaded building and road geometry: '+cityExplorerSmoke.status);
  console.log('Mobile free-roam GIS smoke:',JSON.stringify(cityExplorerSmoke));
  await page.locator('#cityExplorerClose').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:7000});

  assert.equal(pageErrors.length,0,'No uncaught page errors: '+pageErrors.join(' | '));
  assert.equal(consoleErrors.length,0,'No browser console errors: '+consoleErrors.join(' | '));
  assert.equal(requestFailures.length,0,'No failed browser requests: '+JSON.stringify(requestFailures));
  assert.equal(badResponses.length,0,'No local game asset responses may fail: '+JSON.stringify(badResponses));
  console.log('Browser QA PASS: mobile viewport startup, GLB fetch, SW precache, tutorial/Level 1, full-map pause, map close/resume, Rush/Shield/Magnet timers, pause/home, graphics presets/save and offline reload.');
  console.log('Console/resource diagnostics:',JSON.stringify({pageErrors,consoleErrors,requestFailures,badResponses}));
  console.log('GLB checks:',JSON.stringify(modelStatus));
  console.log('Live skin binding checks:',JSON.stringify(runtimeModels.instances.map(item=>({role:item.role,key:item.key,skinBinding:item.skinBinding}))));
  console.log('SW cache:',JSON.stringify(swState));
  console.log('Offline GLB reload:',JSON.stringify(offlineModels));
  console.log('Offline decoder/animation/licence:',JSON.stringify(offlineSupport));
  console.log('Player animation states:',JSON.stringify(['idle','walk','run','jump','slide','stumble','fall','catch','recovery','turn_left','turn_right']));
  console.log('Gameplay-driven transitions PASS: idle → run/walk, jump, slide, stumble → recovery, catch and fall.');
  console.log('360×800, 390×844 and 844×390 viewport, safe-area containment, canvas resize, render-target resize and performance diagnostics: PASS');
  console.log('Page errors:',JSON.stringify(pageErrors));
  console.log('Console errors:',JSON.stringify(consoleErrors));
  await context.close();
}catch(error){
  console.error('Browser QA FAILED:',error.stack||error);
  if(browser)await browser.close();
  server.close();
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  server.close();
}
