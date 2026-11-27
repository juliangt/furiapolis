/**
 * core/input — pointer lock manager (SPEC 06 §2.1, esquema D-04).
 *
 * Pure-logic state machine (`PointerLockController`) plus a thin DOM hookup
 * (`attachPointerLock`). The scene/ui layer attaches it to the canvas and
 * feeds the game phase through injected hooks, so the state machine is fully
 * unit-testable without a browser.
 *
 * Scheme (D-04, implemented in E07b):
 * - Click on the canvas while playing (or to resume from pause) requests
 *   pointer lock; while locked, plain mouse movement orbits (cameraOrbit.ts).
 * - Losing the lock while playing (Esc exits lock in the browser) pauses the
 *   game — same gesture, same key.
 * - Clicking while paused resumes and re-locks (click-to-resume).
 * - Where the lock is unavailable or rejected (Safari silent failure, browser
 *   ~1.25 s re-lock cooldown), the controller degrades gracefully: requests
 *   are rate-limited and the game keeps running in the middle-drag fallback.
 */
import { setOrbitPointerLocked } from './cameraOrbit';
import { isMouseInputEnabled } from './mouseGate';
import { isActionHeld } from './input';

/** Minimum delay between lock attempts after a failure (browser cooldown ~1.25 s). */
export const POINTER_LOCK_RETRY_COOLDOWN_MS = 1300;

/** Minimal view of the phase the controller reacts to. */
export type PointerLockPhase = 'playing' | 'paused' | string;

export interface PointerLockHooks {
  /** Current game phase (typically `useGameStore.getState().phase`). */
  getPhase(): PointerLockPhase;
  /** Pause request (lock lost while playing). */
  onPause(): void;
  /** Resume request (click while paused). */
  onResume(): void;
  /** Millisecond clock for the retry cooldown (defaults to `Date.now`). */
  nowMs?(): number;
  /** Notified on every confirmed lock/unlock (drives the orbit source). */
  onLockChanged?(locked: boolean): void;
}

/** Structural subset of `Element.requestPointerLock` (void in Safari, Promise in Chrome). */
export interface PointerLockRequester {
  requestPointerLock(): Promise<void> | void;
}

export class PointerLockController {
  locked = false;
  /** Set after a failure; requests inside the cooldown window are skipped. */
  lastFailureMs = -Infinity;
  private readonly hooks: PointerLockHooks;

  constructor(hooks: PointerLockHooks) {
    this.hooks = hooks;
  }

  private now(): number {
    return this.hooks.nowMs ? this.hooks.nowMs() : Date.now();
  }

  /** Whether a lock request may be issued right now (cooldown respected). */
  canRequestLock(): boolean {
    return this.now() - this.lastFailureMs >= POINTER_LOCK_RETRY_COOLDOWN_MS;
  }

  /**
   * Issues the lock request through `requester`, tolerating both the Promise
   * (Chrome) and void (Safari, silent failure surfaces via `pointerlockerror`)
   * signatures. Rejections are treated like `pointerlockerror`.
   */
  requestLock(requester: PointerLockRequester): void {
    if (this.locked || !this.canRequestLock()) return;
    try {
      const result = requester.requestPointerLock();
      if (result && typeof (result as Promise<void>).then === 'function') {
        (result as Promise<void>).then(
          () => undefined,
          () => this.handleLockError(),
        );
      }
    } catch {
      this.handleLockError();
    }
  }

  /**
   * Click/tap gesture on the canvas: locks while playing, resumes + locks
   * while paused, no-op while locked.
   *
   * Gameplay mouse gate (issue #163): the gesture is gameplay-scoped — with
   * the Mouse setting off it never locks and never click-to-resumes (the
   * player resumes with keyboard/gamepad). UI menus are DOM overlays and
   * stay mouse-operable outside this path. Losing the lock while playing
   * still pauses via `handleLockChange` (the Esc gesture is keyboard input).
   */
  handleCanvasClick(requester: PointerLockRequester): void {
    if (this.locked || !isMouseInputEnabled()) return;
    const phase = this.hooks.getPhase();
    if (phase === 'paused') {
      this.hooks.onResume();
      this.requestLock(requester);
    } else if (phase === 'playing') {
      this.requestLock(requester);
    }
  }

  /**
   * `pointerlockchange` handler. Losing the lock while playing is the Esc
   * gesture: the browser consumed the keydown, so the exit itself pauses the
   * game. Dedupe: if an Esc keydown DID reach `input.ts` (delivered before
   * the unlock event on some browsers), the Player's own edge-detected
   * toggle owns the pause and we skip ours.
   */
  handleLockChange(locked: boolean): void {
    const wasLocked = this.locked;
    this.locked = locked;
    this.hooks.onLockChanged?.(locked);
    if (wasLocked && !locked && this.hooks.getPhase() === 'playing' && !isActionHeld('pause')) {
      this.hooks.onPause();
    }
    if (locked) {
      // Success clears any previous failure so retries work immediately.
      this.lastFailureMs = -Infinity;
    }
  }

  /**
   * `pointerlockerror` / promise-rejection handler: starts the retry cooldown
   * and leaves the game running in the unlocked fallback mode.
   */
  handleLockError(): void {
    this.lastFailureMs = this.now();
    this.locked = false;
    this.hooks.onLockChanged?.(false);
  }
}

// DOM wiring ------------------------------------------------------------------

/** Minimal document contract used by the hookup (tests pass fakes). */
export interface PointerLockDocument {
  exitPointerLock(): void;
}

interface Disposable {
  dispose(): void;
}

/**
 * Attaches the controller to a canvas element:
 * - `click` on the canvas → `handleCanvasClick` (lock / click-to-resume).
 * - `contextmenu` on the canvas → prevented (RMB is Inject; its menu must
 *   never appear mid-play).
 * - `pointerlockchange`/`pointerlockerror` on `document` → controller.
 * - Lock changes drive the orbit source (`setOrbitPointerLocked`).
 * Returns a disposer that detaches everything and exits any active lock.
 */
export function attachPointerLock(
  canvas: PointerLockRequester & {
    addEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ): void;
    removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ): void;
  },
  hooks: PointerLockHooks,
  doc: PointerLockDocument & {
    addEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ): void;
    removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ): void;
  } = document,
): Disposable {
  const controller = new PointerLockController({
    ...hooks,
    onLockChanged: (locked) => {
      setOrbitPointerLocked(locked);
      hooks.onLockChanged?.(locked);
    },
  });

  const onClick = (): void => controller.handleCanvasClick(canvas);
  const onContextMenu = (event: Event): void => event.preventDefault();
  const onLockChange = (): void => controller.handleLockChange(isDocumentLocked(doc));
  const onLockError = (): void => controller.handleLockError();

  canvas.addEventListener('click', onClick);
  canvas.addEventListener('contextmenu', onContextMenu);
  doc.addEventListener('pointerlockchange', onLockChange);
  doc.addEventListener('pointerlockerror', onLockError);

  return {
    dispose(): void {
      // Listeners go first so our own exit below cannot be misread as an
      // Esc-pause gesture.
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('contextmenu', onContextMenu);
      doc.removeEventListener('pointerlockchange', onLockChange);
      doc.removeEventListener('pointerlockerror', onLockError);
      if (controller.locked) doc.exitPointerLock();
      setOrbitPointerLocked(false);
    },
  };
}

/** Reads the lock state off a real `Document` (fakes override via subclassing). */
function isDocumentLocked(doc: PointerLockDocument): boolean {
  return (doc as PointerLockDocument & { pointerLockElement: Element | null }).pointerLockElement !== null;
}
