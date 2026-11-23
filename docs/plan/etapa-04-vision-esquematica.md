# ETAPA 04 — Visión Esquemática

**Estado:** ✅ cerrada el 2026-11-23 · [PR #25](https://github.com/juliangt/furiapolis/pull/25), cierra la issue [#5](https://github.com/juliangt/furiapolis/issues/5) · **Tamaño:** M · **Depende de:** E03 · **Spec:** [04](../spec/04-vision-esquematica.md)

## Objetivo

Modo Visión (`Tab`/`V`) con plano arquitectónico B/N, contornos, capas reveladas y colores de banda, dentro del presupuesto de rendimiento.

## Alcance

**Incluye:** intercambio de material esquemático + contornos + transición de 0.3 s + capas fantasma (cables, tuberías, conos de visión con datos provisionales) + colores de banda + opción daltónica (patrones) + medición de coste.
**No incluye:** conos reales de enemigos (E09), niebla como trama y disipación por Pulso (E08), interruptores por capa (E19).

## Tareas

- [x] Material esquemático compartido con lista de exclusión.
- [x] Pase de contornos (post-procesado condicionado a Visión activa).
- [x] Uniform `uVisionMix` + transición de 0.3 s.
- [x] Sistema de «reveal layer»: marca en mallas + agrupación por material.
- [x] Colores de banda en modo normal y Visión (mismo código cromático).
- [x] Medición de coste con DebugPanel (objetivo: +8 ms máx a 1080p, cero en modo normal).

## Entregables

- Toggle de Visión operativo en la sala de pruebas de E03 con capas de ejemplo.

## DoD

1. RF-020…RF-025 verificados (incluye cero costo con Visión apagada).
2. Silueta legible B/N; bandas distinguibles por color y patrón (daltónico).
3. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 6 partes más una corrección de revisión (los mecanismos de banda se excluyen del intercambio para que su color siga leyéndose).
- **No se usó `scene.overrideMaterial`:** el renderer lo aplica a todo sin poder excluir mallas. Se intercambia el material malla a malla (SPEC 04 §2).
- El contorno es un efecto propio de profundidad + normales: el `Outline` de la librería es por selección.
- Coste apagada: estructuralmente cero. Encendida: estimación de 2–4.5 ms a 1080p; **falta confirmarlo en hardware real** (el navegador de integración limita `requestAnimationFrame`).
- **Limitación conocida:** las mallas montadas con la Visión ya activa no se intercambian hasta el siguiente toggle. Antes de E09 (enemigos que aparecen) lo cierra E07b.
