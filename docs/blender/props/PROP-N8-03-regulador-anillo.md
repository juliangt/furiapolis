# PROP-N8-03 — Regulador de anillo (objetivo de la Fase 1 del jefe)

**Asset id:** `prop.n8.ring-regulator` · **Destino:** `public/models/props/n8-ring-regulator.glb` · **Nivel:** N8 (F1: 4 unidades / F2: 2 secundarios) · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de mecanismos estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** regulador de anillo: columna de frenado que calma la rotación de los anillos del jefe: pedestal encastrado con diafragma-fuelle de latón, columna con 3 anillos de válvulas, dial de sincronía con aguja y corona superior con nodo de brillo. Al inyectar la frecuencia de 20 Hz (baja, fase correcta) en los 4, la rotación se frena y se abren los puentes (Fase 1). Receptor del jefe.

**Dimensiones:** 3.0 m de alto × 1.0 m de diámetro máximo. Origen en el centro de la base (se monta sobre `RegulatorSocket` del anillo).

**Construcción (nodos exactos):**
- `BaseSleeve` — pedestal cilíndrico Ø1 m con brida de montaje y pernos.
- `Bellows` — diafragma-fuelle de latón (5 pliegues) que se contrae al sincronizar — nodo `BellowsSqueeze` (motor anima).
- `ValveColumn` — columna con 3 anillos de válvulas (cada anillo: 6 mini-válvulas radiales Ø0.08).
- `SyncDial` — dial de sincronía Ø0.6 m frontal: escala de "DEFASE" con zona verde en relieve — nodo `DialNeedle` (pivote en centro).
- `CrownNode` — corona superior con esfera de brillo (Ø0.2 m, emisiva al sincronizar) — nodo `CrownGlow`.
- `InjectionNode` — Empty frente al dial (punto de inyección).

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` (fuelle/dial/corona) · `FUR_Mat_IronCast` `#2B2E33` (columna) · `FUR_Mat_GlowAmber` `#E8A33D` emisivo 0 (se enciende al sincronizar; apagado por defecto).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N8_03_RingRegulator`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n8-ring-regulator.glb`; asset id `prop.n8.ring-regulator` (`draco: true`).

---

## Criterios de aceptación

1. `BellowsSqueeze`, `DialNeedle`, `CrownGlow` animables; `InjectionNode` frente al dial.
2. Lectura de "regulador sincronizable" (dial + fuelle + corona).
3. ≤ 6.000 tris; `npm run assets:verify` pasa.
