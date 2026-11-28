# SPEC 11 — UI, HUD y textos de jugador

> Estado: v1.2 · Fecha: 2026-11-27 · **Implementación:** completa en `main` (ver §0) · Fuente: [GDD §5](../gdd_furiapolis.md) · Cubre RF-100…RF-109. Capa HTML superpuesta (`ui/`): solo habla con stores y runtimes; la escena no importa UI.
>
> v1.1 añade la capa de textos de jugador (§6) y los glifos de acción por dispositivo. v1.2 cierra §0: el marco del scaffold fue retirado (#119), la capa de textos está construida (E07e) y la retícula muestra Hz.

---

## 0. Estado de implementación

| Componente | Estado a E07 | Etapa |
| --- | --- | --- |
| `Reticle` | hecho (E03): estados `idle`, `hovering`, `locked-in-range`, `rejected` con motivo; destellos de inversión y pulso. **Arte definitiva (E19 parte 2):** anillo y cruces finas de tokens Art Déco | hecho |
| `FrequencySlots` | hecho (E03 como `SlotHUD`): 3 ranuras, activa destacada, bloqueada con motivo, banda y fase, barra de canal. **Arte definitiva (E19 parte 2, issue #20):** componente renombrado a `FrequencySlots.tsx` (`SlotHUD` eliminado), tres medallones Art Déco arriba a la derecha, marco latón en la activa, trama daltónica por banda en el disco, icono de fase girado al invertir | hecho |
| Feedback de Estabilidad | hecho (E05) como viñeta y aberración. **Borde de pantalla hecho (E19 parte 2):** `StabilityEdge.tsx`, marco de borde por niveles (sin números, RF-103), escrituras DOM a ~10 Hz | hecho |
| `HUD` (marco del scaffold) | **retirado (#119):** la marca, la etiqueta de calidad y los botones de modo de cámara fueron ELIMINADOS; el HUD queda con pausa y acceso al mapa de controles; el botón de Depuración es DEV-only (`import.meta.env.DEV`) y no existe en el build de producción | hecho (#119) |
| `LoadingScreen` | progreso real de `useProgress` sobre la precarga del nivel actual (no todo el registry, E07e parte 4); entrada con `Enter`, botón o A/Start de gamepad (E19 parte 7, issue #20); **rótulo con nombre y cota del nivel (#122)** | hecho |
| `DebugPanel` | hecho (E19 parte 6, issue #20 — RNF-012): 5 secciones en vivo — FPS/draw calls con presupuesto, Diapasón, Estabilidad y FSM de enemigos (espejo bus-only `enemy:fsm-changed` → `debugStore`, sin imports de `entities/`) | hecho |
| `LevelCompletedOverlay` | provisional (E07): panel de fin de nivel, una vez por sesión | E08 |
| Prompts de interacción | hecho (E07b) | E07b |
| Subtítulos | hecho (E09b, issue #41): capa bus-only, RF-093. **Definitiva (E19 parte 5, issue #20):** placa Déco con tokens, estilos por canal reescritos (los selectores de tamaño anidados de la parte 4 no aplicaban), duración mínima verificada por línea | hecho |
| Pantalla de Balanza | hecho (E08 v1, **arte definitiva E19 parte 3, issue #20**): placa Art Déco con `DecoFrame` + separador de rayos, vista previa de consecuencias antes de confirmar, doble canal por efecto (glifo propio + barra lateral de color) | hecho |
| Pausa con `Esc`, ajustes, Desincronización, pantalla de final | **hecho (E19, issue #20)**: Desincronización (parte 5, `ui/DesyncScreen.tsx`); pantalla de final (parte 6, `EndingFlowOverlay` definitiva — placa `DecoFrame` + `SunburstDivider` con tokens, acento de variante por final calculado (Mediador latón/oro, Torre de Cristal cian, Subsuelo de Hierro carmesí), resumen de las 8 decisiones + créditos desplazables + post-créditos); **menú de pausa (parte 8):** `ui/PauseMenu.tsx` con Reanudar / Ajustes / Volver al menú | E19 |
| Pantalla de error de nivel (RNF-008) | hecho (E19 parte 6, issue #20): `SceneErrorBoundary` a nivel de App + `ui/LevelErrorScreen.tsx` (placa Déco, cadenas es-AR por catálogo); Reintentar remezcla la escena vía `loading`, Volver al menú reingresa por el menú principal; log claro por consola | hecho |
| Menú principal con Continuar | hecho (E19 parte 3, issue #20): la app arranca en `phase: 'menu'` con cámara scripted `menu` sobre la ciudad; Continuar (solo con partida válida; save dañado → aviso + partida limpia), Nueva partida, Ajustes (abre `ui/SettingsScreen.tsx` — E19 parte 4), Salir; navegación completa por foco ↑↓ + A/Enter (E19 parte 7) | hecho |
| Navegación por foco (gamepad + teclado) | hecho (E19 parte 7, issue #20): `ui/focus/uiFocus.ts` (lógica pura testada: roving index con wrap, edge + auto-repeat, glifos `{ui:*}`) + `ui/focus/useUiGamepadIntents.ts` (poll ~15 Hz por intervalo, nunca por frame): D-pad / stick izquierdo mueven el foco, A = activar, B = volver/cerrar (equivalente a Esc), Start = pausa; paridad de teclado (flechas / Enter / Esc); el hover de mouse sincroniza el foco. Cableado en Menú principal, Ajustes (filas con ←→ ajustando el control enfocado), Balanza (palancas y Confirmar/Volver), flujo de final, pantalla de error de nivel, pantalla de carga, overlay de controles (B cierra) y menú de pausa (↑↓ / A / B-Esc reanuda — E19 parte 8, issue #20); anillo de foco de doble canal (contorno dorado + grosor/glow) | hecho |
| Capa de textos | **hecha (E07e):** catálogo `core/i18n` + guardería (§6) | hecho |
| Tokens de identidad Art Déco | hecho (E19 parte 1): `src/ui/tokens.css` como fuente única (§1: paleta `#141414/#EDEAE2/#B08D3C/#E8A33D/#45C8D8/#C84B5A`, escala tipográfica display/cuerpo, escala de espaciado, primitivas de marco escalonado, duraciones de transición, capas z); alias de compatibilidad para los nombres legacy que consume `ui.css`; componentes `DecoFrame` y `SunburstDivider` + muestra dev (`?deco=1`) | E19 |

---

## 1. Identidad visual de UI

- Art Déco monumental: tipografía display geométrica para títulos, sans de alta altura de x para textos; marcos con escalones y latón; fondo negro tinta con líneas de contorno.
- Paleta UI: negro `#141414`, blanco hueso `#EDEAE2`, latón `#B08D3C`, ámbar `#E8A33D`, cian `#45C8D8`, carmesí `#C84B5A` (bandas, coherentes con el mundo).

---

## 2. HUD permanente (mínimo, nunca ruidoso)

| Elemento | Ubicación | Contenido y estados | Estado |
| --- | --- | --- | --- |
| Ranuras del Diapasón | Superior derecha, 3 medallones | Hz + color de banda; vacía = contorno; bloqueada = candado con motivo; activa = marco latón; fase invertida = icono girado | hecho |
| Retícula | Centro | Neutra (punto) / emisor apuntado (anillo + Hz) / receptor apuntado (anillo hueco + banda) / fuera de rango (gris) / en curso (arco de progreso) / rechazo con motivo — **la etiqueta de Hz sí existe** (`Reticle.tsx`, desde E07b) | hecho |
| Estabilidad | Borde de pantalla | Viñeta progresiva + patrón de contorno (sin números, RF-103) | hecho (E19 parte 2: `StabilityEdge`, la viñeta PostFX queda en escena) |
| Prompt de interacción | Centro-bajo | `[E] Calibrar estación`, con histéresis de 0.2 s | hecho (E07b; placa Art Déco definitiva en E19 parte 2) |
| Marcador de Balanza | Superior izquierda, discreto | Iconos cristal/hierro con el recuento (solo tras la primera decisión) | hecho (componente propio `BalanceMarker.tsx`, E19 parte 2) |
| Etiquetas de estado | Centro-bajo | «Visión Esquemática» / «Diapasón inhabilitado: ruido (4 s)» | bloqueo hecho («RUIDO») |

- El HUD se atenúa al 40 % tras 5 s sin cambios relevantes y reaparece al cambiar algo.
- Progreso de canal y de pulso: escrituras directas al DOM a ~10 Hz, sin estado React por frame.
- El botón de Depuración y el panel son herramientas de desarrollo y **solo existen en DEV** (`import.meta.env.DEV`): el build de producción no los incluye (#119 — ajuste de esta sección a la realidad, antes marcada como deuda aceptada).

---

## 3. Pantallas

| Pantalla | Contenido | Notas | Estado |
| --- | --- | --- | --- |
| **Menú principal** | Título Art Déco + Nueva partida / Continuar (si hay guardado) / Ajustes | Fondo: ciudad 3D con cámara cinemática lenta | hecho (E19 partes 3–4: placa Art Déco + pantalla de Ajustes real) |
| **Carga** | Progreso real de `useProgress` sobre los assets del nivel actual (E07e parte 4) + rótulo del nivel y su cota (#122) | RF-107 | hecho |
| **Pausa** | Reanudar / Ajustes / Volver al menú | Congela física **y** toda la simulación (RF-105) | hecho (E19 parte 8, issue #20): `ui/PauseMenu.tsx` — placa Déco (`DecoFrame` + `SunburstDivider` con tokens) montada sobre la fase `paused`, que ya congela toda la simulación vía el reloj de juego RF-137 (sin cambios scene-side); Ajustes monta la `SettingsScreen` agnóstica de fase; Volver al menú persiste un snapshot del run (`saveStore.persistSnapshot`: checkpoint + latches de puzles/historia) y reingresa por `phase: 'menu'` (la cámara scripted del menú la toma CameraRig, sin remontar la escena); navegación por foco completa (↑↓ / A / B-Esc reanuda, paridad de teclado, hover sincroniza); Start del HUD y botón de pausa intactos — la sub-pantalla de Ajustes es dueña del mando mientras está abierta (guarda `pauseMenuStore.settingsOpen` leída también por el Start del HUD) |
| **Ajustes** | Calidad, sensibilidad, 4 volúmenes, subtítulos y tamaño, modo daltónico, reducir aberración | Persiste al instante (RF-106) | hecho (E19 parte 4, issue #20): `ui/SettingsScreen.tsx` agnóstica de fase (el menú la monta hoy; la pausa después); cada cambio aplica y persiste al instante vía `settingsStore` → `saveStore.saveSettingsPortion()`; `subtitleSize` nuevo en `settingsStore` + save v1 (campo opcional, default `normal`) y consumido por `Subtitles.tsx` (RF-093); preview doble canal (chip de color + texto) para daltónico |
| **Balanza** | Válvula en primer plano + dos palancas con consecuencias + cómputo; confirmación en dos pasos | RF-104 | hecho (E08 v1; **placa definitiva E19 parte 3, issue #20**: tokens Art Déco, doble canal glifo+color) |
| **Desincronización** | Desarme armónico + recarga breve (< 2 s) → respawn automático | RF-108 | hecho (E19 parte 5, issue #20): `ui/DesyncScreen.tsx` — placa a pantalla completa con marco carmesí, fundido rápido (< 240 ms out), sin botones; puramente presentacional sobre el latch `harmonyStore.desynced` / evento `harmony:desynced` — el flujo de muerte/respawn (`HarmonyDeathSystem` → `player:died` → respawn → `applyForRespawn(true)`) queda intacto; ventana total = `HARMONY_CONFIG.deathEffectS` (1,2 s) < 2 s |
| **Final** | Escena + rótulo + resumen de la Balanza + créditos | 3 variantes | hecho (E17 flujo; **placa definitiva E19 parte 6, issue #20**): `EndingFlowOverlay` con variante calculada, resumen de las 8 decisiones y créditos |
| **Fin de nivel (provisional)** | Panel que confirma `level:completed` | Sustituido por la Válvula en E08: solo aparece tras confirmar la decisión | provisional |

---

## 4. Feedback, accesibilidad y glifos

- Todo estado crítico tiene **doble canal** (visual + sonoro): bandas, bloqueo del Diapasón, Estabilidad, detección.
- Modo daltónico: cada banda lleva un patrón (discontinua / punteada / doble línea) además del color, en el mundo y en la interfaz. Hoy es un interruptor activado/desactivado. **Patrones en la interfaz verificados/completados (E19 parte 5, issue #20):** `FrequencySlots` ya aplicaba la trama por banda al disco (`data-pattern` + CSS); la capa de subtítulos diferencia canales por posición + tinte + etiqueta de nombre (no es solo color); `StabilityEdge` añade canal de forma (contorno interior discontinuo desde el nivel 2, además de intensidad y pulso en el crítico); las filas de consecuencias de la Balanza ya llevaban glifo propio + barra de color (parte 3); la vista previa de Ajustes muestra ahora las tres bandas reales con nombre + color + trama (chips `data-pattern`). Un único canal de señal sin forma restante: ninguno.
- Aviso de guardado descartado: **hecho y verificado (E19 parte 5).** El arranque descarta limpiamente un save dañado o de versión incompatible y el menú principal muestra el aviso correspondiente (`menu.notice.corrupt` / `menu.notice.versionMismatch`, parte 3) antes de continuar con partida limpia; los fallos de escritura de persistencia en partida son best-effort atómicos y no corrompen el save previo (SPEC 05 §3), sin aviso en partida requerido por el spec.
- Subtítulos: caja inferior con el nombre del canal, tamaño configurable, duración mínima de 2 s + 1 s por cada 15 caracteres. **Tamaño configurable hecho (E19 parte 4, issue #20):** ajuste `subtitleSize` (`small`/`normal`/`large`) en la pantalla de Ajustes, persistido en el save v1 y aplicado a `Subtitles.tsx` con clases de tamaño de `ui.css`. **Definitiva (E19 parte 5, issue #20):** auditoría completa contra RF-093 y [SPEC 10 §6](10-narrativa-finales.md): canal etiquetado (cada beat llega etiquetado por el bus), duración mínima por línea resuelta (2 s + 1 s/15 caracteres, recalculada por línea incluso en líneas consecutivas), salto con interactuar, placa Déco con tokens (tinta + latón + marfil) y estilos por canal arreglados — los selectores de tamaño de la parte 4 quedaron anidados como selectores descendientes y no aplicaban; reescritos como modificadores planos sobre la raíz.
- **Navegación completa por gamepad (E19 parte 7, issue #20).** Toda pantalla de menú es completable sin mouse: D-pad / stick izquierdo mueven un foco rodante por pantalla, A activa el control enfocado, B equivale a Esc (cerrar/volver) y Start pausa/reanuda en partida (con guardas: no dispara mientras Balanza, final, overlay de controles o carga tienen el mando). La lógica es pura y testada (`ui/focus/uiFocus.ts`: índice con wrap, edge + auto-repeat 420/150 ms, ajuste de sliders en la grilla del paso); el binding React (`useUiGamepadIntents`) sondea el pad a ~15 Hz con `setInterval` — nunca dentro del render ni por frame (regla 1 de AGENTS.md). Paridad de teclado: flechas = direcciones, Enter/Space = A, Esc = B. El hover del mouse sincroniza el foco. El anillo de foco es de **doble canal**: contorno `--deco-gold` (color) + grosor `--line-bold` y glow latón (no color). Los hints de navegación usan los nuevos tokens `{ui:activate}` / `{ui:back}` / `{ui:start}` / `{ui:nav}` / `{ui:adjust}`, resueltos al glifo del último dispositivo (A/B/START/D-pad vs ENTER/ESC/↑↓/←→) — mismo contrato que `{action:*}` de `core/input`.
- **Glifos de acción conscientes del dispositivo.** Los hints de acción (absorber, invertir, interactuar…) se pintan como iconos de botón si el último dispositivo fue un gamepad y como teclas si fue teclado o ratón. Ningún texto de mundo ni de HUD lleva un nombre de tecla escrito. **Hecho (E07e parte 2):** el cartel de N1 usaba `[Q]` y hoy lleva el token `{action:invertPhase}`, resuelto al glifo del dispositivo activo.
- **Overlay de controles (issue #70):** ayuda-memoria con el mapa completo, abrible con `H` y desde los controles de pausa ([SPEC 06 §3](06-personaje-camara-input.md)); dos columnas (teclado / gamepad) con la del último dispositivo usado destacada; las etiquetas de acción viven en el catálogo i18n, los glifos salen siempre de `core/config/input.config.ts`.

---

## 5. Reglas de arquitectura (repo)

- `ui/` solo lee stores y runtimes de `core` y emite acciones a stores o eventos. No importa `scene/` ni `entities/` (única excepción: `DebugPanel` lee el caché de assets).
- Nada de estado React por frame: suscripciones atómicas por selector y escritura directa al DOM para los progresos.
- Existentes: `HUD.tsx` (compone), `Reticle.tsx`, `FrequencySlots.tsx` (antes `SlotHUD.tsx`, eliminado), `StabilityEdge.tsx`, `BalanceMarker.tsx`, `LoadingScreen.tsx`, `DebugPanel.tsx`, `LevelCompletedOverlay.tsx`, `InteractionPrompt.tsx`, `BalanceOverlay.tsx`, `BalanceMarker.tsx`, `Subtitles.tsx` (E09b, issue #41: caja inferior bus-only por canal, RF-093 — ver SPEC 10 §6).
- Previstos: (ninguno). (Ya existentes fuera de esta lista: `SettingsScreen.tsx`, `MainMenu.tsx`, `DesyncScreen.tsx` — E19 partes 3–5; `LevelErrorScreen.tsx` + `SceneErrorBoundary` — E19 parte 6; `PauseMenu.tsx` — E19 parte 8. La pantalla de final vive en `EndingFlowOverlay.tsx` / `EndingTitleCard.tsx`, E17.)
- CSS propio por componente (`ui.css`); sin frameworks CSS nuevos.

---

## 6. Capa de textos de jugador (RF-109, E07e)

**Estado (E07e, parte 2 — glifos de acción):** `core/input` expone el último dispositivo real usado (`getLastInputDevice`, con suscripción change-only `subscribeLastInputDevice` para que la UI re-renderice al cambiar de dispositivo) y `core/input/glyphs.ts` resuelve `{action:<nombre>}` a la etiqueta del dispositivo: teclado/ratón → nombre de la tecla vinculada (`KEYBOARD_MAP`, p. ej. `KeyQ` → `Q`, `Space` → `SPACE`); gamepad → etiqueta Xbox estándar según `GAMEPAD_BUTTON_MAP` (`LB`, `X`, `A`, `LT`…). La resolución ocurre al render (`formatActionTokens(t(clave))`): los carteles de N1 la aplican en `Level01`, y `InteractionPrompt` resuelve `interact` con `useLastInputDevice`. Puente de desarrollo: `?device=gamepad|keyboard` fuerza el dispositivo sin hardware (solo `import.meta.env.DEV`); producción solo detecta dispositivos reales. Tests: `src/core/input/glyphs.test.ts`.

**Estado (E07e, parte 3 — flujo de campaña v0):** el build arranca en el nivel del guardado (o N1 en partida nueva) vía `campaignStore`/`CampaignScene`. El panel de fin de nivel es ahora el **panel de fin de demo**: se muestra solo cuando `level:completed` llega sin nivel siguiente; su texto son claves nuevos del catálogo (`campaign.demoEnd.*`). Con nivel siguiente, la escena avanza y el panel no aparece.

**Estado (E07e, parte 1 — construido):** el catálogo existe en `core/i18n/` (`es-AR.ts` + `t(key, params)`, módulo hoja sin dependencias hacia arriba). Migrado: `LoadingScreen`, `HUD`, las tablas de `core/config` (`TOOL_HUD_LABELS`, `REJECTION_REASON_LABELS`, `LEVEL_COMPLETE_CONFIG`, `INTERACTION_STRINGS`, etiquetas de calidad y cámara, nombre/cota de nivel) y los cinco carteles de N1 — los datos de nivel guardan la clave (`level-01.sign.*`) y `Level01` la resuelve con `t` al renderizar; el validador de nivel (§13.12/RF-139) rechaza señales cuya clave no exista en el catálogo (`invalid-sign-key`). **Decisión documentada:** `DebugPanel` es diagnóstico de desarrollo, no texto de jugador — sus cadenas NO se migran y el archivo está en la allowlist de la guardería; ídem los `hint` de landmarks (bridge de debug) y llamadas `console.*`. Guardería: `src/core/i18n/catalog.test.ts` recorre `ui/` y `scene/`, quita comentarios y falla ante literales españoles (acentos/ñ + lista de palabras) fuera del catálogo.

**Estado previo:** las cadenas en español estaban repartidas en tres sitios: componentes del scaffold con el texto escrito (`LoadingScreen`, `HUD`, `DebugPanel`), tablas de etiquetas en `core/config` (`TOOL_HUD_LABELS`, `REJECTION_REASON_LABELS`, `LEVEL_COMPLETE_CONFIG`, etiquetas de cámara) y carteles de nivel escritos en `scene/levels/level-01/level-01.data.ts`. La regla provisional de AGENTS.md es «no añadir cadenas nuevas fuera de `core/config`», y E07 ya la incumple con los carteles.

**Regla:** ningún texto de jugador vive en un componente ni en datos de nivel. Todo sale de **un catálogo de claves**.

- **Ubicación:** `core/i18n/` (módulo hoja: datos y una función de consulta, sin dependencias hacia arriba) con `es-AR.ts` como único diccionario de v1. Mientras no exista, el catálogo provisional son las tablas de `core/config`.
- **Claves:** estables y en inglés, por dominio: `ui.pause.resume`, `tool.slot.locked`, `level-01.sign.workshop`, `story.n1.clara.tube-1`.
- **Interfaz:** `t(key, params)`. Los textos no contienen nombres de tecla: usan el token `{action:<nombre>}` y la interfaz lo resuelve al glifo del dispositivo activo (§4).
- **Migración (E07e):** mover las cadenas existentes al catálogo, incluidos los cinco carteles de N1, y eliminar los literales.
- **Guardería:** un test recorre `ui/` y `scene/` y falla si encuentra una cadena con letras españolas fuera del catálogo; el validador de nivel rechaza textos escritos en los datos (RF-139).
- La traducción a otros idiomas sigue fuera del alcance ([spec README §3](README.md)): el catálogo existe para tener una sola fuente de texto y para que los glifos no dependan de la lengua.
