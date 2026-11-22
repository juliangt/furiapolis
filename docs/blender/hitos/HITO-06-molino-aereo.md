# HITO-06 — La Confitería del Molino Aéreo

**Asset id:** `landmark.molino-aereo` · **Destino:** `public/models/landmarks/molino-aereo.glb` · **Categoría:** hito arquitectónico (refugio del Gremio) · **Presupuesto:** 35.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de edificios estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente edificio emblemático SIN interior completo (el interior-refugio del Gremio se compone con kit cuando haga falta). Prioridad: warm landmark único: el único lugar "amable" del juego.

**Edificio:** la Confitería del Molino Aéreo (recuerdo de la Confitería del Molino en Callao y Rivadavia): torre de esquina con cúpula, vitrales iluminados y —su firma— un GRAN MOLINO DE ASPAS DE BRONCE montado en la esquina elevada (gira lento: el motor lo anima). Es el refugio neutral del Gremio de Afinadores y punto de mejora de herramientas. 30 m de alto.

**Dimensiones:** huella 18×18 m en L (esquina); torre central 30 m; molino Ø12 m montado a 24 m. Origen en el centro de la base de la torre.

**Construcción (nodos exactos):**
- `CornerBuilding` — cuerpo en L de 4 plantas (4.5 m c/u) con fachada de mampostería clara, marquesinas de vidrio sobre los ingresos y window-shop iluminados en planta baja.
- `Tower` — torre central de 2 plantas extra con arcos gemelos y balaustradas.
- `Dome` — cúpula apuntada de cobre verde Ø8 m con linterna (estilo KIT-07 estilizada).
- `Windmill` — EL MOLINO: eje horizontal saliente en la esquina a 24 m con 4 aspas de bronce de 12 m de diámetro total: celosías geométricas de lamas curvas, centro con rosetón de vitral (cristal ámbar). Nodo `MillSpin` en el eje (el motor lo rota lento). Sub-nodo `MillHub` con el rosetón.
- `StainedGlassBand` — banda de vitrales geométricos (motivos de diapasones y engranajes) entre planta 3 y 4, emisiva cálida.
- `GuildSign` — letrero colgante del Gremio: placa de latón Ø1 m con emblema del diapasón en relieve, sobre brazo de hierro forjado.

**Materiales (máx. 4):** `FUR_Mat_StoneWarm` `#C9C2B4` (mampostería) · `FUR_Mat_Brass` `#B08D3C` (molino/letrero) · `FUR_Mat_CopperVerdigris` `#4E8A6A` (cúpula) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 1.5 (vitrales/rosetón).

**Presupuesto:** ≤ 35.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_06_MolinoAereo`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/molino-aereo.glb`; asset id `landmark.molino-aereo` (`draco: true`).

---

## Criterios de aceptación

1. El molino es EL rasgo identitario (Ø12 m, eje a 24 m) con `MillSpin` correcto.
2. Calidez: vitrales emisivos contrastan con el resto del skyline frío.
3. ≤ 35.000 tris; Draco; `npm run assets:verify` pasa.
