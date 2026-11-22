/**
 * Generador de assets .glb de prueba (fixtures) para el pipeline de Blender.
 * Uso: npm run assets
 *
 * Escribe GLB 2.0 válidos y mínimos con NODOS NOMBRADOS, para demostrar el
 * sistema de nodos del pipeline (useNamedNode / nodeName en BlenderAsset).
 * Los .glb reales exportados desde Blender vivirán junto a estos en
 * public/models/. Esto NO sustituye a Blender: son placeholders técnicos.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models', 'test');

const MAGIC_GLB = 0x46546c67; // 'glTF'
const MAGIC_JSON = 0x4e4f534a; // 'JSON'
const MAGIC_BIN = 0x004e4942; // 'BIN\0'
const COMPONENT_FLOAT = 5126;
const COMPONENT_USHORT = 5123;
const TARGET_ARRAY_BUFFER = 34962;
const TARGET_ELEMENT_ARRAY_BUFFER = 34963;

/** Caja con 24 vértices (normales por cara) e índices CCW. */
function boxGeometry(width, height, depth) {
  const x = width / 2;
  const y = height / 2;
  const z = depth / 2;
  const faces = [
    {
      normal: [0, 0, 1],
      corners: [
        [-x, -y, z],
        [x, -y, z],
        [x, y, z],
        [-x, y, z],
      ],
    },
    {
      normal: [0, 0, -1],
      corners: [
        [x, -y, -z],
        [-x, -y, -z],
        [-x, y, -z],
        [x, y, -z],
      ],
    },
    {
      normal: [1, 0, 0],
      corners: [
        [x, -y, z],
        [x, -y, -z],
        [x, y, -z],
        [x, y, z],
      ],
    },
    {
      normal: [-1, 0, 0],
      corners: [
        [-x, -y, -z],
        [-x, -y, z],
        [-x, y, z],
        [-x, y, -z],
      ],
    },
    {
      normal: [0, 1, 0],
      corners: [
        [-x, y, z],
        [x, y, z],
        [x, y, -z],
        [-x, y, -z],
      ],
    },
    {
      normal: [0, -1, 0],
      corners: [
        [-x, -y, -z],
        [x, -y, -z],
        [x, -y, z],
        [-x, -y, z],
      ],
    },
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  for (const face of faces) {
    const base = positions.length / 3;
    for (const [cx, cy, cz] of face.corners) positions.push(cx, cy, cz);
    for (let i = 0; i < 4; i += 1) normals.push(...face.normal);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions, normals, indices };
}

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255,
  ];
}

function concatChunks(chunks, totalLength) {
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Ensambla un GLB (JSON chunk + BIN chunk alineados a 4 bytes). */
function buildGlb(json, bin) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPadding = (4 - (jsonBytes.length % 4)) % 4;
  const jsonPadded = new Uint8Array(jsonBytes.length + jsonPadding);
  jsonPadded.set(jsonBytes);
  jsonPadded.fill(0x20, jsonBytes.length); // padding con espacios, per spec

  const binPadding = (4 - (bin.length % 4)) % 4;
  const binPadded = new Uint8Array(bin.length + binPadding);
  binPadded.set(bin); // padding con ceros

  const totalLength = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
  const glb = new ArrayBuffer(totalLength);
  const view = new DataView(glb);
  const bytes = new Uint8Array(glb);

  view.setUint32(0, MAGIC_GLB, true);
  view.setUint32(4, 2, true); // versión GLB
  view.setUint32(8, totalLength, true);

  view.setUint32(12, jsonPadded.length, true);
  view.setUint32(16, MAGIC_JSON, true);
  bytes.set(jsonPadded, 20);

  const binHeader = 20 + jsonPadded.length;
  view.setUint32(binHeader, binPadded.length, true);
  view.setUint32(binHeader + 4, MAGIC_BIN, true);
  bytes.set(binPadded, binHeader + 8);

  return Buffer.from(glb);
}

class GlbBuilder {
  constructor() {
    this.bufferViews = [];
    this.accessors = [];
    this.materials = [];
    this.meshes = [];
    this.partNodes = [];
    this.binChunks = [];
    this.offset = 0;
  }

  addBufferView(typedArray, target) {
    const bytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const padding = (4 - (this.offset % 4)) % 4;
    if (padding > 0) {
      this.binChunks.push(new Uint8Array(padding));
      this.offset += padding;
    }
    this.binChunks.push(bytes);
    this.bufferViews.push({
      buffer: 0,
      byteOffset: this.offset,
      byteLength: bytes.byteLength,
      target,
    });
    this.offset += bytes.byteLength;
    return this.bufferViews.length - 1;
  }

  addAccessor(viewIndex, type, componentType, count, minMax) {
    const accessor = { bufferView: viewIndex, type, componentType, count };
    if (minMax) {
      accessor.min = minMax.min;
      accessor.max = minMax.max;
    }
    this.accessors.push(accessor);
    return this.accessors.length - 1;
  }

  addMesh(name, geometry, materialIndex) {
    const posArray = new Float32Array(geometry.positions);
    const norArray = new Float32Array(geometry.normals);
    const idxArray = new Uint16Array(geometry.indices);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArray.length; i += 3) {
      for (let c = 0; c < 3; c += 1) {
        min[c] = Math.min(min[c], posArray[i + c]);
        max[c] = Math.max(max[c], posArray[i + c]);
      }
    }

