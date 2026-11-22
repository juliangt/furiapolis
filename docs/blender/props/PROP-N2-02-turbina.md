# PROP-N2-02 — Turbina hidráulica de 20 m (rueda del Riachuelo)

**Asset id:** `prop.n2.turbine` · **Destino:** `public/models/props/n2-turbine.glb` · **Nivel:** N2 · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop (máquina protagonista de la Usina).

**Prop:** turbina hidráulica vertical de 20 m de diámetro: rueda-catarata de cucharones metálicos sobre eje masivo, apoyada en dos soportes de cojinete monumentales, con canal de alimentación de agua superior y balsa inferior implícita (el nivel pone el agua). Gira lento como una rueda hidráulica de catedral (el motor la anima; su frecuencia es media, es el EMISOR insignia del juego).

**Dimensiones:** Ø20 m × 3.0 m de ancho (eje horizontal Z). Origen en el centro del eje de giro (z = eje, altura del eje a 10.5 m sobre la base de los soportes).

**Construcción (nodos exactos):**
- `TurbineWheel` — aro principal Ø20 m con 48 cucharones curvos metálicos y 12 radios en cruz de sección variable.
- `HubMassive` — buje central Ø2 m con tapas octogonales y pernos.
- `SupportBearings` — 2 soportes de cojinete monumentales (pilares de 1.5×1.5×10 m con cajas de bronce y engrase).
- `FeedChute` — canal de alimentación superior (2.5×1×6 m) con compuerta de lamillas.
- `DrainLaunders` — 3 canaletas de descarga inferiores.
- `SpinNode` — Empty en el centro del eje (giro del motor).
- `EmitNode` — Empty en el centro (anclaje del pulso/pulso visual de frecuencia que el motor dibuja).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` (rueda) · `FUR_Mat_IronCast` `#2B2E33` (soportes) · `FUR_Mat_Brass` `#B08D3C` (cojinetes).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N2_02_Turbine`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n2-turbine.glb`; asset id `prop.n2.turbine` (`draco: true`).

---

## Criterios de aceptación

1. Ø20 m exacto; origen en eje de giro; `SpinNode` y `EmitNode` en el centro.
2. Cucharones legibles en movimiento (48, estilo rueda hidráulica).
3. ≤ 12.000 tris; `npm run assets:verify` pasa.
