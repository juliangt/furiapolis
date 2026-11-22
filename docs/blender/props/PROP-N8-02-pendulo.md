# PROP-N8-02 — Péndulo perimetral (emisor de 20 Hz del jefe)

**Asset id:** `prop.n8.pendulum` · **Destino:** `public/models/props/n8-pendulum.glb` · **Nivel:** N8 (Fase 1 del jefe) · **Presupuesto:** 5.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de mecanismos estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** péndulo perimetral de la arena: reloj de péndulo monumental invertido suspendido de un brazo horizontal: pivote con rodamiento de bronce, varilla de acero de 6 m con contrapeso esférico Ø1.2 m de latón con anillos de refuerzo, y medidor de frecuencia circular en el pivote. EMITE la frecuencia estable de 20 Hz (baja) que el jugador absorbe en la Fase 1; oscila con marea del motor.

**Dimensiones:** brazo horizontal de 2.5 m desde el socket del anillo; péndulo total 6 m de largo (esfera en el extremo inferior). Origen en el pivote superior (eje de oscilación).

**Construcción (nodos exactos):**
- `ArmBracket` — brazo horizontal en L con rodamiento (caja de bronce Ø0.4 m).
- `PivotBearing` — pivote con tapas y pernos — pivote exacto del oscilado.
- `PendulumRod` — varilla de acero Ø0.1 m de 6 m con collarines intermedios.
- `BobSphere` — contrapeso esférico Ø1.2 m de latón con 3 anillos de refuerzo y remaches.
- `FrequencyMeter` — medidor circular Ø0.35 m en el pivote: dial con marca de 20 Hz en relieve (aguja estática; motor anima).
- `SwingNode` — Empty en el pivote (el motor oscila ESTE nodo; el péndulo completo cuelga de aquí).
- `EmitNode` — Empty en el centro de la esfera (anclaje del pulso de frecuencia que el motor dibuja).

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` (esfera/rodamiento) · `FUR_Mat_SteelPolished` `#8A9096` (varilla) · `FUR_Mat_IronCast` `#2B2E33` (brazo).

**Presupuesto:** ≤ 5.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N8_02_Pendulum`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n8-pendulum.glb`; asset id `prop.n8.pendulum` (`draco: true`).

---

## Criterios de aceptación

1. `SwingNode` EN el pivote superior (origen del asset = eje de oscilación).
2. `EmitNode` en el centro de la esfera (frecuencia de 20 Hz dibujada ahí).
3. ≤ 5.000 tris; `npm run assets:verify` pasa.
