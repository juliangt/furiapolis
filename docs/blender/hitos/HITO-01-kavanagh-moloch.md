# HITO-01 — El Coloso Kavanagh-Moloch

**Asset id:** `landmark.kavanagh-moloch` · **Destino:** `public/models/landmarks/kavanagh-moloch.glb` · **Categoría:** hito arquitectónico (fondo + shell de entrada) · **Presupuesto:** 50.000 tris · **.glb máx:** 2.5 MB

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de arquitectura low-poly estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente edificio emblemático SIN interior (shell exterior; lo jugable se compone aparte con kit). Es un edificio de FONDO y MONUMENTO: prioridad absoluta a la silueta.

**Edificio:** el Coloso Kavanagh-Moloch, híbrido del Kavanagh porteño con el Moloch de *Metropolis*: mole escalonada de hormigón y acero SIN ornamento superficial, con forma de proa de barco apuntando al río. Es el edificio más alto y duro del distrito sur: una montaña artificial opresiva. 33 plantas.

**Dimensiones:** 120 m de alto · huella 45×35 m reduciéndose con 4 retranques escalonados (a +30, +60, +90, +110 m). La "proa" es una arista vertical biselada de 60 m de largo cortando la esquina suroeste. Origen en el centro de la base (z = 0), proa hacia +Y.

**Construcción (nodos exactos):**
- `Massing_Tier1..Tier4` — los 4 cuerpos escalonados (cajas con aristas biseladas 0.5 m), hormigón liso con juntas de encofrado sugeridas (líneas en relieve cada 4 m).
- `ProwEdge` — arista-proa: quilla vertical de acero (ancho 2 m, saliente 1 m) rematada en punta a 100 m con asta de bandera (12 m).
- `RibbonWindows` — bandas corridas de ventanas (relieve 0.05 m, cristal oscuro) cada planta, siguiendo los retranques.
- `RivetColumns` — 8 columnas-pilastra de acero remachado flanqueando la base (0.8×0.8×30 m).
- `GravityBalance` — en la cara trasera: estructura visible de contrapesos (2 bloques de hormigón de 15 m colgando de vigas + engranajes decorativos KIT-12 estilizados): los "contrapesos gravitacionales" que equilibran el distrito.
- `RoofMast` — corona con antena de transmisión (8 m) y 3 farolas de balizamiento rojas (emisivas pequeñas).

**Materiales (máx. 4):** `FUR_Mat_ConcreteDark` `#4A4A48` roughness 0.85 (hormigón crudo) · `FUR_Mat_SteelRiveted` `#3A3F44` (estructura) · `FUR_Mat_GlassDark` `#22303A` roughness 0.15 (ventanas) · `FUR_Mat_LampRed` `#C84B5A` emissive 2 (balizas).

**Presupuesto:** ≤ 50.000 tris (es fondo: restringir ventanas a relieve, no huecos modelados salvo base). UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_01_KavanaghMoloch`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/kavanagh-moloch.glb`; asset id `landmark.kavanagh-moloch` (`draco: true`).

---

## Criterios de aceptación

1. Silueta "proa escalonada" inequívoca: reconocible solo de perfil.
2. Los contrapesos traseros son visibles y narrativos (GRAN pieza de lore).
3. ≤ 50.000 tris; 4 materiales; Draco; `npm run assets:verify` pasa.
4. A 200 m de distancia mantiene legibilidad (prueba de silueta).
