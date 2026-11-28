# GAME-01 — Estación de Calibración (checkpoint)

**Asset id:** `game.calibration-station` · **Destino:** `public/models/game/calibration-station.glb` · **Categoría:** sistema de juego · **Presupuesto:** 7.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de props estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (checkpoint del juego: restaura Estabilidad y guarda).

**Prop:** Estación de Calibración: altar de bronce con diapasón maestro: pedestal escalonado con tazón cóncavo, DIAPASÓN MAESTRO vertical de 1.2 m (dos varas de latón con bobina) montado en horquilla, dial de armonía frontal, campanillas colgantes laterales y ofrenda de engranajes pequeños en la base. Estado "listo": brillo tenue ámbar en el tazón (el motor anima el glow y la interacción de 2 s de Juan).

**Dimensiones:** 2.0 m de alto total × 1.2 m de diámetro de base. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `AltarBase` — pedestal escalonado (3 retranques) con tazón cóncavo central y ofrenda de 5 engranajes (kit miniatura) apilados.
- `MasterFork` — DIAPASÓN MAESTRO: horquilla de latón con 2 varas de 1.2 m, buje central con anillo de grabados y bobina de cobre en la base — nodo `ForkNode` (Juan apoya SU diapasón aquí: anclaje de la animación `calibrate`).
- `HarmonyDial` — dial de armonía frontal Ø0.5 m: escala de 10 marcas (estilo reloj de 10 horas) con aguja — nodo `DialNeedle` (pivote en centro).
- `Chimes` — 2 campanillas de bronce colgando de brazos laterales curvos — pivotes en las cadenas (el motor las hace sonar/titilar al calibrar).
- `ReadyGlow` — disco cóncavo del tazón — nodo `GlowNode` (material emisivo apagado por defecto; el motor lo enciende cuando la estación está activa).
- `InteractionNode` — Empty al frente a 1 m de altura (punto de interacción `E` del motor).

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` · `FUR_Mat_StoneDark` `#3A3D40` roughness 0.8 (pedestal) · `FUR_Mat_GlowAmber` `#E8A33D` emisivo (glow, intensidad 0 por defecto).

**Presupuesto:** ≤ 7.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_GAME_01_CalibrationStation`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/game/calibration-station.glb`; asset id `game.calibration-station` (`draco: true`).

---

## Criterios de aceptación

1. `ForkNode`, `DialNeedle` (pivote centro), `GlowNode`, `InteractionNode` presentes.
2. Lectura inmediata de "altar-campo de reposición" (último refugio): brillo + campanillas + diapasón.
3. ≤ 7.000 tris; `npm run assets:verify` pasa.
