import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { preloadRegistry } from '@/assets-pipeline';
import { attachAudio } from '@/core/audio';
import { attachCheckpointCapture } from '@/core/store/checkpointStore';
import { attachSavePersistence, useSaveStore } from '@/core/store/saveStore';
import { useCampaignStore } from '@/core/store/campaignStore';
import App from '@/App';
import '@/index.css';

// Precarga el manifiesto de assets antes de montar React: las descargas se
// registran en DefaultLoadingManager y la pantalla de carga (useProgress)
// las reflejan desde el primer frame.
preloadRegistry();

// Audio (SPEC 12 §1): the AudioContext is created lazily on the first user
// gesture; attaching here only registers listeners and event-bus hooks.
attachAudio(window);

// Save system (SPEC 02 §4): load the versioned save BEFORE React mounts so
// stores (tool slots, settings, puzzles) start from the checkpoint. Corrupt
// or version-mismatched saves are discarded clean — `saveStore.discardedReason`
// + the `save:discarded` event carry the notice (on-screen notice is E19).
attachSavePersistence();
// In-memory respawn checkpoints (issue #6 part 7): capture the session
// snapshot on `checkpoint:requested` alongside the localStorage save.
attachCheckpointCapture();
useSaveStore.getState().loadSave();
// Campaign boot (E07e part 3, SPEC 02 §2.5): pick the boot level from the
// just-loaded save (saved level) or fall back to N1 (new game / discarded
// save). Runs before React mounts so Experience composes the right level
// on its first render.
useCampaignStore.getState().bootFromSave();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
