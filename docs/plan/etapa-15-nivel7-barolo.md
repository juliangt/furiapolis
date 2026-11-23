# ETAPA 15 — Nivel 7: La Torre Barolo-Rotwang + Enjambre de Chispa

**Estado:** por empezar · **Issue:** [#16](https://github.com/juliangt/furiapolis/issues/16) · **Tamaño:** L · **Depende de:** E14, E11, E09b · **Spec:** [09 §N7](../spec/09-niveles.md), [07 §4](../spec/07-enemigos.md), [06 §1.1](../spec/06-personaje-camara-input.md)

## Objetivo

Ascenso vertical con gravedad alterada (mecánica nueva), Enjambres de Chispa como amenaza que nace de las herramientas del propio jugador, y el laboratorio de Varga con la desconexión del emisor.

## Alcance

**Incluye:** módulo `level-07` (cáscara HITO-02), sistema `GravityZone` (zonas a 0.3× y tramos invertibles), Enjambre completo (busca fuentes altas + pararrayos), puzles PUZ-07-A..D, confrontación sin combate con Varga, válvula #7.
**No incluye:** el jefe (E16).

## Tareas (una por parte, en orden)

- [ ] `GravityZone`: volumen con escala de gravedad y transición ≤ 0.5 s sobre la gravedad del jugador; bobinas como emisores que la gobiernan (fase invertida = inversión). Pruebas unitarias de la resolución de zonas.
- [ ] `PUZ-07-A` saltos largos verticales en gravedad 0.3×.
- [ ] `PUZ-07-B` tramo de gravedad invertida para caminar bajo una pasarela.
- [ ] Enjambre (ENM-04): FSM `wander`, `seek`, `discharge`; persigue ranuras altas llenas; se disipa en un pararrayos (`prop.n8.lightning-rod`). Usa **Descartar muestra** (RF-058, de E11) como vía de neutralización.
- [ ] `PUZ-07-C` gestión de Enjambres en el tramo de bobinas.
- [ ] `PUZ-07-D` laboratorio: desconectar el emisor en 3 pasos, con un Vigía activado en cada uno. Varga presente como NPC riggeado (`char.varga`, CHR-03), sin combate; sus líneas por el sistema de E09b.
- [ ] Escalera helicoidal y pasarelas de cristal (props `prop.n7.spiral-stairs`, `prop.n7.glass-walkway`); art de vértigo (niebla abajo, cota visible).
- [ ] Válvula #7 + estaciones st-n7-01/02 + validador de datos de nivel.

## Entregables

- N7 completo con la mecánica más acrobática del juego integrada de forma segura.

## DoD

1. Transiciones de gravedad suaves y control siempre funcional (RF-054).
2. Enjambre: con las ranuras altas vacías ignora al jugador; el pararrayos lo disipa (RF-064).
3. Las caídas del ascenso no penalizan más de 30–60 s de repetición (medirlo cayendo).
4. 60 FPS; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **La gravedad invertida puede romper cámara y control:** mantener la inversión como «gravedad baja fuerte» si el playtest la encuentra ilegible. E16 (Fase 3 del jefe) está diseñada para no depender de la inversión real ([SPEC 08 §6](../spec/08-jefe-final.md)).
