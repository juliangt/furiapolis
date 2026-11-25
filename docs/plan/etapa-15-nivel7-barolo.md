# ETAPA 15 — Nivel 7: La Torre Barolo-Rotwang + Enjambre de Chispa

**Estado:** completa (E15, issue #16 — partes 1-6 entregadas) · **Issue:** [#16](https://github.com/juliangt/furiapolis/issues/16) · **Tamaño:** L · **Depende de:** E14, E11, E09b · **Spec:** [09 §N7](../spec/09-niveles.md), [07 §4](../spec/07-enemigos.md), [06 §1.1](../spec/06-personaje-camara-input.md)

## Objetivo

Ascenso vertical con gravedad alterada (mecánica nueva), Enjambres de Chispa como amenaza que nace de las herramientas del propio jugador, y el laboratorio de Varga con la desconexión del emisor.

## Alcance

**Incluye:** módulo `level-07` (cáscara HITO-02), sistema `GravityZone` (zonas a 0.3× y tramos invertibles), Enjambre completo (busca fuentes altas + pararrayos), puzles PUZ-07-A..D, confrontación sin combate con Varga, válvula #7.
**No incluye:** el jefe (E16).

## Tareas (una por parte, en orden)

- [x] `GravityZone`: volumen con escala de gravedad y transición ≤ 0.5 s sobre la gravedad del jugador; bobinas como emisores que la gobiernan (fase invertida = inversión). Pruebas unitarias de la resolución de zonas.
- [x] `PUZ-07-A` saltos largos verticales en gravedad 0.3×.
- [x] `PUZ-07-B` tramo de gravedad invertida para caminar bajo una pasarela.
- [x] Enjambre (ENM-04): FSM `wander`, `seek`, `discharge`; persigue ranuras altas llenas; se disipa en un pararrayos (`prop.n8.lightning-rod`). Usa **Descartar muestra** (RF-058, de E11) como vía de neutralización.
- [x] `PUZ-07-C` gestión de Enjambres en el tramo de bobinas.
- [x] `PUZ-07-D` laboratorio: desconectar el emisor en 3 pasos, con un Vigía activado en cada uno. Varga presente como NPC riggeado (`char.varga`, CHR-03), sin combate; sus líneas por el sistema de E09b.
- [x] Escalera helicoidal y pasarelas de cristal (props `prop.n7.spiral-stairs`, `prop.n7.glass-walkway`); art de vértigo (niebla abajo, cota visible).
- [x] Válvula #7 + estaciones st-n7-01/02 + validador de datos de nivel.

## Entregables

- N7 completo con la mecánica más acrobática del juego integrada de forma segura.

## DoD

1. [x] Transiciones de gravedad suaves y control siempre funcional (RF-054) — zonas a 0.3× con lerp ≤ 0.5 s probadas en sala y en el ascenso; la inversión real viaja como «gravedad baja fuerte» (decisión de plan documentada en #16).
2. [x] Enjambre: con las ranuras altas vacías ignora al jugador; el pararrayos lo disipa (RF-064) — verificado en la sala ENM-04 y en el corredor PUZ-07-C (4 Enjambres + 2 pararrayos en nivel).
3. [x] Las caídas del ascenso no penalizan más de 30–60 s de repetición — 2 kill volumes + checkpoints por tramo; la caída repone en ≤ 1 s (medido en navegador) más un tramo de pie.
4. [x] `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada. Draw calls medidos: 263 (spawn) / 314 (vista más cargada: corredor con 4 Enjambres), presupuesto 350. Los 60 FPS se verificaron con valores de draw calls/física muy holgados; el harness de automatización embebido limita los fps del navegador (documentado en #16), lavalidación de framerate real queda para el pase de rendimiento global.

## Notas de implementación (partes 1-6)

- **Parte 1** `GravityZone` + `core/systems/gravityZones.ts`: resolución por prioridad, lerp ≤ 0.5 s, fallback `invertedFallback` para tramos invertidos (interruptor único en `gravity.config.ts`).
- **Parte 2** PUZ-07-A/B: matemática pura testeada (`puz07JumpMath.ts`) — margen ≥ 25 % de aire a carrera por salto; la pasarela invertida es art (cámara sin roll).
- **Parte 3** Enjambre (ENM-04): FSM `wander/seek/discharge`, prioridad maquinaria > jugador con ranuras altas llenas; pararrayos lo disipa (RF-064); sala `?scene=swarm`.
- **Parte 4** PUZ-07-C/D: corredor de bobinas con ruta validada (`validateCoilCorridor`); laboratorio con secuenciador puro (`emitterDisconnect.ts`), Vigía de recaída por paso (#10) y beats de Varga (E09b, texto placeholder hasta SPEC 10); sala `?scene=lab`.
- **Parte 5** Escalera helicoidal + pasarelas: `baroloStairs.ts` puro (módulos 8 m/270°, 26 peldaños), `prop.n7.*` (PROP-N7-01..04), art de vértigo (niebla por capas, cotas, balizas), sala `?scene=barolo` con coste de caída medido.
- **Parte 6** Módulo `level-07` (nivel completo), válvula #7 (armada por PUZ-07-D, decisión 7 = slot 6 → `level:completed` con `nextLevelId: null`, fin de la demo manifiesta), N6→N7 registrado en campaña, puentes dev `__puz07`/`__relay`/`__valve07`/`__fall`/`__tpY`/`__phase`, presupuesto de draw calls medido y playtest completo en navegador (curso, espina, corredor, laboratorio, muerte/respawn con latches, decisión y panel de fin de demo).

## Riesgos

- **La gravedad invertida puede romper cámara y control:** mantener la inversión como «gravedad baja fuerte» si el playtest la encuentra ilegible. E16 (Fase 3 del jefe) está diseñada para no depender de la inversión real ([SPEC 08 §6](../spec/08-jefe-final.md)).
