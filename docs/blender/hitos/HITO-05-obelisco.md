# HITO-05 — El Obelisco Cronométrico

**Asset id:** `landmark.obelisco` · **Destino:** `public/models/landmarks/obelisco.glb` · **Categoría:** hito arquitectónico (portal de endgame) · **Presupuesto:** 30.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de monumentos estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente monumento. Es el eje físico del Reloj de Diez Horas y el acceso a la Cúpula de Babel (N8): una aguja monumental.

**Monumento:** el Obelisco Cronométrico: aguja de piedra blanca y latón (recuerdo del Obelisco porteño monumentalizado) en la Plaza de la Convergencia. Base con reloj de 10 horas en cada cara, fuste con líneas de latón, coronado por un anillo-armilar de bronce que gira (el motor lo anima) señalando la "hora armónica".

**Dimensiones:** 70 m de alto total: plaza/basamento 12×12×8 m, fuste 3×3×50 m (afinando a 1.5), anillo coronal Ø8 m + remate 6 m. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `PlazaBase` — basamento escalonado (2 escalones de 2 m) de piedra con molduras de latón y 4 escalinatas (una por cara).
- `ClockFaces` — 4 esferas de reloj Ø5 m (una por cara del basamento): marco de latón, esfera de cristal lechoso, 10 marcas de hora en relieve y agujas de bronce (modeladas estáticas: el motor las anima). Nodos `ClockFace_N/E/S/W`.
- `Shaft` — fuste de piedra blanca con 10 líneas horizontales de latón (una por hora) y vértice biselado.
- `ArmillaryCrown` — anillo-armilar coronal Ø8 m de bronce: 2 aros entrelazados + aguja polar, con rodamiento central (nodo `CrownSpin` para el motor).
- `Pinnacle` — remate en aguja de latón con esfera emisiva blanca (Ø0.5 m).
- `PortalGate` — en la cara norte de la base: puerta ceremonial de 3×5 m con marco de latón y emblema del diapasón en relieve (el acceso a N8; puerta modelada cerrada, el motor la abre).

**Materiales (máx. 4):** `FUR_Mat_StoneWhite` `#D9D4C8` roughness 0.7 · `FUR_Mat_Brass` `#B08D3C` metallic 0.9 · `FUR_Mat_GlassMilk` `#EDEAE2` roughness 0.4 (esferas de reloj) · `FUR_Mat_GlowWhite` `#EDEAE2` emissive 2 (esfera del remate).

**Presupuesto:** ≤ 30.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_05_Obelisco`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/obelisco.glb`; asset id `landmark.obelisco` (`draco: true`).

---

## Criterios de aceptación

1. Silueta de "obelisco con corona armilar" única en el skyline.
2. `ClockFace_N/E/S/W` y `CrownSpin` presentes con pivotes correctos (agujas y anillo giran en el motor).
3. ≤ 30.000 tris; Draco; `npm run assets:verify` pasa.
