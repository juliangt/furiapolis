# ETAPA 11 — Nivel 3: Los Diques y el Puente Transbordador + Sabueso de Riel

**Estado:** por empezar · **Issue:** [#12](https://github.com/juliangt/furiapolis/issues/12) · **Tamaño:** L · **Depende de:** E10, E07c · **Spec:** [09 §N3](../spec/09-niveles.md), [07 §2](../spec/07-enemigos.md), [03 §1.2 y §2.1](../spec/03-sistema-frecuencias-diapason.md)

## Objetivo

Primer nivel exterior (puerto brumoso) con plataformas móviles sincronizadas y el Sabueso de Riel como enemigo de riel tratable con `0 Hz`.

## Alcance

**Incluye:** módulo `level-03` exterior (niebla gris-azulada, luces de sodio, lluvia fina), grúas pórtico, barquilla del transbordador, contenedores suspendidos, puzles PUZ-03-A..D, Sabueso completo (FSM de riel + tramos tratables), regla `0 Hz`, acción de descartar muestra, válvula #3.
**No incluye:** galpón con art final si faltan props (graybox temporal).

## Tareas (una por parte, en orden)

- [ ] Plataformas del nivel sobre `KinematicCarrier` (E07c): barquilla del transbordador (A↔B, ciclo ralentizable), grúas pórtico (rotación alineable) y contenedores suspendidos.
  **Notas de ejecución (parcial — #12 parte 1, capa reutilizable):** la capa genérica existe ya y las piezas de N3 montan sobre ella. `core/systems/carrier.ts` gana `speedScale` (RF-016) en `tickCarrierCycle`/`tickCarrierOrbit`: el factor multiplica el delta ANTES de integrar (perfil de easing autoconsistente; 0 = congelado) y 10 tests nuevos lo cubren (ralentización ×2 exacta al 50 %, congelación, reanudación, clamp de escalas negativas, determinismo con escala variable, orbit). `KinematicCarrier` añade `speedScale`/`governanceRef` (factor mutable por frame — un espejo en React state se re-renderizó con segundos de retraso bajo el bucle; los refs son el contrato para datos de frame) y modo orbital de ANILLO (`orbitRadius` > 0: la cubierta transla por el círculo con orientación fija, arrastre = arco + tangente ω×r, sin yaw — contenedor suspendido). Nuevo componente de escena `scene/MovingPlatform.tsx` (SPEC 02 §2): envoltorio declarativo con modos `linear`/`rotor`/`ring` que lee el efecto del receptor cada frame (mismo camino que PUZ-02/boiler) y escala el ciclo según el binding `slowSpeedScale`; `active`/`onArrive` reenviados. Sala DEV `?scene=platforms` (`scene/sandbox/MovingPlatformRoom.tsx`): barquilla sobre canal (embarque en dwell → viaje con easing sin deslizamiento; delta jugador ≈ delta transportador por intervalo, error máx. 1,5 cm por muestreo, altura y z constantes), rotor Ø6 y contenedor en anillo r 5 (radio exacto verificado), los tres ralentizados a 25 % por inyección MEDIA en `rx.n3.plataforma` (ω y v caen a 0,25× exactos en el siguiente frame renderizado; puente `__slowdown` simula la escritura de `InjectSystem`). Salto con herencia: no automatizable por teclado (misma limitación documentada en E07c); lo cubren los tests unitarios de `inheritCarrierVelocity`. Consola limpia; tarea pendiente de cerrar al montar las piezas reales de N3. **#12 parte 2 (módulo N3 + barquilla):** `level-03` existe y se une a la campaña tras N2 (`LEVELS[2]`, estrato Portuario: niebla gris-azulada #5c6b7d, luces de sodio, preset post `portuario` nuevo; art completo queda para la parte 7). Layout exterior: isla central Muelle B (±10, cota 0.1) rodeada por el río anular (10→26, 4 `kv.n3.rio-*` + `kv.n3.global`; láminas de agua visuales sin colisión), muelles exteriores ±26→48 con barandillas interiores y ventana de embarque abierta en el sur; 2 estaciones (`st-n3-01` muelle A, `st-n3-02` isla), señales RF-109, puentes dev (`__tpLandmark`). La BARQUILLA es `MovingPlatform` lineal en Z (`carrier.n3.barquilla`: z 23.5 ↔ 12.5, cubierta 5×5 con tope 0.1, **flush** con ambos bordes de muelle — paso 0 m; 1.8 m/s, dwell 3 s), gobernada por `rx.n3.barquilla` (media 45 Hz → 25 %, RF-016) con hold interino de 5 s (`GondolaEffectTimer`) hasta que PUZ-03-A traiga el latch; hueco de agua 16 m (≥ 5 m no saltable, probado en el validador). Verificación headless (`?level=level-03`): ciclo completo A↔B con dwell legible; embarque centrado y DE CANTO (borde de cubierta z 21.2) aguantan la salida; embarque sobre cubierta EN MOVIMIENTO arrastra exacto (Δ jugador = Δ cubierta); inyección por el runtime real frena a 25 % (`__platformGovernance` 0.25) y la liberación restituye; caída al río dispara `player:fell` ×2 y respawn a checkpoint; consola limpia. Quedan de esta tarea: grúas pórtico y contenedores suspendidos (partes de PUZ-03-B/C).
- [x] **Regla `0 Hz` (RF-017):** emisor nulificador (activo, emite 0 Hz, blanco) y tramo de freno que acepta solo esa muestra.
  **Notas de ejecución (#12 parte 3):** `FrequencySample.band` ahora es `Band | null` — `null` = muestra especial (SPEC 03 §1.2): `classifyBand(0)` ya era `null`, pero `createCapture` la fingía como `baja`; corregido, y los `?? 'media'` / `?? 'baja'` de `AbsorbSystem`/`TargetingSystem`/`SlotHUD` retirados (la muestra especial se renderiza BLANCA vía `SPECIAL_SAMPLE_COLOR`/`sampleBandColor`/`sampleBandPattern` en `frequency.config.ts`, única fuente cromática; el HUD de ranura y la retícula incluidos). Receptores: nueva declaración `acceptsZeroHz` (`FrequencyNodeDef` → runtime → prop de `FrequencyNode` → `FrequencyNodeData` del validador); `validateInject` reformulado en orden spec: `0 Hz` solo pasa en receptores `acceptsZeroHz` (estándar → motivo `0hz`), fuera de banda no nula → `invalid-frequency`, banda no aceptada → `band-mismatch`; un receptor `acceptsZeroHz` rechaza bandas. `effectForBand(def, null)` no tabla efecto (el frenado del Sabueso lo aplicará el consumidor de `frequency:injected`). Eventos del bus (`tool:absorb-tick`, `frequency:absorb-start/absorbed/injected`) tipados `Band | null`; audio con fallback `audioBand`. Guardado: `SavedSlot.band` admite `null` (schema v1 intacto, round-trip cubierto por el validador de parseo). Validador de nivel: emisor nulificador = hz 0 SIN bandas (bandas → `band-hz-mismatch`; hz negativo rechazado). Sandbox `?scene=frequency`: `em.nul.1` blanco + `rx.zero.1` (solo 0 Hz); puentes dev `__fillSlot(0)` en sandbox y niveles. 7 tests nuevos (captura nulificador, rechazo estándar `0hz`, aceptación exclusiva, orden de checks, efecto especial, validador ×3); gate verde (797 tests).
- [ ] **Descartar muestra (RF-058):** acción `X` / `D-pad ↑`, feedback y HUD.
- [ ] `PUZ-03-A` y `PUZ-03-B`: ralentizar la barquilla y alinear 3 grúas para liberar el paso de contenedores.
- [ ] `PUZ-03-C` saltos con *timing* entre contenedores (ventanas ≥ 0.25 s, huecos ≤ 3.5 m; la Balanza modifica la velocidad).
- [ ] Sabueso (ENM-02): modelo y rig (`enemy.railhound`), FSM de riel, `0 Hz` → parada de 12 s y reinicio a 2 m/s, aguja con fase invertida → desvío a vía muerta.
- [ ] `PUZ-03-D`: frenar y desviar al Sabueso para abrir el paso al galpón.
- [ ] Riel electrificado con descarga por contacto (30, recarga 1 s); río bajo el nivel como *kill volume* anular.
- [ ] Ambiente portuario (niebla azulada + lluvia barata con partículas instanciadas).
- [ ] Válvula #3 + estaciones st-n3-01/02 + validador de datos de nivel.

## Entregables

- N3 exterior completo con el primer enemigo «de movimiento» y la mecánica de plataformas validada.

## DoD

1. Embarque y desembarque de la barquilla sin errores de colisión (prueba de bordes).
2. `0 Hz` y la aguja cambian el comportamiento del Sabueso de forma persistente y legible.
3. Los saltos de *timing* son justos (ventana ≥ 0.25 s, playtest).
4. 60 FPS en exterior con niebla; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Jugador sobre plataformas en movimiento:** ya resuelto por el contrato de arrastre de E07c; aquí solo se verifican los bordes (medio pie fuera, arranque en movimiento, cámara durante el viaje).
- **Contenedores en trayectoria curva:** son transportadores orbitales; si el arrastre angular se difirió desde E07c, hay que cerrarlo aquí.
