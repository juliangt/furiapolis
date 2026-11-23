import { describe, expect, it } from 'vitest';
import {
  collectSchematicCandidates,
  isNodeExcluded,
  type VisionNodeLike,
  type VisionTagNames,
} from './schematicCandidates';

const TAGS: VisionTagNames = { exclude: 'excludeVision', category: 'visionExclude', reveal: 'revealLayer' };

/** Minimal node factory — no three.js import needed. */
function node(userData: Record<string, unknown> = {}, children: VisionNodeLike[] = []): VisionNodeLike {
  return { userData, children };
}

function mesh(userData: Record<string, unknown> = {}): VisionNodeLike {
  return { ...node(userData), isMesh: true };
}

describe('isNodeExcluded', () => {
  it('flags the per-mesh opt-out tag', () => {
    expect(isNodeExcluded({ excludeVision: true }, TAGS)).toBe(true);
  });

  it('flags category and reveal-layer tags', () => {
    expect(isNodeExcluded({ visionExclude: 'sky-background' }, TAGS)).toBe(true);
    expect(isNodeExcluded({ revealLayer: 'cables' }, TAGS)).toBe(true);
  });

  it('does not flag untagged nodes', () => {
    expect(isNodeExcluded({}, TAGS)).toBe(false);
    expect(isNodeExcluded({ unrelated: true }, TAGS)).toBe(false);
  });
});

describe('collectSchematicCandidates', () => {
  it('collects every untagged mesh depth-first', () => {
    const a = mesh();
    const b = mesh();
    const root = node({}, [a, node({}, [b])]);
    expect(collectSchematicCandidates(root, new Set(), TAGS)).toEqual([a, b]);
  });

  it('skips non-mesh nodes', () => {
    const group = node();
    expect(collectSchematicCandidates(node({}, [group]), new Set(), TAGS)).toEqual([]);
  });

  it('skips an excluded mesh and its whole subtree', () => {
    const child = mesh();
    const excludedGroup = node({ excludeVision: true }, [child]);
    const sky = mesh({ visionExclude: 'sky-background' });
    const visible = mesh();
    const root = node({}, [excludedGroup, sky, visible]);
    expect(collectSchematicCandidates(root, new Set(), TAGS)).toEqual([visible]);
  });

  it('skips meshes already in the known set (already swapped)', () => {
    const swapped = mesh();
    const fresh = mesh();
    const root = node({}, [swapped, fresh]);
    expect(collectSchematicCandidates(root, new Set([swapped]), TAGS)).toEqual([fresh]);
  });

  it('returns nothing when everything is known or excluded', () => {
    const known = mesh();
    const ghost = mesh({ revealLayer: 'vision-cone' });
    const root = node({}, [known, ghost]);
    expect(collectSchematicCandidates(root, new Set([known]), TAGS)).toEqual([]);
  });

  it('appends into a provided accumulator without clearing it', () => {
    const fresh = mesh();
    const root = node({}, [fresh]);
    const out: VisionNodeLike[] = [];
    collectSchematicCandidates(root, new Set(), TAGS, out);
    expect(out).toEqual([fresh]);
  });
});
