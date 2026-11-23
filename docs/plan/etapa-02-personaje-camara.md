# ETAPA 02 — Controlador de personaje y cámara

**Estado:** ✅ cerrada el 2026-11-23 · [PR #23](https://github.com/juliangt/furiapolis/pull/23), cierra la issue [#3](https://github.com/juliangt/furiapolis/issues/3) · **Tamaño:** M · **Depende de:** — · **Spec:** [06](../spec/06-personaje-camara-input.md)

## Objetivo

Kael se mueve y la cámara orbital funciona sobre el scaffold (BaseActor + Rapier), con input normalizado teclado/gamepad.

## Alcance

**Incluye:** `core/input` (normalización de acciones), `Player` sobre BaseActor con cápsula, parámetros de SPEC 06, cámara orbital con colisión, estados grounded/airborne, kill volumes, step offset.
**No incluye:** Diapasón, animaciones finales del modelo Kael (placeholder), gravedad alterada.

## Tareas

- [x] Módulo `core/input` con acciones semánticas y soporte gamepad.
- [x] `player.config.ts` con todos los tunables de SPEC 06.
- [x] Entidad `Player` (cápsula Rapier, velocidad integrada, coyote/jump buffer, rotación suave).
- [x] `CameraRig`: modo orbital de tercera persona con colisión (raycast) y clamp de pitch.
- [x] Kill volume reutilizable + respawn genérico.
- [x] Escena de prueba (graybox con rampas, escalones 0.3 m, huecos) para validar sensación.

## Entregables

- Nivel de prueba jugable con movimiento/salto/cámara a 60 FPS (`?scene=sandbox`).
- Placeholder visual de Kael (cápsula).

## DoD

1. Todos los parámetros de SPEC 06 §1.1 leen de config.
2. Colisión estable (sin atravesar ni temblar) en rampas y escalones.
3. La cámara nunca atraviesa geometría (prueba con muros finos).
4. Input gamepad = input teclado en las acciones existentes.
5. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 6 partes. El controlador es el `KinematicCharacterController` de Rapier sobre un cuerpo `kinematicPosition`; la matemática de movimiento es pura (`playerMovement.ts`).
- La cámara `orbit-player` resuelve su brazo con *raycast* y un suelo absoluto de 0.5 m para muros finos.
- **Dos decisiones quedaron en deuda y el código las heredó** (SPEC 06 v1.1, decisiones D-04 y D-05): la cámara orbita arrastrando con un botón, y en gamepad `RT` dispara Correr e Inyectar a la vez. Las cierra E07b.
- La colisión de la cámara solo ve colliders: con las piezas del kit sin colisión (E07) atraviesa muros en N1. Lo cierra E07c.
- El modelo y las animaciones de Kael no se hicieron aquí (quedaron «placeholder» sin etapa asignada hasta v1.1): los produce E07d.
