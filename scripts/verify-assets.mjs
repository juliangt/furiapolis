/**
 * Automated asset budget/structure gate (SPEC 02 §3, E01 part 3).
 * Usage: node scripts/verify-assets.mjs  (npm run assets:verify)
 *
 * For EVERY .glb under public/models/:
 *  - loads it with GLTFLoader (same loader as the game),
 *  - counts triangles (indexed: index.count/3, unindexed: position.count/3),
 *  - checks .glb file size,
 *  - compares against the normative budget class for its registry id
 *    (mapping from docs/blender/ASSET-IDS.md, embedded below),
 *  - cross-checks MODEL_ASSETS in src/assets-pipeline/registry.ts vs disk.
 *
 * Fails (exit code != 0) on: load error, budget breach, registry entry
 * pointing to a missing file. Orphan .glb files (no registry entry) warn.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

// RF-131 (SPEC 13 §2.1): collider presets live as metadata in the registry.
// registry.ts is erasable-syntax-only TypeScript, so this gate imports it
// directly (run with `node --experimental-strip-types`, see package.json).
const { MODEL_ASSETS } = await import('../src/assets-pipeline/registry.ts');

const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
const { Worker: ThreadWorker } = await import('node:worker_threads');
const { Box3, Vector3 } = await import('three');

// Draco support: kit pieces are Draco-compressed (Blender export, level 7).
// The game resolves the decoder via ASSETS_CONFIG.dracoDecoderPath; in Node
// we shim fetch so decoder requests resolve to the local three.js copies,
// and stub ProgressEvent (not defined in Node, used by FileLoader).
if (typeof globalThis.ProgressEvent === 'undefined') {
  globalThis.ProgressEvent = class ProgressEvent {
    constructor(type, init = {}) {
      this.type = type;
      Object.assign(this, init);
    }
  };
}

// Minimal Worker shim: DRACOLoader builds its decoder worker from a blob URL;
// in Node we record the blob source and run it on a worker_threads worker.
const blobSources = new Map();
if (typeof globalThis.Worker === 'undefined') {
  const OrigBlob = globalThis.Blob;
  globalThis.Blob = class extends OrigBlob {
    constructor(parts, opts) {
      super(parts, opts);
      blobSources.set(this, (parts ?? []).map(String).join('\n'));
    }
  };
  const origCreateObjectURL = URL.createObjectURL.bind(URL);
  const urlToSource = new Map();
  URL.createObjectURL = (blob) => {
    const url = origCreateObjectURL(blob);
    urlToSource.set(url, blobSources.get(blob) ?? '');
    return url;
  };
  const PREAMBLE = `
    import { parentPort } from 'node:worker_threads';
    const self = globalThis;
    const process = undefined; // emscripten takes its browser path (wasmBinary provided)
    self.postMessage = (m) => parentPort.postMessage(m);
    parentPort.on('message', (m) => globalThis.onmessage && globalThis.onmessage({ data: m }));
  `;
  globalThis.Worker = class Worker {
    constructor(url) {
      // ESM eval'd workers are strict: qualify the decoder body's bare
      // `onmessage = ...` assignment so it lands on globalThis.
      const src = PREAMBLE + (urlToSource.get(url) ?? '').replace(
        /\bonmessage\s*=/g,
        'globalThis.onmessage =',
      );
      this._w = new ThreadWorker(src, { eval: true });
      this._w.on('message', (m) => this.onmessage?.({ data: m }));
      this._w.on('error', (e) => this.onerror?.(e));
    }
    postMessage(msg) {
      this._w.postMessage(msg);
    }
    terminate() {
      return this._w.terminate();
    }
    addEventListener() {}
  };
}
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
const origFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.includes('gstatic.com/draco')) {
    const file = url.split('/').pop();
    const local = join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', file);
    if (existsSync(local)) return new Response(readFileSync(local));
  }
  return origFetch(input, init);
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS_DIR = join(ROOT, 'public', 'models');

// ---------------------------------------------------------------------------
// Normative budget classes (SPEC 02 §3 / docs/blender/ASSET-IDS.md)
// ---------------------------------------------------------------------------
const CLASSES = {
  kit: { label: 'kit piece', tris: 5000, kb: 300 },
  prop: { label: 'level prop', tris: 12000, kb: 800 },
  vehicle: { label: 'large vehicle/structure', tris: 25000, kb: 1536 }, // 1.5 MB
  char: { label: 'rigged character', tris: 40000, kb: 3072, lod1Tris: 20000 }, // 3 MB
  enemy: { label: 'rigged enemy', tris: 25000, kb: 2048 }, // 2 MB
  landmark: { label: 'landmark', tris: 50000, kb: 2560 }, // 2.5 MB
  boss: { label: 'boss', tris: 60000, kb: 3072 }, // 3 MB
};

// Per-asset overrides (stricter per-asset budgets from the prompts, always
// <= class budget; per ASSET-IDS.md "the prompt value wins when present").
const ASSET_OVERRIDES = {
  'tool.diapason': { tris: 8000 }, // CHR-02 prompt: 8k tris
  'char.varga': { tris: 25000 }, // Rigged character (NPC, 25k)
  'boss.moloch.core': { tris: 40000 }, // Boss MOLOCH prompt: core 40k
  'boss.moloch.ring': { tris: 6000 }, // ...+ rings 6k each (see matchAssetId)
  // E08 part 3 — game-system prompts (docs/blender/sistemas/)
  'game.calibration-station': { tris: 7000 }, // GAME-01 prompt: 7k
  'game.node-turbine': { tris: 5000 }, // GAME-03 prompt: 5k
  'game.node-coil': { tris: 4500 }, // GAME-04 prompt: 4.5k
  'game.floodgate': { tris: 7000 }, // GAME-05 prompt: 7k
  'game.balance-valve': { tris: 8000 }, // GAME-02 prompt: 8k
  // E09b part 1 — narrative channel prompts (docs/blender/personajes/)
  'prop.voice-tube': { tris: 4000 }, // CHR-04 prompt: 4k
  'prop.vance-screen': { tris: 6000 }, // CHR-05 prompt: 6k
  // E10 part 7 — N2 prop prompts (docs/blender/props/) + GAME-06
  // (override keys use the file-stem registryId: `prop.<stem>`)
  'prop.n2-boiler': { tris: 10000 }, // PROP-N2-01 prompt: 10k
  'prop.n2-piston': { tris: 8000 }, // PROP-N2-03 prompt: 8k
  'prop.n2-master-valve': { tris: 7000 }, // PROP-N2-04 prompt: 7k
  'game.lift-platform': { tris: 5000 }, // GAME-06 prompt: 5k
  // E12 props task — N4 prop prompts (docs/blender/props/)
  'prop.n4-iron-tank': { tris: 8000 }, // PROP-N4-01 prompt: 8k
  'prop.n4-pressure-chamber': { tris: 12000 }, // PROP-N4-02 prompt: 12k (= class)
  'prop.n4-hydraulic-panel': { tris: 6000 }, // PROP-N4-03 prompt: 6k
  // E13 assets task — N5 prop prompts (docs/blender/props/)
  'prop.n5-searchlight': { tris: 9000 }, // PROP-N5-01 prompt: 9k
  'prop.n5-tram': { tris: 9000 }, // PROP-N5-03 prompt: 9k
  'prop.n5-tram-station': { tris: 12000 }, // PROP-N5-04 prompt: 12k (= class)
  // E14 assets task — N6 prop prompts (docs/blender/props/)
  'prop.n6-box-seat': { tris: 7000 }, // PROP-N6-01 prompt: 7k
  'prop.n6-resonator': { tris: 6000 }, // PROP-N6-02 prompt: 6k
  'prop.n6-stage-rig': { tris: 12000 }, // PROP-N6-03 prompt: 12k (= class)
  // E15 part 3 — ENM-04 + PROP-N8-04 prompts (docs/blender/)
  'enemy.spark-swarm': { tris: 6000 }, // ENM-04 prompt: 6k (enemy-vfx core)
  'prop.n8-lightning-rod': { tris: 5000 }, // PROP-N8-04 prompt: 5k
  // E17 part 1 — landmark prompts (docs/blender/hitos/)
  'landmark.obelisco': { tris: 30000 }, // HITO-05 prompt: 30k
  'landmark.babel-dome': { tris: 50000 }, // HITO-08 prompt: 50k (= class)
  // Issue #131 — remaining landmark prompts (docs/blender/hitos/)
  'landmark.kavanagh-moloch': { tris: 50000 }, // HITO-01 prompt: 50k (= class)
  'landmark.barolo-rotwang': { tris: 50000 }, // HITO-02 prompt: 50k (= class)
  'landmark.usina': { tris: 45000 }, // HITO-03 prompt: 45k
  'landmark.palacio-aguas': { tris: 45000 }, // HITO-04 prompt: 45k
  'landmark.molino-aereo': { tris: 35000 }, // HITO-06 prompt: 35k
  'landmark.teatro-colon': { tris: 45000 }, // HITO-07 prompt: 45k
  // E16 part 3 — Boss Phase-1 prop prompts (docs/blender/props/)
  'prop.n8-pendulum': { tris: 5000 }, // PROP-N8-02 prompt: 5k
  'prop.n8-ring-regulator': { tris: 6000 }, // PROP-N8-03 prompt: 6k
  'prop.n8-ring-walkway': { tris: 8000 }, // PROP-N8-01 prompt: 8k
  // E15 part 5 — N7 vertigo-art prop prompts (docs/blender/props/)
  'prop.n7-spiral-stairs': { tris: 10000 }, // PROP-N7-01 prompt: 10k
  'prop.n7-glass-walkway': { tris: 6000 }, // PROP-N7-02 prompt: 6k
  'prop.n7-tesla-coil': { tris: 10000 }, // PROP-N7-03 prompt: 10k
  'prop.n7-pulse-emitter': { tris: 12000 }, // PROP-N7-04 prompt: 12k (= class)
};

// Registry id -> budget class key (from docs/blender/ASSET-IDS.md).
// Lookup is done on the id with '.'/'-' stripped, so file stems like
// `n1-wagon` (folder prefix `prop`) resolve to the same key as the dotted
// registry id `prop.n1.wagon`.
const ID_CLASS = {
  // Modular kit (20)
  ...Object.fromEntries(
    [
      'wall-brick-straight', 'wall-brick-arch', 'vault-tunnel', 'beam-riveted',
      'column-artdeco', 'column-foundry', 'dome-copper', 'railing-straight',
      'railing-curve', 'gear-small', 'gear-medium', 'gear-large',
      'pipe-straight', 'pipe-elbow', 'lamp-monumental', 'valve-giant',
      'plate-floor', 'walkway-stairs', 'facade-artdeco', 'mansard-roof',
    ].map((n) => [norm(`kit.${n}`), 'kit']),
  ),
  // Characters (5)
  charkael: 'char',
  tooldiapason: 'prop',
  charvarga: 'char',
  propvoicetube: 'prop',
  propvancescreen: 'prop',
  // Enemies (4)
  enemywatcher: 'enemy',
  enemyrailhound: 'enemy',
  enemysearchlightturret: 'prop',
  enemysparkswarm: 'prop',
  // Boss (1) — handled specially below (core + 4 rings)
  bossmoloch: 'boss',
  // Landmarks (8)
  ...Object.fromEntries(
    [
      'kavanagh-moloch', 'barolo-rotwang', 'usina', 'palacio-aguas',
      'obelisco', 'molino-aereo', 'teatro-colon', 'babel-dome',
    ].map((n) => [norm(`landmark.${n}`), 'landmark']),
  ),
  // Level props (31)
  propn1wagon: 'vehicle',
  propn1locomotive: 'vehicle',
  propn1substation: 'prop',
  propn1funicular: 'vehicle',
  propn1turntable: 'prop',
  propn2boiler: 'prop',
  propn2turbine: 'prop',
  propn2piston: 'prop',
  propn2mastervalve: 'prop',
  propn3silo: 'prop',
  propn3gantrycrane: 'vehicle',
  propn3ferrycar: 'vehicle',
  propn3container: 'prop',
  propn4irontank: 'prop',
  propn4pressurechamber: 'prop',
  propn4hydraulicpanel: 'prop',
  propn5searchlight: 'prop',
  propn5stainedglass: 'prop',
  propn5tram: 'vehicle',
  propn5tramstation: 'prop',
  propn6boxseat: 'prop',
  propn6resonator: 'prop',
  propn6stagerig: 'prop',
  propn7spiralstairs: 'prop',
  propn7glasswalkway: 'prop',
  propn7teslacoil: 'prop',
  propn7pulseemitter: 'prop',
  propn8ringwalkway: 'prop',
  propn8pendulum: 'prop',
  propn8ringregulator: 'prop',
  propn8lightningrod: 'prop',
  // Game systems (6)
  ...Object.fromEntries(
    [
      'calibration-station', 'balance-valve', 'node-turbine', 'node-coil',
      'floodgate', 'lift-platform',
    ].map((n) => [norm(`game.${n}`), 'prop']),
  ),
  // Dev fixtures
  testmonolith: 'kit',
  testcrate: 'kit',
};

// Folder -> registry-id prefix (README convention).
const FOLDER_PREFIX = {
  kit: 'kit',
  chars: 'char', // folder allows char./tool./npc./prop.
  enemies: 'enemy',
  landmarks: 'landmark',
  props: 'prop',
  game: 'game',
  boss: 'boss',
  test: 'test',
};

/** Normalize an id for lookup (dots and hyphens stripped). */
function norm(id) {
  return id.replace(/[.-]/g, '').toLowerCase();
}

