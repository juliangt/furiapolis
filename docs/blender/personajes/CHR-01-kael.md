# CHR-01 — Kael, el Afinador (protagonista, riggeado)

**Asset id:** `char.kael` · **Destino:** `public/models/chars/kael.glb` · **Categoría:** personaje riggeado · **Presupuesto:** 40.000 tris LOD0 / 20.000 LOD1 · **.glb máx:** 3 MB

---

## PROMPT (copiar desde aquí)

Actúa como modelador y rigger 3D de personajes estilizados para un videojuego en navegador (Three.js/glTF). Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente personaje COMPLETO con armadura y animaciones. Escala del personaje: 1.8 m de alto.

**Personaje:** Kael, técnico veterano del Gremio de Relojeros. Estética expresionista funcional: silueta reconocible solo con tinta (clave para Visión Esquemática). NO es un héroe atlético: es un artesano pesado, erguido, con/tools. Proporciones realistas (8 cabezas), estilización de silueta fuerte.

**Vestuario y detalles obligatorios:**
- Impermeable pesado de cuero y lana oscura hasta la rodilla, con cuello alzado y cierre de hebillas de latón (placa pectoral con 3 hebillas horizontales).
- Botas aislantes de caña alta con suela gruesa y refuerzos metálicos en punta.
- Guantes de trabajo con nudillos reforzados.
- Visor óptico monocular abatible sobre el ojo izquierdo: aro de latón con lente de cristal ámbar y bisagra lateral (nodo `VisorMonocle`; puede estar abatido abajo en pose base).
- Gorra de paño del gremio con visera corta y emblema circular de latón (diapasón estilizado).
- Bolsas de cinturón (2) y rollo de cable en la espalda.
- **Antebrazo derecho equipado** con el soporte rígido del Diapasón (la herramienta CHR-02 se monta aparte): nodo `ForkMount` en el antebrazo derecho con orientación +Y hacia fuera.

**Construcción (nodos exactos):**
- Raíz única `FUR_CHR_01_Kael` (Empty raíz del armature).
- `KaelMesh` — malla del personaje (una sola malla preferible; máx. 3 objetos si separa accesorios).
- Armature: huesos nombrados estándar: `Hips, Spine, Chest, Neck, Head, Shoulder_L/R, UpperArm_L/R, LowerArm_L/R, Hand_L/R, UpperLeg_L/R, LowerLeg_L/R, Foot_L/R, VisorBone` (para abrir/cerrar el visor).
- Nodos de anclaje (Empties hijos): `ForkMount` (antebrazo der.), `HandL_Grip`, `HandR_Grip` (agarres de herramientas), `Head_Top` (para efectos).

**Animaciones (NLA actions, exportadas en el .glb):**
| Action | Contenido | Duración |
| --- | --- | --- |
| `idle` | Respiración pesada, peso cambiando de pie, visor tics | 4 s loop |
| `walk` | Marcha pausada de trabajo (3.2 m/s) | 1.2 s loop |
| `run` | Trote pesado (6 m/s), impermeable al viento | 0.7 s loop |
| `jump` | Agachado → impulso | 0.5 s |
| `fall` | Caída con brazos por la presión del aire | 1 s loop |
| `land` | Recepción con rodillas flexionadas | 0.4 s |
| `absorb` | Brazo derecho al frente, palma abierta, postura de "escuchar" | 1 s loop (canalización) |
| `inject` | Empuje de palma derecha hacia adelante | 0.4 s |
| `pulse` | Abre brazos con contracción del torso (onda) | 0.8 s |
| `hurt` | Retroceso con guardia del brazo izquierdo | 0.5 s |
| `calibrate` | Apoya el Diapasón sobre un pedestal, 2 s | 2 s |
| `death` | Derrumbe armónico: cae de rodillas y se desarma en pose base | 1.5 s |

**Materiales (máx. 4):** `FUR_Mat_LeatherDark` `#3E2F23` roughness 0.65 (impermeable) · `FUR_Mat_WoolCharcoal` `#2A2D31` roughness 0.9 (lana) · `FUR_Mat_Brass` `#B08D3C` metallic 0.9 (hebillas, visor, emblema) · `FUR_Mat_SkinTone` `#C9A182` roughness 0.7 (rostro/manos, rasgos angulosos, cejas marcadas).

**Presupuesto:** ≤ 40.000 tris total (LOD0); preparar versión LOD1 ≤ 20.000 (sin buhardilla de detalles: quitar remaches/estrías, reducir subdivisiones) — puede exportarse como segundo .glb `kael-lod1.glb` o decimarse con herramientas y exportarse aparte.
UVs no solapadas. Sin texturas de imagen (colores planos). Estilización: que la silueta en negro puro sea legible (prueba: render B/N de la pose idle).

**Convenciones obligatorias:** aplicar escala/rotación (Ctrl+A) antes de exportar; orientación del personaje mirando −Y en Blender (exportará mirando +Z glTF); export glTF 2.0 (.glb) con "Apply Modifiers" + incluir Animaciones; sin cámaras/luces.

**Export y registro:** `public/models/chars/kael.glb`; asset id `char.kael` (`draco: true`).

---

## Criterios de aceptación

1. Altura exacta 1.8 m; proporciones según brief; silueta B/N legible.
2. Armature con los nombres de huesos exactos; `ForkMount`, `HandL_Grip`, `HandR_Grip`, `Head_Top`, `VisorMonocle` como nodos.
3. Las 12 animaciones exportadas y con los nombres exactos.
4. ≤ 40.000 tris; ≤ 3 MB; Draco; `npm run assets:verify` pasa.
5. El visor del ojo izquierdo es distintivo (identidad del personaje).
