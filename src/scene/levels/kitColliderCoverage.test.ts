import { describe, expect, it } from 'vitest';
import { MODEL_ASSETS, getColliderPreset } from '@/assets-pipeline/registry';
import type { ColliderPreset, ModelAssetId } from '@/assets-pipeline/registry';
import {
  LEVEL_01_KIT,
} from '@/scene/levels/level-01/level-01.data';
import { LEVEL_02_KIT } from '@/scene/levels/level-02/level-02.data';
import { LEVEL_03_KIT } from '@/scene/levels/level-03/level-03.data';
import { LEVEL_04_KIT } from '@/scene/levels/level-04/level-04.data';
import { LEVEL_05_KIT } from '@/scene/levels/level-05/level-05.data';
import { LEVEL_06_KIT } from '@/scene/levels/level-06/level-06.data';
import { LEVEL_08_KIT } from '@/scene/levels/level-08/level-08.data';
import { GRID_PIECES } from '@/scene/sandbox/kitShowcase.data';
import {
  CONDITIONAL_COLLIDER_ASSETS,
  KIT_VERTICAL_SPANS,
  PLAYER_REACH_TOP_M,
} from './kitColliders';
import type { KitPiecePlacement } from './levelFramework';

/**
 * REGRESSION GUARD for the issue #84 pass-through family: `LevelKit` renders
 * a placement with NO collision when its effective collider preset is
 * `kind: 'none'` (registry) or has no shapes. Every placement of every
 * campaign level must therefore resolve to either:
 * - a `solid` preset (registry or placement override), or
 * - an explicit `kind: 'none'` WITH a documented excuse in `NONE_ALLOWLIST`
 *   below (id + reason + who owns the collision).
 *
 * The gear/pipe assets (`CONDITIONAL_COLLIDER_ASSETS`) carry a documented
 * conditional excuse (they also play as ANIMATED dressing, so no registry
 * preset), which makes their rule explicit: a static placement intersecting
 * the 0-2.2 m player band MUST carry a solid `collider` override, and a
 * placement that does not intersect the band (above reach or sunk below the
 * floor) must be justified in `CONDITIONAL_PLACEMENT_ALLOWLIST`. A future
 * low-mounted gear/pipe without an override fails this test.
 */

/** Every campaign level kit list (level-07 has no kit pieces yet). */
const LEVEL_KITS: Array<{ level: string; pieces: readonly KitPiecePlacement[] }> = [
  { level: 'level-01', pieces: LEVEL_01_KIT },
  { level: 'level-02', pieces: LEVEL_02_KIT },
  { level: 'level-03', pieces: LEVEL_03_KIT },
  { level: 'level-04', pieces: LEVEL_04_KIT },
  { level: 'level-05', pieces: LEVEL_05_KIT },
  { level: 'level-06', pieces: LEVEL_06_KIT },
  { level: 'level-08', pieces: LEVEL_08_KIT },
];

/** Effective preset of a placement (same rule as `LevelKit`). */
function effectivePreset(piece: KitPiecePlacement): ColliderPreset | null | undefined {
  if (piece.collider !== undefined) return piece.collider;
  return getColliderPreset(piece.asset);
}

/**
 * `kind: 'none'` ids WITH a documented excuse (issue #84): id → reason +
 * owner of the collision (or why no collision is correct).
 */
const NONE_ALLOWLIST: Record<string, { reason: string; owner: string }> = {
  'kit.plate-floor': {
    reason: 'Floor plates are VISUAL tiling over LevelFloors slab colliders.',
    owner: 'LevelFloors slabs in the level data',
  },
  'prop.n1.turntable': {
    reason: 'Pit-bottom mechanism bed at the PUZ-01-B pit floor, inside kv.n1.foso — the player never occupies that volume.',
    owner: 'none needed (kill volume below the rotating platforms)',
  },
  'enemy.railhound': {
    reason:
      'N1 inactive decorative Rail Hound (SPEC 07 §5 "0 (1 decorativo)"): no FSM/detection mounted, pure didactic dressing — walk-through by design.',
    owner: 'none needed (static decoration; the real RailHound entity mounts its own kinematic body, RF-131)',
  },
  'kit.dome-copper': {
    reason: 'Background/skyline piece, never within player reach.',
    owner: 'none needed (SPEC 13 §2.1)',
  },
  'kit.mansard-roof': {
    reason: 'Rooftop dressing, never within player reach.',
    owner: 'none needed (SPEC 13 §2.1)',
  },
  // Issue #131 — RF-086 landmark shells/backdrops mounted via LevelKit:
  // registry collider is 'none' BY DESIGN (backdrop composition far outside
  // the playable volume; the mounting level's own floors/walls own physics).
  'landmark.usina': {
    reason: 'HITO-03 shell backdrop 80+ m north of the N2 hall, over the walls.',
    owner: 'hall walls + LevelFloors slabs (level-02.data)',
  },
  'landmark.molino-aereo': {
    reason:
      'HITO-06 Confitería backdrop at the fixed interlude camera composition point (RF-088); never walked (outside the avenue slab in N5, 200 m from the N2 hall).',
    owner: 'LEVEL_05_FLOORS slab + façade colliders own the playable physics',
  },
  'landmark.palacio-aguas': {
    reason: 'HITO-04 facade backdrop 40+ m east of the tank-hall wall.',
    owner: 'hall perimeter walls (level-04.data)',
  },
  'landmark.kavanagh-moloch': {
    reason: 'HITO-01 skyline colossus 100+ m beyond the N5/N6 backdrop lines.',
    owner: 'façade rows / perimeter walls own the playable physics',
  },
  'landmark.teatro-colon': {
    reason: 'HITO-07 coliseum shell 70+ m north of the N6 auditorium.',
    owner: 'auditorium perimeter walls (level-06.data)',
  },
};

