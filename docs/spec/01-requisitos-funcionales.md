# SPEC 01 — Requisitos funcionales

> Estado: v1.0 · Fuente: [GDD §5–§10](../gdd_furiapolis.md) · Prioridades: `P0` imprescindible, `P1` release, `P2` deseable.

Cada requisito tiene criterio de aceptación (AC) verificable. Los valores numéricos son iniciales y tunables en `core/config` (ver [SPEC 02](02-requisitos-tecnicos.md)).

---

## 1. Movimiento y cámara (RF-001…RF-008) — detalle en [SPEC 06](06-personaje-camara-input.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-001 | Controlador de Kael en tercera persona sobre `BaseActor` (cápsula Rapier kinemática-dinámica) | Recorre un plano de prueba con rampas y escalones de 0.3 m sin temblar ni atravesar geometría a 60 FPS | P0 |
| RF-002 | Caminar 3.2 m/s, correr 6.0 m/s, aceleración 12 m/s², frenado 18 m/s² | Al soltar input el personaje se detiene en < 0.5 s sin derrape | P0 |
| RF-003 | Salto: altura máx. 1.2 m; *coyote time* 0.1 s; *jump buffer* 0.15 s | Un salto justo al borde de una pasarela aún se ejecuta dentro de la ventana de coyote | P0 |
| RF-004 | Caída al vacío definida por *kill volume* del nivel | Respawn en la última Estación de Calibración en < 2 s, sin pérdida adicional de progreso | P0 |
| RF-005 | Cámara orbital dinámica: ratón (yaw/pitch), distancia 4.5 m, altura sobre hombro 1.6 m, colisión con geometría | La cámara nunca atraviesa muros; se acerca suavemente al detectar oclusión | P0 |
| RF-006 | Soporte gamepad (Xbox/PlayStation estándar) con mapeo equivalente al teclado | Todas las acciones jugables son completables solo con gamepad | P1 |
| RF-007 | Interacción contextual `E`: solo el interactuable más cercano (< 2.5 m) y en cono frontal muestra prompt | El prompt identifica al objeto por nombre y acción ("Calibrar", "Operar válvula") | P0 |
| RF-008 | Bloqueo del Diapasón tras chillido de Autómata Vigía: 5 s sin absorber/inyectar/pulso | Durante el bloqueo, los modos del Diapasón responden con feedback de error y no consumen nada | P0 |

## 2. Diapasón Cronométrico y frecuencias (RF-010…RF-019) — detalle en [SPEC 03](03-sistema-frecuencias-diapason.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-010 | **Absorber** (`LMB`): raycast hasta 12 m contra emisores; canalización 0.8 s; captura `(Hz, fase, banda)` en ranura libre | A 13 m de un emisor la absorción no inicia; al moverse fuera de rango a mitad de canalización, esta se cancela sin consumo | P0 |
| RF-011 | 3 ranuras de frecuencia; con las 3 llenas, absorber sobrescribe la ranura seleccionada | La UI refleja siempre el contenido exacto de Hz y color de banda de cada ranura | P0 |
| RF-012 | **Inyectar** (`RMB`): transfiere la ranura activa a un receptor en 12 m; cast 0.3 s | El receptor solo cambia de estado si su banda aceptada coincide; si no, feedback de rechazo y sin consumo | P0 |
| RF-013 | **Invertir Fase** (`Q`): alterna la polaridad de la ranura activa | Inyectar con fase invertida produce el efecto inverso documentado del receptor (subir→bajar, atracción→repulsión) | P0 |
| RF-014 | **Pulso de Resonancia** (`R` mantener 0.6 s): radio 10 m, paraliza autómatas 5 s, disipa niebla densa 8 s, cuesta 25 de Estabilidad | Con Estabilidad < 25 el pulso no se ejecuta y muestra feedback de insuficiencia | P0 |
| RF-015 | Cada banda tiene código visual y sonoro único (ámbar/cian/carmesí-violeta) | Un jugador identifica la banda de una muestra solo por color o solo por sonido | P0 |
| RF-016 | Los receptores declaran su banda aceptada y su efecto en datos (no en código ad-hoc) | Añadir un receptor nuevo requiere solo datos + un handler declarado, sin tocar el Diapasón | P1 |
| RF-017 | Regla especial `0 Hz`: inyectar una muestra con Hz=0 (o media invertida a 0) frena/desvía al Sabueso de Riel | El Sabueso en un tramo tratado con 0 Hz se detiene o se desvía según el estado del tramo | P0 |
| RF-018 | Ranura activa seleccionable con teclas `1/2/3` y rueda del ratón | La ranura activa se indica en HUD con marco destacado | P0 |
| RF-019 | Mejora progresiva: las ranuras 2 y 3 se desbloquean por hitos de campaña (N2 y N5) | Antes del desbloqueo, la ranura aparece bloqueada en HUD con motivo | P1 |

