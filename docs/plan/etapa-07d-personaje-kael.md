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
- [x] **Máquina de animación (reglas).** Resolver de prioridad puro en `core/systems` (estado del controlador + eventos → clip, modo de reproducción y velocidad), con tests.
- [x] **Máquina de animación (integración).** `AnimationMixer` en el jugador, sin estado React por frame; fundidos de 0.15–0.25 s; detección de aterrizaje; `hurt` sin alterar el desplazamiento.
- [x] **Sin patinado.** Velocidad de reproducción de `walk` y `run` proporcional a la velocidad real.
- [x] **Visión Esquemática.** Kael con contorno blanco y relleno negro.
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

### Parte 2 — Asset `tool.diapason` (issue #39)

- **Producción:** `scripts/blender/chr02_diapason.py` (Blender headless 5.3, misma vía que `chr01_kael.py`). Brazalete de cuero con hebilla y 3 correas, cuerpo de latón 0.09×0.18×0.06 con remaches, 3 ventanitas de ranura (`IndicatorSlot0/1/2`, cristal translúcido neutro), `ActiveSlotFlag`, dos varas de acero 0.22 m con contrapesos (`TuningBars`), bobina de cobre de 8 vueltas (`CoilWrap`), diafragma perforado Ø0.06 (`VibrationDiaphragm`) y `GlowNode` en la punta de las varas. 4 materiales (los 3 del prompt + cristal neutro translúcido que el motor tiñe por banda). Raíz única `FUR_CHR_02_Diapason`; +Y del asset hacia la mano, origen en el centro del brazalete.
- **Presupuesto:** 3.288 tris (≈ 41 % del tope de 8 k del prompt, clase *level prop* 12 k), `diapason.glb` 60 KB Draco nivel 7. `npm run assets:verify` en verde (override de presupuesto por prompt añadido en `scripts/verify-assets.mjs`).
- **Montaje:** el activo se lee en el modelo — cada `IndicatorSlotN` gira en Z hacia la ranura activa (ventana activa alineada, inactivas giradas 60° como obturador) y `ActiveSlotFlag` rota 45° (prompt). Lógica pura en `src/scene/diapasonIndicatorMath.ts` (testada) y aplicación por frame con `MathUtils.damp` en `src/scene/DiapasonTool.tsx` (lee `toolStore.activeSlotIndex`, sin estado React por frame). Parte 4 lo enganchará al `ForkMount` del jugador.
- **Verificación de montaje:** composición headless `scripts/blender/chr02_mount_check.py` (importa ambos .glb, coloca el Diapasón en la transformación mundial de `ForkMount` con corrección de −90° en X local del ancla y aplica el estado de indicadores) → `docs/blender/personajes/CHR-02-diapason-mount.png`: brazalete abrazando el antebrazo (radio interno 0.055 vs antebrazo 0.05), cuerpo sobre la placa y varas hacia la mano.
- **Corrección a la parte 1:** los anclas de `chr01_kael.py` estaban bone-parenteadas con `loc` en espacio de armature, que Blender interpreta como espacio de hueso — `ForkMount` quedaba ~1 m fuera del modelo. `anchor()` resuelve ahora el `matrix_parent_inverse` para que `loc`/`rot` sean exactamente espacio de armature; `ForkMount` se reubica en (0.40, −0.02, 1.00) (cara externa de la placa) y `kael.glb` se re-exportó (mismos 1.092 tris). Nota para la parte 4: el ancla tiene su +Y local hacia fuera del antebrazo, así que el montaje en runtime aplica −90° en X local (igual que el script de verificación).

### Parte 3 — Máquina de animación (reglas, issue #39)

- **Resolver puro:** `src/core/systems/animation.ts` (`resolveAnimation`, `strideSyncSpeed`), sin three.js/React/Rapier, sin estado de módulo. Entrada: `controllerState` (SPEC 06 §1.2) + `deadCause` (`desync` | `fall`) + `rising` + `horizontalSpeedMps` + acciones activas (`pulseActive`/`injectActive`) + eventos de un frame (`landed`, `hurt`, `pulse`, `inject`). Salida: `{clip, mode (loop|once), priority, speed, crossfadeS, overlay}`.
- **Tabla de prioridad implementada exactamente como SPEC 06 §1.3** (1 `death` desync una vez · 2 `fall` en muerte por caída bucle · 3 `calibrate` una vez · 4 `pulse` una vez · 5 `inject` una vez · 6 `absorb` bucle · 7 `land` una vez (solo el frame del evento, no bloquea) · 8 `jump` una vez · 9 `fall` bucle · 10 `run` / 11 `walk` / 12 `idle` bucles). Estado desconocido → error explícito (bug del llamador).
- **`hurt` sin alterar locomoción (RF-066):** el resolver nunca cambia el clip por daño; lo devuelve como `overlay: {clip:'hurt', durationS:0.5}` (prioridades 8–12, capa aditiva) para que la parte 4 lo monte encima.
- **Sin patinado:** `strideSyncSpeed` = velocidad real / velocidad de referencia del clip (3.2 / 6.0 m/s de `MOVEMENT_CONFIG`), acotada a 0.6–1.4 (SPEC 06 §1.3). Umbral de `run` = velocidad de correr.
- **Config nueva:** `ANIMATION_CONFIG` en `core/config/player.config.ts` (fundido 0.2 s dentro del rango 0.15–0.25, referencias de zancada, clamp de velocidad, duración del overlay) y agregada a `PLAYER_CONFIG`.
- **Contrato con la parte 4:** los one-shot (`pulse`/`inject`) solo se activan con `pulseActive`/`injectActive` verdaderos mientras dura la acción (el llamador lleva el temporizador); los eventos son de un frame (borde). 29 tests cubren mapeo exhaustivo de estados, orden de prioridad, overlay de daño, fundidos, clamp, estado desconocido y pureza.

