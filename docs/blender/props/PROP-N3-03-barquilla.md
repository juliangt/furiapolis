# PROP-N3-03 — Barquilla del puente transbordador

**Asset id:** `prop.n3.ferry-car` · **Destino:** `public/models/props/n3-ferry-car.glb` · **Nivel:** N3 (PUZ-03-A) · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (el vehículo estrella de N3: homenaje al Puente Transbordador Nicolás Avellaneda).

**Prop:** barquilla suspendida del puente transbordador: góndola de hierro remachado con techo curvo, ventanas de guillotina, bancas de madera interior visible, 2 brazos-torre con rodillos de suspensión, andén con compuertas abatibles en los extremos y faroles de borde. El motor la anima colgada de su cable (ralentizable por frecuencia: PUZ-03-A).

**Dimensiones:** góndola 8.0 m (X) × 4.0 m (Y) × 3.2 m (Z); brazos suman 2.5 m hacia arriba. Origen en el centro de la base de la góndola.

**Construcción (nodos exactos):**
- `GondolaBody` — caja de hierro remachado con nervios y ventanas de guillotina (6 por lado, marco de latón).
- `CurvedRoof` — techo curvo con crestería y 2 faroles de borde.
- `InnerBenches` — bancas de madera visibles por las ventanas (2 filas).
- `SuspensionArms` — 2 brazos-torre verticales con rodillos dobles Ø0.6 m arriba (para el cable del nivel) — pivotes correctos en rodillos.
- `Gates_L`, `Gates_R` — compuertas abatibles de embarque con cadenas — pivotes en las bisagras (el motor las abre).
- `DeckPlates` — pisos de chapa estriada interior y zócalo.
- `CableAnchor` — Empty superior central (anclaje del cable del nivel).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_Brass` `#B08D3C` (ventanas/faroles) · `FUR_Mat_WoodCrate` `#3E2F23` (bancas).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N3_03_FerryCar`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n3-ferry-car.glb`; asset id `prop.n3.ferry-car` (`draco: true`).

---

## Criterios de aceptación

1. `CableAnchor` arriba; rodillos con pivote; compuertas abatibles con pivote en bisagras.
2. Lectura inequívoca de "transbordador de río" (homenaje Avellaneda).
3. ≤ 12.000 tris; `npm run assets:verify` pasa.