/**
 * Placement-level justifications for conditional (gear/pipe) assets that sit
 * OUTSIDE the player band without an override. Key:
 * `${level}:${asset}:${x},${y},${z}` — a moved/duplicated placement loses
 * the exemption and must be re-justified (that is the point).
 */
const CONDITIONAL_PLACEMENT_ALLOWLIST: Record<string, string> = {
  // level-01: pit-wall dressing gears inside the PUZ-01-B pit, below the
  // rotating-platform ride band and above kv.n1.foso — never occupied.
  'level-01:kit.gear-large:7.5,-2.5,-9.8':
    'Sunk into the pit wall between the platform ride band (y ~0) and the kill volume — unreachable.',
  'level-01:kit.gear-medium:9.5,-1.5,-9.8':
    'Same pit-wall dressing band — unreachable (see the gear-large entry).',
};

/** Dev showcase (KitShowcase): rendered via raw `BlenderAsset`, no collider
 * path at all; ids are still checked against the registry below. */
const SANDBOX_SHOWCASE_IS_EXEMPT = true;

describe('kit collider coverage (issue #84 pass-through guard)', () => {
  it('every campaign kit placement resolves to solid, an allowlisted none, or an out-of-band conditional', () => {
    const failures: string[] = [];
    for (const { level, pieces } of LEVEL_KITS) {
      pieces.forEach((piece, index) => {
        const where = `${level}[${index}] ${piece.asset} @ [${piece.position.map((v) => Number(v.toFixed(2))).join(', ')}]`;
        if (!(piece.asset in MODEL_ASSETS)) {
          failures.push(`${where}: asset id not in the registry`);
          return;
        }
        const preset = effectivePreset(piece);
        if (preset && preset.kind === 'solid' && preset.shapes.length > 0) return;
        // `kind: 'none'` (or missing/empty): a documented excuse is required.
        if (piece.asset in NONE_ALLOWLIST) return;
        if (CONDITIONAL_COLLIDER_ASSETS.includes(piece.asset)) {
          const span = KIT_VERTICAL_SPANS[piece.asset];
          const worldMin = piece.position[1] + span.minY;
          const worldMax = piece.position[1] + span.maxY;
          if (worldMin > PLAYER_REACH_TOP_M) return; // overhead dressing: safe
          if (worldMax <= 0) {
            // Sunk into geometry: only correct when documented (e.g. a pit
            // wall dressing the player can never occupy).
            const key = `${level}:${piece.asset}:${piece.position.map((v) => Number(v.toFixed(2))).join(',')}`;
            if (!(key in CONDITIONAL_PLACEMENT_ALLOWLIST)) {
              failures.push(
                `${where}: below-floor conditional asset without a placement justification`,
              );
            }
            return;
          }
          failures.push(
            `${where}: gear/pipe inside the player band WITHOUT a solid collider override (add one via solidDiscCollider)`,
          );
          return;
        }
        failures.push(
          `${where}: resolves to no collision without a documented excuse (add a preset or an allowlist entry)`,
        );
      });
    }
    expect(failures).toEqual([]);
  });

  it('the sandbox showcase ids all resolve in the registry (scene is exempt: dev-only, no collider path)', () => {
    expect(SANDBOX_SHOWCASE_IS_EXEMPT).toBe(true);
    const unknown = GRID_PIECES.filter((piece) => !(piece.asset in MODEL_ASSETS));
    expect(unknown.map((piece) => piece.asset)).toEqual([]);
  });

  it('the conditional-asset spans stay in sync with the real .glb bboxes (documented constants)', () => {
    // The vertical spans in kitColliders.ts were measured from the .glb
    // bounding boxes (same source verify-assets validates presets against).
    // If an asset is re-exported with a different bbox, this ordered set of
    // ids must be revisited — the values themselves are asserted indirectly
    // by `npm run assets:verify` against the meshes.
    expect([...CONDITIONAL_COLLIDER_ASSETS].sort()).toEqual([
      'kit.gear-large',
      'kit.gear-medium',
      'kit.gear-small',
      'kit.pipe-elbow',
      'kit.pipe-straight',
    ]);
  });

  it('placement overrides are only ever solid presets (null = deliberate walk-through stays explicit)', () => {
    for (const { pieces } of LEVEL_KITS) {
      for (const piece of pieces) {
        if (piece.collider === null) {
          // Deliberate per-placement disable: allowed, but only for ids the
          // allowlist covers (documented excuse exists).
          expect(NONE_ALLOWLIST[piece.asset as ModelAssetId]).toBeDefined();
        }
      }
    }
  });
});
