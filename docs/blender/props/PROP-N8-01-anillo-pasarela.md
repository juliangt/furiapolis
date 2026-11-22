# PROP-N8-01 — Anillo pasarela de la arena

**Asset id:** `prop.n8.ring-walkway` · **Destino:** `public/models/props/n8-ring-walkway.glb` · **Nivel:** N8 (arena del jefe) · **Presupuesto:** 8.000 tris

---

> **Nota:** la esfera central y los anillos principales del jefe son el asset `boss.moloch` (ENM-05). Este prop es el anillo de SERVICIO exterior (muelles, péndulos y reguladores perimetrales): la "arena de acceso" donde el jugador empieza.

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** anillo de servicio perimetral de la arena: pasarela anular Ø24 m (banda de 3 m) con soportes radiales al borde de la plataforma de la cúpula, montantes para péndulos (4 sockets), tramos de riel para mantenimiento, y 4 sockets de regulador igualmente espaciados. El jugador corre por aquí en la Fase 1.

**Dimensiones:** anillo Ø24 m interior 18 m (banda de 3 m) × 0.5 m de espesor. Origen en el CENTRO del anillo (eje Z = eje de giro).

**Construcción (nodos exactos):**
- `RingDeck` — banda anular de pisos estriados con juntas cada 30°.
- `Railings` — barandillas a ambos bordes (estilo KIT-08, montantes cada 1.5 m).
- `SupportSpokes` — 8 soportes radiales hacia el borde exterior con rodamientos.
- `PendulumSockets` — 4 sockets de péndulo (placas Ø1.5 m con pivote y pernos) a 0°/90°/180°/270° — nodos `PendulumSocket_01..04`.
- `RegulatorSockets` — 4 pedestales encastrados Ø1.2 m (donde se montan los reguladores PROP-N8-03) — nodos `RegulatorSocket_01..04`.
- `MaintenanceRail` — tramo de riel de mantenimiento empotrado (arco de 30°).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (sockets) · `FUR_Mat_Brass` `#B08D3C` (marcas de posición).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N8_01_RingWalkway`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n8-ring-walkway.glb`; asset id `prop.n8.ring-walkway` (`draco: true`).

---

## Criterios de aceptación

1. Origen centrado en eje de giro; sockets a 0/90/180/270° exactos (alinean con péndulos y reguladores).
2. Banda de 3 m transitable (paso cómodo de combate).
3. ≤ 8.000 tris; `npm run assets:verify` pasa.
