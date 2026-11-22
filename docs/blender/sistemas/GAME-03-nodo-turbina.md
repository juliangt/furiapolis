# GAME-03 — Nodo Turbina (emisor genérico de frecuencia)

**Asset id:** `game.node-turbine` · **Destino:** `public/models/game/node-turbine.glb` · **Categoría:** sistema de juego (emisor) · **Presupuesto:** 5.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de mecanismos estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (emisor genérico de frecuencia: el "reloj mecánico apuntable" básico del juego).

**Prop:** nodo de turbina pequeña: mini-rueda hidráulica/ventilador de latón Ø1.2 m en horquilla de soporte sobre base de fundición, con dial de frecuencia circular (aguja), brazo de anclaje y caja de transmisión con correa. El motor la hace girar y emite su frecuencia (pulso visible + sonido); el jugador la absorbe. Banda configurable (el nivel la define; el diseño es neutro).

**Dimensiones:** 1.8 m de alto × 1.4 m de ancho × 0.6 m de fondo. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `SupportFork` — horquilla de soporte en Y sobre base de fundición con pernos.
- `TurbineWheel` — rueda-ventilador de latón Ø1.2 m con 12 aspas curvas y buje — pivote en el eje — nodo `WheelSpin` (giro del motor).
- `FrequencyDial` — dial circular Ø0.35 m con aguja y escala de 10 marcas — nodo `DialNeedle` (pivote centro).
- `BeltDrive` — caja de transmisión con polea y correa (correa simplificada) hacia la rueda.
- `MountArm` — brazo de anclaje superior con gancho (para colgar de muros/tuberías si el nivel lo quiere).
- `EmitNode` — Empty en el centro de la rueda (anclaje del pulso de frecuencia visible/sonoro).

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` (rueda/dial) · `FUR_Mat_IronCast` `#2B2E33` (soporte/caja) · `FUR_Mat_LeatherBelt` `#3E2F23` (correa).

**Presupuesto:** ≤ 5.000 tris (muy instanciable). UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_GAME_03_NodeTurbine`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/game/node-turbine.glb`; asset id `game.node-turbine` (`draco: true`).

---

## Criterios de aceptación

1. `WheelSpin` con pivote en eje; `DialNeedle` centrado; `EmitNode` en la rueda.
2. Diseño neutro de banda (el color lo pone el motor según su frecuencia).
3. ≤ 5.000 tris; `npm run assets:verify` pasa.
