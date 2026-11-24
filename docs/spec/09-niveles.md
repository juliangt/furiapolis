# SPEC 09 — Diseño de niveles (campaña de 8)

> Estado: v1.1 · Fecha: 2026-11-23 · **Implementación:** N1 y N2 jugables en graybox (E07/E10); N3 jugable en graybox (E11: layout exterior, barquilla, puzles PUZ-03-A..D, Sabueso de Riel tratable, riel electrificado, lluvia y Válvula #3; art pass pendiente); N4 jugable en graybox (E12: layout interior + regla del agua/vadeo + puzles PUZ-04-A..C montados; falta guarnición completa, props y Válvula #4); N5–N8 pendientes · Fuente: [GDD §6](../gdd_furiapolis.md) · Cubre RF-080…RF-089. IDs de puzle `PUZ-NN-X`; se usan en guardado y plan.
>
> v1.1 describe N1 tal como se construyó, añade a cada nivel sus dependencias de física y sistemas, corrige la matriz de mecánicas y fija las reglas de construcción que se derivan del movimiento del jugador.

Reglas transversales: cada nivel introduce **una** mecánica nueva con su puzle-escuela y admite introducciones suaves de mecánicas que se consolidan después; ≥ 2 Estaciones de Calibración; termina con la Válvula de la Balanza; tiempo objetivo 20–35 min (N1 hasta 40).

---

## 0. Estado y dependencias

| Nivel | Estado a E07 | Sistemas que necesita antes de construirse | Etapa |
| --- | --- | --- | --- |
| N1 Subte profundo | graybox jugable en desarrollo; sin art, colisión de kit, personaje ni Válvula | — | E07 → E07b–E08 |
| N2 Usina | jugable en graybox (E10; pendiente: art pass/HITO-03, confirmación 60 FPS en hardware real) | transportador vertical, peligros con ciclo, sistema de narrativa | E07c, E09b → E10 |
| N3 Diques | graybox completo jugable (E11: barquilla, grúas, saltos de timing, Sabueso con 0 Hz/aguja, riel electrificado, lluvia, Válvula #3; pendiente: art pass) | transportador genérico (E07c ✓), regla `0 Hz`, descarte de muestra, formas de peligro | E07c → E11 |
| N4 Palacio de las Aguas | pendiente | Vigía, transportador vertical (flotación) | E09 → E12 |
| N5 Avenida Colosal | pendiente | Torreta, reflectores con sombras, Vigía | E13 |
| N6 Teatro | pendiente | arrastre angular, cadena de resonancia | E07c → E14 |
| N7 Barolo-Rotwang | pendiente | zonas de gravedad, Enjambre, descarte de muestra, Varga | E15 |
| N8 Babel | pendiente | jefe, finales | E16, E17 |

---

## Nivel 1 — Las Bóvedas del Subte Profundo (cota −60 m) · Mecánica nueva: Absorber/Inyectar

Recorrido lineal de oeste a este (x de −37 a 76), sin cambios de cota en la ruta crítica (suelo a y = 0.1). Seis tramos: ① Andén · ② Túnel 1 · ③ Sala de vías con un foso de 7 m · ④ Túnel 2 · ⑤ Subestación · ⑥ Andén del funicular.

- **Ambiente:** túneles de ladrillo (KIT-01…03), andén, placas de suelo; estrato Abisal: niebla naranja densa (`FogExp2` `#c2571e`, densidad 0.055), acentos cálidos. Iluminación por estrato en el manifiesto (E08): clave cálida única con sombra + contraluz frío + focos sin sombra; decoración instanciada (remaches, vigas, farolas emisivas, velas de luz) en 5 draw calls (RF-123); el Pulso disipa la niebla (RF-024).
- **Puzles (tal como están construidos):**
  - `PUZ-01-A` — Absorber 40 Hz (media) de la turbina del andén (`em.n1.turbina`) e inyectar en el motor de tracción (`rx.n1.motor`): el vagón que cierra la boca del túnel sale a una vía muerta, fuera de la línea de paso. Enseña absorber, inyectar y el rechazo por banda (junto a la turbina hay un emisor de banda baja).
  - `PUZ-01-B` — Dos plataformas transportadoras cruzan el foso con ciclos espejo (4 m de recorrido a 1.15 m/s, 1.1 s de espera en cada extremo). La receptora oeste (`rx.n1.rot-oeste`) responde a fase normal; la este (`rx.n1.rot-este`) tiene la tabla invertida y exige `Q`. Sin resolver, quedan a 7.5 m (infranqueable); sincronizadas, se encuentran frente a frente. **Introduce Invertir Fase** (D-10) y el viaje en plataforma.
  - `PUZ-01-C` — Tres receptores (baja, media, alta) en orden libre (`rx.n1.sub-1…3`), con un panel de emisores autocontenido en la sala (`em.n1.sub-baja`, `em.n1.sub-media`, `em.n1.vapor`). Cada inyección fija un latch y enciende una lámpara de la columna indicadora; las tres abren la compuerta de salida.
  - `PUZ-01-D` — Inyección final de 40 Hz en `rx.n1.funicular`: la puerta del vagón se abre, Kael sube, sale a los 0.8 s y un viaje cinemático de ~11 s emite `level:completed`.
- **Peligros:** dos chorros de vapor y una zona desincronizada, los tres en la subestación (tramo ⑤). Los tramos ①–④ no tienen peligro: son el tutorial.
- **Enemigos:** ninguno. La «siembra del Sabueso» es hoy solo vestuario (engranajes y válvula en el andén).
- **Estaciones:** `st-n1-01` (andén inicial) · `st-n1-02` (entrada de la subestación).
- **Carteles:** cinco — la placa de cota, un cartel de dirección («FUNICULAR → PUERTO») y tres pistas de puzle. Todo su texto está escrito en los datos y una pista contiene la tecla `[Q]`: pendiente de migrar al catálogo y a glifos (RF-109, E07e).
- **Salida:** funicular → Válvula de Balanza #1 (E08).
- **Saldo de N1 antes del hito M1:** colisión de las piezas del kit (RF-131), playtest externo (RF-081), Kael riggeado (RF-009), narrativa de N1 (beats de Clara y Vance, E09b), art pass (E08). El prop `prop.n1.turntable` (vía giratoria) no se usa en el graybox: E08 decide si viste las plataformas del foso o sale del alcance de N1.

## Nivel 2 — La Usina del Riachuelo (cota −30 m) · Mecánica nueva: Invertir Fase

> **Implementación (E10 parte 1):** layout graybox jugable en `scene/levels/level-02/`. Sala de calderas vertical (x 200..236, z −12..12) con foso central de canales (kill volume `kv.n2.canal` + catcher global) y ruta en espiral de 4 tramos KIT-18 (peldaños 0.25 m) hacia la plataforma central a y 6.1 (`st-n2-02`). HITO-03 pendiente — el interior es kit + tarjeta de siluetas documentada. Acceso dev: `?level=level-02`.
> **Implementación (E10 parte 2) — PUZ-02-A:** escalada directa por el oeste del foso: dos pistones verticales (`KinematicCarrier` eje y, `PistonClimb.tsx` + `LEVEL_02_PISTONS`) en z 0 — pistón 1 (x 211.6, deck 1.0 ↔ 3.55) y pistón 2 (x 214, 3.55 ↔ 6.1, flush con la cimera). Montan aparcados; `rx.n2.pistones` (media, tabla `direction: 1`, junto a `em.n2.pistones` en la banda oeste) decide: fase normal → sube el 1; fase invertida (RF-013 niega la dirección) → suben ambos y `PUZ-02-A` se marca resuelto. Solo la fase invertida alcanza la cima; los errores de fase se autocorrigen (el receptor se libera tras cada inyección). Ritmo legible y audible: ciclo con dwell de 1.6 s + tick mecánico en cada extremo y embrague al abrir compuerta (ToneSpec, SPEC 12). RF-087: caída sin resolver → remount en reposo + receptor limpio; resuelto → persiste y restaura compuertas abiertas.
> **Implementación (E10 parte 3) — PUZ-02-B:** estabilización de presión en 4 calderas (`BoilerPressure.tsx` + `LEVEL_02_BOILERS`, modelo puro en `core/systems/pressure.ts` + tests). Cada caldera tiene un receptor media (`rx.n2.caldera-1..4`, tabla `direction: 1`) y un medidor MECÁNICO en escena (aguja con barrido ±2.1 rad ↔ presión, arco pintado de la franja estable 0.45..0.65, lámpara de estabilización, y respiro de vapor sobre la banda al sobrepresión — nunca HUD). Inyección NORMAL sube +0.2; INVERTIDA (RF-013) baja −0.2; fuga pasiva hacia ambiente de 0.004 u/s → ajustar la última drena la primera: se resuelve solo con las 4 en franja SIMULTÁNEAMENTE (latch inmediato, sin hold timer — la fuga hace «algún día» imposible). Presiones iniciales 0.2 / 0.8 / 0.35 / 0.0 → mezclas de fase distintas por caldera (2·normal, 1·invertida, 1·normal, 3·normal; presión fijada en 0.55 al resolver). Los receptores flotan SOBRE cada medidor, uno por tramo de la espiral (suelo SE → A 1.6 → B 3.1 → D 6.1), fuera de rango de inyección desde cualquier otro tramo — la espiral ES la ruta del puzle (decisión de gating: el acceso a la cima no se re-gatea, ya lo hace PUZ-02-A; PUZ-02-C consumirá el latch de PUZ-02-B como compuerta de la válvula maestra). Repetidor `em.n2.calderas` (media 40 Hz) en el tramo B (regla §12.7). Cartel `level-02.sign.presion` con glifo de Invertir junto a caldera-1. RF-087: caída sin resolver → presiones a valores iniciales + receptores limpios; resuelto → medidores fijados en franja al recargar.
> **Implementación (E10 parte 4) — PUZ-02-C:** válvula maestra con ciclo de 90 s (`MasterValve.tsx` + `LEVEL_02_VALVE`, modelo puro en `core/systems/timer.ts` + runtime en `masterValveRuntime.ts`, ambos con tests). Gating: el latch de PUZ-02-B ARMA la válvula (decisión de la parte 3); sin armar, la placa es inerte y `rx.n2.valvula` está busy-bloqueada (rechazo §7 case 2 — no se puede resolver «antes de empezar»). Engagement JUSTO: una placa-trigger (`tv.n2.valvula`, banda oeste x 207.5, al pie del panel `em.n2.pistones` — muestra fresca de media 40 Hz a un absorb) arranca el ciclo al pisarla; nada corre antes. Carrera: subir a la cima (pistones o espiral) e inyectar media en `rx.n2.valvula` (flota sobre la válvula, borde norte de la cimera) antes del estallido. TIMER LEGIBLE EN ESCENA, nunca HUD: volante regulador sobre la cara sur del cuerpo que se FRENA proporcional al tiempo restante (winding-down) + lámpara de alarma que parpadea más rápido al agotarse (1.5→5 Hz); legible desde la subida, el anillo D y la cimera. ÉXITO: inyección durante un ciclo activo → latch `PUZ-02-C` (volante parado, lámpara en color de banda); persiste (RF-087) y al recargar la válvula remonta desarmada; el desarme EMITE `level:completed` (salida del nivel, E10 parte 5). FALLO LEGIBLE Y RECUPERABLE: expiración → acorde de alarma + reset a checkpoint por el MISMO canal `player:fell` de los kill volumes (la comprobación de expiración está FUERA del guard de tick: una expiración latched entre frames también dispara); la placa se re-arma y el estado del ciclo NUNCA persiste (recarga o muerte → idle, nunca un medio-ciclo). Balanza: `timer-window` escala la duración en el momento del engagement (cristal ×0.9 = 81 s; verificado en navegador con decisión 1 = cristal). Verificado en navegador (`?level=level-02` + puentes dev `__devSolvePuzzle`/`__devStartValveCycle`/`__devExpireValveCycle`): gate armado por latch persistido, placa arranca ciclo (90 s neutro), drena con el reloj de juego (RF-137, pausa lo congela), inyección desarma y latch persiste tras recargar (el medio-ciclo NO), expiración natural y forzada → alarma + reset + reintentable; consola limpia. Validador RF-139 en verde con `PUZ-02-C` + `rx.n2.valvula` en el manifiesto.
> **Implementación (E10 parte 5) — peligros, Válvula #2 e interludio de ranura 2:** 6 chorros de vapor intermitentes (`LEVEL_02_DAMAGE_VOLUMES` → `DamageVolume` `steam-jet`, 20/s de `harmony.config`, SPEC 05 §1.1) sobre la RUTA — lane sur, anillos A/B/C/D y puente, sin tocar actores de puzle — con ciclos on/off escalonados por `phaseS` (RF-133, periodos 3–4 s, ON 1.2–2 s; la ruta se lee como una ola; RF-137: el ciclo se congela en pausa). Válvula #2 (`LEVEL_02_BALANCE_VALVE`, consola `game.balance-valve` en la mitad sur de la cimera, frente al norte): arma por latch `PUZ-02-C` (y por `level:completed` del desarme), abre el MISMO overlay de 2 pasos de E08 y registra `balance[2]` (decisionIndex 1); la confirmación persiste el checkpoint en `st-n2-01` (entrada de N2 — último nivel del manifiesto, el panel de fin de demo espera la decisión igual que en N1). Interludio de ranura 2: la entrada REAL del registro `core/systems/interlude.ts` (`story.interlude.confiteria.n2`, `atDecision: 2`, `unlockedSlots: 2`) sustituye a la demo de N1 (eliminada — N1 ya no otorga ranuras; conciliación en el plan de E10); la confirmación de la Válvula #2 dispara la Confitería del Molino Aéreo (cámara scripted + línea de Clara) y otorga/persiste la ranura 2 en el acto (`slotsUnlocked: 2`, semántica absoluta — un save de la era demo nunca regresa). Cartel `level-02.sign.molino` sobre la válvula nombra el destino. Verificado en navegador (`?level=level-02` + botón dev de interludio del DebugPanel): chorros dañan solo en ON, checkpoints capturan/restauran, decisión 2 grabada + ranura 2 usable y persistida tras recargar; consola limpia. Validador RF-139 en verde con los 6 chorros + ciclo sano.
> **Implementación (E10 partes 6–7) — beat narrativo y assets hero:** `beat.n2.clara-calderas` (SPEC 10 §3, único/RF-094): Clara advierte la presión («la Usina respira mal», urgencia del timer) al cruzar `zone.n2.calderas` (carril sur junto a caldera-1, spawn excluido); canal `clara-tube`, 3 líneas `story.n2.clara.presion.*`; wiring idéntico a N1 + tests (`level-02.story.test.ts`). Assets hero (E10 parte 7): batería monumental `prop.n2.boiler` ×3 (Ø6×9 m) hundida en el muro norte + `prop.n2.turbine` (Ø20 m, proxy sólido solo sobre sus 2 pilares) — REEMPLAZAN la tarjeta de siluetas del placeholder de HITO-03; `prop.n2.piston` monta DENTRO de cada carrier de PUZ-02-A (desviación de envelope: deck 2×2×0.5, origen centro de deck, collider del carrier único); `prop.n2.master-valve` es el cuerpo de la válvula (el gobernador animado del timer sigue procedural); `game.lift-platform` registrado sin consumidor (N8). Verificado en navegador: beat dispara y latched en el save, raycasts de decks/pilares exactos, consola limpia; `assets:verify` 42 assets / 0 errores (ver comentarios de #11).

- **Ambiente:** catedral industrial de ladrillo (HITO-03 como envolvente interior), calderas monumentales, pasarelas sobre canales de agua oscura, turbina de 20 m. Estrato Abisal.
- **Puzles:** `PUZ-02-A` escalar la sala central alternando pistones ascendentes y descendentes con fase invertida · `PUZ-02-B` equilibrar 4 calderas (inyectar la misma frecuencia media con distintas fases según el medidor) · `PUZ-02-C` desactivar la válvula maestra antes del estallido (timer de 90 s, legible en escena).
- **Física:** es el primer nivel con desnivel. Los pistones son transportadores verticales con ciclo (RF-134); los cambios de altura usan escalones de ≤ 0.35 m (KIT-18) o plataformas. Los canales no son accesibles: caer a uno es caída al vacío. El vapor es **intermitente** (ciclos on/off, RF-133).
- **Enemigos:** ninguno; peligros ambientales (vapor, cañerías rotas).
- **Estaciones:** `st-n2-01` (entrada) · `st-n2-02` (sala de calderas).
- **Narrativa:** Clara advierte la presión de las calderas ([SPEC 10](10-narrativa-finales.md)).
- **Interludio de fin de nivel:** tras la Válvula #2 se entrega la **ranura 2** en la Confitería del Molino Aéreo (D-11).
- **Salida:** Válvula #2.

## Nivel 3 — Los Diques y el Puente Transbordador (cota 0 m) · Mecánicas nuevas: sincronización de plataformas y `0 Hz`

- **Ambiente:** primer exterior. Puerto brumoso (estrato Portuario): silos-condensador, grúas pórtico, puente transbordador estilo Nicolás Avellaneda, galpones. Lluvia fina, luces de sodio.
- **Puzles:** `PUZ-03-A` ralentizar el ciclo de la barquilla (media) para cruzar el canal · `PUZ-03-B` alinear 3 grúas para liberar el paso de contenedores · `PUZ-03-C` saltos entre contenedores suspendidos con el ritmo de las grúas · `PUZ-03-D` frenar al Sabueso con `0 Hz` en un tramo de freno y desviarlo con fase invertida en la aguja, para abrir el paso al galpón.
- **Física:** barquilla y contenedores son transportadores (lineal y orbital). Las ventanas de salto son ≥ 0.25 s y los huecos ≤ 3.5 m. El río bajo el nivel es un *kill volume* anular. Los rieles electrificados dañan por contacto. E11/#12 parte 1: la capa reutilizable existe — `MovingPlatform` (`scene/MovingPlatform.tsx`, modos lineal/rotor/anillo sobre `KinematicCarrier`, ralentización gobernada por el efecto del receptor) verificada en `?scene=platforms`. E11/#12 parte 2: la BARQUILLA está montada en el nivel (`scene/levels/level-03/`, shuttle lineal Z x 0, muelle A z 26 ↔ isla z 10, cubierta 5×5 flush con ambos bordes, dwell 3 s, velocidad 1.8 m/s; hueco de agua 16 m no saltable, `kv.n3.rio-*` anular + `kv.n3.global`), gobernada por `rx.n3.barquilla` a 25 % con hold interino de 5 s hasta que PUZ-03-A traiga el latch real. Prueba de bordes en navegador headless: embarque centrado y de canto (borde de cubierta z 21.2), arranque en movimiento, arrastre exacto (Δ jugador = Δ cubierta), caída al río → `player:fell` + respawn a checkpoint, consola limpia. Grúas y contenedores montan en las tareas siguientes. E11/#12 parte 5 — PUZ-03-A montado: `scene/levels/level-03/GondolaPuzzle.tsx` sustituye al hold interino — una inyección MEDIA aceptada en `rx.n3.barquilla` resuelve el puzle (`markPuzzleSolved`, evento `puzzle:solved`), el efecto QUEDA aplicado (barquilla al 25 % permanente, receptor pinned busy = anillo encendido fijo) y una partida con el puzle resuelto restaura el latch al montar (RF-087); sin resolver rige el hold interino de 5 s (reintento). `PUZ-03-A` añadido a `puzzleIds` del manifest. E11/#12 parte 6 — PUZ-03-B montado: 3 grúas rotor (`LEVEL_03_CRANES`, una banda por grúa baja/media/alta = gestión de ranuras) en la franja norte de muelle B; inyección congela el rotor (ω×0) y congelada dentro de ±0.2 rad del ángulo objetivo la grúa LATCH (`PUZ-03-B.grua-i`, RF-087) y su contenedor sale deslizado al norte sobre el río; 3 latched = solved. Regla pura en `core/systems/craneAlignment.ts`; alineación legible (marker del disco + placa fija del objetivo); reset en muerte solo para grúas sin latch. E11/#12 parte 7 — PUZ-03-C montado: carril de saltos con *timing* sobre el río norte (`LEVEL_03_HOPS` + `TimingHops.tsx`): el contenedor 2 liberado es el despegue (z −14) y dos lanzaderas lineales (cruise 1.4, dwell 0.6 s, extremos z −18.2↔−20.8 y −23.7↔−25.9) llegan al muelle norte (barandilla abierta en x −2..2). Regla pura `core/systems/timingJumps.ts` con tests que PRUEBAN la familia de justicia sobre los números enviados: huecos legales ≤ 3.5 m, extremo lejano > 3.5 m (ventana periódica), ventana ≥ 0.25 s incluso a la velocidad relativa peor (2×cruise) en las tres decisiones de Balanza — el cruise consume `platform-cycle` vía `useBalanceScaledParams(3).carrierSpeed` (la matriz modifica la velocidad, SPEC 05 §4.2). Compuerta: las lanzaderas corren solo con PUZ-03-B resuelto (latch real del registro, RF-087); ritmo audible (tick mecánico por extremo) + franja dorada; solve por placa `tv.n3.salto` en la ventana de aterrizaje (puzle de travesía, sin receptor — el fixture del validador lleva sus carriers + `gaps.n3.salto` y documenta la excepción §12.1); puente dev compartido `__devSolvePuzzle(id)` en `LevelToolBridge`. E11/#12 parte 8 — PUZ-03-D + Sabueso montados: vía principal del muelle norte (z −34, riel graybox + topes), GALPÓN graybox al oeste (destino), Sabueso patrullando en vaivén 8 m/s (`LEVEL_03_HOUND`, entidad `RailHound`, SPEC 07 §2); tratables: `em.n3.nulo` (0 Hz) + tramo de freno `rx.n3.freno` (x −14..−10, armar → el vaivén lo pisa → brake + stall 12 s + reanudación a 2 m/s) y aguja `rx.n3.aguja` (media, fase invertida → vía muerta z −34→−44, PERSISTENTE = solve RF-087; fase normal restaura la ruta); contacto = descarga 30/1 s vía `DamageVolumeCoordinator` (montado en el nivel). E11/#12 parte 9 — riel electrificado: franjas `electric-discharge` (30/1 s, fuente E05) sobre la vía principal y la vía muerta (`ElectrifiedRail.tsx`, 2.4 m — salto deliberado); LA CARGA SIGUE AL SABUESO (principal viva → la diversión la apaga y electrifica el spur; crujido emisivo en el lado vivo). Verificado en navegador: descarga exacta de 30 al pisar la franja viva. E11/#12 parte 10 — ambiente y cierre: lluvia fina instanciada (`scene/PortRain.tsx`, 1 draw, 420 trazos TOPE en `PORT_RAIN_CONFIG`, caja seguidora con reciclaje, RF-137) sobre la niebla/sodio de la parte 2; Válvula #3 (`LEVEL_03_BALANCE_VALVE`, puerta del galpón) arma por el latch PUZ-03-D y registra la decisión 3 con el MISMO overlay de 2 pasos; estaciones st-n3-01/02 coherentes; fixture del validador cierra sobre los datos completos del nivel (puzles, carriers, trigger, gaps).
- **Enemigos:** Sabueso de Riel ×2 (tutorial de `0 Hz` + amenaza real), con un emisor nulificador junto a la vía.
- **Estaciones:** `st-n3-01` (muelle) · `st-n3-02` (base del transbordador).
- **Salida:** Válvula #3.

## Nivel 4 — El Palacio de las Aguas y los Tanques (cota +25 m) · Mecánica nueva: presión y nivel de agua

- **Ambiente:** interior laberíntico de hierro fundido, columnas ornamentales y depósitos a presión (HITO-04). Estrato Portuario.
- **Puzles:** `PUZ-04-A` subir y bajar el nivel de una cámara sellada para flotar o descubrir una plataforma **(E12/#13 parte 4 — montado:** una cámara (`chamber.n4.puzle`, −2.9..2.5 m) + un receptor de bombeo interior (`rx.n4.bomba`: media llena, invertida vacía, hold 16 s, reutilizable — sin latch sobre el receptor). Dos soluciones EN SERIE con latch RF-087: subir flotando (`PUZ-04-A.subida`, passarela + escalera) y drenar para revelar el paso inferior (`tv.n4.paso`, gated por la subida). Marcas de agua diegéticas en ambos niveles; fixture del validador cierra sobre el nivel) · `PUZ-04-B` redirigir el flujo en un cruce de 3 válvulas sin inundar el nivel inferior **(E12/#13 parte 5 — montado:** franja sur de la sala de tanques: 3 estaciones `rx.n4.valvula.1..3` en orden 1→3 oeste→este; la placa `tv.n4.cruce` arranca la carrera — nada corre antes. Regla PURA `core/systems/valveSequence.ts` + tests: 30 s GENEROSOS por paso en reloj de juego; estación equivocada o tardía → lámpara de alarma + acorde disonante + RESET PARCIAL configurable (`keepStepsOnFailure: 1`) con limpieza de efectos pendientes — SIN muerte (sin daño, sin `player:fell`); el solve latches RF-087 y el progreso de la secuencia nunca persiste. Puentes dev `__n4Valve*`) · `PUZ-04-C` cruzar la sala de columnas evitando 2 Vigías con compuertas y cortinas de vapor (ambos cortan la línea de visión) **(E12/#13 parte 6 — montado:** 2 Vigías INTRO con tuning EN DATOS: `WatcherRouteDef.patrolSpeedMps: 0.6` (mitad del global, validado) en las carriles norte/sur; DOS columnas de vapor en el corredor (`rx.n4.vapor.1/2`): inyectar media suelta el penacho 10 s y su cuerpo sensor se REGISTRA como oclusor dinámico solo mientras está activo (el jugador lo atraviesa; los rayos se cortan — verificado con telemetría); compuertas estáticas en ambas puertas cortan las diagonales; «relojes» de piso cuyo puntero sigue el yaw VIVO del Vigía (registro `watcherCones`, RF-065) con anillo ámbar/rojo por fase FSM; solve de travesía por trigger este `tv.n4.cruza` (sin receptor, convención PUZ-03-C) con latch RF-087 persistente. `LEVEL_04_FOCI` ilumina la sala como pool (la sombra llega en N5))
- **Regla del agua:** el agua es una herramienta, **nunca daña**. Kael no nada: los depósitos profundos no son accesibles (rejas y barandillas con colisión) y el nivel del agua mueve plataformas flotantes (transportadores verticales). Una lámina de ≤ 0.5 m es vadeable: velocidad al 60 %, salto permitido, sin daño. **Implementación (E12/#13 parte 1):** sistema de cámara sellada reutilizable (`scene/WaterChamber.tsx` + matemática pura `core/systems/waterLevel.ts`) — nivel animado por el receptor de bombeo (fase +1 llena, fase −1 vacía), plano translúcido sin simulación, boyas cinemáticas con el contrato de transporte SPEC 13 §5; sin túneles (nivel rate-limitado, delta exacto al jugador). Sala dev `?scene=water`. **Implementación (E12/#13 parte 2 — «Regla del agua»):** registro vivo de láminas vadeables `core/systems/wadeRegistry.ts` (cada `WaterChamber` registra huella + superficie al montar); el Player sondea por frame (`probeWadeDepth`/`wadeSpeedScale` en `core/systems/waterLevel.ts`, tests) y aplica 60 % de velocidad con los pies sumergidos — salto permitido, sin daño — y expone `playerRuntime.wading`. Los depósitos profundos siguen siendo responsabilidad de la geometría del nivel (rejas/barandillas con colisión). **Layout (E12/#13 parte 3):** módulo `level-04` en graybox — enfilada oeste→este (atrio → galerías de columnas → sala de tanques, x 0..48 / z −16..16, top 0.1), dos dinteles ≥ 4 m, estaciones st-n4-01/02, kill volume SOLO global (el agua nunca daña), HITO-04 pendiente como placeholder documentado; sitio reservado de PUZ-04-A (x 36..44, z −6..2). Sin puzles en el manifest aún (convención cáscara N2 parte 1); boot por `?level=level-04` verificado.
- **Enemigos:** Vigía ×2 (intro suave), Sabueso ×1 (riel interior, consolida `0 Hz`) **(E12/#13 parte 7 — montado:** riel de servicio en la pared sur de la sala de tanques (z 15.3, x 32..47), vaivén 8 m/s SIN aguja — `divertedWaypoints`/`switchReceiverId` ahora opcionales en `RailHoundDef`; freno x 33.5..37 armable con 0 Hz desde `em.n4.nulo` → `rx.n4.freno` (12 s de parada + 2 m/s). `Level04` monta por fin `DamageVolumeCoordinator`: el drenaje del cono de los Vigías N4 ya aplica de verdad), Torreta 0–1 según la Balanza **(E12/#13 parte 8 — guarnición montada:** `Garrison04` consume la decisión 3 — Vigías 1 (cristal, floor ×0.75) / 2 (neutro; hierro ×1.25 ceil acotado al máximo definido §5); Torreta = SOPORTE de datos (`LEVEL_04_TURRET_MOUNTS`, pedestal + placeholder inerte SIN comportamiento): 1 mount solo con hierro. Regla pura `core/systems/garrison.ts` con tests; el Sabueso no se rige por la Balanza).
- **Estaciones:** `st-n4-01` (atrio) · `st-n4-02` (sala de tanques).
- **Salida:** Válvula #4.

## Nivel 5 — Las Galerías de la Avenida Colosal (cota +60 m) · Mecánica nueva: sigilo y manipulación de sombras

- **Ambiente:** avenida monumental (Av. de Mayo, Diagonal Norte), fachadas Art Déco (KIT-19), cúpulas verdes (KIT-07), galerías con vitrales, reflectores antiaéreos. El Obelisco (HITO-05) cierra la perspectiva. Tranvía aéreo como ruta alternativa. Estrato Cívico.
- **Puzles:** `PUZ-05-A` girar 3 reflectores monumentales para crear corredores de sombra · `PUZ-05-B` absorber el motor de 2 Torretas en el momento seguro · `PUZ-05-C` sincronizar el desembarco del tranvía aéreo para entrar a la estación de comunicaciones por arriba.
- **Física y sigilo:** Kael solo es visible para los Vigías donde hay luz ([SPEC 07 §0.1](07-enemigos.md)): cada reflector es un rotor gobernado por frecuencia que ilumina de verdad, y su sombra es la herramienta del nivel. Solo proyectan sombras los reflectores a menos de 40 m de la cámara. El tranvía es un transporte de viaje (como el funicular de N1).
- **Enemigos:** Vigía ×4, Torreta ×3 (antes de la Balanza).
- **Estaciones:** `st-n5-01` (boca de calle) · `st-n5-02` (antes de la estación).
- **Interludio de fin de nivel:** **ranura 3** en la Confitería.
- **Salida:** Válvula #5.

## Nivel 6 — El Teatro Colón Mecánico (cota +95 m) · Mecánica nueva: resonancia en cadena

- **Ambiente:** auditorio colosal (HITO-07 interior): palcos móviles como plataformas, foso de engranajes acústicos, cajas de resonancia. Estrato Cívico.
- **Puzles:** `PUZ-06-A` encadenar 4 resonadores en el orden correcto antes de que el eco se disipe (20 s por cadena; el orden se lee en Visión Esquemática) · `PUZ-06-B` operar 3 palcos móviles para alcanzar el escenario giratorio · `PUZ-06-C` abrir el paso al puente aéreo del Coloso con una compuerta doble de dos bandas (dos ranuras).
- **Física:** los palcos son transportadores verticales con ciclos desfasados; el escenario giratorio necesita **arrastre angular** (RF-134). La lógica de la cadena vive en `core`.
- **Enemigos:** Vigía ×2, Torreta ×1.
- **Estaciones:** `st-n6-01` (hall) · `st-n6-02` (boca de escenario).
- **Salida:** Válvula #6.

## Nivel 7 — La Torre Barolo-Rotwang (cota +140 → +240 m) · Mecánica nueva: gravedad alterada

- **Ambiente:** ascenso de 100 m por escaleras helicoidales, pasarelas de cristal sobre el vacío y bobinas gigantes, dentro de HITO-02. Estrato Celeste.
- **Puzles:** `PUZ-07-A` saltos largos en campos de bobinas con gravedad 0.3× · `PUZ-07-B` un tramo de gravedad invertida para caminar bajo una pasarela · `PUZ-07-C` gestionar los Enjambres de Chispa (descartar ranuras altas o atraerlos a pararrayos) · `PUZ-07-D` desconectar el emisor de pulsos del laboratorio de Varga en 3 pasos, con un Vigía activado en cada uno.
- **Física:** las zonas de gravedad escalan la gravedad del jugador (0.3×–2×) con transición ≤ 0.5 s. Toda caída acaba en *kill volume*; las estaciones se colocan para que caer cueste ≤ 60 s.
- **Enemigos:** Vigía ×2, Enjambre ×4. Varga está presente como NPC riggeado (`char.varga`), sin combate.
- **Estaciones:** `st-n7-01` (base) · `st-n7-02` (laboratorio).
- **Salida:** Válvula #7.

## Nivel 8 — La Cúpula de Babel y el Obelisco Cronométrico (cota +350 m) · Sin mecánica nueva (examen final)

- **Ambiente:** acceso ceremonial desde el Obelisco (HITO-05) por ascensor con vista de la ciudad; plataforma circular sobre el mar de nubes bajo tormenta (HITO-08). Estrato Celeste.
- **Beats:** último ofrecimiento de Vance → arena del jefe ([SPEC 08](08-jefe-final.md)) → Armonía Cero → final según la Balanza ([SPEC 10](10-narrativa-finales.md)).
- **Física:** el ascensor es un transporte de viaje con cámara cedida; la arena, la de SPEC 08 §6.
- **Estaciones:** `st-n8-01` (entrada de la arena) · `st-n8-02` (central, nodo de F3).
- **Salida:** pantalla de final y créditos (NG+: post-release).

---

## Hitos arquitectónicos y su nivel (RF-086)

| Hito | Asset | Dónde aparece |
| --- | --- | --- |
| Coloso Kavanagh-Moloch | `landmark.kavanagh-moloch` | Fondo de N5 y N6; destino del puente aéreo que abre N6 |
| Torre Barolo-Rotwang | `landmark.barolo-rotwang` | Cáscara de N7 |
| Usina del Riachuelo | `landmark.usina` | Cáscara de N2 |
| Palacio de las Aguas | `landmark.palacio-aguas` | N4 |
| Obelisco Cronométrico | `landmark.obelisco` | Fondo de N5; acceso de N8 |
| Confitería del Molino Aéreo | `landmark.molino-aereo` | Interludios de mejora de ranura (fin de N2 y de N5) |
| Teatro Colón Mecánico | `landmark.teatro-colon` | N6 |
| Cúpula de Babel | `landmark.babel-dome` | Arena de N8 |

**Interludios (D-11):** la mejora de ranura no es un nivel jugable. Tras la Válvula de Balanza de N2 y de N5, un interludio con la Confitería de fondo (tarjeta del hito, cámara scripted, una línea de Clara por tubo) entrega la ranura y la persiste en `slotsUnlocked`. **Implementado el de N2 (E10 parte 5):** entrada real en `core/systems/interlude.ts` (`atDecision: 2`, `unlockedSlots: 2`); la entrada demo de N1 que otorgaba ambas ranuras restantes fue retirada — N1 no entrega interludio (1 ranura desde el arranque, SPEC 03 §2) y las otorgadas por objetivos ABSOLUTOS nunca regresan.

---

## Matriz de mecánicas por nivel

| Mecánica | N1 | N2 | N3 | N4 | N5 | N6 | N7 | N8 |
| --- | -- | -- | -- | -- | -- | -- | -- | -- |
| Absorber / Inyectar | ● | ● | ● | ● | ● | ● | ● | ● |
| Invertir fase | ○ | ● | ● | ● | ● | ● | ● | ● |
| Plataformas móviles | ○ | ● | ● | ● | ● | ● | | ● |
| Nivel y presión de agua | | | | ● | | | | |
| Sigilo y sombras | | | | ○ | ● | ● | ○ | ● |
| Resonancia en cadena | | | | | | ● | | |
| `0 Hz` / Sabueso | | | ● | ● | | | | |
| Gravedad alterada | | | | | | | ● | ● |
| Enjambre / ranuras altas | | | | | | | ● | ● |
| Dos o tres ranuras | | (entrega) | ○ | ○ | (entrega) | ● | ● | ● |

● mecánica activa · ○ introducción suave o consolidación · (entrega) la ranura se recibe al terminar el nivel.

---

## Reglas de construcción de niveles

1. **Orden:** graybox con kit y suelos (cotas y puzles verificados) → props hero e hitos → art pass (ambiente por estrato, niebla, luces, decoración instanciada) → pase de rendimiento.
2. **Tres piezas por nivel** ([SPEC 02 §2.6](02-requisitos-tecnicos.md)): manifiesto en `levels.config.ts`, archivo de datos con transformas, ids y constantes de mecanismo, y una entrada que solo compone.
3. **Colisión:** nada transitable ni sólido sin collider. Suelos con *slabs*; kit con sus proxies (RF-131). Cada foso lleva *kill volume* y cada nivel, un *catcher* global.
4. **Cotas:** huecos ≤ 3.5 m, escalones ≤ 0.35 m, pasillos ≥ 1.2 m, altura libre ≥ 2 m ([SPEC 13 §10](13-fisica-plataformas-peligros.md)).
5. **Peligros:** el primer tramo, hasta la primera Estación, no tiene ninguno; ningún peligro a menos de 5 m de un punto de respawn; todo peligro es visible y sonoro antes de dañar.
6. **Estaciones:** al menos 2, separadas por ≤ 60–90 s de juego; con collider y el punto de respawn despejado.
7. **Emisores:** toda muestra necesaria después de un tramo de riesgo tiene un emisor repetidor cercano (al morir, las ranuras vuelven al *checkpoint*).
8. **Puzles:** una mecánica nueva por nivel, con su puzle-escuela. Los pasos que deben sobrevivir a la muerte son latches (`PUZ-NN-X.<paso>` en `puzzlesSolved`). Cada mecanismo devuelve su receptor a reposo (RF-136). Ningún puzle depende de una mecánica aún no presentada.
9. **Señalización:** sin paneles de texto largos. Pistas diegéticas breves, desde el catálogo de textos, con glifos de acción conscientes del dispositivo.
10. **Narrativa:** los beats de [SPEC 10](10-narrativa-finales.md) se disparan por zonas o eventos.
11. **Balanza:** cada nivel declara sus parámetros base (conteos de SPEC 07 §5, velocidad de plataformas, ventanas de timer) para que la matriz sea aplicable.
12. **Validación:** el validador de datos de nivel en verde (RF-139).
