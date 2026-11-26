import { audioEngine } from '@/core/audio';
import { gameEvents } from '@/core/events';
import { useSettingsStore } from '@/core/store';
import { useBalanceStore } from '@/core/store/balanceStore';
import { useBalanceUiStore } from '@/core/store/balanceUiStore';
import { usePauseMenuStore } from '@/core/store/pauseMenuStore';
import { useBossStore } from '@/core/store/bossStore';
import { useCampaignStore } from '@/core/store/campaignStore';
import { useCheckpointStore } from '@/core/store/checkpointStore';
import { useEndingFlowStore } from '@/core/store/endingFlowStore';
import { useEndingStore } from '@/core/store/endingStore';
import { useGameStore } from '@/core/store/gameStore';
import { useHarmonyStore } from '@/core/store/harmonyStore';
import { useSaveStore } from '@/core/store/saveStore';
import { useToolStore } from '@/core/store/toolStore';
import { SAVE_STORAGE_KEY } from '@/core/systems/save';
import { LEVELS } from '@/core/config';

/**
 * DEV-ONLY scripted-QA bridge (issue #21, part 5). Exposes the event bus and
 * the game stores on `window.__furiapolisQA` so an automation session can
 * drive full campaigns, death loops and corrupt-save scenarios from the
 * console without touching production behavior. Static dev gate: the bundle
 * tree-shakes the whole call in production builds (same pattern as
 * `?level=` / `?bossPhase=` dev fixtures in `main.tsx`).
 *
 * Read/write access is store-level on purpose: this is test instrumentation,
 * not a gameplay API — nothing in `scene/` or `ui/` may consume it.
 */
export function attachQaBridge(): void {
  if (!import.meta.env.DEV) return;
  // Console error collector: installed at module-eval time (before React
  // mounts) so scripted runs see boot-time errors too, not just post-load.
  const consoleErrors: string[] = [];
  window.addEventListener('error', (e) => {
    consoleErrors.push(`error: ${e.message} @ ${e.filename}:${e.lineno}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    consoleErrors.push(`unhandledrejection: ${String(e.reason)}`);
  });
  (window as unknown as Record<string, unknown>).__furiapolisQA = {
    consoleErrors,
    gameEvents,
    SAVE_STORAGE_KEY,
    LEVELS,
    // Accessibility/verification extras (issue #21 part 6): settings and the
    // audio engine snapshot let scripted QA check RF-106/RF-107 wiring and
    // volume-bus plumbing without DOM scraping.
    audioEngine,
    stores: {
      settings: useSettingsStore,
      balance: useBalanceStore,
      balanceUi: useBalanceUiStore,
      pauseMenu: usePauseMenuStore,
      boss: useBossStore,
      campaign: useCampaignStore,
      checkpoint: useCheckpointStore,
      endingFlow: useEndingFlowStore,
      ending: useEndingStore,
      game: useGameStore,
      harmony: useHarmonyStore,
      save: useSaveStore,
      tool: useToolStore,
    },
  };
}
