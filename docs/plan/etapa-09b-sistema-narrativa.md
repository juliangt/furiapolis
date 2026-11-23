# ETAPA 09b — Sistema de narrativa: canales diegéticos, subtítulos y disparadores

**Estado:** por empezar · **Issue:** [#41](https://github.com/juliangt/furiapolis/issues/41) · **Tamaño:** M · **Depende de:** E07e, E08 · **Spec:** [10](../spec/10-narrativa-finales.md), [13 §4](../spec/13-fisica-plataformas-peligros.md) · **Prompts:** [CHR-04](../blender/personajes/CHR-04-tubo-acustico.md), [CHR-05](../blender/personajes/CHR-05-pantalla-vance.md)

## Objetivo

Construir el sistema que reproduce la historia: los tubos acústicos de Clara, las pantallas de Vance, los subtítulos y los disparadores de zona y de evento. N2 ya necesita sus beats y el plan v1.0 no asignaba este sistema a ninguna etapa.

## Alcance

**Incluye:** props `prop.voice-tube` y `prop.vance-screen`; beats declarados en datos y disparados por `TriggerVolume` o por evento, con antirrebote (RF-094); subtítulos por canal (RF-093); firma sonora por personaje; interludio genérico de mejora de ranura; beats de N1.
**No incluye:** texto final de toda la campaña (cada nivel escribe los suyos al construirse), Varga presencial (E15), finales (E17), arte definitivo de subtítulos (E19).

## Tareas (una por parte, en orden)

- [ ] **Assets.** `prop.voice-tube` y `prop.vance-screen` según sus prompts; registro y `assets:verify`.
- [ ] **Reglas de beats.** Datos de `story` (id, nivel, canal, disparador, líneas por clave, único o repetible) y el motor de disparo en `core`, con tests de antirrebote.
- [ ] **Subtítulos.** `Subtitles.tsx`: nombre del canal, duración mínima de 2 s + 1 s por cada 15 caracteres, salto con la acción de interactuar; escucha solo el bus.
- [ ] **Firma sonora por personaje.** Murmullo sintético bajo cada línea (grave para Vance, cálido para Clara), sin voces grabadas.
- [ ] **Interludio de mejora de ranura.** Escena genérica con la Confitería del Molino de fondo (`landmark.molino-aereo` o tarjeta), cámara scripted y una línea de Clara; actualiza `slotsUnlocked` y guarda.
- [ ] **Beats de N1.** Clara en el tubo del andén y Vance al reactivar la subestación. Sesión de juego que comprueba que ningún beat bloquea el control.

## Entregables

- Sistema de narrativa jugable en N1, listo para que N2–N8 declaren sus beats.

## DoD

1. RF-090 (canales de N1), RF-091, RF-093 y RF-094 verificados.
2. Un beat único no se repite al re-entrar en su zona ni tras morir.
3. Ningún beat bloquea el control más allá de su línea, y todos se pueden saltar.
4. Todas las líneas salen del catálogo de textos.
5. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Scope narrativo:** el texto final se escribe por nivel. Aquí solo la estructura, dos beats de N1 y la herramienta; el resto llega con cada nivel (SPEC 10 §3).
- **Solapado de líneas:** dos disparadores seguidos deben encolar, no pisarse. Probarlo en el andén de N1.
