import { useEffect, useState } from 'react';
import { actionGlyph } from '@/core/input';
import {
  getInteractionSnapshot,
  subscribeInteraction,
  type InteractionSnapshot,
} from '@/core/systems/interaction';
import { useLastInputDevice } from './useLastInputDevice';
import './ui.css';

/**
 * Interaction prompt — RF-007 / RF-102 (SPEC 06 §4, SPEC 11 §4/§6), E07b
 * phase 5. Shows the prompted interactable's name + action hint centered
 * near the bottom of the screen.
 *
 * Subscribes to the interaction snapshot CHANGES only (event rate, never
 * frame rate); the frame path lives in `scene/InteractionSystem`. Glyph is
 * resolved from the `interact` binding of the last real input device
 * (SPEC 11 §6): keyboard/mouse show the bound key name, gamepad the pad
 * glyph — re-rendering when the player switches devices.
 */
export function InteractionPrompt() {
  // Updated only on snapshot CHANGE (subscribeInteraction fires on change).
  // Seeded lazily from the CURRENT runtime: updates are change-only, so a
  // prompt written before mount would otherwise never reach us.
  const [snapshot, setSnapshot] = useState<InteractionSnapshot>(getInteractionSnapshot);

  useEffect(() => subscribeInteraction(setSnapshot), []);

  const lastDevice = useLastInputDevice();

  if (snapshot.promptId === null || snapshot.name === null || snapshot.action === null) {
    return null;
  }

  const glyph = actionGlyph('interact', lastDevice) ?? (lastDevice === 'gamepad' ? 'X' : 'E');

  return (
    <div className="interaction-prompt" role="status">
      <span className="interaction-prompt__glyph">{glyph}</span>
      <span className="interaction-prompt__name">{snapshot.name}</span>
      <span className="interaction-prompt__action">{snapshot.action}</span>
    </div>
  );
}
