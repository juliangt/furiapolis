// Verifica los fixtures .glb con el mismo loader que usa el juego (GLTFLoader).
// Uso: node scripts/verify-assets.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models', 'test');

for (const file of ['monolith.glb', 'crate.glb']) {
  const buffer = readFileSync(join(dir, file));
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    '',
  );
  console.log(`\n=== ${file} ===`);
  gltf.scene.traverse((child) => {
    if (child.isMesh) {
      const m = child.material;
      console.log(
        `mesh "${child.name}" pos=${JSON.stringify(child.position.toArray())} tris=${child.geometry.index.count / 3} mat="${m.name}" color=${JSON.stringify(m.color)} emissive=${JSON.stringify(m.emissive)} metal=${m.metalness} rough=${m.roughness}`,
      );
    } else if (child.name) {
      console.log(`node "${child.name}" pos=${JSON.stringify(child.position.toArray())}`);
    }
  });
}
console.log('\nVERIFY_OK');