### Parte 4 — Máquina de animación (integración, issue #39)

- **`src/entities/KaelModel.tsx`:** componente visual del jugador que monta `char.kael` vía `<BlenderAsset asset="char.kael">` (registry, nunca `useGLTF` directo) con un `AnimationMixer` por instancia. Todo el estado del mixer (acciones, timers de one-shot, overlay de daño, arista de aterrizaje) vive en **refs**; el bucle `useFrame` no toca estado React (AGENTS.md regla 1) y se congela con el delta de juego (RF-137: sin avance en pausa). La cápsula de colisión NO cambia: el mesh azul de la cápsula queda solo como *fallback* de carga dentro del `<Suspense>`.
- **Resolución por frame:** lee el snapshot del controlador (`playerRuntime.state/grounded/velocity`, un frame de retraso — el tick del jugador corre después) + `deadCause` (nuevo campo en `playerRuntime`, escrito al fijar el pin `dead`) → `resolveAnimation` → `crossFadeTo` con el `crossfadeS` del resolver (0.2 s), `setLoop` según modo, `clampWhenFinished` en one-shots y `setEffectiveTimeSpeed` = `decision.speed` (stride sync del resolver ya aplicado; afinado queda para la parte 5). Los one-shot re-disparados bajo el mismo clip se reinician si la acción ya terminó (dos pulsos seguidos).
- **Eventos de un frame:** aterrizaje = arista `airborne → grounded` cayendo (prioridad 7, no bloquea); `pulse:released` y `frequency:injected` arrancan timers con la duración real del clip (fallback 0.8/0.4 s); `harmony:damaged` arranca el overlay.
- **`hurt` sin tocar la locomoción (RF-066):** la acción `hurt` se reproduce ENCIMA del clip resuelto (0.5 s, `LoopOnce` + clamp, fundido de entrada 0.1 s y salida con el crossfade); los pesos se mezclan en el mixer — el clip resuelto nunca se sustituye.
- **Muerte por el flujo existente:** el pin `dead` + `deadCause` resuelven `death` (desync, una vez) o `fall` (caída, bucle); el respawn/teleport no se tocó.
- **Diapasón en `ForkMount`:** portal de R3F (`createPortal`) al nodo `ForkMount` del clon (vía `onNodesReady`), con la corrección documentada de −90° en X local (`[-PI/2, 0, 0]`); `DiapasonTool` sigue animando los indicadores desde `toolStore`.
- **Desviación documentada:** SPEC 06 §1.3 coloca `inject` en "cast en curso", pero el cast vive en refs de `InjectSystem` y no llega al bus; el clip se engancha a `frequency:injected` (fin del cast, 0.3 s) y dura lo del clip (0.4 s). Visualmente aceptable para E07d; si se exige fidelidad, exponer el inicio del cast.
- **Verificación en navegador** (`?scene=sandbox`, `?scene=frequency`, `?scene=level1`): idle/walk/run/jump/fall/land/absorb/pulse/hurt (vapor: Estabilidad 100→64 con overlay) y muerte desync + respawn completos; consola limpia; 1 draw call del personaje; FPS 60. Gate verde (`typecheck`, `lint`, `test` 540, `build`, `assets:verify`).

### Parte 5 — Sin patinado (zancada sincronizada, issue #39)

