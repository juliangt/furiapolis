# ETAPA 16 — Jefe final: MOLOCH-DEL-PLATA

**Tamaño:** L · **Depende de:** E15 · **Spec:** [08](../spec/08-jefe-final.md)

## Objetivo

La arena del Corazón con sus 3 fases completas (vapor → guardia → Pulso de Diez Horas), usando solo mecánicas enseñadas.

## Alcance

**Incluye:** módulo `level-08-arena` (la arena se construye aquí; el acceso/obelisco llega en E17), modelo BOSS-05 (esfera armilar + anillos como entidades separadas), fases 1/2/3 con sus ataques y aperturas, Estación central de F3, checkpoint por fase (RF-074), post-proceso expresionista de F3.
**No incluye:** final/cinemática (E17), escena exterior previa.

## Tareas

- [ ] Prompt ENM-05 (núcleo Ø12 armilar + 4 anillos-pasarela giratorios separados).
- [ ] Estado de jefe (`bossStore` + `boss.config.ts`): fase, reguladores, timers de ataques.
- [ ] Fase 1: rotación errática, ondas de calor (anillo saltable, ventana 0.25 s), vapor perimetral, péndulos 20 Hz → 4 reguladores → apertura de puentes.
- [ ] Fase 2: 3 Vigías sobre anillos + 2 láseres rotativos con oclusión real + inclinación de anillos 12° + reguladores secundarios con bobinas laterales.
- [ ] Fase 3: latidos cada 6 s (gravedad local invertida 3 s), ventana de absorción de la frecuencia caótica (2 s tras latido), secuencia absorber→invertir(en Estación central)→proyectar → Armonía Cero.
- [ ] Castigo por error (inyectar sin invertir): onda masiva + gravedad extra — legible, no letal.
- [ ] Post-F3: override B/N alto contraste con destellos rojos/dorados.
- [ ] Balance de duración objetivo: F1 ~3 min, F2 ~4 min, F3 ~3 min (tunable).

## Entregables

- Jefe jugable de principio a fin con reintento por fase.

## DoD

1. Las 3 fases según RF-070…RF-073 (incluye láseres bloqueables y Armonía Cero).
2. Reintento arranca en la fase fallida.
3. Un jugador de prueba entiende F3 sin tutorial textual (marcas visuales de la secuencia).
4. 60 FPS en arena completa (4 anillos + 3 Vigías + núcleo); typecheck/lint/build OK.

## Riesgos

- Complejidad de sincronización de anillos: prototipar con cilindros grises primero; art cuando la danza funcione.
