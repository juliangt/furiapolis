# KIT-07 — Cúpula de cobre verde (cardenillo)

**Asset id:** `kit.dome-copper` · **Destino:** `public/models/kit/dome-copper.glb` · **Categoría:** kit modular · **Niveles:** N5–N8 (skyline cívico)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** cúpula de cobre oxidado en verde cardenillo (las cúpulas porteñas del centro: Congreso, galerías): media esfera apuntada con tambor cuadrado de base, nervios radiales salientes y linterna con aguja. Es la firma visual del skyline de Furiápolis junto a los escalones Art Déco.

**Dimensiones:** base 6×6 m (tambor) × altura total 6.5 m (tambor 1.2 + cúpula 3.6 + linterna 1.7). Origen en el centro de la base (z = 0).

**Construcción por partes (nodos exactos):**
- `Drum` — tambor cuadrado 6×6×1.2 m con 4 ventanas de arco de medio punto (1.0×1.6 m) huecas (marco y cristal oscuro).
- `Cornice` — cornisa de transición (6.4×6.4×0.25 m) con dentículos sugeridos por biseles.
- `DomeShell` — media esfera apuntada (óvalo verticalizado) Ø5.6 m × 3.6 m de alto, con 16 nervios radiales salientes (2 cm) siguiendo la curva.
- `Lantern` — linterna cilíndrica Ø1.2 m × 1.2 m con 8 columnitas y anillo superior de latón.
- `Finial` — aguja final de 0.5 m con remate esférico de latón (Ø0.12 m).

**Materiales (máx. 3):** `FUR_Mat_CopperVerdigris` `#4E8A6A` metallic 0.6 roughness 0.55 · `FUR_Mat_CopperDark` `#3E7A5E` para nervios y sombras · `FUR_Mat_Brass` `#B08D3C` metallic 0.9 roughness 0.35 para remates y anillos.

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_07_DomeCopper`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/dome-copper.glb`; asset id `kit.dome-copper` (`draco: true`).

---

## Criterios de aceptación

1. Silueta de cúpula porteña inequívoca; verde cardenillo correcto.
2. Nodos `Drum/Cornice/DomeShell/Lantern/Finial` presentes; ventanas del tambor huecas.
3. ≤ 6.000 tris; materiales según hex.
4. Escalable como variedad de skyline (escala no uniforme permitida 0.5×–1.5× en instancias).
5. `npm run assets:verify` pasa.
