import { useEffect, useState } from 'react';
import {
  getLastInputDevice,
  subscribeLastInputDevice,
  type InputDeviceId,
} from '@/core/input';

/**
 * React binding for the last input device the player used (SPEC 11 §6):
 * change-only subscription, so components re-render when the player
 * switches between keyboard/mouse and gamepad — never per frame. Seeded
 * lazily from the current module state (same pattern as InteractionPrompt).
 */
export function useLastInputDevice(): InputDeviceId {
  const [device, setDevice] = useState<InputDeviceId>(getLastInputDevice);
  useEffect(() => subscribeLastInputDevice(setDevice), []);
  return device;
}
