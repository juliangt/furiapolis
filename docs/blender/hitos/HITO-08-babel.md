# HITO-08 — La Cúpula de Babel (arena del jefe)

**Asset id:** `landmark.babel-dome` · **Destino:** `public/models/landmarks/babel-dome.glb` · **Categoría:** hito arquitectónico (arena, fondo de combate) · **Presupuesto:** 50.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de arquitectura monumental estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), la siguiente estructura SIN interior jugable (la arena de combate se compone con anillos de ENM-05 y props N8). Este asset es la ENVOLVENTE: cúpula, suspensiones y borde de la plataforma.

**Estructura:** la Cúpula de Babel: cúpula celeste de bronce y vidrio Ø90 m sobre una plataforma circular suspendida a +350 m, sobre el mar de nubes. 16 nervios radiales bajan de la linterna a la cornisa; 16 cadenas de suspensión anclan la plataforma; las ventanas de la cúpula muestran la tormenta eléctrica afuera (el cielo lo pone el motor). Es la sala del trono de la ciudad.

**Dimensiones:** cúpula Ø90 m (interior libre 80 m), altura de cúpula 45 m; plataforma anular Ø100×2 m de espesor con borde de balaustrada. Origen en el centro de la base de la plataforma (z = 0).

**Construcción (nodos exactos):**
- `PlatformRing` — plataforma circular Ø100×2 m: pisos de piedra clara con retícula geométrica de latón incrustada (patrón de reloj de 10 horas radial), borde con balaustrada de bronce de 1.1 m.
- `DomeShell` — media esfera Ø90×45 m de nervios de bronce + paños de vidrio esmerilado claro (16 nervios radiales, 3 anillos de refuerzo).
- `LanternApex` — linterna superior Ø10×8 m con aguja de 6 m y anillo de latón (por aquí "entra" el rayo de la tormenta en la escena final).
- `SuspensionChains` — 16 cadenas de acero de Ø0.08 m desde el anillo de la cornisa hasta la plataforma (catenaria sutil), cada una nodo `Chain_01..16`.
- `EntryStair` — escalinata ceremonial de acceso desde el ascensor del Obelisco (8×5 m, 6 escalones) en el borde norte con portal de latón.
- `ObservationPort` — 4 miradores semiesféricos (Ø6 m) incrustados en la cornisa con visores de cristal (uno nodo `VantageNode` para cámara cinemática).

**Materiales (máx. 4):** `FUR_Mat_Brass` `#B08D3C` (nervios/balaustradas/retícula) · `FUR_Mat_StoneWhite` `#D9D4C8` (plataforma) · `FUR_Mat_GlassFrost` `#D8D8D0` translúcido α0.3 (paños de cúpula) · `FUR_Mat_SteelRiveted` `#3A3F44` (cadenas).

**Presupuesto:** ≤ 50.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_08_BabelDome`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/babel-dome.glb`; asset id `landmark.babel-dome` (`draco: true`).

---

## Criterios de aceptación

1. La plataforma limpia (Ø100) recibe los anillos del jefe (ENM-05) y los props N8 sin colisionar.
2. `Chain_01..16` con pivotes en la cornisa (el motor puede tensarlas).
3. ≤ 50.000 tris; Draco; `npm run assets:verify` pasa.
4. Escala sobrehumana legible desde la plataforma (prueba de cámara en el punto de jugador).
