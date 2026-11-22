# CHR-03 — Dr. Varga (NPC antagonista, N7)

**Asset id:** `char.varga` · **Destino:** `public/models/chars/varga.glb` · **Categoría:** NPC (no combate) · **Presupuesto:** 25.000 tris · **.glb máx:** 2 MB

---

## PROMPT (copiar desde aquí)

Actúa como modelador y rigger 3D de personajes estilizados para un videojuego en navegador (glTF). Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente NPC con armadura y animaciones básicas. Altura 1.75 m.

**Personaje:** el Doctor Varga, ex-arquitecto caído en desgracia, habitante del laboratorio en la cúpula de la Torre Barolo-Rotwang. Obsesionado con fusionar carne y máquina: su propio cuerpo lleva las pruebas. Estética: Rotwang de *Metropolis* porteño — Scientist loco monumental pero patético, no amenazante físicamente.

**Vestuario y detalles obligatorios:**
- Guardapolvo largo de laboratorio de lana gris, manchado de óxido y carbón, abierto al frente.
- Bajo el guardapolvo: brazo derecho MEJORADO: prótesis de latón y cobre articulada con juntas visibles, dedos articulados finos y un medidor de presión incrustado en el antebrazo (aguja viva).
- Cabellera alborotada canosa; barba desordenada; ojeras profundas; expresión de intensidad febril.
- Mano izquierda con 3 anillos de sello (herramientas de talla).
- Gafas de doble lente ajustable montadas sobre la frente (nodo `GogglesUp`).
- Un tubo flexible de cobre que sale de la nuca hacia una mochila-caldera pequeña en la espalda (nodo `SpineTube`, curva catenaria).

**Construcción (nodos exactos):**
- Raíz `FUR_CHR_03_Varga`.
- `VargaMesh` — malla única (máx. 2 objetos si separa prótesis).
- Armature huesos estándar: `Hips, Spine, Chest, Neck, Head, Shoulder_L/R, UpperArm_L/R, LowerArm_L/R, Hand_L/R, UpperLeg_L/R, LowerLeg_L/R, Foot_L/R, ProstheticFingers` (grupo de dedos de la prótesis).
- Anclajes: `Head_Top`, `HandL_Grip`, `Chest_Anchor`.

**Animaciones (5 mínimas):** `idle` (3 s: frotarse la prótesis, mirar instrumentos, tic de cabeza) · `talk` (2 s loop: gesticulación febril con la prótesis, señalar) · `gesture_reveal` (1.5 s: abrir brazos revelando su creación) · `work` (2.5 s loop: operar palanca/limar pieza con lupa) · `collapse` (1.5 s: caída de rodillas al fallar su obra).

**Materiales (máx. 4):** `FUR_Mat_LabCoat` `#5A5D60` roughness 0.9 (guardapolvo con manchas `#4A3B32` vía segunda franja de material en `#7A4A32`) · `FUR_Mat_Brass` `#B08D3C` (prótesis) · `FUR_Mat_CopperWire` `#8A5A32` (tubos) · `FUR_Mat_SkinTone` `#C9A182` (rostro: rasgos hundidos, cejas gruesas).

**Presupuesto:** ≤ 25.000 tris. UVs no solapadas. Sin texturas de imagen. Silueta B/N legible (prueba en blanco y negro).

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; mirando −Y en Blender; export glTF 2.0 (.glb) con animaciones; sin cámaras/luces.

**Export y registro:** `public/models/chars/varga.glb`; asset id `char.varga` (`draco: true`).

---

## Criterios de aceptación

1. La prótesis de brazo derecho es el rasgo identitario (legible de lejos).
2. Huesos y nodos con nombres exactos; 5 animaciones exportadas.
3. ≤ 25.000 tris; ≤ 2 MB; Draco; `npm run assets:verify` pasa.
