# ETAPA 20 — Optimización, QA y release

**Tamaño:** M · **Depende de:** E17 + E18 + E19 · **Spec:** [02 §1](../spec/02-requisitos-tecnicos.md)

## Objetivo

Cerrar el presupuesto técnico (60 FPS/RNF), pasar QA de campaña completa y preparar el release 0.9.

## Alcance

**Incluye:** pase de rendimiento global (instancing, code-splitting por nivel, budgets de assets), memoria/leaks en reintentos, QA scriptado (checklist de campañas), accesibilidad final, build de producción con Draco self-hosted, changelog y etiqueta.
**No incluye:** features nuevas.

## Tareas

- [ ] Auditoría de draw calls por nivel (objetivo < 1500; decoración < 50).
- [ ] Code-splitting por nivel (import dinámico) + precarga del siguiente nivel (RF-084).
- [ ] Auditoría de memoria: 10 muertes/respawn + 3 transiciones de nivel sin crecimiento sostenido.
- [ ] Draco self-hosted (decoder en `public/`) según README del repo.
- [ ] QA de campañas: 3 finales × juego completo (checklist RF por nivel), death-loop de puzles, save corrupto.
- [ ] Playtest con 3 jugadores externos: tutorial, dificultad de timers, legibilidad de sigilo.
- [ ] Accesibilidad final: daltónico, subtítulos, reducir aberración, navegación gamepad completa.
- [ ] Optimización de carga (tamaño por nivel < 40 MB; total < 250 MB).
- [ ] Build final + etiqueta `v0.9.0` + notas de release.

## Entregables

- Build de release 0.9 verificado en las 4 familias de navegador (RNF-006).

## DoD (criterios de hito M4)

1. 60 FPS a 1080p GPU media en los 8 niveles + arena.
2. RNF-001…RNF-008 verificados con evidencia (mediciones del DebugPanel).
3. QA checklist completo sin bloqueantes; bugs conocidos documentados.
4. Build final descargable y jugable de principio a fin.

## Riesgos

- Regresiones de rendimiento por art tardío: re-auditar cada nivel tras cualquier cambio de assets en esta etapa.
