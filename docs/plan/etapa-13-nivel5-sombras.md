# ETAPA 13 — Torreta + manipulación de sombras + Nivel 5

**Tamaño:** L · **Depende de:** E12 · **Spec:** [09 §N5](../spec/09-niveles.md), [07 §3](../spec/07-enemigos.md)

## Objetivo

El nivel de sigilo: avenida monumental vigilada donde la sombra es herramienta (reflectores girables), con la Torreta Reflectora completa. Al terminar: **Hito M2 (slice de sigilo)**.

## Alcance

**Incluye:** módulo `level-05` exterior cívico con kit Art Déco + hitos de fondo, sistema de reflectores móviles (rotación por frecuencia que proyecta sombras reales), Torreta completa (barrido, haz que drena, absorción de motor → frozen), puzles PUZ-05-A..C, tranvía aéreo como ruta alternativa, desbloqueo de ranura 3, válvula #5.
**No incluye:** N6+.

## Tareas

- [ ] Torreta: prompt ENM-03 (base+rotor), FSM sweep/lock/frozen, haz como raycast volumétrico visible, drenaje 25/s.
- [ ] `ShadowCaster` genérico: reflector con luz real (spotlight con sombras) rotado por frecuencia; verificación de que la sombra rompe detección de Vigías.
- [ ] Layout de avenida con 3 zonas de vigilancia y corredores de sombra diseñados.
- [ ] `PUZ-05-A` girar 3 reflectores para cruzar la avenida (orden libre, estados visibles).
- [ ] `PUZ-05-B` absorber motores de 2 Torretas en el momento seguro (ventana de barrido).
- [ ] `PUZ-05-C` tranvía aéreo: sincronizar ciclo para desembarco trasero de la estación.
- [ ] Densidad enemiga según Balanza (SPEC 07 §6).
- [ ] Válvula #5 + desbloqueo ranura 3 + estaciones st-n5-01/02.
- [ ] Pase de rendimiento de sombras (una luz con sombra por reflector activo cercano; presupuesto medido).

## Entregables

- N5 completo: infiltración con sombras funcionales de punta a punta (M2).

## DoD

1. Un jugador de prueba cruza la avenida por sombras sin ser detectado (ruta pretendida) Y puede ser detectado si la ignora (juego real).
2. Torretas: absorción de motor las congela en ángulo y mantiene (RF-063).
3. 60 FPS con 4 Vigías + 3 Torretas; typecheck/lint/build OK.

## Riesgos

- Coste de sombras dinámicas múltiples: limitar luces con sombra por proximidad de cámara (activar solo reflectores en radio 40 m).