/**
 * Resolve (registryId, classKey, effectiveBudget) for a file.
 * Returns { registryId, classKey, budget, warning } where warning is set for
 * unknown ids (default: strictest sensible default = kit budgets).
 */
function classify(relPath) {
  const [folder, file] = relPath.split('/');
  const stem = file.replace(/\.glb$/i, '');
  const prefix = FOLDER_PREFIX[folder];
  const registryId = prefix ? `${prefix}.${stem}` : stem;
  const key = norm(registryId);

  // Boss MOLOCH special case: 5 files (core + 4 rings) under boss/.
  if (folder === 'boss' && stem.startsWith('moloch')) {
    if (/ring/.test(stem)) {
      return {
        registryId,
        classKey: 'boss',
        budget: { ...CLASSES.boss, tris: ASSET_OVERRIDES['boss.moloch.ring'].tris, label: 'boss ring' },
      };
    }
    return {
      registryId,
      classKey: 'boss',
      budget: { ...CLASSES.boss, tris: ASSET_OVERRIDES['boss.moloch.core'].tris, label: 'boss core' },
    };
  }

  // CHR-02 Diapasón: `tool.*` registry id but exported to chars/ (see the
  // prefix notes in docs/blender/ASSET-IDS.md) — the filename derives to
  // `char.diapason`, so remap it to the normative id.
  if (folder === 'chars' && stem === 'diapason') {
    const id = 'tool.diapason';
    const budget = { ...CLASSES.prop };
    const override = ASSET_OVERRIDES[id];
    if (override?.tris) budget.tris = Math.min(budget.tris, override.tris);
    return { registryId: id, classKey: 'prop', budget };
  }

  const classKey = ID_CLASS[key];
  if (!classKey) {
    return {
      registryId,
      classKey: 'unknown',
      budget: CLASSES.kit,
      warning: `unknown registry id "${registryId}" (not in ASSET-IDS.md): using default kit budgets`,
    };
  }
  const budget = { ...CLASSES[classKey] };
  const override = ASSET_OVERRIDES[registryId];
  if (override?.tris) budget.tris = Math.min(budget.tris, override.tris);
  return { registryId, classKey, budget };
}

