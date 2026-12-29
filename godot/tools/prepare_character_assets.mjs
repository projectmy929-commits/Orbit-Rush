import { mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const outputRoot = path.join(repoRoot, 'godot', 'models', 'runtime');
const models = [
  'arjun', 'meera', 'kabir', 'goon-1', 'goon-2', 'goon-3', 'bike-rider', 'boss-bhura'
].map(key => ({ source: path.join(repoRoot, 'models', key + '.glb'), output: path.join(outputRoot, key + '.glb') }));
const animations = ['male', 'female'].map(gender => ({
  source: path.join(repoRoot, 'models', 'animations', 'rocketbox-anims-' + gender + '.glb'),
  output: path.join(outputRoot, 'animations', 'rocketbox-anims-' + gender + '.glb')
}));

await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

async function prepareAsset(asset) {
  const document = await io.read(asset.source);
  const meshopt = document.getRoot().listExtensionsUsed()
    .find(extension => extension.extensionName === 'EXT_meshopt_compression');
  if (meshopt) meshopt.dispose();
  await document.transform(dequantize());
  const required = document.getRoot().listExtensionsRequired().map(extension => extension.extensionName);
  const unsupported = required.filter(name => name === 'EXT_meshopt_compression' || name === 'KHR_mesh_quantization');
  if (unsupported.length) throw new Error(asset.source + ' still requires unsupported extensions: ' + unsupported.join(', '));
  await mkdir(path.dirname(asset.output), { recursive: true });
  await io.write(asset.output, document);
  const info = await stat(asset.output);
  if (info.size < 1024) throw new Error('Prepared GLB is unexpectedly small: ' + asset.output);
  const preparedBytes = await readFile(asset.output);
  const jsonLength = preparedBytes.readUInt32LE(12);
  const preparedDocument = JSON.parse(preparedBytes.toString('utf8', 20, 20 + jsonLength));
  const blendShapeTargets = (preparedDocument.meshes || []).reduce((sum, mesh) => sum + (mesh.extras?.targetNames?.length || 0), 0);
  console.log('Prepared ' + path.relative(repoRoot, asset.output) + ' (' + info.size + ' bytes, ' + blendShapeTargets + ' blend-shape targets)');
}

for (const asset of [...models, ...animations]) await prepareAsset(asset);
console.log('Godot-compatible character and animation GLBs are ready.');
