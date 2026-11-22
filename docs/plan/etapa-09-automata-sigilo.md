# ETAPA 09 — Autómata Vigía y sigilo v1

**Tamaño:** L · **Depende de:** E08 · **Spec:** [07 §1](../spec/07-enemigos.md)

## Objetivo

Primer enemigo completo: Autómata Vigía con FSM (patrol/alert/chase/search/stunned), detección por cono real, chillido que bloquea el Diapasón y cones visibles en Visión Esquemática.

## Alcance

**Incluye:** modelo `enemy.watcher` (CHR/ENM-01) riggeado con animaciones, FSM completa, conos de detección sincronizados con Visión, `tool:locked` real, retro-posición tras respawn, spawn/config por nivel + integración en N4 placeholder y sala de pruebas.
**No incluye:** niveles definitivos con sigilo (E12/E13), Torretas/Sabuesos.

## Tareas

- [ ] Ejecutar prompt ENM-01 (modelo + rig + animaciones: idle, patrol, alert, shriek, stunned, recover).
- [ ] `enemies.config.ts` con parámetros del Vigía.
- [ ] FSM sobre `BaseActor.onTick` + waypoints por nivel (datos).
- [ ] Detección: cono 60°×20 m con raycast de oclusión (sombras reales rompen detección).
- [ ] Chillido: evento `tool:locked` 5 s + alerta en cadena a Vigías en 15 m.
- [ ] Cono de visión renderizado (solo Visión Esquemática) con el MISMO dato de detección.
- [ ] Estados de daño al jugador (15/s en alert/chase sostenido).
- [ ] Pulso → `stunned` 5 s (integración con E03).
- [ ] Reset a patrulla inicial al respawn del jugador.

## Entregables

- Sala de sigilo de pruebas (con sombras manipulables y compuertas) + Vigía completo.

## DoD

1. RF-060/RF-061/RF-065/RF-066 verificados.
2. Esquivable por diseño: corredores de sombra genuinos funcionan.
3. El bloqueo del Diapasón es perceptible y justo (feedback doble).
4. 60 FPS con 4 Vigías simultáneos.
5. Typecheck/lint/build OK.

## Riesgos

- Falsas detecciones/atravesamientos: testear aristas del cono; añadido de histéresis 0.3 s antes de confirmar detección.
