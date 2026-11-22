# SPEC 11 — UI y HUD

> Estado: v1.0 · Fuente: [GDD §5](../gdd_furiapolis.md) · Cubre RF-100…RF-108. Capa HTML superpuesta (`ui/`), solo habla con stores; la escena no importa UI.

---

## 1. Identidad visual de UI

- Art Déco monumental: tipografía display geométrica para títulos, sans de alto x-height para textos; marcos con escalones y latón; fondo negro tinta con líneas de contorno.
- Paleta UI: negro `#141414`, blanco hueso `#EDEAE2`, latón `#B08D3C`, ámbar `#E8A33D`, cian `#45C8D8`, carmesí `#C84B5A` (bandas, coherentes con mundo).

## 2. HUD permanente (mínimo, nunca ruidoso)

| Elemento | Ubicación | Contenido / estados |
| --- | --- | --- |
| Ranuras del Diapasón | Superior derecha, 3 medallones | Hz + color de banda; vacía = contorno; bloqueada = candado; activa = marco latón; fase invertida = icono girado |
| Retícula | Centro | Estados: neutra (punto) / emisor apuntado (anillo + Hz) / receptor apuntado (anillo hueco + banda) / fuera de rango (gris) / canalizando (arco de progreso) |
| Estabilidad | Borde de pantalla | Viñeta progresiva + patrón de contorno (sin números, RF-103); pulso en rojo < 25 |
| Prompt de interacción | Centro-bajo | `[E] Calibrar estación` — con histéresis 0.2 s |
| Marcador de Balanza | Superior izquierda, discreto | Íconos cristal/hierro con conteo (solo tras la primera decisión) |
| Rótulos de modo | Central-bajo | "VISIÓN ESQUEMÁTICA" / "DIAPASÓN INHABILITADO — RUIDO (4 s)" |

## 3. Pantallas

| Pantalla | Contenido | Notas |
| --- | --- | --- |
| **Menú principal** | Título Art Déco + Nueva partida / Continuar (si save) / Ajustes | Fondo: ciudad 3D con cámara cinemática lenta |
| **Carga** (scaffold `LoadingScreen`) | Progreso real de `useProgress` + rótulo del nivel y su cota | RF-107 |
| **Pausa** | Reanudar / Ajustes / Volver al menú | Congela física y FSM (RF-105) |
| **Ajustes** | Calidad (low/med/high), sensibilidad, volúmenes (maestra/ambiente/mecánica/UI), subtítulos ON/OFF y tamaño, modo daltónico (off/protan/deutan/tritan), reducir aberración | Persiste al instante (RF-106) |
| **Balanza** | Overlay diegético: válvula en primer plano + dos palancas con consecuencias + cómputo actual; confirmación en 2 pasos | RF-104 |
| **Desincronización** | Efecto de desarme armónico + recarga breve (< 2 s) → respawn automático | RF-108 |
| **Final** | Escena cinemática + rótulo del final + resumen Balanza + créditos | 3 variantes |
| **Debug** (dev only) | `DebugPanel` del scaffold extendido: FPS, draw calls, Diapasón, Estabilidad, FSM de enemigos | RNF-012 |

## 4. Feedback y accesibilidad

- Todo estado crítico del juego tiene **doble canal** (visual + sonoro): bandas, bloqueo del Diapasón, Estabilidad, detección.
- Modo daltónico: cada banda añade un patrón de línea distinto (discontinua/punteada/doble) además del color (SPEC 04 §3).
- Subtítulos: caja inferior con nombre del canal ("TUBO ACÚSTICO — CLARA"), tamaño configurable, duración mínima 2 s + 1 s por cada 15 caracteres.
- El HUD se atenúa (opacidad 40%) tras 5 s sin cambios de estado relevantes; reaparece al cambiar algo.

## 5. Reglas de arquitectura (repo)

- `ui/` solo lee stores y emite acciones a stores/eventos; sin three.js ni R3F en esta capa.
- Componentes propuestos: `HUD.tsx` (compone), `FrequencySlots.tsx`, `Reticle.tsx`, `StabilityEdge.tsx`, `InteractPrompt.tsx`, `BalanceOverlay.tsx`, `SettingsScreen.tsx`, `PauseMenu.tsx`, `EndScreen.tsx`.
- CSS propio por componente (convención del scaffold); sin frameworks CSS nuevos.
