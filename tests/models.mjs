import fs from 'node:fs';
import assert from 'node:assert/strict';

const base = new URL('../models/', import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
const required = ['arjun','meera','kabir','goon-1','goon-2','goon-3','bike-rider','boss-bhura'];
assert.deepEqual([...manifest.available].sort(), [...required].sort());
assert.equal(manifest.license, 'CC0-1.0');
assert.equal(manifest.rig.jointCount, 22);

const clips = ['idle','walk','run','jump','fall','wave','punch','death','cheer','dance'];
const output = [];
for (const key of required) {
  const file = fs.readFileSync(new URL(key + '.glb', base));
  assert.equal(file.toString('ascii',0,4), 'glTF', key + ': GLB magic');
  assert.equal(file.readUInt32LE(4), 2, key + ': GLB v2');
  assert.equal(file.readUInt32LE(8), file.length, key + ': declared length matches bytes');
  const jsonLength = file.readUInt32LE(12);
  assert.equal(file.readUInt32LE(16), 0x4e4f534a, key + ': JSON chunk type');
  const document = JSON.parse(file.toString('utf8',20,20+jsonLength));
  assert.equal(document.skins?.length,1,key + ': skin count');
  assert.equal(document.skins[0].joints.length,22,key + ': 22-bone rig');
  assert.equal(document.meshes?.length,1,key + ': one skinned mesh');
  assert.equal(document.images?.length,2,key + ': embedded image count');
  assert.ok(document.images.every(image => Number.isInteger(image.bufferView)),key + ': images embedded in binary');
  const names=(document.animations||[]).map(animation=>animation.name.toLowerCase());
  for(const clip of clips)assert.ok(names.includes(clip),key+': missing '+clip+' animation');
  assert.ok(!names.includes('slide'),key+': source pack should not claim a native slide clip');
  const binaryHeader=20+jsonLength;
  assert.equal(file.readUInt32LE(binaryHeader+4),0x004e4942,key+': BIN chunk type');
  assert.equal(binaryHeader+8+file.readUInt32LE(binaryHeader),file.length,key+': BIN chunk fills the file');
  output.push({key,bytes:file.length,joints:document.skins[0].joints.length,clips:names.length});
}
const loader=fs.readFileSync(new URL('../asset-loader.js',import.meta.url),'utf8');
const game=fs.readFileSync(new URL('../game.js',import.meta.url),'utf8');
assert.ok(loader.includes("stumble: 'fall'")&&loader.includes("catch: 'death'"));
assert.ok(game.includes('hero.model.scale.y=slideT>0?.82:1')&&game.includes('(hero.model?0:(slideT?.36:0))')&&game.includes('hero.model?1:(slideT?.78:1)'),'slide keeps rigged-model feet grounded and retains procedural crouch for fallback');
assert.ok(loader.includes("if (requested === 'slide') return false"),'slide is not falsely claimed to be a GLB clip');
const license=fs.readFileSync(new URL('CC0-LICENSE.txt',base),'utf8');
assert.ok(license.includes('CC0 1.0 Universal'),'CC0 legal text bundled');
console.log('GLB binary integrity PASS:',JSON.stringify(output));
console.log('Animation mapping PASS: Run, Jump, Fall/Stumble, Death/Catch; Slide is explicitly procedural.');
