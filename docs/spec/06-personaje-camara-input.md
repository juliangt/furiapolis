# SPEC 06 — Personaje, cámara e input

> Estado: v1.1 · Fecha: 2026-11-23 · **Implementación a E07:** ver §0 · Fuente: [GDD §4, §10](../gdd_furiapolis.md) · Cubre RF-001…RF-009.
>
> v1.1 corrige el mapa de input (conflicto de `RT`), documenta el esquema real de la cámara y propone el definitivo (D-04), añade los parámetros del motor que la v1.0 omitía y define la producción del personaje riggeado.

---

## 0. Estado de implementación

| § | Tema | Estado a E07 | Etapa que lo cierra |
| --- | --- | --- | --- |
| 1 | Controlador de Kael | implementado (cápsula sin modelo) | E02 |
| 1.1 | Parámetros de motor y tope de caída | hecho (E07b) — velocidad terminal de 30 m/s | E07b |
| 1.3 | Kael riggeado, Diapasón y animación | **hecho** (E07d) — assets `char.kael` y `tool.diapason` hechos y montados; resolver puro (`core/systems/animation.ts`, con tests); integración del `AnimationMixer` en el jugador (`entities/KaelModel.tsx`, fundidos 0.15–0.25 s, detección de aterrizaje, `hurt` como capa de 0.5 s sin tocar la locomoción, Diapasón en `ForkMount` con corrección de −90° en X, stridesync de `walk`/`run` — desde la issue #58 sobre mocap Mixamo retargeteado, cadencia nativa 1.66 / 2.93 m/s, acotado 0.6–2.2); Visión Esquemática con silueta de tinta; revisión en sala de pruebas (E07d parte 7): los 12 estados del controlador reproducen su clip en sandbox y N1; coste del jugador: +85 draw calls / +8,8 k tris sobre N1; asset re-exportado en issue #10 con canales de rotación reales tras el defecto del helper `key_pose` (clips verificados en el .glb y en el motor — ver notas de ejecución de E07d) | E07d |
| 2 | Cámara orbital: seguimiento y colisión | implementado | E02 |
| 2.1 | Esquema de entrada de cámara | hecho (E07b) (D-04: *pointer lock* + respaldo de arrastre central) | E07b |
| 3 | Mapa de input | hecho (E07b) — conflicto Correr/Inyectar corregido (D-05); *rebinding* en E19 | E02 → E07b |
| 4 | Interacción contextual y prompt | hecho (E07b) | E07b |

---

## 1. Kael (controlador)

- **Física:** cápsula Rapier (r 0.35 m, 1.8 m de alto) sobre un cuerpo `kinematicPosition`, movida por el `KinematicCharacterController`. La velocidad se integra en funciones puras (`entities/playerMovement.ts`) y se aplica como traslación corregida por el controlador: sin impulsos, sin fricción, sin cuerpos dinámicos ([SPEC 13 §1 y §3](13-fisica-plataformas-peligros.md)).
- Escala visual 1.8 m. Hoy el visual es una cápsula azul; el modelo `char.kael` llega en E07d (§1.3).

### 1.1 Parámetros de movimiento (tunables en `player.config.ts`)

| Parámetro | Valor inicial | Rango | Estado |
| --- | --- | --- | --- |
| Velocidad caminar | 3.2 m/s | 2.8–4.0 | hecho |
| Velocidad correr | 6.0 m/s | 5.0–7.0 | hecho |
| Aceleración en suelo | 12 m/s² | 8–16 | hecho |
| Frenado | 18 m/s² | 12–24 | hecho |
| **Control aéreo** | 100 % (misma aceleración que en suelo) | 60–100 % | hecho; desde E07b es parámetro de config (`airControlFactor`, 1.0) |
| Altura de salto | 1.2 m (impulso de 6.93 m/s) | 1.0–1.5 | hecho |
| Altura variable del salto | no: el impulso es fijo | — | decisión v1 |
| Gravedad del jugador | 20 m/s² (la integra el controlador) | 18–24 | hecho |
| **Velocidad terminal de caída** | 30 m/s | 20–40 | hecho (E07b): `terminalFallSpeedMps` en `player.config.ts` |
| Coyote time | 0.1 s | fijo | hecho |
| Jump buffer | 0.15 s | fijo | hecho |
| Rotación hacia la dirección de movimiento | 12 rad/s | 8–16 | hecho |
| Velocidad canalizando | ×0.4 | — | hecho |
| Escalón máximo (autostep) | 0.35 m; ancho mínimo 0.2 m | — | hecho |
| *Snap-to-ground* | 0.25 m | — | hecho |
| Pendiente máxima | 45° | — | hecho |
| Offset de colisión del controlador | 0.02 m | — | hecho |
| Punto de respawn respecto al *checkpoint* | +0.9 m hacia delante, +1.0 m de altura | — | hecho |

- En gravedad alterada (N7, jefe): la gravedad del jugador se escala (0.3×–2×) con transición ≤ 0.5 s; el control aéreo se mantiene proporcional (RF-054, E15).

### 1.2 Estados del controlador

`grounded` · `airborne` · `channeling` (absorción: 40 % de velocidad, sin salto) · `interacting` (movimiento bloqueado: calibración) · `dead`.

- `grounded`/`airborne` los decide el controlador cada frame. Los otros tres son un **pin externo** que un sistema fija y libera (`playerRuntime`); el pin gana siempre.
- Mientras se mueve, Kael gira hacia su dirección de movimiento (no hacia la cámara).
- El daño no interrumpe el movimiento: no hay retroceso ni aturdimiento (RF-066). `hurt` es solo animación.

### 1.3 Kael riggeado, Diapasón y animación (RF-009, E07d)

**Assets** (prompts en [docs/blender/personajes](../blender/README.md)): `char.kael` (CHR-01: ≤ 40.000 tris, armature con huesos estándar, nodos `ForkMount`, `HandL_Grip`, `HandR_Grip`, `Head_Top`, `VisorMonocle`) y `tool.diapason` (CHR-02), montado en `ForkMount`. Animaciones **in place** (sin *root motion*): el cuerpo lo mueve el controlador. `valve` (SPEC v1.0) pasa a opcional P2: la Válvula de Balanza se opera desde la superposición de interfaz.

**Clips obligatorios (12):** `idle`, `walk`, `run`, `jump`, `fall`, `land`, `absorb`, `inject`, `pulse`, `hurt`, `calibrate`, `death`.

**Máquina de animación.** Un `AnimationMixer` sobre el modelo; sin estado React por frame. Las reglas de prioridad viven en un resolver puro y testado (`core/systems/animation.ts`, E07d parte 3): estado del controlador + eventos de un frame → `{clip, mode, speed, crossfadeS, overlay}`; la integración del mixer es la parte 4. Prioridad de mayor a menor:

| Prioridad | Condición | Clip | Reproducción |
| --- | --- | --- | --- |
| 1 | Pin `dead` por desincronización | `death` | una vez (1.5 s; la ventana de respawn es de 1.2 s) |
| 2 | Pin `dead` por caída | `fall` | bucle |
| 3 | Pin `interacting` | `calibrate` | una vez, sincronizado con el canal de 2 s |
| 4 | Pulso liberado | `pulse` | una vez |
| 5 | Cast de inyección en curso | `inject` | una vez |
| 6 | Pin `channeling` | `absorb` | bucle |
| 7 | Aterrizaje (de `airborne` a `grounded` cayendo) | `land` | una vez; no bloquea el movimiento |
| 8 | `airborne` subiendo | `jump` | una vez |
| 9 | `airborne` cayendo | `fall` | bucle |
| 10 | En suelo, por encima de la velocidad de marcha | `run` | bucle |
| 11 | En suelo, en movimiento | `walk` | bucle |
| 12 | En suelo, parado | `idle` | bucle |

- `hurt` se reproduce con `harmony:damaged` sin alterar la prioridad del desplazamiento (capa aditiva si el clip se exporta así; si no, 0.5 s por encima de las prioridades 8–12).
- Transiciones con fundido de 0.15–0.25 s.
- **Sin patinado:** la velocidad de reproducción de `walk` y `run` es `velocidad real / velocidad de referencia del clip`, acotada a 0.6–2.2. Actualización issue #58: los 5 clips de locomoción son mocap Mixamo retargeteado sobre el armature de Kael; FK medida (`chr01_kael_measure_stride.py`) da cadencias nativas de **1.66 m/s** (`walk`, 1.727 m de zancada por ciclo de 1.042 s) y **2.93 m/s** (`run`, 2.077 m por ciclo de 0.708 s), así que las referencias son ahora las velocidades nativas (`ANIMATION_CONFIG.walkStrideReferenceMps` / `runStrideReferenceMps`): en crucero (3.2 / 6.0 m/s) la reproducción queda en 1.93× / 2.05×, dentro del acotado — las zancadas del mocap son reales y los cruceros del juego son deliberadamente heroicos, de modo que reproducir a 1.0 en crucero patinaría. El máximo del acotado pasa del 1.4 de emergencia (necesario solo con los clips procedurales viejos, que exigían 7.1× / 4.1×) a 2.2; el suelo en 0.6 mantiene el avance de canalización (0.77×) dentro de la guarda. El one-shot `jump` se reproduce escalado en tiempo (`jumpPlaybackSpeed` ≈ 1.44) para que el ápice del clip —recortado al despegue: el script de retarget arranca el clip en el fondo de la sentadilla, sin la anticipación— (0.50 s del mocap) coincida con el del controlador (0.35 s: √(2h/g) con h = 1.2 m y g = 20 m/s²). Corrección de revisión: la primera exportación comprimió todos los clips a 0.8× (la importación del FBX de Mixamo cambiaba el fps de la escena de 24 a 30 y el exportador convertía frames con esa tasa); los tiempos del .glb actual son los autorales. Supersede la nota E07d parte 5 (clips procedurales, referencias = crucero, acotado 0.6–1.4). La canalización en movimiento (40 % de velocidad, §1.2) sigue reproduciendo la locomoción sincronizada en lugar de `absorb` (pose plantada que deslizaría); desviación documentada de la tabla §1.3.
- Diapasón: sus nodos `IndicatorSlot0..2` giran hacia la ranura activa. Opcional: `VisorMonocle` abatido al activar la Visión Esquemática.
- En Visión Esquemática, Kael recibe contorno blanco y relleno negro (SPEC 04 §3).
- LOD1 (≤ 20.000 tris) queda para E20.

---

## 2. Cámara orbital

| Parámetro | Valor inicial | Estado |
| --- | --- | --- |
| Distancia | 4.5 m (máx. 6 m) | hecho |
| Distancia mínima por preferencia | 2.5 m | hecho |
| Suelo absoluto por colisión | 0.5 m (un muro fino puede exigir más acercamiento) | hecho |
| Margen contra la superficie golpeada | 0.2 m | hecho |
| Altura objetivo | 1.6 m sobre los pies | hecho |
| Offset de hombro derecho | +0.35 m | hecho |
| FOV | 60° (55° en Visión Esquemática: P2, pendiente) | parcial |
| Sensibilidad del ratón | 0.12 rad/px (ajustable 0.05–0.25; aún sin ajuste en interfaz) | parcial |
| Stick derecho | 3 rad/s a máxima desviación | hecho |
| Pitch | −65° a +55° | hecho |
| Suavizado | exponencial, α = 12/s, independiente del framerate | hecho |
| Colisión | *raycast* de Rapier del pivote hacia la cámara, excluyendo al jugador; solo acerca, nunca aleja; retroceso suavizado | hecho |

- La cámara no rota sola: Kael gira hacia su dirección de movimiento y el movimiento es relativo a la cámara. El pivote sigue al jugador con suavizado, también en el respawn (un barrido rápido en lugar de un corte).
- La alineación de cámara al apuntar que preveía la v1.0 queda descartada: el jugador es dueño de la cámara.
- Los modos `cinematic`, `surveillance` y `orbit` del scaffold siguen disponibles; la transición entre modos es un remonte sin fundido (pendiente para cinemáticas, E17).

### 2.1 Esquema de entrada de cámara (D-04, implementado en E07b)

- **Problema original:** la cámara orbitaba mientras se **arrastraba con cualquier botón del puntero**; `LMB` y `RMB` son Absorber e Inyectar, así que mantener el botón sobre un objetivo y mover el ratón giraba la cámara, sacaba el nodo del cono de 6° y cancelaba la canalización o el cast.
- **Esquema implementado (D-04):** **ratón libre con *pointer lock*.** Un clic en el lienzo captura el puntero (solo con la fase `playing`); con el puntero capturado, mover el ratón orbita sin botones (`movementX/Y` × sensibilidad) — Absorber e Inyectar ya no mueven la cámara. `Esc` libera el puntero (lo hace el propio navegador) y esa misma salida, con la fase en `playing`, pausa el juego: misma tecla, mismo gesto. Reanudar es clic sobre el lienzo: fase `playing` + recaptura del puntero.
- **Respaldo (fallback):** donde el navegador rechace o no soporte el *pointer lock* (Safari puede fallar en silencio; el navegador impone ~1,25 s de espera entre recapturas tras `Esc`), la órbita pasa a **arrastre con el botón central** (rueda pulsada). Los botones del Diapasón (`LMB`/`RMB`) nunca orbitan en este modo, y el menú contextual del lienzo se suprime. Los fallos de recaptura no repiten peticiones dentro de la ventana de espera y el juego sigue jugable desbloqueado.
- El *raycast* de puntería sigue saliendo del centro de la pantalla. El gamepad no cambia: el stick derecho orbita igual con o sin puntero capturado.
- Doble vía de `Esc`: con el puntero capturado el navegador consume el `keydown`, así que la pausa la dispara la pérdida del *lock*; si algún navegador entrega igualmente el `keydown`, el toggle del propio jugador lo hace y la deduplicación (Esc aún pulsado ⇒ el gestor no pausa) evita el doble cambio. Sin *lock*, el manejo previo de `Esc` (RF-137) funciona igual que siempre.
- Validación de D-04: la sesión de juego grabada la realiza el usuario tras E07b; el esquema queda implementado y verificado con pruebas unitarias de la máquina de estados y del acumulador de órbita.

---

## 3. Mapa de input

| Acción | Teclado / ratón | Gamepad (Xbox) |
| --- | --- | --- |
| Movimiento | `WASD` o flechas | Stick izquierdo |
| Correr | `Shift` (mantener) | **`B` (mantener)** |
| Saltar | `Espacio` | `A` |
| Interactuar | `E` | `X` |
| Absorber | `LMB` o `Z` (mantener) | `LT` (mantener) |
| Inyectar | `RMB` o `C` (mantener) | `RT` (mantener) |
| Invertir fase | `Q` | `LB` |
| Pulso de Resonancia | `R` (mantener 0.6 s) | `RB` (mantener) |
| Ranura activa | `1` / `2` / `3` o rueda | `D-pad ←/→`, `Y` cicla |
| Descartar muestra | `X` | `D-pad ↑` |
| Visión Esquemática | `V` | `L3` (clic) |
| Pausa | `Esc` | `Start` |
| Controles (overlay) | `H` | — (solo teclado) |

- **Alternativas de teclado para Absorber/Inyectar (issue #178):** `Z` y `C` son canales alternativos a `LMB`/`RMB` y funcionan siempre — incluso con la opción de ratón desactivada (el *gate* de gameplay de ratón solo afecta a cámara, *pointer lock* y rueda; ver `core/input/mouseGate.ts`).
- **Cambio respecto a v1.0 (D-05, corregido en E07b):** Correr pasaba por «`L3` o `RT`», pero `L3` ya era Visión y `RT` es Inyectar. El código heredó el conflicto (`RT` dispara Correr e Inyectar a la vez). `B` queda para Correr y `RT` solo para Inyectar.
- **Rebinds anti-navegador (issue #70):** `Tab` dejaba de ser utilizable como input (el navegador lo consume para el recorrido de foco y bajo *pointer lock* el evento es poco fiable): `V` queda como única tecla de Visión Esquemática. Las ranuras directas `1`/`2`/`3` pasan a **`Z`/`C`/`B`** (dígitos incómodos en combate y dependientes del layout; `X` ya es Descartar, así que el set elegido evita todo conflicto con `Q`/`E`/`R`/`X`). La rueda del ratón sigue siendo el mecanismo primario de ciclado de ranura. Todas las teclas de acción viven en la fila de letras y funcionan con el *pointer lock* activo.
- **Revert de ranuras (issue #74):** las ranuras directas vuelven a **`1`/`2`/`3`** (el rebind a `Z`/`C`/`B` del issue #70 no convenció en playtests); el resto de rebinds de #70 (`V`, `H`, `X`) y la rueda como mecanismo primario quedan intactos.
- **Overlay de controles (issue #70):** ayuda-memoria completa, se abre con `H` (letra libre, sin conflictos) o desde los controles de pausa del HUD; funciona en `playing` y `paused`, muestra glifos conscientes del dispositivo con la columna del último dispositivo usado destacada ([SPEC 11 §4](11-ui-hud.md)).
- **Nuevo (RF-058):** Descartar muestra; **implementado en E11** (issue #12): acción `discardSample` en `core/input/input.config.ts` (`KeyX`, gamepad botón 12 = D-pad ↑); `scene/DiscardSystem` la consume por flanco y `toolStore.discardActiveSlot` vacía la ranura activa (no-op si está vacía o bloqueada), con destello en el HUD y parpadeo de retícula.
- `Esc` consume la pausa desde E07b (RF-105, RF-137): con el puntero capturado la dispara la pérdida del *lock*; sin capturar, el toggle del propio jugador (SPEC 06 §2.1 y SPEC 13 §11).
- Detalles de implementación (`core/input/input.config.ts`): deadzone radial de 0.15 con remapeo suave; los gatillos analógicos cuentan como pulsados por encima de 0.5; la rueda avanza una ranura por notch (abajo = siguiente); al perder el foco la ventana se limpian las teclas. Teclado, ratón y gamepad se fusionan en un único snapshot por frame.
- Los hints de acción se muestran como **glifos conscientes del dispositivo** (iconos de botón si es gamepad, teclas si es teclado), nunca como nombres de tecla escritos en el mundo ([SPEC 11 §4](11-ui-hud.md)).
*Rebinding* en ajustes: P2, post-release.

---

## 4. Interacción contextual (`E`) — implementado en E07b

- Candidatos: interactuables en radio 2.5 m (en planta) y cono frontal de 45°; gana el más cercano al centro de la cámara.
- Prompt con nombre y acción, con histéresis de 0.2 s (RF-007, RF-102): el candidato entra y sale del prompt con retardo, sin parpadeo.
- Las interacciones largas (Estación, 2 s; Válvula: pantalla propia) bloquean el movimiento. La calibración es un canal comprometido (soltar `E` no cancela: [SPEC 05 §2](05-estabilidad-progreso.md)); el resto se cancela con movimiento.
- Un único dueño del flanco de `E` por frame: el runtime de interacción decide quién consume el flanco de pulsación, de modo que dos interactuables en rango no arranquen a la vez.
- El prompt se muestra como **glifo consciente del dispositivo** (tecla o botón de gamepad según el último dispositivo usado; [SPEC 11 §4](11-ui-hud.md)).
- La Estación de Calibración de N1 está migrada al sistema general (antes respondía a `E` por radio, sin prompt ni cono). Los textos del prompt viven en `core/config/` a la espera de la capa de i18n.
