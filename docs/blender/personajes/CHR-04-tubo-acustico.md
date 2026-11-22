# CHR-04 — Tubo acústico de Clara (canal de voz)

**Asset id:** `prop.voice-tube` · **Destino:** `public/models/props/voice-tube.glb` · **Categoría:** prop de canal narrativo · **Presupuesto:** 4.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** estación de tubo acústico de bronce: la "radio" del mundo de Furiápolis. Aparece en muros de andenes, salas de máquinas y refugios: una bocina de latón con embudo, montada sobre un soporte de hierro, conectada a un tubo que sube y se pierde en el muro, con una palanca de "línea abierta" y una pequeña placa del Gremio grabada. Por aquí habla Clara.

**Dimensiones:** estación total 0.9 m de alto (bocina a 1.5 m si se monta sobre pedestal) × 0.6 m de ancho con el tubo. Origen en el centro de la base del soporte de pared (z = 0, el asset se pega a un muro mirando +Y).

**Construcción (nodos exactos):**
- `WallBracket` — soporte de hierro forjado en Y: placa mural 0.25×0.35 m con 4 pernos y brazo horizontal de 0.35 m.
- `Horn` — bocina-embudo de latón: cónica de boca Ø0.28 m que afina a Ø0.06 m, largo 0.4 m, apuntando hacia el usuario (+Y), con anillo de labio biselado.
- `TubeRun` — tubo de cobre Ø0.05 m que sale por detrás del embudo, sube 0.8 m en curva elegante (catenaria) y termina en casquillo de bronce contra el muro (el tubo "desaparece" en el muro).
- `OpenLever` — palanca de línea abierta: manija de latón (0.18 m) sobre cuadrante con 2 posiciones grabadas (relieve: "ABIERTA/CERRADA" sugerido con muescas).
- `GuildPlate` — placa grabada Ø0.14 m con el emblema del diapasón del Gremio en relieve (sin texto real).
- `VoiceNode` — Empty dentro de la boca de la bocina: anclaje de audio y del "resplandor" cuando Clara habla.

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` metallic 0.9 roughness 0.35 (bocina/palanca) · `FUR_Mat_CopperWire` `#8A5A32` (tubo) · `FUR_Mat_IronCast` `#2B2E33` (soporte).

**Presupuesto:** ≤ 4.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_CHR_04_VoiceTube`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/props/voice-tube.glb`; asset id `prop.voice-tube` (`draco: false` si < 200 KB).

---

## Criterios de aceptación

1. Lectura inmediata de "intercomunicador de época" (bocina + tubo + palanca).
2. Nodos `WallBracket/Horn/TubeRun/OpenLever/GuildPlate/VoiceNode` presentes (el motor ilumina `VoiceNode` cuando habla Clara).
3. ≤ 4.000 tris; materiales según hex.
4. `npm run assets:verify` pasa.