// ---------------------------------------------------------------------------
// File discovery + registry parsing
// ---------------------------------------------------------------------------
function listGlbFiles(dir, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listGlbFiles(full, base));
    else if (entry.isFile() && extname(entry.name).toLowerCase() === '.glb') {
      out.push(relative(base, full));
    }
  }
  return out;
}

/**
 * Lightweight parse of MODEL_ASSETS (no TS import): id -> url.
 * (Replaced by a direct import of the registry module above — the regex
 * parser cannot see the RF-131 collider metadata.)
 */

// ---------------------------------------------------------------------------
// Collider proxy checks (RF-131, SPEC 13 §2.1)
// 'contains': the .glb bbox must fit inside the proxy union.
// 'fit': the proxy must fit inside the .glb bbox (conservative proxies).
// ---------------------------------------------------------------------------
// 3 cm tolerance: proxy presets are gameplay shapes, not render bounds; the
// gate must catch gross mismatches (missing/wrong preset), not mm chatter.
const PROXY_EPS = 0.03;

function shapePoints(shape) {
  // Sample points of the shape used for the 'fit' (inside-bbox) test.
  const [ox, oy, oz] = shape.offset ?? [0, 0, 0];
  const pts = [];
  if (shape.type === 'box') {
    const [hx, hy, hz] = shape.halfExtents;
    const c = Math.cos(shape.rotY ?? 0);
    const s = Math.sin(shape.rotY ?? 0);
    for (const dx of [-hx, hx]) {
      for (const dy of [-hy, hy]) {
        for (const dz of [-hz, hz]) {
          pts.push([ox + dx * c + dz * s, oy + dy, oz - dx * s + dz * c]);
        }
      }
    }
  } else {
    const r = shape.radius;
    for (const dy of [-shape.halfHeight, shape.halfHeight]) {
      for (const dx of [-r, r]) {
        for (const dz of [-r, r]) pts.push([ox + dx, oy + dy, oz + dz]);
      }
    }
  }
  return pts;
}

