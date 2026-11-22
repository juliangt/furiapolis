# KIT-17 — Placa de suelo / plataforma metálica

**Asset id:** `kit.plate-floor` · **Destino:** `public/models/kit/plate-floor.glb` · **Categoría:** kit modular (estructura)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** módulo de piso metálico industrial: placa de acero estriado (patrón antiderrapante de 5 barrales) con borde de angulos remachado, 4 tapas de registro opcionales y drenaje embutido en una esquina. La superficie de suelo por defecto de usinas, diques y torres.

**Dimensiones:** 2.0×2.0 m × 0.1 m de alto. Origen en el centro de la base (z = 0, cara superior a z = 0.1).

**Construcción por partes (nodos exactos):**
- `PlateCore` — placa 2×2×0.08 m con patrón de barrales (5 barras por metro, relieve 0.008 m, direcciones alternadas a 45°).
- `EdgeFrames` — borde perimetral de perfil en L (0.06 m) con remaches Ø0.03 cada 0.5 m.
- `AccessCovers` — 2 tapas de registro cuadradas 0.3×0.3 m embutidas (relieve −0.01 m) con anillo de izaje.
- `DrainGrate` — rejilla de drenaje 0.3×0.3 m en una esquina (lamillas cruzadas hundidas 0.01 m).

**Materiales (máx. 2):** `FUR_Mat_SteelRiveted` `#3A3F44` metallic 0.8 roughness 0.5 · `FUR_Mat_SteelRust` `#4A3B32` para tapas/rejilla.

**Presupuesto:** ≤ 2.000 tris (¡la textura de barrales es geometría barata, no exagerar relieve!). UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_17_PlateFloor`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/plate-floor.glb`; asset id `kit.plate-floor` (`draco: true`).

---

## Criterios de aceptación

1. Módulos contiguos (2×2) encajan sin gaps en grillas grandes (el piso base de los niveles).
2. Patrón antiderrapante legible de cerca sin coste (≤ 2.000 tris).
3. Nodos `PlateCore/EdgeFrames/AccessCovers/DrainGrate` presentes.
4. `npm run assets:verify` pasa.
