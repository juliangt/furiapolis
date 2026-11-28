# SPEC 03 — Sistema de frecuencias y Diapasón Cronométrico

> Estado: v1.2 · Fecha: 2026-11-27 · **Implementación en `main`:** ver §0 · Fuente: [GDD §5.1, §5.2](../gdd_furiapolis.md) · Cubre RF-010…RF-019, RF-050…RF-051, RF-057 y RF-058.
>
> v1.1 sustituye el modelo de «modos de operación» por el que está en producción (operaciones directas), fija la regla de `0 Hz`, añade la acción de descartar muestra y la línea de visión en la puntería.

---

## 0. Estado de implementación

| § | Tema | Estado a E07 | Etapa que lo cierra |
| --- | --- | --- | --- |
| 1 | Modelo de datos y bandas | implementado | E03 |
| 1.2 | Muestras especiales (`0 Hz`, fuera de banda) | **regla de sistema implementada (E11, #12)**: muestra `0 Hz` con banda `null` (blanca), emisor nulificador y receptores `acceptsZeroHz`; el uso en N3 llega con PUZ-03-D/ENM-02 | E11 |
| 2 | Ranuras | implementado | E03 |
| 2.1 | Descartar muestra | **implementado (E11, #12)**: `X` / D-pad ↑ → `toolStore.discardActiveSlot` + HUD destello y retícula | E11 |
| 3.1 | Absorber | implementado | E03 |
| 3.2 | Inyectar | implementado | E03 |
| 3.3 | Invertir Fase | implementado | E03 |
| 3.4 | Pulso de Resonancia | hecho — zonas anuladas (E05), autómatas paralizados (E09; Torreta 8 s y Enjambre 5 s desde #115), niebla disipada (E08) y contornos revelados (#121) | E09 |
| 4 | Puntería y legibilidad | hecho (E07b) — línea de visión y etiqueta de Hz en retícula | E07b |
| 6 | Integración y contrato del receptor | implementado | E03, E07 |

---

## 1. Modelo de datos (lógica pura en `core/systems/frequency.ts`)

```ts
type Band = 'baja' | 'media' | 'alta';
type Phase = 1 | -1;

interface FrequencySample {
  hz: number;          // valor exacto capturado, p.ej. 18.5
  phase: Phase;        // 1 normal, -1 invertida
  band: Band;          // derivado de hz
  sourceId: string;    // nodo emisor de origen (para reglas especiales)
}

type SlotState = { kind: 'locked' } | { kind: 'empty' } | { kind: 'filled'; sample: FrequencySample };

interface ReceptorEffect {
  speedScale?: number;   // multiplicador de velocidad del mecanismo
  direction?: 1 | -1;    // sentido (la fase -1 lo niega)
  targetState?: string;  // estado destino nominal (p.ej. 'wagon.depart', 'funicular.depart')
  onInjected?: string;   // id de handler declarado (sin uso: ver §6)
}

// Definición declarativa que registra el nivel
interface FrequencyNodeDef {
  id: string;                               // 'em.<nivel>.<nombre>' | 'rx.<nivel>.<nombre>'
  role: 'emisor' | 'receptor';
  bandsAccepted?: readonly Band[];          // receptores
  baseHz?: number;                          // emisores
  effectByBand?: Partial<Record<Band, ReceptorEffect>>;  // receptores: una tabla por banda
  range?: number;                           // override del alcance de interacción
}
```

Convención de ids: `em.n1.turbina`, `rx.n1.motor`. El grupo `<FrequencyNode>` se llama `FUR_<id>_anchor` para que un prop de Blender tome su lugar con `useNamedNode`.

### 1.1 Bandas

| Banda | Rango | Color | Sonido base | Tipos de mecanismo |
| --- | --- | --- | --- | --- |
| Baja | 10–25 Hz | Ámbar `#E8A33D` · trama discontinua | Golpe grave lento (sub + armónicos) | Puentes levadizos, pistones gigantes, compuertas masivas |
| Media | 30–60 Hz | Cian `#45C8D8` · trama punteada | Zumbido de precisión (triangular) | Ascensores, motores de tracción, bombas, engranajes de relojería |
| Alta | 70–120 Hz | Carmesí→Violeta `#C84B5A`→`#8A4BC8` · doble línea | Chillido eléctrico agudo | Bobinas, campos de fuerza, reflectores estroboscópicos |

- `frequency.config.ts` es la **única fuente cromática** de las bandas, en modo normal y en Visión Esquemática. Las tramas son el modo daltónico (booleano: activado o no).
- Fuera de banda (0 < Hz < 10, 25 < Hz < 30, 60 < Hz < 70, > 120): solo muestras especiales. Se muestran en blanco y los receptores estándar las rechazan (`invalid-frequency`).

### 1.2 Muestras especiales (D-08)

- **`0 Hz`** es la muestra de frenado (RF-017). Se obtiene absorbiendo un **emisor nulificador**: un nodo emisor **activo** que emite 0 Hz y se muestra en blanco (un freno dinamométrico, una masa de referencia parada). Se absorbe como cualquier otro emisor, con su mismo canal de 0.8 s.
- Solo los receptores que declaran `acceptsZeroHz: true` lo aceptan: los tramos de riel tratables de N3 ([SPEC 07 §2](07-enemigos.md)) y el receptor de bombeo de N4; todo receptor estándar lo rechaza con motivo `0hz`.
- La regla v1.0 («absorbiendo un mecanismo detenido o invirtiendo una muestra hasta anularla») queda anulada: contradecía §3.1 (no se absorbe de un mecanismo inactivo) y el sistema puro ya rechaza esa captura.
- **Fuera de banda:** la frecuencia caótica del Corazón del jefe ([SPEC 08 §4](08-jefe-final.md)). Mismo tratamiento visual en blanco.
- **Implementación (E11, issue #12):** `FrequencySample.band` es `Band | null` — `null` = muestra especial (blanca, `SPECIAL_SAMPLE_COLOR` en `frequency.config.ts`, única fuente cromática). `createCapture` de un emisor `baseHz: 0` produce banda `null` (sin fingir banda). Los receptores declaran `acceptsZeroHz: true` (prop de `FrequencyNode` + `FrequencyNodeData`): aceptan SOLO `0 Hz`; un receptor estándar la rechaza con motivo `0hz` y una muestra con banda en un receptor `acceptsZeroHz` es `band-mismatch`. `effectForBand(def, null)` no tabla efecto — el frenado lo aplica el consumidor de `frequency:injected` (ENM-02). El validador de datos (SPEC 13 §12.3) admite el emisor nulificador (hz 0, sin bandas). Guardado: `SavedSlot.band` admite `null` (schema v1 sin cambio). Sandbox `?scene=frequency`: `em.nul.1` (blanco) + `rx.zero.1`; puente `__fillSlot(0)` inyecta la muestra especial.

---

## 2. Ranuras del Diapasón

- 3 ranuras (`slot 0..2`); la 0 está disponible desde N1; la 1 se entrega al completar N2; la 2 al completar N5 (interludio de la Confitería del Molino Aéreo, [SPEC 09](09-niveles.md)). **Interludio implementado (E09b, issue #41 parte 5):** `core/systems/interlude.ts` (registro declarativo por nivel + decisión de Balanza) y `core/store/interludeStore.ts` (conductor: beat de Clara por la ruta real del motor → subtítulos/murmullo, cámara scripted `confiteria`, `expandUnlockedSlots` y persistencia inmediata de `slotsUnlocked`, restaurado al recargar). **Entrada real de N2 activa desde E10 parte 5** (decisión 2 de la Válvula #2 → `unlockedSlots: 2`); la entrada demo de N1 (que entregaba 1→3) fue retirada — N1 no tiene interludio; la de N5 está activa desde E13 (interludio montado en el nivel, RF-088 completo).
- Estado por ranura: `vacía` | `llena(FrequencySample)` | `bloqueada(hasta desbloqueo)`.
- **Ranura activa**: teclas `1/2/3`, rueda del ratón o botones de gamepad; marco destacado en HUD.
- Absorber **sobrescribe siempre la ranura activa**, haya o no ranuras libres. Una ranura bloqueada no acepta capturas.
- **Las muestras no se consumen** al inyectar: una ranura llena lo está hasta que se sobrescribe o se descarta.

### 2.1 Descartar muestra (RF-058)

- Acción nueva: vacía la ranura activa con un pulso (`X` en teclado, `D-pad ↑` en gamepad; SPEC 06 §3). Sin costo, sin cooldown.
- Feedback: la ranura destella y pasa a `vacía`; la retícula parpadea como en la inversión.
- Motivo de diseño: el Enjambre de Chispa persigue ranuras altas llenas ([SPEC 07 §4](07-enemigos.md)); sin esta acción, la única forma de «vaciar una ranura alta» es pisarla con otra banda.

---

## 3. Las 4 operaciones (sin selección de modo)

Cada operación tiene su botón y se dispara directamente (D-06). No existe un «modo actual» que haya que elegir: `toolStore.mode` y `tool:mode-changed` son solo una etiqueta informativa para HUD y audio.

### 3.1 Absorber (`LMB` / `Z` / `LT`, mantener)

| Parámetro | Valor inicial | Rango tunable |
| --- | --- | --- |
| Alcance | 12 m, medido desde Juan | 8–16 |
| Tiempo de canalización | 0.8 s | 0.5–1.5 |
| Ángulo de tolerancia de apuntado | 6° | 4–10 |
| Cancelación | instantánea, sin costo | — |

Flujo: mantener pulsado sobre un emisor activo apuntado → canalización con anillo de progreso en la retícula y tono ascendente → al completar, la muestra entra en la ranura activa. **Cancelan** (sin costo, sin commit): soltar el botón, perder el objetivo (sale del cono o del alcance), que el emisor se detenga, o morir. Mientras canaliza, Juan va al 40 % de velocidad y **no puede saltar**. No se absorbe de receptores ni de mecanismos inactivos.

### 3.2 Inyectar (`RMB` / `C` / `RT`, mantener 0.3 s)

| Parámetro | Valor inicial | Rango tunable |
| --- | --- | --- |
| Alcance | 12 m, medido desde Juan | 8–16 |
| Tiempo de cast | 0.3 s | 0.2–0.6 |
| Recarga tras inyección aceptada | 0.5 s | 0.3–1.0 |

Validación en orden (antes de empezar el cast, y otra vez al terminarlo): ① Diapasón no bloqueado (chillido) → ② el objetivo es un receptor y está en rango → ③ la ranura activa está llena → ④ el receptor no está ocupado (`busy`) → ⑤ la banda está en `bandsAccepted` y la muestra es válida (no `0 Hz`, no fuera de banda). Un fallo emite `frequency:rejected` con motivo (retícula roja + sonido de rechazo) y no aplica recarga. Soltar o perder el objetivo a mitad de cast lo cancela sin costo. Éxito → `frequency:injected`; el mecanismo aplica el efecto (con `phase -1`, `direction` se niega) y la ranura conserva su muestra.

Motivos de rechazo: `not-emitter`, `not-receptor`, `inactive-emitter`, `busy`, `band-mismatch`, `out-of-range`, `empty-slot`, `0hz`, `invalid-frequency`, `locked-diapason`, `insufficient-stability`.

### 3.3 Invertir Fase (`Q` / `LB`)

- Alterna `phase` de la ranura activa entre `1` y `-1` (sin costo). Con la ranura vacía o bloqueada no hace nada.
- Feedback: el icono de la ranura gira 180°, su borde pasa a discontinuo; clic metálico + inversión del tono.
- El receptor decide qué significa la fase invertida (elevar↔descender, atraer↔repeler, abrir↔cerrar); el sistema solo entrega la muestra.

### 3.4 Pulso de Resonancia (`R` / `RB`, mantener 0.6 s)

| Parámetro | Valor inicial | Rango tunable |
| --- | --- | --- |
| Costo de Estabilidad | 25 | 15–35 |
| Radio | 10 m | 8–14 |
| Parálisis de autómatas | 5 s | 3–8 |
| Disipación de niebla densa | 8 s | 5–12 |
| Recarga interna | 2 s | 1–4 |

- Requiere Estabilidad ≥ costo; si no, `pulse:rejected` (viñeta pulsa en rojo + sonido seco), sin costo ni recarga. Soltar antes de tiempo cancela.
- Efectos: ① **anula las zonas desincronizadas 8 s** (hecho, E05); ② paraliza autómatas en radio (E09; Vigía 5 s, Torreta 8 s y Enjambre 5 s desde #115); ③ disipa niebla densa 8 s (E08, RF-024); ④ revela 1.5 s el contorno de mecanismos interactuables (#121, `PulseReveal`).
- El Pulso **nunca toca las ranuras** (§7, caso 4): es estructural, la función que lo aplica no recibe el estado de las ranuras.
- Emite `pulse:released {origin, radius}` como evento de área genérico: cada sistema se suscribe por separado.

---

## 4. Puntería y legibilidad

Cada frame, `TargetingSystem` resuelve **un único objetivo**:

1. Rayo de apuntado desde el centro de la cámara.
2. Candidatos: todos los nodos registrados dentro del cono de 6° (distancia angular al centro de la retícula). Gana el de menor distancia angular (§7, caso 3).
3. Validación según el **tipo de objetivo**: un receptor se valida con las reglas de inyección y un emisor con las de captura. Así la retícula nunca contradice al sistema de acciones.
4. **Línea de visión (RF-057, hecho E07b):** un nodo oculto por geometría entre Juan y él no es candidato. *Raycast* de Rapier del centro de la cápsula al nodo, excluyendo al jugador.
5. **Alcance (RF-057, hecho E07b):** medido desde Juan.

Estados de la retícula (RF-101): `idle` (punto) · `hovering` (anillo con el color de banda del objetivo) · `locked-in-range` (acción en curso: arco de progreso) · `rejected` (con el motivo escrito debajo).

Complementos de legibilidad:

- Contorno de banda sobre el objetivo y etiqueta flotante con los **Hz** en emisores (RF-050; etiqueta hecha en E07b).
- Emisor: placa luminosa orientada a la cámara que se encoge al acercarse. Receptor sin alimentar: anillo que pulsa; a partir de su primera inyección aceptada, anillo fijo. Los rechazos no cambian ese estado.
- En Visión Esquemática los nodos conservan su color de banda (se excluyen del plano B/N).

---

## 5. Feedback visual y sonoro obligatorio

| Evento | Visual | Sonido |
| --- | --- | --- |
| Absorbiendo | Anillo de progreso en retícula | Ticks que suben de tono con el progreso |
| Absorbido | Destello de banda en la ranura | Acorde breve de la banda |
| Inyección aceptada | Onda de la banda recorre el receptor; el mecanismo arranca | Ataque seco + resolución ascendente |
| Rechazo | Retícula roja con el motivo | Zumbido disonante corto |
| Invertir | Icono gira; la ranura cambia de borde | Clic metálico al tono de la ranura |
| Pulso | Destello en retícula | Golpe grave |
| Pulso insuficiente | Retícula con el motivo | Sonido seco |
| Bloqueo (chillido) | HUD del Diapasón en gris con «RUIDO» | Chillido metálico del Vigía (E09) |

Los hilos de partículas del emisor al Diapasón y la onda expansiva hemisférica del Pulso son parte del *art pass* (E08).

---

## 6. Integración

- `toolStore` (estado) ← `core/systems/frequency.ts` (reglas) ← `frequency.config.ts` (tunables).
- Pipeline por frame, en este orden de montaje: `TargetingSystem` → `AbsorbSystem` → `InjectSystem` → `InvertSystem` → `PulseSystem` (`LevelFrequencySystems`).
- Emisores y receptores se registran en `frequencyNodeRegistry` al montar. El mecanismo que responde a un receptor consume su efecto y **debe devolverlo a reposo** ([SPEC 13 §7](13-fisica-plataformas-peligros.md)); el campo `onInjected` no se usa.
- El Diapasón visual (`tool.diapason`) se monta en el nodo `ForkMount` del antebrazo derecho de Juan; sus nodos `IndicatorSlot0..2` giran hacia la ranura activa (E07d).
- Audio: [SPEC 12](12-audio-procedural.md).

---

## 7. Casos borde normativos

1. Absorber un emisor que se detiene a mitad de canalización → cancelar.
2. Inyectar en un receptor ocupado → rechazo con motivo `busy`; nunca se toca la animación en curso.
3. Dos nodos solapados en el apuntado → gana el de menor distancia angular al centro de la retícula.
4. Pulso con las ranuras llenas → no altera las ranuras.
5. Morir con una canalización activa → no se confirma la captura; al respawn, las ranuras tienen el contenido del *checkpoint* (RF-037).
6. Receptor multibanda → acepta cualquiera de sus bandas; su tabla define el efecto de cada una.
7. Ranura activa bloqueada → absorber no inicia; invertir no hace nada.
8. Un mecanismo que no libera al receptor lo deja `busy` para siempre → prohibido (RF-136).
9. Nodo al otro lado de un muro → no es objetivo válido (RF-057, hecho E07b).
