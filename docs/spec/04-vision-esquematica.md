# SPEC 04 — Visión Esquemática (Modo Expresionista)

> Estado: v1.0 · Fuente: [GDD §5.2](../gdd_furiapolis.md) · Cubre RF-020…RF-025.

---

## 1. Concepto de render

Al activar el visor (`Tab`/`V`), la escena pasa de render PBR a un **plano arquitectónico en blanco, negro y líneas de contorno**. Es un modo de lectura táctica: revela infraestructura oculta y conos de visión, y colorea los mecanismos por banda.

## 2. Pipeline técnico

1. **Pass de override de material:** al activar, todos los materiales de la escena cambian a un material esquemático compartido (blanco de alto contraste, sin texturas, iluminación plana). Implementación: `scene.overrideMaterial` para el cuerpo sólido, con lista de exclusión (cielo, partículas, HUD-3D).
2. **Contornos:** pass post-proceso de *outline* por profundidad+normales (`EffectComposer` ya presente vía `@react-three/postprocessing`): líneas negras de grosor 2 px a 1080p, escala con resolución. Objetos "activos" (banda) usan outline de su color.
3. **Capas reveladas:** meshes "fantasma" marcados con flag `revealInVision` (cables bajo suelo, tuberías internas, conos de visión) se renderizan solo en modo Visión, con material wireframe/translúcido propio.
4. **Transición:** 0.3 s con lerp de uniform global (`uVisionMix`): mezcla color→B/N y aparición de contornos. Implementable como shader único de transición o crossfade de materiales; decisión en implementación, la exigencia es RF-020.

## 3. Estilo visual normativo

| Elemento | Tratamiento |
| --- | --- |
| Geometría sólida | Blanco hueso `#EDEAE2`, sombreado plano en 2 niveles (claro/oscuro), sin color |
| Contornos | Negro tinta `#141414`, grosor constante en pantalla |
| Cielo/fondo | Negro profundo con retícula de plano técnico sutil (grid 2 m) |
| Mecanismos de banda Baja | Contorno + relleno ámbar `#E8A33D` |
| Banda Media | Cian `#45C8D8` |
| Banda Alta | Carmesí `#C84B5A` / Violeta `#8A4BC8` (gradiente según Hz dentro de la banda) |
| Conos de Autómata | Volumen translúcido amarillo `#D8B84A` 30% con borde sólido |
| Cables/tuberías reveladas | Líneas gruesas negras con trazo discontinuo según su banda |
| Kael | Contorno blanco + relleno negro (silueta de tinta) |

## 4. Comportamiento funcional

- Toggle libre, sin costo ni cooldown (RF-025); el juego NO se ralentiza (sin bullet time).
- En modo Visión la niebla del mundo se dibuja como **trama de puntos**; tras un Pulso, la zona disipada aparece limpia durante los 8 s (RF-024).
- Los conos de visión se calculan del FSM del Autómata (mismo dato que la detección: RF-065) — nunca una aproximación decorativa distinta.
- Opciones de accesibilidad: activar/desactivar cada capa de revelado por separado (RF-022); opción "reducir parpadeo" para reflectores estroboscópicos.

## 5. Rendimiento

- El pass de contornos solo corre con Visión activa (cero costo en modo normal).
- Los meshes fantasma se agrupan por material compartido para minimizar cambios de estado; presupuesto: +8 ms máx. por frame a 1080p con Visión activa en nivel completo.
- Instancias (`InstancedMesh`) participan del override sin desinstanciar.

## 6. Criterios de aceptación (resumen)

1. Transición ≤ 0.3 s sin frame drop (> 30 FPS siempre).
2. Siluetas legibles sin color; bandas distinguibles por color **y** por patrón (modo daltónico: tramas discontinua/punteada/doble-línea).
3. Cono dibujado = cono real de detección ±5%.
4. Cero costo de rendimiento en modo normal.
