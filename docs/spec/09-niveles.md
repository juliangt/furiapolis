# SPEC 09 — Diseño de niveles (campaña de 8)

> Estado: v1.0 · Fuente: [GDD §6](../gdd_furiapolis.md) · Cubre RF-080…RF-089. IDs de puzle `PUZ-NN-X`; se usan en guardado y plan.

Reglas transversales: cada nivel introduce **una** mecánica nueva y reusa las anteriores; ≥ 2 Estaciones de Calibración; termina con la Válvula de la Balanza; tiempo objetivo 20–35 min (N1 hasta 40).

---

## Nivel 1 — Las Bóvedas del Subte Profundo (cota −60 m) · Mecánica nueva: Absorber/Inyectar

- **Ambiente:** túneles de ladrillo (KIT-01..03), andenes, trenes detenidos (PROP-N1-01/02), vapor por rejillas. Estrato Abisal: niebla naranja densa, sombras duras.
- **Beats:** ① tutorial diegético de absorción (turbina auxiliar del andén → motor de tracción del vagón) ② manipular 2 vías giratorias (PROP-N1-05) ③ reactivar subestación (PROP-N1-03) ④ funicular de salida (PROP-N1-04).
- **Puzles:** `PUZ-01-A` mover vagón sincronizando motor de tracción (media 40 Hz) · `PUZ-01-B` alinear 2 plataformas giratorias para cruzar el foso de vías · `PUZ-01-C` absorber de turbina e inyectar en subestación (3 nodos en secuencia libre) · `PUZ-01-D` activar funicular (inyección final con cobertura narrativa de Clara).
- **Enemigos:** ninguno activo (1 Sabueso inactivo decorativo como siembra).
- **Estaciones:** st-n1-01 (andén inicial) · st-n1-02 (antes de subestación).
- **Salida:** funicular hacia el puerto → Válvula de Balanza #1.

## Nivel 2 — La Usina del Riachuelo (cota −30 m) · Mecánica nueva: Invertir Fase

- **Ambiente:** catedral industrial de ladrillo (HITO-03 como envolvente interior), calderas monumentales, pasarelas sobre canales de agua oscura, turbina de 20 m.
- **Puzles:** `PUZ-02-A` escalar la sala central alternando pistones ascendentes/descendentes con fase invertida · `PUZ-02-B` equilibrar 4 calderas (inyectar misma media frecuencia con distintas fases según medidor) · `PUZ-02-C` desactivar la válvula maestra antes del estallido (timer 90 s, legible).
- **Enemigos:** ninguno; peligros ambientales (vapor, cañerías rotas).
- **Estaciones:** st-n2-01 (entrada) · st-n2-02 (sala de calderas).
- **Desbloqueo:** ranura 2 del Diapasón (al completar) — recogida diegética en la Confitería (HITO-06).
- **Salida:** Válvula #2.

## Nivel 3 — Los Diques y el Puente Transbordador (cota 0 m) · Mecánica nueva: Sincronización de plataformas móviles

- **Ambiente:** puerto brumoso (estrato Portuario), silos-condensador, grúas pórtico, puente transbordador estilo Nicolás Avellaneda, galpones. Lluvia fina, luces de sodio.
- **Puzles:** `PUZ-03-A` ralentizar el ciclo de la barquilla (media) para cruzar el canal · `PUZ-03-B` alinear 3 grúas para liberar el paso de contenedores · `PUZ-03-C` saltos entre contenedores suspendidos con timing de grúas (con Balanza previa afectando velocidad) · `PUZ-03-D` tratar un tramo de riel con `0 Hz` para frenar al Sabueso y abrir el paso al galpón.
- **Enemigos:** Sabueso de Riel ×2 (tutorial de `0 Hz` + amenaza real).
- **Estaciones:** st-n3-01 (muelle) · st-n3-02 (base del transbordador).
- **Salida:** Válvula #3.

## Nivel 4 — El Palacio de las Aguas y los Tanques (cota +25 m) · Mecánica nueva: Puzles de presión y nivel (agua)

- **Ambiente:** interior palaciego por fuera, laberinto funcional por dentro: tanques de hierro fundido, válvulas gigantes, tuberías de presión, fachada cerámica (HITO-04). Intro de Vigías.
- **Puzles:** `PUZ-04-A` subir/bajar el nivel de agua de una cámara sellada para flotar/bajar plataformas · `PUZ-04-B` redirigir el flujo hidráulico en un cruce de 3 válvulas sin inundar el nivel inferior (condición de fallo: alarma + reset parcial, sin muerte) · `PUZ-04-C` cruzar la sala de columnas evitando 2 Vigías usando compuertas y sombras de vapor.
- **Enemigos:** Vigía ×2 (intro suave), Torreta ×0–1 (según Balanza).
- **Estaciones:** st-n4-01 (atrio) · st-n4-02 (sala de tanques).
- **Salida:** Válvula #4.

## Nivel 5 — Las Galerías de la Avenida Colosal (cota +60 m) · Mecánica nueva: Sigilo y manipulación de sombras

