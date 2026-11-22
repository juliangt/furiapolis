# KIT-10 — Engranaje pequeño

**Asset id:** `kit.gear-small` · **Destino:** `public/models/kit/gear-small.glb` · **Categoría:** kit modular (mecanismos)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** engranaje de bronce de relojería monumental, tamaño pequeño: disco macizo con 16 dientes trapezoidales, buje central con agujero de eje cuadrado y 4 tapas de remache decorativas. Es parte de la familia de 3 tamaños (KIT-10/11/12) que encajan visualmente entre sí: mismo estilo de diente (módulo de dentado proporcional), misma familia de material.

**Dimensiones:** Ø0.8 m × 0.15 m de espesor. Origen en el centro del disco (EXCEPCIÓN de regla de base: pieza rotacional centrada, z = eje de giro).

**Construcción por partes (nodos exactos):**
- `GearBody` — disco Ø0.8 m con 16 dientes trapezoidales (alto de diente 0.09 m, inclinados levemente: apariencia de engranaje recto).
- `Hub` — buje central Ø0.16 m saliente 0.05 m por ambas caras, con agujero cuadrado de 0.06 m de lado (pasa un eje cuadrado).
- `HubRivets` — 4 remaches de Ø0.03 m dispuestos en círculo Ø0.24 m alrededor del buje (una sola cara).

**Materiales (máx. 2):** `FUR_Mat_Brass` `#B08D3C` metallic 0.9 roughness 0.35 · `FUR_Mat_BrassDark` `#8A6B2C` roughness 0.5 para dientes (desgaste).

**Presupuesto:** ≤ 1.500 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_10_GearSmall`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/gear-small.glb`; asset id `kit.gear-small` (`draco: true`).

---

## Criterios de aceptación

1. Familia visual consistente con KIT-11/12 (mismo estilo de diente y buje).
2. Origen en el centro del eje: rota limpio en el motor.
3. Nodos `GearBody/Hub/HubRivets` presentes; ≤ 1.500 tris.
4. `npm run assets:verify` pasa.
