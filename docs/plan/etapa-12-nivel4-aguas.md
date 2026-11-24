# ETAPA 12 — Nivel 4: El Palacio de las Aguas y los Tanques

**Estado:** por empezar · **Issue:** [#13](https://github.com/juliangt/furiapolis/issues/13) · **Tamaño:** M · **Depende de:** E11, E09 · **Spec:** [09 §N4](../spec/09-niveles.md)

## Objetivo

Puzles de presión y nivel de agua (mecánica nueva) dentro del laberinto funcional del Palacio, con la intro suave de Vigías y el primer nivel cuya guarnición depende de La Balanza.

## Alcance

**Incluye:** módulo `level-04` interior, sistema de agua por cámaras (nivel cinemático + flotación de plataformas), puzles PUZ-04-A..C, 2 Vigías introductorios, 1 Sabueso de riel interior, soporte para 0–1 Torreta según la Balanza, fachada/atrio con HITO-04 si está disponible, válvula #4.
**No incluye:** sigilo avanzado de sombras (E13), el comportamiento de la Torreta (E13), modelo final del Palacio completo (basta una cáscara).

## Tareas (una por parte, en orden)

- [x] Cámara sellada con nivel de agua animado (sube y baja por frecuencia de bombeo y fase) y plataformas flotantes sobre `KinematicCarrier`.

> **Notas de ejecución (parte 1, issue #13):** sistema de agua entregado como familia reutilizable.
> Matemática pura en `core/systems/waterLevel.ts` (`tickWaterLevel` con límite de tasa y clamp, `floatDeckCenterY`,
> constantes de vadeo `WADE_MAX_DEPTH_M` 0.5 m / `WADE_SPEED_SCALE` 0.6 + tests); escena en `scene/WaterChamber.tsx`
> (`WaterChamber` + `FloatingPlatform`: nivel animado por el efecto del receptor de bombeo — fase +1 llena, fase −1
> vacía, sin efecto = nivel —, plano de agua translúcido SIN simulación, y boyas cinemáticas rígidas que siguen el
> nivel con el contrato de transporte SPEC 13 §5: delta exacto por frame, sin deslizamiento). Tunelado: el nivel es
> rate-limitado (2 cm/frame a 1.2 m/s y 60 Hz) y el delta ofrecido al jugador IGUALA al del deck — verificado en
> `?scene=water` (sala dev, puentes `__pump`/`__waterChambers`). Defaults en `WATER_CONFIG` (`core/config/water.config.ts`).
> La REGLA del agua (vadeo ≤ 0.5 m al 60 %, depósitos profundos inaccesibles) es tarea 2 del plan: constantes ya
> definidas, integración en movimiento con esa parte.
> **Notas de ejecución (parte 2, issue #13):** regla del agua montada en el movimiento. Registro vivo de láminas
> vadeables `core/systems/wadeRegistry.ts` (cada `WaterChamber` registra su huella + getter de superficie al montar;
> el nivel sigue la parte de nivel/escena), sonda pura en `core/systems/waterLevel.ts` (`probeWadeDepth` mide
> inmersión desde los PIES dentro de la huella; `wadeSpeedScale` = 60 % solo sumergido) con tests. `Player.tsx`
> sondea el registro por frame (pies = centro de cápsula − semiesfera inferior), escala `speedMultiplier` y expone
> `playerRuntime.wading` (puente dev `__player()` en la sala `?scene=water`); el salto NO se restringe y el agua
> nunca daña (sin volúmenes de daño). Verificado en navegador: `wading` true con la lámina a +0.12 m sobre los
> pies, false al vaciar; consola limpia.
> **Notas de ejecución (parte 3, issue #13):** módulo `level-04` montado y unido a la campaña (manifest tras N3 →
> la Válvula #3 avanza a N4). Layout interior en graybox: enfilada atrio → galerías de columnas → sala de tanques
> (x 0..48, z −16..16, top 0.1), muros KIT-01 con dos dinteles ≥ 4 m (camino en S legible), laberinto de columnas
> foundry (bloqueadores de línea de vista del futuro PUZ-04-C), estaciones st-n4-01/02, carteles, kill volume SOLO
> global (el agua nunca daña — sin kill volumes de agua), decoración instanciada y landmarks dev. HITO-04
> (`landmark.palacio-aguas`) NO producido aún: placeholder documentado en `level-04.data.ts` (convención N2 parte 1).
> Sitio de PUZ-04-A reservado limpio (x 36..44, z −6..2). Manifest sin puzles (validador verde). Verificado en
> navegador: `?level=level-04` arranca, recorrido spawn → north-door → galleries → south-door → station →
> chamber-site estable, consola limpia.
- [x] Regla del agua: láminas de ≤ 0.5 m vadeables (velocidad al 60 %, sin daño); depósitos profundos inaccesibles.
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
