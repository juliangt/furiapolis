import { beforeEach, describe, expect, it } from 'vitest';
import { useFadeStore } from './fadeStore';

// Presentation contract of the minimal fade conductor (E17 part 1, issue
// #18): `ui/FadeOverlay.tsx` subscribes to `active` + `durationMs` and lets
// CSS animate; these tests pin the sequencing contract scene code relies on
// around camera hand-overs (N8 access ride, ending scenes).

beforeEach(() => {
  useFadeStore.getState().cut(false);
});

describe('fadeStore ↔ FadeOverlay contract', () => {
  it('starts uncovered with no transition', () => {
    const { active, durationMs } = useFadeStore.getState();
    expect(active).toBe(false);
    expect(durationMs).toBe(0);
  });

  it('fadeOut covers with the default 600 ms; fadeIn uncovers with 800 ms', () => {
    useFadeStore.getState().fadeOut();
    expect(useFadeStore.getState().active).toBe(true);
    expect(useFadeStore.getState().durationMs).toBe(600);

    useFadeStore.getState().fadeIn();
    expect(useFadeStore.getState().active).toBe(false);
    expect(useFadeStore.getState().durationMs).toBe(800);
  });

  it('carries custom durations through (AccessScene: 600 out / 1600+900 in)', () => {
    useFadeStore.getState().fadeIn(1600);
    useFadeStore.getState().fadeOut(600);
    expect(useFadeStore.getState().durationMs).toBe(600);
    useFadeStore.getState().fadeIn(900);
    expect(useFadeStore.getState().durationMs).toBe(900);
  });

  it('cut snaps without a transition (durationMs 0 → no CSS animation)', () => {
    useFadeStore.getState().fadeOut(600);
    useFadeStore.getState().cut(true);
    expect(useFadeStore.getState()).toMatchObject({ active: true, durationMs: 0 });
    useFadeStore.getState().cut(false);
    expect(useFadeStore.getState()).toMatchObject({ active: false, durationMs: 0 });
  });

  it('sequencing around a scene hand-over: black → reveal → cover → hand-back → reveal', () => {
    const s = useFadeStore.getState();
    // Boot black (EndingSceneShell / AccessScene start).
    s.cut(true);
    // Fade in on the plaza.
    s.fadeIn(1600);
    expect(useFadeStore.getState().active).toBe(false);
    // Arrival: cover, hand the camera back, reveal.
    s.fadeOut(600);
    expect(useFadeStore.getState().active).toBe(true);
    s.fadeIn(900);
    expect(useFadeStore.getState()).toMatchObject({ active: false, durationMs: 900 });
  });
});
