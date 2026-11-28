# SPEC 12 — Audio procedural (Web Audio API)

> Estado: v1.2 · Fecha: 2026-11-27 · **Implementación:** motor completo (E18: espacial, ambiente, stings, presupuesto de voces, pausa) + capa de música procedural (#172, apagada por defecto con volumen propio #181) · Fuente: [GDD §10](../gdd_furiapolis.md) · Cubre RF-110…RF-116. Cero bancos de audio grandes: síntesis en tiempo real que responde al valor exacto en Hz.
>
> v1.1 registra el motor v0, unifica los nombres de los estratos (D-16) y añade el audio espacial como requisito propio (RF-116). v1.2 refleja el cierre de E18 (#145).

---

## 0. Estado de implementación

| § | Tema | Estado a E07 | Etapa |
| --- | --- | --- | --- |
| 1 | Arquitectura (buses, compresor, *autoplay*) | implementado | E03 |
| 2 | Síntesis por banda con Hz exacto | implementado | E03 |
| 2 | Emisores en el mundo (atenuación + paneo) | implementado | E18 |
| 3 | Ambiente por estrato y transiciones | implementado | E18 |
| 4 | Latido de Estabilidad | implementado | E05 |
| 5 | Stings | **completa (E18):** los 13 de la lista, todos sintetizados (cero muestras) | E18 |
| 6 | Límite de voces y mezcla | **implementado (E18):** presupuesto de 24 voces con expulsión por prioridad; pausa/reloj de juego y volúmenes en vivo sin clics | E18 |

---

## 1. Arquitectura

- Módulo `core/audio`: `engine` (grafo Web Audio), `tones` (especificaciones declarativas), `heartbeat` (planificador), `hooks` (suscripción al bus de eventos y al store de ajustes).
- `AudioContext` perezoso: se crea con el primer gesto del usuario (política de *autoplay*) y reintenta `resume()` en cada gesto mientras esté suspendido. Sin Web Audio, todo se degrada a operaciones vacías.
- Grafo: `voces → buses (ambient / mechanics / ui) → master → compresor → salida`. Volúmenes por bus en ajustes (RF-113), leídos de `settingsStore`.
- Los sistemas de juego no tocan nodos de Web Audio: solo emiten eventos; `hooks` los convierte en `ToneSpec`.
- El audio respeta la pausa del juego (hecho, E18 — ver §6): `game:phase-changed → paused` detiene el latido, libera ambiente y emisores espaciales y corta el murmullo; `playing` los re-arma.

Nomenclatura: el bus del código es `mechanics`, el del guardado `mechanic` y el de la interfaz «Mecánica». Es el mismo bus.

---

## 2. Síntesis de frecuencias (regla central)

Las frecuencias del juego son graves o infrasónicas (10–120 Hz); para que sean **audibles y diferenciables** se sintetiza con armónicos y modulación, preservando el valor exacto de Hz en la relación:

| Banda | Técnica | Resultado |
| --- | --- | --- |
| Baja 10–25 Hz | Seno en `f×8` (80–200 Hz) con **AM** a la frecuencia real `f` + sub en `f×2` | Golpe grave y lento, palpable |
| Media 30–60 Hz | Triangular en `f×4` (120–240 Hz) con leve *detune* (8 cents) | Zumbido de precisión |
| Alta 70–120 Hz | Seno `f×8` (560–960 Hz) + armónico `f×16` bajo en volumen | Chillido eléctrico agudo |

- Dos muestras de la misma banda con Hz distintos suenan como notas distintas (RF-110). Todos los parámetros están en `audio.config.ts`.
- La fase invertida suena como la misma nota con la envolvente invertida y un color más oscuro (*lowpass* −200 Hz).
- **Emisores en el mundo (RF-116, hecho):** cada emisor cercano suena de forma continua con atenuación logarítmica por distancia (alcance audible 25 m) y paneo estéreo según su posición relativa a la cámara.

---

## 3. Ambiente por estrato (D-16)

Ids canónicos de estrato: `abisal`, `portuario`, `civico`, `celeste` (E18/#19 renombró los provisionales `colosal`→`civico` y `altisferico`→`celeste` en el manifiesto de niveles; los 4 presets de ambiente están data-driven en `AMBIENCE_CONFIG`, `core/config/audio.config.ts`). Cada preset = capas de drone continuas (ruido marrón generado por el motor + osciladores con AM) + eventos procedurales con intervalos aleatorios min/max. El cambio de estrato hace *crossfade* de 3 s del bus Ambiente (constante de tiempo `crossfadeS/3`, sin clics) y respeta la pausa.

| Estrato | Niveles | Capa continua | Eventos procedurales |
| --- | --- | --- | --- |
| `abisal` | N1, N2 | Drone grave (ruido marrón filtrado 60–120 Hz) + rumor de turbinas | Soplos de vapor, goteo metálico, campanas de turno lejanas |
| `portuario` | N3, N4 | Ruido rosa húmedo + sirenas de niebla (seno 110 Hz con LFO) | Lluvia fina, cuernos, cadenas de grúas, chasquido de rieles |
| `civico` | N5, N6 | Drone medio + murmullo eléctrico (50 Hz + armónicos) | Farolas, tranvías, ecos de galería, reflectores barriendo |
| `celeste` | N7, N8 | Viento (ruido con filtro variable) + silencio eléctrico tenso | Truenos, chispas de bobinas, latido del Corazón |

- Transición entre estratos: *crossfade* de 3 s del bus Ambiente.
- El Pulso de Resonancia silencia el ambiente 0.5 s (succión) antes del golpe grave (RF-114). **Hecho (E18):** el duck arranca con el inicio de la carga del pulso (`toolStore.pulseCharge`); rampa a cero en 0.1 s + silencio de 0.5 s = la carga completa de 0.6 s, así el silencio termina justo en el golpe; restauración en 1.5 s tras el golpe. Parámetros en `AMBIENCE_CONFIG.pulseDuck`; respeta la pausa.

---

## 4. Latido de Estabilidad (RF-112)

- Doble golpe sintetizado (*lub-dub*) en el bus Ambiente: seno con caída de tono (68→48 Hz y 60→42 Hz), programado con un planificador que corrige la deriva.
- Cadencia según la curva de [SPEC 05 §1.2](05-estabilidad-progreso.md): 60 → 90 → 130 → 170 bpm; en el último tramo, intervalos irregulares (±10 % el periodo, ±25 % la separación entre golpes).
- Volumen proporcional a la intensidad de viñeta: apenas audible con la Estabilidad llena, protagonista cerca de 0. Se detiene limpiamente al desincronizarse.

---

## 5. Firmas de sonido (stings)

| Sting | Síntesis | Estado |
| --- | --- | --- |
| Absorción completada | Acorde breve de la banda (raíz + quinta) | hecho |
| Canalización | Ticks que suben de tono con el progreso | hecho |
| Inyección aceptada | Ataque seco de banda + resolución ascendente | hecho |
| Rechazo | Disonancia de dos senos desafinados, 0.3 s | hecho |
| Invertir fase | Clic corto al tono de la ranura | hecho |
| Pulso de Resonancia | Golpe grave con caída 120→40 Hz | hecho |
| Calibración | Campana grave (parciales inarmónicos) | hecho |
| Desarme armónico | Par desafinado que desciende | hecho (provisional) |
| Chillido de Vigía | Par de sierras desafinadas que ascienden (contorno de alarma) + paso alto | hecho (E09; E18 la verifica) |
| Detención de torreta | Motor que decae (sierra 192→52 Hz + sub seno, paso bajo oscuro) | hecho (E18) |
| Balanza confirmada | Aire a presión (ruido del motor) + doble clac metálico (pares inarmónicos que baten) | hecho (E18) |
| Armonía Cero | Silencio de 1 s (`delayS` real del motor) → acorde mayor puro en 220 Hz | hecho (E18) |
| Bloqueo y desbloqueo del Diapasón | Ruido metálico / clic de liberación | hecho (E18) |

---

## 6. Reglas de mezcla y rendimiento

- Límite de 24 voces simultáneas; los emisores lejanos se degradan a silencio con pulso visual. **Hecho (E18):** presupuesto de voces (`VoiceBudget`, `core/audio/voiceBudget.ts`; cap `VOICE_BUDGET_CONFIG.maxVoices = 24` en `audio.config.ts`). Una "voz" = una entrada de `voices` de un `ToneSpec`/`SustainedVoiceSpec`. Política de expulsión: prioridad latido > stings > murmullo > ambiente > espacial; se roba primero la prioridad más baja y, dentro del mismo nivel, el más antiguo (FIFO); nunca se roba la misma prioridad o una superior — si aun expulsando todo lo estrictamente inferior no cabe, la petición se descarta. Los one-shots expulsados se cortan al instante; las voces sostenidas se liberan con su cola de fade.
- El audio respeta el reloj de juego (hecho, E18): en pausa el latido, el ambiente, el murmullo y los emisores espaciales se detienen/liberan vía `game:phase-changed`; ninguna suscripción de store re-arma temporizadores en pausa, y los cambios de estrato en pausa no crean voces (el `resume()` re-fadea).
- Volúmenes por bus y maestro leídos de `settingsStore` y aplicados en vivo con `setTargetAtTime` (constante `AUDIO_VOLUME_SMOOTHING_S`): cambios de ajustes sin clics (RF-113; la pantalla de Ajustes está hecha desde E19).
- Todo parámetro (ganancias, filtros, alcances) en `audio.config.ts`.
- Sin muestras en v1; si un sting requiere una textura irreproducible, se admite una muestra ≤ 200 KB (presupuesto global de audio < 2 MB, RF-115).

---

## 7. Capa de música (tango porteño, issue #172)

Decisión de enmienda: la música es **100 % procedural (cero muestras)** — RF-115 y el presupuesto < 2 MB quedan intactos; NO se añaden archivos de audio. La calidad bandoneónica se alcanza con timbres de diente de sierra filtrados (cañas) sobre secuencias de 2×4.

- **Qué es:** una capa melódica de tango porteño (bandoneón protagonista + guitarras marcato + contrabajo), con tempo de 60–140 bpm y compás de 2×4 (rejilla de corcheas: 1 compás = 4 pasos, loop = 32 pasos = 8 compases).
- **Dónde suena:** menú principal (tema identidad), interludios de la Confitería del Molino Aéreo (RF-088, milonga), N3 (docks), N5 (avenida, lamento), N6 (Teatro Colón, arreglo completo), los tres finales (`ending-mediador` / `ending-torre-cristal` / `ending-subsuelo-hierro`) y, como sabor opcional, N1 (bandoneón lejano y filtrado desde un café de la subred). NO en N2/N4/N7/N8.
- **Capa, no reemplazo (D-16 intacto):** suena ENCIMA del ambiente de estrato en el bus `ambient`, con prioridad `ambience` en el presupuesto de voces (cuenta dentro del límite de 24) y se duckea bajo el latido y el Pulso de Resonancia con los mismos tiempos del §3 (RF-114).
- **Armonía:** todas las presets usan raíz 220 Hz (La 3); los finales resuelven EN el acorde mayor puro de Armonía Cero (`harmonyZero`, §5) — el pad del final mediador es exactamente ese acorde.
- **Implementación:** presets como datos puros en `MUSIC_CONFIG` (`core/config/audio.config.ts`: tempo, raíz, loop, pistas `melody|guitar|bass` + pad sostenido, ganancias, filtro por escena); scheduler `MusicScheduler` (`core/audio/music.ts`) junto a `ambience.ts`, con matemática de agendado pura en `musicMath.ts` (beat/frecuencia/delay). Selección por nivel vía campo `music` en `LevelDefinition`; menú/interludios/finales vía bus de eventos o store (sin imports ui/ ↔ scene/). Pausa por `game:phase-changed` y `AudioContext` por gesto, igual que el resto.
