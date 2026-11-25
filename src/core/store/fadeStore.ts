import { create } from 'zustand';

/**
 * Minimal screen-fade conductor (E17 part 1, issue #18 — plan risk note:
 * "the hand-over between player control and the scripted camera is today a
 * cut without fade (SPEC 06 §2); here the fade is needed").
 *
 * Pure state + commands — zero per-frame work. The DOM overlay
 * (`ui/FadeOverlay.tsx`) subscribes reactively and lets CSS run the
 * opacity transition; scene code calls `fadeOut` / `fadeIn` around camera
 * hand-overs (the N8 access elevator ride). The fade is presentation-only:
 * it never gates gameplay input.
 */
interface FadeStoreState {
  /** true = screen covered (black). */
  active: boolean;
  /** CSS transition duration of the LAST requested fade (ms). */
  durationMs: number;
  /** Cover the screen over `durationMs` (default 600). */
  fadeOut: (durationMs?: number) => void;
  /** Uncover the screen over `durationMs` (default 800). */
  fadeIn: (durationMs?: number) => void;
  /** Snap to a state without a transition (cut — e.g. start black). */
  cut: (active: boolean) => void;
}

export const useFadeStore = create<FadeStoreState>()((set) => ({
  active: false,
  durationMs: 0,
  fadeOut: (durationMs = 600) => set({ active: true, durationMs }),
  fadeIn: (durationMs = 800) => set({ active: false, durationMs }),
  cut: (active) => set({ active, durationMs: 0 }),
}));
