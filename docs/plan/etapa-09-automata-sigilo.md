# ETAPA 09 — Autómata Vigía y sigilo v1

**Estado:** por empezar · **Issue:** [#10](https://github.com/juliangt/furiapolis/issues/10) · **Tamaño:** L · **Depende de:** E08 · **Spec:** [07](../spec/07-enemigos.md), [04](../spec/04-vision-esquematica.md)

## Objetivo

Primer enemigo completo —Autómata Vigía con FSM, detección real, chillido que bloquea el Diapasón y cono visible en Visión Esquemática— y, antes que nada, **fijar el modelo de detección del sigilo** (D-17), del que dependen N4 y N5.

## Alcance

**Incluye:** validación del modelo de detección; modelo `enemy.watcher` (ENM-01) riggeado con animaciones; FSM completa; cono sincronizado con Visión; `tool:locked` real; retro-posición tras respawn; spawn y configuración por nivel; sala de sigilo de pruebas.
**No incluye:** niveles definitivos con sigilo (E12, E13), Torretas, Sabuesos y reflectores girables (E13).

## Tareas (una por parte, en orden)

- [x] **Modelo de detección (D-17).** Prototipar en la sala de pruebas las tres condiciones —cono, línea de visión y **Kael iluminado por algún foco de la zona**— y validar la decisión; reflejar el resultado en SPEC 07. *(E09 part 0 — done, see notes below.)*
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

## Notas de producción

### Part 0 — Modelo de detección (D-17) · issue #10

**Veredicto: el modelo de tres condiciones de SPEC 07 §0.1 queda VALIDADO; se descarta la alternativa puramente geométrica.** N5 mantiene sus puzles de sombra diseñados.

- Implementación pura en `src/core/systems/detection.ts` (inyección de *raycast* como callback; core sin dependencias de Rapier/escena): `isInsideCone` (condición 1), `hasLineOfSight` (2), `isIlluminated` (3), `evaluateDetection` (AND perezoso: sin cono no se lanzan *raycasts* — el cono actúa de filtro barato) y `stepDetectionHysteresis` (acumulador de 0.3 s con reset al primer frame sin condiciones). Parámetros en `core/config/enemies.config.ts` (`WATCHER_DETECTION_CONFIG`: cono 60° × 20 m, altura de ojo 2.2, histéresis 0.3 s; contrato `LightFocusParams` para los focos de zona). 20 tests unitarios.
- Sala prototipo dev-only `?scene=stealth` (`src/scene/sandbox/StealthProtoScene.tsx`, mesmo patrón que las otras sandboxes): Vigía graybox que barre ±20° (cono visible construido con LOS MISMOS parámetros de detección, RF-065), oclusor físico central, dos focos de zona con volumen de luz dibujado y `SpotLight` real, corredor oeste en sombra. Puentes de consola: `__stealthProto()` (estado por frame), `__tpTest(inCone, lit, occluded)`, `__teleport`, `__setFocus(false)` (apaga los focos: sala a oscuras).
- Validación en navegador (sondas + capturas): (0,2) cono+luz+línea → `detected` tras 0.3 s (ojo ámbar); (0,5) tras el oclusor → `lineOfSight:false`, sin detección; (-8,4) corredor oscuro → `illuminated:false`, sin detección aunque el cono barrido lo cubre a ratos; detrás del Vigía → `inCone:false`; con `__setFocus(false)` la sala entera queda sin detección aun dentro del cono. Sin errores en consola.
- Hallazgos para las siguientes partes: (1) la histéresis estricta (reset al primer frame sin condiciones) parpadea con el barrido en los bordes del cono — el FSM (part 3) debe añadir memoria de `chase`/`search` para que el barrido no cancele una persecución; (2) el oclusor alto también bloquea la línea del foco al jugador: la condición 3 necesita el *raycast* por foco (como dice la spec), no solo el volumen; (3) el oclusor bloquea también la cámara orbital (boom) — en la sala de sigilo final conviene oclusores por debajo de la altura de cámara o muros finos.
- La capa `light-volume` en Visión Esquemática (part 7) reutilizará estos mismos `LightFocusParams`.
