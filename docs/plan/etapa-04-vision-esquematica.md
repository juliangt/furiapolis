# ETAPA 04 — Visión Esquemática

**Tamaño:** M · **Depende de:** E03 · **Spec:** [04](../spec/04-vision-esquematica.md)

## Objetivo

Modo Visión (`Tab`/`V`) con plano arquitectónico B/N, contornos, capas reveladas y colores de banda, dentro del presupuesto de rendimiento.

## Alcance

**Incluye:** pass de override de material + outline por profundidad/normales + transición 0.3 s + capas fantasma (cables, tuberías, conos de visión con datos placeholder) + colores de banda + opción daltónica (patrones) + toggle en config.
**No incluye:** conos reales de enemigos (E09 los conecta), niebla como trama (se hace con el sistema de niebla por estrato; versión simple aquí).

## Tareas

- [ ] Material esquemático compartido + `scene.overrideMaterial` con lista de exclusión.
- [ ] Pass de contornos (post-procesado condicionado a Visión activa).
- [ ] Uniform `uVisionMix` + transición 0.3 s.
- [ ] Sistema de "reveal layer": flag en meshes + agrupación por material.
- [ ] Colores de banda en modo normal y Visión (mismo código cromático).
- [ ] Medición de coste con DebugPanel (objetivo: +8 ms máx a 1080p, cero en modo normal).

## Entregables

- Toggle de Visión operativo en la sala de pruebas de E03 con capas de ejemplo.

## DoD

1. RF-020…RF-025 verificados (incluye cero costo con Visión apagada).
2. Silueta legible B/N; bandas distinguibles por color y patrón (daltónico).
3. Typecheck/lint/build OK.

## Riesgos

- Compatibilidad del override con InstancedMesh: validar temprano con instancias del scaffold.
