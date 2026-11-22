# PROP-N3-02 — Grúa pórtico colosal

**Asset id:** `prop.n3.gantry-crane` · **Destino:** `public/models/props/n3-gantry-crane.glb` · **Nivel:** N3 (PUZ-03-B) · **Presupuesto:** 20.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (grúa alineable del puerto).

**Prop:** grúa pórtico de muelle colosal (estilo las de Puerto Nuevo): dos patas-caja de celosía unidas por una viga-puente superior de 30 m de luz, trolley deslizante con polipasto y gancho, cabina de operador acristalada, motor de traslación en cada pata y escalera de acceso. El jugador alinea 3 de estas inyectando frecuencia (ralentizando su ciclo).

**Dimensiones:** luz de pórtico 30 m (X) × 18 m de alto × 8 m de ancho (Y). Origen en el centro de la base, entre las patas.

**Construcción (nodos exactos):**
- `LegBox_A`, `LegBox_B` — 2 patas-caja de celosía (2.5×2.5 m de sección) con zapatas y ruedas de traslación (Ø1 m, 8 por pata).
- `BridgeBeam` — viga-puente superior de celosía (30×2.5×2.5 m) con pasarela de mantenimiento y barandillas.
- `Trolley` — carro deslizante (1.5×2×1.5 m) con motor bobinado y drum de cable — nodo `TrolleyMove` (deslizamiento sobre el puente).
- `HookBlock` — polipasto: poleas y gancho de carga con pestillo — nodo `HookNode` (baja/sube).
- `OperatorCab` — cabina acristalada colgante bajo el puente con persianas de lamillas.
- `AccessStairs` — escalera vertical con jaula en una pata.
- `AlignIndicator` — indicador de alineación en la zapata: franja de latón en el piso y triángulo apuntador — el "estado" del puzle.

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_SafetyYellow` `#D8B84A` roughness 0.6 (accesorios de señalización) · `FUR_Mat_GlassDark` `#22303A` (cabina).

**Presupuesto:** ≤ 20.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N3_02_GantryCrane`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n3-gantry-crane.glb`; asset id `prop.n3.gantry-crane` (`draco: true`).

---

## Criterios de aceptación

1. `TrolleyMove` y `HookNode` con pivotes/eslabones correctos (el motor anima el ciclo).
2. Luz 30 m / alto 18 m exactos (encaja con la coreografía del nivel N3).
3. ≤ 20.000 tris; `npm run assets:verify` pasa.
