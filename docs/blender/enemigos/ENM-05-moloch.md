# ENM-05 — MOLOCH-DEL-PLATA (jefe: núcleo + 4 anillos)

**Asset id:** `boss.moloch` · **Destino:** `public/models/boss/moloch-core.glb` + `public/models/boss/moloch-ring-a/b/c/d.glb` · **Categoría:** jefe (núcleo riggeado + 4 anillos separados) · **Presupuesto:** núcleo 40.000 tris / anillos 6.000 tris cada uno

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras mecánicas monumentales estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el JEFE FINAL en DOS archivos separados: (A) el núcleo, (B) un anillo-pasarela exportado 4 veces con variantes de escala.

## PARTE A — El Corazón (núcleo): `moloch-core.glb`

**Asset:** esfera armilar colosal Ø12 m: corazón-máquina de bronce, acero y cristal líquido suspendido en el centro de la Cúpula de Babel. NO es un robot con cara: es un órgano mecánico. Late (escala) y gira errático (el motor anima); aquí van las piezas que giran.

**Construcción (nodos exactos):**
- `CoreSphere` — esfera interior Ø6 m de "cristal líquido" translúcido ámbar con fracturas geométricas incrustadas (relieves) — el "corazón" que late (sub-nodo `HeartPulse` para el motor:Empty central).
- `ArmillaryBand_A/B/C` — 3 bandas armilares de bronce Ø9 m entrelazadas (meridiano, ecuador, diagonal), cada una con inscripciones grabadas geométricas y remaches.
- `ValveRing` — anillo de 12 válvulas de vapor (KIT-16 miniaturizadas, Ø0.6 m) alrededor del ecuador: nodos `Valve_01..12` (el motor dispara chorros desde 2 aleatorias).
- `LaserEmitters` — 2 emisores de láser frontal Ø0.4 m en la banda ecuatorial opuestos entre sí (nodo `Laser_01/02` con Empty apuntando hacia fuera).
- `CageFrame` — jaula estructural de vigas (8 varillas curvas Ø0.08 m) que sostiene el conjunto con rodamientos visibles.
- `SuspensionNode` — Empty arriba (anclaje de la suspensión con la cúpula) y `HeartNode` en el centro exacto (anclaje para absorber la frecuencia caótica).

**Materiales (máx. 4):** `FUR_Mat_Brass` `#B08D3C` (bandas) · `FUR_Mat_IronCast` `#2B2E33` (jaula/válvulas) · `FUR_Mat_GlassMolten` `#E8A33D` translúcido α0.5 **emissive 1.2** (cristal líquido) · `FUR_Mat_SteelPolished` `#8A9096` (emisores).

**Presupuesto A:** ≤ 40.000 tris.

## PARTE B — Anillo-pasarela: `moloch-ring-a.glb` (+variantes b/c/d)

**Asset:** anillo-pasarela giratorio Ø interior 18 m (banda de 3 m de ancho, espesor 0.6 m): pisos estriados con barandilla de hierro en el borde interior y exterior, soportes radiales hacia el centro, y un "regulator socket" encastrado donde se montan los reguladores. Se exporta UNA vez; el motor instancia 4 copias escaladas (Ø 18/26/34/42).

**Construcción (nodos exactos):**
- `RingWalkway` — banda anular de pisos estriados (reusar estilo KIT-17) con juntas cada 30°.
- `Railings` — barandillas de hierro (estilo KIT-08) en ambos bordes, con 36 montantes.
- `SupportSpokes` — 8 soportes radiales (vigas en I hacia el centro) con rodamientos interiores.
- `RegulatorSocket` — pedestal encastrado Ø1.2 m en el piso (posición fija: ángulo 0°) donde se monta el regulador de anillo (PROP-N8-03).

**Materiales B (máx. 2):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33`.

**Presupuesto B:** ≤ 6.000 tris por anillo.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíces únicas `FUR_ENM_05_MolochCore` y `FUR_ENM_05_MolochRing`; origen del anillo en el CENTRO del anillo (eje Z = eje de giro); origen del núcleo en el centro de la esfera; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** 5 archivos: `public/models/boss/moloch-core.glb`, `moloch-ring-a.glb`; asset ids `boss.moloch` y `boss.moloch-ring` (`draco: true`).

---

## Criterios de aceptación

1. Núcleo: `HeartNode` en el centro exacto (el juego absorbe desde ahí); 12 válvulas y 2 láseres como nodos.
2. Anillo: origen centrado en el eje de giro; `RegulatorSocket` en ángulo 0°; escala limpia 1×–2.33×.
3. Presupuestos A/B respetados; materiales según hex.
4. `npm run assets:verify` pasa para los 5 archivos.