## 3. Visión Esquemática (RF-020…RF-025) — detalle en [SPEC 04](04-vision-esquematica.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-020 | Toggle con `Tab`/`V`, transición de shader de 0.3 s | El modo entra y sale sin cortes de frame perceptibles (> 30 FPS durante la transición) | P0 |
| RF-021 | En modo: geometría sólida → plano arquitectónico blanco/negro con líneas de contorno | Las siluetas de edificios y mecanismos son legibles sin texturas de color | P0 |
| RF-022 | Se revelan: cables bajo suelo, tuberías dentro de muros y conos de visión de Autómatas | Cada capa revelada es seleccionable en opciones (activar/desactivar revelado individual) | P1 |
| RF-023 | Elementos activos de frecuencia se colorean según banda, también en modo normal | Las bandas usan el mismo código cromático en ambos modos | P0 |
| RF-024 | El Pulso de Resonancia disipa niebla densa; en Visión Esquemática la niebla se representa como trama | La zona disipada permite ver la geometría subyacente durante 8 s | P1 |
| RF-025 | El modo no consume Estabilidad ni tiene cooldown | Se puede mantener indefinidamente sin penalización | P0 |

## 4. Estabilidad Armónica y progreso (RF-030…RF-036) — detalle en [SPEC 05](05-estabilidad-progreso.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-030 | Estabilidad 0–100 (interno, sin números en pantalla); feedback: aberración cromática, sombras alargadas, latido acelerado | Un observador externo percibe el estado de salud sin leer HUD numérico | P0 |
| RF-031 | Fuentes de daño con tasas fijas por tabla (vapor, descargas, haces, zonas desincronizadas) | Cada fuente aplica exactamente la tasa documentada ±5% | P0 |
| RF-032 | A 0 de Estabilidad: "Desincronización" → respawn en última Estación, Estabilidad 100 | El respawn conserva el estado de puzles resueltos y enemigos re-posicionados a patrulla inicial | P0 |
| RF-033 | Estación de Calibración (`E`): restaura a 100 y guarda partida (checkpoint) | Tras calibrar y cerrar el navegador, recargar restaura nivel, ranuras y Balanza | P0 |
| RF-034 | Zonas desincronizadas (volúmenes) dañan 5/s dentro; se anulan con Pulso temporalmente | El daño se detiene inmediatamente al salir del volumen | P0 |
| RF-035 | Umbrales 75/50/25 escalan la intensidad del feedback (no hay cambio de mecánica) | La curva de feedback es monótona y reversible al recuperarse | P1 |
| RF-036 | Guardado automático solo en checkpoints (no manual, no autoguardado por tiempo) | No existe pérdida de progreso mayor a "volver a la última estación" | P0 |

