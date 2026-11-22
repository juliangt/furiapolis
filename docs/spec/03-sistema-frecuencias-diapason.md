# SPEC 03 — Sistema de frecuencias y Diapasón Cronométrico

> Estado: v1.0 · Fuente: [GDD §5.1, §5.2](../gdd_furiapolis.md) · Cubre RF-010…RF-019, RF-050…RF-051.

---

## 1. Modelo de datos (lógica pura en `core/systems/frequency.ts`)

```ts
type Band = 'baja' | 'media' | 'alta';

interface FrequencySample {
  hz: number;          // valor exacto capturado, p.ej. 18.5
  phase: 1 | -1;       // 1 normal, -1 invertida
  band: Band;          // derivado de hz
  sourceId: string;    // nodo emisor de origen (para reglas especiales)
}

interface FrequencyNodeDef {
  id: string;
  role: 'emisor' | 'receptor';
  bandsAccepted?: Band[];        // receptores: bandas que aceptan
  baseHz?: number;               // emisores: frecuencia que emiten
  effect?: ReceptorEffect;       // receptores: qué hacen con la muestra
  range?: number;                // override de rango de interacción
}

interface ReceptorEffect {
  // Semántica declarativa; cada receptor mapea estos parámetros a su comportamiento
  speedScale?: number;           // multiplicador de velocidad de mecanismo
  direction?: 1 | -1;            // sentido (con fase invertida se niega)
  targetState?: string;          // estado destino nominal (p.ej. 'open' | 'closed')
  onInjected?: string;           // id de handler declarado en el receptor
}
```

### 1.1 Bandas

| Banda | Rango | Color | Sonido base | Tipos de mecanismo |
| --- | --- | --- | --- | --- |
| Baja | 10–25 Hz | Ámbar `#E8A33D` | Golpe grave lento (sub + armónicos) | Puentes levadizos, pistones gigantes, compuertas masivas |
| Media | 30–60 Hz | Cian `#45C8D8` | Zumbido de precisión (triangular) | Ascensores, motores de tracción, bombas, engranajes de relojería |
| Alta | 70–120 Hz | Carmesí→Violeta `#C84B5A`→`#8A4BC8` | Chillido eléctrico agudo | Bobinas, campos de fuerza, reflectores estroboscópicos |

- **Fuera de banda** (0 < Hz < 10, 25 < Hz < 30, 60 < Hz < 70, > 120): solo ocurre con muestras especiales (p.ej. el Corazón del jefe). Se muestran en blanco y se tratan como "no válida para receptores estándar".
- `0 Hz` es una muestra **especial** de frenado (RF-017): se obtiene absorbiendo un mecanismo detenido o invirtiendo una muestra hasta anularla en nodos "nulificadores" (solo Sabueso/tramos de riel la usan).

## 2. Ranuras del Diapasón

- 3 ranuras (`slot 0..2`); la 0 está disponible desde N1; la 1 se desbloquea al completar N2; la 2 al completar N5 (entregadas diegéticamente en la Confitería del Molino Aéreo).
- Estado por ranura: `vacía` | `llena(FrequencySample)` | `bloqueada(hasta desbloqueo)`.
- **Ranura activa**: teclas `1/2/3` o rueda del ratón; marca visual en HUD y en el modelo del Diapasón (indicador físico que gira hacia la ranura activa).
- Con las 3 llenas, **Absorber** sobrescribe la ranura activa (nunca una inactiva).

## 3. Los 4 modos de operación

### 3.1 Absorber (`LMB`)

| Parámetro | Valor inicial | Rango tunable |
| --- | --- | --- |
| Alcance de raycast | 12 m | 8–16 |
| Tiempo de canalización | 0.8 s | 0.5–1.5 |
| Ángulo de tolerancia de apuntado | 6° | 4–10 |
| Cancelación por movimiento/rango | sí, instantánea | — |

Flujo: apuntar a emisor activo → mantener `LMB` → canalización con anillo de progreso en retícula + tono ascendente → al completar, la muestra entra en la ranura activa con destello de banda. Interrumpir (soltar/moverse fuera/rango perdido) cancela sin costo. No se puede absorber de receptores ni de mecanismos inactivos.

### 3.2 Inyectar (`RMB`)

| Parámetro | Valor inicial | Rango tunable |
| --- | --- | --- |
| Alcance | 12 m | 8–16 |
| Tiempo de cast | 0.3 s | 0.2–0.6 |
| Cooldown tras inyección | 0.5 s | 0.3–1.0 |

