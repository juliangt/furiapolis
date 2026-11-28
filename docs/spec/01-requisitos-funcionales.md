# SPEC 01 — Requisitos funcionales

> Estado: v1.2 · Fecha: 2026-11-27 · Fuente: [GDD §5–§10](../gdd_furiapolis.md) · Prioridades: `P0` imprescindible, `P1` release, `P2` deseable.
>
> Cada requisito tiene criterio de aceptación (AC) verificable y **estado frente al código en `main`** (regenerado en el issue #145, tras el cierre de E01–E20): `hecho` (cumple el criterio), `parcial` (la nota dice qué falta) o `pendiente` (con el motivo o el issue que lo corrige). Los valores numéricos son iniciales y tunables en `core/config` (ver [SPEC 02](02-requisitos-tecnicos.md)).

---

## 1. Movimiento, personaje y cámara (RF-001…RF-009) — detalle en [SPEC 06](06-personaje-camara-input.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-001 | Controlador de Juan en tercera persona: cápsula Rapier sobre `KinematicCharacterController` (cuerpo cinemático `kinematicPosition`) | Recorre un plano de prueba con rampas y escalones de 0.3 m sin temblar ni atravesar geometría a 60 FPS | P0 | hecho (E02); en N1 ya no se atraviesa el kit — proxies de colisión (RF-131, E07c) |
| RF-002 | Caminar 3.2 m/s, correr 6.0 m/s, aceleración 12 m/s², frenado 18 m/s² | Al soltar input el personaje se detiene en < 0.5 s sin derrape | P0 | hecho (E02) |
| RF-003 | Salto: altura máx. 1.2 m; *coyote time* 0.1 s; *jump buffer* 0.15 s | Un salto justo al borde de una pasarela aún se ejecuta dentro de la ventana de coyote | P0 | hecho (E02) |
| RF-004 | Caída al vacío definida por *kill volume* del nivel | Respawn en el último *checkpoint* en < 2 s, sin perder puzles ya resueltos | P0 | hecho (E02, E05). Las ranuras vuelven al contenido del *checkpoint* (RF-037) |
| RF-005 | Cámara orbital: ratón libre (yaw/pitch), distancia 4.5 m, altura objetivo 1.6 m, colisión con geometría | La cámara nunca atraviesa muros; se acerca suavemente al detectar oclusión | P0 | hecho (E07b; FOV 55° en Visión desde #128; pull-in de pared y feedback de impacto en #184) |
| RF-006 | Soporte gamepad (Xbox/PlayStation estándar) con mapeo equivalente al teclado (SPEC 06 §3) | Todas las acciones jugables son completables solo con gamepad | P1 | hecho (E07b + E19: navegación completa de menús por foco, D-05; carga completable con gamepad) |
| RF-007 | Interacción contextual `E`: solo el interactuable más cercano (< 2.5 m) y en cono frontal muestra prompt | El prompt identifica al objeto por nombre y acción («Calibrar», «Operar válvula») | P0 | hecho (E07b). Prompt con nombre y acción, radio 2,5 m y cono frontal de 45° con histéresis; imán de interacción y marcadores dentro del viewport (#175, #190) |
| RF-008 | Bloqueo del Diapasón tras chillido de Autómata Vigía: 5 s sin absorber/inyectar/pulso | Durante el bloqueo, las operaciones responden con feedback de error y no consumen nada | P0 | hecho (E07b + E09 part 4 + #114: el bloqueo cubre absorber, inyectar y pulso; sting de audio definitivo en E19) |
| RF-009 | Juan riggeado (`char.juan`) con Diapasón montado (`tool.diapason`) y máquina de animación mapeada a los estados del controlador (SPEC 06 §1.3) | Cada estado del controlador reproduce su clip; no hay patinaje de pies a velocidad de marcha o carrera | P0 | hecho (E07d, verificado en la sala de pruebas; asset re-exportado en issue #10 con canales de rotación reales tras el defecto del helper `key_pose` y reautorado como malla humana de 10.780 tris con materiales reales en issue #61, invariantes de rig/anclajes/clips intactos — ver notas de ejecución de E07d). Los 12 estados del controlador reproducen su clip en `?scene=sandbox`/`?scene=frequency` y en N1 (parte 7: tabla de verificación en la etapa); **sin patinado alcanzado** (issue #58: los 5 clips de locomoción son mocap Mixamo retargeteado sobre el mismo armature — cadencia nativa 1.66 / 2.93 m/s, zancada sincronizada sin el parche de emergencia; ver notas de ejecución de E07d y SPEC 06 §1.3); coste del esqueleto medido: +85 draw calls y +8.8 k tris sobre N1 (41 mallas del subárbol del jugador; seguimiento en issues de optimización) |

## 2. Diapasón Cronométrico y frecuencias (RF-010…RF-019) — detalle en [SPEC 03](03-sistema-frecuencias-diapason.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-010 | **Absorber** (`LMB`): apuntado hasta 12 m contra emisores con línea de visión; canalización 0.8 s; captura `(Hz, fase, banda)` en la ranura activa | A 13 m de un emisor la absorción no inicia; al perder el objetivo a mitad de canalización, esta se cancela sin consumo | P0 | hecho (E03, E07b). Línea de visión vía *raycast* de Rapier y alcance medido desde Juan (RF-057, E07b) |
| RF-011 | 3 ranuras de frecuencia; absorber sobrescribe la ranura activa | La UI refleja siempre el contenido exacto de Hz y color de banda de cada ranura | P0 | hecho (E03; arte v1 E08: medallones Art Déco, trama daltónica por banda). Sobrescribe la ranura activa siempre, aunque haya ranuras libres |
| RF-012 | **Inyectar** (`RMB`): entrega la muestra de la ranura activa a un receptor en 12 m; cast 0.3 s. La muestra **no se consume** | El receptor solo cambia de estado si su banda aceptada coincide; si no, feedback de rechazo y sin efecto | P0 | hecho (E03) |
| RF-013 | **Invertir Fase** (`Q`): alterna la polaridad de la ranura activa | Inyectar con fase invertida produce el efecto inverso documentado del receptor (subir→bajar, atracción→repulsión) | P0 | hecho (E03, E07) |
| RF-014 | **Pulso de Resonancia** (`R` mantener 0.6 s): radio 10 m, paraliza autómatas 5 s, disipa niebla densa 8 s, cuesta 25 de Estabilidad | Con Estabilidad < 25 el pulso no se ejecuta y muestra feedback de insuficiencia | P0 | hecho (E03, E05 + E09: aturde Vigías 5 s; #115: Torreta 8 s y Enjambre 5 s; #121: revela contornos interactuables 1,5 s; disipación de niebla RF-024) |
| RF-015 | Cada banda tiene código visual y sonoro único (ámbar/cian/carmesí-violeta) | Un jugador identifica la banda de una muestra solo por color o solo por sonido | P0 | hecho (E03, E04) |
| RF-016 | Los receptores declaran su banda aceptada y su efecto en datos (no en código ad-hoc) | Añadir un receptor nuevo requiere solo datos + un mecanismo declarado, sin tocar el Diapasón | P1 | hecho (E03, E07 + E11: `MovingPlatform` consume el efecto genéricamente; E13: reflectores; #197: cámaras de agua) |
| RF-017 | Regla `0 Hz`: una muestra de un emisor nulificador frena al Sabueso en el tramo tratado (SPEC 03 §1.2) | El Sabueso en un tramo con 0 Hz se detiene según su tabla; los receptores estándar rechazan la muestra | P0 | hecho (E11: regla de sistema — muestra `0 Hz` sin banda, receptores `acceptsZeroHz`, frenado del Sabueso ENM-02 verificado) |
| RF-018 | Ranura activa seleccionable con teclas `1/2/3` y rueda del ratón | La ranura activa se indica en HUD con marco destacado | P0 | hecho (E03) |
| RF-019 | Mejora progresiva: las ranuras 2 y 3 se entregan al completar N2 y N5 | Antes del desbloqueo, la ranura aparece bloqueada en HUD con motivo | P1 | hecho (E03 + E10 parte 5 y E13: entregas de N2 y N5 conectadas al flujo de campaña, persistidas en `slotsUnlocked`) |

## 3. Visión Esquemática (RF-020…RF-025) — detalle en [SPEC 04](04-vision-esquematica.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-020 | Toggle con `V` (`Tab` descartado por el navegador, issue #70), transición de shader de 0.3 s | El modo entra y sale sin cortes de frame perceptibles (> 30 FPS durante la transición) | P0 | hecho (E04) |
| RF-021 | En modo: geometría sólida → plano arquitectónico blanco/negro con líneas de contorno | Las siluetas de edificios y mecanismos son legibles sin texturas de color | P0 | hecho (E04) |
| RF-022 | Se revelan: cables bajo suelo, tuberías dentro de muros y conos de visión de Autómatas | Cada capa revelada es seleccionable en opciones (activar/desactivar revelado individual) | P1 | hecho (E04 + E09 conos reales + #124: toggles por capa y ajuste «reducir parpadeo» en Ajustes) |
| RF-023 | Elementos activos de frecuencia se colorean según banda, también en modo normal | Las bandas usan el mismo código cromático en ambos modos | P0 | hecho (E04) |
| RF-024 | El Pulso de Resonancia disipa niebla densa; en Visión Esquemática la niebla se representa como trama | La zona disipada permite ver la geometría subyacente durante 8 s | P1 | hecho (E08). `FogDissipator`: densidad del manifiesto a 15 % durante 8 s + concha local disuelta; en Visión, niebla atenuada y tramado en pantalla |
| RF-025 | El modo no consume Estabilidad ni tiene cooldown | Se puede mantener indefinidamente sin penalización | P0 | hecho (E04) |

## 4. Estabilidad Armónica y progreso (RF-030…RF-037) — detalle en [SPEC 05](05-estabilidad-progreso.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-030 | Estabilidad 0–100 (interno, sin números en pantalla); feedback: aberración cromática, viñeta, sombras alargadas, latido acelerado | Un observador externo percibe el estado de salud sin leer HUD numérico | P0 | parcial (E05). Viñeta, aberración y latido hechos; **sombras alargadas aplazadas** (marcada `future`, decisión pendiente en #133 — GDD §5.3 lo indica igual) |
| RF-031 | Fuentes de daño con tasas fijas por tabla (vapor, descargas, haces, zonas desincronizadas) | Cada fuente aplica exactamente la tasa documentada ±5 % | P0 | hecho (E05 + E09 cono de Vigía, E13 haz de torreta, E16 `heat-wave` y `boss-laser`) |
| RF-032 | A 0 de Estabilidad: «Desincronización» → respawn en última Estación, Estabilidad 100 | El respawn conserva los puzles resueltos y reinicia a los enemigos en su patrulla inicial | P0 | hecho (E05); reinicio de enemigos en E09 |
| RF-033 | Estación de Calibración (`E`): restaura a 100 y guarda partida (checkpoint) | Tras calibrar y cerrar el navegador, recargar restaura nivel, ranuras y Balanza | P0 | hecho (E05) |
| RF-034 | Zonas desincronizadas (volúmenes) dañan 5/s dentro; se anulan con Pulso temporalmente | El daño se detiene inmediatamente al salir del volumen | P0 | hecho (E05) |
| RF-035 | Umbrales 75/50/25 escalan la intensidad del feedback (no hay cambio de mecánica) | La curva de feedback es monótona y reversible al recuperarse | P1 | hecho (E05) |
| RF-036 | Guardado automático solo en checkpoints (no manual, no autoguardado por tiempo) | No existe pérdida de progreso mayor a «volver a la última estación» | P0 | hecho (E05). También se persiste cada latch de puzle y cada cambio de ajustes |
| RF-037 | Al morir (caída o desincronización), las ranuras vuelven al contenido del último checkpoint | Una muestra absorbida tras la última calibración ya no está tras morir | P0 | hecho (E05). Es regla de diseño: ver SPEC 13 §10 |

## 5. La Balanza de Furiápolis (RF-040…RF-044) — detalle en [SPEC 05 §4](05-estabilidad-progreso.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-040 | Al final de cada nivel (8 en total), la Válvula de Distribución ofrece: Torres (+1 Cristal) o Subsuelo (+1 Hierro) | La decisión muestra sus consecuencias previstas antes de confirmar | P0 | hecho (E08; 8ª válvula en N8 desde #112 — siempre activa, previa a la arena) |
| RF-041 | La decisión altera parámetros del nivel siguiente según matriz documentada (autómatas, vapor, plataformas) | Los efectos de una decisión son observables y medibles en el nivel siguiente | P0 | hecho (E08 parte 5 + E09/E13: matriz vía `balanceConsumerScales` y conteos de guarnición por nivel) |
| RF-042 | El cómputo Cristal/Hierro persiste y se muestra en HUD resumido (y en pantalla de final) | Tras 4 decisiones, la UI refleja el marcador correcto | P0 | hecho (E08) |
| RF-043 | Finales: 4-4 → Mediador; ≥5 Cristal → Torre de Cristal; ≥5 Hierro → Subsuelo de Hierro | Cada combinación límite dispara exactamente el final correspondiente | P0 | hecho (E05 lógica pura; escenas E17) |
| RF-044 | La decisión es irreversible (no hay undo); se confirma con doble paso | No existe ninguna vía de juego normal para revertir una decisión confirmada | P0 | hecho (E05 + E08 pantalla con doble paso) |

## 6. Interactuables, puzles y física (RF-050…RF-058) — base física en [SPEC 13](13-fisica-plataformas-peligros.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-050 | Emisores (turbina, péndulo, bobina) emiten su frecuencia de forma continua y visible (pulso geométrico + sonido) | La frecuencia emitida es legible en HUD al apuntar | P0 | hecho (E03, E07b + E18: emisores espaciales con atenuación y paneo, RF-116; VFX 3D en #195) |
| RF-051 | Receptores cambian de estado según la muestra inyectada: velocidad, sentido, nivel de agua, inclinación | Cada receptor define su tabla de estados y se comporta exactamente según ella | P0 | hecho (E03, E07 + E12/E13: inclinación de reflectores; #197: `WaterChamber` y puzles N4) |
| RF-052 | Plataformas móviles movidas por frecuencia usan interpolación cinemática (no física caótica) | Una plataforma en movimiento transporta al jugador de forma estable sin túneles de colisión | P0 | hecho (E07/E07c; gobierno directo E11/#12 parte 1). El sistema genérico (RF-134) cubre lineal, vertical y orbital (con arrastre angular) con herencia de velocidad; N1 usa el sistema (PUZ-01-B/D). El componente reutilizable `MovingPlatform` (`scene/MovingPlatform.tsx`) gobierna DIRECTAMENTE el ciclo desde el efecto del receptor (`speedScale` del receptor, vía `governanceRef`) sobre los modos lineal/rotor/anillo; verificado en `?scene=platforms` |
| RF-053 | Puzles de secuencia (Teatro): validar orden de inyecciones antes de que el eco se disipe (timer) | Un orden incorrecto resetea el encadenado con feedback claro, sin daño | P0 | hecho (E14: PUZ-06-A cadena de resonancia) |
| RF-054 | Zonas de gravedad alterada (N7, jefe F3): escala de gravedad 0.3×–2× por estado de bobina | La transición de gravedad es suave (< 0.5 s) y el control sigue siendo funcional | P0 | hecho (E15: zonas a 0.3× con transición lerped ≤ 0.5 s; #174: inversión REAL — gravedad hacia el techo con caminata invertida — en PUZ-07-B y en el pulso F3 del jefe) |
| RF-055 | Compuertas y puentes levadizos con estados cerrado/abriendo/abierto; nunca empujan al jugador | Nada de clipping entre compuerta y jugador durante la animación | P0 | completo (E07 + #138, decisión B del owner). Compuertas de N1 retiran su collider al abrir; puente levadizo PUZ-01-E en el Túnel 2 de N1 (`DrawbridgePuzzle.tsx`, máquina pura `core/systems/drawbridge.ts` con tests — abierto/abriendo/cerrado, collider retirado durante TODA la animación, latch RF-087) |
| RF-056 | Reflectores móviles: su rotación sigue una frecuencia inyectada y proyecta sombras reales | Girar un reflector crea corredores de sombra que los Autómatas no penetran con detección | P0 | **hecho el sistema (E13/#14 parte 2):** `scene/ShadowCaster.tsx` — rotor por inyección (receptor gobierna el giro), spotlight con sombras reales, foco de detección vivo en `core/systems/reflectorFocus` (la geometría entre reflector y Juan rompe la condición 3) y volumen dibujado en Visión (`ReflectorVolumes`). Verificado en `?scene=shadow`: sombra real oculta al jugador de una patrulla real (36 s sin detección con cono+LOS libres); iluminado → detectado. Presupuesto <40 m verificado (1 de 4 castShadow). El layout de la avenida (corredores de sombra diseñados) llega con el nivel |
| RF-057 | La puntería exige línea de visión entre Juan y el nodo; el alcance se mide desde Juan | Un emisor tras un muro no es objetivo válido; a 12 m de Juan el nodo está en el límite | P0 | hecho (E07b) |
| RF-058 | **Descartar muestra**: acción que vacía la ranura activa (SPEC 03 §2.1) | Tras descartar, la ranura aparece vacía y el Enjambre deja de considerarla | P0 | hecho (E11, issue #12): acción `X` / D-pad ↑ (`discardSample`), `toolStore.discardActiveSlot` + evento `tool:sample-discarded`, HUD destella y retícula parpadea; ranura vacía/bloqueada = no-op |

## 7. Enemigos (RF-060…RF-066) — detalle en [SPEC 07](07-enemigos.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-060 | Autómata Vigía: patrulla rutas fijas, cono de detección 60°×20 m; al detectar: chillido (bloquea Diapasón 5 s) y alerta a cercanos | La detección exige cono, línea de visión libre y Juan iluminado por algún foco de la zona; ocultarse tras geometría o quedar en sombra la evita (SPEC 07 §0.1) | P0 | hecho (E09: FSM sobre la tabla pura `core/systems/watcherFsm.ts`, chillido + bloqueo + alerta en cadena a 15 m; telegrafía de línea de visión en #186; reset en muerte de jugador desde #118) |
| RF-061 | Neutralizar Vigía: cortar visión (sombras/compuertas) o aturdir con Pulso (5 s) | El Vigía aturdido vuelve a patrulla tras recuperarse; nunca persigue fuera de su zona | P1 | hecho (E09 + E12/E13: corredores de sombra y compuertas frecuencia-accionadas integrados en N5; #117 el volumen dibujado es la cápsula real de detección) |
| RF-062 | Sabueso de Riel: circula por rieles electrificados a 8 m/s; frena con `0 Hz` o se desvía con fase invertida en la aguja | Un tramo tratado altera el comportamiento del Sabueso de forma persistente hasta revertirse | P0 | hecho (E11; N3 monta dos Sabuesos desde #135) |
| RF-063 | Torreta Reflectora: barrido con haz que drena 25/s de Estabilidad; se detiene absorbiendo la frecuencia de su motor | La torreta detenida mantiene su ángulo hasta nueva inyección | P0 | completa para la torreta (E13 parte 1). FSM pura `core/systems/turretFsm.ts` (sweep/lock/frozen, barrido 15°/s), haz con oclusión real (raycast D-17, se detiene en la primera geometría), drenaje 25/s (`turret-beam`, ruta E05) y absorción del motor (media ~48 Hz, emisor en `MotorHousing`) → congelada en su ángulo para siempre con latch de guardado `turret.frozen.<id>` (restaurado tras recarga, verificado en `?scene=turret`). La integración en N4 y el doble motor de PUZ-05-B llegan con las siguientes partes de E13 |
| RF-064 | Enjambre de Chispa: persigue fuentes de alta frecuencia; se disipa vaciando ranuras altas o atrayéndolo a un pararrayos | El Enjambre ignora a Juan si ninguna ranura alta está activa y no hay fuente alta cerca | P0 | verificado (E15: ignora/descarte/persecución/disipación en pararrayos probados en la sala de validación ENM-04; el corredor PUZ-07-C de N7 lo integra con 4 Enjambres y 2 pararrayos) |
| RF-065 | Los conos de detección son visibles en Visión Esquemática | El volumen exacto de detección coincide con el volumen dibujado (±5 %) | P0 | hecho (E09 + #117: se dibuja la cápsula esférica REAL de detección (slant ≤ 20 m), compartiendo `WATCHER_DETECTION_CONFIG` con `isInsideCone`; focos de reflector con el mismo criterio en #194) |
| RF-066 | El daño enemigo solo afecta Estabilidad (sin knockback ni muerte instantánea fuera de caídas) | Ningún enemigo desplaza físicamente al jugador | P0 | hecho (E09 cono de Vigía 15/s, E13 haz de torreta 25/s, E15 descarga de Enjambre; todos por la ruta `harmonyStore.tickHarmony`, sin knockback) |

## 8. Jefe MOLOCH-DEL-PLATA (RF-070…RF-074) — detalle en [SPEC 08](08-jefe-final.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-070 | Arena con esfera central + 4 anillos concéntricos giratorios que actúan como pasarelas | Los anillos son transitables y su rotación es sincronizable | P0 | hecho (E16; anillos Ø ext. 18/32/46/60 con portadores sincronizables, SPEC 08 §1) |
| RF-071 | Fase 1: capturar 20 Hz de péndulos e inyectar en 4 reguladores del anillo exterior | Con los 4 reguladores frenados se abren los puentes al anillo interior | P0 | hecho (E16) |
| RF-072 | Fase 2: 3 Autómatas Vigía sobre pasarelas + láseres del núcleo; cobertura por inclinación de plataformas | Los láseres son bloqueables por la geometría inclinada (raycast real) | P0 | hecho (E16 + #129: cegado de los Vigías por los 2 reflectores de la cúpula; #130: 2 Enjambres de fase 2 y 2 torretas de acceso) |
| RF-073 | Fase 3: latidos que invierten gravedad local; absorber la frecuencia caótica del Corazón, invertirla en la Estación central y proyectarla de vuelta → Armonía Cero | La secuencia completa (absorber→invertir→proyectar) lleva el estado a 0 Hz de desfase y cierra la fase | P0 | hecho (E16 + #174: inversión de gravedad real — caminar por el techo — en el pulso F3 y en PUZ-07-B) |
| RF-074 | Derrota (Estabilidad 0) → respawn en Estación de la arena conservando la fase alcanzada | Al reintentar, el jefe arranca en la fase en la que se falló | P1 | hecho (E16: anclas de reintento por fase) |

## 9. Niveles y flujo de campaña (RF-080…RF-089) — detalle en [SPEC 09](09-niveles.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-080 | 8 niveles verticales en orden fijo (N1 abisal → N8 cúpula), cada uno con objetivo, puzles y válvula final | Cada nivel es completable de principio a fin sin bloqueos | P0 | hecho (E07–E17: campaña completa jugable; #112 garantiza que una partida real alcanza un final) |
| RF-081 | N1 integra el tutorial de Absorber/Inyectar de forma diegética (sin paneles de texto largos) | Un jugador nuevo completa N1 sin documentación externa | P0 | parcial (E07). Señalización diegética y guía UX (#91: marcadores, leyenda de acciones en HUD) hechas; falta el **playtest externo** (RF-081 / #92, no verificado en la auditoría) |
| RF-082 | Cada nivel introduce **una** mecánica nueva con puzle-escuela y admite introducciones suaves de mecánicas que se consolidan después (matriz en SPEC 09) | Ningún puzle requiere una mecánica no presentada aún | P0 | hecho (E07–E17: cada nivel entrega su puzle-escuela; matriz de SPEC 09 validada por el validador de datos, RF-139) |
| RF-083 | Cada nivel tiene ≥ 2 Estaciones de Calibración (inicio + pre-clímax) | Morir en cualquier punto implica rehacer como máximo el segmento actual | P0 | hecho (E07 + E10–E17: ≥ 2 estaciones en los 8 niveles; regla reforzada por el validador de datos) |
| RF-084 | Transición entre niveles con pantalla de carga Art Déco y precarga de assets del siguiente | La carga no congela la pestaña (streaming async) | P1 | hecho (E07e parte 4 + E20 parte 2, issue #21): pantalla de carga + precarga por nivel; cada nivel es un chunk dinámico y el siguiente se precarga al disparar la penúltima estación |
| RF-085 | La cota vertical y el nombre del nivel se muestran al entrar (rótulo diegético) | Rótulo visible 4 s, no bloquea jugabilidad | P2 | hecho (#122: placa con nombre y cota en la pantalla de carga, más placa del Reloj de Diez Horas en el spawn — #134) |
| RF-086 | Los **8** hitos arquitectónicos aparecen como exteriores/fondos en los niveles correspondientes | Cada hito es reconocible desde al menos un punto de vista del nivel que lo contiene | P1 | hecho (E08–E16 + #131: los 8 hitos autorizados y registrados en el registry) |
| RF-087 | El estado de puzles de un nivel se restablece coherentemente tras respawn | Ningún puzle queda en estado híbrido tras muerte/respawn | P0 | hecho (E07). Regla refinada en RF-138 |
| RF-088 | La mejora de ranura (2ª al completar N2, 3ª al completar N5) se comunica diegéticamente en el interludio de la Confitería del Molino | El jugador entiende qué desbloqueó y por qué | P1 | hecho (E09b motor + E10 parte 5 y E13: entregas de N2 y N5 activas y persistidas; interludio N5 montado desde E13) |
| RF-089 | Tiempo objetivo por nivel: 20–35 min (N1: 25–40 con tutorial) | Playtest promedio dentro del rango | P2 | pendiente — requiere playtest externo con jugadores reales (no verificado; sin issue de corrección asignado, se re-evalúa al planificar playtests) |

## 10. Narrativa, personajes y finales (RF-090…RF-094) — detalle en [SPEC 10](10-narrativa-finales.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-090 | Clara habla por tubos acústicos/radio; Vance por pantallas; Varga presencial en N7 | Cada personaje usa solo su canal y su estilo de texto | P0 | hecho (E09b canales de Clara y Vance; E15: Varga presencial en N7 con NPC y beats propios) |
| RF-091 | Beats narrativos por nivel (1–2 por nivel según SPEC 10), subtítulados | Ningún beat bloquea el control más de lo que dura su línea de audio/subtítulo | P1 | hecho (E09b N1–N2 + #125: beats obligatorios de N3–N6; N7/N8 en E15/E17) |
| RF-092 | Los 3 finales con las condiciones exactas de RF-043 y escena final propia | El final mostrado corresponde al cómputo de la Balanza + resolución del jefe | P0 | hecho (E17: 3 escenas de final + créditos; alcanzables en partida real desde #112; textos definitivos desde #126) |
| RF-093 | Subtítulos para todo diálogo (activables por defecto en ON) | Todo contenido hablado es accesible en texto | P1 | hecho (E09b, issue #41: `ui/Subtitles.tsx`, capa bus-only con duración 2 s + 1 s/15 caracteres, salto con interactuar, respeta `settings.subs`; verificado con los beats de N1). Tamaño configurable hecho (E19 parte 4: ajuste `subtitleSize` en Ajustes, aplicado a la capa). **Definitiva (E19 parte 5, issue #20):** auditoría completa RF-093/SPEC 11 §4 — canal etiquetado por beat, duración mínima por línea consecutiva, placa Déco con tokens y estilos por canal corregidos |
| RF-094 | Sistema de narrativa: beats declarados en datos, disparados por zona o evento, con antirrebote y subtítulo por canal (SPEC 10 §6) | Un beat no se repite al re-entrar en su zona; se puede saltar; su texto viene del catálogo | P0 | hecho (E09b, issue #41: motor puro `core/systems/story.ts` + runtime `core/store/storyStore.ts`, disparo por zona y por evento `puzzle:<id>`, latch persistido `storyBeatsFired`; beats de N1 verificados en sesión: sin re-disparo por re-entrada/muerte/recarga, encolado FIFO, líneas del catálogo) |

## 11. UI / HUD y textos (RF-100…RF-109) — detalle en [SPEC 11](11-ui-hud.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-100 | HUD del Diapasón: 3 ranuras con Hz + color de banda; ranura activa destacada | Legible a 1080p sin mirar al centro de pantalla | P0 | hecho (E03; arte definitiva `FrequencySlots` en E19 parte 2) |
| RF-101 | Retícula con estados: neutra / emisor apuntado / receptor apuntado / fuera de rango | El estado se percibe sin leer texto | P0 | hecho (E03) |
| RF-102 | Prompts de interacción contextuales (`E`) con nombre y acción | Aparecen/desaparecen sin parpadeo (histéresis 0.2 s) | P0 | hecho (E07b) |
| RF-103 | Medidor de Estabilidad no numérico (viñeta + patrón de borde) | Gradiente continuo perceptible en cambios de 10 puntos | P0 | hecho (E05 viñeta y aberración; borde `StabilityEdge` en E19 parte 2) |
| RF-104 | Pantalla de Balanza: palanca con dos opciones y consecuencias resumidas | Confirmación en dos pasos; muestra cómputo actual | P0 | hecho (E08 v1; definitiva E19 parte 3, issue #20) |
| RF-105 | Pausa (`Esc`) con: reanudar, ajustes, volver al menú; **toda** la simulación se congela | Ningún sistema avanza en pausa | P0 | hecho (E07b pausa total + E19 parte 8, issue #20): reloj de juego único que congela toda la simulación en la fase `paused` (RF-137); `ui/PauseMenu.tsx` con Reanudar / Ajustes (`SettingsScreen`) / Volver al menú (`persistSnapshot` del run + reingreso por el menú principal); navegación completa por foco (D-pad/stick ↑↓, A activa, B/Esc reanuda, paridad de teclado; Start del HUD intacto) |
| RF-106 | Ajustes: calidad gráfica, sensibilidad cámara, volúmenes (maestra/ambiente/mecánica/UI), subtítulos ON/OFF, modo daltónico, reducir aberración | Cada ajuste persiste en localStorage y aplica sin recargar | P1 | hecho (E19 parte 4, issue #20): `ui/SettingsScreen.tsx` sobre `settingsStore`; cada cambio aplica al momento y persiste al instante (suscripción completa del store → `saveSettingsPortion()`), incluidos `sensitivity` y el nuevo `subtitleSize` |
| RF-107 | Pantalla de carga Art Déco alimentada por `useProgress` | Muestra progreso real, no fake | P1 | hecho (E07e + E19 parte 7 + #122: progreso real, entrada con gamepad, rótulo con nombre y cota del nivel) |
| RF-108 | Pantalla de Desincronización (muerte) con carga temática breve (< 2 s) y respawn automático | Sin botones obligatorios; flujo continuo | P1 | hecho (E19 parte 5, issue #20): `ui/DesyncScreen.tsx` — pantalla completa sin botones, fundido rápido, montada sobre el latch `desynced`/evento `harmony:desynced` sin tocar el flujo de muerte/respawn existente; ventana total `deathEffectS` = 1,2 s < 2 s (guard testeado) |
| RF-109 | Todo texto de jugador (HUD, carteles, diálogos) sale de un catálogo de claves; ningún componente lo contiene escrito (SPEC 11 §6) | Una búsqueda de cadenas en español en `ui/` y `scene/` solo devuelve claves | P0 | **hecha (E07e partes 1–2)** — catálogo `core/i18n` + guardería `catalog.test.ts`; los carteles usan el token `{action:invertPhase}` resuelto al glifo del dispositivo activo (`core/input/glyphs.ts`). Verificado en build de producción (issue #40, sesión 23-11) |

## 12. Audio procedural (RF-110…RF-116) — detalle en [SPEC 12](12-audio-procedural.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-110 | Cada frecuencia emitida/almacenada suena con su Hz exacto (síntesis en tiempo real) | Se puede resolver un puzle de oído sin ayuda visual | P0 | parcial (E03, E14, E18). Síntesis por banda y cadena de N6 diseñada para oído (tonos por banda + eco audible por resonador, conduits como pista visual alternativa); la verificación de oído humano queda para el playtest externo (junto con RF-081) |
| RF-111 | Ambiente por estrato (drones y eventos procedurales: vapor, lluvia, viento) | Cambiar de estrato cambia el paisaje sonoro de forma perceptible | P1 | hecho (E18: presets por estrato + eventos procedurales; capa de música opcional en #172/#181) |
| RF-112 | Latido mecánico cuya cadencia escala con la Estabilidad | A Estabilidad 25 el latido es claramente acelerado vs. 100 | P0 | hecho (E05) |
| RF-113 | Capas de mezcla: Ambiente / Mecánica / UI, con volumen individual en ajustes | Cada volumen afecta solo su capa | P1 | hecho (E03 buses + E19 pantalla de ajustes; volumen de música dedicado en #181) |
| RF-114 | Feedback sonoro de acciones del Diapasón (canalización, inyección OK/rechazo, pulso) | Cada acción tiene firma sonora distintiva | P0 | hecho (E03, E05) |
| RF-115 | Sin archivos de audio grandes: 100 % síntesis + muestras mínimas (< 2 MB total) | El build no incluye bancos de audio pesados | P1 | hecho (E03) |
| RF-116 | Los emisores cercanos suenan en el mundo con atenuación por distancia y paneo estéreo | Acercarse a un emisor sube su volumen y lo mueve al canal correspondiente | P1 | hecho (E18: `core/audio/spatial.ts` — voces sostenidas por emisor con `distanceGain` y `stereoPan`) |

## 13. Assets y rendimiento (RF-120…RF-124) — detalle en [SPEC 02](02-requisitos-tecnicos.md) y [docs/blender](../blender/README.md)

| ID | Requisito | Criterio de aceptación | Prio | Estado |
| --- | --- | --- | --- | --- |
| RF-120 | Todos los assets .glb registrados en `src/assets-pipeline/registry.ts` con id estable | Ningún asset se carga por ruta suelta fuera del registry | P0 | hecho (E01, E06) |
| RF-121 | Compresión Draco activa en assets pesados (> 200 KB) | Los .glb pesados pasan `npm run assets:verify` con Draco decodificando bien | P0 | hecho (E06–E15: todo asset pesado lleva Draco; las entradas sin Draco son fixtures de test o assets < 200 KB por regla de exportación) |
| RF-122 | Presupuestos de polígonos por clase de asset respetados (tabla en SPEC 02) | Cada .glb entregado cumple su presupuesto (chequeo en revisión) | P0 | hecho (E01). Lo exige `npm run assets:verify` |
| RF-123 | Vegetación urbanística/remaches/vigas repetidas vía `InstancedMesh` (drei `Instances`) | Draw calls de decoración masiva < 50 por nivel | P1 | hecho (E08). N1: remaches/vigas/farolas/velas de luz en 5 `InstancedMesh` (contador en el panel de diagnóstico) |
| RF-124 | Nodos nombrados en los .glb para anclajes (`useNamedNode`) conforme a docs/blender | Cada asset jugable expone los nodos listados en su prompt de Blender | P0 | hecho (E06–E15: kit, personajes, enemigos, props e hitos exponen sus anclajes documentados, verificado por `npm run assets:verify`) |

## 14. Física y simulación (RF-130…RF-139) — detalle en [SPEC 13](13-fisica-plataformas-peligros.md)

| ID | Requisito | Prio | Estado |
| --- | --- | --- | --- |
| RF-130 | Un solo origen de gravedad para el jugador; sin cuerpos dinámicos con significado de juego | P0 | hecho (E02) |
| RF-131 | Toda pieza sólida del kit declara proxy de colisión | P0 | hecho (E07c) |
| RF-132 | Disparadores por contención del centro de la cápsula, disparo por flanco y daño deduplicado | P0 | hecho (E02, E05) |
| RF-133 | Peligros con ciclo on/off y formas orientadas (caja, esfera, haz) | P0 | hecho (E07c): ciclo on/off puro en `core/systems/hazardCycle.ts` (periodo/fase en datos; vapor de prueba verificado en navegador con alternancia exacta de su periodo, ±5 %) y formas caja orientada / esfera / haz en `core/systems/volumeShapes.ts` |
| RF-134 | Transportador cinemático genérico (lineal, vertical, orbital) con herencia de velocidad al saltar | P0 | hecho (E07c): los tres trayectos verificados en sala de pruebas (orbital = disco giratorio con arrastre angular, velocidad tangente ω×r al saltar y yaw arrastrado) y N1 migrado al sistema (PUZ-01-B/D). E11/#12 parte 1: gobierno directo del ciclo por el receptor (`speedScale` en `tickCarrierCycle`/`tickCarrierOrbit`, factor por `governanceRef`, ralentización a 25 % verificada) y modo orbital de ANILLO (`orbitRadius` > 0: la cubierta transla por el círculo sin girar — contenedor suspendido) |
| RF-135 | Ningún mecanismo empuja ni atrapa; altura libre ≥ 2.0 m bajo plataformas | P0 | parcial (E07) — invariante negativa sin caso conocido tras los pases de calibración física (#90, #180); no automatizable, se vigila en revisión |
| RF-136 | El mecanismo devuelve siempre el receptor a reposo tras consumir el efecto | P0 | hecho (E07) |
| RF-137 | Reloj de juego único; la pausa congela toda la simulación | P0 | hecho (E07b) |
| RF-138 | Los latches de puzle nunca retroceden al morir | P0 | hecho (E07) |
| RF-139 | Validador de datos de nivel en los tests | P1 | hecho (E07c; N1–N8 desde #116) |

Los criterios de aceptación de RF-130…RF-139 están en [SPEC 13 §15](13-fisica-plataformas-peligros.md).
