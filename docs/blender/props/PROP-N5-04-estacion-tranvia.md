# PROP-N5-04 — Estación de tranvía aéreo

**Asset id:** `prop.n5.tram-station` · **Destino:** `public/models/props/n5-tram-station.glb` · **Nivel:** N5 · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop (destino del desembarco del tranvía).

**Prop:** estación elevada de tranvía aéreo sobre la avenida: andén flotante de 12 m con marquesina de vidrio y hierro sobre columnas, riel aéreo empotrado por el centro, embarcadero con compuertas de andén, escalera de bajada a la calle con escalones, quiosco de boletería con toldo y reloj de estación de 10 horas.

**Dimensiones:** 12 m (X) × 4 m (Y de andén) × 5.5 m (Z total con marquesina a 4.5 m; riel aéreo a 5 m). Origen en el centro de la base de las columnas.

**Construcción (nodos exactos):**
- `PlatformDeck` — andén de chapa estriada con borde dentado y zócalo.
- `Marquise` — marquesina: techo de vidrio ámbar sobre armadura de hierro curva (nervios cada 1.5 m).
- `SupportColumns` — 4 columnas de fundición (estilo KIT-06 estilizadas, 4.5 m) con capiteles.
- `RailInlay` — riel aéreo empotrado en el centro del andén (sección en I invertida) con separadores.
- `BoardingGates` — 2 compuertas de andén (1.4×2 m) con cadenas — pivotes en bisagras.
- `TicketKiosk` — quiosco con toldo retráctil, mostrador y cartel del Gremio.
- `StationClock` — reloj de estación Ø0.8 m de 10 horas bajo la marquesina (agujas estáticas; motor anima si quiere).
- `StairsDown` — escalera de bajada con 12 escalones de 0.25 m y pasamanos.

**Materiales (máx. 4):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (columnas) · `FUR_Mat_GlassAmber` `#D8B84A` (marquesina) · `FUR_Mat_Brass` `#B08D3C` (riel/reloj).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N5_04_TramStation`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n5-tram-station.glb`; asset id `prop.n5.tram-station` (`draco: true`).

---

## Criterios de aceptación

1. Riel aéreo alineado con `RailBogie` del tranvía (PROP-N5-03) en altura 5 m.
2. Escalones de bajada subibles (0.25 m < step offset 0.35 m).
3. ≤ 12.000 tris; `npm run assets:verify` pasa.
