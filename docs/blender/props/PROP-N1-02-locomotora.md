# PROP-N1-02 — Locomotora de carga detenido

**Asset id:** `prop.n1.locomotive` · **Destino:** `public/models/props/n1-locomotive.glb` · **Nivel:** N1 · **Presupuesto:** 8.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** locomotora eléctrica de mina/túnel detenida (decorativa, no jugable): caja compacta de cabina central con dos pantógrafos plegados, faro frontal doble, defensas de choque con cadenas, y paneles laterales con rejillas de ventilación. Aspecto de máquina de trabajo apagada desde hace décadas.

**Dimensiones:** 6.0 m (X) × 2.8 m (Y) × 3.6 m (Z). Origen en el centro de la base.

**Construcción (nodos exactos):**
- `LocoBody` — caja principal con capó bajo frontal/trasero y cabina central elevada con ventanas de marco de latón (cristal oscuro).
- `Pantographs` — 2 pantógrafos plegados sobre el techo (tijeras cerradas de varillas Ø0.03).
- `Headlights` — faro doble frontal con aros de latón (lentes emisivas tenues `#D8B84A`, apagadas visualmente).
- `Bumpers` — 2 defensas de choque con 3 cadenas cortas cada una.
- `VentGrilles` — 8 rejillas laterales (lamillas hundidas).
- `Wheels` — 4 ruedas de disco Ø0.9 m sobre ejes.
- `NumberPlate` — placa frontal con relieve de dígitos abstractos (sin texto real).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_SteelRust` `#4A3B32` · `FUR_Mat_GlassDark` `#22303A` (ventanas/faros).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N1_02_Locomotive`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n1-locomotive.glb`; asset id `prop.n1.locomotive` (`draco: true`).

---

## Criterios de aceptación

1. Lectura "locomotora de trabajo detenida"; pantógrafos plegados (sin catenaria en túnel).
2. Nodos según lista; ≤ 8.000 tris; `npm run assets:verify` pasa.
