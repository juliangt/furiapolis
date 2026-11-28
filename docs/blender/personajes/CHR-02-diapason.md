# CHR-02 — Diapasón Cronométrico (herramienta)

**Asset id:** `tool.diapason` · **Destino:** `public/models/chars/diapason.glb` · **Categoría:** herramienta (acople de antebrazo) · **Presupuesto:** 8.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), la siguiente herramienta.

**Herramienta:** el Diapasón Cronométrico: instrumento de precisión acoplado al antebrazo derecho de Juan. Es el "arma" del juego: debe leerse como instrumento de relojero monumental, no como tecnología sci-fi. Latón, acero finísimo, cristal ámbar. Mezcla relojería suiza monumental y Art Déco.

**Diseño:** brazalete rígido de cuero y acero que abraza el antebrazo; sobre él, un cuerpo de latón rectangular con 3 indicadores de ranura (ventanitas con cristal de color), un timón de precisión (dos agujas), un diafragma de latón que vibra (parte frontal) y dos varas metálicas paralelas (el diapasón propiamente dicho) que sobresalen hacia la mano, con bobinas de cobre enrolladas en su base.

**Construcción (nodos exactos):**
- `Bracelet` — brazalete semicilíndrico (radio interno 0.055 m para antebrazo, ancho 0.08 m) de cuero oscuro con hebilla de latón y 3 correas cruzadas.
- `Body` — caja de latón 0.18×0.09×0.06 m montada sobre el brazalete, con biselado de aristas y remaches Ø0.008 en las esquinas.
- `SlotIndicators` — 3 ventanitas (0.03×0.02 m) en fila sobre el cuerpo con cristales (una por ranura); nodos hijos `IndicatorSlot0/1/2` para que el motor les cambie el color según banda. La ventanita activa sobresale 2 mm (nodo `ActiveSlotFlag` que rota 45°).
- `TuningBars` — las dos varas del diapasón: barras de acero 0.22×0.012×0.02 m paralelas, separación 0.03 m, apuntando hacia la mano (+Y), con contrapesos esféricos en la punta (Ø0.02).
- `CoilWrap` — bobina de cobre en la base de las varas: 8 vueltas visibles de toroide Ø0.03.
- `VibrationDiaphragm` — diafragma circular de latón perforado (Ø0.06 m, patrón radial de agujeros) en la cara frontal del cuerpo: el nodo que "vibra" al absorber.
- `GlowNode` — Empty en la punta de las varas: anclaje para el haz/partículas del motor.

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` metallic 0.9 roughness 0.3 (cuerpo) · `FUR_Mat_SteelPolished` `#8A9096` metallic 1.0 roughness 0.15 (varas) · `FUR_Mat_CopperWire` `#8A5A32` metallic 0.85 roughness 0.4 (bobina). Los cristales de las ranuras: material base translúcido neutro (el motor les asigna banda).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen.

**Orientación de montaje:** diseñada para colocarse sobre el antebrazo derecho (nodo `ForkMount` de Juan): el eje +Y del asset apunta hacia la mano, las varas (`TuningBars`) hacia adelante. Origen del objeto en el centro del brazalete.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_CHR_02_Diapason`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/chars/diapason.glb`; asset id `tool.diapason` (`draco: true`).

---

## Criterios de aceptación

1. Lectura inmediata como "diapasón/instrumento de relojero", no como arma.
2. Nodos `IndicatorSlot0/1/2`, `ActiveSlotFlag`, `VibrationDiaphragm`, `GlowNode` presentes (el motor los anima).
3. ≤ 8.000 tris; materiales según hex.
4. Monta en `ForkMount` sin ajustes manuales (radios compatibles).
5. `npm run assets:verify` pasa.
