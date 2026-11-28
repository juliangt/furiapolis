# SPEC 05 — Estabilidad Armónica, Calibración, Guardado y La Balanza

> Estado: v1.2 · Fecha: 2026-11-27 · **Implementación en `main`:** ver §0 · Fuente: [GDD §5.3, §5.4, §9](../gdd_furiapolis.md) · Cubre RF-030…RF-037, RF-040…RF-044.
>
> v1.1 incorpora las reglas de muerte tal como funcionan (D-09), la semántica real de los volúmenes de daño y el detalle de la Estación de Calibración. v1.2 refleja el cierre de E08–E17 y el issue #112 (válvula #8).

---

## 0. Estado de implementación

| § | Tema | Estado en `main` | Etapa |
| --- | --- | --- | --- |
| 1.1 | Fuentes de daño | implementado (vapor, zona desincronizada, descarga, haz de torreta E13, cono de Vigía E09, `heat-wave` y `boss-laser` E16) | E05–E16 |
| 1.2 | Curvas de feedback | hecho salvo las sombras alargadas — **aplazadas**, decisión pendiente en #133 | — |
| 1.3 | Muerte y respawn | implementado | E02, E05 |
| 2 | Estación de Calibración | implementado — asset Blender real y prompt de interacción desde E08 | E05, E08 |
| 3 | Guardado | implementado | E05 |
| 4.1–4.2 | Válvula, pantalla de Balanza y aplicación de la matriz | hecho (E08 + E09/E13: conteos de Vigías/torretas consumen la matriz; válvula #8 desde #112) | E08 |
| 4.3 | Finales | hecho (lógica E05, escenas E17, alcanzables en partida real desde #112) | E17 |

---

## 1. Estabilidad Armónica (salud)

- Rango interno 0–100. **Sin números en pantalla**: el estado se comunica con feedback audiovisual (viñeta + aberración + latido).
- Inicia en 100. Solo se restaura en una Estación de Calibración y tras una desincronización. **No hay regeneración pasiva.**

### 1.1 Fuentes de daño (tasas por segundo salvo indicación)

| Fuente | Tasa inicial | Tunable | Notas | Estado |
| --- | --- | --- | --- | --- |
| Zona desincronizada (volumen) | 5/s | 3–10 | Anulada 8 s por Pulso | hecho |
| Chorro de vapor a presión | 20/s | 15–30 | Hitbox volumétrico visible | hecho; ciclo on/off usado en N2 (6 chorros escalonados, E10 parte 5) y sandbox |
| Descarga eléctrica (bobina/riel) | 30 por contacto | 20–40 | Recarga de 1 s entre aplicaciones | hecho |
| Haz de Torreta Reflectora | 25/s | 15–35 | Drenaje mientras el haz toca | hecho (E13): la Torreta registra `turret-beam` en el registro compartido de volúmenes de daño solo mientras su haz intersecta la cápsula |
| Cono de detección sostenido (Vigía) | 15/s tras alerta | 10–25 | Solo mientras el cono mantiene al jugador | hecho (E09) |
| Anillo de calor del jefe (`heat-wave`, F1) | 30 por contacto | 20–40 | Recarga propia entre contactos | hecho (E16) |
| Láser del núcleo (`boss-laser`, F2/F3) | drenaje continuo | tunable | Oculto tras geometría inclinada (raycast) | hecho (E16) |
| Caída al vacío | respawn (no daño) | — | Ver §1.3 | hecho |

- Las tasas viven en `harmony.config.ts` y las aplica la función pura `tickHarmony`; los relojes (inmunidad del Pulso, contacto eléctrico) son del *store*, que los avanza cada frame.
- **Un mismo tipo de fuente no se acumula**: dos chorros de vapor simultáneos hacen el daño de uno ([SPEC 13 §4](13-fisica-plataformas-peligros.md)).

### 1.2 Umbrales y curvas de feedback (RF-030, RF-035)

| Estabilidad | Viñeta | Aberración cromática | Sombras | Latido |
| --- | --- | --- | --- | --- |
| 100–75 | ninguna | ninguna | normales | 60 bpm |
| 74–50 | sube linealmente hasta leve | 0.3 px | +10 % de longitud | 60→90 bpm lineal |
| 49–25 | sube linealmente hasta media | 0.8 px | +25 % y torsión leve | 90→130 bpm lineal |
| 24–0 | fuerte, pulsando al ritmo del latido | 1.5 px | +40 %, ángulos antinaturales | 130→170 bpm, irregular |

- La intensidad de viñeta es continua (0 → 1/3 → 2/3 → 1, con rampa lineal dentro de cada umbral); la aberración y los bpm van por tramos o rampas lineales según la tabla. Todo es una **función pura del valor actual**: monótona y reversible, sin histéresis.
- Con la Visión Esquemática activa, la viñeta y la aberración se atenúan a 0.
- **Sombras alargadas:** **aplazadas** (columna de la tabla mantenida como aspiración de diseño). El issue de decisión #133 sigue abierto: implementar el tilt de la luz clave o retirar la columna. El resto del feedback (viñeta, aberración, latido) está implementado según la tabla.
- «Reducir aberración» baja la intensidad al 50 % sin tocar la legibilidad; se persiste en Ajustes desde E19 (RF-106).

### 1.3 Muerte y respawn (D-09)

Hay dos causas y un único cauce (la misma máquina de respawn):

| Causa | Ventana sin control | Estabilidad tras respawn | Ranuras |
| --- | --- | --- | --- |
| **Caída al vacío** (`player:fell`) | 0.5 s | **no se restaura**: caer no es daño | contenido del *checkpoint* |
| **Desincronización** (`harmony:desynced` → `player:died`) | 1.2 s de «desarme armónico» | 100 | contenido del *checkpoint* |

Reglas comunes:

1. Respawn en el último *checkpoint* (Estación, o el spawn del nivel si aún no hay), con velocidad cero y la cámara reuniéndose por su propio suavizado (< 0.5 s).
2. **Los puzles ya resueltos y los latches de paso se conservan.** Solo se reinicia el estado transitorio de un puzle no resuelto (RF-138).
3. Las ranuras vuelven al contenido del *checkpoint* (RF-037). Las capturas a medio canalizar nunca se confirman.
4. La Balanza y los desbloqueos nunca retroceden.
5. Los enemigos vuelven a su patrulla inicial (E09); el punto de enganche está en `HarmonyDeathSystem`.
6. Una segunda muerte durante la ventana no reinicia la ventana.

Consecuencia para el diseño de niveles: una muestra absorbida después de la última calibración se pierde al morir, así que todo emisor necesario tras un tramo de riesgo debe tener un repetidor cercano ([SPEC 13 §10](13-fisica-plataformas-peligros.md)).

---

## 2. Estaciones de Calibración

- Prop `game.calibration-station` (altar de bronce con diapasón maestro; asset Blender real desde E08, con collider y prompt de interacción de RF-007).
- **Interacción:** pulsar `E` a menos de 2.5 m (en planta) arranca un canal **comprometido de 2 s**: soltar `E` no lo cancela; la única cancelación es morir. Mientras dura, el movimiento está bloqueado (`interacting`) y no se puede saltar. **El daño sigue corriendo** durante el canal: la restauración ocurre al final.
- Al completar: Estabilidad a 100, campana grave, y `checkpoint:requested {stationId, levelId, origin}` — de ahí salen el guardado persistente y el *snapshot* de sesión que fija el punto de respawn.
- Calibrar con la Estabilidad llena está permitido: vuelve a fijar el checkpoint.
- Cantidad: al menos 2 por nivel (inicio y pre-clímax); en la arena del jefe, 1 en la entrada y 1 central (nodo de la Fase 3).
- Visuales: latón emisivo tenue, señal de audio única, excluida del plano B/N de la Visión.

---

## 3. Guardado (checkpoint)

- Esquema, política de escritura y evolución: [SPEC 02 §4](02-requisitos-tecnicos.md). Clave `furiapolis.save.v1`.
- Se escribe al completar una calibración, al fijar un latch de puzle, al cambiar cada ajuste, al confirmar la Balanza y al entrar en un nivel (guardado de entrada). También en cada interludio y en hitos de campaña (E09b/E13).
- Contenido del checkpoint: nivel, estación, estabilidad, ranuras, desbloqueos, puzles, Balanza. **No** guarda posición libre ni estado de enemigos.
- El *snapshot* de sesión (`checkpointStore`) añade posición y yaw para el respawn, y nunca se persiste.

---

## 4. La Balanza de Furiápolis

### 4.1 Mecánica (válvula + pantalla v1 implementadas en E08 parte 4; composición diegética definitiva en E19)

- Al final de cada nivel, la **Válvula de Distribución Principal** (`game.balance-valve`) abre la pantalla de decisión (RF-104): dos palancas con las consecuencias resumidas del nivel siguiente y el cómputo actual. Confirmación en dos pasos. Irreversible (RF-044): el store no expone ninguna forma de revertir una decisión. Las válvulas #1..#7 cierran N1..N7; la **#8 (issue #112)** es distinta — ver la nota de fin de sección.
- Registro: `balance[n] = 'cristal' | 'hierro'`, n = 1..8. La decisión n moldea el nivel n+1; el nivel 1 es neutro.
- Al confirmar se emiten `balance:decision-confirmed` y `balance:effects-applied`, y se pide un nuevo checkpoint. Ese checkpoint apunta a la **entrada del nivel siguiente** (la decisión n moldea el nivel n+1); en N8, sin nivel siguiente, cae a la entrada del nivel actual — nunca sale con `stationId: null`. La captura del snapshot de respawn resuelve la posición base de spawn del nivel cuando la petición no trae `origin`.
- **Válvula #8 — compuerta de la arena (issue #112, GDD §5.4):** montada en la plataforma de entrada de N8 junto a `st-n8-01`, SIEMPRE armada (`armedOnMount`, no es válvula de fin de nivel). Su confirmación (decisión 8) abre la compuerta física del puente radial (`ArenaGate08`) y ENGAGA el jefe (`bossStore.beginFight`); mientras la compuerta está cerrada, `bossStore.tick` y `registerRegulatorDestroyed` son no-op. Ninguna partida puede llegar a Armonía Cero con menos de 8 decisiones; si `beginEnding` se invoca igualmente con <8, en DEV registra un error explícito (jamás silencio).

### 4.2 Matriz de efectos en el nivel siguiente (tunables en `balance.config.ts`)

| Parámetro del siguiente nivel | Desviar a las Torres (+1 Cristal) | Desviar al Subsuelo (+1 Hierro) |
| --- | --- | --- |
| Autómatas Vigía (cantidad de patrullas) | ×0.75 | ×1.25 |
| Torretas Reflectoras | −1 unidad | +1 unidad |
| Fugas de vapor (zonas de daño) | ×1.25 | ×0.75 |
| Plataformas móviles (velocidad de ciclo) | ×1.15 | ×0.85 |
| Puzles con timer (ventana de tiempo) | ×0.9 | ×1.1 |

- Sin decisión previa: parámetros neutros (identidad).
- Redondeo: Vigías y fugas de vapor redondean hacia abajo con Cristal y hacia arriba con Hierro, nunca por debajo de 1; las torretas no bajan de 0. Ejemplo en N4 (base: 2 spawns de Vigía, 0 spawns de torreta): Cristal → 1 Vigía y 0 torretas; Hierro → la matriz pide 3 Vigías y 1 torreta, pero los spawns definidos por nivel son el MÁXIMO → 2 Vigías (la lista de N4) y 0 torretas (N4 no tiene spawns de torreta). Desde #113 la guarnición de N4 se moldea con la decisión 3 (fin de N3), no con la 2.
- Los spawns definidos por nivel son el máximo: la Balanza activa o desactiva unidades de la lista, nunca crea otras ([SPEC 07 §6](07-enemigos.md)).
- La matriz se aplica como multiplicadores o incrementos sobre los parámetros base del nivel y nunca rompe la completabilidad (los timers mínimos garantizan la solución). Aplicación (E08 parte 5 + E09/E13): el mapeo único matriz→consumidores vive en `balanceConsumerScales` (`core/systems/balance.ts`) — velocidad de plataformas (`platform-cycle`), ventanas de tiempo/dwell y puzles con countdown (`timer-window`; escala el ciclo de 90 s de PUZ-02-C en el momento del engagement), proxy de vapor (niebla, ventana ON de chorros, emisivo de farolas) y los conteos reales de Vigías/torretas de cada guarnición (`balanceEffectsForLevel`, activa/desactiva unidades del máximo de spawns). Verifiable en la sala demo dev-only `?scene=balance&decision=cristal|hierro` y en N2.

### 4.3 Finales (resolución al derrotar al jefe)

| Cómputo (tras 8 decisiones) | Final |
| --- | --- |
| 4 Cristal / 4 Hierro | **Final del Mediador** — el Reloj se recalibra armónico; puentes abiertos entre estratos; Juan entrega el Diapasón al consejo mixto y observa el amanecer desde el Obelisco |
| ≥ 5 Cristal | **Final de la Torre de Cristal** — las torres brillan y se elevan, cortan los ascensores: utopía flotante silenciosa; el subsuelo queda en penumbra de vapor frío |
| ≥ 5 Hierro | **Final del Subsuelo de Hierro** — la energía va a fábricas y puerto; las torres se apagan una a una; nueva era industrial bajo cielo de humo |

- La tabla de verdad está implementada y probada de forma exhaustiva (las 256 secuencias posibles) en `core/systems/balance.ts`.
- La escena final se compone con el kit y los hitos existentes, más un rótulo de final y el resumen del cómputo (E17).

---

## 5. Reglas normativas adicionales

- El cómputo se muestra siempre en la pantalla de decisión («2 Cristal · 1 Hierro») y en el resumen final (RF-042).
- Morir tras confirmar la Balanza no revierte la decisión: el checkpoint posterior la contiene.
- Las consecuencias se anuncian con lenguaje diegético («las máquinas del fondo fatigarán»), sin jerga de interfaz.
