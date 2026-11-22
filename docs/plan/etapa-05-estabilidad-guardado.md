# ETAPA 05 — Estabilidad Armónica, Calibración y guardado

**Tamaño:** M · **Depende de:** E03 · **Spec:** [05](../spec/05-estabilidad-progreso.md)

## Objetivo

Sistema de "salud" sin barra (feedback audiovisual), Estaciones de Calibración como checkpoints, guardado versionado en localStorage y lógica pura de La Balanza (la UI de Balanza llega en E08).

## Alcance

**Incluye:** `core/systems/harmony.ts` + `harmonyStore` + fuentes de daño (volumen vapor, zonas desincronizadas, descargas, haces placeholder) + curvas de feedback (aberración, viñeta, latido con el audio de E03/E18) + Estación de Calibración funcional + esquema de guardado v1 + `balanceStore` y matriz de efectos (aplicación a parámetros de nivel vía config) + eventos del grupo harmony/balance.
**No incluye:** pantalla de Balanza (E08), daño real de enemigos (E09+), pantalla de Desincronización final (E19; placeholder aquí).

## Tareas

- [ ] `harmony.config.ts` + sistema puro con tasas/umbrales (SPEC 05 §1.1/§1.2).
- [ ] Volúmenes de daño reutilizables (vapor, zona desincronizada) como entidades de escena.
- [ ] Curvas de feedback conectadas a PostFX (aberración) + viñeta + latido (bus Ambiente/Mecánica).
- [ ] Entidad `CalibrationStation` (interacción E, animación 2 s, restore + checkpoint).
- [ ] Guardado: schema v1, escritura atómica, carga en arranque, manejo de versión corrupta.
- [ ] `balance.ts` puro (decisiones, cómputo de final, matriz de efectos como multiplicadores) + eventos.
- [ ] Respawn coherente (estado de puzles del checkpoint, enemigos placeholder re-inicializados).

## Entregables

- Sala de pruebas con estación, vapor, zona desincronizada y muerte/respawn completos; save que sobrevive a recarga.

## DoD

1. RF-030…RF-036 verificados.
2. Save/load ida y vuelta correcto (manual + caso corrupto).
3. Curvas de feedback reversibles y legibles.
4. Typecheck/lint/build OK.

## Riesgos

- Feedback de sombras "antinatural" expresionista: puede requerir trick de render; si excede el presupuesto, versionar como sombras alargadas simples (escala de dirección de luz).
