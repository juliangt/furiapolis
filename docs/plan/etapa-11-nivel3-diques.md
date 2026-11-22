# ETAPA 11 — Nivel 3: Los Diques y el Puente Transbordador + Sabueso de Riel

**Tamaño:** L · **Depende de:** E10 · **Spec:** [09 §N3](../spec/09-niveles.md), [07 §2](../spec/07-enemigos.md)

## Objetivo

Primer nivel exterior (puerto brumoso) con plataformas móviles sincronizadas y el Sabueso de Riel como enemigo de riel tratable con `0 Hz`.

## Alcance

**Incluye:** módulo `level-03` exterior (niebla gris-azulada, luces de sodio, lluvia fina), grúas pórtico, barquilla del transbordador, contenedores suspendidos, puzles PUZ-03-A..D, Sabueso completo (FSM de riel + tratamiento de tramos), válvula #3.
**No incluye:** galpón art final si faltan props (graybox temporal).

## Tareas

- [ ] Sistema de plataformas móviles cinemáticas sobre frecuencia (reusable: `MovingPlatform` con ciclo configurable y ralentización por inyección).
- [ ] Barquilla del transbordador (movimiento lineal A↔B, ciclo ralentizable, embarque estable del jugador).
- [ ] Grúas pórtico con rotación alineable (3 unidades) + contenedores que liberan el paso.
- [ ] `PUZ-03-C` saltos con timing (ventanas generosas; Balanza previa modifica velocidad).
- [ ] Sabueso: prompt ENM-02 (modelo+rig), FSM de riel, tramos tratables con nodos, `0 Hz` → stall 12 s, aguja → desvío.
- [ ] Riel electrificado con descarga por contacto (reusar daño eléctrico de E05).
- [ ] Ambiente portuario (niebla azulada + lluvia visual barata con partículas instanciadas).
- [ ] Válvula #3 + estaciones st-n3-01/02.

## Entregables

- N3 exterior completo con primer enemigo "de movimiento" y la mecánica de plataformas validada.

## DoD

1. Embarque/desembarque de la barquilla sin bugs de colisión (prueba de bordes).
2. `0 Hz` y aguja cambian el comportamiento del Sabueso de forma persistente y legible.
3. Los saltos de timing son justos (ventana ≥ 0.25 s, playtest).
4. 60 FPS exterior con niebla; typecheck/lint/build OK.

## Riesgos

- Plataformas móviles + jugador: usar plataforma cinemática que arrastra (vía velocidad de superficie) para evitar deslizamientos.
