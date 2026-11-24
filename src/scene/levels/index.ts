import type { ComponentType } from 'react';
import { Level01 } from './level-01/Level01';

/**
 * Campaign level registry (E07e part 3, SPEC 02 §2.5): maps manifest level
 * ids to their scene entry components. The campaign scene consumes it via
 * `CampaignScene`; a new level appends both a `LEVELS` entry in
 * `core/config/levels.config.ts` and a line here — nothing else changes.
 *
 * Registry is total against `LEVELS`: a manifest id without an entry falls
 * back to the first level at the consumption site (config error, fail-safe).
 */
export const LEVEL_COMPONENTS: Readonly<Record<string, ComponentType>> = {
  'level-01': Level01,
};
