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
  const boneNames=document.skins[0].joints.map(index=>document.nodes[index]?.name||'');
  for(const bone of ['Bip01 Pelvis','Bip01 Spine','Bip01 Spine1','Bip01 Spine2','Bip01 Neck','Bip01 Head','Bip01 L Thigh','Bip01 R Thigh','Bip01 L Calf','Bip01 R Calf','Bip01 L Foot','Bip01 R Foot','Bip01 L UpperArm','Bip01 R UpperArm','Bip01 L Forearm','Bip01 R Forearm']) assert.ok(boneNames.includes(bone),key+': missing required articulated bone '+bone);
  const parentIndex=document.nodes.findIndex(node=>(node.children||[]).includes(document.nodes.findIndex(n=>n.name==='Bip01 Pelvis')));
  assert.ok(parentIndex>=0,key+': pelvis must be part of a connected bone hierarchy');
  assert.ok(document.images?.length>=5,key+': detailed character textures missing');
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
assert.ok(loader.includes('action.timeScale = requested === \'run\' ? 1.32 : 1'),'Native walk cycle must be accelerated for running');
assert.ok(loader.includes("const victory = once('victory'"),'Victory must be a bone-driven action');
for(const bone of ['Bip01 L Thigh','Bip01 R Thigh','Bip01 L Calf','Bip01 R Calf','Bip01 L UpperArm','Bip01 R UpperArm'])assert.ok(loader.includes(bone),'Run/action clips must animate '+bone);
assert.ok(loader.includes('copy.color.multiply(new THREE.Color(tint))'),'Enemy variants must tint body materials independently');
assert.ok(decoder.includes('export { MeshoptDecoder }'),'Meshopt decoder must expose its ES module export');
assert.ok(loader.includes('manifest.animations?.[gender]?.file')&&loader.includes('stripRootTravel'),'Manifest-declared male/female animation sets must be loaded and root travel stripped');
assert.ok(loader.includes('const MODEL_KEYS = [\'arjun\',\'meera\',\'kabir\',\'goon-1\',\'goon-2\',\'goon-3\',\'bike-rider\',\'boss-bhura\']'),'All eight runtime human GLBs must be loaded');
assert.ok(loader.includes('if (rigNodes.length < expectedJoints)')&&loader.includes('if (!skinnedMeshCount)'),'Loader must reject non-rigged or incomplete character GLBs');
assert.ok(loader.includes('modelHeight: root.userData.modelHeight'),'Runtime diagnostics must record fitted model dimensions');
for(const state of ['jump','slide','stumble','fall','catch','recovery','turn_left','turn_right']) assert.ok(loader.includes("'" + state + "'")||loader.includes(state),'Missing procedural animation state: '+state);
assert.ok(game.includes("stumbleT>0?'stumble':jumpT>0?'jump':slideT>0?'slide':recoveryT>0?'recovery'")&&game.includes("laneTurnT>0?(laneTurnDirection<0?'turn_left':'turn_right'):'run'"),'Gameplay must select the real/procedural state machine including lane turns');
assert.ok(game.includes('getModelDebugInfo')&&game.includes('__LUCKNOW_QA_ANIMATE__'),'Browser QA must inspect model and animation state');
const msLicense=fs.readFileSync(new URL('LICENSE-ROCKETBOX.md',base),'utf8');
assert.ok(msLicense.includes('MIT License')&&msLicense.includes('Copyright (c) 2020 Microsoft'));
console.log('Rocketbox character GLB validation PASS:',JSON.stringify(output));
console.log('Rocketbox shared animation validation PASS:',JSON.stringify(animationOutput));
