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
  const pageErrors=[],consoleErrors=[],requestFailures=[],abortedRequests=[],badResponses=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
  page.on('requestfailed',request=>{
    const failure=request.failure()?.errorText||'request failed';
    const item={url:request.url(),failure};
    // A page reload intentionally cancels requests from the previous document. Treat those separately from genuine network failures.
    if(failure==='net::ERR_ABORTED')abortedRequests.push(item);
    else requestFailures.push(item);
  });
  page.on('response',response=>{if(response.url().startsWith('http://127.0.0.1:4188/')&&response.status()>=400)badResponses.push({url:response.url(),status:response.status()});});

  await page.goto('http://127.0.0.1:4188/?qa=1',{waitUntil:'domcontentloaded'});
  try{await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:120000});}catch(error){console.error('Startup diagnostics:',JSON.stringify({pageErrors,consoleErrors,requestFailures,badResponses}));throw error;}
  await page.waitForSelector('#menu:not(.hidden)',{timeout:15000});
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
  for(const instance of runtimeModels.instances){
    assert.ok(instance.modelHeight>=1.6&&instance.modelHeight<=2.1,'Every active character must fit the expected human height range: '+JSON.stringify({role:instance.role,height:instance.modelHeight}));
    assert.ok(instance.modelMinY>=-.02&&instance.modelMinY<.08,'Every active character must be grounded after outfit fitting: '+JSON.stringify({role:instance.role,minY:instance.modelMinY}));
    assert.ok(instance.skinBinding?.meshCount>=1&&instance.skinBinding.vertexCount>0,'Every active character must expose inspected mesh-to-skeleton bindings: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.equal(instance.skinBinding.invalidInfluences,0,'Skin weights must not reference joints outside the skeleton: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding}));
    assert.ok(instance.skinBinding.maxJointIndex<instance.jointCount,'Maximum weighted joint index must be within the character rig: '+JSON.stringify({role:instance.role,skinBinding:instance.skinBinding,jointCount:instance.jointCount}));
  }
  const goonTints=runtimeModels.instances.filter(item=>['goon-1','goon-2','goon-3'].includes(item.role)).map(item=>item.variantTint);
  assert.equal(new Set(goonTints).size,3,'Each goon must retain a distinct material tint');
  const menuPlayer=runtimeModels.instances.find(item=>item.role==='player');
  assert.equal(menuPlayer.currentAnimation,'idle','Player must enter the real idle state in the menu');
  assert.equal(menuPlayer.resolvedClipName,'idle','Idle must resolve to the shared native clip');
  assert.equal(menuPlayer.activeActionRunning,true,'Idle AnimationAction must be live, not just listed in diagnostics');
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
  for(const level of [1,2,3])await page.locator('.upgrade[data-upgrade="'+level+'"]').click();
  let menuSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(menuSave.powerUpgrade,3,'All three sequential power upgrades must purchase through the menu');
  assert.equal(menuSave.wallet,6500,'Upgrade purchases must debit the correct cumulative coin cost');

  await page.locator('[data-mode="hard"]').click();
  assert.equal(await page.locator('[data-mode="hard"]').evaluate(el=>el.classList.contains('selected')),true,'Difficulty setting must respond to touch UI selection');
  await page.locator('[data-mode="normal"]').click();

  const touchButton=async id=>{
    const rect=await page.locator('#'+id).boundingBox();
    assert.ok(rect,'Touch control must be visible: #'+id);
    await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
  };
  const swipeCanvas=async(dx,dy=0)=>page.evaluate(({dx,dy})=>{
    const canvas=document.querySelector('#game');
    const rect=canvas.getBoundingClientRect(),x=rect.width/2,y=rect.height*.6,pointerId=73;
    canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId,isPrimary:true,clientX:x,clientY:y}));
    canvas.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,pointerId,isPrimary:true,clientX:x+dx,clientY:y+dy}));
  },{dx,dy});
  const tapCanvas=async()=>page.evaluate(()=>{
    const canvas=document.querySelector('#game');
    const rect=canvas.getBoundingClientRect(),x=rect.width/2,y=rect.height*.6,pointerId=74;
    canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId,isPrimary:true,clientX:x,clientY:y}));
    canvas.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,pointerId,isPrimary:true,clientX:x,clientY:y}));
  });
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
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true)),true,'Deterministic gameplay QA must retain real injected collisions but pause random obstacle-row spawning');
  await page.screenshot({path:'lucknow-run-mobile-smoke.png',fullPage:false});

  // Audio settings live in the HUD and are exercised while gameplay is active, not behind the menu overlay.
  await page.locator('#musicVolume').evaluate(el=>{el.value='0.35';el.dispatchEvent(new Event('input',{bubbles:true}));});
  menuSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(menuSave.settings.musicVolume,0.35,'Music volume setting must persist');
  await page.locator('#muteAudioBtn').click();
  menuSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(menuSave.settings.muted,true,'Mute setting must persist while running');
  await page.locator('#muteAudioBtn').click();
  menuSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(menuSave.settings.muted,false,'Unmute setting must persist');

  await page.waitForTimeout(500);
  const crowdAfterStart=await page.evaluate(()=>window.__LUCKNOW_QA_MODELS__?.().instances.filter(item=>item.role.startsWith('crowd-'))||[]);
  assert.equal(crowdAfterStart.length,12,'All twelve roadside NPCs should instantiate as rigged human models');
  assert.ok(crowdAfterStart.every(item=>item.jointCount>=80&&item.currentAnimation==='run'),'Roadside NPCs must use the rigged run controller without T-pose or unsupported ambient states: '+JSON.stringify(crowdAfterStart));
  assert.ok(await page.locator('#game').isVisible(),'Game canvas should be visible after Level 1 starts');
  await page.waitForFunction(()=>document.querySelector('#fpsMonitor')?.textContent.startsWith('FPS '),null,{timeout:5000});
  const fpsSample=await page.locator('#fpsMonitor').textContent();
  assert.match(fpsSample,/FPS\s+\d+\s+·\s+\d+\.\d+\s+ms/,'FPS monitor should report measured frame rate and frame time');
  console.log('390×844 mobile software-renderer FPS sample:',fpsSample);
  const graphicsInitial=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.ok(graphicsInitial?.ready&&graphicsInitial.bloomEnabled&&graphicsInitial.colorGradeEnabled,'Cinematic post-processing and color grading must initialize: '+JSON.stringify(graphicsInitial));
  assert.ok(graphicsInitial.fogEnabled&&graphicsInitial.fogLayers>=3&&graphicsInitial.volumetricBeams>=12,'Atmospheric fog layers and streetlight scattering beams must be active: '+JSON.stringify(graphicsInitial));
  assert.ok(graphicsInitial.postFrames>0,'The game must render through the post-processing pipeline: '+JSON.stringify(graphicsInitial));
  const rainyGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(5));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GRAPHICS__?.().reflectionFrames>0,null,{timeout:5000});
  const wetGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.ok(rainyGraphics?.reflectionEnabled&&wetGraphics?.rainVisible&&wetGraphics?.wetRoad,'Rain must enable rain particles and wet PBR road response: '+JSON.stringify(wetGraphics));
  assert.ok(wetGraphics.reflectionFrames>0&&!wetGraphics.reflectionPending,'Rain transition must immediately complete a first planar reflection refresh: '+JSON.stringify(wetGraphics));
  assert.equal(wetGraphics.sceneTargetWidth,Math.floor(wetGraphics.renderWidth*.56),'Rain transition must immediately downscale the scene render target');
  assert.equal(wetGraphics.reflectionTargetWidth,Math.floor(wetGraphics.sceneTargetWidth*.52),'Rain transition must resize the planar reflection target with the scene target');
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(0));
  const dryGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.equal(dryGraphics.weather,0,'Weather reset must restore the dry state');
  assert.equal(dryGraphics.sceneTargetWidth,Math.floor(dryGraphics.renderWidth*.68),'Dry transition must restore the normal scene render-target scale');
  assert.equal(dryGraphics.reflectionTargetWidth,Math.floor(dryGraphics.sceneTargetWidth*.52),'Dry transition must resize the planar reflection target with the scene target');
  const previousReflectionFrames=dryGraphics.reflectionFrames;
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(5));
  await page.waitForFunction(previous=>window.__LUCKNOW_QA_GRAPHICS__?.().reflectionFrames>previous,previousReflectionFrames,{timeout:5000});
  const wetAgainGraphics=await page.evaluate(()=>window.__LUCKNOW_QA_GRAPHICS__?.());
  assert.equal(wetAgainGraphics.sceneTargetWidth,Math.floor(wetAgainGraphics.renderWidth*.56),'A second rain transition must reapply the wet render-target scale');
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WEATHER__?.(0));

  // The player must remain inside the portrait camera frustum in all three lanes.
  const projection=()=>page.evaluate(()=>window.__LUCKNOW_QA__?.());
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
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(220);
  const leftProjection=await projection();
  assert.equal(leftProjection.lane,0,'Left swipe/key should select the left lane');
  assert.equal(leftProjection.currentAnimation,'turn_left','A left-lane transition must play the left-turn animation');
  assert.ok(Math.abs(leftProjection.x)<0.12&&Math.abs(leftProjection.y)<0.95,'Left-lane player must stay centred and visible in the mobile camera: '+JSON.stringify(leftProjection));
  assert.ok(Math.abs(leftProjection.cameraX-leftProjection.worldX)<0.02,'Camera must follow the left lane without cropping: '+JSON.stringify(leftProjection));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(220);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(220);
  const rightProjection=await projection();
  assert.equal(rightProjection.lane,2,'Right swipe/key should select the right lane');
  assert.equal(rightProjection.currentAnimation,'turn_right','A right-lane transition must play the right-turn animation');
  assert.ok(Math.abs(rightProjection.x)<0.12&&Math.abs(rightProjection.y)<0.95,'Right-lane player must stay centred and visible in the mobile camera: '+JSON.stringify(rightProjection));
  assert.ok(Math.abs(rightProjection.cameraX-rightProjection.worldX)<0.02,'Camera must follow the right lane without cropping: '+JSON.stringify(rightProjection));
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(220);
  const returnCenter=await projection();
  assert.equal(returnCenter.lane,1,'The runner should return to the centre lane');
  assert.ok(Math.abs(returnCenter.x)<0.12,'Centre return should remain horizontally centred: '+JSON.stringify(returnCenter));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:5000});

  // Verify the in-game swipe path itself in mobile Chromium, in addition to keyboard and unit tests.
  await page.waitForTimeout(120);
  await swipeCanvas(-55,0);
  await page.waitForFunction(()=>window.__LUCKNOW_QA__?.().lane===0,null,{timeout:3000});
  await page.waitForTimeout(120);
  await swipeCanvas(55,0);
  await page.waitForFunction(()=>window.__LUCKNOW_QA__?.().lane===1,null,{timeout:3000});

  // A double pointer-tap sequence on the live game canvas must trigger the documented Rush action.
  await tapCanvas();
  await page.waitForTimeout(100);
  await tapCanvas();
  await page.waitForFunction(()=>document.querySelector('#rushStatus')?.textContent.includes('DASH'),null,{timeout:3000});
  await page.waitForFunction(()=>!document.querySelector('#rushStatus')?.textContent.includes('DASH'),null,{timeout:15000});

  // Verify actual coin and collectible collision paths, not only the object constructors.
  const coinsBefore=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins);
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_COIN__?.()),true,'QA coin spawn must be available only during gameplay');
  await page.waitForFunction(before=>Number(document.querySelector('#coins')?.textContent||0)>before,coinsBefore,{timeout:5000});
  const coinsAfter=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins);
  assert.equal(coinsAfter,coinsBefore+1,'A collected coin must update the live run wallet');
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_PICKUP__?.('score')),true,'Score pickup must spawn in the live run');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().doubleScoreT>9,null,{timeout:5000});
  assert.ok((await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().doubleScoreT))>9,'Score collectible must activate its timed score boost');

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
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:20000});

  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='slide',null,{timeout:1500});
  const slidePose=(await livePlayer()).bonePose;
  await page.waitForTimeout(500);
  assert.ok(changedPose(slidePose,(await livePlayer()).bonePose),'Gameplay slide input must move the rig, not only change the state label');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});

  await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('branch'));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='stumble',null,{timeout:2000});
  const stumblePose=(await livePlayer()).bonePose;
  await page.waitForTimeout(500);
  assert.ok(changedPose(stumblePose,(await livePlayer()).bonePose),'Collision-driven stumble must deform the live rig');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='recovery',null,{timeout:20000});
  assert.equal((await livePlayer()).activeActionRunning,true,'Collision recovery must run as an active AnimationAction');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='run',null,{timeout:7000});
  const enemyState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.ok(enemyState?.__runtime?.goonsVisible?.some(Boolean),'Gameplay should activate the pursuing goon rigs during an active run');

  // A second collision inside the five-second hit window must take the gameplay catch path.
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WALLET__?.(0));
  await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('branch'));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='catch',null,{timeout:10000});
  assert.equal((await livePlayer()).resolvedClipName,'catch','A caught run must resolve to the catch clip');
  await page.locator('#restart').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  const restartSkip=page.locator('[data-cutscene-skip]');
  if(await restartSkip.isVisible().catch(()=>false))await restartSkip.click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  const restartedGameplay=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.());
  assert.equal(restartedGameplay?.runCoins,0,'Restart must reset run-only coins');
  assert.equal(restartedGameplay?.rushN,2,'Restart must restore the two Rush charges');
  assert.equal(restartedGameplay?.rushT,0,'No prior Rush timer may leak into the restarted game');
  assert.equal(restartedGameplay?.lane,1,'Restart must reset the runner lane to the centre');

  // Exercise native and procedural states through the QA-only override, independent of collision/game-over timing.
  // Exercise every native and procedural animation state on the 80-joint player rig.
  for(const name of ['idle','walk','run','jump','slide','stumble','fall','catch','recovery','victory','turn_left','turn_right']){
    const ok=await page.evaluate(name=>window.__LUCKNOW_QA_ANIMATE__?.(name),name);
    assert.equal(ok,true,'Animation action must resolve and bind: '+name);
    await page.waitForTimeout(90);
    const state=await projection();
    assert.equal(state.currentAnimation,name,'AnimationMixer must switch to '+name);
  }
  await page.evaluate(()=>window.__LUCKNOW_QA_AUTO_ANIMATE__?.());
  await page.setViewportSize({width:360,height:800});
  await page.waitForTimeout(180);
  const narrowTray=await page.locator('.powers').boundingBox();
  assert.ok(narrowTray&&narrowTray.x>=0&&narrowTray.x+narrowTray.width<=360,'All seven power controls must fit the 360px portrait viewport: '+JSON.stringify(narrowTray));
  const narrowPowerBoxes=await page.locator('.powers .power').evaluateAll(buttons=>buttons.map(button=>{const rect=button.getBoundingClientRect();return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};}));
  assert.equal(narrowPowerBoxes.length,7,'The mobile power tray must retain all seven abilities');
  assert.ok(narrowPowerBoxes.every(rect=>rect.left>=0&&rect.right<=360&&rect.top>=0&&rect.bottom<=800),'No power button may overflow the narrow portrait viewport: '+JSON.stringify(narrowPowerBoxes));
  const narrowProjection=await projection();
  assert.ok(Math.abs(narrowProjection.x)<0.12&&Math.abs(narrowProjection.y)<0.95,'360×800 portrait camera framing must keep player visible: '+JSON.stringify(narrowProjection));
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(180);
  const landscapeTray=await page.locator('.powers').boundingBox();
  assert.ok(landscapeTray&&landscapeTray.x>=0&&landscapeTray.x+landscapeTray.width<=844,'All seven powers must fit the landscape viewport: '+JSON.stringify(landscapeTray));
  const landscapePowerBoxes=await page.locator('.powers .power').evaluateAll(buttons=>buttons.map(button=>{const rect=button.getBoundingClientRect();return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};}));
  assert.ok(landscapePowerBoxes.length===7&&landscapePowerBoxes.every(rect=>rect.left>=0&&rect.right<=844&&rect.top>=0&&rect.bottom<=390),'Landscape power buttons must fit inside the viewport: '+JSON.stringify(landscapePowerBoxes));
  const landscapeProjection=await projection();
  assert.ok(Math.abs(landscapeProjection.x)<0.12&&Math.abs(landscapeProjection.y)<0.95,'Landscape camera framing must keep player visible: '+JSON.stringify(landscapeProjection));
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(100);

  // Full map pauses the game, close returns to the pause dialog, Resume returns to play.
  await page.locator('#mapPanel').click();
  await page.waitForSelector('#mapOverlay:not(.hidden)',{timeout:5000});
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.locator('#mapCloseBtn').click();
  await page.waitForSelector('#pause:not(.hidden)',{timeout:5000});
  await page.locator('#resumeBtn').click();
  await page.waitForFunction(()=>document.querySelector('#pause')?.classList.contains('hidden'),null,{timeout:5000});

  // Exercise the three in-game power buttons and timers.
  await touchButton('rushBtn');
  await page.waitForFunction(()=>document.querySelector('#rushStatus')?.textContent.includes('DASH'),null,{timeout:3000});
  await page.waitForFunction(()=>!document.querySelector('#rushStatus')?.textContent.includes('DASH'),null,{timeout:20000});
  await touchButton('rushBtn');
  await page.waitForFunction(()=>document.querySelector('#rushStatus')?.textContent.includes('DASH'),null,{timeout:3000});
  await page.waitForFunction(()=>document.querySelector('#rushStatus')?.textContent.includes('RECHARGE'),null,{timeout:20000});
  await touchButton('shieldBtn');
  await page.waitForFunction(()=>document.querySelector('#shieldStatus')?.textContent.includes('ON'),null,{timeout:3000});
  const stumblesBeforeShield=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().stumbles);
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('branch')),true,'A real obstacle should be injected into the Shield collision path');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().shieldT===0,null,{timeout:5000});
  const shieldCollision=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.());
  assert.equal(shieldCollision.state,'play','Shield must block the obstacle hit without ending the run');
  assert.equal(shieldCollision.stumbles,stumblesBeforeShield,'A Shield-blocked obstacle must not count as a stumble');
  await touchButton('magnetBtn');
  await page.waitForFunction(()=>document.querySelector('#magnetStatus')?.textContent.includes('ON'),null,{timeout:3000});
  const magnetCoinsBefore=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins);
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_COIN__?.(1,-2)),true,'An adjacent-lane coin should enter the live Magnet test');
  await page.waitForFunction(before=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins===before+1,magnetCoinsBefore,{timeout:8000});
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().runCoins),magnetCoinsBefore+1,'Magnet must pull a coin from the adjacent lane into the player and collect it');

  // All four Shadow abilities must activate in the live run and enter cooldown.
  const gapBeforePulse=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.().__runtime.enemyGap);
  await touchButton('darkPulseBtn');
  let powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.darkPulse?.active,true,'Dark Pulse must activate from its real HUD button');
  assert.ok(powerState.__runtime.enemyGap>gapBeforePulse,'Dark Pulse must push the goon chase gap backward');
  assert.equal(await page.locator('#darkPulseBtn').isDisabled(),true,'Dark Pulse must enter cooldown after activation');

  await touchButton('phantomDecoyBtn');
  powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.phantomDecoy?.active,true,'Phantom Decoy must activate from its real HUD button');
  assert.equal(powerState.__runtime.decoyVisible,true,'Phantom Decoy must create a visible 3D decoy effect');
  assert.notEqual(powerState.__runtime.decoyLane,powerState.__runtime.target,'Phantom Decoy must divert the goons to a different lane');

  await touchButton('shadowVeilBtn');
  powerState=await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.());
  assert.equal(powerState?.shadowVeil?.active,true,'Shadow Veil must activate from its real HUD button');

  await touchButton('shadowKingBtn');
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

  // Check graphics preset changes and persisted preference.
  for(const quality of ['low','medium','high'])await page.locator('#graphicsQuality').selectOption(quality);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(saved.settings?.graphics,'high','Graphics quality selection must persist');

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

  // Complete one campaign stage through the real run-completion path and verify progression is saved.
  await page.evaluate(()=>{
    const save=JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}');
    save.level=1;save.tutorialSeen=true;localStorage.setItem('lucknow-run-v1',JSON.stringify(save));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:90000});
  await page.locator('#start').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  await page.locator('[data-cutscene-skip]').click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true));
  assert.ok(await page.evaluate(()=>window.__LUCKNOW_QA_SET_DISTANCE__?.(799.9)),'Campaign completion fixture must set a valid distance in the active run');
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:15000});
  assert.ok((await page.locator('[data-cutscene-title]').textContent()).includes('इलाका पूरा हुआ'),'Clearing a stage must launch its next-area story beat');
  await page.locator('[data-cutscene-skip]').click();
  await page.waitForSelector('#over:not(.hidden)',{timeout:10000});
  const progressedSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}'));
  assert.equal(progressedSave.level,2,'Completing Level 1 must unlock and persist Level 2');
  assert.ok(progressedSave.levelStars?.[0]>=1,'Campaign completion must persist the earned stage star');
  await page.locator('#home').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:5000});

  // Exercise the live final-level boss encounter and its Shadow King interaction.
  await page.evaluate(()=>{
    const save=JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}');
    save.level=6;save.tutorialSeen=true;localStorage.setItem('lucknow-run-v1',JSON.stringify(save));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:90000});
  await page.locator('#start').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  await page.locator('[data-cutscene-skip]').click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true));
  assert.equal(await page.evaluate(()=>window.__LUCKNOW_QA_SET_DISTANCE__?.(260)),260,'Final-level boss fixture must position the live campaign at the encounter threshold');
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().boss.started&&window.__LUCKNOW_QA_GAMEPLAY__?.().boss.visible,null,{timeout:10000});
  await page.waitForFunction(()=>window.__LUCKNOW_QA_GAMEPLAY__?.().boss.warnings>0,null,{timeout:20000});
  const bossBeforePower=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.());
  assert.equal(bossBeforePower.level,6,'Bhura Bhai encounter must only spawn in the final campaign stage');
  assert.equal(bossBeforePower.boss.passes,0,'Boss encounter begins before any pass is counted');
  assert.ok(bossBeforePower.boss.warnings>0,'Bhura Bhai must telegraph a live boss hazard before the counter-power is activated');
  await touchButton('shadowKingBtn');
  const bossAfterPower=await page.evaluate(()=>window.__LUCKNOW_QA_GAMEPLAY__?.());
  assert.equal(bossAfterPower.boss.started,true,'Shadow King must not cancel the boss encounter itself');
  assert.equal(bossAfterPower.boss.warnings,0,'Shadow King must clear any active boss warning hazards');
  assert.equal((await page.evaluate(()=>window.__LUCKNOW_QA_POWERS__?.().shadowKing.active)),true,'Shadow King must activate from the real mobile HUD while the boss is present');
  await page.locator('#pauseBtn').click();
  await page.locator('#pauseHome').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:5000});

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
  await page.evaluate(()=>{
    const save=JSON.parse(localStorage.getItem('lucknow-run-v1')||'{}');
    save.level=1;save.tutorialSeen=true;localStorage.setItem('lucknow-run-v1',JSON.stringify(save));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#loadingScreen')?.classList.contains('hidden'),null,{timeout:90000});
  await page.locator('#start').click();
  await page.waitForSelector('#cutsceneOverlay:not(.hidden)',{timeout:10000});
  const finalSkip=page.locator('[data-cutscene-skip]');
  if(await finalSkip.isVisible().catch(()=>false))await finalSkip.click();
  await page.waitForFunction(()=>document.querySelector('#cutsceneOverlay')?.classList.contains('hidden'),null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#menu')?.classList.contains('hidden'),null,{timeout:10000});
  await page.evaluate(()=>window.__LUCKNOW_QA_DISABLE_RANDOM_SPAWNS__?.(true));
  await page.evaluate(()=>window.__LUCKNOW_QA_SET_WALLET__?.(0));
  await page.evaluate(()=>window.__LUCKNOW_QA_SPAWN_OBSTACLE__?.('auto'));
  await page.waitForFunction(()=>window.__LUCKNOW_QA_MODELS__?.().instances.find(item=>item.role==='player')?.currentAnimation==='fall',null,{timeout:3000});
  const fallPlayer=await livePlayer();
  assert.equal(fallPlayer.resolvedClipName,'fall','Traffic collision must resolve to the fall clip');
  await page.waitForSelector('#over:not(.hidden)',{timeout:10000});
  await page.locator('#home').click();
  await page.waitForSelector('#menu:not(.hidden)',{timeout:5000});

  assert.equal(pageErrors.length,0,'No uncaught page errors: '+pageErrors.join(' | '));
  assert.equal(consoleErrors.length,0,'No browser console errors: '+consoleErrors.join(' | '));
  assert.equal(requestFailures.length,0,'No failed browser requests: '+JSON.stringify(requestFailures));
  assert.equal(badResponses.length,0,'No local game asset responses may fail: '+JSON.stringify(badResponses));
  console.log('Browser QA PASS: mobile viewport startup, GLB fetch, SW precache, tutorial/Level 1, full-map pause, map close/resume, Rush/Shield/Magnet timers, pause/home, graphics presets/save and offline reload.');
  console.log('Console/resource diagnostics:',JSON.stringify({pageErrors,consoleErrors,requestFailures,abortedRequests,badResponses}));
  console.log('GLB checks:',JSON.stringify(modelStatus));
  console.log('Live skin binding checks:',JSON.stringify(runtimeModels.instances.map(item=>({role:item.role,key:item.key,skinBinding:item.skinBinding}))));
  console.log('SW cache:',JSON.stringify(swState));
  console.log('Offline GLB reload:',JSON.stringify(offlineModels));
  console.log('Offline decoder/animation/licence:',JSON.stringify(offlineSupport));
  console.log('Player animation states:',JSON.stringify(['idle','walk','run','jump','slide','stumble','fall','catch','recovery','turn_left','turn_right']));
  console.log('Gameplay-driven transitions PASS: idle → run/walk, jump, slide, stumble → recovery, catch and fall.');
  console.log('360×800 and 844×390 viewport framing: PASS');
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
