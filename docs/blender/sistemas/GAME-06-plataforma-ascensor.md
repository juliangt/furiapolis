# GAME-06 — Plataforma ascensor móvil (receptor genérico)

**Asset id:** `game.lift-platform` · **Destino:** `public/models/game/lift-platform.glb` · **Categoría:** sistema de juego (receptor) · **Presupuesto:** 5.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** plataforma ascensor genérica: piso de 3×3 m de chapa estriada con marco perimetral, guías laterales con roldanas, cable de izaje con tensor, dial de nivel con aguja y zócalo de motor inferior. El receptor "plataforma móvil" genérico (ascensores, plataformas de ciclo, rampas): el motor la mueve verticalmente (o linealmente si el nivel la orienta) al inyectar frecuencia media.

**Dimensiones:** 3.0×3.0 m × 0.35 m de espesor (+ zócalo de motor 0.4 m). Origen en el centro de la cara superior del piso.

**Construcción (nodos exactos):**
- `PlatformDeck` — piso estriado con marco perimetral en U y borde dentado antideslizante.
- `GuideShoes` — 4 guías laterales con roldanas dobles Ø0.25 m — pivotes correctos.
- `LiftCable` — cable de izaje central con tensor y grillete superior — nodo `CableAnchor` (anclaje al eje del nivel).
- `MotorSkirt` — zócalo de motor inferior con aletas de radiación y rejilla.
- `LevelDial` — dial de nivel Ø0.3 m en esquina frontal con aguja — nodo `LevelNeedle`.
- `InjectionNode` — Empty en esquina frontal sobre el piso (punto de inyección).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (zócalo/guías) · `FUR_Mat_Brass` `#B08D3C` (dial).

**Presupuesto:** ≤ 5.000 tris (instanciable). UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_GAME_06_LiftPlatform`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/game/lift-platform.glb`; asset id `game.lift-platform` (`draco: true`).

---

## Criterios de aceptación

1. `CableAnchor` centrado arriba; `LevelNeedle` con pivote; `InjectionNode` alcanzable de pie.
2. Origen en cara superior (facilita el arrastre cinemático del jugador en el motor).
3. ≤ 5.000 tris; `npm run assets:verify` pasa.
