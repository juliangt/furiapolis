# SPEC 05 — Estabilidad Armónica, Calibración, Guardado y La Balanza

> Estado: v1.0 · Fuente: [GDD §5.3, §5.4, §9](../gdd_furiapolis.md) · Cubre RF-030…RF-036, RF-040…RF-044.

---

## 1. Estabilidad Armónica (salud)

- Rango interno 0–100. **Sin números en pantalla**: el estado se comunica con feedback audiovisual (viñeta + aberración + sombras + latido).
- Inicia y restaura a 100 en cada Estación de Calibración y en cada respawn.

### 1.1 Fuentes de daño (tasas por segundo salvo indicación)

| Fuente | Tasa inicial | Tunable | Notas |
| --- | --- | --- | --- |
| Zona desincronizada (volumen) | 5/s | 3–10 | Anulada 8 s por Pulso |
| Chorro de vapor a presión | 20/s | 15–30 | Hitbox volumétrica visible |
| Descarga eléctrica (bobina/riel) | 30 por contacto | 20–40 | Cooldown de re-aplicación 1 s |
| Haz de Torreta Reflectora | 25/s | 15–35 | Drenaje rápido mientras el haz toca |
| Cono de detección sostenido (Vigía) | 15/s tras alerta | 10–25 | Solo mientras el cono mantiene al jugador |
| Caída al vacío | respawn (no daño) | — | Ver RF-004 |

- No existe regeneración pasiva. La única recuperación es la Estación de Calibración (100%) y el respawn tras Desincronización.

### 1.2 Umbrales y curvas de feedback (RF-030, RF-035)

| Estabilidad | Viñeta | Aberración cromática | Sombras | Latido |
| --- | --- | --- | --- | --- |
| 100–75 | ninguna | ninguna | normales | base 60 bpm |
| 74–50 | leve en bordes | baja (0.3 px) | +10% longitud | 60→90 bpm lineal |
| 49–25 | media | media (0.8 px) | +25% y torsión leve | 90→130 bpm |
| 24–0 | fuerte pulsante | alta (1.5 px) | +40%, ángulos antinaturales | 130→170 bpm, irregular |

- Todas las curvas son monótonas y reversibles (RF-035); parámetros en `harmony.config.ts`.
- Opción de accesibilidad "reducir aberración" (RNF-011) baja la intensidad 50% sin cambiar la legibilidad del estado.

### 1.3 Desincronización (muerte)

1. Estabilidad llega a 0 → input se desactiva, efecto de "desarme armónico" (1.2 s), pantalla breve de Desincronización (RF-108).
2. Respawn en la última Estación: Estabilidad 100, ranuras = estado del checkpoint, puzles del segmento en su estado del checkpoint, enemigos a patrulla inicial.
3. El progreso de la Balanza y desbloqueos nunca se pierden.

## 2. Estaciones de Calibración

- Prop `game.calibration-station` (altar de bronce con diapasón maestro). Interacción `E`, 2 s de animación (Kael apoya el Diapasón), restaura a 100 y guarda checkpoint.
- Al menos 2 por nivel: inicio del nivel y pre-clímax (antes del puzle final/válvula). En la arena del jefe: 1 en la entrada + 1 central (usada en la Fase 3).
- Visuales: latón emisivo tenue visible a distancia y señal única de audio (campana grave); en Visión Esquemática se marcan con icono de contorno propio.

## 3. Guardado (checkpoint)

- Esquema JSON en [SPEC 02 §4](02-requisitos-tecnicos.md); clave `furiapolis.save.v1`; escritura solo en: calibrar en Estación, confirmar Balanza, completar nivel, cambiar settings.
- Contenido del checkpoint: nivel, estación, estabilidad=100, ranuras, desbloqueos, puzles resueltos, Balanza. **No** guarda posición libre ni estado de enemigos.

## 4. La Balanza de Furiápolis

### 4.1 Mecánica

- Al final de cada nivel, la **Válvula de Distribución Principal** (`game.balance-valve`) abre pantalla de decisión (RF-104): dos palancas con las consecuencias resumidas del siguiente nivel. Confirmación en dos pasos (`E` sobre la opción + confirmar). Irreversible (RF-044).
- Registro: `balance[n] = 'cristal' | 'hierro'` para n = 1..8.

### 4.2 Matriz de efectos en el nivel siguiente (tunables en `balance.ts`)

| Parámetro del siguiente nivel | Desviar a las Torres (+1 Cristal) | Desviar al Subsuelo (+1 Hierro) |
| --- | --- | --- |
| Autómatas Vigía (cantidad de patrullas) | −25% | +25% |
| Torretas Reflectoras | −1 unidad | +1 unidad |
| Fugas de vapor (zonas de daño) | +25% en cantidad | −25% |
| Plataformas móviles (velocidad de ciclo) | +15% más rápidas (más exigente) | −15% más lentas |
| Puzles con timer (ventana de tiempo) | −10% tiempo | +10% tiempo |

- Sin decisión previa (inicio de campaña): parámetros neutros.
- La matriz se aplica como multiplicadores sobre los parámetros del nivel; nunca rompe completabilidad (los timers mínimos garantizan solución).

### 4.3 Finales (resolución al derrotar al jefe)

| Cómputo (tras 8 decisiones) | Final |
| --- | --- |
| 4 Cristal / 4 Hierro | **Final del Mediador** — el Reloj se recalibra armónico; puentes abiertos entre estratos; Kael entrega el Diapasón al consejo mixto y observa el amanecer desde el Obelisco |
| ≥ 5 Cristal | **Final de la Torre de Cristal** — las torres brillan y se elevan, cortan los ascensores: utopía flotante silenciosa; el subsuelo queda en penumbra de vapor frío |
| ≥ 5 Hierro | **Final del Subsuelo de Hierro** — la energía va a fábricas y puerto; las torres se apagan una a una; nueva era industrial bajo cielo de humo |

- La escena final se compone con el kit + hitos existentes (sin assets nuevos exclusivos) más un rótulo de final y resumen del cómputo.
- Detalle completo de beats narrativos: [SPEC 10](10-narrativa-finales.md).

## 5. Reglas normativas adicionales

- El cómputo de la Balanza se muestra siempre en la pantalla de decisión ("2 Cristal · 1 Hierro") y en el resumen final (RF-042).
- Morir tras confirmar la Balanza NO revierte la decisión (el checkpoint posterior la contiene).
- Las consecuencias del siguiente nivel se anuncian en texto de la válvula con lenguaje diegético ("las máquinas del fondo fatigarán"), sin jerga de UI.