Validación en orden: ① ranura activa llena → ② receptor en rango y apuntado → ③ banda ∈ `bandsAccepted` → ④ Diapasón no bloqueado (chillido). Fallo → evento `frequency:rejected` con motivo y feedback (retícula roja + sonido de rechazo), sin consumo ni cooldown completo. Éxito → evento `frequency:injected { accepted: true }`; el receptor aplica su `effect` (con `phase -1` invirtiendo dirección/semántica según su tabla).

### 3.3 Invertir Fase (`Q`)

- Alterna `phase` de la ranura activa entre `1` y `-1` (toggle, sin costo).
- Feedback: el icono de la ranura gira 180° y su color se oscurece + borde discontinuo.
- Semántica por receptor: se define en su tabla (patrones: elevación↔descenso, atracción↔repulsión, abrir↔cerrar). El receptor decide; el sistema solo entrega la muestra con fase.

### 3.4 Pulso de Resonancia (`R` mantener 0.6 s)

| Parámetro | Valor inicial | Rango tunable |
| --- | --- | --- |
| Costo de Estabilidad | 25 | 15–35 |
| Radio | 10 m | 8–14 |
| Parálisis de autómatas | 5 s | 3–8 |
| Disipación de niebla densa | 8 s | 5–12 |
| Recarga interna | 2 s | 1–4 |

- Requiere Estabilidad ≥ costo; si no, feedback de insuficiencia (viñeta pulsa en rojo + sonido seco).
- Efectos: ① paraliza FSM de autómatas en radio (estado `stunned`); ② disipa niebla densa en radio (render); ③ revela 1.5 s el contorno de mecanismos interactuables (ayuda de lectura).
- Visual: onda expansiva hemisférica con líneas de contorno (estética expresionista) + golpe sonoro grave.

## 4. Targeting y legibilidad

- Un único "objetivo actual" por frame: raycast central con tolerancia angular; prioriza interactuable > emisor > receptor.
- La retícula cambia de estado (RF-101) y el objeto apuntado muestra un **contorno de banda** (color de su frecuencia) + etiqueta flotante con `Hz` en emisores.
- En Visión Esquemática, los nodos fuera del frustum no se evalúan (costo 0).

## 5. Feedback visual/sonoro obligatorio (resumen normativo)

| Evento | Visual | Sonido |
| --- | --- | --- |
| Absorbiendo | Anillo de progreso en retícula + hilos de partículas del emisor al Diapasón | Tono ascendente con el Hz del emisor |
| Absorbido | Destello de banda en ranura HUD | Acorde breve de la banda |
| Inyección OK | Onda de la banda recorre el receptor; mecanismo arranca | Ataque sonoro de la banda + mecánica sonora nueva |
| Rechazo | Retícula roja breve | Zumbido disonante corto |
| Invertir | Icono gira; muestra cambia borde | Clic metálico + inversión del tono |
| Pulso | Onda expansiva + blur radial 0.2 s | Golpe grave + silencio de ambiente 0.5 s |
| Bloqueo (chillido) | HUD del Diapasón en gris con "RUIDO" | Chillido metálico del Vigía |

## 6. Integración

- `toolStore` (estado) ← `core/systems/frequency.ts` (reglas) ← `frequency.config.ts` (tunables).
- El Diapasón visual (modelo `tool.diapason`) se acopla al antebrazo derecho de Kael; sus nodos nombrados (`IndicatorSlot0..2`) rotan según ranura activa.
- Emisores/receptores registran sus `FrequencyNodeDef` en el nivel; el sistema consulta un índice construido al cargar el nivel.
- Audio: ver [SPEC 12](12-audio-procedural.md) — cada acción y cada emisor cercano tienen voz sintética según Hz.

## 7. Casos borde normativos

1. Absorber un emisor que se detiene a mitad de canalización → cancelar absorción.
2. Inyectar en receptor cuya animación está en curso → rechazo con motivo `busy` (no rompe la animación).
3. Dos emisores solapados en apuntado → gana el de menor distancia angular al centro de retícula.
4. Pulso con ranuras llenas → no altera ranuras (solo Estabilidad).
5. Morir con canalización activa → al respawn, ranuras conservan su contenido del checkpoint.
6. Receptor con bandas múltiples (`['media','alta']`) → acepta cualquiera de ellas; su tabla define el efecto por banda.
