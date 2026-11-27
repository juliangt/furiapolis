# FURIÁPOLIS — Prompts de generación de assets en Blender

> Cada asset del juego tiene **un prompt individual y autocontenido** en los archivos de esta carpeta. Úsalos en sesiones separadas (humano modelador o agente que opere Blender), uno por asset, sin depender de otros documentos.

## Cómo usar un prompt

1. Abrir el archivo del asset (p.ej. [kit/KIT-01-muro-ladrillo.md](kit/KIT-01-muro-ladrillo.md)) y copiar el bloque **PROMPT**.
2. Ejecutarlo en una sesión de Blender nueva.
3. Exportar `.glb` a la ruta indicada (+ Draco si > 200 KB).
4. Registrar el `asset id` en `src/assets-pipeline/registry.ts` y validar con `npm run assets:verify`.
5. Marcar el asset como hecho en la checklist de este README y pasar su estado a `registered` en [ASSET-IDS.md](ASSET-IDS.md) (regla RNF-015: la documentación se actualiza en el mismo PR).

Los prompts describen el resultado; la vía recomendada para producirlo es un **script de Python** ejecutado en Blender headless (como el kit), que deja el proceso reproducible.

**Regla de control de calidad:** si el resultado se desvía de dimensiones, estilo o presupuesto, se regenera ANTES de usarlo en un nivel (la vitrina del kit es el punto de control — plan E06).

## Convenciones globales (incluidas dentro de cada prompt, resumen aquí)

| Regla | Valor |
| --- | --- |
| Unidades | Métrico, 1 unidad = 1 m; aplicar escala/rotación (Ctrl+A) antes de exportar |
| Ejes (Blender) | X = largo · Y = profundidad · Z = altura; origen del objeto en el centro de la base (z = 0) |
| Nombres | Raíz única `FUR_<ID>`; hijos descriptivos en inglés (llegan como nodos al motor para `useNamedNode`) |
| Materiales | Principled BSDF metallic-roughness, máx. 4, nombre `FUR_Mat_<Nombre>`; sin texturas de imagen salvo indicación |
| UVs | Una canal UV, no solapada |
| Export | glTF 2.0 binario (.glb), Y-up, "Apply Modifiers" activo, sin cámaras ni luces; Draco nivel 7 si > 200 KB |
| Destino | `public/models/<categoría>/<nombre>.glb` + registro con el `asset id` del encabezado |
| Estilo | Expresionismo alemán (*Metropolis*, 1927) + Art Déco / racionalismo monumental porteño; silueta fuerte, ángulos marcados, ornamento geométrico; legible a distancia |
| Presupuestos | Tabla normativa en [spec 02 §3](../spec/02-requisitos-tecnicos.md); cada prompt indica el suyo |

## Model folders and registry id prefixes

Each category folder under `public/models/` maps to a registry id prefix in `src/assets-pipeline/registry.ts`:

| Folder | Registry id prefix | Content |
| --- | --- | --- |
| `public/models/kit/` | `kit.*` | Modular construction kit pieces |
| `public/models/chars/` | `char.*` | Player characters and NPCs |
| `public/models/enemies/` | `enemy.*` | Enemy models |
| `public/models/landmarks/` | `landmark.*` | Architectural landmarks |
| `public/models/props/` | `prop.*` | Level props |
| `public/models/game/` | `game.*` | Gameplay system models |
| `public/models/boss/` | `boss.*` | Boss models |
| `public/models/test/` | `test.*` | Test fixtures (do not delete) |

## End-to-end asset flow (export → draco → register → verify)

Every model follows the same 5 steps, from Blender to the game:

### 1. Export from Blender (glTF 2.0)

Operational checklist for the exporter dialog (`File → Export → glTF 2.0`):