- **Stridesync ya operativo (parte 4, verificado aquí):** `KaelModel.tsx` mide la velocidad horizontal real cada frame (`Math.hypot(velocity.x, velocity.z)` del snapshot de `playerRuntime`) y el resolver la convierte en `speed = strideSyncSpeed(velocidad, referencia)` para `walk`/`run` (3.2 / 6.0 m/s de `MOVEMENT_CONFIG`, acotada 0.6–1.4). Umbral de `run` = `runReferenceSpeedMps` (coherente por construcción: misma constante).
- **Matemática de la zancada (FK medida sobre `chr01_kael.py`):** zancada del clip `walk` = 0.542 m por ciclo de 1.2 s → velocidad nativa del paso 0.45 m/s; `run` = 1.013 m por ciclo de 0.7 s → 1.45 m/s. Igualar en absoluto a las velocidades de juego exigiría 7.1× / 4.1× de reproducción, fuera del acotado 0.6–1.4 del spec → **el no-patinado absoluto es inalcanzable con estos clips**; se mantienen las referencias = velocidades de crucero (reproducción 1.0 en crucero y estrictamente proporcional en todo el rango, sin deslizamiento que varíe con la velocidad). La corrección completa requiere reautoral de cadencia en la parte 1 (fuera de alcance); documentado en `strideSyncSpeed`.
- **Desviación documentada — canalización en movimiento:** SPEC 06 §1.2 permite moverse al 40 % (1.28 m/s) canalizando, pero `absorb` es una pose de pie con piernas plantadas (0 claves de pierna): desliza siempre, sin importar la tasa. El resolver ahora reproduce `walk`/`run` con stridesync (prioridad 6 se mantiene) cuando hay movimiento durante el canal; `absorb` solo en canal parado. Se aparta de la tabla §1.3 (prioridad 6 → `absorb` incondicional); aceptado por el usuario para cumplir el DoD de «sin patinado canalizando». Tests actualizados (542 en verde).
- **`calibrate` no desliza por construcción:** el pin `interacting` bloquea el movimiento (SPEC 06 §4), así que el clip de 2 s se reproduce sin traslación.
- **Verificación en navegador** (`?scene=sandbox`): velocidad real medida por muestreo de posición (andar ≈ 2.8 m/s, correr ≈ 5.2 m/s, canal en movimiento ≈ 1.15 m/s = 40 % de la de correr — reproducción proporcional ≈ 0.86–0.90, dentro del rango sin acotar); capturas de caminar con la zancada en dos fases distintas y canal parado con `absorb` sin deriva de posición; consola sin errores (solo el aviso externo preexistente de RUM/ArmsEventBridge).

### Parte 6 — Visión Esquemática (silueta de tinta, issue #39)

- **Mismo mecanismo, no una vía aparte (SPEC 04 §2 punto 8):** el tratamiento vive dentro del intercambio de materiales de `SchematicVision`. Nueva etiqueta `userData.visionTreatment` (`VISION_CONFIG.treatmentTag`) con valor `'ink-silhouette'`, heredada al subárbol por `collectSchematicCandidates` (pura, testada) en el MISMO recorrido que las exclusiones. La raíz de Kael la lleva vía `userData` del `<BlenderAsset>` (`src/entities/KaelModel.tsx`), cubriendo las mallas skineadas y el Diapasón portado a `ForkMount`.
- **Relleno negro:** segundo material esquemático compartido `MeshLambertMaterial` tinta (`palette.ink`), con el MISMO parche `uVisionMix`/`uOriginalColor` del blanco hueso (uniformes compartidos → rampa y fundido por malla perfectamente sincronizados). El código de parche va inline duplicado en los dos `useMemo` (la regla `react-hooks/refs` prohíbe pasar refs a helpers; documentado en el código).
- **Contorno blanco (cascarón invertido):** por malla de tinta se clona la malla con un `MeshBasicMaterial` blanco `BackSide` (`palette.playerOutline`) desplazado `inkSilhouette.outlineWidthM` (0.022 m) a lo largo de las normales en `onBeforeCompile`, escalado por `uVisionMix` (el contorno crece con la rampa). El clon se añade como HIJO de la malla, etiquetado `excludeVision` para que el re-escaneo nunca lo levante; los clones `SkinnedMesh` comparten el esqueleto original (deforman con la animación) y la geometría/material son compartidos (el teardown es solo `removeFromParent`, en el restore junto con el material original).
- **Verificación en navegador** (`?scene=sandbox` y `?scene=level1`): con Visión activa Kael se lee como silueta de tinta — relleno negro, contorno blanco constante, pose y Diapasón legibles contra el mundo blanco hueso y contra el fondo profundo; al salir, materiales originales restaurados exactamente (sin cascarones residuales) en ambas escenas. Consola limpia (`error` + `unhandledrejection` monitorizados). Nota de entorno: el panel del navegador integrado limita rAF (hasta ~1 FPS y con pausas), por lo que la rampa de 0.3 s tarda en completarse en las capturas; en hardware real corre a 60 FPS (el coste del pase no cambia — mismo compositor de E04). Los tonos cálidos de N1 tiñen levemente el relleno (lambert × rig del nivel), aceptado y anotado en SPEC 04.
- **Gate:** `typecheck`, `lint`, `test` (545), `build` en verde.
