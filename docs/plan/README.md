# FURIÁPOLIS — Plan de desarrollo por etapas

> Estado: v1.0 · Fecha: 2026-11-22 · Requisitos: [docs/spec](../spec/README.md) · Assets: [docs/blender](../blender/README.md)

## 1. Filosofía

- **Slice vertical:** cada etapa entrega algo jugable o verificable; nunca se acumulan sistemas "flotantes" sin uso.
- **Etapas pequeñas:** cada una cabe en una sesión de trabajo acotada, con Definition of Done explícita.
- **Assets primero para lo visual:** el kit modular (E06) desbloquea todos los niveles; los prompts de assets se ejecutan en paralelo a las etapas de código si hay dos frentes.
- **Regla de cierre de etapa:** typecheck + lint + build sin errores, criterios de aceptación de la etapa verificados, y commits descriptivos.

## 2. Grafo de dependencias

```text
E01 Convenciones assets ─┐
E02 Personaje/cámara ────┼─► E03 Diapasón/frecuencias ─► E04 Visión ─► E05 Estabilidad/guardado ─┐
E06 Kit modular v1 ──────┘                                                                       │
                        ┌────────────────────────────────────────────────────────────────────────┘
                        ▼
        E07 Nivel 1 graybox ─► E08 Nivel 1 art + Balanza ─► E09 Vigía/sigilo
                        │                                              │
                        ▼                                              ▼
        E10 Nivel 2 Usina ─► E11 Nivel 3 Diques ─► E12 Nivel 4 Aguas ─► E13 Nivel 5 Sombras
                                                                              │
                        E14 Nivel 6 Teatro ◄──────────────────────────────────┘
                              │
        E15 Nivel 7 Barolo ─► E16 Jefe MOLOCH ─► E17 Nivel 8 + finales
                                                       │
        E18 Audio completo ─► E19 UI/accesibilidad ─► E20 Optimización/QA/release
```

Las etapas E18–E19 pueden ejecutarse en paralelo con E10–E15 si hay más de un frente de trabajo.

## 3. Resumen de etapas

| Etapa | Nombre | Tamaño | Depende de | Hito |
| --- | --- | --- | --- | --- |
| E01 | Convenciones de assets y registro | S | — | — |
| E02 | Controlador de personaje y cámara | M | — | — |
| E03 | Diapasón y sistema de frecuencias | L | E02 | — |
| E04 | Visión Esquemática | M | E03 | — |
| E05 | Estabilidad, Calibración y guardado | M | E03 | — |
| E06 | Kit modular v1 (20 piezas Blender) | L | E01 | — |
| E07 | Nivel 1 graybox jugable | L | E02–E06 | — |
| E08 | Nivel 1 art pass + Balanza v1 | M | E07 | **M1: slice jugable completo** |
| E09 | Autómata Vigía y sigilo v1 | L | E08 | — |
| E10 | Nivel 2 Usina (inversión de fase) | L | E09 | — |
| E11 | Nivel 3 Diques (plataformas) + Sabueso | L | E10 | — |
| E12 | Nivel 4 Palacio de las Aguas | M | E11 | — |
| E13 | Torreta + sombras + Nivel 5 | L | E12 | **M2: slice de sigilo** |
| E14 | Nivel 6 Teatro (resonancia en cadena) | M | E13 | — |
| E15 | Nivel 7 Barolo (gravedad) + Enjambre | L | E14 | — |
| E16 | Jefe MOLOCH-DEL-PLATA (3 fases) | L | E15 | — |
| E17 | Nivel 8 + finales múltiples | L | E16 | **M3: campaña completa** |
| E18 | Audio procedural completo | M | E03 | — |
| E19 | HUD/UI completa + accesibilidad | M | E08 | — |
| E20 | Optimización, QA y release | M | E17–E19 | **M4: release 0.9** |

Tamaños: S ≈ 1 sesión corta · M ≈ 2–3 sesiones · L ≈ 4–6 sesiones (calibrar con la realidad del equipo).

## 4. Hitos

- **M1 — Slice jugable:** N1 completo (tutorial, puzles, art pass, primera Balanza). Criterio: un jugador externo termina N1 sin ayuda y entiende el Diapasón.
- **M2 — Sigilo completo:** las 3 mecánicas enemigas de detección integradas y el ritmo de infiltración probado en N5.
- **M3 — Campaña:** los 8 niveles, jefe y 3 finales jugables de principio a fin (graybox+art razonable).
- **M4 — Release:** presupuesto de rendimiento cumplido, accesibilidad mínima, QA sin bloqueantes.

## 5. Riesgos globales y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Assets Blender se retrasan y bloquean niveles | Graybox con kit básico siempre antes del art pass; los prompts de assets son independientes y paralelizables |
| Rendimiento de post-procesado (Visión + PostFX) | E04 con presupuesto medible desde el día 1; DebugPanel como árbitro |
| Complejidad del jefe (3 fases) | E16 prototipa fases con placeholders antes de art; separar anillos/núcleo como entidades |
| Guardado inconsistente entre niveles | Esquema versionado en E05 (antes de construir niveles en masa); tests de schema |
| Scope creep narrativo | Canales ya diegéticos (tubos/pantallas); texto solo en producción con estructura fija (SPEC 10) |

## 6. Índice de etapas

Cada etapa vive en `etapa-NN-nombre.md` con: objetivo, dependencias, alcance, tareas, entregables, DoD, assets vinculados y riesgos.

- [Etapa 01 — Convenciones de assets y registro](etapa-01-convenciones-assets.md)
- [Etapa 02 — Controlador de personaje y cámara](etapa-02-personaje-camara.md)
- [Etapa 03 — Diapasón y sistema de frecuencias](etapa-03-diapason-frecuencias.md)
- [Etapa 04 — Visión Esquemática](etapa-04-vision-esquematica.md)
- [Etapa 05 — Estabilidad, Calibración y guardado](etapa-05-estabilidad-guardado.md)
- [Etapa 06 — Kit modular v1 (Blender)](etapa-06-kit-modular.md)
- [Etapa 07 — Nivel 1 graybox jugable](etapa-07-nivel1-graybox.md)
- [Etapa 08 — Nivel 1 art pass + Balanza](etapa-08-nivel1-art-balanza.md)
- [Etapa 09 — Autómata Vigía y sigilo v1](etapa-09-automata-sigilo.md)
- [Etapa 10 — Nivel 2 Usina](etapa-10-nivel2-usina.md)
- [Etapa 11 — Nivel 3 Diques + Sabueso](etapa-11-nivel3-diques.md)
- [Etapa 12 — Nivel 4 Palacio de las Aguas](etapa-12-nivel4-aguas.md)
- [Etapa 13 — Torreta + sombras + Nivel 5](etapa-13-nivel5-sombras.md)
- [Etapa 14 — Nivel 6 Teatro](etapa-14-nivel6-teatro.md)
- [Etapa 15 — Nivel 7 Barolo + Enjambre](etapa-15-nivel7-barolo.md)
- [Etapa 16 — Jefe MOLOCH-DEL-PLATA](etapa-16-jefe-moloch.md)
- [Etapa 17 — Nivel 8 y finales](etapa-17-nivel8-finales.md)
- [Etapa 18 — Audio procedural completo](etapa-18-audio.md)
- [Etapa 19 — HUD/UI completa y accesibilidad](etapa-19-ui-accesibilidad.md)
- [Etapa 20 — Optimización, QA y release](etapa-20-optimizacion-qa.md)
