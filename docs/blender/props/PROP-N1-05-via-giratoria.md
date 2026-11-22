# PROP-N1-05 — Vía giratoria (plataforma rotativa de vías)

**Asset id:** `prop.n1.turntable` · **Destino:** `public/models/props/n1-turntable.glb` · **Nivel:** N1 (PUZ-01-B) · **Presupuesto:** 7.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (plataforma móvil del puzle PUZ-01-B).

**Prop:** vía giratoria de depósito ferroviario (mesa rotativa): disco macizo empotrado con rieles empotrados en cruz, dentado perimetral visible, foso circundante con vigas de soporte, motor de tracción lateral con poleas, e indicador de orientación con flecha en el piso. El jugador la sincroniza (frecuencia media) para alinear vías y cruzar el foso.

**Dimensiones:** disco Ø12 m × 0.4 m de alto (empotrado: sobresale 0.1 m del piso del nivel); foso perimetral sugerido por el entorno (no incluye). Origen en el CENTRO del disco (z = 0 en el piso, eje Z = eje de giro).

**Construcción (nodos exactos):**
- `TurntableDisc` — disco de acero con juntas radiales cada 30° y placa central de pivote con pernos.
- `TrackInlays` — rieles empotrados en cruz: 4 pares de rieles (sección de riel real 0.07×0.12 m, separación 1.435 m) sobre durmientes hundidos.
- `GearRing` — dentado perimetral exterior (72 dientes, estilo KIT-11 agrandado, saliente 0.08 m).
- `PitBeams` — 8 vigas radiales del foso bajo el disco (visibles 0.1 m).
- `DriveMotor` — motor de tracción lateral con polea-cadena hacia el dentado (caja 0.8×0.6×0.7 m con aletas).
- `OrientationArrow` — flecha de latón incrustada en el piso del disco (0.8 m) — el "estado" visible de la rotación.
- `SpinNode` — Empty central para el giro del motor (el disco completo rota aquí).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (dentado/motor) · `FUR_Mat_Brass` `#B08D3C` (flecha).

**Presupuesto:** ≤ 7.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N1_05_Turntable`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n1-turntable.glb`; asset id `prop.n1.turntable` (`draco: true`).

---

## Criterios de aceptación

1. Origen centrado en eje de giro; rieles empotrados alineados con rieles de nivel (separación 1.435 m).
2. Dentado + motor comunican "esto rota con mecanismo" (legible).
3. ≤ 7.000 tris; `npm run assets:verify` pasa.