function pointInShape(p, shape) {
  // Used for the 'contains' (bbox-inside-proxy) test: bbox corners must land
  // in the union of shapes (rotY-aware for boxes).
  const [ox, oy, oz] = shape.offset ?? [0, 0, 0];
  if (shape.type === 'box') {
    const c = Math.cos(shape.rotY ?? 0);
    const s = Math.sin(shape.rotY ?? 0);
    const dx = p[0] - ox;
    const dz = p[2] - oz;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const [hx, hy, hz] = shape.halfExtents;
    return (
      Math.abs(lx) <= hx + PROXY_EPS &&
      Math.abs(p[1] - oy) <= hy + PROXY_EPS &&
      Math.abs(lz) <= hz + PROXY_EPS
    );
  }
  const dx = p[0] - ox;
  const dz = p[2] - oz;
  return (
    dx * dx + dz * dz <= (shape.radius + PROXY_EPS) ** 2 &&
    Math.abs(p[1] - oy) <= shape.halfHeight + PROXY_EPS
  );
}

function bboxCorners(box) {
  const pts = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) pts.push([x, y, z]);
    }
  }
  return pts;
}

function inBBox(p, box) {
  return (
    p[0] >= box.min.x - PROXY_EPS &&
    p[0] <= box.max.x + PROXY_EPS &&
    p[1] >= box.min.y - PROXY_EPS &&
    p[1] <= box.max.y + PROXY_EPS &&
    p[2] >= box.min.z - PROXY_EPS &&
    p[2] <= box.max.z + PROXY_EPS
  );
}

