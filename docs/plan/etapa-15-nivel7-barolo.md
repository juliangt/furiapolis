# ETAPA 15 — Nivel 7: La Torre Barolo-Rotwang + Enjambre de Chispa

**Tamaño:** L · **Depende de:** E14 · **Spec:** [09 §N7](../spec/09-niveles.md), [07 §4](../spec/07-enemigos.md)

## Objetivo

Ascenso vertical con gravedad alterada (mecánica nueva), Enjambres de Chispa como amenaza emergente de las propias herramientas del jugador, y el laboratorio de Varga con la desconexión del emisor.

## Alcance

**Incluye:** módulo `level-07` (shell HITO-02), sistema de gravedad alterada por bobinas (zonas 0.3× y tramos invertibles), Enjambre completo (seek de fuentes altas + pararrayos), puzles PUZ-07-A..D, confrontación no-combate con Varga, válvula #7.
**No incluye:** jefe (E16).

## Tareas

- [ ] `GravityZone`: volumen con escala de gravedad y lerp ≤ 0.5 s; bobinas como emisores que la controlan (alta frecuencia, fase invertida = inversión).
- [ ] `PUZ-07-A` saltos largos verticales en baja gravedad.
- [ ] `PUZ-07-B` tramo de gravedad invertida para caminar bajo una pasarela (deformación controlada del controlador).
- [ ] Enjambre: prompt ENM-04 (esfera plasma), FSM wander/seek/discharge, interacción con ranuras altas y pararrayos (`prop.n8.lightning-rod`).
- [ ] `PUZ-07-C` gestión de Enjambres en el tramo de bobinas.
- [ ] `PUZ-07-D` laboratorio: 3 pasos de desconexión del emisor con contratiempo (Varga activa un Vigía por paso).
- [ ] Escalera helicoidal y pasarelas de cristal (props N7) con kit + art de vacío vertiginoso (niebla abajo, cota visible).
- [ ] Válvula #7 + estaciones st-n7-01/02.

## Entregables

- N7 completo con la mecánica más "acrobática" del juego integrada de forma segura (sin frustración de caídas: checkpoints cercanos).

## DoD

1. Transiciones de gravedad suaves y control siempre funcional (RF-054).
2. Enjambre: con ranuras altas vacías ignora al jugador; pararrayos lo disipa (RF-064).
3. Las caídas del ascenso no penalizan más de 30–60 s de re-juego (layout de estaciones).
4. 60 FPS; typecheck/lint/build OK.

## Riesgos

- Gravedad invertida puede romper la cámara/control: mantener la inversión como "baja gravedad fuerte" si la prueba de juego la siente ilegible (decisión documentada).
