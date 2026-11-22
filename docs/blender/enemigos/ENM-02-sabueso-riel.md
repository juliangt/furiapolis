# ENM-02 — Sabueso de Riel (dron ferroviario, riggeado)

**Asset id:** `enemy.railhound` · **Destino:** `public/models/enemies/railhound.glb` · **Categoría:** enemigo riggeado (sobre riel) · **Presupuesto:** 15.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador y rigger 3D de vehículos mecánicos estilizados para un videojuego en navegador (glTF). Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente enemigo con armadura y animaciones. Largo 1.6 m, alto 0.8 m sobre el riel.

**Enemigo:** el Sabueso de Riel: dron ferroviario de vigilancia en forma de cánido mecánico agazapado sobre dos bogies de riel. Cabeza-farol con mandíbula de pinza, cuerpo de caldera estriada, cola de señal. Circula como una bestia atada a su vía: veloz y encorvado.

**Diseño obligatorio:**
- Cabeza cuña con visor circular ámbar, mandíbula de 2 pinzas dentadas articuladas y cuernos-aleta de antena.
- Cuerpo: caldera cilíndrica horizontal estriada con tapas remachadas; en el lomo, 3 aletas de refrigeración y una sirena pequeña (cuerno).
- 4 patas cortas mecánicas que terminan en zapatas de riel sobre 2 bogies (los bogies son los contactos reales con el riel; las patas son ornamento cinético).
- Cola de señal: varilla con banderola metálica y farol trasero rojo (emisivo).
- Tercera luz frontal de trabajo bajo la cabeza.

**Construcción (nodos exactos):**
- Raíz `FUR_ENM_02_Railhound`.
- `RailhoundMesh` — malla (máx. 2 objetos).
- Armature: `Root, Body, Head, JawUpper, JawLower, Antenna_L/R, LegFL/FR/BL/BR, Tail, BogieFront, BogieRear`.
- Anclajes: `Head_Top`, `LampFront` (Empty frontal para el haz del motor), `Rail_Contact` (Empty en la base, punto de enganche al riel).

**Animaciones (6):** `idle` (2 s: respiración de caldera, sirena titila) · `run` (0.5 s loop: galope mecánico de patas + vibración de bogies, 8 m/s) · `brake` (0.8 s: patas adelante, chispas bajo bogies, cabeza atrás) · `stalled` (2 s loop: agachado tembloroso, farol apagado) · `divert` (1 s: giro de cabeza/cuerpo al cambio de aguja) · `alert` (0.6 s: enderezarse con sirena al frente).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` (cuerpo) · `FUR_Mat_Brass` `#B08D3C` (cabeza/aletas) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 1.5 (visor) + farol trasero en `#C84B5A` emisivo (puede ser sub-material del 3º).

**Presupuesto:** ≤ 15.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; mirando −Y en Blender; export glTF 2.0 (.glb) con animaciones; sin cámaras/luces.

**Export y registro:** `public/models/enemies/railhound.glb`; asset id `enemy.railhound` (`draco: true`).

---

## Criterios de aceptación

1. Encaja sobre riel estándar (anchura de bogies 1.435 m entre carriles interiores; `Rail_Contact` en la base).
2. Huesos/nodos con nombres exactos; 6 animaciones exportadas.
3. ≤ 15.000 tris; Draco; `npm run assets:verify` pasa.
4. Lectura "bestia de riel" inequívoca a 30 m.