/**
 * Returns an error string for the proxy/bbox mismatch, or null when OK.
 */
function checkColliderProxy(preset, box, label) {
  if (preset.kind !== 'solid') return null;
  const shapes = preset.shapes;
  if (shapes.length === 0) return null;
  if (preset.verify === 'contains') {
    const outside = bboxCorners(box).filter((p) => !shapes.some((s) => pointInShape(p, s)));
    if (outside.length > 0) {
      return `proxy does not contain the .glb bbox (${outside.length}/8 corners outside)`;
    }
    return null;
  }
  // 'fit': every proxy sample point must sit inside the mesh bbox.
  const outside = shapes.flatMap((s) => shapePoints(s)).filter((p) => !inBBox(p, box));
  if (outside.length > 0) {
    return `proxy sticks out of the .glb bbox (${outside.length} sample point(s) outside)`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Player-band walk-through guard (issue #84): a registry entry with NO
// collider preset (or `kind: 'none'`) whose .glb bbox intersects the 0-2.2 m
// player band is a pass-through-class risk. Each such id must be justified
// here (reason + who owns the collision) or via a placement/entity proxy.
// Default: WARNING. `node scripts/verify-assets.mjs --strict-colliders`
// escalates these to ERRORS (used when auditing new props).
// ---------------------------------------------------------------------------
const PLAYER_BAND_TOP_M = 2.2;
const NONE_COLLIDER_EXEMPTIONS = {
  // Dev fixtures (generated): Experience's DEMO_ACTIVE block mounts explicit
  // RigidBody proxies next to them.
  'test.monolith': 'dev demo fixture — explicit proxy mounted in Experience',
  'test.crate': 'dev demo fixture — explicit proxy mounted in Experience',
  // Kit with documented conditional-excuse contracts (see
  // src/scene/levels/kitColliders.ts + kitColliderCoverage.test.ts):
  // animated consumers own any needed collision per placement.
  'kit.gear-small': 'animated dressing — static low placements override via kitColliders (coverage test)',
  'kit.gear-medium': 'animated dressing — static low placements override via kitColliders (coverage test)',
  'kit.gear-large': 'animated dressing — static low placements override via kitColliders (coverage test)',
  'kit.pipe-straight': 'overhead dressing — low static placements override via kitColliders (coverage test)',
  'kit.pipe-elbow': 'overhead dressing — low static placements override via kitColliders (coverage test)',
  'kit.plate-floor': 'collision owned by LevelFloors slabs',
  'kit.dome-copper': 'background skyline, out of reach',
  'kit.mansard-roof': 'rooftop dressing, out of reach',
  // Entities mounting their own bodies over the mesh (RF-131):
  'char.kael': 'player capsule is the body (character controller)',
  'char.varga': 'non-combat NPC, mesh never collides',
  'tool.diapason': 'attached prop on Kael fork mount',
  'enemy.watcher': 'kinematic body owned by the Watcher entity',
  'enemy.railhound': 'kinematic body owned by the RailHound entity',
  'enemy.searchlight-turret': 'fixed body + housing collider owned by the entity',
  'enemy.spark-swarm': 'kinematic body owned by the SparkSwarm entity',
  'game.calibration-station': 'CalibrationStation mounts its own cylinder proxy',
  'game.balance-valve': 'BalanceValve mounts its own fixed box proxy',
  'game.node-turbine': 'FrequencyNode mounts its own housing proxy (issue #84)',
  'game.node-coil': 'FrequencyNode mounts its own housing proxy (issue #84)',
  'game.floodgate': 'SubstationPuzzle owns the gate CuboidCollider',
  'game.lift-platform': 'consuming KinematicCarrier owns the deck collider',
  'prop.n1.wagon': 'WagonPuzzle owns the explicit collider (drops on departure)',
  'prop.n1.funicular': 'KinematicCarrier owns deck + interior colliders',
  'prop.n1.turntable': 'pit-bottom dressing inside kv.n1.foso, unreachable',
  'prop.n2.boiler': 'placement disc proxies in level-02 data (issue #84)',
  'prop.n2.piston': 'KinematicCarrier owns the deck collider',
  'prop.n2.master-valve': 'dressing on the MasterValve procedural body (walk-through by design)',
  'prop.n4.pressure-chamber': 'PUZ-04-A CuboidColliders own the chamber shell',
  'prop.n6.box-seat': 'KinematicCarrier owns the deck collider',
  'prop.n6.resonator': 'Resonator entity mounts its own housing proxy (issue #84)',
  'prop.n6.stage-rig': 'below the rideable stage deck, dressing only',
  'prop.n7.glass-walkway': 'walkability owned by declared slab colliders',
  'prop.n7.spiral-stairs': 'walkability owned by declared ramp/slab colliders',
  'prop.n7.tesla-coil': 'dressing; functional zones declared separately',
  'prop.n7.pulse-emitter': 'dressing on lab floor/walls colliders',
  'prop.n8.pendulum': 'kinematic body owned by MolochPhase1 (issue #84)',
  'prop.n8.ring-regulator': 'fixed proxy owned by the boss regulator entities (issue #84)',
  'prop.n8.ring-walkway': 'walkability owned by the RingWalkway carrier',
  'prop.n8.lightning-rod': 'LightningRod entity owns the base collider',
  'boss.moloch.core': 'suspended arena core, meshes never collide',
  'boss.moloch.ring-a': 'walkable collision owned by KinematicCarrier rings',
  'boss.moloch.ring-b': 'walkable collision owned by KinematicCarrier rings',
  'boss.moloch.ring-c': 'walkable collision owned by KinematicCarrier rings',
  'boss.moloch.ring-d': 'walkable collision owned by KinematicCarrier rings',
  'landmark.obelisco': 'backdrop; access scene declares its own collision',
  'landmark.babel-dome': 'backdrop; arena floors own the collision',
  // Issue #131 — background/shell landmarks; mounting levels own physics.
  'landmark.kavanagh-moloch': 'skyline backdrop; mounting level owns physics',
  'landmark.barolo-rotwang': 'tower shell; N7 interior composed with kit props',
  'landmark.usina': 'shell backdrop; N2 interior composed with kit + props',
  'landmark.palacio-aguas': 'facade backdrop; N4 tank maze composed with kit',
  'landmark.molino-aereo': 'refuge backdrop/shell; interlude + signage dressing',
  'landmark.teatro-colon': 'coliseum shell; N6 auditorium composed with kit',
  'prop.n5.searchlight': 'rooftop fixture; level walls/pole carry physics',
  'prop.n5.tram': 'PUZ-05-C carrier owns the deck collider',
};
const strictColliders = process.argv.includes('--strict-colliders');
const NORM_EXEMPTIONS = new Map(
  Object.entries(NONE_COLLIDER_EXEMPTIONS).map(([id, why]) => [norm(id), why]),
);
const noneExempt = (id) => NORM_EXEMPTIONS.has(norm(id));

/** Band overlap in LOCAL space (placement origin = asset origin at y 0). */
function bboxIntersectsPlayerBand(box) {
  return box.min.y <= PLAYER_BAND_TOP_M && box.max.y >= 0;
}

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------
const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);
const NORM_MODEL_ASSETS = new Map(
  Object.entries(MODEL_ASSETS).map(([id, def]) => [norm(id), def]),
);
const rows = [];
const errors = [];
const warnings = [];

function countTriangles(gltf) {
  let tris = 0;
  gltf.scene.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const g = child.geometry;
    tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
  });
  return tris;
}

