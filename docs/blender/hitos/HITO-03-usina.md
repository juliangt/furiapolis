# HITO-03 — La Usina del Riachuelo

**Asset id:** `landmark.usina` · **Destino:** `public/models/landmarks/usina.glb` · **Categoría:** hito arquitectónico · **Presupuesto:** 45.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de arquitectura low-poly estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente edificio emblemático SIN interior (el interior jugable de N2 se compone con kit). Prioridad: catedral industrial.

**Edificio:** la Usina del Riachuelo, inspirada en la Usina Pedro de Mendoza / Puerto Nuevo: catedral industrial de ladrillo con torres almenadas, naves de techos a dos aguas, grandes ventanales termo-paneleados de arco y 4 chimeneas colosales de las que sale vapor (el vapor lo añade el motor). 40 m de alto (naves) y 60 m (chimeneas).

**Dimensiones:** huella 80×50 m; nave principal 50×30×40 m (techo a dos aguas a 40 m); 2 naves laterales de 20 m de alto; sala de turbinas elevada al fondo. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `MainNave` — nave principal: muros de ladrillo (hiladas sugeridas), techo a dos aguas con vigas expuestas y lucernario longitudinal de 20 m (cristal ámbar).
- `SideNaves` — 2 naves laterales de 20 m con galpones de puertas de hierro (puertas modeladas cerradas).
- `TurbineHall` — volumen elevado trasero (30×25×28 m) con 3 ventanales gigantes de arco de medio punto (8×16 m) con parteluces de hierro.
- `Chimneys` — 4 chimeneas Ø4 m de 60 m con anillos de ladrillo y coronas de hierro — nodos `Chimney_01..04` (motor añade vapor).
- `Battlements` — torres almenadas de esquina (4, de 24 m) con almenas geométricas y ventanas-flecha.
- `IntakeGates` — compuertas de toma de agua al frente sobre el "río" implícito: 3 arcos con rejas de hierro y poleas de izaje.

**Materiales (máx. 4):** `FUR_Mat_BrickDark` `#4A2E22` · `FUR_Mat_BrickMid` `#6B3F2E` (bandas) · `FUR_Mat_IronCast` `#2B2E33` (puertas/rejas/chimeneas) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 1.2 (lucernario/ventanales: la Usina brilla por dentro).

**Presupuesto:** ≤ 45.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_03_Usina`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/usina.glb`; asset id `landmark.usina` (`draco: true`).

---

## Criterios de aceptación

1. Lectura de "catedral de ladrillo con chimeneas" inequívoca.
2. `Chimney_01..04` presentes para el vapor del motor.
3. ≤ 45.000 tris; Draco; `npm run assets:verify` pasa.
