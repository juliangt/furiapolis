# ENM-03 — Torreta Reflectora (Ojo de la Junta)

**Asset id:** `enemy.searchlight-turret` · **Destino:** `public/models/enemies/searchlight-turret.glb` · **Categoría:** enemigo estático con rotor · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras mecánicas estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente enemigo NO riggeado (2 partes rotativas, sin esqueleto: el motor rota los nodos). Tamaño: foco Ø1.2 m, brazo total 1.8 m.

**Enemigo:** la Torreta Reflectora: reflector militar-artdéco fijado a muros y cúpulas, que barre arcos con un haz de luz cálida intensa. Base articulada con motor visible (la frecuencia de ese motor es absorbible: el motor ES el enemigo), yugo en C, foco con persianas lamilladas y visor ocular central.

**Construcción (nodos exactos):**
- `WallMount` — placa mural 0.6×0.6×0.1 m con 6 pernos y nervios de refuerzo en abanico.
- `BaseYaw` — cuerpo giratorio (yaw): tambor Ø0.4×0.35 m con costillas de radiador y motor visible: cilindro con aletas y volante pequeño de inspección (nodo `MotorHousing`: el jugador apunta aquí para absorber).
- `ArmPitch` — yugo en C (brazo de 0.7 m) que sostiene el foco y gira en pitch.
- `Searchlight` — foco Ø1.2 m: carcasa cilíndrica corta con trasera ventilada, frente con 24 lamillas persianadas concéntricas y visor ocular central Ø0.15 m (cristal ámbar).
- `LensNode` — Empty en el centro del frente del foco: origen del haz real del motor.
- `CableRun` — cable blindado flexible del muro a la base con abrazaderas.

**Orientación/movimiento (documentado para el motor, no animado aquí):** `BaseYaw` rota en yaw sobre el eje del muro; `ArmPitch` rota en pitch. El barrido del juego lo hace el FSM con estos dos nodos.

**Materiales (máx. 3):** `FUR_Mat_BronzeDark` `#6E5A28` metallic 0.85 roughness 0.4 (foco) · `FUR_Mat_IronCast` `#2B2E33` (base/motor) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 2 (lente/visor).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. SIN armadura (rotación por nodos en el motor).

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_ENM_03_Turret`; jerarquía: `WallMount → BaseYaw → ArmPitch → Searchlight → LensNode` (¡los pivotes de rotación deben estar en los centros correctos de cada junta!); export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/enemies/searchlight-turret.glb`; asset id `enemy.searchlight-turret` (`draco: false` si < 200 KB).

---

## Criterios de aceptación

1. Jerarquía exacta con pivotes correctos (yaw/pitch giran alrededor de las juntas, no del origen global).
2. `MotorHousing` apuntable como emisor de frecuencia (media ~48 Hz, lo define el juego).
3. Nodos presentes; ≤ 12.000 tris; `npm run assets:verify` pasa.
4. El haz frontal (motor) saldrá de `LensNode`: verificar centro exacto.
