# KIT-11 — Engranaje mediano

**Asset id:** `kit.gear-medium` · **Destino:** `public/models/kit/gear-medium.glb` · **Categoría:** kit modular (mecanismos)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** engranaje mediano de la familia de relojería monumental (hermano de KIT-10/12): disco calado con 6 radios en cruz, 24 dientes, buje con agujero de eje cuadrado y anillo interior de refuerzo. Mismo estilo de diente y materiales que el pequeño para que engranen visualmente.

**Dimensiones:** Ø2.0 m × 0.3 m de espesor. Origen en el centro del disco (z = eje de giro).

**Construcción por partes (nodos exactos):**
- `GearRing` — aro dentado: 24 dientes trapezoidales (alto 0.14 m) sobre anillo exterior Ø2.0 m, espesor 0.3 m.
- `Spokes` — 6 radios en cruz (sección 0.12×0.12 m) uniendo buje y aro, dispuestos cada 60°.
- `Hub` — buje central Ø0.3 m saliente 0.08 m por cara, agujero cuadrado 0.1 m de lado.
- `ReinforceRing` — anillo interior de refuerzo Ø0.9 m (sección 0.1×0.1) entre radios.
- `HubRivets` — 6 remaches Ø0.04 m en círculo Ø0.45 m (una cara).

**Materiales (máx. 2):** `FUR_Mat_Brass` `#B08D3C` metallic 0.9 roughness 0.35 · `FUR_Mat_BrassDark` `#8A6B2C` para dientes.

**Presupuesto:** ≤ 3.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_11_GearMedium`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/gear-medium.glb`; asset id `kit.gear-medium` (`draco: true`).

---

## Criterios de aceptación

1. Familia consistente con KIT-10/12; dientes proporcionalmente iguales.
2. Origen en eje de giro; rotación limpia.
3. Nodos `GearRing/Spokes/Hub/ReinforceRing/HubRivets` presentes; ≤ 3.000 tris.
4. `npm run assets:verify` pasa.
