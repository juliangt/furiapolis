# GAME-05 — Compuerta / puente levadizo (receptor genérico)

**Asset id:** `game.floodgate` · **Destino:** `public/models/game/floodgate.glb` · **Categoría:** sistema de juego (receptor) · **Presupuesto:** 7.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** compuerta/puente levadizo: panel de acero de 6×3 m con cadenas de izaje, poleas de coronación, contrapesos visibles, dial de posición (abierto/cerrado) y nodo de recepción de frecuencia en el mecanismo. El receptor "de compuerta" genérico: puertas, puentes y barreras de todo el juego. El motor la anima (subida en arco o vertical según montaje) al inyectar frecuencia.

**Dimensiones:** panel 6.0 m (X) × 0.6 m (Y de espesor) × 3.0 m (Z de alto); mecanismo superior añade 1 m. Origen en el centro de la base del panel (cerrado, apoyado en el piso).

**Construcción (nodos exactos):**
- `GatePanel` — panel de acero remachado con nervios horizontales (4) y borde inferior dentado (seguro de contacto).
- `LiftChains` — 2 cadenas de izaje (eslabones simplificados) hacia las poleas.
- `CrownPulleys` — 2 poleas de coronación Ø0.5 m sobre soporte superior — pivotes correctos.
- `Counterweights` — 2 contrapesos de fundición colgantes con guías.
- `PositionDial` — dial de posición Ø0.4 m en el mecanismo: marcador ABIERTO/CERRADO con aguja — nodo `PositionNeedle`.
- `WinchBox` — caja de mecanismo con tambor, trinquete y volante de seguridad.
- `InjectionNode` — Empty en el mecanismo (punto de inyección).
- `GateMove` — Empty en el centro del panel (el motor mueve ESTE nodo al abrir).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (mecanismo) · `FUR_Mat_Brass` `#B08D3C` (dial).

**Presupuesto:** ≤ 7.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_GAME_05_Floodgate`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/game/floodgate.glb`; asset id `game.floodgate` (`draco: true`).

---

## Criterios de aceptación

1. `GateMove` centrado en el panel (movimiento del motor); poleas con pivote.
2. Escala modular: encaja vanos de 6 m del kit (bordes preparados para jamba).
3. ≤ 7.000 tris; `npm run assets:verify` pasa.
