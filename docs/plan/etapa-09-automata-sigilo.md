# ETAPA 09 — Autómata Vigía y sigilo v1

**Estado:** por empezar · **Issue:** [#10](https://github.com/juliangt/furiapolis/issues/10) · **Tamaño:** L · **Depende de:** E08 · **Spec:** [07](../spec/07-enemigos.md), [04](../spec/04-vision-esquematica.md)

## Objetivo

Primer enemigo completo —Autómata Vigía con FSM, detección real, chillido que bloquea el Diapasón y cono visible en Visión Esquemática— y, antes que nada, **fijar el modelo de detección del sigilo** (D-17), del que dependen N4 y N5.

## Alcance

**Incluye:** validación del modelo de detección; modelo `enemy.watcher` (ENM-01) riggeado con animaciones; FSM completa; cono sincronizado con Visión; `tool:locked` real; retro-posición tras respawn; spawn y configuración por nivel; sala de sigilo de pruebas.
**No incluye:** niveles definitivos con sigilo (E12, E13), Torretas, Sabuesos y reflectores girables (E13).

## Tareas (una por parte, en orden)

- [ ] **Modelo de detección (D-17).** Prototipar en la sala de pruebas las tres condiciones —cono, línea de visión y **Kael iluminado por algún foco de la zona**— y validar la decisión; reflejar el resultado en SPEC 07.
- [ ] **Asset `enemy.watcher`** (ENM-01): modelo, rig y animaciones `idle`, `patrol`, `alert`, `shriek`, `stunned`, `recover`; registro y `assets:verify`.
- [ ] **FSM.** `enemies.config.ts` y tabla de transiciones pura en `core` (con tests); entidad sobre `BaseActor` con cuerpo cinemático; waypoints y parámetros desde los datos de nivel.
- [ ] **Detección.** Cono de 60° × 20 m, *raycast* de línea de visión, prueba de iluminación contra los focos activos; histéresis de 0.3 s antes de confirmar.
- [ ] **Chillido.** `tool:locked` durante 5 s con el reloj de juego, alerta en cadena a 15 m y sting provisional.
- [ ] **Daño, aturdimiento y reset.** 15/s mientras el cono mantiene al jugador en alerta o persecución; Pulso → `stunned` 5 s; todos los Vigías vuelven a patrulla en el respawn (desde `HarmonyDeathSystem`).
- [ ] **Cono en Visión.** Misma data de detección a través de `RevealCone`; color según estado; nueva capa revelada con el volumen de luz de los focos de prueba.
- [ ] **Sala de sigilo.** Oclusores maniobrables (compuertas), focos, rutas de patrulla; 60 FPS con 4 Vigías.

## Entregables

- Vigía completo y sala de sigilo que demuestra que los corredores de sombra funcionan.

## DoD

1. RF-060, RF-061, RF-065 y RF-066 verificados; RF-008 completa su criterio (el bloqueo expira a los 5 s).
2. Esquivable por diseño: ocultarse tras geometría o quedar en sombra evita la detección; estar iluminado dentro del cono la provoca.
3. El bloqueo del Diapasón es perceptible y justo (feedback doble).
4. 60 FPS con 4 Vigías simultáneos.
5. `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Falsas detecciones y parpadeos:** probar los bordes del cono; la histéresis de 0.3 s es obligatoria.
- **Modelo de iluminación:** si el prototipo de D-17 no convence, la alternativa es la detección puramente geométrica; en ese caso N5 necesita rediseñar sus puzles de sombra antes de E13.