const glbFiles = listGlbFiles(MODELS_DIR);

for (const rel of glbFiles) {
  const abs = join(MODELS_DIR, rel);
  const label = `models/${rel}`;
  let loaded;
  try {
    const buffer = readFileSync(abs);
    loaded = await loader.parseAsync(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      '',
    );
  } catch (err) {
    errors.push(`${label}: GLTFLoader FAILED to load: ${err?.message ?? err}`);
    continue;
  }

  const tris = countTriangles(loaded);
  const sizeKb = Math.ceil(readFileSync(abs).byteLength / 1024);
  const { registryId, classKey, budget, warning } = classify(rel);
  if (warning) warnings.push(`${label}: ${warning}`);

  // RF-131: collider proxy preset vs the real .glb bounding box. Lookup is
  // norm-based: file-stem ids like `prop.n4-iron-tank` map onto the dotted
  // registry ids (`prop.n4.iron-tank`) — dots/hyphens stripped.
  const preset =
    MODEL_ASSETS[registryId]?.collider ??
    NORM_MODEL_ASSETS.get(norm(registryId))?.collider;
  const box = new Box3().setFromObject(loaded.scene);
  let proxyStatus = '';
  if (preset && preset.kind === 'solid') {
    const proxyError = checkColliderProxy(preset, box, label);
    if (proxyError) {
      errors.push(
        `${label}: [${registryId}] collider proxy ${proxyError} ` +
          `(bbox min ${[box.min.x, box.min.y, box.min.z].map((v) => v.toFixed(2))} ` +
          `max ${[box.max.x, box.max.y, box.max.z].map((v) => v.toFixed(2))})`,
      );
      proxyStatus = 'PROXY-FAIL';
    } else {
      proxyStatus = `proxy-${preset.verify}`;
    }
  } else if (!preset || preset.kind === 'none') {
    proxyStatus = 'none';
    // Issue #84 hardening: a collider-less asset whose .glb reaches into the
    // 0-2.2 m player band must be justified in NONE_COLLIDER_EXEMPTIONS.
    if (bboxIntersectsPlayerBand(box) && !noneExempt(registryId)) {
      const msg =
        `${label}: [${registryId}] no collider preset but the .glb bbox reaches the ` +
        `0-${PLAYER_BAND_TOP_M} m player band (y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)}) — ` +
        `add a preset/proxy or justify it in NONE_COLLIDER_EXEMPTIONS`;
      if (strictColliders) errors.push(msg);
      else warnings.push(msg);
    }
  }

  // LOD1 handling: geometry name containing "lod1" -> warning-only LOD1 limit.
  let isLod1 = false;
  loaded.scene.traverse((child) => {
    if (child.isMesh && /lod1/i.test(child.name ?? '')) isLod1 = true;
  });
  const trisBudget = isLod1 && budget.lod1Tris ? budget.lod1Tris : budget.tris;
  const trisOk = tris <= trisBudget;
  const sizeOk = sizeKb <= budget.kb;

  let status = 'OK';
  if (!trisOk && !sizeOk) status = 'OVER(tris+size)';
  else if (!trisOk) status = isLod1 ? 'OVER-LOD1(warn)' : 'OVER(tris)';
  else if (!sizeOk) status = 'OVER(size)';

  if (!trisOk) {
    const msg = `${label}: ${tris} tris > ${trisBudget} budget (class ${classKey}${isLod1 ? ', LOD1' : ''})`;
    if (isLod1) warnings.push(msg);
    else errors.push(msg);
  }
  if (!sizeOk) {
    errors.push(`${label}: ${sizeKb} KB > ${budget.kb} KB budget (class ${classKey})`);
  }

  // Clip contract: registry entries declaring `animations` must find every
  // listed name among the .glb's actual glTF clips (ENM-01, chr rigs).
  const declared = MODEL_ASSETS[registryId]?.animations;
  let clipStatus = '';
  if (declared) {
    const actual = new Set(loaded.animations.map((a) => a.name));
    const missing = declared.filter((name) => !actual.has(name));
    if (missing.length > 0) {
      errors.push(
        `${label}: [${registryId}] missing declared clips: ${missing.join(', ')} ` +
          `(found: ${[...actual].join(', ') || 'none'})`,
      );
      clipStatus = 'CLIPS-FAIL';
    } else {
      clipStatus = `${declared.length} clips`;
    }
  }

  rows.push({
    id: registryId,
    file: rel,
    classKey,
    tris,
    sizeKb,
    budget: `${trisBudget} tris / ${budget.kb} KB`,
    proxy: proxyStatus,
    clips: clipStatus,
    status,
  });
}

