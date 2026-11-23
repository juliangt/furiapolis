# ETAPA 07 — Nivel 1 graybox jugable

**Estado:** ✅ cerrada el 2026-11-23 · [PR #28](https://github.com/juliangt/furiapolis/pull/28), cierra la issue [#8](https://github.com/juliangt/furiapolis/issues/8) · **Tamaño:** L · **Depende de:** E02–E06 · **Spec:** [09 §N1](../spec/09-niveles.md)

## Objetivo

Las Bóvedas del Subte Profundo jugables de principio a fin en graybox: tutorial diegético de Absorber/Inyectar, 4 puzles, 2 estaciones, salida por funicular.

## Alcance

**Incluye:** módulo `scene/levels/level-01/` con layout según SPEC 09, puzles PUZ-01-A..D con kit graybox, emisores/receptores con datos, kill volumes, rótulo de nivel, transición de entrada, sin enemigos.
**No incluye:** art pass (E08), modelo final de Kael, narrativa con canales (placeholder de texto).

## Tareas

- [x] Manifiesto del nivel en `levels.config.ts` (ambiente Abisal: niebla naranja, paleta).
- [x] Layout: andén inicial → túneles → sala de vías → subestación → funicular.
- [x] `PUZ-01-A` vagón con motor de tracción (media 40 Hz): emisor en turbina auxiliar del andén.
- [x] `PUZ-01-B` 2 plataformas sobre el foso sincronizables para cruzarlo.
- [x] `PUZ-01-C` subestación: 3 inyecciones en orden libre con feedback claro.
- [x] `PUZ-01-D` funicular: inyección final + salida de nivel (evento `level:completed`).
- [x] 2 Estaciones de Calibración con checkpoints (st-n1-01, st-n1-02).
- [x] Rótulo diegético de nivel (cota −60 m).
- [x] Tuning de tutorial: señalización visual de emisores (pulso + color), sin texto.
- [ ] **Playtest externo** (parte 8): 1–2 personas ajenas al proyecto terminan N1 sin ayuda.

## Entregables

- N1 graybox completo: un jugador puede terminar el nivel de principio a fin (en desarrollo, `?scene=level1`).

## DoD

1. PUZ-01-A..D resolvibles como se describe (test de usuario interno).
2. Muerte/respawn no rompe ningún puzle (RF-087).
3. 60 FPS en graybox (debe sobrar margen para el art pass de E08).
4. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 8 partes más una corrección de revisión (pureza del esquema de guardado).
- **Diseño de los puzles tal como quedó** (SPEC 09 §N1): el foso se cruza con dos plataformas transportadoras que introducen **Invertir Fase** (D-10); la subestación usa las tres bandas en orden libre con un panel de emisores autocontenido; el funicular sale solo tras 0.8 s a bordo.
- **Transporte del jugador:** el jugador es cinemático y no hereda movimiento por fricción; E07 introdujo un canal de arrastre manual, específico de estos puzles (sin vertical ni rotación). Lo generaliza E07c.
- **Persistencia:** los pasos intermedios se guardan como sub-flags dentro de `puzzlesSolved` (SPEC 13 §8).
- `level:completed` sale con `nextLevelId: null` y muestra un panel provisional. **N1 solo es accesible en desarrollo**: el build de producción sigue en la demo del scaffold (lo cierra E07e).

### Saldo de la etapa

La issue se cerró con el playtest externo pendiente: la parte 8 se hizo como recorrido sintético (puentes de verificación + capturas), que corrigió tres fricciones de legibilidad. Quedan abiertos y ya tienen etapa:

| Saldo | Etapa |
| --- | --- |
| Playtest con 1–2 personas externas | E08 (aceptación de M1) |
| Paredes y barandillas del kit sin colisión | E07c |
| Cámara por arrastre, pausa parcial, puntería sin oclusión | E07b |
| Kael es una cápsula | E07d |
| Carteles con texto escrito en los datos, incluida la tecla `[Q]` | E07e |
| Beats de Clara y Vance de N1 | E09b |
| Art pass y Válvula de Balanza #1 | E08 |