## 5. La Balanza de Furiápolis (RF-040…RF-044) — detalle en [SPEC 05 §5](05-estabilidad-progreso.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-040 | Al final de cada nivel (8 en total), la Válvula de Distribución ofrece: Torres (+1 Cristal) o Subsuelo (+1 Hierro) | La decisión muestra sus consecuencias previstas antes de confirmar | P0 |
| RF-041 | La decisión altera parámetros del nivel siguiente según matriz documentada (autómatas, vapor, plataformas) | Los efectos de una decisión son observables y medibles en el nivel siguiente | P0 |
| RF-042 | El cómputo Cristal/Hierro persiste y se muestra en HUD resumido (y en pantalla de final) | Tras 4 decisiones, la UI refleja el marcador correcto | P0 |
| RF-043 | Finales: 4-4 → Mediador; ≥5 Cristal → Torre de Cristal; ≥5 Hierro → Subsuelo de Hierro | Cada combinación límite dispara exactamente el final correspondiente | P0 |
| RF-044 | La decisión es irreversible (no hay undo); se confirma con doble paso | No existe ninguna vía de juego normal para revertir una decisión confirmada | P0 |

## 6. Interactuables y puzles (RF-050…RF-056)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-050 | Emisores (turbina, péndulo, bobina) emiten su frecuencia de forma continua y visible (pulso geométrico + sonido) | La frecuencia emitida es legible en HUD al apuntar | P0 |
| RF-051 | Receptores cambian de estado según `(Hz, fase)` inyectada: velocidad, sentido, nivel de agua, inclinación | Cada receptor define su tabla de estados y se comporta exactamente según ella | P0 |
| RF-052 | Plataformas móviles movidas por frecuencia usan interpolación cinemática (no física caótica) | Una plataforma en movimiento empuja al jugador de forma estable sin túneles de colisión | P0 |
| RF-053 | Puzles de secuencia (Teatro): validar orden de inyecciones antes de que el eco se disipe (timer) | Un orden incorrecto resetea el encadenado con feedback claro, sin daño | P0 |
| RF-054 | Zonas de gravedad alterada (N7, jefe F3): escala de gravedad 0.3×–2× por estado de bobina | La transición de gravedad es suave (< 0.5 s) y el control sigue siendo funcional | P0 |
| RF-055 | Compuertas/puentes levadizos con estados cerrado/abriéndose/abierto y bloqueo por seguridad | Nada de clipping entre compuerta y jugador durante la animación | P0 |
| RF-056 | Reflectores móviles: su rotación sigue una frecuencia inyectada y proyecta sombras reales | Girar un reflector crea corredores de sombra que los Autómatas no penetran con detección | P0 |

## 7. Enemigos (RF-060…RF-066) — detalle en [SPEC 07](07-enemigos.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-060 | Autómata Vigía: patrulla rutas fijas, cono de detección 60°×20 m; al detectar: chillido (bloquea Diapasón 5 s) y alerta a cercanas | La detección requiere línea de visión sin oclusión; las sombras genuinas la rompen | P0 |
| RF-061 | Neutralizar Vigía: cortar visión (sombras/compuertas) o aturdir con Pulso (5 s) | El Vigía aturdido vuelve a patrulla tras recuperarse; nunca persigue fuera de su zona | P1 |
| RF-062 | Sabueso de Riel: circula por rieles electrificados a 8 m/s; frena/desvía con `0 Hz` o fase invertida en el tramo | Un tramo tratado altera el comportamiento del Sabueso de forma persistente hasta revertirse | P0 |
| RF-063 | Torreta Reflectora: barrido con haz que drena 25/s de Estabilidad; se detiene absorbiendo la frecuencia de su motor | La torreta detenida mantiene su ángulo hasta nueva inyección | P0 |
| RF-064 | Enjambre de Chispa: persigue fuentes de alta frecuencia; se disipa vaciando ranuras altas o atrayéndolo a un pararrayos | El Enjambre ignora a Kael si ninguna ranura alta está activa y no hay fuente alta cerca | P0 |
| RF-065 | Los conos de detección son visibles en Visión Esquemática | El volumen exacto de detección coincide con el cono dibujado (±5%) | P0 |
| RF-066 | El daño enemigo solo afecta Estabilidad (sin knockback ni muerte instantánea fuera de caídas) | Ningún enemigo desplaza físicamente al jugador | P0 |

