import { useEffect, useState } from 'react';
import { INTERACTION_STRINGS } from '@/core/config';
import { getLastInputDevice } from '@/core/input';
import {
  getInteractionSnapshot,
  subscribeInteraction,
  type InteractionSnapshot,
} from '@/core/systems/interaction';
import './ui.css';

/**
 * Interaction prompt — RF-007 / RF-102 (SPEC 06 §4, SPEC 11 §4), E07b
 * phase 5. Shows the prompted interactable's name + action hint centered
 * near the bottom of the screen.
 *
 * Subscribes to the interaction snapshot CHANGES only (event rate, never
 * frame rate); the frame path lives in `scene/InteractionSystem`. Glyph
 * follows the last real input device (SPEC 11 §4): keyboard/mouse show the
 * `E` key glyph, gamepad shows the X pad glyph.
 */
export function InteractionPrompt() {
  // Updated only on snapshot CHANGE (subscribeInteraction fires on change).
  // Seeded lazily from the CURRENT runtime: updates are change-only, so a
  // prompt written before mount would otherwise never reach us.
  const [snapshot, setSnapshot] = useState<InteractionSnapshot>(getInteractionSnapshot);

  useEffect(() => subscribeInteraction(setSnapshot), []);

  if (snapshot.promptId === null || snapshot.name === null || snapshot.action === null) {
    return null;
  }

  const glyph =
    getLastInputDevice() === 'gamepad'
      ? INTERACTION_STRINGS.padGlyph
      : INTERACTION_STRINGS.keyGlyph;

  return (
    <div className="interaction-prompt" role="status">
      <span className="interaction-prompt__glyph">{glyph}</span>
      <span className="interaction-prompt__name">{snapshot.name}</span>
      <span className="interaction-prompt__action">{snapshot.action}</span>
    </div>
  );
}
