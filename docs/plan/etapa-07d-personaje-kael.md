# ETAPA 07d — Personaje jugable: Kael riggeado, Diapasón y animación

**Estado:** por empezar · **Issue:** [#39](https://github.com/juliangt/furiapolis/issues/39) · **Tamaño:** M · **Depende de:** E02, E03, E06 (es independiente de E07; puede correr en paralelo con E07b y E07c) · **Hito:** M1 · **Spec:** [06 §1.3](../spec/06-personaje-camara-input.md), [04 §3](../spec/04-vision-esquematica.md) · **Prompts:** [CHR-01](../blender/personajes/CHR-01-kael.md), [CHR-02](../blender/personajes/CHR-02-diapason.md)

## Objetivo

Sustituir la cápsula por Kael: modelo riggeado, Diapasón en el antebrazo y una máquina de animación que traduzca los estados del controlador en clips sin patinado de pies. Ninguna etapa del plan v1.0 producía al protagonista.

## Alcance

**Incluye:** producción de `char.kael` y `tool.diapason`; integración en `Player`; máquina de animación con la tabla de prioridad de SPEC 06 §1.3; sincronía de zancada; tratamiento bajo Visión Esquemática.
**No incluye:** LOD1 (E20), animación de la Válvula (opcional, P2), NPCs (Varga en E15) ni canales de diálogo (E09b).

## Tareas (una por parte, en orden)

- [x] **Asset `char.kael`.** Producción con script de Blender headless si el modelado lo permite (misma vía que el kit); armature con los huesos del prompt; nodos `ForkMount`, `HandL_Grip`, `HandR_Grip`, `Head_Top`, `VisorMonocle`; 12 clips **in place**. Draco, registro, `assets:verify`.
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

## Notas de ejecución

### Parte 1 — Asset `char.kael` (issue #39)

- **Producción:** `scripts/blender/chr01_kael.py` (Blender headless 5.3, misma vía que el kit E01/E06). Figura estilizada de 1.8 m (8 cabezas) ensamblada con primitivas (cajas/cilindros): impermeable hasta la rodilla con cuello alzado y 3 hebillas de latón, botas con suela gruesa y puntera metálica, gorra con visera y emblema, visor monocular de latón con lente ámbar sobre el ojo izquierdo (`VisorBone`), bolsas de cinturón, rollo de cable en la espalda y placa `ForkMount` en el antebrazo derecho. 4 materiales del prompt (los nombres exactos). Silueta validada en B/N antes de animar: `docs/blender/personajes/CHR-01-kael-silhouette.png` (render Workbench headless, `--silhouette out.png` regenera).
- **Rig:** armature `KaelRig` con los 20 huesos exactos del prompt (`Hips…Foot_L/R`, `VisorBone`), raíz `FUR_CHR_01_Kael`; malla única `KaelMesh` (vertex groups rígidos por parte). Los 5 nodos de anclaje presentes y parentados a hueso: `ForkMount`, `HandL_Grip`, `HandR_Grip`, `Head_Top`, `VisorMonocle`.
- **Clips (12, in place — sin root motion, solo bob vertical de `Hips`):** `idle` (4 s), `walk` (1.2 s), `run` (0.7 s), `jump` (0.5 s), `fall` (1 s), `land` (0.4 s), `absorb` (1 s), `inject` (0.4 s), `pulse` (0.8 s), `hurt` (0.5 s), `calibrate` (2 s), `death` (1.5 s). Los de bucle duplican el primer keyframe al final para cierre perfecto.
- **Presupuesto:** 1.092 tris (≈ 2.7 % del tope de 40 k), `kael.glb` 105 KB Draco nivel 7 (≈ 3.4 % del tope de 3 MB). `npm run assets:verify` en verde (clase *rigged character*, 40 k tris / 3 MB).
- **Limitaciones conocidas (documentadas, aceptadas para E07d):**
  - Skinning **rígido por parte** (cada primitiva pertenece 100 % a un hueso): las articulaciones no deforman, así que los ángulos de los clips son moderados para evitar huecos visibles en codo/rodilla. Reevaluar si la revisión de la sala de pruebas lo exige.
  - La falda del impermeable es rígida en `Hips`: la zancada de `walk`/`run` está acotada para que las piernas no la atraviesen de forma notoria.
  - `calibrate` anima el brazo derecho como si apoyara el Diapasón (la herramienta CHR-02 se monta aparte en `ForkMount` en la parte 2).
  - El nodo `VisorMonocle` está en pose abatida abajo (pose base del prompt); el tic del visor en `idle` rota `VisorBone`.
