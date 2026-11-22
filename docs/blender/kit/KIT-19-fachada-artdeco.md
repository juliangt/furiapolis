# KIT-19 — Panel de fachada Art Déco

**Asset id:** `kit.facade-artdeco` · **Destino:** `public/models/kit/facade-artdeco.glb` · **Categoría:** kit modular (urbano) · **Niveles:** N5–N8

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** panel modular de fachada de rascacielos escalonado (estilo Kavanagh / racionalismo con ornamento Déco): cuerpo de muro con ventana alta de parteluces metálicos, marco escalonado saliente y relieves verticales. Los rascacielos de fondo de Furiápolis se componen apilando estos paneles.

**Dimensiones:** 4.0 m (X) × 0.6 m (Y, grosor de muro) × 8.0 m (Z, dos plantas de 4 m). Origen en el centro de la base (z = 0). La fachada mira hacia +Y.

**Construcción por partes (nodos exactos):**
- `WallCore` — cuerpo 4×0.6×8 m con relieve de 3 retranques verticales (franjas de 0.2 m, profundidad 0.05 m) que suben toda la altura (líneas de escurrimiento Déco).
- `Window_A`, `Window_B` — dos ventanas altas (1.6×2.8 m, una por planta, a 1.2 y 5.2 m de altura): marco metálico escalonado saliente 0.12 m, parteluces verticales (3 montantes Ø0.03) y vidrio oscuro plano.
- `Spandrels` — 2 paneles intermedios entre ventanas (1.6×0.9 m) con relieve geométrico de zigzag (profundidad 0.03 m).
- `Coping` — remate superior escalonado (3 retranques, 0.4 m de alto) con goterón inferior.
- `MullionFrame` — jamba vertical decorativa central (0.3 m de ancho, saliente 0.08 m) que articula el panel.

**Materiales (máx. 4):** `FUR_Mat_ConcreteLight` `#C9C2B4` roughness 0.75 (muro racionalista) · `FUR_Mat_BronzeDark` `#6E5A28` metallic 0.85 roughness 0.4 (marcos/parteluces, bronce oxidado oscuro) · `FUR_Mat_GlassDark` `#22303A` roughness 0.15 (vidrio) · `FUR_Mat_StoneWhite` `#D9D4C8` (remates).

**Presupuesto:** ≤ 5.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_19_FacadeArtDeco`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/facade-artdeco.glb`; asset id `kit.facade-artdeco` (`draco: true`).

---

## Criterios de aceptación

1. Paneles apilados verticalmente (8 m módulo) y contiguos en X (4 m módulo) forman fachadas continuas.
2. Nodos `WallCore/Window_A/Window_B/Spandrels/Coping/MullionFrame` presentes.
3. ≤ 5.000 tris; 4 materiales según hex.
4. `npm run assets:verify` pasa.
