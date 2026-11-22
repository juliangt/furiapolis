# ETAPA 08 — Nivel 1 art pass + Balanza v1

**Tamaño:** M · **Depende de:** E07 (+ assets de props N1 recomendados) · **Spec:** [05 §4](../spec/05-estabilidad-progreso.md), [09 §N1](../spec/09-niveles.md), [11 §3](../spec/11-ui-hud.md)

## Objetivo

Convertir el N1 graybox en la pieza de vitrina del proyecto y cerrar el bucle de campaña con la primera decisión de La Balanza. Al terminar: **Hito M1 (slice jugable)**.

## Alcance

**Incluye:** art pass de N1 con kit + props N1 (vagón, locomotora, subestación, funicular, vía giratoria), instancing de decoración, niebla/luz Abisal final, pantalla de Balanza con la Válvula (`game.balance-valve`), efectos de la decisión sobre parámetros (demostrables con un N1bis de prueba), HUD ranuras versión intermedia.
**No incluye:** prompts de narrativa final (placeholder), assets fuera de N1.

## Tareas

- [ ] Insertar props N1 en sus posiciones de puzle (nodos nombrados como anclajes).
- [ ] Art pass: luz volumétrica barata (spotlights + niebla), decoración instanciada (remaches, vigas, farolas), postFX Abisal.
- [ ] Instancing: < 50 draw calls de decoración (RF-123).
- [ ] Válvula de Distribución al final del nivel con pantalla de Balanza (overlay diegético, 2 pasos).
- [ ] Aplicación real de la matriz de efectos (E05) sobre un nivel de prueba: mostrar diferencias visibles de vapor/plataformas.
- [ ] HUD: ranuras definitivas v1 + cómputo de Balanza discreto.
- [ ] Pase de rendimiento de N1 completo (budget 16.6 ms).

## Entregables

- N1 pulido + primera decisión de campaña funcionando de punta a punta.

## DoD

1. Un jugador externo termina N1 sin ayuda y explica qué hace el Diapasón (**criterio del hito M1**).
2. La decisión de Balanza muestra consecuencias medibles en el nivel siguiente de prueba.
3. 60 FPS a 1080p en GPU media con art pass completo.
4. Typecheck/lint/build OK.

## Riesgos

- El art pass puede revelar costes de luz: preferir emisivos y niebla vs. muchas luces con sombra (máx 1 luz con sombra dinámica por vista).