- **Ambiente:** avenida monumental (Av. de Mayo/Diagonal Norte), fachadas Art Déco (KIT-19), cúpulas verdes, galerías con vitrales, reflectores antiaéreos barriendo el cielo. Tranvía aéreo como ruta alternativa.
- **Puzles:** `PUZ-05-A` girar 3 reflectores monumentales para crear corredores de sombra y cruzar la avenida vigilada · `PUZ-05-B` desactivar 2 Torretas absorbiendo su frecuencia de motor en el momento seguro · `PUZ-05-C` ruta del tranvía aéreo: sincronizar el desembarco para entrar a la estación de comunicaciones por arriba.
- **Enemigos:** Vigía ×4, Torreta ×3.
- **Estaciones:** st-n5-01 (boca de calle) · st-n5-02 (antes de la estación).
- **Desbloqueo:** ranura 3 (al completar) — Confitería.
- **Salida:** Válvula #5.

## Nivel 6 — El Teatro Colón Mecánico (cota +95 m) · Mecánica nueva: Resonancia en cadena

- **Ambiente:** auditorio colosal (HITO-07 interior): palcos móviles como plataformas, foso de engranajes acústicos, cajas de resonancia subterráneas.
- **Puzles:** `PUZ-06-A` encadenar 4 resonadores en el orden correcto (el orden se revela en Visión Esquemática por conduits de frecuencia) antes de que el eco se disipe (timer 20 s por cadena) · `PUZ-06-B` operar palcos móviles (3 alturas) para alcanzar el escenario giratorio · `PUZ-06-C` abrir el paso al puente aéreo del Coloso Kavanagh-Moloch (compuerta doble con dos bandas simultáneas: 2 ranuras).
- **Enemigos:** Vigía ×2 sobre palcos, Torreta ×1 (palco presidencial).
- **Estaciones:** st-n6-01 (hall) · st-n6-02 (boca de escenario).
- **Salida:** Válvula #6.

## Nivel 7 — La Torre Barolo-Rotwang (cota +140 → +240 m) · Mecánica nueva: Gravedad alterada

- **Ambiente:** ascenso vertiginoso: escaleras helicoidales, pasarelas de cristal sobre el vacío, bobinas gigantes, gótico-industrial esotérico (HITO-02 como shell).
- **Puzles:** `PUZ-07-A` navegar campos de bobinas que reducen gravedad (0.3×) para saltos largos verticales · `PUZ-07-B` invertir gravedad en un tramo (fase invertida en bobina) para caminar bajo una pasarela · `PUZ-07-C` gestionar Enjambres de Chispa: vaciar ranuras altas o atraerlos a pararrayos · `PUZ-07-D` laboratorio de Varga: desconectar el emisor de pulsos en 3 pasos (secuencia de absorción/inversión con su contratiempo: Varga activa autómatas por pasos).
- **Enemigos:** Vigía ×2, Enjambre ×4.
- **Estaciones:** st-n7-01 (base) · st-n7-02 (laboratorio).
- **Salida:** Válvula #7.

## Nivel 8 — La Cúpula de Babel y el Obelisco Cronométrico (cota +350 m) · Sin mecánica nueva (examen final)

- **Ambiente:** plataforma sobre el mar de nubes, tormenta eléctrica, rascacielos iluminados abajo. Acceso desde el Obelisco (HITO-05) por ascensor ceremonial.
- **Beats:** ascenso ceremonial (corte narrativo con Vance que ofrece por última vez "ordenar" la ciudad) → arena del jefe (SPEC 08) → Armonía Cero → final según Balanza (SPEC 10).
- **Estaciones:** st-n8-01 (entrada arena) · st-n8-02 (central, nodo de F3).
- **Salida:** pantalla de final + créditos (post-release: NG+).

---

## Matriz de mecánicas por nivel (completitud progresiva)

| Mecánica | N1 | N2 | N3 | N4 | N5 | N6 | N7 | N8 |
| --- | -- | -- | -- | -- | -- | -- | -- | -- |
| Absorber/Inyectar | ● | ● | ● | ● | ● | ● | ● | ● |
| Invertir fase | | ● | ● | ● | ● | ● | ● | ● |
| Plataformas móviles | | | ● | ● | ● | ● | | ● |
| Nivel/presión de agua | | | | ● | | | | |
| Sigilo y sombras | | | | ○ | ● | ● | | |
| Resonancia en cadena | | | | | | ● | | ● |
| Gravedad alterada | | | | | | | ● | ● |
| `0 Hz` / Sabueso | | | ● | ● | | | | |

● mecánica activa · ○ introducción suave

## Convención de construcción de niveles

1. Graybox con kit + placas (cotas y puzzles verificados) → 2. Insertar props hero y hitos → 3. Art pass (ambient por estrato, niebla, luces, instancing de decoración) → 4. Pase de rendimiento.
2. Cada nivel declara en `levels.config.ts`: ambiente, lista de assets, spawns, interactuables, puzles y estaciones con sus IDs.
