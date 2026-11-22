# PROP-N1-04 — Funicular de carga (salida de N1)

**Asset id:** `prop.n1.funicular` · **Destino:** `public/models/props/n1-funicular.glb` · **Nivel:** N1 (salida) · **Presupuesto:** 8.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (el vehículo de salida del nivel).

**Prop:** cabina de funicular de carga (estilo funiculares de la quebrada de Humahuaca / Cerro San Cristóbal, industrializado): plataforma abierta con jaula de barrotes y techo de chapa, ruedas dobles sobre eje superior e inferior (carrera sobre riel inclinado del nivel), tensor de cable con contrapeso visible y farol de señales. La cabina SALE del nivel al activarla (el motor la anima por su riel).

**Dimensiones:** 4.0 m (X, largo) × 3.0 m (Y) × 3.5 m (Z de alto). Origen en el centro de la base (la inclinación la da el nivel).

**Construcción (nodos exactos):**
- `CabinPlatform` — plataforma de chapa estriada con zócalo.
- `Cage` — jaula de barrotes verticales (Ø0.04 m cada 0.2 m) en 3 lados, marco de vigas en U.
- `RoofShed` — techo de chapa a un agua con canal de desagüe y farol central colgante (emisivo ámbar tenue).
- `WheelAssemblies` — 4 conjuntos de ruedas dobles Ø0.5 m (2 arriba, 2 abajo) sobre ejes laterales — pivote correcto en cada rueda.
- `CableTensioner` — tensor frontal: polea Ø0.6 m con cable sugerido hacia +X y contrapeso colgante de bloques.
- `SignalLamp` — farol de señales de 2 ojos (rojo/ámbar) en el marco frontal.

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (jaula/ruedas) · `FUR_Mat_GlassAmber` `#D8B84A` (farol).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N1_04_Funicular`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n1-funicular.glb`; asset id `prop.n1.funicular` (`draco: true`).

---

## Criterios de aceptación

1. Ruedas con pivotes correctos (el motor la desliza por riel inclinado).
2. Lectura de "vehículo de carga humano-escala" que invita a subir.
3. ≤ 8.000 tris; `npm run assets:verify` pasa.
