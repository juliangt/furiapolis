# HITO-02 — La Torre Barolo-Rotwang

**Asset id:** `landmark.barolo-rotwang` · **Destino:** `public/models/landmarks/barolo-rotwang.glb` · **Categoría:** hito arquitectónico · **Presupuesto:** 50.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de arquitectura low-poly estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente edificio emblemático SIN interior (shell). Prioridad: silueta esotérica gótico-industrial.

**Edificio:** la Torre Barolo-Rotwang: el Palacio Barolo porteño reimaginado como torre esotérica de Rotwang (*Metropolis*): dividida en TRES secciones — Infierno subterráneo (base de hornos), Purgatorio (fustes de engranajes) y Paraíso (cúpula con faro giratorio de alto voltaje). 100 m de alto. Es el laboratorio del Dr. Varga.

**Dimensiones:** 100 m de alto · huella 22×22 m. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `HellBase` — base de 0 a 20 m: zócalo macizo de ladrillo oscuro con 9 arcos de horno (estilo KIT-02 agrandados) y chimeneas laterales (4, de 8 m).
- `PurgatoryShaft` — fuste de 20 a 75 m: torre principal con 9 nivelaciones de galerías de arcos gemelos (recuerdo del Barolo), y ENGAJES VISIBLES: 4 engranajes monumentales (Ø6 m, estilo KIT-12) medio-incrustados girando en las caras a distintas alturas + 2 bobinas Tesla exteriores de 10 m (estilo PROP-N7-03).
- `ParadiseDome` — cúpula de 75 a 92 m: tambor octogonal con 8 ventanales de arco apuntado y cúpula apuntada de cobre verde (estilo KIT-07 estilizada).
- `BeaconFaro` — faro giratorio culminante (92–100 m): linterna cilíndrica de cristal ámbar Ø4×5 m con persianas de bronce y remate en aguja (8 m). Nodo `BeaconNode` en el centro del faro (el motor rota aquí el haz de sincronización mental).
- `FireEscape` — escalera helicoidal exterior de emergencia envolviendo el fuste (1 vuelta completa, estilo PROP-N7-01 estilizada).

**Materiales (máx. 4):** `FUR_Mat_BrickDark` `#4A2E22` · `FUR_Mat_BronzeDark` `#6E5A28` (engranajes/marco) · `FUR_Mat_CopperVerdigris` `#4E8A6A` (cúpula) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 2 (faro/ventanas clave).

**Presupuesto:** ≤ 50.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_02_BaroloRotwang`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/barolo-rotwang.glb`; asset id `landmark.barolo-rotwang` (`draco: true`).

---

## Criterios de aceptación

1. Las TRES secciones (horno/engranajes/cúpula-faro) se leen de inmediato.
2. `BeaconNode` presente y centrado en el faro.
3. ≤ 50.000 tris; Draco; `npm run assets:verify` pasa.
