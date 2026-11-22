# SPEC 06 — Personaje, cámara e input

> Estado: v1.0 · Fuente: [GDD §4, §10](../gdd_furiapolis.md) · Cubre RF-001…RF-008.

---

## 1. Kael (controlador)

- Física: cápsula Rapier (radio 0.35 m, altura 1.8 m) sobre `BaseActor`; control kinemático con velocidad integrada (no impulso por tecla).
- Escala visual 1.8 m; el modelo `char.kael` con animaciones: `idle`, `walk`, `run`, `jump`, `fall`, `land`, `absorb`, `inject`, `pulse`, `hurt`, `calibrate`, `valve`, `death`.

### 1.1 Parámetros de movimiento (tunables en `player.config.ts`)

| Parámetro | Valor inicial | Rango |
| --- | --- | --- |
| Velocidad caminar | 3.2 m/s | 2.8–4.0 |
| Velocidad correr | 6.0 m/s | 5.0–7.0 |
| Aceleración | 12 m/s² | 8–16 |
| Frenado | 18 m/s² | 12–24 |
| Altura de salto | 1.2 m | 1.0–1.5 |
| Gravedad | 20 m/s² | 18–24 |
| Coyote time | 0.1 s | fijo |
| Jump buffer | 0.15 s | fijo |
| Rotación del personaje hacia dirección de movimiento | 12 rad/s | 8–16 |

- En gravedad alterada (N7/jefe): la gravedad se escala (0.3×–2×) con lerp ≤ 0.5 s; el control aéreo se mantiene proporcional.
- Escalones: *step offset* 0.35 m (permite subir peldaños sin salto).

### 1.2 Estados del controlador

`grounded` · `airborne` · `channeling` (absorción: movimiento reducido al 40%) · `interacting` (bloquea movimiento durante calibrar/válvula) · `dead`. El daño no interrumpe el movimiento (sin knockback, RF-066).

## 2. Cámara orbital dinámica

| Parámetro | Valor inicial |
| --- | --- |
| Distancia | 4.5 m (clamp 2.5–6 al colisionar) |
| Altura objetivo | 1.6 m (hombro derecho +0.35 m) |
| FOV | 60° (Visión Esquemática 55°) |
| Sensibilidad ratón | 0.12 rad/px (ajustable 0.05–0.25) |
| Pitch clamp | −65° a +55° |
| Suavizado | exponencial α=12/s |
| Colisión | raycast esfera→mundo; recorte con amortiguación |

- La cámara no rota al personaje automáticamente: Kael gira hacia su dirección de movimiento (cámara libre estilo orbital). Apuntar con el Diapasón alinea suavemente el yaw de cámara tras 0.4 s de canalización.
- Modo cinemático (narrativa/jefe) puede tomar control con transición suave; siempre devuelve el control con fade.

## 3. Mapa de input

| Acción | Teclado/Ratón | Gamepad (Xbox layout) |
| --- | --- | --- |
| Movimiento | `WASD` | Stick izquierdo |
| Correr | `Shift` (mantener) | `L3` o `RT` (mantener) |
| Salto | `Espacio` | `A` |
| Interactuar | `E` | `X` |
| Absorber | `LMB` (mantener) | `LT` (mantener) |
| Inyectar | `RMB` | `RT` |
| Invertir fase | `Q` | `LB` |
| Pulso de Resonancia | `R` (mantener 0.6 s) | `RB` (mantener) |
| Ranura activa | `1` / `2` / `3` o rueda | `D-pad ←/→` + `Y` cicla |
| Visión Esquemática | `Tab` o `V` (toggle) | `L3` clic (toggle) |
| Pausa | `Esc` | `Start` |

- Rebinding en ajustes: P2 (post-release). El mapeo base es fijo v1.
- Input viaja por un módulo `core/input` (nuevo) que normaliza teclado/ratón/gamepad a acciones semánticas; nada de la escena lee eventos crudos del DOM.

## 4. Interacción contextual (`E`)

- Candidatos: interactuables en radio 2.5 m y cono frontal 45°. Gana el más cercano al centro de cámara.
- Histéresis de 0.2 s para evitar parpadeo del prompt (RF-102).
- Interacciones largas (Estación 2 s, Válvula: pantalla propia) bloquean movimiento; cancelables con movimiento (excepto confirmación de Balanza).
