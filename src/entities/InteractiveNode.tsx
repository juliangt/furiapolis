import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import type { Group } from 'three';
import { WORLD_PALETTE, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useGameStore, useSettingsStore } from '@/core/store';

export interface InteractiveNodeProps {
  id: string;
  /** Etiqueta para prompts/píldoras de la capa UI. */
  label?: string;
  position?: Vec3;
  color?: string;
  disabled?: boolean;
  /**
   * Visual alternativo. Al pasar `children`, el placeholder (baliza) no se
   * renderiza; los handlers de hover/activación siguen en el grupo padre solo
   * si los monta el consumidor — por defecto el visual custom es responsable
   * de sus propios eventos de puntero.
   */
  children?: ReactNode;
}

/**
 * Nodo interactivo genérico: hover y activación se comunican EXCLUSIVAMENTE
 * por el bus de eventos (`interaction:*`). Quien decida qué significa
 * "activar" se suscribe aparte — nunca lógica de género aquí.
 * Se registra en gameStore como `interactive`.
 */
export function InteractiveNode({
  id,
  label = id,
  position,
  color = WORLD_PALETTE.accentGold,
  disabled = false,
  children,
}: InteractiveNodeProps) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<Group>(null);
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);

  useEffect(() => {
    registerEntity(id, 'interactive');
    gameEvents.emit('entity:spawned', { id, kind: 'interactive' });
    return () => {
      unregisterEntity(id);
      gameEvents.emit('entity:removed', { id });
    };
  }, [id, registerEntity, unregisterEntity]);

  // Cursor de puntero mientras se sobrevuela (solo si está habilitado).
  useEffect(() => {
    if (disabled) return;
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [disabled, hovered]);

  // Presence animation: gentle float + constant spin. A custom visual
  // (children) owns its own transform — e.g. a kill volume must stay put —
  // so the placeholder animation is skipped for it.
  const hasCustomVisual = children !== undefined;
  useFrame((state) => {
    if (hasCustomVisual) return;
    const group = groupRef.current;
    if (!group) return;
    const t = state.clock.elapsedTime;
    group.position.y = (position?.[1] ?? 0) + Math.sin(t * 1.4) * 0.12;
    group.rotation.y = t * 0.4;
  });

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (disabled || hovered) return;
    setHovered(true);
    gameEvents.emit('interaction:hover-start', { nodeId: id });
  };

  const handlePointerOut = () => {
    if (!hovered) return;
    setHovered(false);
    gameEvents.emit('interaction:hover-end', { nodeId: id });
  };

  const handleActivate = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (disabled) return;
    // Gameplay mouse gate (issue #163): direct R3F click activation is mouse
    // gameplay input — off unless the Mouse setting is enabled (gameplay
    // activation runs through the interaction system's keyboard/gamepad `E`
    // edge instead). Hover/cursor stays ungated: it is a cosmetic DOM
    // affordance, in the same scope as the always-mouse-operable UI menus.
    if (!useSettingsStore.getState().mouseEnabled) return;
    gameEvents.emit('interaction:activated', { nodeId: id });
  };

  return (
    <group ref={groupRef} position={position} name={label}>
      {children ?? (
        <mesh
          castShadow
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
          onClick={handleActivate}
        >
          <octahedronGeometry args={[0.55, 0]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={hovered ? 1.1 : 0.35}
            roughness={0.3}
            metalness={0.6}
          />
        </mesh>
      )}
    </group>
  );
}
