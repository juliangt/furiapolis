# ETAPA 18 — Audio procedural completo

**Tamaño:** M · **Depende de:** E03 (motor v0) — puede ejecutarse en paralelo con E10–E15 · **Spec:** [12](../spec/12-audio-procedural.md)

## Objetivo

Motor de audio completo: síntesis por banda con Hz exacto, ambiente por estrato, latido de Estabilidad, stings normativos y mezcla por buses con ajustes.

## Alcance

**Incluye:** `core/audio` completo (SPEC 12 §1), las técnicas de síntesis por banda (§2), ambientes de los 4 estratos (§3), latido (§4), stings de §5, buses/volúmenes conectados a Ajustes, límite de voces.
**No incluye:** muestras externas (solo si un sting lo exige, ≤ 200 KB).

## Tareas

- [ ] Grafo de buses + compresor + política de autoplay tras primer gesto.
- [ ] Síntesis por banda (AM/armónicos) con API declarativa; validar que Hz distintos suenan distintos dentro de banda.
- [ ] Ambientes por estrato (4 presets con eventos procedurales temporizados).
- [ ] Latido acoplado a `harmonyStore`.
- [ ] Stings del SPEC 12 §5 (lista completa).
- [ ] Conectar emisiones del mundo (emisores cercanos audibles con atenuación + paneo).
- [ ] Volumenes de ajustes persistentes (ya en schema de save).
- [ ] Test de voces simultáneas (24) sin crackling.

## Entregables

- Audio completo integrado en N1+N5+N7 como muestra de los 4 estratos.

## DoD

1. Un puzle de frecuencia resolvible solo de oído (RF-110).
2. Cambiar de estrato cambia el paisaje sonoro (crossfade 3 s).
3. Latido escala con Estabilidad (RF-112).
4. Sin crackling con 24 voces; typecheck/lint/build OK.

## Riesgos

- Autoplay policies: iniciar el AudioContext en el primer input (menú) y verificar en Safari.
