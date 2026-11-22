# KIT-12 — Engranaje grande

**Asset id:** `kit.gear-large` · **Destino:** `public/models/kit/gear-large.glb` · **Categoría:** kit modular (mecanismos)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** engranaje ciclópeo (hermano mayor de KIT-10/11): disco calado con 8 radios, 36 dientes, dentado interior opcional en el aro, buje masivo con eje octogonal y plataformas de acceso integradas (dos escalones metálicos pegados al aro, como pasarela de mantenimiento). Pieza protagonista de salas de máquinas y del foso del Teatro.

**Dimensiones:** Ø5.0 m × 0.5 m de espesor. Origen en el centro del disco (z = eje de giro).

**Construcción por partes (nodos exactos):**
- `GearRing` — aro dentado: 36 dientes (alto 0.22 m), anillo exterior Ø5.0 m, espesor 0.5 m.
- `Spokes` — 8 radios en cruz (sección 0.2×0.2 m) cada 45°.
- `Hub` — buje masivo Ø0.6 m saliente 0.12 m por cara, agujero octogonal de 0.2 m.
- `InnerTeeth` — dentado interior en el aro (36 muescas pequeñas hacia adentro, 0.08 m) opcional pero deseado.
- `WalkwayA`, `WalkwayB` — dos plataformas de mantenimiento metálicas (0.8×1.2×0.06 m) pegadas al aro en lados opuestos, con barandilla mínima de 2 montantes.

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` · `FUR_Mat_BrassDark` `#8A6B2C` dientes · `FUR_Mat_SteelRiveted` `#3A3F44` pasarelas.

**Presupuesto:** ≤ 5.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_12_GearLarge`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/gear-large.glb`; asset id `kit.gear-large` (`draco: true`).

---

## Criterios de aceptación

1. Familia consistente con KIT-10/11; presencia monumental (puede ser la pieza central de una sala).
2. Origen en eje de giro; nodos `GearRing/Spokes/Hub/InnerTeeth/WalkwayA/WalkwayB` presentes.
3. ≤ 5.000 tris; materiales según hex.
4. `npm run assets:verify` pasa.
