# ETAPA 12 — Nivel 4: El Palacio de las Aguas y los Tanques

**Estado:** por empezar · **Issue:** [#13](https://github.com/juliangt/furiapolis/issues/13) · **Tamaño:** M · **Depende de:** E11, E09 · **Spec:** [09 §N4](../spec/09-niveles.md)

## Objetivo

Puzles de presión y nivel de agua (mecánica nueva) dentro del laberinto funcional del Palacio, con la intro suave de Vigías y el primer nivel cuya guarnición depende de La Balanza.

## Alcance

**Incluye:** módulo `level-04` interior, sistema de agua por cámaras (nivel cinemático + flotación de plataformas), puzles PUZ-04-A..C, 2 Vigías introductorios, 1 Sabueso de riel interior, soporte para 0–1 Torreta según la Balanza, fachada/atrio con HITO-04 si está disponible, válvula #4.
**No incluye:** sigilo avanzado de sombras (E13), el comportamiento de la Torreta (E13), modelo final del Palacio completo (basta una cáscara).

## Tareas (una por parte, en orden)

- [ ] Cámara sellada con nivel de agua animado (sube y baja por frecuencia de bombeo y fase) y plataformas flotantes sobre `KinematicCarrier`.
- [ ] Regla del agua: láminas de ≤ 0.5 m vadeables (velocidad al 60 %, sin daño); depósitos profundos inaccesibles.
- [ ] `PUZ-04-A` cámara de nivel: flotar una plataforma para subir, vaciar para revelar un paso inferior.
- [ ] `PUZ-04-B` cruce de 3 válvulas con fallo amable (alarma + reset parcial, sin muerte).
- [ ] `PUZ-04-C` sala de columnas con 2 Vigías, compuertas que cortan la línea de visión y columnas de vapor.
- [ ] Sabueso de riel interior (consolida `0 Hz`).
- [ ] Guarnición según la Balanza: Vigías ×2 base, con el redondeo de SPEC 07 §6. **Torreta:** colocar solo su soporte; el comportamiento llega en E13 (evita construir dos veces).
- [ ] Tanques de hierro fundido y ornamento cerámicos (props `prop.n4.iron-tank`, `prop.n4.pressure-chamber`, `prop.n4.hydraulic-panel`).
- [ ] Válvula #4 + estaciones st-n4-01/02 + validador de datos de nivel.

## Entregables

- N4 con agua jugable (nivel, flotación; el agua no daña: es herramienta).

## DoD

1. Nivel de agua y flotación estables (sin túneles de colisión al subir o bajar).
2. PUZ-04-A..C según spec; el fallo de B es legible y no frustrante.
3. Vigías introductorios justos (patrullas lentas, zonas seguras visibles).
4. 60 FPS; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Flotación:** mantenerla simple (plataforma cinemática bajo el jugador, sin natación).
- **El jugador dentro de una cámara que se llena:** o la geometría lo impide (rejas con colisión) o la lámina es vadeable; nunca dejar una cámara inundable accesible sin probar los tres casos.
