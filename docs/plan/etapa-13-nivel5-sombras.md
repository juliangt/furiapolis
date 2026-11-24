# ETAPA 13 — Torreta Reflectora + manipulación de sombras + Nivel 5

**Estado:** por empezar · **Issue:** [#14](https://github.com/juliangt/furiapolis/issues/14) · **Tamaño:** L · **Depende de:** E12, E07c · **Hito:** cierra **M2 (slice de sigilo)** · **Spec:** [09 §N5](../spec/09-niveles.md), [07 §3](../spec/07-enemigos.md), [13 §9](../spec/13-fisica-plataformas-peligros.md)

## Objetivo

El nivel de sigilo: avenida monumental vigilada donde la sombra es herramienta (reflectores girables), con la Torreta Reflectora completa. Al terminar: **Hito M2 (slice de sigilo)**.

## Alcance

**Incluye:** módulo `level-05` exterior cívico con kit Art Déco y hitos de fondo, sistema de reflectores móviles (rotación por frecuencia que ilumina de verdad), Torreta completa (barrido, haz que drena, absorción de motor → congelada), puzles PUZ-05-A..C, tranvía aéreo como ruta alternativa, interludio de ranura 3, válvula #5, torreta de N4.
**No incluye:** N6+.

## Tareas (una por parte, en orden)

- [x] Torreta (ENM-03, `enemy.searchlight-turret`): FSM `sweep`, `lock`, `frozen`; haz como volumen orientado con oclusión; drenaje de 25/s; su motor es un emisor apuntable. **HECHA (parte 1, issue #14):** asset registrado (~3.2k tris, 146 KB, sin clips — barrido procedural); FSM pura `core/systems/turretFsm.ts` (15°/s, arco por datos de nivel, lock = rotor fijo, frozen permanente RF-063 con latch `turret.frozen.<id>` en `puzzlesSolved`); haz = cono ámbar translúcido escalado sobre el raycast desde `LensNode` (para en la primera geometría, filtro D-17 — el jugador no lo para: drena); motor = emisor media ~48 Hz en el registro de frecuencia (`turret.motor.<id>`, ancla `MotorHousing`) absorbible → frozen + latch; lock emite `watcher:shrieked` (alerta a Vigías cercanos). Sala dev `?scene=turret` (puentes `__turrets[id]`, `__absorbTurret`, `__die`). Verificado en navegador: barrido ida/vuelta, lock al tocar, absorb → frozen en el ángulo exacto y restaurado tras recarga. Integración en N4 = siguiente parte.
- [x] **Integrar la torreta en N4** (el soporte quedó colocado en E12). **HECHA (issue #14):** `LEVEL_04_TURRET_MOUNTS` pasa a ser `TurretDef[]` real (`turret.n4.1` sobre el pedestal en [46, 1.0, −10], yaw π·0.75 hacia el cruce de la válvula, arco ±60°, pitch 0.3 rad, haz 30 m); `Garrison04` renderiza el pedestal + la `SearchlightTurret` viva (sustituye al placeholder inerte de E12; sigue gating por Balanza: solo con hierro).
- [x] Reflectores: rotor gobernado por frecuencia que actúa como foco de detección según el modelo de E09 (D-17); su volumen de luz se dibuja en Visión Esquemática. **HECHOS (parte 2, issue #14):** `scene/ShadowCaster.tsx` (familia SPEC 02 §2) — reflector genérico con spotlight REAL con sombras; rotor gobernado por receptor (inyección = giro, `stepReflectorRotor` pura en `core/systems/reflectorFocus.ts`, yaw con envolvente ±π); foco de detección VIVO (`LightFocusParams` mutable) registrado en `core/systems/reflectorFocus` y fusionado con los focos estáticos por `collectIlluminationFoci` en la condición 3 de cada Vigía (`WatcherAutomaton`) — la geometría entre reflector y jugador rompe la detección (cierra el bucle prometido desde E09). Visión: `scene/vision/ReflectorVolumes` dibuja el MISMO objeto vivo (capa light-volume, color `VISION_CONFIG.reflectorVolume`). Presupuesto: `castShadow` solo a <40 m de cámara (escritura por frame, sin React state; verificado 1 de 4). Sala `?scene=shadow` (datos en `shadowRoom.data.ts`, ruta validada por `validateTestRoomData`): corredor patrullado + muro ocultador; verificado en navegador — jugador en la sombra real: cono+LOS true, `illuminated: false`, NUNCA detectado en 36 s de muestreo; rotor apuntado (puente `__rotor(inject)` verifica el gobierno): illuminated true → alert → chillido → chase. Puentes `__reflectors[id]()` (+`.aim(yaw)`), `__shadowPerf()`. Tests: registro + matemática de apuntado (`reflectorFocus.test.ts`).
- [x] Layout de la avenida con 3 zonas de vigilancia y corredores de sombra diseñados; el Obelisco (HITO-05) cierra la perspectiva. **HECHO (parte 3, issue #14):** módulo `scene/levels/level-05/` (manifest `colosal`, `?level=level-05`, entra en campaña tras N4, preload + fixture del validador en verde). Avenida monumental x −6..126 (losa única, cota 0.1), fachadas Art Déco KIT-19 a ambos lados + columnata KIT-05 + lámparas KIT-15. 3 ZONAS de vigilancia (x 10..40 / 45..75 / 80..110): cada una = 1 reflector (`reflector.n5.1..3`, aparcado apuntando A TRAVÉS de la avenida → carril central iluminado) + 1 quiosco oclusor de 3,5 m en el centro (`occluder.n5.kiosco.1..3`, sombra REAL detrás = bolsón seguro) + 1 Vigía que cruza por el medio (+ delta en la vereda sur; guarnición base Vigía ×4 de SPEC 07 §5, el redondeo Balanza llega con su tarea). Ruta prevista PUZ-05-A documentada en los datos: inyectar media en `rx.n5.reflector.1..3` gira ±90° (targets ±π/2 en `LEVEL_05_REFLECTOR_SHADOW_YAW`, tolerancia 0.12 rad) → los 3 carriles centrales se apagan → cruce spawn → K1 → K2 → K3 → st-n5-02 sin ser detectado (orden libre). Torres ×3 solo en datos (`LEVEL_05_TURRET_MOUNTS`, PUZ-05-B las monta). HITO-05 Obelisco + Coloso: placeholders documentados (sin asset). Verificado en navegador: level bootea limpio, 89 colliders, reflectores con `castShadow` por proximidad, carril iluminado → `illuminated: true → chase`, bolsón tras el quiosco → `illuminated: false` (la sombra rompe la detección en el nivel real).
- [ ] `PUZ-05-A` girar 3 reflectores para cruzar la avenida (orden libre, estados visibles).
- [ ] `PUZ-05-B` absorber el motor de 2 torretas en el momento seguro.
- [ ] `PUZ-05-C` tranvía aéreo (`KinematicCarrier` de viaje): sincronizar el ciclo para desembarcar por atrás en la estación.
- [ ] Guarnición según la Balanza (conteos base de SPEC 07 §5) + interludio de ranura 3 (E09b) + estaciones st-n5-01/02 + válvula #5.
- [ ] Pase de rendimiento de sombras: solo proyectan sombras los reflectores a menos de 40 m de la cámara; presupuesto medido.
- [ ] Playtest M2.

## Entregables

- N5 completo: infiltración con sombras funcionales de punta a punta (M2).

## DoD

1. Un jugador de prueba cruza la avenida por las sombras sin ser detectado (ruta prevista) **y** es detectado si la ignora.
2. Torretas: absorber el motor las congela en su ángulo y lo mantienen (RF-063).
3. 60 FPS con 4 Vigías y 3 torretas; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Coste de varias luces con sombra:** limitar a los reflectores cercanos a la cámara.
- **Legibilidad de la sombra:** si el jugador no distingue «iluminado» de «en sombra» sin abrir la Visión, el nivel es injugable. Probarlo en el playtest y reforzar el contraste antes de cerrar M2.
