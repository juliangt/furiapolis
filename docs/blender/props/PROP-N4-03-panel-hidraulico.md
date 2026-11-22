# PROP-N4-03 — Panel de control hidráulico

**Asset id:** `prop.n4.hydraulic-panel` · **Destino:** `public/models/props/n4-hydraulic-panel.glb` · **Nivel:** N4 (PUZ-04-B) · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** panel de control hidráulico de sala de bombas: consola de fundición con 3 volantes de válvula en fila, manómetros de carátula blanca, placa de esquema de tuberías grabado en relieve (líneas y válvulas abstractas: el "mapa" del puzle), palanca de banco y lámparas piloto. El jugador dirige el flujo con estos 3 volantes (PUZ-04-B).

**Dimensiones:** 2.4 m (X) × 0.7 m (Y) × 2.2 m (Z). Origen en el centro de la base (libre de pie, mirando +Y).

**Construcción (nodos exactos):**
- `ConsoleBody` — consola con plano inclinado superior y frontal vertical, costillas laterales.
- `Handwheels` — 3 volantes Ø0.5 m con radios y tuerca central — nodos `Handwheel_01..03` (pivote en eje; los receptores del puzle).
- `PressureGauges` — 3 manómetros Ø0.3 m sobre los volantes (agujas estáticas; motor anima).
- `SchematicPlate` — placa grabada de esquema de tuberías (relieve de líneas + 6 símbolos de válvula).
- `BankLever` — palanca de banco con cuadrante de 3 posiciones — pivote correcto.
- `PilotLamps` — 4 lámparas piloto (2 rojas `#C84B5A`, 2 verdes `#4E8A6A`, emisivas) con aros de latón.

**Materiales (máx. 4):** `FUR_Mat_IronCast` `#2B2E33` · `FUR_Mat_Brass` `#B08D3C` (volantes/marcos) · `FUR_Mat_GaugeWhite` `#EDEAE2` (carátulas) · piloto rojo/verde (sub-material emisivo).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N4_03_HydraulicPanel`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n4-hydraulic-panel.glb`; asset id `prop.n4.hydraulic-panel` (`draco: true`).

---

## Criterios de aceptación

1. `Handwheel_01..03` con pivotes correctos (receptores del puzle).
2. Esquema en relieve legible como "mapa de válvulas".
3. ≤ 6.000 tris; `npm run assets:verify` pasa.