- Format: **glTF Binary (.glb)**, Y-up (default).
- **Apply Transforms**: select all objects and `Ctrl+A → All Transforms` before exporting (scale/rotation baked into the object; the exporter's "+Y Up" handles the rest).
- Objects **named**: root `FUR_<ID>`, children descriptive in English (names become engine nodes for `useNamedNode`).
- Enable **Apply Modifiers**; exclude cameras and lights.
- Materials: Principled BSDF metallic-roughness, embedded (no loose texture files unless the prompt says otherwise).
- Metrics: 1 unit = 1 m; object origin at the center of the base (z = 0).

### 2. Place the file and pick the registry id

- Save the `.glb` in its category folder under `public/models/{kit,chars,enemies,landmarks,props,game,boss}/` (see the folder table above; dev fixtures live in `public/models/test/`).
- Take the registry id from the normative table in [ASSET-IDS.md](ASSET-IDS.md) — ids are frozen 1:1 with each prompt's `Asset id` line. Do not invent ids.
- Note prefix deviations: `tool.diapason` lives in `chars/`, `prop.voice-tube` / `prop.vance-screen` live in `props/`, `boss.moloch` lives in `boss/` (5 files: core + 4 rings).

### 3. Draco compression

Compress when the file exceeds the prompt's size budget (default rule of thumb: Draco level 7 if > 200 KB):

```bash
gltf-pipeline -i in.glb -o out.glb --draco.compressionLevel 7
```

### 4. Register in the manifest

Add the entry to `MODEL_ASSETS` in `src/assets-pipeline/registry.ts`, with `draco: true` if step 3 was applied. Entry shape (`ModelAssetDefinition`):

```ts
{
  url: string;               // public path, matches the folder from step 2
  draco: boolean;            // true → compressed with gltf-pipeline / Blender Draco
  source: 'blender-export' | 'generated-fixture';
}
```

Examples, one per category (ids from ASSET-IDS.md):

```ts
export const MODEL_ASSETS = {
  // Modular kit piece — public/models/kit/
  'kit.wall-brick-straight': {
    url: '/models/kit/wall-brick-straight.glb',
    draco: true,
    source: 'blender-export',
  },
  // Rigged NPC — public/models/chars/
  'char.varga': {
    url: '/models/chars/varga.glb',
    draco: true,
    source: 'blender-export',
  },
  // Gameplay tool (Diapasón) — lives in chars/ per ASSET-IDS.md
  'tool.diapason': {
    url: '/models/chars/diapason.glb',
    draco: true,
    source: 'blender-export',
  },
} satisfies Record<string, ModelAssetDefinition>;
```

**Consumption rule (invariant):** models are consumed ONLY through `<BlenderAsset asset="id" />` or `useBlenderModel(assetId)` — never a direct `useGLTF(url)` call and never loose paths in components. The registry resolves the URL and enables Draco decoding (`draco: true` → `ASSETS_CONFIG.dracoDecoderPath`).

### 5. Verify

Run `npm run assets:verify`. For every `.glb` under `public/models/` it:

- loads the file with the same GLTFLoader the game uses,
- counts triangles and checks the `.glb` size against the normative budget class (SPEC 02 §3 / ASSET-IDS.md, including per-asset overrides),
- cross-checks `MODEL_ASSETS` in the registry against disk (fails on a registry entry with a missing file; warns on orphan `.glb` files).

#### Generated fixtures

The `test.*` fixtures (`public/models/test/`) are **generated placeholders committed on purpose** so a fresh clone
has something to load: they are rebuilt by `npm run assets` (`scripts/generate-test-assets.mjs`), declared in the
registry with `source: 'generated-fixture'`, and sit far below every budget (≤ 48 tris / ≤ 7 KB). The generator only
writes inside `public/models/test/` — it never touches `public/models/kit/`, where the real Blender exports live.
(The original `kit.wall-brick-straight` placeholder was replaced by the real KIT-01 export in E06; real Blender
exports always replace a placeholder at the same path, so only `draco` and `source` change in the registry.)

### Draco decoder in production

The Draco decoder path is configured in `src/core/config/assets.config.ts` (`ASSETS_CONFIG.dracoDecoderPath`). Production must **self-host** the decoder binaries (e.g. copied from `node_modules/three/examples/jsm/libs/draco/`) and point that config value at them — this is deferred to issue #21 (E20).

## Paleta de materiales (hex normalizados)

| Nombre | Hex | Uso |
| --- | --- | --- |
| Ladrillo oscuro | `#4A2E22` | Túneles de subte, Usina |
| Ladrillo medio | `#6B3F2E` | Paneles, andenes |
| Acero remachado | `#3A3F44` | Vigas, pasarelas, vagones |
| Hierro fundido | `#2B2E33` | Tanques, columnas industriales |
| Latón / bronce | `#B08D3C` (base) · `#C9A24B` (pulido) | Diapasón, válvulas, tubos acústicos, MOLOCH |
| Cobre oxidado (cardenillo) | `#4E8A6A` | Cúpulas, remates |
| Piedra blanca | `#D9D4C8` | Obelisco, monumentos |
| Cristal | `#A8C8D8` (translúcido α 0.35) | Pasarelas, vitrales, esferas |
| Madera oscura | `#3E2F23` | Interiores, mobiliario |
| Cerámica clara | `#C8B890` (+ detalles `#7A4A32`, `#3E7A5E`) | Palacio de las Aguas |
| Luz sodio (amarilla) | `#D8B84A` emisivo | Farolas, reflectores |
| Naranja volcánico | `#D86A2A` emisivo | Abisal: ventanas, hornos |
| Banda Baja (ámbar) | `#E8A33D` emisivo | Mecánica de frecuencia baja |
| Banda Media (cian) | `#45C8D8` emisivo | Mecánica media |
| Banda Alta (carmesí/violeta) | `#C84B5A` / `#8A4BC8` emisivo | Mecánica alta |

## Índice de assets y checklist

### Kit modular (20) → `public/models/kit/` · categoría `kit.*`

Las 20 piezas están producidas y registradas (E06, [PR #27](https://github.com/juliangt/furiapolis/pull/27)): cada una por un script de Python reproducible en Blender headless (`scripts/blender/kitNN_<pieza>.py`), con verificación de modularidad en `scripts/blender/kit_verify_part1..5.py`. Todas quedan en ≤ 2.608 tris y ≤ 100 KB. Los `.glb` **no aportan colisión**: cada pieza declara un proxy ([spec 13 §2.1](../spec/13-fisica-plataformas-peligros.md)).

| # | Asset | Prompt | Hecho |
| --- | --- | --- | --- |
| KIT-01 | Muro ladrillo abovedado recto | [kit/KIT-01-muro-ladrillo.md](kit/KIT-01-muro-ladrillo.md) | ☑ |
| KIT-02 | Muro ladrillo con arco de puerta | [kit/KIT-02-muro-arco.md](kit/KIT-02-muro-arco.md) | ☑ |
| KIT-03 | Bóveda de túnel (segmento) | [kit/KIT-03-boveda-tunel.md](kit/KIT-03-boveda-tunel.md) | ☑ |
| KIT-04 | Viga de acero remachado | [kit/KIT-04-viga-acero.md](kit/KIT-04-viga-acero.md) | ☑ |
| KIT-05 | Columna Art Déco | [kit/KIT-05-columna-artdeco.md](kit/KIT-05-columna-artdeco.md) | ☑ |
| KIT-06 | Columna de fundición industrial | [kit/KIT-06-columna-fundicion.md](kit/KIT-06-columna-fundicion.md) | ☑ |
| KIT-07 | Cúpula de cobre verde | [kit/KIT-07-cupula-cobre.md](kit/KIT-07-cupula-cobre.md) | ☑ |
| KIT-08 | Barandilla de hierro recta | [kit/KIT-08-barandilla-recta.md](kit/KIT-08-barandilla-recta.md) | ☑ |
| KIT-09 | Barandilla de hierro curva 90° | [kit/KIT-09-barandilla-curva.md](kit/KIT-09-barandilla-curva.md) | ☑ |
| KIT-10 | Engranaje pequeño | [kit/KIT-10-engranaje-s.md](kit/KIT-10-engranaje-s.md) | ☑ |
| KIT-11 | Engranaje mediano | [kit/KIT-11-engranaje-m.md](kit/KIT-11-engranaje-m.md) | ☑ |
| KIT-12 | Engranaje grande | [kit/KIT-12-engranaje-l.md](kit/KIT-12-engranaje-l.md) | ☑ |
| KIT-13 | Tubería recta modular | [kit/KIT-13-tuberia-recta.md](kit/KIT-13-tuberia-recta.md) | ☑ |
| KIT-14 | Tubería codo 90° con brida | [kit/KIT-14-tuberia-codo.md](kit/KIT-14-tuberia-codo.md) | ☑ |
| KIT-15 | Farola monumental | [kit/KIT-15-farola.md](kit/KIT-15-farola.md) | ☑ |
| KIT-16 | Válvula gigante manual | [kit/KIT-16-valvula-gigante.md](kit/KIT-16-valvula-gigante.md) | ☑ |
| KIT-17 | Placa de suelo/plataforma metálica | [kit/KIT-17-placa-suelo.md](kit/KIT-17-placa-suelo.md) | ☑ |
| KIT-18 | Pasarela con escalones | [kit/KIT-18-pasarela-escalones.md](kit/KIT-18-pasarela-escalones.md) | ☑ |
| KIT-19 | Panel de fachada Art Déco | [kit/KIT-19-fachada-artdeco.md](kit/KIT-19-fachada-artdeco.md) | ☑ |
| KIT-20 | Mansarda / remate de azotea | [kit/KIT-20-mansarda.md](kit/KIT-20-mansarda.md) | ☑ |

### Personajes y herramienta (5) → `public/models/chars/` · `char.*` / `tool.*` / `npc.*` / `prop.*`

| # | Asset | Prompt | Hecho |
| --- | --- | --- | --- |
| CHR-01 | Kael riggeado | [personajes/CHR-01-kael.md](personajes/CHR-01-kael.md) | ☐ |
| CHR-02 | Diapasón Cronométrico | [personajes/CHR-02-diapason.md](personajes/CHR-02-diapason.md) | ☐ |
| CHR-03 | Dr. Varga (NPC) | [personajes/CHR-03-varga.md](personajes/CHR-03-varga.md) | ☐ |
| CHR-04 | Tubo acústico de Clara | [personajes/CHR-04-tubo-acustico.md](personajes/CHR-04-tubo-acustico.md) | ☐ |
| CHR-05 | Pantalla de proyección de Vance | [personajes/CHR-05-pantalla-vance.md](personajes/CHR-05-pantalla-vance.md) | ☐ |

### Enemigos y jefe (5) → `public/models/enemies/` · `enemy.*` · jefe → `public/models/boss/`

| # | Asset | Prompt | Hecho |
| --- | --- | --- | --- |
| ENM-01 | Autómata Vigía (riggeado) | [enemigos/ENM-01-automata-vigia.md](enemigos/ENM-01-automata-vigia.md) | ☐ |
| ENM-02 | Sabueso de Riel (riggeado) | [enemigos/ENM-02-sabueso-riel.md](enemigos/ENM-02-sabueso-riel.md) | ☐ |
| ENM-03 | Torreta Reflectora | [enemigos/ENM-03-torreta-reflectora.md](enemigos/ENM-03-torreta-reflectora.md) | ☐ |
| ENM-04 | Enjambre de Chispa (núcleo) | [enemigos/ENM-04-enjambre-chispa.md](enemigos/ENM-04-enjambre-chispa.md) | ☐ |
| ENM-05 | MOLOCH-DEL-PLATA (núcleo + 4 anillos) | [enemigos/ENM-05-moloch.md](enemigos/ENM-05-moloch.md) | ☐ |

### Hitos arquitectónicos (8) → `public/models/landmarks/` · `landmark.*`

Los 8 hitos están producidos y registrados (HITO-05/08 en el E17 part 1, PR #18; los seis restantes en el issue #131): cada uno por un script de Python reproducible en Blender headless (`scripts/blender/hitoNN_*.py`, helpers compartidos en `hito_common.py`), Draco nivel 7, muy por debajo del presupuesto de tris del prompt.

| # | Asset | Prompt | Hecho |
| --- | --- | --- | --- |
| HITO-01 | Coloso Kavanagh-Moloch | [hitos/HITO-01-kavanagh-moloch.md](hitos/HITO-01-kavanagh-moloch.md) | ☑ |
| HITO-02 | Torre Barolo-Rotwang | [hitos/HITO-02-barolo-rotwang.md](hitos/HITO-02-barolo-rotwang.md) | ☑ |
| HITO-03 | Usina del Riachuelo | [hitos/HITO-03-usina.md](hitos/HITO-03-usina.md) | ☑ |
| HITO-04 | Palacio de las Aguas Corrientes | [hitos/HITO-04-palacio-aguas.md](hitos/HITO-04-palacio-aguas.md) | ☑ |
| HITO-05 | Obelisco Cronométrico | [hitos/HITO-05-obelisco.md](hitos/HITO-05-obelisco.md) | ☑ |
| HITO-06 | Confitería del Molino Aéreo | [hitos/HITO-06-molino-aereo.md](hitos/HITO-06-molino-aereo.md) | ☑ |
| HITO-07 | Teatro Colón Mecánico | [hitos/HITO-07-teatro-colon.md](hitos/HITO-07-teatro-colon.md) | ☑ |
| HITO-08 | Cúpula de Babel (arena) | [hitos/HITO-08-babel.md](hitos/HITO-08-babel.md) | ☑ |

### Props por nivel (31) → `public/models/props/` · `prop.nX.*`

| Nivel | Assets |
| --- | --- |
| N1 Subte | [PROP-N1-01 Vagón](props/PROP-N1-01-vagon.md) · [N1-02 Locomotora](props/PROP-N1-02-locomotora.md) · [N1-03 Subestación](props/PROP-N1-03-subestacion.md) · [N1-04 Funicular](props/PROP-N1-04-funicular.md) · [N1-05 Vía giratoria](props/PROP-N1-05-via-giratoria.md) |
| N2 Usina | [PROP-N2-01 Caldera](props/PROP-N2-01-caldera.md) · [N2-02 Turbina 20 m](props/PROP-N2-02-turbina.md) · [N2-03 Pistón gigante](props/PROP-N2-03-piston.md) · [N2-04 Válvula maestra](props/PROP-N2-04-valvula-maestra.md) |
| N3 Diques | [PROP-N3-01 Silo-condensador](props/PROP-N3-01-silo.md) · [N3-02 Grúa pórtico](props/PROP-N3-02-grua-portico.md) · [N3-03 Barquilla transbordador](props/PROP-N3-03-barquilla.md) · [N3-04 Contenedor suspendido](props/PROP-N3-04-contenedor.md) |
| N4 Aguas | [PROP-N4-01 Tanque de fundición](props/PROP-N4-01-tanque-fundido.md) · [N4-02 Cámara sellada](props/PROP-N4-02-camara-sellada.md) · [N4-03 Panel hidráulico](props/PROP-N4-03-panel-hidraulico.md) |
| N5 Avenida | [PROP-N5-01 Reflector antiaéreo](props/PROP-N5-01-reflector.md) · [N5-02 Vitral geométrico](props/PROP-N5-02-vitral.md) · [N5-03 Tranvía aéreo](props/PROP-N5-03-tranvia.md) · [N5-04 Estación de tranvía](props/PROP-N5-04-estacion-tranvia.md) |
| N6 Teatro | [PROP-N6-01 Palco móvil](props/PROP-N6-01-palco-movil.md) · [N6-02 Resonador acústico](props/PROP-N6-02-resonador.md) · [N6-03 Tramoya / foso](props/PROP-N6-03-tramoya.md) |
| N7 Barolo | [PROP-N7-01 Escalera helicoidal](props/PROP-N7-01-escalera-helicoidal.md) · [N7-02 Pasarela de cristal](props/PROP-N7-02-pasarela-cristal.md) · [N7-03 Bobina gigante](props/PROP-N7-03-bobina-gigante.md) · [N7-04 Laboratorio / emisor de Varga](props/PROP-N7-04-laboratorio-varga.md) |
| N8 Babel | [PROP-N8-01 Anillo pasarela](props/PROP-N8-01-anillo-pasarela.md) · [N8-02 Péndulo perimetral](props/PROP-N8-02-pendulo.md) · [N8-03 Regulador de anillo](props/PROP-N8-03-regulador-anillo.md) · [N8-04 Pararrayos](props/PROP-N8-04-pararrayos.md) |

### Sistemas de juego (6) → `public/models/game/` · `game.*`

| # | Asset | Prompt | Hecho |
| --- | --- | --- | --- |
| GAME-01 | Estación de Calibración | [sistemas/GAME-01-estacion-calibracion.md](sistemas/GAME-01-estacion-calibracion.md) | ☐ |
| GAME-02 | Válvula de Distribución (Balanza) | [sistemas/GAME-02-valvula-balanza.md](sistemas/GAME-02-valvula-balanza.md) | ☐ |
| GAME-03 | Nodo Turbina (emisor) | [sistemas/GAME-03-nodo-turbina.md](sistemas/GAME-03-nodo-turbina.md) | ☐ |
| GAME-04 | Nodo Bobina (receptor/emisor) | [sistemas/GAME-04-nodo-bobina.md](sistemas/GAME-04-nodo-bobina.md) | ☐ |
| GAME-05 | Compuerta / puente levadizo | [sistemas/GAME-05-compuerta.md](sistemas/GAME-05-compuerta.md) | ☐ |
| GAME-06 | Plataforma ascensor móvil | [sistemas/GAME-06-plataforma-ascensor.md](sistemas/GAME-06-plataforma-ascensor.md) | ☐ |

**Total: 75 prompts.**

> The normative registry asset-id table (one id per prompt, frozen) lives in [ASSET-IDS.md](ASSET-IDS.md).
