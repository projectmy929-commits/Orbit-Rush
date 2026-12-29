import fs from 'node:fs';
import assert from 'node:assert/strict';
import { PLAYER_PROFILES } from '../player.js';
import { GOON_PROFILES, BOSS_PROFILE } from '../enemy.js';

const base = new URL('../models/', import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
const required = ['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura'];
assert.deepEqual([...manifest.available].sort(), [...required].sort());
assert.equal(manifest.license, 'MIT');
assert.equal(manifest.licenseCopyright, 'Copyright (c) 2020 Microsoft');
assert.ok(manifest.rig.minJointCount >= 80, 'Rocketbox character rigs must retain the full 80-joint Biped');
assert.equal(manifest.files.length, required.length);

function readGlb(path) {
  const file = fs.readFileSync(new URL(path, base));
  assert.equal(file.toString('ascii',0,4),'glTF',path+': GLB magic');
  assert.equal(file.readUInt32LE(4),2,path+': GLB v2');
  assert.equal(file.readUInt32LE(8),file.length,path+': declared length');
  assert.equal(file.readUInt32LE(16),0x4e4f534a,path+': JSON chunk');
  const jsonLength=file.readUInt32LE(12);
  const document=JSON.parse(file.toString('utf8',20,20+jsonLength));
  return {file,document};
}

assert.equal(PLAYER_PROFILES.rush.modelKey,'arjun','Arjun must use casual-man');
assert.equal(PLAYER_PROFILES.shield.modelKey,'meera','Meera must use casual-woman');
assert.equal(PLAYER_PROFILES.magnet.modelKey,'kabir','Kabir must use business-man');
assert.deepEqual(GOON_PROFILES.map(profile=>profile.modelKey),['goon-1','goon-2','goon-3'],'Each goon must use its own inspected human GLB');
assert.ok(GOON_PROFILES.every(profile=>profile.tint&&profile.scale>0&&profile.outfitKey===profile.modelKey),'Goons must keep distinct scale, tint and rigged outfit variants');
assert.equal(BOSS_PROFILE.modelKey,'boss-bhura','Bhura Bhai must use his dedicated GLB, not reuse Arjun');
assert.ok(BOSS_PROFILE.tint&&BOSS_PROFILE.scale>1&&BOSS_PROFILE.outfitKey==='boss-bhura','Boss must have a dedicated dark, larger, black-kurta appearance');
assert.equal(manifest.schemaVersion,2,'Current Rocketbox manifest schema must be used');
assert.deepEqual(manifest.files.map(item=>item.key).sort(),[...required].sort(),'Manifest file entries must match the eight required runtime GLBs');
for (const item of manifest.files) {
  assert.equal(item.file,'models/'+item.key+'.glb',item.key+': manifest path must match its model key');
  assert.ok(item.joints>=80,item.key+': manifest must declare the full humanoid rig');
}
assert.equal(manifest.animations.male.file,'models/animations/rocketbox-anims-male.glb');
assert.equal(manifest.animations.female.file,'models/animations/rocketbox-anims-female.glb');
assert.ok(manifest.animations.male.clips.includes('walk')&&manifest.animations.female.clips.includes('walk'),'Both shared animation sets must declare the native walk clip');
const game = fs.readFileSync(new URL('../game.js', import.meta.url), 'utf8');
const outfitModule = fs.readFileSync(new URL('../character-outfits.js', import.meta.url), 'utf8');
assert.ok(outfitModule.includes('CylinderGeometry'), 'Custom clothing must be actual 3D garment geometry');
assert.ok(outfitModule.includes('MeshStandardMaterial'), 'Clothing must use PBR fabric materials');
assert.ok(outfitModule.includes('addCargoPocket') && outfitModule.includes('longTop'), 'Custom clothing includes garment construction details');
assert.ok(outfitModule.includes('parentBone.add(mesh)'), 'Garment meshes must attach to deform bones, not float independently');
for (const key of required) assert.ok(outfitModule.includes(key + ':') || outfitModule.includes("'" + key + "':"), 'Missing outfit profile: ' + key);

assert.ok(outfitModule.includes('makeSkullPrintTexture'), 'Arjun must have a generated white skull back print');
assert.ok(outfitModule.includes('outfit-arjun-backpack-main-shell'), 'Arjun must wear a rig-attached backpack');
assert.ok(outfitModule.includes('outfit-meera-sneaker-upper-L') || outfitModule.includes("'outfit-' + key + '-sneaker-upper-' + side"), 'Meera and Kabir must have rig-following sneakers');
assert.ok(outfitModule.includes("key === 'meera'"), 'Meera denim must use a denim material/texture');
assert.ok(outfitModule.includes('oversized black cotton T-shirt'), 'Arjun must have the black oversized cotton T-shirt');
assert.ok(outfitModule.includes('baggy washed light-blue denim'), 'Arjun must have baggy washed denim jeans');
assert.ok(outfitModule.includes('white trainer') && outfitModule.includes('wristwatch') && outfitModule.includes('silver-neck-chain'), 'Arjun must include white sneakers, wristwatch and chain');
assert.ok(outfitModule.includes("key === 'arjun'"), 'Arjun must use the custom streetwear build');
const heroStart = game.indexOf('function heroModel(kind)');
const heroEnd = game.indexOf('function auto(', heroStart);
assert.ok(heroStart >= 0 && heroEnd > heroStart, 'Playable hero constructor must exist');
const heroSource = game.slice(heroStart, heroEnd);
assert.ok(heroSource.includes('makeModelInstance(profile.modelKey'), 'The playable hero must instantiate the selected profile GLB');
assert.ok(!heroSource.includes('CapsuleGeometry'), 'The old cartoon hero fallback must be removed');

const canonicalBoneName = name => String(name || '').replace(/_/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const animationTargetsByGender = {};
for(const gender of ['male','female']){
  const {document} = readGlb('animations/rocketbox-anims-'+gender+'.glb');
  const targets = new Set();
  for(const animation of document.animations || []){
    assert.ok(animation.channels?.length>0,gender+': animation '+animation.name+' must contain channels');
    for(const channel of animation.channels){
      assert.ok(Number.isInteger(channel.target?.node)&&channel.target.node>=0&&channel.target.node<document.nodes.length,gender+': '+animation.name+' has an invalid target node');
      assert.ok(['translation','rotation','scale','weights'].includes(channel.target.path),gender+': '+animation.name+' has an unsupported target path');
      assert.ok(Number.isInteger(channel.sampler)&&channel.sampler>=0&&channel.sampler<animation.samplers.length,gender+': '+animation.name+' has an invalid sampler index');
      const sampler=animation.samplers[channel.sampler];
      assert.ok(Number.isInteger(sampler.input)&&document.accessors[sampler.input],gender+': '+animation.name+' has a missing input accessor');
      assert.ok(Number.isInteger(sampler.output)&&document.accessors[sampler.output],gender+': '+animation.name+' has a missing output accessor');
      const input=document.accessors[sampler.input],output=document.accessors[sampler.output];
      assert.equal(input.type,'SCALAR',gender+': '+animation.name+' keyframe times must be SCALAR');
      assert.ok(input.count>=2,gender+': '+animation.name+' must have at least two keyframes');
      assert.ok(output.count>0,gender+': '+animation.name+' output accessor must not be empty');
      const targetName=document.nodes[channel.target.node]?.name;
      assert.ok(targetName,gender+': '+animation.name+' target node must have a name');
      targets.add(canonicalBoneName(targetName));
    }
  }
  const requiredTargets=['bip01 pelvis','bip01 spine','bip01 head','bip01 l thigh','bip01 r thigh','bip01 l upperarm','bip01 r upperarm','bip01 l hand','bip01 r hand','bip01 l finger0','bip01 r finger0'];
  for(const target of requiredTargets)assert.ok(targets.has(target),gender+': shared animation pack does not target required rig bone '+target);
  animationTargetsByGender[gender]=targets;
}

const output=[];
for(const key of required){
  const item=manifest.files.find(file=>file.key===key);
  assert.ok(item,key+': manifest entry must exist');
  const {file,document}=readGlb(key+'.glb');
  assert.ok(document.skins?.length>=1,key+': at least one skin');
  const joints=Math.max(...document.skins.map(skin=>skin.joints?.length||0));
  assert.ok(joints>=80,key+': expected 80-joint humanoid rig, found '+joints);
  assert.ok(document.meshes?.length>=1,key+': skinned mesh missing');
  assert.ok(document.materials?.length>=2,key+': PBR body/head materials missing');
  assert.equal(document.animations?.length||0,0,key+': source character GLB should rely on the shared male/female animation sets');
  const nodeParents=new Array(document.nodes.length).fill(-1);
  document.nodes.forEach((node,parent)=>{for(const child of node.children||[]){assert.ok(Number.isInteger(child)&&child>=0&&child<document.nodes.length,key+': skeleton hierarchy has an invalid child node');assert.equal(nodeParents[child],-1,key+': node '+child+' has more than one parent');nodeParents[child]=parent;}});
  if(['goon-1','goon-2','goon-3','boss-bhura'].includes(key)){
    const headIndex=document.nodes.findIndex(node=>node.name==='Bip01 Head');
    assert.ok(headIndex>=0,key+': missing head node needed to inspect the avatar forward axis');
    const headChain=[];
    for(let cursor=headIndex;cursor!==-1;cursor=nodeParents[cursor])headChain.unshift(document.nodes[cursor]);
    const multiplyQuaternions=(a,b)=>[
      a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
      a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
      a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
      a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]
    ];
    let faceOrientation=[0,0,0,1];
    for(const node of headChain)faceOrientation=multiplyQuaternions(faceOrientation,node.rotation||[0,0,0,1]);
    const q=faceOrientation,v=[0,0,1],qv=[v[0],v[1],v[2],0],qi=[-q[0],-q[1],-q[2],q[3]];
    const faceRotation=multiplyQuaternions(multiplyQuaternions(q,qv),qi);
    assert.ok(faceRotation[0]>.999&&Math.abs(faceRotation[1])<.001&&Math.abs(faceRotation[2])<.001,key+': inspected Rocketbox face normal must point along model-root +X');
  }
  const sceneIndex=Number.isInteger(document.scene)?document.scene:0;
  const sceneRoots=document.scenes?.[sceneIndex]?.nodes||[];
  assert.ok(sceneRoots.length>0,key+': default glTF scene must have root nodes');
  const skinNodes=document.nodes.map((node,index)=>({node,index})).filter(entry=>Number.isInteger(entry.node.skin));
  assert.ok(skinNodes.length>0,key+': no scene node binds a skin');
  let skinnedPrimitiveCount=0;
  for(const {node,index} of skinNodes){
    assert.ok(document.skins[node.skin],key+': node '+index+' references a missing skin');
    assert.ok(Number.isInteger(node.mesh)&&document.meshes[node.mesh],key+': skinned node '+index+' has no valid mesh');
    const skin=document.skins[node.skin];
    assert.ok(skin.joints?.length>=80,key+': node '+index+' uses an incomplete skin');
    assert.equal(new Set(skin.joints).size,skin.joints.length,key+': skin '+node.skin+' contains duplicate joints');
    for(const joint of skin.joints)assert.ok(Number.isInteger(joint)&&joint>=0&&joint<document.nodes.length,key+': skin '+node.skin+' references an invalid joint node');
    if(skin.skeleton!==undefined)assert.ok(Number.isInteger(skin.skeleton)&&skin.skeleton>=0&&skin.skeleton<document.nodes.length,key+': skin '+node.skin+' has an invalid skeleton root');
    if(skin.inverseBindMatrices!==undefined){
      const inverse=document.accessors[skin.inverseBindMatrices];
      assert.ok(inverse,key+': skin '+node.skin+' has a missing inverse-bind accessor');
      assert.equal(inverse.type,'MAT4',key+': inverse-bind matrices must be MAT4');
      assert.equal(inverse.count,skin.joints.length,key+': inverse-bind matrix count must match joint count');
    }
    for(const joint of skin.joints){
      let cursor=joint;const seen=new Set();
      while(nodeParents[cursor]!==-1){assert.ok(!seen.has(cursor),key+': cyclic skeleton hierarchy');seen.add(cursor);cursor=nodeParents[cursor];}
      assert.ok(sceneRoots.includes(cursor),key+': joint '+joint+' is detached from the default scene hierarchy');
      if(skin.skeleton!==undefined){let ancestor=joint,found=false;while(ancestor!==-1){if(ancestor===skin.skeleton){found=true;break;}ancestor=nodeParents[ancestor];}assert.ok(found,key+': skin '+node.skin+' skeleton root is not an ancestor of every joint');}
    }
    const mesh=document.meshes[node.mesh];
    assert.ok(mesh.primitives?.length>0,key+': skinned mesh '+node.mesh+' has no primitives');
    for(const primitive of mesh.primitives){
      const attributes=primitive.attributes||{};
      assert.ok(Number.isInteger(attributes.JOINTS_0)&&Number.isInteger(attributes.WEIGHTS_0),key+': skinned primitive must bind JOINTS_0 and WEIGHTS_0');
      const jointAccessor=document.accessors[attributes.JOINTS_0],weightAccessor=document.accessors[attributes.WEIGHTS_0];
      assert.ok(jointAccessor&&weightAccessor,key+': skinned primitive references a missing joint/weight accessor');
      assert.equal(jointAccessor.type,'VEC4',key+': JOINTS_0 must be VEC4');
      assert.equal(weightAccessor.type,'VEC4',key+': WEIGHTS_0 must be VEC4');
      assert.equal(jointAccessor.count,weightAccessor.count,key+': joint and weight vertex counts must match');
      assert.ok([5121,5123].includes(jointAccessor.componentType),key+': JOINTS_0 must use unsigned byte or unsigned short indices');
      assert.ok([5121,5123,5126].includes(weightAccessor.componentType),key+': WEIGHTS_0 must use a supported numeric component type');
      assert.ok(jointAccessor.count>0,key+': skinned primitive must contain vertices');
      if(attributes.JOINTS_1!==undefined||attributes.WEIGHTS_1!==undefined)assert.ok(attributes.JOINTS_1!==undefined&&attributes.WEIGHTS_1!==undefined,key+': secondary joint/weight attributes must be paired');
      skinnedPrimitiveCount++;
    }
  }
  assert.ok(skinnedPrimitiveCount>0,key+': no mesh primitive has valid skin weights');
  const boneNames=document.skins[0].joints.map(index=>document.nodes[index]?.name||'');
  for(const bone of ['Bip01 Pelvis','Bip01 Spine','Bip01 Spine1','Bip01 Spine2','Bip01 Neck','Bip01 Head','Bip01 MJaw','Bip01 LEye','Bip01 REye','Bip01 L Thigh','Bip01 R Thigh','Bip01 L Calf','Bip01 R Calf','Bip01 L Foot','Bip01 R Foot','Bip01 L Toe0','Bip01 R Toe0','Bip01 L UpperArm','Bip01 R UpperArm','Bip01 L Forearm','Bip01 R Forearm','Bip01 L Hand','Bip01 R Hand','Bip01 L Finger0','Bip01 R Finger0']) assert.ok(boneNames.includes(bone),key+': missing required articulated bone '+bone);
  const matchingTargets=[...animationTargetsByGender[manifest.files.find(file=>file.key===key)?.gender||'male']].filter(name=>boneNames.some(bone=>canonicalBoneName(bone)===name));
  assert.ok(matchingTargets.length>=16,key+': shared '+(manifest.files.find(file=>file.key===key)?.gender||'male')+' animation set has too few targets in common with this rig ('+matchingTargets.length+')');
  assert.ok(document.images?.length>=5,key+': detailed character textures missing');
  const faceMesh=document.meshes.find(mesh=>(mesh.primitives||[]).some(primitive=>(primitive.targets||[]).length>=60));
  if(['arjun','meera','kabir'].includes(key)){
    assert.ok(faceMesh,key+': player/story avatar must expose facial blend shapes');
    const morphNames=faceMesh.extras?.targetNames||[];
    for(const target of ['AK_09_EyeBlinkLeft','AK_10_EyeBlinkRight','AK_25_JawOpen','AK_44_MouthSmileLeft','AK_45_MouthSmileRight']) assert.ok(morphNames.includes(target),key+': missing facial morph target '+target);
  }
  assert.ok((document.extensionsUsed||[]).includes('EXT_meshopt_compression'),key+': Meshopt compression missing');
  assert.ok((document.extensionsUsed||[]).includes('EXT_texture_webp'),key+': WebP texture compression missing');
  assert.ok(document.images.every(image=>Number.isInteger(image.bufferView)),key+': textures must be embedded');
  assert.equal(item.joints,joints);
  output.push({key,source:item.source,bytes:file.length,joints,skins:document.skins.length,meshes:document.meshes.length,materials:document.materials.length,images:document.images.length});
}

const animationOutput={};
for(const gender of ['male','female']){
  const info=manifest.animations?.[gender];
  assert.ok(info,gender+': animation manifest missing');
  const {file,document}=readGlb('animations/rocketbox-anims-'+gender+'.glb');
  const names=(document.animations||[]).map(clip=>clip.name);
  for(const clip of ['idle','walk','turn_left_90','turn_right_90','jump']) {
    if(clip==='jump') continue; // Jump is procedural in this source pack.
    assert.ok(names.includes(clip),gender+': missing '+clip);
  }
  assert.ok(names.length>=25,gender+': expected at least 25 native clips');
  assert.ok((document.extensionsUsed||[]).includes('EXT_meshopt_compression'),gender+': animation pack Meshopt extension missing');
  animationOutput[gender]={bytes:file.length,count:names.length,names};
}

const loader=fs.readFileSync(new URL('../asset-loader.js',import.meta.url),'utf8');
const decoder=fs.readFileSync(new URL('../meshopt_decoder.module.js',import.meta.url),'utf8');
for(const key of ['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura']) {
  assert.ok(loader.includes("models/")||loader.includes("'./models/'"),'Loader should use local model paths');
}
assert.ok(loader.includes("setMeshoptDecoder(MeshoptDecoder)")&&loader.includes("MeshoptDecoder.ready"),'Meshopt decoder must be wired and ready before GLB loading');
assert.ok(loader.includes("const run = loop('run'"),'A procedural cyclic run fallback must exist');
assert.ok(loader.includes("run: 'walk'"),'Native shared walk clip must be preferred for the run state');
assert.ok(loader.includes("action.timeScale = requested === 'sprint' ? 1.55 : requested === 'run' ? 1.32 : requested === 'walk' ? 0.9 : 1"),'Native walk cycle must use distinct walk/run/sprint playback speeds');
assert.ok(loader.includes("const victory = once('victory'"),'Victory must be a bone-driven action');
assert.ok(loader.includes("const ride = loop('ride'") && loader.includes("const throwAttack = once('throw'"), 'Bike riding and boss throwing must be bone-driven procedural actions');
for(const bone of ['Bip01 L Thigh','Bip01 R Thigh','Bip01 L Calf','Bip01 R Calf','Bip01 L UpperArm','Bip01 R UpperArm'])assert.ok(loader.includes(bone),'Run/action clips must animate '+bone);
assert.ok(loader.includes('copy.color.multiply(new THREE.Color(tint))'),'Enemy variants must tint body materials independently');
assert.ok(decoder.includes('export { MeshoptDecoder }'),'Meshopt decoder must expose its ES module export');
assert.ok(loader.includes('manifest.animations?.[gender]?.file')&&loader.includes('stripRootTravel'),'Manifest-declared male/female animation sets must be loaded and root travel stripped');
assert.ok(loader.includes('const MODEL_KEYS = [\'arjun\',\'meera\',\'kabir\',\'goon-1\',\'goon-2\',\'goon-3\',\'bike-rider\',\'boss-bhura\']'),'All eight runtime human GLBs must be loaded');
assert.ok(loader.includes('if (rigNodes.length < expectedJoints)')&&loader.includes('if (!skinnedMeshCount)'),'Loader must reject non-rigged or incomplete character GLBs');
assert.ok(loader.includes('modelHeight: root.userData.modelHeight'),'Runtime diagnostics must record fitted model dimensions');
for(const state of ['jump','land','slide','stumble','fall','catch','recovery','turn_left','turn_right','ride','throw']) assert.ok(loader.includes("'" + state + "'")||loader.includes(state),'Missing procedural animation state: '+state);
assert.ok(game.includes("stumbleT>0?'stumble':jumpT>0?(jumpT>.35?'jump':'fall'):slideT>0?'slide':landT>0?'land':recoveryT>0?'recovery'")&&game.includes("laneTurnT>0?(laneTurnDirection<0?'turn_left':'turn_right'):'run'"),'Gameplay must select the real/procedural state machine including lane turns');
assert.ok(game.includes('getModelDebugInfo')&&game.includes('__LUCKNOW_QA_ANIMATE__'),'Browser QA must inspect model and animation state');
assert.ok(loader.includes('collectFaceMorphs(model)') && loader.includes('updateCharacterFace(root, dt, quality)') && loader.includes('facialMorphTargetCount'),'Imported GLB facial morphs must be animated and exposed for runtime diagnostics');
const msLicense=fs.readFileSync(new URL('LICENSE-ROCKETBOX.md',base),'utf8');
assert.ok(msLicense.includes('MIT License')&&msLicense.includes('Copyright (c) 2020 Microsoft'));
console.log('Rocketbox character GLB validation PASS:',JSON.stringify(output));
console.log('Rocketbox shared animation validation PASS:',JSON.stringify(animationOutput));
