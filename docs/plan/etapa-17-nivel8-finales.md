# ETAPA 17 — Nivel 8 completo y finales múltiples

**Estado:** ✅ cerrada — [#18](https://github.com/juliangt/furiapolis/issues/18) resuelta por el [PR #77](https://github.com/juliangt/furiapolis/pull/77) (estado verificado en el issue #145) · **Issue:** [#18](https://github.com/juliangt/furiapolis/issues/18) · **Tamaño:** L · **Depende de:** E16, E09b · **Hito:** cierra **M3 (campaña completa)** · **Spec:** [09 §N8](../spec/09-niveles.md), [10 §4](../spec/10-narrativa-finales.md), [05 §4.3](../spec/05-estabilidad-progreso.md)

## Objetivo

Cerrar la campaña: ascenso ceremonial por el Obelisco, entrada a la arena, Armonía Cero → resolución del final según La Balanza con las 3 escenas. Al terminar: **Hito M3 (campaña completa)**.

## Alcance

**Incluye:** escena de acceso (HITO-05 Obelisco + ascensor ceremonial), integración de la arena de E16 como nivel 8 completo, beats narrativos de cierre con el sistema de E09b, 3 escenas de final con cámara scripted + rótulo + resumen de la Balanza + créditos, pantalla de «Nueva partida / Continuar» posterior a los créditos.
**No incluye:** NG+, coleccionables.

## Tareas (una por parte, en orden)

- [ ] Escena de acceso: Obelisco como portal (`landmark.obelisco`) y ascensor con vista de la ciudad (transporte de viaje con cámara cedida; hitos como fondo). Cáscara `landmark.babel-dome` (HITO-08).
- [ ] Beats de cierre (Vance y Clara) según SPEC 10 §3, fila N8.
- [ ] Motor de finales: cómputo con `balance.ts` (RF-043) y selección de escena.
- [ ] Escena Mediador; escena Torre de Cristal; escena Subsuelo de Hierro (composición con kit + hitos + cámaras; sin assets nuevos).
- [ ] Rótulo del final + resumen de las 8 decisiones + créditos + retorno al menú.
- [ ] QA de campaña completa de punta a punta (sesión larga).

## Entregables

- Campaña completa jugable: N1→N8→final correcto para cada cómputo (M3).

## DoD

1. Los 3 finales se disparan exactamente según RF-043 (prueba de los 3 cómputos).
2. Sesión completa de campaña sin bloqueos ni regresiones de guardado.
3. `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Las escenas de final no deben pedir assets nuevos:** se componen con kit, hitos y cámaras; si falta algo, simplificar la composición.
- **Cámaras scripted:** la transición entre el control del jugador y la cámara cinemática es hoy un remonte sin fundido (SPEC 06 §2); aquí se necesita el fundido.