## 8. Jefe MOLOCH-DEL-PLATA (RF-070…RF-074) — detalle en [SPEC 08](08-jefe-final.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-070 | Arena con esfera central + 4 anillos concéntricos giratorios que actúan como pasarelas | Los anillos son transitables y su rotación es sincronizable | P0 |
| RF-071 | Fase 1: capturar 20 Hz de péndulos e inyectar en 4 reguladores del anillo exterior | Con los 4 reguladores frenados se abren los puentes al anillo interior | P0 |
| RF-072 | Fase 2: 3 Autómatas Vigía sobre pasarelas + láseres del núcleo; cobertura por inclinación de plataformas | Los láseres son bloqueables por la geometría inclinada (raycast real) | P0 |
| RF-073 | Fase 3: latidos que invierten gravedad local; absorber la frecuencia caótica del Corazón, invertirla en la Estación central y proyectar de vuelta → Armonía Cero | La secuencia completa (absorber→invertir→proyectar) lleva el estado a 0 Hz de desfase y cierra la fase | P0 |
| RF-074 | Derrota (Estabilidad 0) → respawn en Estación de la arena conservando la fase alcanzada | Al reintentar, el jefe arranca en la fase en la que se falló | P1 |

## 9. Niveles y flujo de campaña (RF-080…RF-089) — detalle en [SPEC 09](09-niveles.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-080 | 8 niveles verticales en orden fijo (N1 abisal → N8 cúpula), cada uno con objetivo, puzles y válvula final | Cada nivel es completable de principio a fin sin bloqueos | P0 |
| RF-081 | N1 integra el tutorial de Absorber/Inyectar de forma diegética (sin paneles de texto largos) | Un jugador nuevo completa N1 sin documentación externa | P0 |
| RF-082 | Cada nivel introduce exactamente una mecánica nueva (ver matriz en SPEC 09) | Ningún puzle requiere una mecánica no presentada aún | P0 |
| RF-083 | Cada nivel tiene ≥ 2 Estaciones de Calibración (inicio + pre-clímax) | Morir en cualquier punto implica rehacer como máximo el segmento actual | P0 |
| RF-084 | Transición entre niveles con pantalla de carga Art Déco y precarga de assets del siguiente | La carga no congela la pestaña (streaming async) | P1 |
| RF-085 | La cota vertical y el nombre del nivel se muestran al entrar (rótulo diegético) | Rótulo visible 4 s, no bloquea jugabilidad | P2 |
| RF-086 | Los 7 hitos arquitectónicos aparecen como exteriores/fondos en los niveles correspondientes | Cada hito es reconocible desde al menos un punto de vista del nivel que lo contiene | P1 |
| RF-087 | El estado de puzles de un nivel se restablece coherentemente tras respawn | Ningún puzle queda en estado híbrido tras muerte/respawn | P0 |
| RF-088 | La progresión de ranuras (2ª en N2, 3ª en N5) se comunica diegéticamente en la Confitería del Molino | El jugador entiende qué desbloqueó y por qué | P1 |
| RF-089 | Tiempo objetivo por nivel: 20–35 min (N1: 25–40 con tutorial) | Playtest promedio dentro del rango | P2 |

## 10. Narrativa y finales (RF-090…RF-093) — detalle en [SPEC 10](10-narrativa-finales.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-090 | Clara habla por tubos acústicos/radio; Vance por pantallas; Varga presencial en N7 | Cada personaje usa solo su canal y su estilo de texto | P0 |
| RF-091 | Beats narrativos por nivel (1–2 por nivel según SPEC 10), subtítulados | Ningún beat bloquea el control más de lo que dura su línea de audio/subtítulo | P1 |
| RF-092 | Los 3 finales con las condiciones exactas de RF-043 y escena final propia | El final mostrado corresponde al cómputo de la Balanza + resolución del jefe | P0 |
| RF-093 | Subtítulos para todo diálogo (activables por defecto en ON) | Todo contenido hablado es accesible en texto | P1 |

