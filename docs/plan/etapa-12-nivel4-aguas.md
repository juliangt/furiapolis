# ETAPA 12 — Nivel 4: El Palacio de las Aguas y los Tanques

**Tamaño:** M · **Depende de:** E11 · **Spec:** [09 §N4](../spec/09-niveles.md)

## Objetivo

Puzles de presión/nivel de agua (mecánica nueva) dentro del laberinto funcional del Palacio, con la intro suave de Vigías y la primera Torreta según Balanza.

## Alcance

**Incluye:** módulo `level-04` interior, sistema de agua por cámaras (nivel de agua cinemático con flotación de plataformas), puzles PUZ-04-A..C, 2 Vigías introductorios, Torreta 0–1 (según Balanza), fachada/atrio con HITO-04 si disponible, válvula #4.
**No incluye:** sigilo avanzado de sombras (E13), modelo final del Palacio completo (shell suficiente).

## Tareas

- [ ] Sistema de cámara sellada con nivel de agua animado (subir/bajar por frecuencia de bombeo + fase) y volumen de flotación.
- [ ] `PUZ-04-A` cámara de nivel: flotar plataforma para subir, bajar para revelar paso inferior.
- [ ] `PUZ-04-B` cruce de 3 válvulas con condición de fallo amable (alarma + reset parcial, sin muerte).
- [ ] `PUZ-04-C` sala de columnas con 2 Vigías y compuertas de vapor para cortar conos.
- [ ] Integración Torreta (motor absorbible → frozen) o contenido alternativo si Balanza la quita.
- [ ] Tanques de hierro fundido + ornamento cerámico (props N4) con kit.
- [ ] Válvula #4 + estaciones st-n4-01/02.

## Entregables

- N4 con agua jugable (nivel, flotación, daño nulo por contacto: el agua no daña, es herramienta).

## DoD

1. Nivel de agua y flotación estables (sin túneles de colisión al subir/bajar).
2. PUZ-04-A..C según spec; el fallo de B es legible y no frustrante.
3. Vigías introductorios justos (patrullas lentas, zonas de reloj visibles).
4. 60 FPS; typecheck/lint/build OK.

## Riesgos

- Flotación de jugador en agua: mantener simple (plataforma flotante bajo el jugador, no natación real).
