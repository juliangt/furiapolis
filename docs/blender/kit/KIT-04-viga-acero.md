# KIT-04 — Viga de acero remachado (recta modular)

**Asset id:** `kit.beam-riveted` · **Destino:** `public/models/kit/beam-riveted.glb` · **Categoría:** kit modular

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** viga maestra de acero remachado (perfil en I) usada en toda la ciudad: estructuras portuarias, pasarelas, edificios. Acero oscuro con remaches grandes visibles y placas de unión en los extremos. Es la pieza estructural más repetida del juego: debe leerse a 50 m de distancia.

**Dimensiones:** 4.0 m (X, largo) × 0.25 m (Y, ancho del ala) × 0.45 m (Z, alto del alma). Origen en el centro geométrico del volumen (x=0, y=0, z=0 al centro de la viga — EXCEPCIÓN de la regla de base: esta pieza es estructural centrada).

**Construcción por partes (nodos exactos):**
- `BeamCore` — perfil en I: dos alas de 0.25×0.03 m y alma de 0.39×0.03 m, largo 4 m.
- `EndPlate_L`, `EndPlate_R` — placas de unión en cada extremo (0.4×0.5×0.02 m) con 6 remaches de 4 cm cada una.
- `Rivets` — filas de remaches sobre ambas alas: 8 remaches de 4 cm por ala, espaciados cada 0.5 m.
- `GussetPlate` — cartela triangular central en la parte superior (0.3×0.3 m) para colgar piezas (punto de anclaje de grúas/cables).

**Materiales (máx. 2):** `FUR_Mat_SteelRiveted` `#3A3F44` metallic 0.85 roughness 0.45 · `FUR_Mat_SteelRust` variación `#4A3B32` roughness 0.8 para las placas de extremo.

**Presupuesto:** ≤ 1.500 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_04_BeamRiveted`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/beam-riveted.glb`; asset id `kit.beam-riveted` (`draco: true`).

---

## Criterios de aceptación

1. Perfil en I reconocible a distancia; remaches visibles pero no ruidosos.
2. Nodos `BeamCore/EndPlate_L/R/Rivets/GussetPlate` presentes.
3. ≤ 1.500 tris (se instanciará miles de veces).
4. Instanciable sin coste: origen centrado, escala 1.
5. `npm run assets:verify` pasa.
