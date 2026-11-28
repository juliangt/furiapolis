import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { attachAudio } from '@/core/audio';
import { attachInterlude } from '@/core/store/interludeStore';
import { attachCheckpointCapture } from '@/core/store/checkpointStore';
import { attachBossCheckpointSync, devJumpToBossPhase } from '@/core/store/bossStore';
import { attachSavePersistence, useSaveStore } from '@/core/store/saveStore';
import { attachEndingFlow } from '@/core/store/endingFlowStore';
import { devForceEnding } from '@/core/store/endingStore';
import { useCampaignStore } from '@/core/store/campaignStore';
import { readDevBootLevelId } from '@/core/store/devBootLevel';
import { preloadLevelAssets } from '@/scene/levels';
import App from '@/App';
import { attachQaBridge } from '@/qa/qaBridge';
import { attachPhotoBridge } from '@/qa/photoBridge';
import '@/index.css';


// Audio (SPEC 12 §1): the AudioContext is created lazily on the first user
// gesture; attaching here only registers listeners and event-bus hooks.
attachAudio(window);
// Scripted-QA bridge (issue #21, part 5): dev-only `window.__furiapolisQA`.
attachQaBridge();
// Photo bridge (issue #222): dev-only `window.__photo` for cover-art captures.
attachPhotoBridge();

// Save system (SPEC 02 §4): load the versioned save BEFORE React mounts so
// stores (tool slots, settings, puzzles) start from the checkpoint. Corrupt
// or version-mismatched saves are discarded clean — `saveStore.discardedReason`
// + the `save:discarded` event carry the notice (on-screen notice is E19).
attachSavePersistence();
// In-memory respawn checkpoints (issue #6 part 7): capture the session
// snapshot on `checkpoint:requested` alongside the localStorage save.
attachCheckpointCapture();
// Boss retry-at-phase sync (E16 / RF-074): arena station captures re-anchor
// the boss phase and defeat events restart the current phase.
attachBossCheckpointSync();
// Post-ending flow (E17 part 5, issue #18): bus `ending:scene-finished`
// (fired once by the Part-4 scene conductor) opens the summary screen.
attachEndingFlow();
// Slot-upgrade interlude (RF-088, issue #41 part 5): bus conductor for the
// Confitería beat (scripted camera, slot grant, persistence).
attachInterlude();
useSaveStore.getState().loadSave();
// Campaign boot (E07e part 3, SPEC 02 §2.5): pick the boot level from the
// just-loaded save (saved level) or fall back to N1 (new game / discarded
// save). Runs before React mounts so Experience composes the right level
// on its first render.
useCampaignStore.getState().bootFromSave();
// Dev-only boot override (`?level=level-02`, E10 part 1): boot straight into
// a manifest level for traversal verification, bypassing the save's levelId.
// Statically dev-gated like the `?scene=` sandboxes — production builds
// never read the query string. Unknown ids are ignored (fail-safe).
{
  const devLevel = readDevBootLevelId();
  if (devLevel !== null) {
    useCampaignStore.setState({ levelId: devLevel });
  }
  // DEV-ONLY boss-phase jump (`?level=level-08&bossPhase=2`, E16 part 4):
  // boots the arena straight at a boss phase for beat verification — dev
  // builds only (the helper itself is a guarded no-op in production).
  const devBossPhase =
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('bossPhase');
  if (devBossPhase && ['1', '2', '3'].includes(devBossPhase)) {
    devJumpToBossPhase(`phase-${devBossPhase}` as 'phase-1' | 'phase-2' | 'phase-3');
  }
  // DEV-ONLY ending-scene shortcut (`?level=level-08&ending=mediador`, E17
  // part 4, same `?bossPhase=` pattern): forces the RF-043 selection so the
  // ending scenes are verifiable without a full campaign run. Values are the
  // scene ids' suffixes; unknown values are ignored (fail-safe).
  const devEnding =
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('ending');
  const DEV_ENDING_IDS = {
    mediador: 'ending-mediador',
    'torre-cristal': 'ending-torre-cristal',
    'subsuelo-hierro': 'ending-subsuelo-hierro',
  } as const;
  if (devEnding && devEnding in DEV_ENDING_IDS) {
    devForceEnding(DEV_ENDING_IDS[devEnding as keyof typeof DEV_ENDING_IDS]);
    // Issue #76: seed a level-entry checkpoint (same pattern as `advanceTo`)
    // so the story-beat latch persists a save pointing at the dev level
    // instead of `levelId: ''` — without it, reloading without dev shortcuts
    // boots N1 instead of the arena. The guard keys on `lastCheckpoint`
    // (non-null exactly when `loadSave` restored a VALID save above) rather
    // than `hasSave()`: a corrupt/discarded save stays in localStorage, so a
    // `hasSave()` guard would skip the seed and the next story-beat write
    // would resurrect the `levelId: ''` bug from the discarded payload.
    if (useSaveStore.getState().lastCheckpoint === null) {
      // `devLevel` is `string | null` (`null` when the `?level=` param is
      // absent or DEV is off — unreachable inside this `?ending=` branch,
      // but strict TS demands the narrowing; `level-08` is the ending's
      // documented arena level).
      useSaveStore.getState().requestCheckpoint(
        typeof devLevel === 'string' ? devLevel : 'level-08',
        null,
      );
    }
  }
}
// Per-level preloading (E07e part 4, RF-084): fetch ONLY the boot level's
// assets (kit pieces + player) instead of the whole registry. The downloads
// register in DefaultLoadingManager, so the loading screen reports real
// progress and gates entry on actual completion.
preloadLevelAssets(useCampaignStore.getState().levelId);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
