/**
 * es-AR dictionary — the single source of player-facing text (RF-109,
 * SPEC 11 §6). Keys are stable, English and namespaced by domain; values
 * are the es-AR strings rendered by `ui/`, `core/config` label tables and
 * level-data consumers.
 *
 * Leaf module: imports nothing (dependency invariant — `core/` never
 * imports upward; `core/i18n` sits below `core/config`).
 *
 * Interpolation: `{param}` tokens, replaced by `t(key, params)`. Player
 * texts never hardcode device keys; action glyphs use the `{action:<name}>`
 * token (resolved by `core/input` + UI in E07e task 2 — none of the current
 * entries embed a key name).
 */

export const ES_AR_DICTIONARY = {
  // --- Game identity -------------------------------------------------------
  'game.title': 'FURIAPOLIS',
  'game.tagline': 'Una metrópolis soñada por máquinas',

  // --- Loading screen ------------------------------------------------------
  'loading.kicker': 'Archivo urbano Nº 7',
  'loading.ready': 'Sistemas listos',
  'loading.progress': 'Montando la maquinaria… {percent}%',
  'loading.enter': 'Entrar a la ciudad',
  'loading.hint.enter': 'Entrá con {ui:activate}',
  'loading.level.kicker': 'Nivel {index} de {total}',

  // --- HUD -----------------------------------------------------------------
  'hud.pause': 'Pausa',
  'hud.resume': 'Reanudar',
  'hud.quality': 'Calidad: {label}',
  'hud.debugToggle': 'Debug',
  'hud.controls': 'Controles',
  'hud.hint.pause': 'Pausá con {ui:start}',
  /** Schematic Vision state label (issue #123, SPEC 11 §2 "Etiquetas de estado"). */
  'hud.vision.label': 'Visión Esquemática',
  /** Persistent interactable markers (issue #91 phase 1, AC1). */
  'hud.interactionMarkers.aria': 'Marcadores de puntos de interés',
  'hud.interactionMarkers.distance': '{distance} m',

  // --- Menú de pausa (RF-105, SPEC 11 §3): Reanudar / Ajustes / Volver al
  // --- menú; la simulación ya queda congelada por la fase `paused` (RF-137).
  'pause.kicker': 'FURIAPOLIS — PARTIDA EN PAUSA',
  'pause.title': 'Pausa',
  'pause.resume': 'Reanudar',
  'pause.settings': 'Ajustes',
  'pause.menu': 'Volver al menú',
  'pause.hint.nav': 'Elegí con {ui:nav} · Volvé con {ui:back}',

  // --- Keymap overlay (issue #70, SPEC 06 §3 / SPEC 11 §4): full controls
  // --- ayuda-memoria, toggled with H and reachable from the pause controls.
  // --- Row labels are action names only; glyphs come from the input config
  // --- via `core/input` (device-aware, never written into these strings).
  'keymap.title': 'Controles',
  'keymap.close': 'Cerrar',
  'keymap.device.keyboard': 'Teclado / ratón',
  'keymap.device.gamepad': 'Gamepad',
  'keymap.action.move': 'Movimiento',
  'keymap.action.run': 'Correr',
  'keymap.action.jump': 'Saltar',
  'keymap.action.interact': 'Interactuar',
  'keymap.action.absorb': 'Absorber',
  'keymap.action.inject': 'Inyectar',
  'keymap.action.invertPhase': 'Invertir fase',
  'keymap.action.pulse': 'Pulso de Resonancia',
  'keymap.action.slots': 'Ranura activa',
  'keymap.slot.wheel': 'o rueda',
  'keymap.action.discardSample': 'Descartar muestra',
  'keymap.action.vision': 'Visión Esquemática',
  'keymap.action.pause': 'Pausa',
  'keymap.action.keymap': 'Esta ayuda',
  // --- Per-row descriptions (issue #91 phase 3, AC3): one short line per
  // --- action explaining what it does and when it matters. es-AR voseo,
  // --- same voice as the story/signs copy above.
  'keymap.action.move.desc':
    'Caminá por el nivel: el movimiento sigue la dirección de la cámara.',
  'keymap.action.run.desc': 'Mantenélo apretado para correr.',
  'keymap.action.jump.desc': 'Saltá obstáculos, plataformas y vacíos.',
  'keymap.action.interact.desc':
    'Activá estaciones, válvulas y los puntos marcados cuando aparezca la indicación.',
  'keymap.action.absorb.desc':
    'Mantené apretado mirando un emisor activo: canaliza un segundo y guarda su frecuencia en la ranura activa.',
  'keymap.action.inject.desc':
    'Inyectá la frecuencia de la ranura activa en un receptor. No consume la muestra.',
  'keymap.action.invertPhase.desc':
    'Invertí la fase de la muestra de la ranura activa: misma frecuencia, efecto contrario. Sin costo.',
  'keymap.action.pulse.desc':
    'Cargalo y soltalo para un pulso de área: aturde Vigías y agita la mecánica cercana. Cuesta Estabilidad.',
  'keymap.action.discardSample.desc': 'Vacía la ranura activa, descartando su muestra.',
  'keymap.action.vision.desc':
    'Alterná la Visión Esquemática para ver emisores, receptores y mecanismos resaltados.',
  'keymap.action.pause.desc': 'Abrí el menú de pausa.',
  'keymap.action.keymap.desc': 'Abrí o cerrá esta ayuda.',
  'keymap.action.slots.desc': 'Elegí qué muestra del Diapasón está activa.',
  // --- Camera section (issue #91 phase 3, AC3): only real controls —
  // --- pointer-lock drag, middle-button fallback drag, right stick, and the
  // --- orbit-player auto-follow. There is no wheel zoom: none documented.
  'keymap.section.camera': 'Cámara',
  'keymap.action.camera': 'Orbitar',
  'keymap.action.camera.desc':
    'Mirá alrededor sin mover a Kael: la cámara orbita alrededor de él.',
  'keymap.camera.kb': 'Clic + arrastrar',
  'keymap.camera.note':
    'Con un clic bloqueás el cursor y mirás moviendo el ratón (salís con Esc o pausando); también vale arrastrar con el botón del medio. En Órbita jugador, mientras caminás la cámara se acomoda sola detrás de Kael salvo que la controles vos.',

  // --- Subtítulos (RF-093, SPEC 10 §6 / issue #41 parte 3): nombre del
  // --- canal por línea y pista de salto --------------------------------------
  'story.channel.claraTube': 'TUBO ACÚSTICO — CLARA',
  'story.channel.vanceScreen': 'PANTALLA — VANCE',
  'story.channel.vargaSpeaker': 'ALTAVOZ — DR. VARGA',
  'story.subtitles.skipHint': 'saltar',
  // Dev-only fixture lines (DebugPanel narrative buttons, issue #41): same
  // convention as `balance.demo.*` — dev entries live in the catalog too.
  'story.dev.clara.1':
    'Kael, ¿me escuchás por el tubo? Absorbé la frecuencia del emisor: el Diapasón la guarda en un ranura.',
  'story.dev.clara.2':
    'Ahora inyectala en el receptor, despacio, para que la máquina no se desafine.',
  'story.dev.vance.1':
    'La ciudad agradece el orden, Afinador. La Torre registra cada una de sus intervenciones.',

  // --- Beats de N1 (RF-091, SPEC 10 §3 / issue #41 parte 6): Clara contacta
  // --- a Kael por el tubo del andén; Vance confirma la subestación ---------
  'story.n1.clara.contacto.1':
    '¿Kael? Soy Clara. La Voz de los Túneles. Acercate al tubo cuando el vapor apriete: yo siempre estoy del otro lado.',
  'story.n1.clara.contacto.2':
    'Ese Diapasón en tu antebrazo guarda frecuencias. Absorbé la del emisor: queda guardada en una ranura, lista.',
  'story.n1.clara.contacto.3':
    'Y cuando llegues a un receptor, inyectala despacio. Cada máquina pide su hertz exacto: escuchala antes de darle corriente.',
  'story.n1.vance.subestacion.1':
    'Subestación Las Bóvedas: reactivación registrada. Desfase corregido, eficiencia del 100 por ciento. La ciudad agradece el orden, Afinador.',
  'story.n1.vance.subestacion.2':
    'La Torre evalúa su rendimiento con interés. Continúe así y habrá más orden que repartir entre los suyos.',

  // --- Beats de N2 (RF-091, SPEC 10 §3 / issue #11 parte 6): Clara advierte
  // --- la presión de las calderas ("la Usina respira mal") — urgencia del
  // --- timer de la Válvula Maestra ---------------------------------------
  'story.n2.clara.presion.1':
    '¿Lo sentís, Kael? La Usina respira mal. Cuatro calderas desafiladas y el vapor buscando salida por donde sea.',
  'story.n2.clara.presion.2':
    'Equiláralas antes de tocar la Válvula Maestra: media frecuencia, calibrando fase a fase según el medidor.',
  'story.n2.clara.presion.3':
    'Y cuando la válvula se arme, el tiempo corre: la Usina no aguanta noventa segundos más de desfase. Apúrate, pero no te apures.',

  // --- Beats de N3..N6 (issue #125, SPEC 10 §3): los beats obligatorios
  // --- que faltaban — facciones (GDD §4): Turnos del Vapor, Junta de
  // --- Cristal y Gremio de Afinadores entran en el texto del juego ---------
  // N3 — Los Turnos del Vapor reconocen a Kael («uno de los que no corta
  // la luz»): canal tubo (Clara, conciencia obrera), tono cálido y corto.
  'story.n3.turnos.reconocimiento.1':
    'Los Turnos del Vapor ya preguntan por vos, Kael. «El afinador que no corta la luz»: así dicen en los diques.',
  'story.n3.turnos.reconocimiento.2':
    'Compuertas, trenes, calderas: todo lo que el subsuelo mantiene con las manos pasa por los turnos, y los turnos pasan por los tubos.',
  'story.n3.turnos.reconocimiento.3':
    'El Gremio jura neutralidad y vos la estás cumpliendo. Acá abajo esa fama vale más que una llave maestra.',
  // N4 — Vance ofrece ascensores expresos (siembra la Balanza, GDD §4.3):
  // canal pantalla, tono burocrático-litúrgico, cifras y promesas.
  'story.n4.vance.ascensores.1':
    'Palacio de las Aguas: desfase del 12 por ciento, corrección registrada. La Junta de Cristal valora cada válvula que usted toca, Afinador.',
  'story.n4.vance.ascensores.2':
    'La Torre dispone de ascensores expresos para quienes priorizan las torres. Termine su turno abajo y la Balanza anotará la cifra a su favor.',
  // N5 — La Junta despliega reflectores; Vance «protege la belleza»: canal
  // pantalla. La vigilancia se vuelve explícita (SPEC 10 §3).
  'story.n5.vance.belleza.1':
    'La Junta de Cristal despliega reflectores en la Avenida: tres fuentes, doce vigilias, cero incidentes. El orden también ilumina.',
  'story.n5.vance.belleza.2':
    'No tema el haz, Afinador: la Torre protege la belleza. Quien camina derecho no necesita sombras.',
  // N6 — Clara: «el Teatro era del pueblo; ahora afina a su dueño»: canal
  // tubo. Peso simbólico (SPEC 10 §3).
  'story.n6.clara.teatro.1':
    'El Teatro era del pueblo, Kael: los Turnos lo llenaban los domingos y el Gremio afinaba el timpano.',
  'story.n6.clara.teatro.2':
    'Ahora la Junta de Cristal lo usa de cámara de resonancia: hoy afina a su dueño, no al público. Hacé sonar la cadena y devolvé el eco.',

  // --- Interludio de mejora de ranura (RF-088, SPEC 10 §3 / issue #41
  // --- parte 5): interludio de la Confitería del Molino Aéreo (issue #131:
  // --- el hito real reemplaza la tarjeta de texto; queda el rótulo, la
  // --- línea de Clara y la lista de ranuras; el beat usa
  // --- `story.interlude.confiteria.2`, tras la Válvula #2 de N2 — E10
  // --- parte 5; la entrada demo de N1 ya no existe) ---------
  'camera.mode.confiteria': 'Confitería',
  'interlude.card.kicker': 'INTERLUDIO — EL GREMIO INVITA',
  'interlude.card.slotGranted': 'Ranura {slot} desbloqueada',
  'story.interlude.confiteria.2':
    'La Usina respira otra vez, Kael. El Molino te abre su segunda ala: una ranura más en el Diapasón. Que la presión no te la llene de óxido.',
  'story.interlude.confiteria.5':
    'La Avenida te dejó pasar entre sus sombras, y eso el Gremio no lo olvida. Tercera ranura del Diapasón, Kael: ahora el Molino suena con vos.',

  // --- E15 parte 4 (issue #16): Varga NPC — final copy (issue #126, SPEC 10
  // --- §3 fila N7 / §5 tono Varga: preguntas retóricas y metalurgia del
  // --- alma). The confrontation is scripted, not combat: lab entry + one
  // --- beat per disconnection step + finale.
  'story.n7.varga.entrada.1':
    '¿Otro mensajero del Gremio? Nadie sube a la Torre sin que yo lo sepa: la bobina anuncia cada visita.',
  'story.n7.varga.entrada.2':
    'Soy Varga. Este emisor de pulsos es mi obra: carne y máquina afinadas juntas. Y no pienso desconectarlo.',
  'story.n7.varga.paso1.1':
    '¿Toqués mi emisor? Que sea entonces a lo grande: VIGÍA, despierta. Que el invitado aprenda mis modales.',
  'story.n7.varga.paso2.1':
    'Dos cortes y ya sangra la frecuencia. Segundo VIGÍA: patrullá la sala. La obra se defiende sola.',
  'story.n7.varga.paso3.1':
    'El último relé... ¡no! ¡Mi creación! Tercer VIGÍA, ahora, o se apaga todo lo que construí.',
  'story.n7.varga.finale.1':
    'Está muerto... mi emisor está muerto. Llevate tu orden, Afinador. Yo me quedo con lo que queda.',
  'story.n7.varga.finale.2':
    'Subí. La Torre entera escuchó este silencio. Que Vance lo escuche también.',

  // --- Beats de N8 (E17 parte 2, issue #18 / SPEC 10 §3 fila N8): cierre de
  // --- arcos de Vance y Clara — final copy (issue #126). Post-F1 Vance
  // --- offering · post-F2 Clara go-ahead · pre-F3 Clara guidance ·
  // --- post-Armonía Cero Vance closure.
  'story.n8.vance.ofrecimiento.1':
    'El Corazón responde a usted, Afinador. Deténgase ahora y la Torre le abrirá todos los ascensores de la ciudad.',
  'story.n8.vance.ofrecimiento.2':
    'Es mi última oferta. El orden tiene premio; la disonancia, factura. Registre la cifra y decida.',
  'story.n8.clara.vistobueno.1':
    'El Gremio escucha cada golpe de esos anillos, Kael. Tenés el visto bueno: ninguno de los nuestros va a cortarte la luz.',
  'story.n8.clara.vistobueno.2':
    'Tres fases y el Corazón queda afuera. Los tubos van a resonar con vos hasta el final.',
  'story.n8.clara.nodo.1':
    'Ya estás sobre la plataforma central: ese es el nodo. Calibrá la estación y esperá la ventana del latido.',
  'story.n8.clara.nodo.2':
    'Absorbé lo que escupió el Corazón y devolvésela invertida. Sin apuro: el Gremio apuesta por vos.',
  'story.n8.vance.cierre.1':
    'Armonía Cero alcanzada. Sesión cerrada... y sin embargo, usted sigue afinando. Interesante.',
  'story.n8.vance.cierre.2':
    'Suba, Afinador. La Torre quiere conversar sobre lo que viene después. La Balanza ya está pesando.',

  // --- End-of-demo panel (E07e part 3: last level completed — E08's
  // --- valve/balance screen replaces it) ------------------------------------
  'campaign.demoEnd.title': 'FIN DE LA DEMO',
  'campaign.demoEnd.detail':
    'Completaste el último nivel disponible. La campaña continúa en el próximo episodio.',
  'campaign.demoEnd.level': 'Nivel completado: {level}',

  // --- Quality presets -----------------------------------------------------
  'quality.label.low': 'Baja',
  'quality.label.medium': 'Media',
  'quality.label.high': 'Alta',

  // --- Camera modes --------------------------------------------------------
  'camera.mode.orbit': 'Órbita libre',
  'camera.mode.orbitPlayer': 'Órbita jugador',
  'camera.mode.cinematic': 'Cinemática',
  'camera.mode.surveillance': 'Vigilancia',

  // --- Interaction prompts (RF-007 / RF-102) -------------------------------
  'interaction.calibration.name': 'Estación de Calibración',
  'interaction.calibration.action': 'Calibrar',
  'interaction.balance.name': 'Válvula de Distribución',
  'interaction.balance.action': 'Decidir',
  /** E15 part 4 (issue #16): PUZ-07-D relay lever (Varga's lab). */
  'interaction.labLever.name': 'Relé del Emisor',
  'interaction.labLever.action': 'Desconectar',
  /** Device glyphs live in `core/input/glyphs.ts` (SPEC 11 §6) — resolved
      per last-used device, not per language. */

  // --- Reticle / tool HUD (SPEC 03 §2, §3, §5) ------------------------------
  'tool.hzUnit': 'Hz',
  'tool.mode.absorb': 'Absorber',
  'tool.mode.inject': 'Inyectar',
  'tool.mode.invert': 'Invertir',
  'tool.mode.pulse': 'Pulso',
  'tool.slot.locked': 'Bloqueada',
  'tool.slot.lockedReason': 'Requiere {milestone}',
  'tool.slot.empty': 'Vacía',
  'tool.phase.normal': 'Fase normal',
  'tool.phase.inverted': 'Fase invertida',
  'tool.channeling': 'Canalizando',
  'tool.lock.label': 'RUIDO',

  // --- Rejection reasons (SPEC 03 §3.2 / §5 "Rechazo") ----------------------
  'rejection.not-emitter': 'No es un emisor',
  'rejection.not-receptor': 'No es un receptor',
  'rejection.inactive-emitter': 'Emisor inactivo',
  'rejection.busy': 'Ocupado',
  'rejection.band-mismatch': 'Banda incompatible',
  'rejection.out-of-range': 'Fuera de rango',
  'rejection.empty-slot': 'Ranura vacía',
  'rejection.0hz': '0 Hz',
  'rejection.invalid-frequency': 'Frecuencia inválida',
  'rejection.locked-diapason': 'Diapasón bloqueado',
  'rejection.insufficient-stability': 'Estabilidad insuficiente',
  'rejection.blocked': 'Sin línea de visión',

  // --- La Balanza — valve screen (RF-104, SPEC 11 §3 / SPEC 05 §4) ----------
  'balance.screen.title': 'LA BALANZA',
  'balance.screen.subtitle': 'Válvula de Distribución Principal',
  'balance.tally': '{cristal} Cristal · {hierro} Hierro',
  'balance.step.choose': 'Gira una palanca para desviar la corriente del próximo estrato.',
  'balance.step.confirm': 'La corriente espera. Confirmá el reparto: no hay marcha atrás.',
  'balance.side.cristal': 'Desviar a las Torres',
  'balance.side.cristal.summary': 'Las torres tomarán la corriente: las máquinas del fondo fatigarán.',
  'balance.side.hierro': 'Desviar al Subsuelo',
  'balance.side.hierro.summary': 'El subsuelo tomará la corriente: las torres menguarán su brillo.',
  'balance.confirm': 'Confirmar',
  'balance.back': 'Volver',
  'balance.hint.choose': 'Elegí con {ui:adjust} o 1 / 2',
  'balance.hint.confirm': 'Confirmá con {ui:activate} · Volvé con {ui:back}',
  'balance.recorded': 'Reparto registrado',
  // Dev-only A/B demo room (?scene=balance, E08 part 5): the plate names the
  // decision that shapes the room. Player-facing strings — catalog rule.
  'balance.demo.neutral': 'SALA DE PRUEBA · SIN DECISIÓN',
  'balance.demo.cristal': 'SALA DE PRUEBA · CORRIENTE A LAS TORRES',
  'balance.demo.hierro': 'SALA DE PRUEBA · CORRIENTE AL SUBSUELO',
  // Diegetic consequence lines (SPEC 05 §5): no interface jargon, one
  // sentence per matrix parameter and side.
  'balance.consequence.watcher-patrols.cristal': 'Menos rondas de Vigías custodiarán los pasillos.',
  'balance.consequence.watcher-patrols.hierro': 'Más rondas de Vigías custodiarán los pasillos.',
  'balance.consequence.turrets.cristal': 'Una Torre Reflectora menos vigilará las alturas.',
  'balance.consequence.turrets.hierro': 'Una Torre Reflectora más vigilará las alturas.',
  'balance.consequence.steam-leaks.cristal': 'Las fugas de vapor arderán con más presión.',
  'balance.consequence.steam-leaks.hierro': 'Las fugas de vapor se calmarán.',
  'balance.consequence.platform-cycle.cristal': 'Las plataformas girarán más ligeras.',
  'balance.consequence.platform-cycle.hierro': 'Las plataformas girarán más pesadas.',
  'balance.consequence.timer-window.cristal': 'Las válvulas de tiempo se cerrarán un poco antes.',
  'balance.consequence.timer-window.hierro': 'Las válvulas de tiempo darán más margen.',

  // --- Murals — city backdrop layer (issue #170, SPEC 09) ------------------
  // Painted Metropolis-style wall panels rendered by scene/CityBackdrop.
  'mural.city.slogan': 'FURIAPOLIS — LA CIUDAD QUE NO DUERME JAMÁS',
  'mural.usina.warning': 'USINA DEL RIACHUELO — PELIGRO: PRESIÓN VIVA',
  'mural.aguas.slogan': 'PALACIO DE LAS AGUAS — EL AGUA ES ORDEN',
  'mural.auditorio.slogan': 'GRAN AUDITORIO — LA ARMONÍA ES LEY',
  'mural.torre.warning': 'TORRE VARGA — ZONA RESTRINGIDA: CANALIZACIÓN ACTIVA',

  // --- Level 01 — meta (SPEC 09 N1) ----------------------------------------
  'level-01.name': 'Las Bóvedas del Subte Profundo',
  'level-01.sign.cota': 'COTA −60 m',

  // --- Level 01 — diegetic signs (SPEC 09 N1: five plates) ------------------
  'level-01.sign.dock': 'FUNICULAR → PUERTO',
  'level-01.sign.workshop': 'TALLER: FASE INVERTIDA {action:invertPhase} PARA ENGRANAJES CONTRARIOS',
  'level-01.sign.substation': 'SUBESTACIÓN: INYECTA LAS 3 BANDAS — ORDEN LIBRE',
  'level-01.sign.drawbridge': 'PUENTE LEVADIZO: ABSORBÉ BAJA E INYECTALA EN EL PEDESTAL',
  'level-01.sign.funicular': 'FUNICULAR: INYECTA MEDIA 40 HZ Y SUBE AL VAGÓN',

  // --- Level 02 — meta (SPEC 09 N2) ----------------------------------------
  'level-02.name': 'La Usina del Riachuelo',
  'level-02.sign.cota': 'COTA −30 m',

  // --- Level 02 — diegetic signs (SPEC 09 N2) -------------------------------
  'level-02.sign.calderas': 'CALDERAS: SUBIDA POR EL ANILLO — NO CRUCE LOS CANALES',
  'level-02.sign.cima': 'SALA DE CALDERAS — VÁLVULA MAESTRA MÁS ADELANTE',
  'level-02.sign.pistones': 'PISTONES: INYECTA MEDIA 40 HZ — {action:invertPhase} INVIERTE LA FASE Y SUBE EL SEGUNDO PISTÓN',
  'level-02.sign.presion': 'CALDERAS: IGUALA LAS 4 EN LA FRANJA — INYECTAR SUBE, {action:invertPhase} VENTA',
  'level-02.sign.valvula': 'VÁLVULA MAESTRA: PISÁ LA PLACA Y ARRANCA EL CICLO — 90 S PARA SUBIR E INYECTAR MEDIA 40 HZ',
  'level-02.sign.molino': 'VÁLVULA DE BALANZA — EL GREMIO TE ESPERA EN LA CONFITERÍA DEL MOLINO AÉREO',

  // --- Level 03 — meta (SPEC 09 N3) ----------------------------------------
  'level-03.name': 'Los Diques y el Puente Transbordador',
  'level-03.sign.cota': 'COTA 0 m — PUERTO',

  // --- Level 03 — diegetic signs (SPEC 09 N3) -------------------------------
  'level-03.sign.transbordador': 'TRANSBORDADOR: INYECTA MEDIA 45 HZ PARA RALENTIZAR LA BARQUILLA — EMBARCA EN LA VENTANA DE ATRACO',
  'level-03.sign.isla': 'MUELLE B — DIQUES NORTE. CUIDADO: EL RÍO NO SE CRUZA A PIE',
  'level-03.sign.salto': 'CRUCE DE CONTENEDORES: SALTA AL RITMO DE LOS GANCHOS. LA BALANZA MUEVE LOS TRANSPORTADORES',
  'level-03.sign.galpon': 'GALPÓN 3 — RIEL ELECTRIFICADO. RIEL ACTIVO AL PASO: DETENÉ AL SABUESO CON 0 HZ Y DESVIÁ LA AGUJA',

  // --- Level 04 — meta (SPEC 09 N4) ----------------------------------------
  'level-04.name': 'El Palacio de las Aguas y los Tanques',
  'level-04.sign.cota': 'COTA +25 m — PALACIO DE LAS AGUAS',

  // --- Level 04 — diegetic signs (SPEC 09 N4) ------------------------------
  'level-04.sign.atrio': 'ATRIO DEL PALACIO — EL AGUA ES HERRAMIENTA, NO PELIGRO. LOS TANQUES PROFUNDOS ESTÁN CERRADOS',
  'level-04.sign.tanques': 'SALA DE TANQUES — PRESIÓN Y NIVEL. LAS CÁMARAS SELLADAS SUBEN Y BAJAN CON EL BOMBEO',
  'level-04.sign.puzle': 'CÁMARA SELLADA: INYECTA MEDIA PARA LLENAR Y FLOTAR — CON {action:invertPhase} VACÍA Y REVELA EL PASO INFERIOR',
  'level-04.sign.paso': 'MARCAS DE AGUA: LA LÍNEA ALTA ES LA CUBA LLENA. PRIMERO SUBE A LA PASSARELA; LUEGO DRENA DEL TODO Y CRUZA EL PASO INFERIOR',
  'level-04.sign.cruce': 'CRUCE HIDRÁULICO: OPERÁ LAS TRES VÁLVULAS EN ORDEN (1→2→3) SIN INUNDAR EL NIVEL INFERIOR. UN ERROR SOLO HACE SONAR LA ALARMA Y DEVUELVE UN PASO — NADIE SE MUERE POR AGUA',
  'level-04.sign.galerias': 'SALA DE COLUMNAS: LOS VIGÍAS PATRULLAN LENTO — MIRÁ EL RELOJ DEL PISO Y CRUZA CUANDO LA AGUJA NO TE MIRE. EL VAPOR CORTA SU MIRADA: INYECTA MEDIA EN LA COLUMNA PARA SOLTARLO',
  'level-04.sign.riel': 'RIEL DE SERVICIO: SABUESO EN VAIVÉN. ARMÁ EL FRENO CON 0 HZ (EMISOR NULO) Y CRUZÁ DURANTE LA DETENCIÓN — COMO EN LOS DIQUES',
  'level-04.sign.salida': 'VÁLVULA #4 — LA SALIDA DEL PALACIO. CON EL CRUCE HIDRÁULICO RESUELTO, LA CONSOLA QUEDA ARMADA: LA DECISIÓN ES TUYA',

  // --- Level 05 — meta (SPEC 09 N5) ----------------------------------------
  'level-05.name': 'Las Galerías de la Avenida Colosal',
  'level-05.sign.cota': 'COTA +60 m — AVENIDA COLOSAL',

  // --- Level 05 — diegetic signs (SPEC 09 N5) ------------------------------
  'level-05.sign.avenida': 'AVENIDA COLOSAL — TRES ZONAS VIGILADAS. LOS REFLECTORES ANTIAÉREOS ILUMINAN DE VERDAD: TU SOMBRA ES TU ÚNICO ESCUDO',
  'level-05.sign.sombras': 'REFLECTORES: DONDE HAY LUZ TE VEN. LOS QUIOSCOS Y LAS GALERÍAS PROYECTAN SOMBRA — CRUZA POR ELLA O GIRA EL REFLECTOR CON INYECCIÓN',
  'level-05.sign.estacion': 'ESTACIÓN DE COMUNICACIONES — LA ENTRADA ESTÁ ARRIBA. EL TRANVÍA AÉREO ES LA OTRA RUTA',

  // --- Level 06 — meta (SPEC 09 N6) ----------------------------------------
  'level-06.name': 'El Teatro Colón Mecánico',
  'level-06.sign.cota': 'COTA +95 m — TEATRO COLÓN MECÁNICO',

  // --- Level 06 — diegetic signs (SPEC 09 N6) ------------------------------
  'level-06.sign.cadena': 'CADENA DE RESONANCIA: INYECTÁ EN LOS RESONADORES EN EL ORDEN QUE MARCAN LOS CONDUITS — ANTES DE QUE EL ECO SE APAGUE (20 S). EL ORDEN EQUIVOCADO SOLO REINICIA LA CADENA',
  'level-06.sign.palcos': 'PALCOS MÓVILES: INYECTA MEDIA EN LA RECEPTORA DE CADA PALCO PARA APARCARLO AL ALCANCE — LOS TRES CICLOS ESTÁN DESFAZADOS: MIRÁ EL RITMO',
  'level-06.sign.compuerta': 'COMPUERTA DOBLE: DOS RANURAS, DOS BANDAS (MEDIA + ALTA) EN LA MISMA VENTANA. CAMBIÁ DE RANURA RÁPIDO',
  'level-06.sign.coloso': 'PUENTE AÉREO — COLOSO KAVANAGH-MOLOCH. LA COMPUERTA DOBLE ABRE EL PASO: LA CIUDAD SIGUE ARRIBA',

  // --- Level 07 — Torre Barolo-Rotwang (SPEC 09 N7, E15 part 5) ------------
  // Cota plates: diegetic tower altitude readable while ascending — the
  // vertigo legibility contract (no camera effects, environment carries it).
  'level-07.sign.cota.base': 'COTA +140 m — BASE BAROLO-ROTWANG',
  'level-07.sign.cota.low': 'COTA +160 m — ESCALERA HELICOIDAL',
  'level-07.sign.cota.mid': 'COTA +180 m — PASARELAS DE CRISTAL',
  'level-07.sign.cota.high': 'COTA +200 m — CAMPO DE BOBINAS',
  'level-07.sign.cota.upper': 'COTA +220 m — ASCENSO FINAL',
  'level-07.sign.cota.lab': 'COTA +240 m — LABORATORIO VARGA',

  // --- Level 07 — meta (SPEC 09 N7, E15 part 6) -----------------------------
  'level-07.name': 'La Torre Barolo-Rotwang',
  'level-07.sign.cota': 'COTA +140 → +240 m — TORRE BAROLO-ROTWANG',

  // --- Level 07 — diegetic signs (SPEC 09 N7) -------------------------------
  'level-07.sign.gravedad': 'CAMPO DE BOBINAS: LA GRAVEDAD BAJA A 0.3× — SALTOS LARGOS, CAÍDA LENTA. LA PASARELA DE ARRIBA ESTÁ INVERTIDA: CRUZA POR DEBAJO',
  'level-07.sign.enjambres': 'CORREDOR DE BOBINAS: LOS ENJAMBRES BUSCAN FUENTES DE FRECUENCIA ALTA. CON LAS RANURAS ALTAS VACÍAS TE IGNORAN — O ATRAÉLOS A UN PARARRAYOS',
  'level-07.sign.varga': 'LABORATORIO VARGA: DESCONECTÁ EL EMISOR DE PULSOS EN 3 RELÉS, EN ORDEN. CADA PASO DESPIERTA UN VIGÍA',
  // --- Level 08 — Arena del Corazón (SPEC 08, E16 part 1) -------------------
  'level-08.name': 'La Arena del Corazón',
  'level-08.sign.cota': 'COTA +350 m — CÚPULA DE BABEL',
  // Diegetic entry plate (graybox phase): the rings rotate — legibility warn.
  'level-08.sign.anillos': 'ANILLOS EN ROTACIÓN — PISÁ SOLO DONDE HAYA PASARELA. LOS VACÍOS ENTRE ANILLOS CAEN AL MAR DE NUBES',
  // Diegetic guard plate (SPEC 08 §3 apertura): the F2 co-condition taught
  // diegetically — the taught pulse is the neutralization tool, no tutorial.
  'level-08.sign.vigias': 'GUARDIA DE CRISTAL: INYECTÁ ALTA EN LOS DOS REFLECTORES DE LA CÚPULA — CEGADOS LOS VIGÍAS, EL NÚCLEO SE EXPONE',
  // --- E17 part 1 (issue #18): access scene (obelisco + ascensor ceremonial)
  'camera.mode.obeliscoRide': 'Ascensor del Obelisco',
  'level-08.sign.plaza': 'PLAZA DE LA CONVERGENCIA — OBELISCO CRONOMÉTRICO. EL ASCENSOR CEREMONIAL SUBE A LA CÚPULA DE BABEL',
  // Issue #112: plate over the final Balance Valve (the 8th decision gates
  // the fight — GDD §5.4 "8 veces en total").
  'level-08.sign.valvula': 'VÁLVULA DE DISTRIBUCIÓN MAESTRA — DECIDÍ EL DESTINO DE LA ÚLTIMA VUELTA ANTES DE ENTRAR AL CORAZÓN. LA COMPUERTA NO SE ABRE SIN DECISIÓN',
  // --- Ten-Hour Clock (GDD §1/§6/§3, issue #134 decision A) ----------------
  // Diegetic clock faces: one per level beside the spawn cota plate + the
  // Obelisco Cronométrico face + the Mediador's recalibrated (hora 0) face.
  'clock.name': 'Reloj de Diez Horas',
  'clock.sign.hour': 'RELOJ DE DIEZ HORAS · HORA {hour} / 9',
  'clock.sign.recalibrated': 'RELOJ RECALIBRADO · HORA 0 / 9 — CICLO NUEVO',

  // --- E17 part 4 (issue #18): ending scenes (SPEC 10 §4) ------------------
  // Camera labels (scripted dolly modes, not in the HUD buttons).
  'camera.mode.endingMediador': 'Final — Amanecer en el Obelisco',
  'camera.mode.endingTorreCristal': 'Final — Torre de Cristal',
  'camera.mode.endingSubsueloHierro': 'Final — Subsuelo de Hierro',
  // Title cards. Final copy (issue #126, SPEC 10 §4/§5).
  'ending.kicker': 'FURIAPOLIS — LA BALANZA',
  'ending.title.mediador': 'El Mediador',
  'ending.subtitle.mediador': 'El Reloj recalibra: los puentes se abren y la luz de las torres baja, lentamente, hasta las calderas.',
  'ending.title.torre-cristal': 'La Torre de Cristal',
  'ending.subtitle.torre-cristal': 'Las torres brillan y se elevan; la utopía flota en silencio y el subsuelo queda en penumbra de vapor frío.',
  'ending.title.subsuelo-hierro': 'El Subsuelo de Hierro',
  'ending.subtitle.subsuelo-hierro': 'La energía va a las fábricas y al puerto; las torres se apagan una a una y las chimeneas rugen bajo un cielo de humo.',
  // --- E17 part 5 (issue #18): summary / credits / post-credits -------------
  'ending.summary.title': 'Resumen de la Balanza',
  'ending.summary.subtitle': 'Las ocho vueltas de la válvula maestra, en orden.',
  'ending.summary.decision': 'Decisión {index}',
  'ending.summary.continue': 'Continuar',
  'ending.hint.advance': 'Seguí con {ui:activate}',
  // Credits: final copy (issue #126, SPEC 10 §5) — single contributor
  // (Julián Garcia Tuñón) across every discipline, as recorded in the
  // repository history. Keys are declared in `core/config/credits.config.ts`
  // (data-driven scroll).
  'credits.heading.game': 'FURIAPOLIS',
  'credits.line.game.1': 'Una historia de máquinas y frecuencias',
  'credits.line.game.2': 'La Balanza ha hablado',
  'credits.heading.direction': 'DIRECCIÓN',
  'credits.line.direction.1': 'Julián Garcia Tuñón',
  'credits.heading.design': 'DISEÑO DE JUEGO',
  'credits.line.design.1': 'Julián Garcia Tuñón',
  'credits.line.design.2': 'Julián Garcia Tuñón',
  'credits.heading.programming': 'PROGRAMACIÓN',
  'credits.line.programming.1': 'Julián Garcia Tuñón',
  'credits.line.programming.2': 'Julián Garcia Tuñón',
  'credits.heading.art': 'ARTE',
  'credits.line.art.1': 'Julián Garcia Tuñón',
  'credits.line.art.2': 'Julián Garcia Tuñón',
  'credits.heading.audio': 'AUDIO',
  'credits.line.audio.1': 'Julián Garcia Tuñón',
  'credits.heading.thanks': 'AGRADECIMIENTOS',
  'credits.line.thanks.1': 'A la ciudad que nunca duerme',
  'credits.line.thanks.2': 'Y a quien afinó hasta el final',
  'credits.skip': 'Saltar',
  'credits.hint.skip': 'Saltá con {ui:activate}',
  'ending.postcredits.kicker': 'FURIAPOLIS — LA BALANZA',
  'ending.postcredits.title': 'Fin de la campaña',
  'ending.postcredits.subtitle': 'La ciudad queda afinada… por ahora.',
  'ending.postcredits.newGame': 'Nueva partida',
  'ending.postcredits.continue': 'Continuar',
  'ending.postcredits.hint': 'Elegí con {ui:nav} y confirmá con {ui:activate}',

  // --- Pantalla de error de nivel (RNF-008, SPEC 11 §3 / issue #20 parte 6):
  // --- se muestra cuando la composición o el arranque del nivel falla
  // --- (por ejemplo, un .glb faltante o corrupto). Reintentar vuelve por la
  // --- pantalla de carga; Volver al menú reingresa por el menú principal --
  'levelError.kicker': 'FURIAPOLIS — FALLA DE AFINACIÓN',
  'levelError.title': 'El nivel no pudo cargarse',
  'levelError.subtitle':
    'Algo se desafinó en la composición del nivel y no pudimos continuar. Tu partida guardada está a salvo.',
  'levelError.retry': 'Reintentar',
  'levelError.menu': 'Volver al menú',
  'levelError.hint.nav': 'Elegí con {ui:nav} y confirmá con {ui:activate}',

  // --- Menú principal (RF-100, SPEC 11 §3 / issue #20 parte 3): opciones
  // --- Continuar / Nueva partida / Ajustes / Salir sobre la cámara scripted
  // --- de la ciudad. Continuar solo existe con partida válida; si el save
  // --- estaba dañado se avisa y se parte de cero --------------------------
  'camera.mode.menu': 'Menú',
  'menu.kicker': 'Archivo urbano Nº 7',
  'menu.continue': 'Continuar',
  'menu.newGame': 'Nueva partida',
  'menu.settings': 'Ajustes',
  'menu.quit': 'Salir',
  'menu.back': 'Volver',
  'menu.hint.nav': 'Elegí con {ui:nav} y confirmá con {ui:activate}',
  'menu.notice.corrupt':
    'El archivo de partida estaba dañado y no pudo recuperarse. La ciudad empieza de cero.',
  'menu.notice.versionMismatch':
    'La partida guardada pertenece a otra versión y no puede continuarse. La ciudad empieza de cero.',
  // --- Pantalla de Ajustes (RF-106, SPEC 11 §3 / issue #20 parte 4):
  // --- calidad, sensibilidad de cámara, volúmenes, subtítulos (encendido y
  // --- tamaño), modo daltónico y reducir aberración. Todo cambio aplica y
  // --- persiste al instante ----------------------------------------------
  'settings.title': 'Ajustes',
  'settings.back': 'Volver',
  'settings.hint.back': 'Volvés con {ui:back}',
  'settings.hint.nav': 'Movete con {ui:nav} · Ajustá con {ui:adjust} · Confirmá con {ui:activate}',
  'settings.section.quality': 'Calidad gráfica',
  'settings.section.camera': 'Cámara',
  'settings.section.audio': 'Audio',
  'settings.section.subtitles': 'Subtítulos',
  'settings.section.accessibility': 'Accesibilidad',
  'settings.camera.sensitivity': 'Sensibilidad del ratón',
  // --- Entrada de ratón (issue #163): off por defecto, opt-in aquí. --------
  'settings.mouse.toggle': 'Ratón (juego)',
  'settings.audio.master': 'Volumen maestro',
  'settings.audio.ambient': 'Volumen ambiente',
  // Música (issue #181): capa aparte del bus ambiente; 0 = apagada.
  'settings.audio.music': 'Volumen de música',
  'settings.audio.mechanic': 'Volumen mecánico',
  'settings.audio.ui': 'Volumen de interfaz',
  'settings.value.percent': '{value} %',
  'settings.subtitles.toggle': 'Subtítulos',
  'settings.subtitleSize': 'Tamaño del texto',
  'settings.subtitleSize.small': 'Chico',
  'settings.subtitleSize.normal': 'Normal',
  'settings.subtitleSize.large': 'Grande',
  'settings.toggle.on': 'Activado',
  'settings.toggle.off': 'Desactivado',
  'settings.accessibility.colorblind': 'Modo daltónico',
  'settings.accessibility.reduceAberration': 'Reducir aberración cromática',
  'settings.colorblind.preview': 'Vista previa de bandas (texto, color y trama)',
  'settings.colorblind.band.baja': 'Banda baja',
  'settings.colorblind.band.media': 'Banda media',
  'settings.colorblind.band.alta': 'Banda alta',
  // --- Visión Esquemática (SPEC 04 §4 / RF-022 · RF-106, issue #124):
  // --- un interruptor por capa de revelado + «reducir parpadeo». ---------
  'settings.section.vision': 'Visión esquemática',
  'settings.vision.revealLayers': 'Capas de revelado',
  'settings.vision.layer.cables': 'Cables',
  'settings.vision.layer.pipes': 'Tuberías',
  'settings.vision.layer.vision-cone': 'Conos de visión',
  'settings.vision.layer.light-volume': 'Volúmenes de luz',
  'settings.accessibility.reduceFlicker': 'Reducir parpadeo',
  // --- Desincronización (RF-108, SPEC 11 §3 / issue #20 parte 5) ----------
  'desync.title': 'DESINCRONIZACIÓN',
  'desync.subtitle': 'Desarme armónico… recalibrando desde el último punto de control',
} as const;

/** Catalog key union — `t` only accepts keys present in the dictionary. */
export type TranslationKey = keyof typeof ES_AR_DICTIONARY;
