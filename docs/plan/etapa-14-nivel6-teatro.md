# ETAPA 14 — Nivel 6: El Teatro Colón Mecánico

**Estado:** por empezar · **Issue:** [#15](https://github.com/juliangt/furiapolis/issues/15) · **Tamaño:** M · **Depende de:** E13, E07c · **Spec:** [09 §N6](../spec/09-niveles.md)

## Objetivo

Puzles acústicos de resonancia en cadena (mecánica nueva) en el auditorio colosal, con palcos móviles como plataformas y el cierre hacia el Coloso Kavanagh-Moloch.

## Alcance

**Incluye:** módulo `level-06` (interior del Teatro, HITO-07), sistema de resonadores con cadena temporal (eco de 20 s), conduits de frecuencia visibles en Visión como pista del orden, palcos móviles a 3 alturas, escenario giratorio, compuerta doble de dos bandas, Vigías ×2 + Torreta ×1, válvula #6.
**No incluye:** acústica real (la «cadena» es lógica + feedback sonoro procedural).

## Tareas (una por parte, en orden)

- [ ] `Resonator` (nodo especial): acepta inyección, suena y mantiene el «eco» (anillo que decae) durante 20 s.
- [ ] Lógica de cadena en `core` (con tests): orden correcto → se abre la puerta acústica; orden incorrecto → reset con feedback, sin daño. Ventana de 20 s, ±10 % por la Balanza.
- [ ] Conduits de frecuencia entre resonadores (capa revelada de Visión) como pista del orden.
- [ ] Palcos móviles: 3 plataformas a distintas alturas con ciclos desfasados (`KinematicCarrier`); escenario giratorio (arrastre angular).
- [ ] `PUZ-06-C` compuerta doble: dos inyecciones (media + alta) en dos receptores dentro de una ventana común.
- [ ] Sonido de cadena: acorde que crece con cada resonador correcto (motor de E18 si está; si no, tonos por banda).
- [ ] Assets `prop.n6.box-seat`, `prop.n6.resonator`, `prop.n6.stage-rig`; válvula #6; estaciones st-n6-01/02; validador de datos de nivel.

## Entregables

- N6 con el puzle estrella de secuencia temporal, jugable y sonoro.

## DoD

1. La cadena es resoluble de oído (RF-110) y por Visión.
2. El reset por orden incorrecto es claro y no punitivo.
3. El timer de 20 s es justo en playtest (ajustable por la Balanza ±10 %).
4. 60 FPS; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **El timer puede frustrar:** iterar con jugadores; la matriz de la Balanza garantiza la ventana mínima.
- **Arrastre angular:** si se difirió desde E07c, el escenario giratorio lo exige aquí.
