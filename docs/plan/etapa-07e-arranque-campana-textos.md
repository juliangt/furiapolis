# ETAPA 07e — Arranque de campaña y capa de textos de jugador

**Estado:** ✅ cerrada — [#40](https://github.com/juliangt/furiapolis/issues/40) resuelta por el [PR #49](https://github.com/juliangt/furiapolis/pull/49) (estado verificado en el issue #145) · **Issue:** [#40](https://github.com/juliangt/furiapolis/issues/40) · **Tamaño:** S · **Depende de:** E07 · **Hito:** M1 · **Spec:** [11 §6](../spec/11-ui-hud.md), [02 §2.6](../spec/02-requisitos-tecnicos.md)

## Objetivo

Dos cosas que el hito M1 necesita y nadie había puesto en el plan: que el build de producción arranque en el juego (hoy N1 solo existe con `?scene=level1` en desarrollo) y que todo texto de jugador viva en un catálogo de claves, como exige AGENTS.md.

## Alcance

**Incluye:** catálogo de textos en `core/i18n` con migración de las cadenas existentes (RF-109); glifos de acción por dispositivo; flujo de campaña v0 (arranque en el nivel del guardado); precarga por nivel.
**No incluye:** menú principal, ajustes y nuevas partidas (E19); división de código por nivel (E20); diálogos y subtítulos (E09b).

## Tareas (una por parte, en orden)

- [x] **Catálogo de textos.** `core/i18n` (módulo hoja) con `t(key, params)` y el diccionario `es-AR`. Migrar las cadenas de `LoadingScreen`, `HUD`, `DebugPanel`, las tablas de etiquetas de `core/config` y los cinco carteles de N1. Test de guardería que falla si aparece una cadena en español fuera del catálogo.
- [x] **Glifos de acción.** `core/input` expone el último dispositivo usado; la interfaz resuelve el token `{action:<nombre>}` a tecla o botón. Los carteles de N1 dejan de contener `[Q]`.
- [x] **Flujo de campaña v0.** `Experience` carga por defecto el nivel del guardado (o N1 en partida nueva); `level:completed` avanza al siguiente nivel cuando exista y hoy muestra el panel de fin de demo. Las escenas `?scene=` quedan solo en desarrollo y la demo del scaffold deja de ser la escena por defecto.
- [x] **Precarga por nivel.** Precargar los assets del nivel actual (y no todo el registry) durante la pantalla de carga.
- [ ] **Verificación en build de producción.** `npm run build && npm run preview`: se juega N1 de principio a fin, el guardado se aplica al arrancar y la consola está limpia.
  ⚠️ Verificada automatizadamente (sesión 23-11, nota abajo): boot en N1 sin parámetros, guardado honrado al recargar, movimiento con teclado y consola limpia. La jugada completa de N1 (los cuatro puzles + válvula) requiere puntero y puntería reales: **pendiente de playtest manual**.

## Entregables

- Un build de producción que arranca en N1; un único catálogo de textos de jugador.

## DoD

1. [x] RF-109 verificado.
2. [x] El build de producción abre N1 sin parámetros de URL y respeta el guardado. (Verificación automatizada: boot sin parámetros → PLAYING en N1 con HUD de partida nueva; guardado v1 escrito a mano + recarga → ranura restaurada (220 Hz, 3 desbloqueadas) y calidad "Baja". La jugada completa de N1 sigue manual, ver tarea 5.)
3. [x] Ningún texto de jugador escrito en `ui/`, `scene/` ni en datos de nivel.
4. [x] `npm run typecheck && npm run lint && npm run test && npm run build` en verde (573 tests); documentación actualizada. `assets:verify` OK (24 assets).

## Riesgos

- **Migración de cadenas:** es mecánica pero toca muchos archivos. Hacerla en una sola parte y valerse del test de guardería para no dejar ninguna fuera.

## Notas de implementación

### Tarea 5 — Verificación en producción (sesión 23-11, headless)

- Artifact: `npm run build && npm run preview` (vite preview, puerto 4173), navegador headless controlado por Playwright. El build de producción NO tiene los puentes dev (`?device=`, `__tpLandmark`, `__funicular`), así que todo el manejo fue entrada sintética (eventos `KeyboardEvent` con `code` sobre `window`, que `core/input` acepta) y lectura del DOM del HUD.
- **Boot sin parámetros:** `http://localhost:4173/` con storage limpio → pantalla de carga (kicker "Archivo urbano Nº 7") llega a "Sistemas listos" con progreso real de la precarga por nivel; botón "Entrar a la ciudad" → chip `PLAYING`, retícula y slots de partida nueva (1 vacía, 2 "Requiere N2", 3 "Requiere N5") — arranque en N1 sin URL.
- **Guardado honrado al recargar:** save v1 escrito a mano en `localStorage` (`furiapolis.save.v1`: calidad `low`, slotsUnlocked 3, slot 0 = 220 Hz/media, checkpoint `st-n1-01`) + recarga → el HUD restaura calidad "Baja" y, tras Entrar, slot 1 "220 Hz · Fase normal" con slots 2–3 vacías, `PLAYING`. (Con un solo nivel en el manifiesto, la selección de nivel del boot no es diferenciable — lo será al existir N2.)
- **Juego real:** caminar con W/A/S/D mueve visiblemente al jugador y la cámara lo sigue (capturas antes/después idénticas salvo desplazamiento); salto (Space); pausa/reanudar por el botón del HUD (`PAUSED` → `PLAYING`).
- **Consola limpia:** colector de `console.error/warn` + `window.onerror` + `unhandledrejection` instalado tras cada carga: cero errores y cero rejections en ambas sesiones (boot nuevo y arranque con guardado). Únicos avisos: 2–3 deprecaciones conocidas de three.js/vite (`THREE.Clock`, `PCFSoftShadowMap`, parámetros del init). Red: los 20 recursos pedidos por la página re-fetcheados y todos 2xx (sin 404s).
- **No automatizable en esta sesión:** completar los cuatro puzles de N1 y la válvula (interacción por puntero con lock + puntería) — **playtest manual pendiente**; al completarse emitirá `level:completed` → panel de fin de demo.

### Tarea 4 — Precarga por nivel (hecha)

- `assets-pipeline/loaders/preload.ts`: `preloadRegistry()` → `preloadAssets(ids)` — descarga solo el conjunto de ids dado (dedupe; id desconocido lanza igual que en consumo). `useGLTF.preload` alimenta `DefaultLoadingManager`, así que `useProgress` (LoadingScreen) sigue siendo progreso REAL, ahora con el scope justo.
- `scene/levels/index.ts`: `PLAYER_ASSET_IDS` (`char.juan` + `tool.diapason`, el jugador se monta en todos los niveles), `levelAssetIds(kit)` (ids distintos colocados por los datos del nivel + jugador, puro, testeado) y `LEVEL_ASSET_IDS` (id de nivel → conjunto; total contra `LEVELS`) + `preloadLevelAssets(levelId)` (no-op fail-safe con id desconocido). Respetan la invariante: core/config no cambia; scene compone, ui sigue leyendo solo `useProgress`.
- Entry (`main.tsx`): tras `bootFromSave()` precarga el nivel de arranque (antes montaba React). `CampaignScene`: en `level:completed` con siguiente, precarga el nivel ANTES de `advanceTo` — la pantalla de carga remontada (`key={levelId}`) ya encuentra las descargas en vuelo y el botón Entrar nunca destella.
- Verificado (dev, `http://localhost:5173`): la red trae exactamente 15 .glb (13 piezas de kit distintas de N1 + juan + diapason; antes 24 = todo el registry — faltan test.*, walkway-stairs, column-artdeco, dome-copper, facade-artdeco, mansard-roof, railing-curve, gear-small); la pantalla llega a 100% ("Sistemas listos") y habilita Entrar solo al completar; N1 monta y se juega; consola sin errores ni warnings tras 6 s de juego (colector de `console.error/warn` + `window.onerror`).
- Tests: `src/scene/levels/levelAssets.test.ts` (jugador siempre incluido, todos los kits de N1 cubiertos, dedupe, solo ids del registry, estrictamente menor que el registry).

## Notas de implementación (previas)

### Tarea 3 — Flujo de campaña v0 (hecha)

- `core/config/levels.config.ts`: `getNextLevelId(id)` (siguiente en el manifiesto, `null` al final / id desconocido) y `resolveBootLevelId(saved)` (guardado válido → ese nivel; si no, N1).
- `core/store/campaignStore.ts`: `levelId` actual, `bootFromSave()` (llamado en `main.tsx` justo después de `loadSave()`; lee `saveStore.lastCheckpoint`) y `advanceTo(next)` (valida el id contra el manifiesto, persiste el guardado en la entrada del siguiente nivel con `checkpointId: null` — SPEC 05 §4.1, el checkpoint de válvula apunta a la entrada del siguiente, nunca `null` — y rebobina `phase` a `loading`). Tests: `campaignStore.test.ts` (boot con/sin guardado, guardado corrupto, advance + persistencia, ids desconocidos ignorados).
- `scene/levels/index.ts`: registro `LEVEL_COMPONENTS` (id → entrada de escena). `scene/CampaignScene.tsx`: compone el nivel actual (`key={levelId}` remonta todo el nivel) y escucha `level:completed` — con siguiente → `advanceTo`; sin siguiente → nada (el panel lo muestra la UI).
- `App.tsx`: `<LoadingScreen key={campaignLevelId}>` — al avanzar, el cambio de id remonta la pantalla de carga y el flujo existente (progreso real → Enter) cubre la transición (RF-084 v0; la precarga por nivel es la tarea 4/E20).
- `Experience.tsx`: la rama por defecto es `<CampaignScene />` (producción y desarrollo sin parámetros). La demo del scaffold pasa a `?scene=demo` (solo dev); `?scene=level1` se elimina (el default ya arranca N1); `?scene=sandbox|frequency|kit` siguen dev-only (evaluación estática con `import.meta.env.DEV`).
- `FunicularPuzzle` emite `nextLevelId: getNextLevelId(LEVEL_01.id)` (antes `null` fijo) — `null` hoy porque N1 es el último nivel → panel de fin de demo.
- `LevelCompletedOverlay`: panel de fin de demo, solo cuando `nextLevelId === null`; texto con claves nuevas `campaign.demoEnd.*` (RF-109). `LEVEL_COMPLETE_CONFIG` y sus claves `levelComplete.*` se eliminan (únicos consumidores: el overlay).
- Verificado: build de producción (`npm run build && npm run preview`) sin parámetros arranca N1 (captura: niebla abisal + placa de cota) con storage limpio; con un guardado v1 escrito a mano (levelId `level-01`, checkpoint `st-n1-01`, ranura 40 Hz media, calidad baja) arranca N1 con ranura y calidad restauradas; dev sin parámetros monta N1 (puentes `__tpLandmark`/`__funicular` presentes) y `?scene=demo` monta el scaffold (puentes ausentes).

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
