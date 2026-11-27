import { useEffect, useState } from 'react';
import { MARKER_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import {
  getInteractionMarkers,
  getInteractionMarkersVersion,
  type InteractionMarkerSnapshot,
} from '@/core/systems/interactionMarkers';
import './ui.css';

/**
 * Persistent interaction markers (issue #91 phase 1, AC1): small diamond +
 * distance readouts keeping every interactable findable once the player
 * walks away from the fleeting proximity prompt.
 *
 * The frame path lives in `scene/InteractionMarkers` (camera projection into
 * the module runtime); this component polls the runtime VERSION at ~12 Hz
 * (`MARKER_CONFIG.uiPollMs`) and re-renders only when the list actually
 * changed — never at frame rate (AGENTS.md rule 1). The currently hovered
 * interactable has no marker (the bottom prompt covers it); off-screen ones
 * clamp to the viewport edge as rotated diamonds pointing their direction.
 */
export function InteractionMarkers() {
  const [markers, setMarkers] = useState<readonly InteractionMarkerSnapshot[]>(getInteractionMarkers);

  useEffect(() => {
    let seenVersion = getInteractionMarkersVersion();
    const interval = setInterval(() => {
      const version = getInteractionMarkersVersion();
      if (version === seenVersion) return;
      seenVersion = version;
      // Fresh array each write; the ref change drives the re-render.
      setMarkers(getInteractionMarkers());
    }, MARKER_CONFIG.uiPollMs);
    return () => clearInterval(interval);
  }, []);

  if (markers.length === 0) return null;

  return (
    <div className="interaction-markers" role="list" aria-label={t('hud.interactionMarkers.aria')}>
      {markers.map((marker) => (
        <div
          key={marker.id}
          role="listitem"
          className={
            (marker.onScreen
              ? 'interaction-marker'
              : 'interaction-marker interaction-marker--edge')
            + (marker.labelSide === 'left' ? ' interaction-marker--label-left' : '')
          }
          style={{ left: marker.screenX, top: marker.screenY }}
        >
          {/* Edge diamonds rotate to point outward at the off-screen target. */}
          <span
            className="interaction-marker__diamond"
            aria-hidden="true"
            style={marker.onScreen ? undefined : { transform: `rotate(${marker.rotationDeg}deg)` }}
          />
          <span className="interaction-marker__text">
            <span className="interaction-marker__name">{marker.name}</span>
            <span className="interaction-marker__distance">
              {t('hud.interactionMarkers.distance', { distance: Math.round(marker.distanceM) })}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
