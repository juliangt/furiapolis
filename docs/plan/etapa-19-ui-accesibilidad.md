# ETAPA 19 — HUD/UI completa y accesibilidad

**Tamaño:** M · **Depende de:** E08 (HUD intermedio) — puede ejecutarse en paralelo con E10–E17 · **Spec:** [11](../spec/11-ui-hud.md)

## Objetivo

Capa UI definitiva con identidad Art Déco: HUD completo, menús, ajustes persistentes, accesibilidad básica y pantallas de flujo (carga, pausa, muerte, final).

## Alcance

**Incluye:** componentes de `ui/` según SPEC 11 §5, identidad visual (tipografía + marcos), ajustes completos (calidad, sensibilidad, 4 volúmenes, subtítulos, daltónico, reducir aberración), menú principal con fondo cinemático, DebugPanel extendido (RNF-012).
**No incluye:** rebinding de teclas (P2 post-release).

## Tareas

- [ ] Design tokens de UI (paleta/tipografía/espaciados) en CSS.
- [ ] `FrequencySlots`, `Reticle` (todos los estados), `StabilityEdge`, `InteractPrompt`, `BalanceMarker`.
- [ ] `BalanceOverlay` definitiva (palancas + consecuencias + cómputo + 2 pasos).
- [ ] Menú principal + Continuar (save) + fondo con cámara cinemática.
- [ ] Ajustes completos con persistencia instantánea (RF-106).
- [ ] Modo daltónico: patrones por banda en mundo (con E04) y en UI.
- [ ] Subtítulos con canal, tamaño y duración mínima (RF-093).
- [ ] Pantalla de Desincronización (< 2 s, flujo continuo).
- [ ] `EndScreen` con 3 variantes + créditos.
- [ ] DebugPanel extendido (FPS, draw calls, Diapasón, Estabilidad, FSM enemigos).

## Entregables

- UI completa consistente con la identidad, lista para release.

## DoD

1. Todos los RF-100…RF-108 verificados.
2. Ajustes persisten y aplican sin recarga.
3. Navegable 100% por gamepad.
4. Typecheck/lint/build OK.

## Riesgos

- La UI puede crecer sin fin: congelar alcance con la lista de SPEC 11; todo lo demás queda en backlog post-release.
