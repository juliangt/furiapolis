# PROP-N6-02 — Resonador acústico

**Asset id:** `prop.n6.resonator` · **Destino:** `public/models/props/n6-resonator.glb` · **Nivel:** N6 (PUZ-06-A) · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de instrumentos-máquina estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** resonador acústico monumental (los 4 del escenario del Teatro): "arpa-horno" vertical: caja de resonancia de madera maciza con liras de cuerdas de acero de grueso calibre (6 cuerdas visibles), campana de latón superior, pedales-tensador en la base y medidor de eco circular. Al inyectar frecuencia, SUENA y mantiene un "eco" (anillo luminoso que decae: lo anima el motor sobre `EchoRing`).

**Dimensiones:** 2.5 m de alto × 1.6 m de ancho × 0.8 m de fondo. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `ResonanceBox` — caja de resonancia de madera con curva de arpa (sillón de cuerdas) y boca de sonido circular tallada.
- `Strings` — 6 cuerdas de acero grueso (varillas Ø0.015 m) con tensadores arriba.
- `BellTop` — campana de latón Ø0.6 m invertida como corona.
- `Pedals` — 3 pedales-tensador en la base con trinquete — pivotes correctos.
- `EchoMeter` — medidor circular de eco Ø0.3 m en el frente (aguja + escala) — el "estado" del resonador.
- `EchoRing` — aro de latón Ø1.2 m suspendido frente a las cuerdas sobre brazos finos — el motor lo ilumina y hace decaer (anillo de eco del puzle).
- `InjectionNode` — Empty frente a las cuerdas (punto de inyección).

**Materiales (máx. 3):** `FUR_Mat_WoodCrate` `#3E2F23` · `FUR_Mat_SteelPolished` `#8A9096` (cuerdas) · `FUR_Mat_Brass` `#B08D3C` (campana/anillo/medidor).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N6_02_Resonator`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n6-resonator.glb`; asset id `prop.n6.resonator` (`draco: true`).

---

## Criterios de aceptación

1. `EchoRing` (anillo animable) e `InjectionNode` alineados al frente.
2. Lectura de "instrumento monumental" (arpa-horno) que suena.
3. ≤ 6.000 tris; `npm run assets:verify` pasa.
