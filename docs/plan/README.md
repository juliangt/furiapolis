# FURIÁPOLIS — Plan de desarrollo por etapas

> Estado: v1.2 · Fecha: 2026-11-27 · Requisitos: [docs/spec](../spec/README.md) · Assets: [docs/blender](../blender/README.md)
> **Ejecución:** las 26 etapas (E01–E20 más las intermedias E07b–E07e y E09b) están **cerradas y fusionadas** — la campaña completa es jugable de principio a fin. La tabla de §2 fue regenerada contra el estado real de issues/PRs en el issue #145.

## 1. Filosofía

- **Slice vertical:** cada etapa entrega algo jugable o verificable; nunca se acumulan sistemas «flotantes» sin uso.
- **Etapas pequeñas:** cada una cabe en una sesión de trabajo acotada, con su *Definition of Done* explícita.
- **Assets primero para lo visual:** el kit modular (E06) desbloquea los niveles; los prompts de assets se ejecutan en paralelo a las etapas de código si hay dos frentes.
- **Regla de cierre de etapa:** `typecheck + lint + test + build` sin errores, criterios de aceptación verificados, commits descriptivos **y documentación al día** (RNF-015): estado de los requisitos en [SPEC 01](../spec/01-requisitos-funcionales.md), este plan y los *checklists* de assets.
- **Numeración estable:** E01–E20 se conservan. Las etapas intermedias añadidas llevan sufijo (`E07b`…) y nada se renumera (decisión D-15).

## 2. Estado de ejecución

