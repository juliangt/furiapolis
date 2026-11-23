# ETAPA 07c — Física de niveles: colisión del kit, transportadores y peligros

**Estado:** por empezar · **Issue:** [#38](https://github.com/juliangt/furiapolis/issues/38) · **Tamaño:** L · **Depende de:** E07, E07b · **Hito:** M1 · **Spec:** [13](../spec/13-fisica-plataformas-peligros.md), [09 «Reglas de construcción»](../spec/09-niveles.md)
**Bugs que cierra esta etapa:** [#30](https://github.com/juliangt/furiapolis/issues/30).

## Objetivo

Convertir en sistema lo que E07 resolvió puzle a puzle, y hacer que el mundo sea sólido: las piezas del kit dejan de atravesarse, existe un transportador cinemático genérico para N2–N8, los peligros ganan ciclos y formas, y los datos de nivel se validan con tests.

## Alcance

**Incluye:** *proxies* de colisión del kit (RF-131); entidad `KinematicCarrier` con cinemática pura en `core` (RF-134); arrastre angular; peligros con ciclo y formas orientadas (RF-133); `TriggerVolume`; refactor de los puzles de N1 sobre el sistema; validador de datos de nivel (RF-139).
**No incluye:** agua y gravedad (E12, E15), personaje (E07d), art pass (E08).

## Tareas (una por parte, en orden)

- [ ] **Proxies de colisión del kit.** Presets de la tabla de SPEC 13 §2.1 como metadato del registry; `LevelKit` monta el collider fijo de cada pieza; `assets:verify` comprueba el ajuste con la caja envolvente. Reproducir antes en navegador el atravesamiento de paredes y el corte de cámara en N1, y cerrarlo después.
- [ ] **Transportador genérico (I).** Cinemática pura del ciclo en `core/systems` (lineal A↔B y vertical, espera en extremos, *easing*); entidad `KinematicCarrier` con arrastre horizontal y vertical; herencia de velocidad al saltar; resolución cuando dos transportadores se solapan. Sala de pruebas en `?scene=sandbox`.
- [ ] **Transportador genérico (II).** Trayectoria orbital y arrastre angular (disco giratorio). Si el coste de angular se dispara, puede diferirse a E14/E16 dejándolo anotado en la issue.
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