// Registry cross-check: every MODEL_ASSETS entry must point to an existing file.
const registry = new Map(Object.entries(MODEL_ASSETS).map(([id, def]) => [id, def.url]));
const onDisk = new Set(glbFiles.map((rel) => `/models/${rel.replaceAll('\\', '/')}`));
const registryPaths = new Set();
for (const [id, url] of registry) {
  const rel = url.replace(/^\//, '');
  registryPaths.add(url);
  if (!existsSync(join(MODELS_DIR, '..', rel))) {
    errors.push(`registry "${id}" points to missing file: ${url}`);
  }
}
// Orphan .glb files on disk with no registry entry -> warning.
for (const url of onDisk) {
  if (!registryPaths.has(url)) {
    warnings.push(`orphan file with no registry entry: ${url}`);
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
const pad = (s, n) => String(s).padEnd(n);
console.log('\n=== Asset budget/structure gate ===\n');
console.log(
  pad('id/file', 34) + pad('class', 12) + pad('tris', 9) + pad('size(KB)', 10) + pad('budget', 20) + pad('proxy', 14) + 'status',
);
for (const r of rows) {
  console.log(
    pad(r.id, 34) +
      pad(r.classKey, 12) +
      pad(r.tris, 9) +
      pad(r.sizeKb, 10) +
    pad(r.budget, 20) +
    pad(r.proxy, 14) +
    pad(r.clips, 12) +
    r.status,
  );
}
console.log(
  `\nSummary: ${rows.length} asset(s) checked, ${errors.length} error(s), ${warnings.length} warning(s)`,
);
for (const w of warnings) console.log(`  WARN  ${w}`);
for (const e of errors) console.log(`  ERROR ${e}`);

if (errors.length > 0) {
  console.log('\nVERIFY_FAILED');
  process.exitCode = 1;
} else {
  console.log('\nVERIFY_OK');
}
// Release the DRACO worker pool (worker_threads would keep Node alive).
dracoLoader.dispose();
process.exit(process.exitCode || 0);
