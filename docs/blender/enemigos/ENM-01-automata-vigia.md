# ENM-01 — Autómata Vigía (Modelo *Maschinenmensch*, riggeado)

**Asset id:** `enemy.watcher` · **Destino:** `public/models/enemies/watcher.glb` · **Categoría:** enemigo riggeado · **Presupuesto:** 25.000 tris · **.glb máx:** 2 MB

---

## PROMPT (copiar desde aquí)

Actúa como modelador y rigger 3D de personajes mecánicos estilizados para un videojuego en navegador (glTF). Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente enemigo COMPLETO con armadura y animaciones. Altura 2.2 m (más alto que un humano: presencia dominante).

**Enemigo:** el Autómata Vigía, inspirado en la Maschinenmensch de *Metropolis*: humanoide femenino-mecánico de superficies pulidas, no un robot militar. Elegante y amenazante. Su cabeza-linterna proyecta el cono de luz estroboscópica de detección (el cono real lo dibuja el motor en el nodo `LampHead`).

**Diseño obligatorio:**
- Cuerpo segmentado de placas de acero pulido con juntas de latón; cintura muy fina articulada (bola), hombros esféricos salientes.
- Cabeza-esfera Ø0.35 m con visor circular central de cristal ámbar y corona de 6 aletas-farol (nodo `LampHead`: motor proyecta el cono desde aquí).
- Brazos largos y finos con manos de 4 dedos articulados de precisión; pies estilizados de zancuda con tacones metálicos (caminar elegante y pesado).
- Pecho con medidor circular incrustado (aguja + escala grabada) y tapa de acceso con candado.
- Espalda: mochila de bobinas (2 carretes de cobre con cable trenzado hacia la cabeza).
- Animación de luz: la corona de aletas parpadea (motor). Aquí solo geometría.

**Construcción (nodos exactos):**
- Raíz `FUR_ENM_01_Watcher`.
- `WatcherMesh` — malla (máx. 2 objetos).
- Armature: `Root, Hips, Waist, Chest, Neck, Head, LampHead, Shoulder_L/R, UpperArm_L/R, LowerArm_L/R, Hand_L/R, Fingers_L/R, UpperLeg_L/R, LowerLeg_L/R, Foot_L/R` (cintura `Waist` permite el porte elegante).
- Anclajes: `Chest_Anchor`, `Head_Top`.

**Animaciones (NLA, nombres exactos):**
| Action | Contenido | Duración |
| --- | --- | --- |
| `idle` | Escaneo de cabeza lento con aletas titilando | 3 s loop |
| `patrol` | Caminata de zancuda elegante y medida (1.2 m/s) | 1.6 s loop |
| `alert` | Giro brusco de cabeza + enderezamiento, aletas a pleno | 0.8 s |
| `chase` | Zancada rápida pero siempre elegante (3 m/s) | 0.9 s loop |
| `shriek` | Cabeza atrás, brazos abiertos en arco, chillido (pose de alerta máxima) | 1.2 s |
| `search` | Barrido de cabeza y torso a los lados, mano en visera | 2.5 s loop |
| `stunned` | Cabeza caída, cuerpo tembloroso con chispas (pose curvada), aletas apagadas | 2 s loop |
| `recover` | Enderezamiento progresivo con reinicio de aletas | 1 s |

**Materiales (máx. 3):** `FUR_Mat_SteelPolished` `#8A9096` metallic 1.0 roughness 0.2 (placas) · `FUR_Mat_Brass` `#B08D3C` (juntas/corona) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 1.5 (visor).

**Presupuesto:** ≤ 25.000 tris. UVs no solapadas. Sin texturas de imagen. Silueta B/N: debe leerse como figura elegante de tinta.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; mirando −Y en Blender; export glTF 2.0 (.glb) con animaciones; sin cámaras/luces.

**Export y registro:** `public/models/enemies/watcher.glb`; asset id `enemy.watcher` (`draco: true`).

---

## Criterios de aceptación

1. Altura 2.2 m; estética Maschinenmensch (elegante, NO militar).
2. Huesos/nodos con nombres exactos incl. `LampHead`; 8 animaciones exportadas.
3. ≤ 25.000 tris; ≤ 2 MB; Draco; `npm run assets:verify` pasa.
4. El visor de cabeza y las aletas-farol son el foco de lectura a distancia.
