# ETAPA 07e — Arranque de campaña y capa de textos de jugador

**Estado:** por empezar · **Issue:** [#40](https://github.com/juliangt/furiapolis/issues/40) · **Tamaño:** S · **Depende de:** E07 · **Hito:** M1 · **Spec:** [11 §6](../spec/11-ui-hud.md), [02 §2.6](../spec/02-requisitos-tecnicos.md)

## Objetivo

Dos cosas que el hito M1 necesita y nadie había puesto en el plan: que el build de producción arranque en el juego (hoy N1 solo existe con `?scene=level1` en desarrollo) y que todo texto de jugador viva en un catálogo de claves, como exige AGENTS.md.

## Alcance

**Incluye:** catálogo de textos en `core/i18n` con migración de las cadenas existentes (RF-109); glifos de acción por dispositivo; flujo de campaña v0 (arranque en el nivel del guardado); precarga por nivel.
**No incluye:** menú principal, ajustes y nuevas partidas (E19); división de código por nivel (E20); diálogos y subtítulos (E09b).

## Tareas (una por parte, en orden)

- [ ] **Catálogo de textos.** `core/i18n` (módulo hoja) con `t(key, params)` y el diccionario `es-AR`. Migrar las cadenas de `LoadingScreen`, `HUD`, `DebugPanel`, las tablas de etiquetas de `core/config` y los cinco carteles de N1. Test de guardería que falla si aparece una cadena en español fuera del catálogo.
- [ ] **Glifos de acción.** `core/input` expone el último dispositivo usado; la interfaz resuelve el token `{action:<nombre>}` a tecla o botón. Los carteles de N1 dejan de contener `[Q]`.
- [ ] **Flujo de campaña v0.** `Experience` carga por defecto el nivel del guardado (o N1 en partida nueva); `level:completed` avanza al siguiente nivel cuando exista y hoy muestra el panel de fin de demo. Las escenas `?scene=` quedan solo en desarrollo y la demo del scaffold deja de ser la escena por defecto.
- [ ] **Precarga por nivel.** Precargar los assets del nivel actual (y no todo el registry) durante la pantalla de carga.
- [ ] **Verificación en build de producción.** `npm run build && npm run preview`: se juega N1 de principio a fin, el guardado se aplica al arrancar y la consola está limpia.

## Entregables

- Un build de producción que arranca en N1; un único catálogo de textos de jugador.

## DoD

1. RF-109 verificado.
2. El build de producción abre N1 sin parámetros de URL y respeta el guardado.
3. Ningún texto de jugador escrito en `ui/`, `scene/` ni en datos de nivel.
4. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; documentación actualizada.

## Riesgos

- **Migración de cadenas:** es mecánica pero toca muchos archivos. Hacerla en una sola parte y valerse del test de guardería para no dejar ninguna fuera.
