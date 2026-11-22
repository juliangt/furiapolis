# ETAPA 17 — Nivel 8 completo y finales múltiples

**Tamaño:** L · **Depende de:** E16 · **Spec:** [09 §N8](../spec/09-niveles.md), [10 §4](../spec/10-narrativa-finales.md), [05 §4.3](../spec/05-estabilidad-progreso.md)

## Objetivo

Cerrar la campaña: ascenso ceremonial por el Obelisco, entrada a la arena, Armonía Cero → resolución del final según La Balanza con las 3 escenas. Al terminar: **Hito M3 (campaña completa)**.

## Alcance

**Incluye:** escena de acceso (HITO-05 Obelisco + ascensor ceremonial), integración de la arena de E16 como nivel 8 completo, beats narrativos de cierre (Vance/Clara, SPEC 10 §3), 3 escenas de final con cámara scripted + rótulo + resumen de Balanza + créditos, pantalla de "Nueva partida / Continuar" post-créditos.
**No incluye:** NG+, colecionables.

## Tareas

- [ ] Escena de acceso: obelisco como portal + ascensor con vista de la ciudad (uso de hitos como fondo).
- [ ] Beats de cierre con canales (tubos/pantallas) según SPEC 10 §3 fila N8.
- [ ] Motor de finales: cómputo con `balance.ts` (RF-043) + selección de escena.
- [ ] Escena Mediador: Obelisco + amanecer + puentes abiertos (reuso de kit + hitos).
- [ ] Escena Torre de Cristal: torres despegándose + subsuelo en penumbra.
- [ ] Escena Subsuelo de Hierro: Usina rugiendo + ventanas apagándose.
- [ ] Cámaras cinemáticas (modos scripted del scaffold) + transición de retorno a menú.
- [ ] Rótulo del final + resumen de las 8 decisiones (pantalla propia).
- [ ] QA de campaña completa de punta a punta (sesión larga de juego).

## Entregables

- Campaña completa jugable: N1→N8→final correcto para cada cómputo (M3).

## DoD

1. Los 3 finales se disparan exactamente según RF-043 (test de los 3 cómputos).
2. Sesión completa de campaña sin bloqueos ni regresiones de save.
3. Typecheck/lint/build OK.

## Riesgos

- Las escenas de final no deben pedir assets nuevos: se componen con kit + hitos + cámaras; si algo falta, simplificar composición (no generar assets nuevos en esta etapa).
