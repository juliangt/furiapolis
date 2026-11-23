# ETAPA 07c — Física de niveles: colisión del kit, transportadores y peligros

**Estado:** en curso (3/7 tareas) · **Issue:** [#38](https://github.com/juliangt/furiapolis/issues/38) · **Tamaño:** L · **Depende de:** E07, E07b · **Hito:** M1 · **Spec:** [13](../spec/13-fisica-plataformas-peligros.md), [09 «Reglas de construcción»](../spec/09-niveles.md)
**Bugs que cierra esta etapa:** [#30](https://github.com/juliangt/furiapolis/issues/30).

## Objetivo

Convertir en sistema lo que E07 resolvió puzle a puzle, y hacer que el mundo sea sólido: las piezas del kit dejan de atravesarse, existe un transportador cinemático genérico para N2–N8, los peligros ganan ciclos y formas, y los datos de nivel se validan con tests.

## Alcance

**Incluye:** *proxies* de colisión del kit (RF-131); entidad `KinematicCarrier` con cinemática pura en `core` (RF-134); arrastre angular; peligros con ciclo y formas orientadas (RF-133); `TriggerVolume`; refactor de los puzles de N1 sobre el sistema; validador de datos de nivel (RF-139).
**No incluye:** agua y gravedad (E12, E15), personaje (E07d), art pass (E08).

## Tareas (una por parte, en orden)

- [x] **Proxies de colisión del kit.** Presets de la tabla de SPEC 13 §2.1 como metadato del registry (`collider` en `ModelAssetDefinition`); `LevelKit` monta un `RigidBody fixed` con las formas del preset junto a cada pieza (anulable por colocación); `assets:verify` comprueba el proxy contra la caja envolvente del `.glb` (modos `contains`/`fit`, tolerancia 3 cm). **Notas de ejecución:** presets contrastados con la bbox real de cada `.glb`; el muro recto queda en el núcleo de 0,5 m (el relieve sobresale hasta ~0,25 m sin proxy); bóveda = solo caja de clave (para el brazo de cámara); columnas de fundición = cilindro r 0,3 del fuste; barandilla curva = 3 cajas tangentes; escalera = 6 peldaños + 2 barandas. Verificación en navegador (`?scene=level1`, 216 colliders): raycast al muro sur del túnel (impacto en la cara visible z −1,895), barandilla del foso x 4 (impacto 3,94; hueco de embarque abierto en z 0), pilar y dintel del arco (hueco transitable), clave de bóveda (impacto y 5,97), columna de fundición y válvula; consola sin errores. El raycast del brazo de cámara usa el mismo `world.castRay`, por lo que ve estos proxies. La prueba sintética de caminar no fue automatizable (el juego ignora eventos de teclado no confiables); quedará validada en el playtest de la etapa.
- [x] **Transportador genérico (I).** Cinemática pura del ciclo en `core/systems` (lineal A↔B y vertical, espera en extremos, *easing*); entidad `KinematicCarrier` con arrastre horizontal y vertical; herencia de velocidad al saltar; resolución cuando dos transportadores se solapan. Sala de pruebas en `?scene=sandbox`. **Notas de ejecución:** la cinemática vive en `core/systems/carrier.ts` (ping-pong escalar con perfil aceleración-limitada: crucero, frenada `v = √(2·a·d)` — una frenada por resta converge en asintótico y se descarta — y espera en extremos; 25 tests de Vitest cubren lineal, vertical, dwell, easing, banda de arrastre, solapamiento y herencia). La entidad `KinematicCarrier` (`src/entities/KinematicCarrier.tsx`, sobre `BaseActor`) mapea el ciclo a un eje (`x`/`y`/`z`) y ofrece el viaje (`offerCarrierRide`: delta + velocidad) cuando la cápsula entra en la banda §5; el controlador consume un viaje resuelto por frame — cubierta más alta gana (`resolveCarrierRide`) — y al saltar hereda la velocidad con tope `JUMP_CONFIG.carrierVelocityInheritMps` = 2.5 m/s. Sala de pruebas con lanzadera horizontal y pistón vertical en `?scene=sandbox` (telemetría DEV `__carriers`); verificado en navegador: ambos ciclos avanzan a crucero y el delta del viaje mueve al jugador sin deslizarse. Los puzles de N1 (PUZ-01-B/D) siguen en su canal *ad-hoc* sin cambios (migración = tarea 5).
- [x] **Transportador genérico (II).** Trayectoria orbital y arrastre angular (disco giratorio). Si el coste de angular se dispara, puede diferirse a E14/E16 dejándolo anotado en la issue. **Notas de ejecución:** el ciclo orbital vive en `core/systems/carrier.ts` (`createCarrierOrbit`/`tickCarrierOrbit`: ángulo constante en XZ con envolvente `[0, 2π)`, sin dwell — un giro no tiene extremos; 14 tests nuevos: posición en círculo, velocidad tangente ω×r perpendicular al radio, inversión con ω negativo, determinismo, delta no positivo, y `spinCarrierRider` = rotación rígida exacta del punto de apoyo por ω·dt con radio propio del pasajero y `yawDelta`). El arrastre angular **se mantiene** (no se difiere): `KinematicCarrier` añade `axis="orbit"` (disco plano que gira sobre su centro, `orbitAngularSpeed`/`orbitStartAngle`, cilindro Rapier + marcador dorado excéntrico); cada pasajero se arrastra a su propio radio (rotación exacta, no `v·dt`) y la oferta de viaje gana `yawDelta` opcional. El controlador aplica `yawDelta` al yaw del jugador cuando está de pie sobre el disco (el yaw-por-movimiento conserva la autoridad de giro). Sala de pruebas: disco Ø3,2 m a ω = 1,1 rad/s en `?scene=sandbox` (telemetría DEV `__carriers` con `angle`; puentes DEV `__teleport`/`__player` para verificación). Verificado en navegador: el jugador sobre el borde recorre el círculo completo con radio ~constante (deriva radial < 4 % por vuelta completa por el delta de un frame de desfase; a 60 fps es despreciable), el yaw gira con el disco y la velocidad tangente ofrecida al saltar es exactamente ω×r (1,584 m/s a r 1,44 con ω 1,1). El gobierno del ciclo por el receptor de frecuencia sigue pendiente (misma nota que la parte I).
- [ ] **Peligros v2.** `DamageVolume` con ciclo on/off (periodo y fase en datos) y formas caja orientada, esfera y haz; `TriggerVolume` genérico para eventos de zona.
- [ ] **N1 sobre el sistema.** Los cuatro puzles usan `KinematicCarrier`; las constantes que quedan en los componentes pasan al archivo de datos; la Estación de Calibración recibe collider.
- [ ] **Validador de datos de nivel.** Comprobaciones de SPEC 13 §12 como tests de Vitest, sobre N1 y las salas de pruebas.
- [ ] **Presupuesto de física.** Medir colliders, cuerpos cinemáticos, *raycasts* y tiempo de física en N1 con `DebugPanel`; anotar los números.

## Entregables

- N1 sólido (jugador y cámara no atraviesan el kit) y construido sobre piezas reutilizables; sala de pruebas de transportadores y peligros; validador de niveles en el *gate*.

## DoD

1. RF-131, RF-133, RF-134, RF-135 y RF-139 verificados.
2. No hay ninguna secuencia en N1 en la que Kael o la cámara atraviesen una pared, columna o barandilla.
3. Pistón vertical, lanzadera lineal y disco giratorio transportan al jugador sin deslizarse, y el salto hereda la velocidad.
4. Los casos borde de SPEC 13 §14 tienen test o comprobación manual registrada.
5. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; documentación actualizada.

## Riesgos

- **Arrastre angular:** es el caso más delicado del contrato de arrastre (el punto de apoyo se mueve en círculo). Prototiparlo con un cilindro plano antes de integrarlo.
- **Coste de los proxies:** hasta ~150 cajas fijas por nivel como el de N1. Si el tiempo de física supera el presupuesto, fusionar tramos de muro contiguos.
