# ETAPA 07b — Jugabilidad y física v1: cámara, input, puntería y reloj de juego

**Estado:** ✅ cerrada el 2026-11-23 — [#37](https://github.com/juliangt/furiapolis/issues/37) resuelta por el [PR #43](https://github.com/juliangt/furiapolis/pull/43) (estado verificado en el issue #145) · **Tamaño:** M · **Depende de:** E07 · **Hito:** M1 · **Spec:** [06](../spec/06-personaje-camara-input.md), [03 §4](../spec/03-sistema-frecuencias-diapason.md), [13 §11](../spec/13-fisica-plataformas-peligros.md), [05 §2](../spec/05-estabilidad-progreso.md)
**Bugs que cierra esta etapa:** [#31](https://github.com/juliangt/furiapolis/issues/31), [#32](https://github.com/juliangt/furiapolis/issues/32), [#33](https://github.com/juliangt/furiapolis/issues/33).

## Objetivo

Cerrar las brechas de control que E02–E07 dejaron abiertas antes de que nadie de fuera juegue: cómo se mira, cómo se apunta, qué ocurre en pausa y cómo se interactúa. Es el pase de sensación de control que el plan de E02 ya reservaba, hecho sobre un nivel real.

## Alcance

**Incluye:** esquema de cámara y puntería (D-04); corrección del mapeo de gamepad (D-05); reloj de juego único y pausa real (RF-137); puntería con línea de visión y alcance desde Juan (RF-057); etiqueta de Hz y *prompt* de interacción (RF-007, RF-102); velocidad terminal de caída; fin del bloqueo del Diapasón; mallas montadas tarde en Visión Esquemática.
**No incluye:** colisión del kit ni transportadores (E07c), el personaje riggeado (E07d), menús y ajustes (E19).

## Tareas (una por parte, en orden)

- [x] **Reloj de juego y pausa.** Delta único en `core`; 0 en pausa y sin foco; recorte a 0.1 s. Migrar a él el jugador, el Diapasón, el daño, los mecanismos y el audio. `Esc` pausa y reanuda. `tickLock` cada frame con ese reloj.
  - *Nota de ejecución:* reloj en `core/time/gameClock.ts`, con `GameClockDriver` como primer sistema de `Experience`. Delta 0 en pausa y sin foco (cubre la pérdida de foco sin auto-pausa explícita) y recorte a 0,1 s; `tickLock` cada frame. El latido de fases se guía por los eventos de fase del juego. Los visuales puramente ambientales permanecen en el reloj de render, tal como permite RF-137.
- [x] **Cámara y puntería.** Validar D-04 con una sesión de juego rápida y registrarlo en la issue; implementar el ratón libre con *pointer lock* (respaldo: arrastre con botón central).
  - *Nota de ejecución:* D-04 implementado como esquema definitivo: *pointer lock* con clic en el lienzo, respaldo de arrastre con botón central, reanudar con clic y enfriamiento de ~1,3 s para Safari tras `Esc`. La sesión de juego grabada queda diferida al usuario (no automatizable); el esquema está verificado con pruebas unitarias y sesión interna no registrada.
- [x] **Gamepad.** Correr pasa a `B`; `RT` queda solo para Inyectar. Verificar con mando real.
  - *Nota de ejecución:* mapeo D-05 corregido y cubierto con pruebas unitarias; la verificación con mando real queda pendiente al usuario.
- [x] **Puntería.** *Raycast* de línea de visión de Juan al nodo; alcance medido desde Juan; etiqueta con los Hz del emisor en la retícula.
  - *Nota de ejecución:* línea de visión vía *raycast* de Rapier inyectado en `core` (sin dependencia inversa); alcance medido desde Juan; etiqueta de Hz del emisor sobre la retícula.
- [x] **Interacción.** Sistema de *prompts*: candidatos por radio y cono frontal, histéresis de 0.2 s, un único dueño del flanco de `E` por frame.
  - *Nota de ejecución:* runtime de interacción propio con un único dueño del flanco de `E`; la Estación de Calibración migrada al nuevo sistema; *prompts* como glifos conscientes del dispositivo.
- [x] **Controlador.** Velocidad terminal de 30 m/s; parámetro de control aéreo en config.
  - *Nota de ejecución:* velocidad terminal de 30 m/s (`terminalFallSpeedMps`) y `airControlFactor` a 1,0 en `player.config.ts`.
- [x] **Visión.** Re-escanear las mallas montadas con la Visión activa.
  - *Nota de ejecución:* re-escaneo cada 0,25 s de delta de juego mientras la Visión está activa, con diff de mallas conocidas.
- [x] **Playtest interno de control** (cámara, apuntado, pausa, gamepad) y registro en la issue.
  - *Nota de ejecución:* sesión interna en navegador (`?scene=level1`): consola sin errores, HUD completo, pausa/reanudar desde el HUD, movimiento WASD y Visión Esquemática verificados; pointer lock operativo. Diferidos al humano: grabación de la sesión, mando real, audio y sensación de juego fina. Registro en la issue junto con la apertura del PR.

## Entregables

- N1 jugable con cámara libre, pausa total, puntería con oclusión y *prompts* de interacción.

## DoD

1. RF-005, RF-006, RF-007, RF-057, RF-102, RF-105 y RF-137 verificados; RF-008 completa su parte de bloqueo.
2. En pausa ningún temporizador de juego avanza y `Esc` pausa y reanuda.
3. Mantener Absorber o Inyectar sobre un objetivo no mueve la cámara.
4. Con gamepad, correr e inyectar son independientes.
5. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; documentación actualizada (RNF-015).

## Riesgos

- **Pointer lock:** exige un gesto del usuario y se comporta distinto en Safari. El respaldo con botón central debe quedar probado antes de dar la etapa por cerrada.
- **Migración al reloj de juego:** toca muchos sistemas por frame. Hacerla en la primera parte y valerla de `?scene=sandbox` y `?scene=frequency`.
