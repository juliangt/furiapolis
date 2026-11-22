# KIT-14 — Tubería codo 90° con brida

**Asset id:** `kit.pipe-elbow` · **Destino:** `public/models/kit/pipe-elbow.glb` · **Categoría:** kit modular (mecanismos)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** codo de 90° de la familia de tuberías (KIT-13): cuarto de toro Ø0.4 m con brida en cada boca, radios de curvatura generosos, pernos visibles y soporte de collarín en la esquina exterior. Debe casar sección y bridas exactamente con KIT-13.

**Dimensiones:** curva de 90° con radio de eje R = 0.6 m; bocas alineadas con ejes X y Z (entra por −X, sale por +Z). Origen en el centro de curvatura del eje.

**Construcción por partes (nodos exactos):**
- `ElbowCore` — cuarto de toro Ø0.4 m, R=0.6 m.
- `Flange_In`, `Flange_Out` — bridas Ø0.56×0.06 m en cada boca con 8 pernos Ø0.05.
- `CornerSupport` — soporte en la esquina exterior de la curva: varillaje en L con tensores hacia ambas bocas (sección Ø0.02).
- `DrainPlug` — purgador pequeño (Ø0.08 m) en el punto más bajo de la curva con cabeza hexagonal.

**Materiales (máx. 2):** idénticos a KIT-13 (`FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_SteelRust` `#4A3B32`).

**Presupuesto:** ≤ 1.800 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_14_PipeElbow`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/pipe-elbow.glb`; asset id `kit.pipe-elbow` (`draco: true`).

---

## Criterios de aceptación

1. Secciones y bridas idénticas a KIT-13 (unión visual perfecta).
2. Origen en centro de curvatura; nodos `ElbowCore/Flange_In/Flange_Out/CornerSupport/DrainPlug` presentes.
3. ≤ 1.800 tris; materiales según hex.
4. `npm run assets:verify` pasa.
