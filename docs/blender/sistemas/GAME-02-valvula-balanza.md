# GAME-02 — Válvula de Distribución Principal (La Balanza)

**Asset id:** `game.balance-valve` · **Destino:** `public/models/game/balance-valve.glb` · **Categoría:** sistema de juego (decisión) · **Presupuesto:** 8.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de props estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (la máquina de decisión de fin de nivel).

**Prop:** Válvula de Distribución Principal: consola monumental de despacho hidro-eléctrico: cuerpo de fundición con DOS volantes gigantes enfrentados (CRISTAL a la izquierda con cristal ámbar incrustado; HIERRO a la derecha con lingote de hierro incrustado), dial central de balanza con aguja, tuberías de salida gemelas con válvulas de compuerta, y placa de instrucciones grabada. Cada volante es una decisión (+1 Cristal / +1 Hierro); el motor anima la aguja y la compuerta elegida.

**Dimensiones:** 2.2 m de alto × 3.0 m de ancho × 1.0 m de fondo. Origen en el centro de la base (mirando +Y).

**Construcción (nodos exactos):**
- `ConsoleBody` — cuerpo de fundición con frontal escalonado, costillas y friso con emblema de la ciudad.
- `WheelCrystal` — volante IZQUIERDO Ø1.2 m con incrustación de cristal ámbar (Ø0.3 m) en el cubo — pivote en eje — nodo `WheelCrystal`.
- `WheelIron` — volante DERECHO Ø1.2 m con incrustación de lingote de hierro (prisma) — pivote en eje — nodo `WheelIron`.
- `BalanceDial` — dial central Ø0.7 m con aguja de balanza (marcas de CRISTAL/HIERRO en relieve a los lados) — nodo `BalanceNeedle` (pivote en centro).
- `OutletGates` — 2 compuertas de salida (arriba-izquierda "torres", abajo-derecha "subsuelo") con marcos de latón y banderas indicadoras — nodos `GateCrystal/GateIron`.
- `InstructionPlate` — placa grabada con 2 iconos en relieve (torre / rueda dentada).
- `InteractionNodes` — 2 Empties frente a cada volante — `InteractNode_Crystal`, `InteractNode_Iron` (los 2 pasos de confirmación del motor).

**Materiales (máx. 4):** `FUR_Mat_IronCast` `#2B2E33` · `FUR_Mat_Brass` `#B08D3C` · `FUR_Mat_GlassAmber` `#E8A33D` (incrustación cristal) · `FUR_Mat_SteelRaw` `#5A5D60` (lingote).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_GAME_02_BalanceValve`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/game/balance-valve.glb`; asset id `game.balance-valve` (`draco: true`).

---

## Criterios de aceptación

1. Las dos opciones se leen SIN texto: volante-cristal vs volante-hierro (izquierda/derecha consistente con la UI).
2. `WheelCrystal/WheelIron/BalanceNeedle/GateCrystal/GateIron/InteractNode_*` presentes con pivotes correctos.
3. ≤ 8.000 tris; `npm run assets:verify` pasa.