## 11. UI / HUD (RF-100…RF-108) — detalle en [SPEC 11](11-ui-hud.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-100 | HUD del Diapasón: 3 ranuras con Hz + color de banda; ranura activa destacada | Legible a 1080p sin mirar al centro de pantalla | P0 |
| RF-101 | Retícula con estados: neutra / emisor apuntado / receptor apuntado / fuera de rango | El estado se percibe sin leer texto | P0 |
| RF-102 | Prompts de interacción contextuales (`E`) con nombre y acción | Aparecen/desaparecen sin parpadeo (histéresis 0.2 s) | P0 |
| RF-103 | Medidor de Estabilidad no numérico (viñeta + patrón de borde) | Gradiente continuo perceptible en cambios de 10 puntos | P0 |
| RF-104 | Pantalla de Balanza: palanca con dos opciones y consecuencias resumidas | Confirmación en dos pasos; muestra cómputo actual | P0 |
| RF-105 | Pausa (`Esc`) con: reanudar, ajustes, volver al menú; el mundo se congela (física incluida) | Ningún sistema sigue simulando en pausa | P0 |
| RF-106 | Ajustes: calidad gráfica, sensibilidad cámara, volúmenes (maestra/ambiente/mecánica/UI), subtítulos ON/OFF, modo daltónico | Cada ajuste persiste en localStorage y aplica sin recargar | P1 |
| RF-107 | Pantalla de carga Art Déco alimentada por `useProgress` (existe en scaffold) | Muestra progreso real, no fake | P1 |
| RF-108 | Pantalla de Desincronización (muerte) con carga temática breve (< 2 s) y respawn automático | Sin botones obligatorios; flujo continuo | P1 |

## 12. Audio procedural (RF-110…RF-115) — detalle en [SPEC 12](12-audio-procedural.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-110 | Cada frecuencia emitida/almacenada suena con su Hz exacto (síntesis en tiempo real) | Se puede resolver un puzle de oído sin ayuda visual | P0 |
| RF-111 | Ambiente por estrato (drones y eventos procedurales: vapor, lluvia, viento) | Cambiar de estrato cambia el paisaje sonoro de forma perceptible | P1 |
| RF-112 | Latido mecánico cuya cadencia escala con la Estabilidad | A Estabilidad 25 el latido es claramente acelerado vs. 100 | P0 |
| RF-113 | Capas de mezcla: Ambiente / Mecánica / UI, con volumen individual en ajustes | Cada volumen afecta solo su capa | P1 |
| RF-114 | Feedback sonoro de acciones del Diapasón (canalización, inyección OK/rechazo, pulso) | Cada acción tiene firma sonora distintiva | P0 |
| RF-115 | Sin archivos de audio grandes: 100% síntesis + muestras mínimas (< 2 MB total) | El build no incluye bancos de audio pesados | P1 |

## 13. Assets y rendimiento (RF-120…RF-124) — detalle en [SPEC 02](02-requisitos-tecnicos.md) y [docs/blender](../blender/README.md)

| ID | Requisito | Criterio de aceptación | Prio |
| --- | --- | --- | --- |
| RF-120 | Todos los assets .glb registrados en `src/assets-pipeline/registry.ts` con id estable | Ningún asset se carga por ruta suelta fuera del registry | P0 |
| RF-121 | Compresión Draco activa en assets pesados (> 200 KB) | Los .glb pesados pasan `npm run assets:verify` con Draco decodificando bien | P0 |
| RF-122 | Presupuestos de polígonos por clase de asset respetados (tabla en SPEC 02) | Cada .glb entregado cumple su presupuesto (chequeo en revisión) | P0 |
| RF-123 | Vegetación urbanística/remaches/vigas repetidas vía `InstancedMesh` (drei `Instances`) | Draw calls de decoración masiva < 50 por nivel | P1 |
| RF-124 | Nodos nombrados en los .glb para anclajes (`useNamedNode`) conforme a docs/blender | Cada asset jugable expone los nodos listados en su prompt de Blender | P0 |
