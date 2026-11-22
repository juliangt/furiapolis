# PROP-N2-01 — Caldera monumental

**Asset id:** `prop.n2.boiler` · **Destino:** `public/models/props/n2-boiler.glb` · **Nivel:** N2 (PUZ-02-B) · **Presupuesto:** 10.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** caldera de vapor vertical monumental (salas de calderas de la Usina): cuerpo cilíndrico de remaches con corona de puerta de hogar (reja de fuego emisiva al fondo), anillos de refuerzo, escalera de mantenimiento, medidor de nivel de agua con tubo de cristal y válvulas de seguridad. El jugador EQUILIBRA 4 de estas (PUZ-02-B) inyectando frecuencia con distinta fase según el medidor.

**Dimensiones:** Ø6.0 m × 9.0 m de alto. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `BoilerBody` — cilindro de 4 paños remachados con 3 anillos de refuerzo (relieve 0.1 m) y remaches Ø0.06 en todas las juntas.
- `FireDoor` — puerta de hogar circular Ø2 m con reja de barras y brillo interior naranja (`#D86A2A` emisivo 1.5) — el corazón encendido de la caldera.
- `WaterGauge` — medidor de nivel: tubo de cristal vertical de 0.8 m entre latones, marco de protección — nodo `GaugeLevel` (el motor anima el "agua" con un plano interno).
- `SafetyValves` — 2 válvulas de seguridad apiladas con contrapesos en brazo.
- `MaintenanceLadder` — escalera de gatos lateral (5 m) con aros de seguridad.
- `TopDome` — cúpula superior con chimenea de salida Ø0.8 m — nodo `SteamVent` (motor añade vapor).
- `InjectionNode` — Empty frente al medidor (punto de inyección).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_Brass` `#B08D3C` (medidor/válvulas) · `FUR_Mat_FireGlow` `#D86A2A` emisivo (hogar).

**Presupuesto:** ≤ 10.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N2_01_Boiler`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n2-boiler.glb`; asset id `prop.n2.boiler` (`draco: true`).

---

## Criterios de aceptación

1. `GaugeLevel` y `InjectionNode` alineados (puzle funcional); `SteamVent` para vapor.
2. Remachado monumental; hogar emisivo legible a distancia.
3. ≤ 10.000 tris; `npm run assets:verify` pasa.
