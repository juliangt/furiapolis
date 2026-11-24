# ETAPA 11 — Nivel 3: Los Diques y el Puente Transbordador + Sabueso de Riel

**Estado:** por empezar · **Issue:** [#12](https://github.com/juliangt/furiapolis/issues/12) · **Tamaño:** L · **Depende de:** E10, E07c · **Spec:** [09 §N3](../spec/09-niveles.md), [07 §2](../spec/07-enemigos.md), [03 §1.2 y §2.1](../spec/03-sistema-frecuencias-diapason.md)

## Objetivo

Primer nivel exterior (puerto brumoso) con plataformas móviles sincronizadas y el Sabueso de Riel como enemigo de riel tratable con `0 Hz`.

## Alcance

**Incluye:** módulo `level-03` exterior (niebla gris-azulada, luces de sodio, lluvia fina), grúas pórtico, barquilla del transbordador, contenedores suspendidos, puzles PUZ-03-A..D, Sabueso completo (FSM de riel + tramos tratables), regla `0 Hz`, acción de descartar muestra, válvula #3.
**No incluye:** galpón con art final si faltan props (graybox temporal).

## Tareas (una por parte, en orden)

- [ ] Plataformas del nivel sobre `KinematicCarrier` (E07c): barquilla del transbordador (A↔B, ciclo ralentizable), grúas pórtico (rotación alineable) y contenedores suspendidos.
  **Notas de ejecución (parcial — #12 parte 1, capa reutilizable):** la capa genérica existe ya y las piezas de N3 montan sobre ella. `core/systems/carrier.ts` gana `speedScale` (RF-016) en `tickCarrierCycle`/`tickCarrierOrbit`: el factor multiplica el delta ANTES de integrar (perfil de easing autoconsistente; 0 = congelado) y 10 tests nuevos lo cubren (ralentización ×2 exacta al 50 %, congelación, reanudación, clamp de escalas negativas, determinismo con escala variable, orbit). `KinematicCarrier` añade `speedScale`/`governanceRef` (factor mutable por frame — un espejo en React state se re-renderizó con segundos de retraso bajo el bucle; los refs son el contrato para datos de frame) y modo orbital de ANILLO (`orbitRadius` > 0: la cubierta transla por el círculo con orientación fija, arrastre = arco + tangente ω×r, sin yaw — contenedor suspendido). Nuevo componente de escena `scene/MovingPlatform.tsx` (SPEC 02 §2): envoltorio declarativo con modos `linear`/`rotor`/`ring` que lee el efecto del receptor cada frame (mismo camino que PUZ-02/boiler) y escala el ciclo según el binding `slowSpeedScale`; `active`/`onArrive` reenviados. Sala DEV `?scene=platforms` (`scene/sandbox/MovingPlatformRoom.tsx`): barquilla sobre canal (embarque en dwell → viaje con easing sin deslizamiento; delta jugador ≈ delta transportador por intervalo, error máx. 1,5 cm por muestreo, altura y z constantes), rotor Ø6 y contenedor en anillo r 5 (radio exacto verificado), los tres ralentizados a 25 % por inyección MEDIA en `rx.n3.plataforma` (ω y v caen a 0,25× exactos en el siguiente frame renderizado; puente `__slowdown` simula la escritura de `InjectSystem`). Salto con herencia: no automatizable por teclado (misma limitación documentada en E07c); lo cubren los tests unitarios de `inheritCarrierVelocity`. Consola limpia; tarea pendiente de cerrar al montar las piezas reales de N3.
- [ ] **Regla `0 Hz` (RF-017):** emisor nulificador (activo, emite 0 Hz, blanco) y tramo de freno que acepta solo esa muestra.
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