| Etapa | Nombre | Tamaño | Depende de | Hito | Estado | Issue · PR |
| --- | --- | --- | --- | --- | --- | --- |
| E01 | Convenciones de assets y registro | S | — | — | ✅ cerrada (22-11) | [#2](https://github.com/juliangt/furiapolis/issues/2) · [PR #22](https://github.com/juliangt/furiapolis/pull/22) |
| E02 | Controlador de personaje y cámara | M | — | — | ✅ cerrada (23-11) | [#3](https://github.com/juliangt/furiapolis/issues/3) · [PR #23](https://github.com/juliangt/furiapolis/pull/23) |
| E03 | Diapasón y sistema de frecuencias | L | E02 | — | ✅ cerrada (23-11) | [#4](https://github.com/juliangt/furiapolis/issues/4) · [PR #24](https://github.com/juliangt/furiapolis/pull/24) |
| E04 | Visión Esquemática | M | E03 | — | ✅ cerrada (23-11) | [#5](https://github.com/juliangt/furiapolis/issues/5) · [PR #25](https://github.com/juliangt/furiapolis/pull/25) |
| E05 | Estabilidad, Calibración y guardado | M | E03 | — | ✅ cerrada (23-11) | [#6](https://github.com/juliangt/furiapolis/issues/6) · [PR #26](https://github.com/juliangt/furiapolis/pull/26) |
| E06 | Kit modular v1 (20 piezas Blender) | L | E01 | — | ✅ cerrada (23-11) | [#7](https://github.com/juliangt/furiapolis/issues/7) · [PR #27](https://github.com/juliangt/furiapolis/pull/27) |
| E07 | Nivel 1 graybox jugable | L | E02–E06 | — | ✅ cerrada (23-11), con saldo: playtest externo (RF-081) | [#8](https://github.com/juliangt/furiapolis/issues/8) · [PR #28](https://github.com/juliangt/furiapolis/pull/28) |
| **E07b** | **Jugabilidad y física v1** (cámara, input, puntería, reloj de juego) | M | E07 | M1 | ✅ cerrada (23-11) | [#37](https://github.com/juliangt/furiapolis/issues/37) · [PR #43](https://github.com/juliangt/furiapolis/pull/43) |
| **E07c** | **Física de niveles** (colisión del kit, transportadores, peligros) | L | E07, E07b | M1 | ✅ cerrada (23-11) | [#38](https://github.com/juliangt/furiapolis/issues/38) · [PR #45](https://github.com/juliangt/furiapolis/pull/45) |
| **E07d** | **Personaje jugable** (Juan riggeado, Diapasón, animación) | M | E02, E03, E06 | M1 | ✅ cerrada (23-11) | [#39](https://github.com/juliangt/furiapolis/issues/39) · [PR #48](https://github.com/juliangt/furiapolis/pull/48) |
| **E07e** | **Arranque de campaña y capa de textos** | S | E07 | M1 | ✅ cerrada (23-11) | [#40](https://github.com/juliangt/furiapolis/issues/40) · [PR #49](https://github.com/juliangt/furiapolis/pull/49) |
| E08 | Nivel 1 art pass + Balanza v1 | M | E07b, E07c, E07d, E07e | **M1: slice jugable** | ✅ cerrada (23-11) | [#9](https://github.com/juliangt/furiapolis/issues/9) · [PR #50](https://github.com/juliangt/furiapolis/pull/50) |
| E09 | Autómata Vigía y sigilo v1 | L | E08 | — | ✅ cerrada (23-11) | [#10](https://github.com/juliangt/furiapolis/issues/10) · [PR #52](https://github.com/juliangt/furiapolis/pull/52) |
| **E09b** | **Sistema de narrativa** (canales, subtítulos, disparadores) | M | E07e, E08 | — | ✅ cerrada (23-11) | [#41](https://github.com/juliangt/furiapolis/issues/41) · [PR #51](https://github.com/juliangt/furiapolis/pull/51) |
| E10 | Nivel 2 Usina (inversión de fase) | L | E07c, E09b, E08 | — | ✅ cerrada (23-11) | [#11](https://github.com/juliangt/furiapolis/issues/11) · [PR #53](https://github.com/juliangt/furiapolis/pull/53) |
| E11 | Nivel 3 Diques + Sabueso (`0 Hz`, descarte de muestra) | L | E10, E07c | — | ✅ cerrada (23-11) | [#12](https://github.com/juliangt/furiapolis/issues/12) · [PR #55](https://github.com/juliangt/furiapolis/pull/55) |
| E12 | Nivel 4 Palacio de las Aguas | M | E11, E09 | — | ✅ cerrada (24-11) | [#13](https://github.com/juliangt/furiapolis/issues/13) · [PR #56](https://github.com/juliangt/furiapolis/pull/56) |
| E13 | Torreta + sombras + Nivel 5 | L | E12, E07c | **M2: slice de sigilo** | ✅ cerrada (24-11) | [#14](https://github.com/juliangt/furiapolis/issues/14) · [PR #57](https://github.com/juliangt/furiapolis/pull/57) |
| E14 | Nivel 6 Teatro (resonancia en cadena) | M | E13, E07c | — | ✅ cerrada (24-11) | [#15](https://github.com/juliangt/furiapolis/issues/15) · [PR #65](https://github.com/juliangt/furiapolis/pull/65) |
| E15 | Nivel 7 Barolo (gravedad) + Enjambre | L | E14, E11, E09b | — | ✅ cerrada (24-11) | [#16](https://github.com/juliangt/furiapolis/issues/16) · [PR #71](https://github.com/juliangt/furiapolis/pull/71) |
| E16 | Jefe MOLOCH-DEL-PLATA (3 fases) | L | E15, E07c | — | ✅ cerrada (24-11) | [#17](https://github.com/juliangt/furiapolis/issues/17) · [PR #75](https://github.com/juliangt/furiapolis/pull/75) |
| E17 | Nivel 8 + finales múltiples | L | E16, E09b | **M3: campaña completa** | ✅ cerrada (24-11) | [#18](https://github.com/juliangt/furiapolis/issues/18) · [PR #77](https://github.com/juliangt/furiapolis/pull/77) |
| E18 | Audio procedural completo | M | E03 | — | ✅ cerrada (24-11) | [#19](https://github.com/juliangt/furiapolis/issues/19) · [PR #78](https://github.com/juliangt/furiapolis/pull/78) |
| E19 | HUD/UI completa + accesibilidad | M | E08, E07e, E09b | — | ✅ cerrada (24-11) | [#20](https://github.com/juliangt/furiapolis/issues/20) · [PR #88](https://github.com/juliangt/furiapolis/pull/88) |
| E20 | Optimización, QA y release | M | E17–E19 | **M4: release 0.9** | ✅ cerrada (24-11) — presupuesto y QA de la campaña cumplidos (issue #21); los **playtests externos** y el release siguen como trabajo post-campaña | [#21](https://github.com/juliangt/furiapolis/issues/21) · [PR #93](https://github.com/juliangt/furiapolis/pull/93) |

Las filas en **negrita** son etapas intermedias añadidas en la v1.1 de este plan. Tamaños: S ≈ 1 sesión corta · M ≈ 2–3 sesiones · L ≈ 4–6 sesiones. Estado verificado contra GitHub el 27-11 (#145).

## 3. Grafo de dependencias

```text
BASE (cerradas)
E01 ─┐
E02 ─┼─► E03 ─► E04 ─► E05 ─┐
E06 ─┘                       ▼
                      E07 Nivel 1 graybox

HITO M1 — slice jugable
E07 ─┬─► E07b Jugabilidad y física v1 ─► E07c Física de niveles ─┐
     ├─► E07d Personaje jugable ──────────────────────────────────┼─► E08 N1 art + Balanza
     └─► E07e Arranque de campaña y textos ───────────────────────┘

RESTO DE LA CAMPAÑA
E08 ─► E09 Vigía/sigilo ─► E09b Narrativa ─► E10 N2 ─► E11 N3 ─► E12 N4 ─► E13 Torreta + N5
E13 ─► E14 N6 ─► E15 N7 ─► E16 Jefe ─► E17 N8 + finales

TRANSVERSALES
E03 ─► E18 Audio        E08 ─► E19 Interfaz        E17 + E18 + E19 ─► E20
```

- E07b, E07d y E07e son independientes entre sí: pueden ejecutarse en paralelo si hay más de un frente. E07c va después de E07b porque necesita el reloj de juego.
- E10 se ejecuta a continuación de E09 por orden de trabajo, no por dependencia: N2 no tiene enemigos.
- E18 y E19 pueden avanzar en paralelo con E10–E17.

## 4. Hitos

- **M1 — Slice jugable:** N1 completo con Juan animado, mundo sólido, control cerrado y primera Balanza (E07b, E07c, E07d, E07e y E08). Criterio: un jugador externo, en un build de producción, termina N1 sin ayuda y explica qué hace el Diapasón.
- **M2 — Sigilo completo:** las mecánicas de detección integradas (modelo de E09, torretas y reflectores de E13) y el ritmo de infiltración probado en N5.
- **M3 — Campaña:** los 8 niveles, el jefe y los 3 finales jugables de principio a fin (graybox + art razonable).
- **M4 — Release:** presupuesto de rendimiento cumplido en hardware real, accesibilidad mínima, QA sin bloqueantes.

## 5. Riesgos globales y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Assets Blender se retrasan y bloquean niveles | Graybox con kit siempre antes del art pass; los prompts son independientes y paralelizables |
| Rendimiento de post-procesado (Visión + PostFX) | Presupuesto medible con `DebugPanel`; confirmar en hardware real en E08 (deuda abierta de E04) |
| Complejidad del jefe (3 fases) | Prototipar con placeholders; separar anillos y núcleo; reglas físicas de [SPEC 08 §6](../spec/08-jefe-final.md) |
| Guardado inconsistente entre niveles | Esquema versionado en E05 y política de evolución ([SPEC 02 §4](../spec/02-requisitos-tecnicos.md)) |
| Scope creep narrativo | Canales diegéticos; texto solo por nivel con estructura fija ([SPEC 10](../spec/10-narrativa-finales.md)) |
| Mecánicas de niveles tardíos que dependen de física aún sin construir (anillos del jefe, escenario giratorio, pistones) | El transportador genérico y los peligros con forma se construyen en E07c, antes de cualquier nivel nuevo |
| Modelo de detección del sigilo ambiguo (la luz no entraba en la fórmula) | Decisión D-17, validada con prototipo al inicio de E09, antes de N4 y N5 |
| Personajes riggeados sin pipeline probado (Juan, Varga, enemigos) | E07d estrena el pipeline con Juan antes de que ninguna etapa dependa de un rig |
| Juego inaccesible para jugadores externos (N1 solo existía en desarrollo) | Flujo de campaña en E07e; el playtest externo es criterio de cierre de M1 |

## 6. Mantener este plan al día

1. Al cerrar una etapa: marcar sus tareas, añadir una sección «Notas de ejecución» con los desvíos, actualizar la tabla de §2 y el estado de sus requisitos en [SPEC 01](../spec/01-requisitos-funcionales.md).
2. Una etapa = un archivo `etapa-NN-nombre.md` = una issue `epic`. Los enlaces viven solo en §2 y en el archivo de la etapa.
3. Una etapa intermedia nueva usa sufijo y se inserta aquí sin renumerar; se anota en el registro de decisiones de la spec.
4. Lo que el código hace y la spec no dice se corrige en la spec en el mismo PR, o abre una issue que lo haga (regla de sincronía de [spec README](../spec/README.md)).

## 7. Índice de etapas

Cada etapa vive en `etapa-NN-nombre.md` con: estado, objetivo, dependencias, alcance, tareas, entregables, DoD, riesgos y, si está cerrada, notas de ejecución.

- [Etapa 01 — Convenciones de assets y registro](etapa-01-convenciones-assets.md)
- [Etapa 02 — Controlador de personaje y cámara](etapa-02-personaje-camara.md)
- [Etapa 03 — Diapasón y sistema de frecuencias](etapa-03-diapason-frecuencias.md)
- [Etapa 04 — Visión Esquemática](etapa-04-vision-esquematica.md)
- [Etapa 05 — Estabilidad, Calibración y guardado](etapa-05-estabilidad-guardado.md)
- [Etapa 06 — Kit modular v1 (Blender)](etapa-06-kit-modular.md)
- [Etapa 07 — Nivel 1 graybox jugable](etapa-07-nivel1-graybox.md)
- [Etapa 07b — Jugabilidad y física v1](etapa-07b-jugabilidad-fisica-v1.md) · nueva en v1.1
- [Etapa 07c — Física de niveles](etapa-07c-fisica-niveles.md) · nueva en v1.1
- [Etapa 07d — Personaje jugable](etapa-07d-personaje-juan.md) · nueva en v1.1
- [Etapa 07e — Arranque de campaña y capa de textos](etapa-07e-arranque-campana-textos.md) · nueva en v1.1
- [Etapa 08 — Nivel 1 art pass + Balanza](etapa-08-nivel1-art-balanza.md)
- [Etapa 09 — Autómata Vigía y sigilo v1](etapa-09-automata-sigilo.md)
- [Etapa 09b — Sistema de narrativa](etapa-09b-sistema-narrativa.md) · nueva en v1.1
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
