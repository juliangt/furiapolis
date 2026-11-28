# ETAPA 20 — Optimización, QA y release

**Estado:** ✅ cerrada — [#21](https://github.com/juliangt/furiapolis/issues/21) resuelta por el [PR #93](https://github.com/juliangt/furiapolis/pull/93); los playtests externos y el release siguen como trabajo post-campaña (estado verificado en el issue #145) · **Issue:** [#21](https://github.com/juliangt/furiapolis/issues/21) · **Tamaño:** M · **Depende de:** E17 + E18 + E19 · **Hito:** cierra **M4 (release 0.9)** · **Spec:** [02 §1](../spec/02-requisitos-tecnicos.md)

## Objetivo

Cerrar el presupuesto técnico (60 FPS / RNF), pasar QA de campaña completa y preparar el release 0.9.

## Alcance

**Incluye:** pase de rendimiento global (instancing, división de código por nivel, budgets de assets), memoria y fugas en reintentos, QA scriptado, accesibilidad final, build de producción con Draco autoalojado, changelog y etiqueta.
**No incluye:** features nuevas.

## Tareas (una por parte, en orden)

- [ ] Auditoría de draw calls por nivel (objetivo < 1500; decoración < 50).
- [ ] División de código por nivel (import dinámico sobre el flujo de campaña de E07e) y precarga del siguiente nivel (RF-084).
- [ ] Auditoría de memoria: 10 muertes/respawn y 3 transiciones de nivel sin crecimiento sostenido.
- [ ] Medición de rendimiento en hardware real de los 8 niveles y la arena, incluido el coste de la Visión Esquemática (deuda abierta de E04).
- [ ] Draco autoalojado (decodificador en `public/`).
- [ ] QA de campaña: 3 finales × juego completo (checklist de RF por nivel), bucles de muerte en puzles, guardado corrupto.
- [ ] Playtest con 3 jugadores externos: tutorial, dificultad de timers, legibilidad del sigilo.
- [ ] Accesibilidad final: modo daltónico, subtítulos, reducir aberración, navegación gamepad.
- [ ] Optimización de carga (peso por nivel < 40 MB; total < 250 MB).
- [ ] Build final + etiqueta `v0.9.0` + notas de release.

## Entregables

- Build de release 0.9 verificado en las 4 familias de navegador (RNF-006).

## DoD (criterios del hito M4)

1. 60 FPS a 1080p en GPU media en los 8 niveles y la arena.
2. RNF-001…RNF-008 verificados con evidencia (mediciones del panel de depuración).
3. Checklist de QA completo sin bloqueantes; bugs conocidos documentados.
4. Build final descargable y jugable de principio a fin.

## Riesgos

- **Regresiones de rendimiento por arte tardío:** re-auditar cada nivel tras cualquier cambio de assets.
