# SPEC 13 — Física, plataformas, mecanismos y peligros

> Estado: v1.1 (nuevo en la spec v1.1; estado regenerado en #145) · **Implementación en `main`:** ver §0 · Fuente: [GDD §5, §6, §10](../gdd_furiapolis.md) · Cubre RF-130…RF-139 y da base física a RF-001…RF-005, RF-052, RF-055 y RF-087.
>
> Este documento nace del contraste entre el código entregado en E02–E07 y las specs v1.0. Recoge **lo que ya es norma por estar en producción** (marcado «implementado») y fija **lo que falta antes de construir N2–N8** (marcado «pendiente»). Rutas y valores corresponden a `main` tras el PR #28.

---

## 0. Estado de implementación

| § | Tema | Estado en `main` | Etapa |
| --- | --- | --- | --- |
| 1 | Mundo físico (Rapier, timestep, gravedad) | implementado | E02 |
| 2 | Colisión de la geometría del kit | hecho (presets RF-131 en el registry; `LevelKit` monta el cuerpo fijo) | E07c |
| 3 | Controlador de personaje | implementado (salto variable #189, corrección de hundimiento #180) | E02 |
| 4 | Volúmenes disparadores (muerte / daño) | hecho (AABB + formas caja orientada/esfera/haz desde E07c) | E02, E05, E07c |
| 5 | Transporte del jugador en plataformas | hecho (E07c: sistema genérico lineal/vertical/orbital con arrastre angular; gobierno directo por receptor desde E11; N1–N8 usan el sistema) | E07c, E11 |
| 6 | Regla de no-empuje | aplicada (convención + invariantes verificadas en N1–N8) | E07 |
| 7 | Contrato de ciclo de vida del receptor | aplicado (convención + RF-136 hecho) | E03, E07 |
| 8 | Persistencia de puzles por *latches* | implementado | E07 |
| 9 | Peligros ambientales | hecho (ciclos on/off y formas orientadas desde E07c; `heat-wave` y `boss-laser` en E16) | E05, E07c, E16 |
| 10 | Restricciones de diseño de niveles | derivadas de E02 (nuevo en esta versión) | — |
| 11 | Reloj de juego y pausa | hecho (E07b; la pausa congela también al jefe y a la órbita de cámara desde #187) | E07b |
| 12 | Validador de datos de nivel | hecho (validador puro en `core` + tests Vitest sobre N1–N8 desde #116 y las salas de pruebas) | E07c, #116 |

---

## 1. Mundo físico

- Motor: Rapier 0.19 (`@dimforge/rapier3d-compat` a través de `@react-three/rapier` 2.2). Hay un único `<Physics>` en `scene/Experience.tsx`, configurado solo con `gravity`, `debug` y `paused`; el resto usa los valores por defecto de la librería: **timestep fijo de 1/60 s**, interpolación de render activa, bucle `follow` (la física sigue al frame de render), 4 iteraciones del solver y 1 subpaso de CCD.
- Gravedad del mundo: `(0, −9.81, 0)` (`PHYSICS_CONFIG.gravity`).
- **El jugador no usa la gravedad del mundo**: su caída la integra el controlador con `JUMP_CONFIG.gravity = 20 m/s²` ([SPEC 06 §1.1](06-personaje-camara-input.md)). Las dos difieren a propósito: la del mundo solo actúa sobre cuerpos dinámicos, y la campaña no tiene ninguno (los cubos de la demo del scaffold son la única excepción).
- **Regla (RF-130): ningún elemento de juego usa cuerpos dinámicos en v1.** Todo lo que se mueve es `fixed` o `kinematicPosition`. Si una mecánica futura necesitara un cuerpo dinámico (p. ej. un objeto empujable), en ese mismo cambio la gravedad del mundo se iguala a la del jugador y se documenta aquí.
- Escala: 1 unidad = 1 m. N1 se desarrolla en x ∈ [−37, 76] con la cara superior del suelo a y = 0.1.
- Depuración: vista *wireframe* de los colliders desde `DebugPanel` (`debugStore.physicsDebugVisible`).

---

## 2. Convención de colisión

- **Ningún asset `.glb` aporta colisión.** `<BlenderAsset>` solo renderiza; los niveles no usan la detección automática de colliders de `RigidBody`. Toda superficie transitable o sólida se declara aparte, en los datos del nivel.
- Lo sólido en N1 desde E07c: los suelos (`LevelFloors`), el casco del foso, la compuerta de la subestación, el vagón y la carroza del funicular, las dos plataformas del foso, los pedestales de las Estaciones de Calibración (cilindro fijo r 0,75 en la entidad, no son pieza de kit) **y todo el kit con proxy** (paredes, arcos, bóvedas, columnas, barandillas, farolas, válvulas, vigas). Tuberías y engranajes decorativos siguen atravesables por preset (§2.1).

### 2.1 Proxies de colisión del kit (RF-131)

Toda pieza de kit colocada en un nivel declara su **proxy de colisión**: una forma simple (caja, cilindro o conjunto de cajas), nunca la malla. Presets normativos, derivados de las dimensiones de cada prompt:

| Kit | Pieza | Dimensiones del prompt | Proxy | Notas |
| --- | --- | --- | --- | --- |
| KIT-01 | Muro recto | 4.0 largo × 0.5 grosor × 4.0 alto | Caja 4 × 4 × 0.5, origen en el centro de la base | Sólido |
| KIT-02 | Muro con arco | 4.0 × 0.5 × 4.0; hueco de 1.6 × 2.4 + semicírculo r 0.8 | Dos cajas laterales + dintel | El hueco es transitable (1.6 m ≥ mínimo de 1.2 m) |
| KIT-03 | Bóveda | Segmento de 4 m; luz 4 m; espesor 0.4; clave a +2.6 m sobre el muro | Caja de techo opcional | Fuera del alcance del salto; sirve solo para que el brazo de cámara no salga al exterior |
| KIT-04 | Viga remachada | 4.0 × 0.45 alto × 0.25 | Caja (origen centrado) | Transitable por encima si está a ras |
| KIT-05 | Columna Art Déco | Base 0.9 × 0.9 × 5.0 alto | Caja 0.9 × 5.0 × 0.9 | |
| KIT-06 | Columna de fundición | Ø0.6 × 4.0 alto | Cilindro r 0.3 × 4.0 | |
| KIT-07 | Cúpula de cobre | 6 × 6 × 6.5 | Ninguno | Fondo / *skyline* |
| KIT-08 | Barandilla recta | 2.0 × 0.12 × 1.05 alto | Caja 2.0 × 1.05 × 0.12 | Bloquea el paso; se puede saltar por encima (salto 1.2 m) |
| KIT-09 | Barandilla curva | Arco de 90°, R 1.5, alto 1.05 | Tres cajas que segmentan el arco | |
| KIT-10/11/12 | Engranajes S / M / L | Ø0.8 / Ø2.0 / Ø5.0 | Ninguno; cilindro si el puzle lo usa de plataforma | |
| KIT-13/14 | Tubería recta / codo | 4 m Ø0.4 / codo R 0.6 | Ninguno por encima de 2.2 m; cilindro si está a ras de suelo | |
| KIT-15 | Farola monumental | 4.5 alto; fuste Ø0.14 → 0.10 | Caja 0.3 × 4.5 × 0.3 (opcional) | |
| KIT-16 | Válvula gigante | Cuerpo Ø0.8, volante Ø1.2, alto ~1.6 | Caja 1.2 × 1.6 × 1.2 | |
| KIT-17 | Placa de suelo | 2 × 2 × 0.1 (cara superior a 0.1) | Ninguno | La colisión la da el *slab* de la sala |
| KIT-18 | Pasarela con escalones | 2.0 de avance × 1.4 ancho; sube 1.5; 6 peldaños de 0.25 | Seis cajas escalonadas + descanso | **Nunca como rampa**: la pendiente resultante (~47°) supera el máximo de 45°; el autostep (0.35 m) sube los peldaños de 0.25 m |
| KIT-19 | Fachada Art Déco | 4.0 × 0.6 × 8.0 alto | Caja 4 × 8 × 0.6 | Las ventanas no son huecos |
| KIT-20 | Mansarda | 4 × 4 × 2.2 | Ninguno | |

- Dónde vive: el preset es **metadato del asset** (`ModelAssetDefinition.collider` en `src/assets-pipeline/registry.ts`: forma, semiejes y offset local). `LevelKit` monta el collider fijo junto a cada pieza. Una colocación concreta puede anularlo o cambiarlo desde el archivo de datos del nivel (p. ej. un engranaje-plataforma).
- El jugador y el brazo de cámara comparten colliders: toda pared que deba bloquear la cámara necesita proxy.
- `npm run assets:verify` comprueba que el proxy declarado contiene la caja envolvente del `.glb` (o queda deliberadamente por debajo, si el preset lo indica).

---

## 3. Controlador de personaje

Resumen; el detalle normativo está en [SPEC 06](06-personaje-camara-input.md).

- Cápsula de r 0.35 m × 1.8 m sobre un cuerpo `kinematicPosition`, movida por el `KinematicCharacterController` de Rapier (offset de colisión 0.02, autostep 0.35 m, *snap-to-ground* 0.25 m, pendiente máxima 45°).
- La velocidad se integra en funciones puras (`playerMovement.ts`) y se aplica como traslación corregida por el controlador. Sin fricción, sin impulsos: **el jugador no hereda movimiento de nada** (ver §5).
- Estados: `grounded`, `airborne`, `channeling`, `interacting`, `dead`. Un pin externo (`playerRuntime`) permite a otros sistemas forzar `channeling`, `interacting` o `dead`.

---

## 4. Volúmenes disparadores

Modelo común a `KillVolume` y `DamageVolume`:

- Caja alineada a ejes (AABB) definida por centro y tamaño en los datos del nivel.
- Prueba de contención O(1) por frame del **punto central de la cápsula** (`playerRuntime.position`). No se usan sensores Rapier: el jugador es cinemático y la prueba de punto es más barata y determinista. Consecuencia: los bordes de la cápsula no disparan; un hitbox debe dimensionarse ~0.3 m más grande que el peligro visible para que el contacto se sienta justo.
- **Muerte** (`KillVolume`): emite `player:fell` una sola vez por entrada (rearmado al salir). Todo foso lleva el suyo, más un *catcher* global bajo el nivel completo.
- **Daño** (`DamageVolume`): cada volumen escribe su resultado en un registro; un único `DamageVolumeCoordinator` por escena lee el registro y aplica `harmonyStore.tickHarmony` **una vez por frame**. Debe montarse **después** de los volúmenes (el orden de suscripción sigue al de montaje).
- Las fuentes de daño se **deduplican**: dos chorros de vapor simultáneos no suman su tasa. Regla de diseño: el daño máximo simultáneo es el de la fuente más grave presente.
- Kinds implementados: `steam-jet`, `desync-zone`, `electric-coil`, `turret-beam`, `watcher-cone`, `heat-wave` y `boss-laser` (los dos últimos del jefe, E16).
- Formas (RF-133, desde E07c): AABB **y** formas orientadas — caja por yaw, esfera y haz (segmento cápsula) en `core/systems/volumeShapes.ts`, con ciclo on/off puro en `core/systems/hazardCycle.ts`.

---

## 5. Plataformas y transportadores cinemáticos

Implementado como sistema (RF-134, E07c) y EN USO en N1: PUZ-01-B (plataformas del foso) y PUZ-01-D (funicular) son `KinematicCarrier` gobernados por la capa de puzle (puerta `active`).

- **Cuerpo**: `RigidBody type="kinematicPosition"` movido con `setNextKinematicTranslation` cada frame. Nunca `dynamic`.
- **El jugador no hereda el movimiento por fricción.** Contrato de arrastre (SPEC §5 / `isRidingCarrier`): mientras el centro de la cápsula está dentro de la banda vertical sobre la cubierta (`topY − 0.25 … topY + rideBandAbove`, márgenes XZ en datos) y solapa con la cubierta, el transportador OFRECE un viaje por frame (`offerCarrierRide`: delta + velocidad instantánea + yaw opcional); el controlador consume UNO resuelto (`resolveCarrierRide`, cubierta más alta) y lo suma a su desplazamiento con resolución de colisión.
- El flag `grounded` **no** forma parte del contrato: en la inversión de marcha puede perderse un frame y bastaría para caer al foso.
- Al saltar se hereda la velocidad del transportador, con tope (`JUMP_CONFIG.carrierVelocityInheritMps` = 2.5 m/s).
- La puerta `active` de `KinematicCarrier` congela ciclo, cuerpo y ofertas: la capa de puzle la abre/cierra (receptor sincronizado, dwell de embarque, llegada de trayecto de un solo sentido vía `onArrive`).

### 5.1 Sistema genérico (RF-134)


`KinematicCarrier`, entidad reutilizable con trayectoria declarada en datos (`linear` A↔B, `vertical`, `orbital` — disco propio o ANILLO con `orbitRadius` > 0: cubierta que transla por el círculo con orientación fija), espera en extremos y easing de arranque/frenado; puerta `active` para el gobierno por la capa de puzle y gobierno directo por receptor hecho (E11/#12 parte 1): `speedScale` en el ciclo puro (`tickCarrierCycle`/`tickCarrierOrbit`, factor × delta antes de integrar, 0 = congelado), aplicado por `MovingPlatform` (`scene/MovingPlatform.tsx`) vía `governanceRef` mutable por frame — el efecto del receptor escala el ciclo y la velocidad heredada al saltar (`targetState` sigue en la capa de puzle). Requisitos:

1. Arrastre horizontal, vertical y angular verificados en sala de pruebas.
2. Al saltar desde un transportador se hereda su velocidad (tope 2.5 m/s).
3. Un solo transportador responsable por jugador: si dos lo solapan, gana el de cubierta más alta bajo la cápsula.
4. Módulo puro en `core/systems` para la cinemática del ciclo (testable); la escena solo compone.

**Implementación a E07c (parcial, primera mitad de RF-134):** la cinemática del ciclo vive en `core/systems/carrier.ts` (ping-pong escalar con aceleración-limitada: crucero, frenada `v = √(2·a·d)`, espera en extremos; testeado en Vitest: lineal, vertical, dwell, easing, banda de arrastre, resolución de solapamiento y herencia de velocidad). La entidad `KinematicCarrier` (`src/entities/KinematicCarrier.tsx`, sobre `BaseActor`) mapea ese ciclo a un eje (`x`/`y`/`z`: lineal A↔B o vertical) y ofrece el viaje por frame (`offerCarrierRide`: delta + velocidad instantánea) cuando la cápsula está en la banda de arrastre (§5). El controlador consume UN viaje resuelto por frame — el de cubierta más alta (`resolveCarrierRide`) — y al saltar hereda la velocidad del transportador con tope `JUMP_CONFIG.carrierVelocityInheritMps` = 2.5 m/s (`inheritCarrierVelocity`). Sala de pruebas: `?scene=sandbox` (lanzadera horizontal y pistón vertical). **Orbital y arrastre angular (E07c, parte II):** el ciclo orbital es puro en `core/systems/carrier.ts` (`createCarrierOrbit`/`tickCarrierOrbit`: ángulo constante con envolvente `[0, 2π)`, sin dwell — un giro no tiene extremos; `carrierOrbitPoint`/`carrierOrbitTangentVelocity` dan posición y velocidad tangente ω×r) y `spinCarrierRider` calcula el arrastre rígido de un pasajero sobre un disco que gira: rota el punto de apoyo EXACTAMENTE por ω·dt (no `v·dt` aproximado) a su propio radio, y entrega delta + velocidad tangente + `yawDelta` = ω·dt. `KinematicCarrier` añade el modo `axis="orbit"` (disco plano, cilindro cinemático que gira sobre su centro con `orbitAngularSpeed`/`orbitStartAngle`); la oferta de viaje gana `yawDelta` opcional y el controlador lo aplica al yaw del jugador de pie (el yaw-por-movimiento conserva la autoridad de giro). Verificado en navegador con el disco de `?scene=sandbox` (Ø3,2 m, ω = 1,1 rad/s): el jugador recorre el círculo sin deslizarse, su yaw gira con el disco y la velocidad al saltar hereda la tangente ω×r con el tope de 2,5 m/s. **Migración de N1 (E07c, parte 5):** PUZ-01-B y PUZ-01-D usan el sistema (puerta `active` + `onArrive`/`onCycleTick` como extensión genérica para la capa de puzle); verificado en `?scene=level1` (puzles resolubles, arrastre sin deslizamiento, herencia, reinicio por muerte y persistencia). **Gobierno directo por receptor (hecho, E11/#12 parte 1):** el ciclo se gobierna DIRECTAMENTE desde el efecto del receptor (`speedScale` vía `governanceRef` en `tickCarrierCycle`/`tickCarrierOrbit`), sin capa de puzle intermediaria; verificado a 25 % en `?scene=platforms`.

---

## 6. Regla de no-empuje y anti-aplastamiento (RF-135)

- **Ningún mecanismo empuja ni atrapa a Juan.** Cuando el volumen de un mecanismo se desplaza cerca del recorrido del jugador, su collider se retira en el primer frame de movimiento (vagón de PUZ-01-A, compuerta de PUZ-01-C, puerta del funicular) y el tránsito es solo visual.
- Las compuertas se abren alejándose del jugador y nunca vuelven a cerrarse sobre él en v1.
- Excepción intencional: una plataforma que **eleva** al jugador no empuja, transporta (§5).

### 5.2 Flotación en cámaras de agua (E12 N4, issue #13 parte 1)

Las plataformas flotantes de N4 (`FloatingPlatform` en `scene/WaterChamber.tsx`) son boyas cinemáticas rígidas del MISMO contrato §5 (no un modo nuevo de `KinematicCarrier`: su altura objetivo es EXTERNA — el nivel de agua de la cámara, animado por el receptor de bombeo — y no un ciclo ping-pong entre extremos fijos). El nivel vive en matemática pura (`core/systems/waterLevel.ts`: límite de tasa + clamp, testeado; defaults `WATER_CONFIG`), el plano de agua es un mesh translúcido SIN simulación, y la seguridad anti-tunelado es estructural: el nivel es rate-limitado (delta de deck por frame ≤ rate·dt; 2 cm a 1.2 m/s y 60 Hz) y el delta ofrecido al pasajero IGUALA exactamente al del deck. El agua NUNCA daña (SPEC 09 §N4) — la familia no monta volúmenes de daño; Juan no nada (los tanques profundos se mantienen fuera de alcance por geometría de nivel). Sala de verificación: `?scene=water` (puentes dev `__pump(1|-1|0)` / `__waterChambers()`).
- Regla de altura libre: ninguna plataforma o pistón desciende dejando menos de 2.0 m sobre una superficie transitable.

---

## 7. Contrato de ciclo de vida del receptor (RF-136)

Un receptor pasa por `idle → (cast de 0.3 s) → busy + currentEffect → idle`. El mecanismo que responde a la inyección es el responsable de cerrar el ciclo:

- Lee el efecto (`getFrequencyNode(id).currentEffect` cada frame, o el evento `frequency:injected`) y, tras consumirlo, **debe** devolver el receptor a reposo: `setReceiverCurrentEffect(id, null)` y `setReceiverBusy(id, false)`. Si no lo hace, el receptor queda `busy` para siempre y toda inyección posterior se rechaza.
- Efectos declarativos disponibles: `targetState` (disparo único), `direction` (sentido; la fase invertida lo niega), `speedScale`.
- Visual: un receptor sin alimentar hace pulsar su anillo; a partir de la primera inyección aceptada el anillo queda fijo. Los rechazos no alteran ese estado.
- Las constantes de cada mecanismo (velocidades, recorridos, esperas, bandas de arrastre/embarque, ventana de giro en falso) viven en el archivo de datos del nivel, no en el componente (regla aplicada desde la migración de N1, E07c parte 5).

---

## 8. Persistencia y reinicio de puzles (RF-138)

- Registro único: `saveStore.puzzlesSolved` (también en el guardado). Contiene los ids de los puzles resueltos (`PUZ-01-A`) **y** sub-flags con espacio de nombres para pasos intermedios que deben sobrevivir a la muerte (`PUZ-01-C.rx.n1.sub-1`, `PUZ-01-D.powered`). Se persisten en el acto (`markPuzzleSolved`, `markPuzzleFlag`).
- **Regla de muerte: lo ya enganchado (*latch*) nunca retrocede.** Solo se reinicia el estado transitorio de un puzle no resuelto (las plataformas del foso vuelven a reposo si PUZ-01-B no está resuelto). Esto sustituye la redacción «puzles del segmento en su estado del checkpoint» de la SPEC 05 v1.0.
- Al montar, cada mecanismo restaura su estado desde el registro. Morir no desmonta la escena.
- `level:completed` no se re-emite al recargar un nivel ya completado (regla del flujo de campaña, E07e).

---

## 9. Peligros ambientales

| Peligro | Daño ([SPEC 05 §1.1](05-estabilidad-progreso.md)) | Forma hoy | Forma / comportamiento necesario | Nivel |
| --- | --- | --- | --- | --- |
| Chorro de vapor | 20/s | AABB | AABB + ciclo on/off (periodo y fase en datos) | N1, N2 |
| Zona desincronizada | 5/s (anulada 8 s por Pulso) | AABB | — | N1 |
| Descarga eléctrica | 30 por contacto, recarga 1 s | AABB | AABB a ras de riel; esfera para bobinas | N3, N7 |
| Haz de torreta | 25/s | marcador | Haz orientado (segmento + radio) con oclusión | N5, N6, N8 |
| Cono de Vigía | 15/s | — | Cono con línea de visión ([SPEC 07](07-enemigos.md)) | N4+ |
| Onda de calor | 30 por contacto | — | Anillo expansivo a ras de suelo | N8 |
| Caída al vacío | respawn | AABB | — | todos |

Reglas: el primer tramo de cada nivel (hasta la primera Estación) no tiene peligros; ningún peligro a menos de 5 m de un punto de respawn; todo peligro es visible y audible antes de hacer daño.

**Implementación a E07c (RF-133, as-built):** `DamageVolume` añade ciclo on/off y formas orientadas. El ciclo (periodo, duración ON y fase, todo en datos de nivel) se evalúa con la función pura `isHazardActive` de `core/systems/hazardCycle.ts` sobre un acumulador del reloj de juego (RF-137: el ciclo se congela en pausa); testeado en Vitest con exactitud de transiciones (±5 % de holgura, en la práctica exacto) y verificado en navegador: el vapor cíclico de `?scene=sandbox` (2 s ON / 2 s OFF) alterna daño con su periodo exacto (semi-periodos medidos 2.000/2.016/1.967 s) y la Estabilidad cae solo durante las ventanas ON. Las formas (caja orientada por yaw, esfera, haz = segmento cápsula con casquetes) viven en `core/systems/volumeShapes.ts`, también puras y testeadas; mientras el ciclo está OFF el volumen no daña y su hitbox no se muestra. El mismo modelo de formas sirve al `TriggerVolume` genérico: región invisible que emite `trigger:entered` / `trigger:exited` por flanco en el bus (`GameEventMap`) cuando el centro de la cápsula cruza el borde (RF-132), sin semántica de juego — los consumidores dan significado a la zona. Prototipos de ambos en `?scene=sandbox` (telemetría DEV `__hazards` con estado/contención/Estabilidad, `__triggers` con el registro de flancos).

---

## 10. Restricciones derivadas para el diseño de niveles

Valores calculados con los tunables de [SPEC 06 §1.1](06-personaje-camara-input.md); los niveles se validan contra ellos (§12).

| Restricción | Valor | Origen |
| --- | --- | --- |
| Altura de salto | 1.2 m (velocidad inicial 6.93 m/s; 0.69 s en el aire) | `jumpHeight`, `gravity` |
| Alcance del salto | 2.2 m caminando · 4.16 m corriendo (llano, sin coyote) | `walkSpeed`, `runSpeed` |
| **Hueco máximo de diseño** | **3.5 m** (margen para el error de *timing* y de cámara) | derivado |
| Hueco infranqueable | ≥ 5.0 m (las plataformas del foso de N1 quedan a 7.5 m mientras el puzle no está resuelto) | derivado |
| Escalón máximo | 0.35 m (KIT-18: 0.25 m) | `stepOffset` |
| Pendiente máxima | 45° (diseño ≤ 35°) | `maxSlopeClimbAngle` |
| Altura libre mínima | 2.0 m (cápsula 1.8 m) | `capsuleHeight` |
| Pasillo mínimo | 1.2 m de ancho libre (cápsula Ø0.7) | `capsuleRadius` |
| Velocidad canalizando | 40 % (1.28 / 2.4 m/s); no se puede saltar | `channelingSpeedMultiplier` |
| Altura libre recomendable | ≥ 2.5 m: por debajo, el brazo de cámara se recoge hasta el mínimo | `collisionFloor` |
| Coste de una muerte | ≤ 60–90 s de repetición entre estaciones | RF-083 |
| Muestras tras un tramo de riesgo | al morir, las ranuras vuelven al contenido del *checkpoint* (RF-037): todo emisor necesario después de un peligro debe tener repetidor cercano | SPEC 05 |

---

## 11. Reloj de juego y pausa (RF-137)

Estado a E07b (as-built): el reloj de juego vive en `core/time/gameClock` y su driver (`GameClockDriver`) es el primer sistema de `Experience`: todos los sistemas que simulan beben de su delta antes de que nada avance. El delta de juego es 0 en pausa y cuando la pestaña no tiene foco (con delta 0 no hace falta una auto-pausa explícita: nada acumula) y se recorta a 0,1 s como máximo. `toolStore.tickLock` se invoca cada frame con ese reloj, así que el bloqueo del Diapasón expira a los 5 s y el flag vuelve a `false` (RF-008). El latido del reloj se guía por los eventos de fase del juego (`gameEvents`), sin sondeos por frame; los visuales puramente ambientales (pulso de un emisor, vapor) permanecen en el reloj de render, tal como permite la regla 1. `Esc` pausa y reanuda vía el gesto de *pointer lock* descrito en [SPEC 06 §2.1](06-personaje-camara-input.md).

Reglas:

1. Existe **un único reloj de juego** en `core` (delta de juego) del que bebe todo sistema que simula: jugador, Diapasón, daño, mecanismos, enemigos y jefe. Las animaciones puramente ambientales (pulso de un emisor, vapor) pueden usar el delta de render.
2. El delta de juego es 0 en pausa, mientras una cinemática tiene cedido el control y cuando la pestaña no tiene foco; se recorta a 0.1 s como máximo (evita saltos al volver de una pestaña oculta).
3. Los flancos de input que llegan con delta 0 se descartan; no se acumulan.
4. Todas las duraciones por frame (bloqueo del Diapasón, cooldowns) usan ese reloj. `tickLock` se invoca cada frame.

---

## 12. Validador de datos de nivel (RF-139)

Comprobaciones puras sobre los datos de nivel y el registry, ejecutadas en Vitest para cada nivel:

1. Ids únicos de nodos, estaciones, volúmenes y puzles; cada puzle del manifiesto tiene mecanismo.
2. Al menos 2 Estaciones de Calibración.
3. Cada receptor está consumido por algún mecanismo y cada emisor tiene banda coherente con su Hz.
4. Toda pieza de kit sólida tiene proxy de colisión; toda superficie transitable tiene *slab*.
5. *Kill volume* bajo cada foso y *catcher* global presente.
6. Huecos, escalones y anchos declarados dentro de los límites de §10.
7. Ningún texto de jugador escrito directamente en los datos: solo claves del catálogo ([SPEC 11](11-ui-hud.md)).

**Implementación a E07c (RF-139, as-built):** el validador vive en `core/levels/levelDataValidator.ts` como función pura sobre datos simples (`validateLevelData` para niveles completos, `validateTestRoomData` para salas de pruebas como el *sandbox*); el contexto (ids del registry, presets de colisión sólidos, tabla de bandas de SPEC 03 §1.1, manifiesto del nivel) lo pasa el llamador, así `core` no importa hacia arriba. La puerta (`levelDataValidator.test.ts`) valida los datos REALES de N1–N8 (`level-01.data.ts`…`level-08.data.ts` — desde #116; N1 con los transportadores derivados de PUZ-01-B/PUZ-01-D; N8 refleja la plataforma central cilíndrica como un AABB derivado de `LEVEL_08_CENTRAL`, contrato documentado en el test) y del sandbox (`sandbox.data.ts`), y reproduce cada regla con un fixture roto a propósito (copias de los datos con una única mutación; cada una debe fallar con el código de error esperado, y cada nivel recién cubierto aporta su propio fixture roto). Chequeos extra as-built: sin NaN/Infinity en ningún campo numérico, tamaños positivos, ciclos de peligro válidos (`periodS > 0`, `0 < onDurationS ≤ periodS`), configs de transportador sanas (origen ≠ destino en el eje de viaje, crucero/aceleración > 0, dwell ≥ 0 — 0 es válido en viajes de un solo sentido como el funicular —, ω orbital ≠ 0), spawn y estaciones sobre *slab*, y *catcher* global definido como un kill volume cuyo AABB XZ contiene la huella de todos los suelos. Regla 7 de señalización: los carteles se validan como clave de catálogo EXISTENTE (`invalid-sign-key`) desde la migración i18n de E07e — ya no basta con texto no vacío.

---

## 13. Presupuesto de física

Objetivos iniciales, a medir con `DebugPanel` en E07c y E08:

| Métrica | Objetivo |
| --- | --- |
| Colliders fijos por nivel | ≤ 600 (los proxies del kit son cajas) |
| Cuerpos cinemáticos simultáneos | ≤ 40 |
| *Raycasts* por frame | cámara 1 + puntería (≤ 1 por nodo dentro del cono) + enemigos (1 cada uno) + mecanismos ≤ 40 |
| Tiempo de física por frame | ≤ 2 ms en GPU media |

**Medición E07c (as-built, tarea 7 de [#38](https://github.com/juliangt/furiapolis/issues/38)):** el `DebugPanel` muestra colliders (desglose fijo/cinemático/dinámico), cuerpos cinemáticos, *raycasts*/frame y tiempo medio de paso de Rapier (ventana ~1 s; muestreado a ~2 Hz por `scene/PhysicsStatsSampler` con envoltorios de medición sobre `world.step`/`world.castRay` en `scene/physicsBudget.ts`; sondeo DEV `__physicsStats()` ampliado). Recorrido representativo de N1 (`?scene=level1`, spawn → foso → subestación → funicular): **213 colliders (205 fijos + 8 cinemáticos + 0 dinámicos)**, **4 cuerpos cinemáticos**, **1–2 raycasts/frame** (cámara 1; la puntería añade el suyo con un nodo dentro del cono), **0,02–0,06 ms de física por frame**. Los cuatro objetivos se cumplen con margen amplio (×2,8 en colliders, ×10 en cinemáticos, ×20 en raycasts, ×33 en tiempo). El FPS del entorno virtualizado de medición no es representativo de hardware real; la verificación de 60 FPS queda para el playtest de E08.

---

## 14. Casos borde normativos

1. Plataforma que invierte la marcha con el jugador a bordo → sigue a bordo (verificado en N1).
2. Salto desde plataforma en movimiento → hereda la velocidad del transportador (tope 2.5 m/s); implementado en `KinematicCarrier` (RF-134, E07c) y activo en N1 desde la migración (PUZ-01-B/D sobre el sistema).
3. Plataforma que desciende sobre el jugador → nunca deja menos de 2.0 m de altura libre (§6).
4. Muerte a bordo → respawn en el *checkpoint*; el transportador sigue su ciclo o vuelve a reposo si su puzle no está resuelto.
5. Pausa a bordo → el reloj de juego se congela (RF-137).
6. Dos transportadores solapados bajo la cápsula → gana el de cubierta más alta (RF-134; implementado en `resolveCarrierRide`, E07c).
7. Receptor con efecto consumido → vuelve a `idle` siempre (RF-136).
8. Volver de una pestaña oculta → el delta se recorta a 0.1 s; nadie atraviesa nada.

---

## 15. Requisitos de este documento

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-130 | Un solo origen de gravedad para el jugador; sin cuerpos dinámicos en el juego | La caída de Juan depende solo de `JUMP_CONFIG.gravity`; ningún cuerpo de juego es `dynamic` | P0 | hecho (E02) |
| RF-131 | Toda pieza sólida del kit declara proxy de colisión | Jugador y cámara no atraviesan ninguna pared, columna o barandilla de N1 | P0 | hecho (E07c) |
| RF-132 | Disparadores por contención del centro de la cápsula, disparo por flanco y fuentes de daño deduplicadas | Dos volúmenes del mismo tipo no suman daño; un volumen emite una vez por entrada | P0 | hecho (E02, E05) |
| RF-133 | Peligros con ciclo on/off y formas caja orientada, esfera y haz | El vapor intermitente alterna daño con el periodo configurado ±5 % | P0 | hecho (E07c): ciclo y formas puros en `core/systems` (`hazardCycle.ts` / `volumeShapes.ts`) con tests; vapor cíclico verificado en navegador dentro del ±5 % (en la práctica exacto) |
| RF-134 | Transportador cinemático genérico: lineal, vertical y orbital; herencia de velocidad al saltar | Los tres trayectos transportan sin deslizarse ni atravesar; el salto hereda la velocidad | P0 | hecho (E07c trayectos + E11 gobierno directo por receptor; N1–N8 sobre el sistema) |
| RF-135 | Ningún mecanismo empuja ni atrapa; altura libre ≥ 2.0 m bajo plataformas | No existe ninguna secuencia de juego en la que un mecanismo desplace a la cápsula | P0 | parcial (E07) — invariante negativa sin caso conocido tras los pases de calibración física (#90, #180); no automatizable, se vigila en revisión |
| RF-136 | El mecanismo devuelve siempre el receptor a `idle` tras consumir el efecto | Tras cualquier inyección aceptada, el receptor acepta otra inyección cuando el mecanismo termina | P0 | hecho (E07) |
| RF-137 | Reloj de juego único; la pausa congela toda la simulación | En pausa, ningún temporizador de juego avanza; `Esc` pausa y reanuda | P0 | hecho (E07b; #187 extiende la congelación al jefe y a la órbita de cámara) |
| RF-138 | Los *latches* de puzle nunca retroceden al morir | Morir con 2 de 3 pasos de PUZ-01-C enganchados conserva los 2 | P0 | hecho (E07) |
| RF-139 | Validador de datos de nivel en los tests | Los tests fallan si un nivel incumple alguna regla de §12 | P1 | hecho (E07c): `core/levels/levelDataValidator.ts` + Vitest sobre N1–N8 (#116) y `?scene=sandbox`; fixtures rotos por comprobación |
