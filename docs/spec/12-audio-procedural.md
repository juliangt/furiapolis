# SPEC 12 — Audio procedural (Web Audio API)

> Estado: v1.0 · Fuente: [GDD §10](../gdd_furiapolis.md) · Cubre RF-110…RF-115. Cero bancos de audio grandes: síntesis en tiempo real que responde al valor exacto en Hz.

---

## 1. Arquitectura

- Módulo `core/audio` (motor propio sobre Web Audio), iniciado tras el primer gesto del usuario (política de autoplay).
- Grafo: `fuentes → buses (Ambiente / Mecánica / UI) → bus maestro → compresor → salida`. Volúmenes por bus en ajustes (RF-113).
- El motor expone una API declarativa: `playBand(band, hz, opts)`, `startAmbient(stratum)`, `heartbeat(rate)`, `sting(id)`; los sistemas de juego no tocan nodos de Web Audio directamente.

## 2. Síntesis de frecuencias (regla central)

Las frecuencias del juego son graves/infra-sonoras (10–25 Hz) o no musicales; para que sean **audibles y diferenciables** se sintetiza con armónicos y modulación:

| Banda | Técnica | Resultado |
| --- | --- | --- |
| Baja 10–25 Hz | Seno en `f×8` (80–200 Hz) con **AM** a la frecuencia real `f` (temblor lento) + sub en `f×2` | Golpe grave y lento, palpable |
| Media 30–60 Hz | Triangular en `f×4` (120–240 Hz) con leve detune | Zumbido de precisión |
| Alta 70–120 Hz | Seno `f×8` (560–960 Hz) + armónico `f×16` bajo en volumen | Chillido eléctrico agudo |

- El **valor exacto de Hz** se preserva en la relación de armónicos: dos muestras de la misma banda con Hz distintos suenan como notas distintas (resolución de puzles por oído, RF-110).
- Volumen de un emisor: atenuación por distancia (logarítmica, alcance audible 25 m) + paneo estéreo por posición relativa a cámara.
- La fase invertida suena como la misma nota con inversión de envolvente (ataque→caída) + color más oscuro (filtro lowpass −200 Hz): distinguible pero emparentada.

## 3. Ambiente por estrato

| Estrato | Capa continua | Eventos procedurales |
| --- | --- | --- |
| Abisal (N1–N2) | Drone grave (ruido marrón filtrado 60–120 Hz) + rumble de turbinas | Soplos de vapor (ruido blanco + envolvente), goteo metálico, campanas de turno lejanas |
| Portuario (N3–N4) | Ruido rosa húmedo + sirenas de niebla (seno 110 Hz con LFO) | Lluvia fina (ruido filtrado), cuernos, cadenas de grúas, chasquido de rieles |
| Cívico (N5–N6) | Drone medio + murmullo eléctrico (50 Hz + armónicos) | Farolas zumbando, tranvías, ecos de galería, reflectores barriendo |
| Celeste (N7–N8) | Viento (ruido con filtro variable) + silencio eléctrico tenso | Truenos (ruido con envolvente larga), chispas de bobinas, latido del Corazón |

- Transición entre estratos: crossfade 3 s del bus Ambiente.
- El Pulso de Resonancia silencia el ambiente 0.5 s (succión) antes del golpe grave (RF-114).

## 4. Latido de Estabilidad (RF-112)

- Kick sintetizado (seno con pitch-drop 120→40 Hz) a cadencia: `bpm = 60 + (100 − estabilidad) × 1.1`, irregular bajo 25 (intervalos ±15% aleatorios).
- Volumen del latido crece a medida que baja la Estabilidad (a 100 es inaudible, a 25 es protagonista).

## 5. Firmas de sonido (stings) — mínimo normativo

| Sting | Síntesis |
| --- | --- |
| Absorción completada | Acorde breve de la banda (raíz + quinta de sus armónicos) |
| Inyección OK | Ataque seco de banda + "engranaje" (ruido corto con resonancia) |
| Rechazo | Disonancia de dos senos desafinados, 0.3 s |
| Chillido de Vigía | Barrido descendente 2→0.8 kHz sawtooth + ruido metálico |
| Calibración | Campana grave (senos parcialmente inarmónicos) + coro de armónicos |
| Balanza confirmada | Válvula: aire a presión + clac metálico doble |
| Detención de torreta | Motor que decae (triangular con pitch-drop) |
| Armonía Cero | Silencio total 1 s → acorde mayor puro en 220 Hz |

## 6. Reglas de mezcla y rendimiento

- Límite de voces simultáneas: 24; los emisores lejanos se degradan a "silencio con pulso visual".
- Todo parámetro (ganancias, filtros, alcance) en `audio.config.ts`.
- Sin muestras en v1; si un sting requiere textura irreproducible, se admite muestra ≤ 200 KB (presupuesto global audio < 2 MB, RF-115).
