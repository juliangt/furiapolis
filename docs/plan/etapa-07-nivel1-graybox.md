# ETAPA 07 — Nivel 1 graybox jugable

**Tamaño:** L · **Depende de:** E02–E06 · **Spec:** [09 §N1](../spec/09-niveles.md)

## Objetivo

Las Bóvedas del Subte Profundo jugables de principio a fin en graybox: tutorial diegético de Absorber/Inyectar, 4 puzles, 2 estaciones, salida por funicular.

## Alcance

**Incluye:** módulo `scene/levels/level-01/` con layout según SPEC 09, puzles PUZ-01-A..D con kit graybox, emisores/receptores con datos, kill volumes, rótulo de nivel, transición de entrada, sin enemigos.
**No incluye:** art pass (E08), modelo final de Kael, narrativa con canales (placeholder de texto).

## Tareas

- [ ] Manifiesto del nivel en `levels.config.ts` (ambiente Abisal: niebla naranja, paleta).
- [ ] Layout: andén inicial → túneles → sala de vías giratorias → subestación → funicular.
- [ ] `PUZ-01-A` vagón con motor de tracción (media 40 Hz): emisor en turbina auxiliar del andén.
- [ ] `PUZ-01-B` 2 plataformas giratorias sincronizables para cruzar el foso.
- [ ] `PUZ-01-C` subestación: 3 inyecciones en secuencia libre con feedback claro.
- [ ] `PUZ-01-D` funicular: inyección final + salida de nivel (evento `level:completed`).
- [ ] 2 Estaciones de Calibración con checkpoints (st-n1-01, st-n1-02).
- [ ] Rótulo diegético de nivel (cota −60 m).
- [ ] Tuning de tutorial: señalización visual de emisores (pulso + color), sin texto.

## Entregables

- N1 graybox completo: un jugador puede terminar la sesión de juego de principio a fin.

## DoD

1. PUZ-01-A..D resolvibles como se describe (test de usuario interno).
2. Muerte/respawn no rompe ningún puzle (RF-087).
3. 60 FPS en graybox (debe sobrar margen para el art pass de E08).
4. Typecheck/lint/build OK.

## Riesgos

- Tutorial no claro: probar con 1–2 personas ajenas al proyecto y ajustar legibilidad antes del art pass.
