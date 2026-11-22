# KIT-16 — Válvula gigante manual

**Asset id:** `kit.valve-giant` · **Destino:** `public/models/kit/valve-giant.glb` · **Categoría:** kit modular (mecanismos)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** válvula industrial gigante de volante manual (las de las salas de máquinas de la Usina y el Palacio de las Aguas): cuerpo de fundición en Y con bridas, volante de rueda dentada de latón con radios, husillo roscado, indicador de posición en placa y grillete de candado. Presencia escultórica: parece un monumento al trabajo.

**Dimensiones:** cuerpo Ø0.8 m sobre eje horizontal X; volante Ø1.2 m vertical (plano YZ) a 0.9 m del eje del cuerpo; alto total ~1.6 m sobre pedestal de tubería Ø0.5 m. Origen en el centro de la base del pedestal (z = 0).

**Construcción por partes (nodos exactos):**
- `PipeStub` — tramo de tubería Ø0.5 m de 0.6 m de alto con brida inferior (base).
- `ValveBody` — cuerpo en Y Ø0.8 m con costillas de fundición (4 nervios radiales) y bridas laterales Ø0.6 m sobre el eje X.
- `Handwheel` — volante Ø1.2 m: aro con 24 dientes sugeridos por biseles, 6 radios Ø0.04 m y cubo central Ø0.18 m. Nombrar también `Handwheel_Spin` si se desea sub-nodo de rotación (opcional).
- `Spindle` — husillo roscado Ø0.08 m (16 estrías helicoidales sugeridas) uniendo cuerpo y volante.
- `PositionPlate` — placa indicadora 0.2×0.3 m con flecha en relieve y escala de 5 muescas.
- `LockHasp` — grillete con candado pequeño (Ø0.1 m) en el volante.

**Materiales (máx. 3):** `FUR_Mat_IronCast` `#2B2E33` (cuerpo/tubería) · `FUR_Mat_Brass` `#B08D3C` (volante) · `FUR_Mat_SteelRust` `#4A3B32` (placa).

**Presupuesto:** ≤ 4.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_16_ValveGiant`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/valve-giant.glb`; asset id `kit.valve-giant` (`draco: true`).

---

## Criterios de aceptación

1. Presencia monumental; volante claramente rotativo (el motor lo animará).
2. Nodos `PipeStub/ValveBody/Handwheel/Spindle/PositionPlate/LockHasp` presentes.
3. ≤ 4.000 tris; materiales según hex.
4. `npm run assets:verify` pasa.
