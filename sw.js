const CACHE='lucknow-run-r32-city-map-viewer';
const OPTIONAL_MODEL_KEYS=new Set(['hero','goon','bike','auto','car','cow','pedestrian','boss','arjun','meera','kabir','goon-1','goon-2','goon-3','boss-bhura','bike-rider']);
const CORE_FILES=[
 './','./index.html','./style.css','./game.js','./update-manager.js','./app-version.json','./collision.js','./three.module.js',
 './audio-system.js','./graphics-pipeline.js','./environment-textures.js','./procedural-geometry.js','./open-world-controller.js','./open-world-session.js','./retry-logic.js','./asset-loader.js','./character-outfits.js','./player.js','./enemy.js','./map.js','./map-provider.js','./ui.js','./save.js','./object-pool.js','./shadow-powers.js','./cinematic-scenes.js','./GLTFLoader.js',
 './BufferGeometryUtils.js','./SkeletonUtils.js',
 './manifest.webmanifest','./sw.js','./lucknow-run-icon.svg',
 './icon-192.png','./icon-512.png','./meshopt_decoder.module.js','./MESHOPT-LICENSE.txt','./models/manifest.json','./models/README.md',
 './models/animations/rocketbox-anims-male.glb','./models/animations/rocketbox-anims-female.glb',
 './models/LICENSE-ROCKETBOX.md','./models/LICENSE-ROCKETBOX-THREEJS.md','./models/CREDITS-ROCKETBOX.md',
 './README.md','./ASSET-CREDITS.md','./OFFLINE-TEST.md'
];
const RETRYABLE_STATUS=new Set([408,425,429,500,502,503,504]);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchWithRetry(request,attempts=3,cacheMode='default'){
 const limit=Math.max(1,Math.min(5,attempts));
 for(let attempt=1;attempt<=limit;attempt++){
  try{
   const response=await fetch(request,{cache:cacheMode});
   if(response.ok||!RETRYABLE_STATUS.has(response.status)||attempt===limit)return response;
  }catch(error){
   if(attempt===limit)throw error;
  }
  await wait(Math.min(1600,200*(2**(attempt-1))));
 }
 throw new Error('Service-worker fetch exhausted retry attempts');
}
async function cacheRequiredFiles(){
 const cache=await caches.open(CACHE);
 for(const path of CORE_FILES){
  const response=await fetchWithRetry(path,3,'reload');
  if(!response.ok)throw new Error('Required offline file failed: '+path+' (HTTP '+response.status+')');
  await cache.put(path,response.clone());
 }
 // Optional GLBs are cached only when declared in the local manifest and successfully fetched.
 try{
  const manifest=await cache.match('./models/manifest.json');
  const data=manifest?await manifest.json():{available:[]};
  const names=Array.isArray(data.available)?data.available:[];
  for(const name of names){
   if(!OPTIONAL_MODEL_KEYS.has(name))continue;
   try{const path='./models/'+name+'.glb';const response=await fetchWithRetry(path,2,'reload');if(response.ok)await cache.put(path,response.clone());}
   catch(error){console.warn('[Lucknow Run] Optional model not cached:',name,error);}
  }
 }catch(error){console.warn('[Lucknow Run] Optional model manifest unavailable:',error);}
}
self.addEventListener('install',event=>{event.waitUntil((async()=>{await cacheRequiredFiles();})());});
self.addEventListener('message',event=>{
 if(event.data?.type === 'SKIP_WAITING')self.skipWaiting();
});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('lucknow-run-')&&key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim();})());});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
 const url=new URL(request.url);
 if(url.pathname.endsWith('/app-version.json')){
  event.respondWith((async()=>{
   try{
    const response=await fetchWithRetry(request,2,'no-store');
    if(response.ok){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}
    return response;
   }catch(error){
    const cached=await caches.match(request);
    if(cached)return cached;
    return new Response('Version information is unavailable offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
   }
  })());
  return;
 }
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  if(cached)return cached;
  try{
   const response=await fetchWithRetry(request,2,'default');
   if(response.ok){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}
   if(!response.ok&&request.mode==='navigate'){
    const fallback=await caches.match('./index.html');
    if(fallback)return fallback;
   }
   return response;
  }catch(error){
   if(request.mode==='navigate'){
    const fallback=await caches.match('./index.html');
    if(fallback)return fallback;
   }
   return new Response('Lucknow Run: यह फाइल अभी offline cache में उपलब्ध नहीं है।',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
 })());
});
