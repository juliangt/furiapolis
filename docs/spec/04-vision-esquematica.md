# SPEC 04 — Visión Esquemática (Modo Expresionista)

> Estado: v1.2 · Fecha: 2026-11-27 · **Implementación:** completa en `main` (lo pendiente se marca en §0) · Fuente: [GDD §5.2](../gdd_furiapolis.md) · Cubre RF-020…RF-025.
>
> v1.1 describe el pipeline tal como se implementó (difiere de la v1.0 en el mecanismo de override) y lista sus limitaciones conocidas. v1.2 cierra las filas pendientes de §0 (#124, #128).

---

## 0. Estado de implementación

| § | Tema | Estado a E07 | Etapa que lo cierra |
| --- | --- | --- | --- |
| 2.1–2.5 | Material esquemático, contornos, transición, capas reveladas, patrones | implementado | E04 |
| 2.6 | Mallas montadas con la Visión ya activa | hecho (E07b) — re-escaneo cada 0,25 s de delta de juego | E07b |
| 3 | Tratamiento de Juan (contorno blanco, relleno negro) | hecho (E07d) — silueta de tinta vía etiqueta `visionTreatment` | E07d |
| 4 | Niebla como trama y disipación por Pulso | hecho (E08 + #128: tramado de puntos y zona de pulso limpia) | E08 |
| 5 | Capa `light-volume` (volúmenes de luz para el sigilo) | hecha (E13/#14 parte 2; haz de reflector en visión normal desde #194) | E13 |
| 5 | Presupuesto de +8 ms a 1080p | estimado en 2–4.5 ms; la confirmación en hardware real queda para los playtests (RNF-001) | — |

---

## 1. Concepto de render

Al activar el visor (`V`; issue #70 descartó `Tab` por ser hostil del navegador), la escena pasa de render PBR a un **plano arquitectónico en blanco, negro y líneas de contorno**. Es un modo de lectura táctica: revela infraestructura oculta y conos de visión, y colorea los mecanismos por banda.

---

## 2. Pipeline técnico (`scene/vision/`)

1. **Intercambio de material por malla** (`SchematicVision`). Al activar, un único recorrido de la escena guarda el material original de cada malla elegible y lo sustituye por **un** material esquemático compartido: blanco hueso, sin texturas, `MeshLambertMaterial` iluminado por el rig existente (de ahí el sombreado en dos niveles). No se usa `scene.overrideMaterial`: el renderer lo aplica a todo sin forma de excluir mallas. `InstancedMesh` participa sin desinstanciarse.
2. **Exclusiones por `userData`**, con recorrido de ancestros (marcar un grupo excluye todo su subárbol):
   - `excludeVision: true` — exclusión por malla o grupo. Hoy: nodos de frecuencia y Estaciones de Calibración, para que su color de banda y su latón sigan leyéndose.
   - `visionExclude: '<categoría>'` — `sky-background`, `particles`, `hud-sprite`, `ghost-reveal`.
   - `revealLayer: '<id>'` — mallas de las capas reveladas (punto 5).
   - Los mecanismos de banda se excluyen igual que los nodos: sus colores deben seguir leyéndose bajo el plano B/N.
3. **Contornos** (`SchematicOutlineEffect`). Efecto propio de bordes por profundidad + normales: silueta cuando la profundidad relativa salta más de 0.02, pliegue cuando las normales se separan más de 0.25. Líneas negras de ~2 px a 1080p, escalando con la altura de render. El `Outline` de `postprocessing` es por selección y no sirve para siluetas completas.
4. **Transición** (`uVisionMix`). Un escalar de módulo rampa 0→1 en 0.3 s, mutado en `useFrame` (el store sigue siendo booleano). Se inyecta en el shader del material esquemático (`onBeforeCompile`) y mezcla el blanco con el color original de cada malla, refrescado por dibujo (`onBeforeRender`). Es reversible a mitad de rampa: el estado de intercambio sigue a `mix > 0`, nunca al booleano.
5. **Capas reveladas** (`RevealLayers`, `RevealCone`). Las mallas con `revealLayer` son invisibles en modo normal y, con la Visión activa, usan un material fantasma compartido por capa. Capas: `cables`, `pipes` y `vision-cone` (30 % de amarillo `#D8B84A`). `RevealCone` recibe parámetros puros `{origin, direction, angle, distance}` — el cono completo, no el semiángulo — listos para recibir los datos del FSM en E09. Los niveles solo marcan `userData`: la API de revelado no importa entidades ni niveles. **Capa `light-volume` — HECHA (E13/#14 parte 2):** `scene/vision/ReflectorVolumes` dibuja el volumen iluminado de cada reflector registrado en `core/systems/reflectorFocus.ts` (el MISMO objeto `LightFocusParams` que consume la condición 3 de detección — origen/dirección vivos mutados por el rotor; RF-065). Cono 30 % + borde sólido color `VISION_CONFIG.reflectorVolume`, solo con Visión activa, oculto si el foco está inactivo; costo cero con Visión apagada.
6. **Patrones daltónicos.** `alphaMap` por banda generada en canvas (discontinua / punteada / doble línea) sobre los materiales de banda, conmutada por `settingsStore.colorblindMode`.
7. **Coexistencia con la Estabilidad.** Con la Visión activa, la viñeta y la aberración cromática del feedback de Estabilidad se atenúan a 0; solo el pico de desincronización las sobreescribe.
8. **Silueta de tinta del jugador** (`visionTreatment`, E07d parte 6). La raíz de Juan lleva `userData.visionTreatment = 'ink-silhouette'` (etiqueta heredada al subárbol en el mismo recorrido de selección que las exclusiones, así que cubre las mallas skineadas y el Diapasón montado en `ForkMount`). El intercambio les asigna un SEGUNDO material esquemático compartido — negro tinta, mismo parche `uVisionMix`/`uOriginalColor` — y genera por malla un **cascarón de contorno** (clon de la malla con material blanco `BackSide` desplazado `outlineWidthM` a lo largo de las normales, creciendo con `uVisionMix`): cascarón invertido clásico. Los clones skineados comparten el esqueleto original, así que el contorno se deforma con la animación; cada clon va etiquetado `excludeVision` para que el re-escaneo no lo toque, y se elimina tal cual al restaurar. El pase de contorno global (negro) sigue por encima del borde interior, dando el perfil blanco separador contra el fondo profundo.

Costo cero apagada: con la Visión inactiva el efecto de contorno está desmontado, el `NormalPass` no se crea y el `useFrame` solo compara un booleano. Togglear recrea el compositor: un coste único por conmutación.

### Limitaciones conocidas

- El intercambio de material es un recorrido **único por activación**: una malla montada después (un enemigo que aparece, un prop perezoso) conserva su material hasta el siguiente toggle. Antes de E09 hay que re-escanear al montar o activar. (El re-escaneo periódico de E07b ya cubre el caso en la práctica.)
- El relleno de tinta de Juan (§3) es un lambert casi negro iluminado por el rig del nivel: bajo luces cálidas (N1) el relleno y el contorno se tiñen ligeramente de ese tono. Aceptado — la silueta sigue siendo legible; un material no iluminado la aplanaría del todo.

---

## 3. Estilo visual normativo

| Elemento | Tratamiento |
| --- | --- |
| Geometría sólida | Blanco hueso `#EDEAE2`, sombreado plano en 2 niveles (claro/oscuro), sin color |
| Contornos | Negro tinta `#141414`, grosor constante en pantalla |
| Cielo/fondo | Negro profundo con retícula de plano técnico sutil (grid 2 m) — hecha (#128) |
| Mecanismos de banda Baja | Contorno + relleno ámbar `#E8A33D` |
| Banda Media | Cian `#45C8D8` |
| Banda Alta | Carmesí `#C84B5A` / Violeta `#8A4BC8` (gradiente según Hz dentro de la banda) |
| Conos de Autómata | Volumen translúcido amarillo `#D8B84A` 30 % con borde sólido; naranja de alerta `#E4572E` cuando el Vigía adquirió al objetivo (`alert`/`chase`, E09) |
| Cables/tuberías reveladas | Líneas negras sobre material fantasma translúcido |
| Juan | Contorno blanco + relleno negro (silueta de tinta) |

---

## 4. Comportamiento funcional

- Toggle libre, sin costo ni cooldown (RF-025); el juego **no** se ralentiza.
- En modo Visión la niebla del mundo se dibuja como **trama de puntos**; tras un Pulso, la zona disipada aparece limpia durante los 8 s (RF-024). **Hecho (E08 + #128).**
- Los conos de visión se calculan del FSM del Autómata: el MISMO dato que la detección (RF-065), nunca una aproximación decorativa. **hecho (E09, issue #10):** cada Vigía registra su cono en `core/systems/watcherCones.ts` — los MISMOS `WATCHER_DETECTION_CONFIG.coneAngle/coneDistance` que usa `isInsideCone` más un estado mutable por frame (ojo/yaw/estado FSM, escritos en el tick desde los valores que consume `evaluateDetection`). La capa `scene/vision/WatcherCones` lo dibuja solo con Visión activa (relleno 30 % + borde sólido; amarillo neutro en `patrol`/`search`/`stunned`, naranja en `alert`/`chase`), con costo cero con Visión apagada.
- Opciones de accesibilidad: activar/desactivar cada capa de revelado por separado (RF-022) y «reducir parpadeo» para reflectores estroboscópicos. **Hecho (#124, en Ajustes).**
- FOV de la cámara en Visión: 55° (SPEC 06 §2). **Hecho (#128).**

---

## 5. Rendimiento

- Presupuesto: **+8 ms máx. por frame** a 1080p con Visión activa en nivel completo.
- `DebugPanel` muestra los ms de frame medios con Visión ON y OFF, sus draw calls y la diferencia contra el presupuesto. El protocolo de medición quedó registrado en la issue de E04 (#5).
- Estimación obtenida: 2–4.5 ms a 1080p (NormalPass + pase de contorno). El navegador de integración limita `requestAnimationFrame`, así que la cifra **debe confirmarse en hardware real** en E08.

---

## 6. Criterios de aceptación (resumen)

1. Transición ≤ 0.3 s sin frame drop (> 30 FPS siempre).
2. Siluetas legibles sin color; bandas distinguibles por color **y** por patrón.
3. Cono dibujado = cono real de detección ±5 %.
4. Cero costo de rendimiento en modo normal.
5. Ninguna malla de juego queda sin intercambiar por montarse con la Visión activa.
