# ETAPA 16 — Jefe final: MOLOCH-DEL-PLATA

**Estado:** ✅ cerrada — [#17](https://github.com/juliangt/furiapolis/issues/17) resuelta por el [PR #75](https://github.com/juliangt/furiapolis/pull/75) (estado verificado en el issue #145) · **Issue:** [#17](https://github.com/juliangt/furiapolis/issues/17) · **Tamaño:** L · **Depende de:** E15, E07c · **Spec:** [08](../spec/08-jefe-final.md), [13](../spec/13-fisica-plataformas-peligros.md)

## Objetivo

La arena del Corazón con sus 3 fases completas (vapor → guardia → Pulso de Diez Horas), usando solo mecánicas enseñadas.

## Alcance

**Incluye:** módulo `level-08-arena` (la arena se construye aquí; el acceso y el Obelisco llegan en E17), modelo `boss.moloch` (ENM-05: esfera armilar + 4 anillos como entidades separadas), fases 1/2/3 con sus ataques y aperturas, Estación central de F3, checkpoint por fase (RF-074), post-proceso expresionista de F3.
**No incluye:** final ni cinemática (E17), escena exterior previa.

## Tareas (una por parte, en orden)

- [ ] Asset ENM-05 (`boss.moloch`): núcleo Ø12 + 4 anillos-pasarela como nodos separados; arena en graybox (cilindros) hasta que la coreografía funcione.
- [ ] Estado del jefe (`bossStore` + `boss.config.ts`): fase, reguladores y timers; reintento desde la fase fallida.
- [ ] **Anillos-pasarela sobre `KinematicCarrier`** con arrastre angular a ≤ 0.12 rad/s (≤ 2.5 m/s en el borde exterior); la rotación errática es la del núcleo y es solo visual ([SPEC 08 §6](../spec/08-jefe-final.md)).
- [ ] Fase 1: ondas de calor (anillo expansivo con ventana de salto ≥ 0.25 s), vapor perimetral con ciclo, péndulos de 20 Hz (emisores) → 4 reguladores → apertura de puentes.
- [ ] Fase 2: 3 Vigías sobre los anillos, 2 láseres rotativos con oclusión real, inclinación de los anillos hasta 12° (caso de prueba: inclinarse con el jugador a bordo), reguladores secundarios con bobinas laterales.
- [ ] Fase 3: latidos cada 6 s (gravedad 0.3× + impulso ascendente durante 3 s), ventana de absorción de 2 s tras cada latido, secuencia absorber → invertir en la Estación central → proyectar → Armonía Cero.
- [ ] Castigo por error (inyectar sin invertir): onda masiva + gravedad extra, legible y no letal.
- [ ] Post-F3: override en blanco y negro de alto contraste con destellos rojos y dorados.
- [ ] Duración objetivo F1 ~3 min, F2 ~4 min, F3 ~3 min (tunable); *kill volume* anular; 60 FPS.

## Entregables

- Jefe jugable de principio a fin con reintento por fase.

## DoD

1. Las 3 fases según RF-070…RF-073 (láseres bloqueables y Armonía Cero incluidos).
2. El reintento arranca en la fase fallida.
3. Un jugador de prueba entiende F3 sin tutorial textual.
4. Ninguna parte de la arena empuja ni atrapa a Juan; viajar en un anillo no produce deslizamiento.
5. 60 FPS en la arena completa; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Coreografía de anillos:** prototipar con cilindros grises; el arte llega cuando la danza funcione.
- **Dependencias:** el arrastre angular y los peligros con ciclo vienen de E07c; la gravedad baja, de E15. Si alguno se difirió, hay que cerrarlo antes de empezar esta etapa.
