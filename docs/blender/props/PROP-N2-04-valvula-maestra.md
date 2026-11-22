# PROP-N2-04 — Válvula maestra (objetivo de timer)

**Asset id:** `prop.n2.master-valve` · **Destino:** `public/models/props/n2-master-valve.glb` · **Nivel:** N2 (PUZ-02-C) · **Presupuesto:** 7.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** la Válvula Maestra de la Usina: válvula gigante sobre un colector de 3 tuberías convergentes, con manómetro gigante de esfera y —la clave del puzle con timer— un indicador de presión mecánico: placa con escala pintada de rojo→ámbar→verde (relieve, sin textura: franjas de material) y aguja de latón que sube (el motor la anima mientras corre el timer de 90 s). Cuando el jugador la "desactiva" (inyección correcta), la aguja cae a verde y un pestillo cae con CLAC.

**Dimensiones:** colector Ø1.2 m horizontal de 4 m (X); cuerpo de válvula central Ø1.6 m; volante Ø1.8 m vertical; manómetro Ø1.2 m sobre trípode lateral. Alto total 3.2 m. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `ManifoldPipes` — 3 tuberías convergentes con bridas (estilo KIT-13 agrandado).
- `ValveBody` — cuerpo central costillado con bridas de anillo y drenaje.
- `Handwheel` — volante dentado Ø1.8 m con 8 radios (nodo pivote para rotación del motor).
- `PressureGauge` — manómetro de esfera: marco de latón, dial con 3 franjas de material (rojo `#C84B5A` / ámbar `#E8A33D` / verde `#4E8A6A`) y aguja pivotada — nodos `GaugeNeedle` (pivote en el centro del dial).
- `LockBolt` — pestillo de bloqueo con trinquete y muelle visible — nodo `LockLever`.
- `InjectionNode` — Empty frente al manómetro (punto de inyección).

**Materiales (máx. 4):** `FUR_Mat_IronCast` `#2B2E33` · `FUR_Mat_Brass` `#B08D3C` · `FUR_Mat_GaugeRed` `#C84B5A` / ámbar y verde como sub-materiales del dial (máx. 4 en total).

**Presupuesto:** ≤ 7.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N2_04_MasterValve`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n2-master-valve.glb`; asset id `prop.n2.master-valve` (`draco: true`).

---

## Criterios de aceptación

1. `GaugeNeedle` con pivote en centro de dial; franjas roja/ámbar/verde legibles.
2. `InjectionNode` frente al manómetro; `LockLever` animable.
3. ≤ 7.000 tris; `npm run assets:verify` pasa.
