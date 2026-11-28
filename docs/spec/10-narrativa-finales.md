# SPEC 10 — Narrativa, personajes y finales

> Estado: v1.2 · Fecha: 2026-11-24 · **Implementación:** sistema completo; beats de N1 jugables (E09b, issue #41) · Fuente: [GDD §1, §4, §9](../gdd_furiapolis.md) · Cubre RF-090…RF-094. El texto final de las líneas se escribe en producción; este doc fija estructura, tono y contenido obligatorio.
>
> v1.1 añade la producción de los personajes (ninguna etapa cubría a Juan ni los canales de diálogo, y N2 ya los necesita) y define el sistema que reproduce los beats.

---

## 0. Estado de implementación

| § | Tema | Estado a E07 | Etapa |
| --- | --- | --- | --- |
| 1.1 | Juan y Diapasón (modelo, rig, animación) | **pendiente** — el jugador es una cápsula | E07d |
| 2 | Canal de Clara (`prop.voice-tube`) y de Vance (`prop.vance-screen`) | **hecho** — assets registrados y colocados en N1 (andén y subestación, E09b parte 6) | E09b |
| 3 | Beats por nivel | **N1 hecho** — motor + beats de Clara (tubo del andén) y Vance (reactivación de la subestación) jugables (E09b, issue #41); N2–N8 declaran los suyos al construirse | E09b → cada nivel |
| 4 | Los 3 finales | lógica de cómputo hecha (E05); escenas pendientes | E17 |
| 1.1 | Varga (`char.varga`, NPC riggeado) | **pendiente** | E15 |
| 1.1 | MOLOCH (`boss.moloch`) | **pendiente** | E16 |

---

## 1. Personajes (fichas de dirección y producción)

| Personaje | Rol | Canal | Voz y tono | Producción | Etapa |
| --- | --- | --- | --- | --- | --- |
| **Juan** (El Afinador) | Protagonista jugable | — (sin líneas en v1) | Pragmatismo de artesano | `char.juan`: modelo riggeado + 12 animaciones; `tool.diapason` en el antebrazo ([SPEC 06 §1.3](06-personaje-camara-input.md)) | E07d |
| **Clara** / La Voz de los Túneles | Guía y conciencia obrera; **nunca aparece físicamente** | Tubos acústicos de bronce + radio de mantenimiento | Cálida, directa, con urgencia de quien conoce las máquinas por su respiración | Sin modelo: solo el prop `prop.voice-tube` y subtítulos | E09b |
| **Oliverio Vance** / El Director de la Torre | Antagonista ambiguo; ofrece orden y accesos | Pantallas monocromáticas gigantes en fachadas | Frío burocrático elevado a liturgia; habla en cifras y promesas | Sin modelo: prop `prop.vance-screen` y subtítulos | E09b |
| **El Doctor Varga** | Antagonista secundario (N7) | Presencial en su laboratorio + altavoces | Obsesivo, grandilocuente, con arrepentimiento filtrado | `char.varga`: NPC riggeado (25.000 tris), sin combate; pose y `idle` | E15 |
| **MOLOCH-DEL-PLATA** | El Corazón; no habla: **resuena** | Latidos + interferencia en tubos | Sin texto (salvo 3 líneas de «resonancia» en F3, opcionales) | `boss.moloch` (núcleo + 4 anillos) | E16 |

### 1.1 Reglas de interpretación (D-12)

- **Sin voces grabadas.** Un personaje «habla» mediante subtítulos sobre una firma sonora sintética breve (murmullo grave para Vance, tono cálido para Clara) que marca cuándo suena una línea. **Implementado (E09b, issue #41 parte 4):** `core/audio/murmur.ts` (plan puro `murmurPlan` + `MurmurScheduler`, patrón `heartbeat.ts`) — un murmullo de sílabas bajo cada línea mostrada, con timbre por canal en `VOICE_MURMUR_CONFIG` (`core/config/audio.config.ts`: Clara triángulo ~196 Hz cálido con armónico de octava y lowpass 1100; Vance sierra ~92 Hz grave con lowpass 340; Varga cuadrada ~139 Hz nasal con lowpass 620). El bus `story:line-started {beatId, channel, line}` (texto resuelto) lo emite la capa de subtítulos por cada línea (inicio, autoavance y salto) y `story:beat-completed` corta la cola; la prosodía es determinista por beat (contorno sembrado con FNV-1a + mulberry32) y la cantidad de sílabas sigue la longitud de la línea dentro de la duración RF-093. Todo pasa por `engine.playTone` en el bus AMBIENT (diegético), con el gating de gesto y los volúmenes existentes.
- Sin cinemáticas de modelos hablando en v1: cada personaje usa su canal, que ya es diegético.
- Ningún beat bloquea el control más allá de la duración de su línea, y todo beat se puede saltar.

---

## 2. Canales de diálogo (normativos)

1. **Tubos acústicos** (`prop.voice-tube`): punto físico en la escena; subtítulo + firma sonora. Clara solo suena por aquí (o por radio en zonas sin tubos).
2. **Pantallas de Vance** (`prop.vance-screen`): texto monocromo sobre la pantalla + subtítulo; misma pantalla en varias fachadas.
3. **Altavoces del laboratorio** (N7): Varga, con su modelo presente.

Los dos primeros viven en `public/models/props/` con id `prop.*` ([ASSET-IDS.md](../blender/ASSET-IDS.md)). Las **Notas del Gremio** (papeles coleccionables) son opcionales, P2.

---

## 3. Beats por nivel (contenido obligatorio mínimo)

| Nivel | Beat obligatorio | Disparador | Mensaje funcional |
| --- | --- | --- | --- |
| N1 | Clara contacta a Juan por el tubo del andén; le explica absorber e inyectar | zona, al pasar junto al tubo | Tutorial diegético — **hecho (E09b parte 6)**: `beat.n1.clara-anden`, zona `zone.n1.anden` junto al tubo (excluye el spawn), 3 líneas `story.n1.clara.contacto.*` |
| N1 | Vance aparece en pantalla al activar la subestación: «La ciudad agradece el orden» | evento: `PUZ-01-C` resuelto | Presenta al antagonista y el tema — **hecho (E09b parte 6)**: `beat.n1.vance-subestacion`, evento `puzzle:PUZ-01-C` (bus `puzzle:solved` de `markPuzzleSolved`), 2 líneas `story.n1.vance.subestacion.*` |
| N2 | Clara advierte la presión de las calderas («la Usina respira mal») | zona, entrada a la sala de calderas | Urgencia del timer — **hecho (E10 parte 6)**: `beat.n2.clara-calderas`, zona `zone.n2.calderas` (carril sur junto a caldera-1, excluye el spawn), 3 líneas `story.n2.clara.presion.*` |
| N3 | Los Turnos del Vapor reconocen a Juan como «uno de los que no corta la luz» | zona | Facciones: afinador neutral |
| N4 | Vance ofrece ascensores expresos si Juan prioriza las torres (siembra la Balanza) | zona | Refuerza la decisión |
| N5 | La Junta despliega reflectores; Vance «protege la belleza» | zona | La vigilancia se vuelve explícita |
| N6 | Clara: «el Teatro era del pueblo; ahora afina a su dueño» | zona | Peso simbólico |
| N7 | Varga confronta a Juan: «¿Acaso no oyes la disonancia, Afinador?» | evento: entrar al laboratorio | Motivación del villano |
| N8 | Vance hace su último ofrecimiento antes de la arena; Clara da el visto bueno del Gremio | zona, ascenso ceremonial | Cierre de arcos |
| N8 | Secuencia de final según la Balanza (SPEC 05 §4.3) | evento: Armonía Cero | 3 escenas + rótulo |

Los interludios de mejora de ranura (fin de N2 y N5) llevan una línea de Clara por tubo. **Implementado el interludio genérico (E09b, issue #41 parte 5):** se dispara con la decisión de Balanza del nivel (`core/systems/interlude.ts` declara nivel + decisión + total de ranuras), reproduce el beat de Clara por la ruta real del motor (subtítulos + murmullo + salto con interact), cambia a la cámara scripted `confiteria` (deriva lenta, restaurada al cerrar) y muestra la tarjeta de la Confitería — `landmark.molino-aereo` aún no tiene asset (SPEC 09), así que vale la opción «tarjeta» del plan. Concede las ranuras (conteo absoluto, nunca retrocede) y persiste `slotsUnlocked` al momento; el latch del beat único evita repeticiones. Mientras solo existe N1, su entrada demo entrega 1→3; N2/N5 declararán sus entradas al entrar en el manifiesto. **Actualización (E10 parte 5, issue #11):** la entrada demo de N1 fue RETIRADA — N1 no entrega interludio (1 ranura desde el arranque, SPEC 03 §2); la entrada real activa es la de N2 (decisión 2 → `unlockedSlots: 2`) y la de N5 queda como stub pendiente de nivel.

---

## 4. Los 3 finales (contenido de escena)

1. **Mediador (4/4):** el Reloj recalibra; los puentes entre estratos se abren *(implementado, #134 A: la cara del Obelisco en escena muestra RELOJ RECALIBRADO · HORA 0 / 9)*; la luz de las torres ilumina el subsuelo sin sobrecargar las calderas; Juan entrega el Diapasón al consejo mixto; amanecer sobre el estuario desde el Obelisco.
2. **Torre de Cristal (≥5 Cristal):** las torres brillan y se elevan; los ascensores se cortan; utopía flotante silenciosa; el subsuelo queda en penumbra de vapor frío.
3. **Subsuelo de Hierro (≥5 Hierro):** la energía va a fábricas y puerto; las torres se apagan una a una; la élite desciende; las chimeneas del Riachuelo rugen bajo un cielo de humo.

Cada final dura 60–90 s: cámara scripted, rótulo del final, resumen de la Balanza y créditos. Sin assets nuevos.

---

## 5. Tono y estilo de textos

- Español rioplatense neutro, sin modismos excesivos; léxico técnico-mecánico (presión, desfase, resonancia, cota, turno).
- Vance: oraciones largas, promedios y cifras. Clara: oraciones cortas, imperativos protectores. Varga: preguntas retóricas y metalurgia del alma.
- Interfaz diegética: los textos de la Balanza usan lenguaje de válvulas y turnos, no de menú de juego.

---

## 6. Implementación del sistema (RF-094, E09b)

- **Datos:** `core/config/story.config.ts` (o el catálogo de textos, [SPEC 11 §6](11-ui-hud.md)) declara cada beat: `id`, nivel, canal, disparador, líneas (claves del catálogo) y si es único. **Implementado (E09b, issue #41):** tipos `StoryBeat`/`StoryTrigger`/`StoryChannel` en `core/systems/story.ts`, con `findInvalidStoryBeats` como guarda de que toda línea es clave del catálogo (RF-109).
- **Motor:** `core/systems/story.ts` (puro, sin three.js/React, patrón `carrier.ts`): `feedStoryEvents` (dispara por zona `trigger:entered` o evento de juego), `finishStoryBeat` (completa o salta y avanza la cola), `createStoryEngineState`/`markStoryBeatsFired` (registro de únicos sembrado desde el guardado). Antirrebote: un beat único se marca disparado AL EMPEZAR y jamás se repite (re-entrada, muerte o recarga — persistido en `SaveData.storyBeatsFired`, campo aditivo opcional, `schemaVersion` sigue en 1); los repetibles se rearman por cooldown (`cooldownS`). Encolado: los disparos simultáneos entran en cola FIFO, uno en reproducción por vez.
- **Disparadores:** de zona (`TriggerVolume`, cajas de [SPEC 13 §4](13-fisica-plataformas-peligros.md)) o de evento (`puzzle` resuelto, `level:completed`, `balance:decision-confirmed`). Antirrebote: un beat único no se repite al re-entrar en su zona ni tras morir; los repetibles llevan recarga.
- **Eventos:** `story:beat-started {beatId, channel}` y `story:beat-completed {beatId}`; la interfaz de subtítulos solo escucha el bus.
- **Subtítulos:** caja inferior con el nombre del canal («TUBO ACÚSTICO — CLARA»), duración mínima de 2 s + 1 s por cada 15 caracteres, tamaño configurable, activados por defecto (RF-093). Se saltan con la acción de interactuar. **Implementado (E09b, issue #41 parte 3):** `ui/Subtitles.tsx` escucha SOLO el bus (`story:beat-started {beatId, channel, lines}` / `story:beat-completed`, payload ampliado con las claves de línea para que la UI no lea el motor); resuelve el texto con `t()` y mide con `subtitleLineDurationMs` (`core/config/story.config.ts`, testeada). El salto (tecla E / botón X de mando) avanza la línea — o cierra el beat en la última — vía `storyStore.advanceStoryBeat()`, que completa O salta con la misma liberación de cola (SPEC 10 §1.1). Estilo por canal en `ui.css` (`.subtitles--clara-tube` bronce cálido anclado a la izquierda; `.subtitles--vance-screen` monocromo centrado; `.subtitles--varga-speaker` neutro); tamaño configurable vía `--subtitles-size`. Con `settings.subs` en OFF sigue avanzando (los beats no se atascan) pero no dibuja. Puente de verificación: botones «Narrativa» del `DebugPanel` (solo `import.meta.env.DEV`).
- **Sin bloqueo:** el control sigue salvo en los interludios y finales scripted. **Interludio (RF-088, issue #41 parte 5):** `core/store/interludeStore.ts` escucha `balance:decision-confirmed`, consulta el registro de `core/systems/interlude.ts` y, si corresponde, concede las ranuras (`expandUnlockedSlots`, `core/systems/frequency.ts`) + persiste (`saveStore.persistSnapshot`, o checkpoint de reserva `interlude:<beatId>` si aún no hay ninguno — SPEC 05 §4.1: `checkpointId` nunca null), cambia a la cámara `confiteria` (declarada en `CAMERA_CONFIG.modes`, excluida de los botones del HUD vía `interludeModeIds`), registra el beat con `storyStore.setStoryLevel` y lo dispara por el bus `interlude:beat-trigger` (convención de evento, mapeado en `storyStore`). La tarjeta (`ui/InterludeOverlay.tsx`) lee el store reactivo `active`; el cierre (completar O saltar la línea) restaura la cámara y emite `interlude:finished`. Botón dev «Narrativa: interludio Confitería» en el DebugPanel para verificar sin jugar N1.
- **Idioma:** todas las líneas son claves del catálogo; ninguna cadena escrita en componentes ni en datos de nivel (RF-109).
- **N1 de muestra (E09b parte 6):** la composición del nivel registra sus beats con `storyStore.setStoryLevel` al montar (`Level01.tsx`) y limpia el registro al desmontar; los datos viven en `level-01.data.ts` (`LEVEL_01_TRIGGER_VOLUMES` + `LEVEL_01_STORY_BEATS`, tipos `StoryBeat`). Los latches de puzzle llegan al motor por el bus: `saveStore.markPuzzleSolved` emite `puzzle:solved {puzzleId}` UNA vez por puzzle y el conductor lo mapea a `puzzle:<puzzleId>` (convención `<bus-event>:<id>`). Los props (`prop.voice-tube` en la pared sur del andén, `prop.vance-screen` en la pared norte de la subestación) van en `LEVEL_01_KIT` — el preload del nivel los recoge solos. Sesión de juego verificada: disparo por zona real, encolado FIFO (Vance espera a Clara), salto con interactuar, control no bloqueado, sin re-disparo por re-entrada/muerte/recarga (latch persistido).
