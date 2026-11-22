# ENM-04 — Enjambre de Chispa (anomalía eléctrica)

**Asset id:** `enemy.spark-swarm` · **Destino:** `public/models/enemies/spark-swarm.glb` · **Categoría:** enemigo-vfx (núcleo) · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente enemigo-vfx (el plasma y los arcos los añade el motor; aquí va el NÚCLEO físico). Ø0.8 m.

**Enemigo:** el Enjambre de Chispa: esfera de plasma generada por bobinas dañadas. El asset es la armadura-núcleo: esfera facetada de cristal eléctrico flotante con armadura de anillos de cobre que la contienen, electrodo central y 6 pinzas-de-tierra colgando. El motor añade plasma emisivo, arcos y partículas sobre estos nodos.

**Construcción (nodos exactos):**
- `CoreSphere` — esfera facetada (low-poly marcado, 24 caras visibles) Ø0.5 m de cristal translúcido claro (el plasma la rellena).
- `ContainmentRings` — 3 anillos de cobre Ø0.8 m entrelazados (giroscopio) con remaches y tornillos de tensión.
- `Electrode` — electrodo central: esfera pequeña Ø0.08 m de acero pulido sobre soporte radial vertical.
- `GroundClaws` — 6 pinzas de tierra (varillas curvas con garra) colgando de los anillos, cada una nodo `Claw_01..06` (el motor hace titilar arcos desde aquí).
- `PlasmaNode` — Empty en el centro: anclaje del material de plasma/partículas del motor.

**Materiales (máx. 3):** `FUR_Mat_GlassCore` `#EDEAE2` translúcido α 0.4 (esfera) · `FUR_Mat_CopperWire` `#8A5A32` metallic 0.85 (anillos) · `FUR_Mat_SteelPolished` `#8A9096` (electrodo).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen. SIN armadura (los anillos giran por nodos en el motor).

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_ENM_04_SparkSwarm`; jerarquía plana bajo la raíz; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/enemies/spark-swarm.glb`; asset id `enemy.spark-swarm` (`draco: false` si < 200 KB).

---

## Criterios de aceptación

1. El núcleo se lee como "esfera contenida por anillos" (el plasma del motor la completa).
2. Nodos `CoreSphere/ContainmentRings/Electrode/Claw_01..06/PlasmaNode` presentes.
3. ≤ 6.000 tris; `npm run assets:verify` pasa.
4. Los 3 anillos tienen centros independientes girables (giroscopio).
