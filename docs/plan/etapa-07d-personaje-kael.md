# ETAPA 07d — Personaje jugable: Kael riggeado, Diapasón y animación

**Estado:** por empezar · **Issue:** [#39](https://github.com/juliangt/furiapolis/issues/39) · **Tamaño:** M · **Depende de:** E02, E03, E06 (es independiente de E07; puede correr en paralelo con E07b y E07c) · **Hito:** M1 · **Spec:** [06 §1.3](../spec/06-personaje-camara-input.md), [04 §3](../spec/04-vision-esquematica.md) · **Prompts:** [CHR-01](../blender/personajes/CHR-01-kael.md), [CHR-02](../blender/personajes/CHR-02-diapason.md)

## Objetivo

Sustituir la cápsula por Kael: modelo riggeado, Diapasón en el antebrazo y una máquina de animación que traduzca los estados del controlador en clips sin patinado de pies. Ninguna etapa del plan v1.0 producía al protagonista.

## Alcance

**Incluye:** producción de `char.kael` y `tool.diapason`; integración en `Player`; máquina de animación con la tabla de prioridad de SPEC 06 §1.3; sincronía de zancada; tratamiento bajo Visión Esquemática.
**No incluye:** LOD1 (E20), animación de la Válvula (opcional, P2), NPCs (Varga en E15) ni canales de diálogo (E09b).

## Tareas (una por parte, en orden)

- [ ] **Asset `char.kael`.** Producción con script de Blender headless si el modelado lo permite (misma vía que el kit); armature con los huesos del prompt; nodos `ForkMount`, `HandL_Grip`, `HandR_Grip`, `Head_Top`, `VisorMonocle`; 12 clips **in place**. Draco, registro, `assets:verify`.
- [ ] **Asset `tool.diapason`.** Producción y montaje en `ForkMount`; los nodos `IndicatorSlot0..2` giran hacia la ranura activa.
- [ ] **Máquina de animación (reglas).** Resolver de prioridad puro en `core/systems` (estado del controlador + eventos → clip, modo de reproducción y velocidad), con tests.
- [ ] **Máquina de animación (integración).** `AnimationMixer` en el jugador, sin estado React por frame; fundidos de 0.15–0.25 s; detección de aterrizaje; `hurt` sin alterar el desplazamiento.
- [ ] **Sin patinado.** Velocidad de reproducción de `walk` y `run` proporcional a la velocidad real.
- [ ] **Visión Esquemática.** Kael con contorno blanco y relleno negro.
- [ ] **Revisión en la sala de pruebas.** Recorrer los doce estados del controlador en `?scene=sandbox` y en N1; medir el coste del esqueleto; anotarlo en la issue.

## Entregables

- Kael animado en N1 y en las salas de pruebas, con el Diapasón visible y la ranura activa indicada en el modelo.

## DoD

1. RF-009 verificado: cada estado del controlador reproduce su clip.
2. Sin patinado apreciable caminando, corriendo y canalizando.
3. La cápsula de colisión no cambia: los puzles de N1 y las pruebas de E07 siguen pasando igual.
4. `char.kael` ≤ 40.000 tris y ≤ 3 MB; `npm run assets:verify` en verde.
5. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; documentación actualizada.

## Riesgos

- **Producción del rig:** es el primer personaje del proyecto. Validar la silueta en blanco y negro (criterio del prompt) antes de invertir en las 12 animaciones.
- **Clips con movimiento de raíz:** descartarlos en la importación; el controlador es el único que mueve el cuerpo.
