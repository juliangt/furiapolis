# ETAPA 02 — Controlador de personaje y cámara

**Tamaño:** M · **Depende de:** — (puede hacerse en paralelo con E01) · **Spec:** [06](../spec/06-personaje-camara-input.md)

## Objetivo

Kael se mueve y la cámara orbital funciona sobre el scaffold (BaseActor + Rapier), con input normalizado teclado/gamepad.

## Alcance

**Incluye:** `core/input` (normalización de acciones), `Player` sobre BaseActor con cápsula, parámetros de SPEC 06, cámara orbital con colisión, estados grounded/airborne, kill volumes, step offset.
**No incluye:** Diapasón, animaciones finales del modelo Kael (placeholder humanoide), gravedad alterada.

## Tareas

- [ ] Módulo `core/input` con acciones semánticas y soporte gamepad.
- [ ] `player.config.ts` con todos los tunables de SPEC 06.
- [ ] Entidad `Player` (cápsula Rapier, velocidad integrada, coyote/jump buffer, rotación suave).
- [ ] `CameraRig`: modo orbital de tercera persona con colisión (raycast) y clamp de pitch.
- [ ] Kill volume reutilizable + respawn genérico (sin guardado aún: respawn a punto fijo de escena de prueba).
- [ ] Escena de prueba (graybox con rampas, escalones 0.3 m, huecos) para validar sensación.

## Entregables

- Nivel de prueba jugable con movimiento/salto/cámara a 60 FPS.
- Placeholder visual de Kael (cápsula o fixture .glb del scaffold).

## DoD

1. Todos los parámetros de SPEC 06 §1.1 leen de config.
2. Colisión estable (sin atravesar ni temblar) en rampas y escalones.
3. La cámara nunca atraviesa geometría (prueba con muros finos).
4. Input gamepad = input teclado en las acciones existentes.
5. Typecheck/lint/build OK.

## Riesgos

- Sensación de control ("game feel"): reservar iteración de tuning; los números del spec son punto de partida, no destino.
