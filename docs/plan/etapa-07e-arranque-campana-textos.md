# ETAPA 07e — Arranque de campaña y capa de textos de jugador

**Estado:** por empezar · **Issue:** [#40](https://github.com/juliangt/furiapolis/issues/40) · **Tamaño:** S · **Depende de:** E07 · **Hito:** M1 · **Spec:** [11 §6](../spec/11-ui-hud.md), [02 §2.6](../spec/02-requisitos-tecnicos.md)

## Objetivo

Dos cosas que el hito M1 necesita y nadie había puesto en el plan: que el build de producción arranque en el juego (hoy N1 solo existe con `?scene=level1` en desarrollo) y que todo texto de jugador viva en un catálogo de claves, como exige AGENTS.md.

## Alcance

**Incluye:** catálogo de textos en `core/i18n` con migración de las cadenas existentes (RF-109); glifos de acción por dispositivo; flujo de campaña v0 (arranque en el nivel del guardado); precarga por nivel.
**No incluye:** menú principal, ajustes y nuevas partidas (E19); división de código por nivel (E20); diálogos y subtítulos (E09b).

## Tareas (una por parte, en orden)

- [x] **Catálogo de textos.** `core/i18n` (módulo hoja) con `t(key, params)` y el diccionario `es-AR`. Migrar las cadenas de `LoadingScreen`, `HUD`, `DebugPanel`, las tablas de etiquetas de `core/config` y los cinco carteles de N1. Test de guardería que falla si aparece una cadena en español fuera del catálogo.
- [x] **Glifos de acción.** `core/input` expone el último dispositivo usado; la interfaz resuelve el token `{action:<nombre>}` a tecla o botón. Los carteles de N1 dejan de contener `[Q]`.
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

## Notas de implementación

### Tarea 2 — Glifos de acción (hecha)

- `core/input` ya rastreaba el último dispositivo real (teclado/ratón comparten `'keyboard'`; gamepad se detecta al pollear). Añadido: `subscribeLastInputDevice(cb)` (change-only, la UI re-renderiza al cambiar de dispositivo; `markInputDevice` solo notifica si cambió) y `forceInputDevice(id)` (puente dev/test).
- `core/input/glyphs.ts`: `keyboardKeyLabel` (`KeyQ`→`Q`, `Space`→`SPACE`), `actionGlyph(action, device)` (teclado → primera vinculación de `KEYBOARD_MAP`; gamepad → etiqueta Xbox de `GAMEPAD_BUTTON_MAP`: LB, X, A, LT…), `resolveActionGlyph` y `formatActionTokens(texto)` que reemplaza `{action:<nombre>}`; token desconocido o acción sin vinculación queda literal (nunca en blanco).
- Catálogo: `'level-01.sign.workshop'` deja de tener `[Q]` → token `{action:invertPhase}`; `Level01` resuelve con `formatActionTokens(t(sign.text))`. `InteractionPrompt` usa `actionGlyph('interact', device)` con el hook `ui/useLastInputDevice`; las entradas `interaction.glyph.key/pad` del catálogo y `INTERACTION_STRINGS.keyGlyph/padGlyph` se eliminan (los glifos no dependen de la lengua).
- Puente de verificación: `?device=gamepad|keyboard` en `Experience.tsx`, solo dev. Tests: `src/core/input/glyphs.test.ts` (tecla Q / LB, tokens, suscripción).

### Tarea 1 — Catálogo de textos (hecha)

- `core/i18n/`: `es-AR.ts` (diccionario único, claves inglesas por dominio) + `index.ts` (`t(key, params)` con interpolación `{param}`, `isTranslationKey`). Módulo hoja, importa solo su diccionario.
- `t` acepta `TranslationKey | (string & {})`: autocomplete compile-checked para literales, y claves dinámicas (carteles validados por RF-139) renderizan la propia clave si no existen — nunca una placa en blanco.
- Migración: `LoadingScreen`, `HUD` (pausa/reanudar, calidad, toggle debug), tablas de `core/config` (calidad, cámaras, `TOOL_HUD_LABELS`, `REJECTION_REASON_LABELS`, `LEVEL_COMPLETE_CONFIG`, `INTERACTION_STRINGS`, nombre/cota de N1) y los cinco carteles de N1 (claves `level-01.sign.*` en datos, resueltas al render en `Level01`). API de config estable — las tablas siguen exportando los mismos nombres, ahora alimentadas por `t`.
- `TOOL_HUD_LABELS.slotLockedReasonPrefix` → `slotLockedReason(milestone)` (interpolación en catálogo); único cambio de firma, consumidor actualizado (`SlotHUD`).
- Validador RF-139 (§12.7): además de texto no vacío, rechaza claves fuera del catálogo (`invalid-sign-key`) — test añadido.
- **No migrado (decisión):** `DebugPanel` (diagnóstico dev-only), hints de landmarks (bridge debug `__tpLandmark`), `console.*`. Todos en allowlist documentada de la guardería.
- Guardería: `src/core/i18n/catalog.test.ts` — recorre `src/ui/**` + `src/scene/**` (incl. datos de nivel), quita comentarios, detecta acentos/ñ/¿¡º + lista de palabras españolas (solo en literales con espacios, para no falsar ids como `funicular.depart`), allowlist por archivo/línea documentada.
- `tsconfig.app.json`: `types` gana `"node"` (la guardería lee el FS en test).
