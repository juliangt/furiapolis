# PROP-N6-01 — Palco móvil (plataforma-balcón del Teatro)

**Asset id:** `prop.n6.box-seat` · **Destino:** `public/models/props/n6-box-seat.glb` · **Nivel:** N6 (PUZ-06-B) · **Presupuesto:** 7.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (las plataformas móviles del auditorio).

**Prop:** palco-balcón móvil del Teatro Colón Mecánico: balcón colgante de 3 asientos con frente de talla geométrica, barandilla de latón con motivos de arpa, techo-cúpula pequeña con borla, y enganche superior de riel con rodillos. El motor lo desliza por rieles del auditorio (3 alturas, ciclos desfasados).

**Dimensiones:** 4.0 m (X) × 1.6 m (Y de fondo) × 3.2 m (Z total con techo). Origen en el centro de la base del piso.

**Construcción (nodos exactos):**
- `BoxFloor` — piso de madera con alfombra central (franja de material rojo oscuro `#6E2A2A`).
- `FrontFrieze` — frente tallado: bajorrelieve geométrico de ondas y sol (profundidad 0.05 m).
- `RailArp` — barandilla de latón con 6 motivos de arpa curva (celosía fina).
- `Seats` — 3 butacas de terciis oscuro con brazos de madera (modeladas simples).
- `MiniDome` — cúpula pequeña de cobre verde (Ø2 m) con borla remate.
- `RailTrolley` — enganche superior con 4 rodillos Ø0.3 m sobre riel implícito — pivotes correctos, nodo `RailAnchor` (anclaje al riel del nivel).
- `CurtainSets` — 2 cortinados laterales con frunce (modelado simple de paños).

**Materiales (máx. 4):** `FUR_Mat_WoodCrate` `#3E2F23` · `FUR_Mat_Brass` `#B08D3C` (barandilla) · `FUR_Mat_VelvetRed` `#6E2A2A` roughness 0.9 (asientos/alfombra) · `FUR_Mat_CopperVerdigris` `#4E8A6A` (cúpula).

**Presupuesto:** ≤ 7.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N6_01_BoxSeat`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n6-box-seat.glb`; asset id `prop.n6.box-seat` (`draco: true`).

---

## Criterios de aceptación

1. `RailAnchor` arriba con rodillos con pivote (movimiento del motor).
2. Elegancia de teatro + mecánica visible (rodillos/riel).
3. ≤ 7.000 tris; `npm run assets:verify` pasa.
