# ETAPA 19 — HUD/UI completa y accesibilidad

**Estado:** ✅ cerrada — HUD/UI completa con identidad Art Déco (E19) — [#20](https://github.com/juliangt/furiapolis/issues/20) resuelta por el [PR #88](https://github.com/juliangt/furiapolis/pull/88) (estado verificado en el issue #145) · **Issue:** [#20](https://github.com/juliangt/furiapolis/issues/20) · **Tamaño:** M · **Depende de:** E08, E07e, E09b (puede ejecutarse en paralelo con E10–E17) · **Spec:** [11](../spec/11-ui-hud.md)
**Bugs que cierra esta etapa:** [#34](https://github.com/juliangt/furiapolis/issues/34).

## Objetivo

Capa de interfaz definitiva con identidad Art Déco: HUD completo, menús, ajustes persistentes, accesibilidad básica y pantallas de flujo (carga, pausa, muerte, final).

## Alcance

**Incluye:** componentes de `ui/` según SPEC 11 §5, identidad visual (tipografía + marcos), ajustes completos, menú principal con fondo cinemático, panel de depuración extendido (RNF-012).
**No incluye:** reasignación de teclas (P2, post-release). **Alcance congelado:** la lista de SPEC 11; todo lo demás va al backlog posterior al release.

## Tareas (una por parte, en orden)

- [ ] Tokens de diseño de la interfaz (paleta, tipografía, espaciado) en CSS y componentes de marco compartidos.
- [ ] HUD definitivo: `FrequencySlots`, `Reticle` (todos los estados), `StabilityEdge` (patrón de borde, RF-103), `InteractPrompt` (el sistema de E07b), `BalanceMarker`.
- [ ] `BalanceOverlay` definitiva (palancas + consecuencias + cómputo + dos pasos) y menú principal con «Continuar» y «Nueva partida».
- [ ] Ajustes completos con persistencia instantánea (RF-106): calidad, sensibilidad, 4 volúmenes, subtítulos y tamaño, modo daltónico, reducir aberración. **Persistir `reduceAberration` y la sensibilidad**, que hoy no se guardan.
- [ ] Pausa real con menú (sobre el reloj de juego de E07b): reanudar, ajustes, volver al menú.
- [ ] Accesibilidad: patrones daltónicos en la interfaz, interruptor por capa de revelado (RF-022), subtítulos definitivos (sobre el sistema de E09b), pantalla de Desincronización (< 2 s), aviso de guardado descartado.
- [ ] `EndScreen` con 3 variantes y créditos; pantalla de error de nivel (RNF-008).
- [ ] Panel de depuración extendido (FPS, draw calls, Diapasón, Estabilidad, FSM de enemigos) y botón de depuración fuera del build de producción.
- [ ] Navegación 100 % por gamepad en todos los menús.

## Entregables

- Interfaz completa y consistente con la identidad, lista para release.

## DoD

1. RF-100…RF-109 verificados.
2. Los ajustes persisten y se aplican sin recargar.
3. Todo es navegable con gamepad.
4. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; documentación actualizada.

## Riesgos

- **La interfaz puede crecer sin fin:** el alcance es la lista de SPEC 11; todo lo demás queda en el backlog posterior al release.