    const posView = this.addBufferView(posArray, TARGET_ARRAY_BUFFER);
    const norView = this.addBufferView(norArray, TARGET_ARRAY_BUFFER);
    const idxView = this.addBufferView(idxArray, TARGET_ELEMENT_ARRAY_BUFFER);
    const posAcc = this.addAccessor(posView, 'VEC3', COMPONENT_FLOAT, posArray.length / 3, {
      min,
      max,
    });
    const norAcc = this.addAccessor(norView, 'VEC3', COMPONENT_FLOAT, norArray.length / 3);
    const idxAcc = this.addAccessor(idxView, 'SCALAR', COMPONENT_USHORT, idxArray.length);

    this.meshes.push({
      name,
      primitives: [
        {
          attributes: { POSITION: posAcc, NORMAL: norAcc },
          indices: idxAcc,
          material: materialIndex,
        },
      ],
    });
    return this.meshes.length - 1;
  }

  addMaterial(name, { baseColor, metallic, roughness, emissive }) {
    const material = {
      name,
      doubleSided: false,
      pbrMetallicRoughness: {
        baseColorFactor: [...hexToRgb(baseColor), 1],
        metallicFactor: metallic,
        roughnessFactor: roughness,
      },
    };
    if (emissive) material.emissiveFactor = hexToRgb(emissive);
    this.materials.push(material);
    return this.materials.length - 1;
  }

  addNode(name, meshIndex, translation) {
    this.partNodes.push({ name, mesh: meshIndex, translation });
    return this.partNodes.length - 1;
  }

  build(rootName) {
    // El root va en el índice 0; sus hijos (las piezas) ocupan 1..n.
    const json = {
      asset: { version: '2.0', generator: 'furiapolis test-asset generator' },
      scene: 0,
      scenes: [{ name: `${rootName}Scene`, nodes: [0] }],
      nodes: [{ name: rootName, children: this.partNodes.map((_, i) => i + 1) }, ...this.partNodes],
      meshes: this.meshes,
      materials: this.materials,
      accessors: this.accessors,
      bufferViews: this.bufferViews,
      buffers: [{ byteLength: this.offset }],
    };
    return buildGlb(json, concatChunks(this.binChunks, this.offset));
  }
}

/** Monolito Art Déco: pedestal + torre + corona + aguja dorada. Alto ~13.7 m. */
function buildMonolith() {
  const builder = new GlbBuilder();
  // Sin envMap los metales puros se ven negros: alejamos los materiales
  // del metal puro para que la luz clave y el contraluz los modelen.
  const pedestalMat = builder.addMaterial('Material_Pedestal', {
    baseColor: '#3d4356',
    metallic: 0.55,
    roughness: 0.45,
  });
  const towerMat = builder.addMaterial('Material_Tower', {
    baseColor: '#2e3547',
    metallic: 0.5,
    roughness: 0.4,
  });
  const goldMat = builder.addMaterial('Material_Gold', {
    baseColor: '#d8a94e',
    metallic: 1,
    roughness: 0.28,
    emissive: '#d8a94e',
  });

  const pedestal = builder.addMesh('Mesh_Pedestal', boxGeometry(4.4, 1.2, 4.4), pedestalMat);
  const tower = builder.addMesh('Mesh_Tower', boxGeometry(2.2, 10, 2.2), towerMat);
  const crown = builder.addMesh('Mesh_Crown', boxGeometry(3.2, 0.7, 3.2), goldMat);
  const spire = builder.addMesh('Mesh_Spire', boxGeometry(0.45, 1.7, 0.45), goldMat);

  builder.addNode('Pedestal', pedestal, [0, 0.6, 0]);
  builder.addNode('Tower', tower, [0, 6.2, 0]);
  builder.addNode('Crown', crown, [0, 11.55, 0]);
  builder.addNode('Spire', spire, [0, 12.75, 0]);

  return builder.build('Monolith');
}

/** Caja de prueba individual (0.95 m, base apoyada en y=0 al colocar a 0.475). */
function buildCrate() {
  const builder = new GlbBuilder();
  const material = builder.addMaterial('Material_Crate', {
    baseColor: '#4a5570',
    metallic: 0.4,
    roughness: 0.5,
  });
  const mesh = builder.addMesh('Mesh_Crate', boxGeometry(0.95, 0.95, 0.95), material);
  builder.addNode('Crate', mesh, [0, 0, 0]);
  return builder.build('Crate');
}

/**
 * Kit fixture: placeholder for `kit.wall-brick-straight` (KIT-01).
 * Validates the end-to-end kit pipeline (E01 part 5): generation -> registry
 * -> budget gate. A single brick-wall box, far below kit budgets
 * (5,000 tris / 300 KB). Replaced by the real Blender export later.
 */
function buildWallBrickStraight() {
  const builder = new GlbBuilder();
  const material = builder.addMaterial('Material_Brick', {
    baseColor: '#8a4b3c',
    metallic: 0.0,
    roughness: 0.9,
  });
  const mesh = builder.addMesh('Mesh_WallBrickStraight', boxGeometry(4, 2.5, 0.3), material);
  builder.addNode('WallBrickStraight', mesh, [0, 1.25, 0]);
  return builder.build('WallBrickStraight');
}

const KIT_OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models', 'kit');

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(KIT_OUT_DIR, { recursive: true });
const monolith = buildMonolith();
const crate = buildCrate();
writeFileSync(join(OUT_DIR, 'monolith.glb'), monolith);
writeFileSync(join(OUT_DIR, 'crate.glb'), crate);
const wall = buildWallBrickStraight();
writeFileSync(join(KIT_OUT_DIR, 'wall-brick-straight.glb'), wall);
console.log(
  `[assets] fixtures generados en ${OUT_DIR}\n  - monolith.glb (${monolith.length} bytes)\n  - crate.glb (${crate.length} bytes)\n` +
    `[assets] kit fixture generado en ${KIT_OUT_DIR}\n  - wall-brick-straight.glb (${wall.length} bytes)`,
);
