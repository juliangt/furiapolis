# ETAPA 14 — Nivel 6: El Teatro Colón Mecánico

**Tamaño:** M · **Depende de:** E13 · **Spec:** [09 §N6](../spec/09-niveles.md)

## Objetivo

Puzles acústicos de resonancia en cadena (mecánica nueva) en el auditorio colosal, con palcos móviles como plataformas y el cierre hacia el Coloso Kavanagh-Moloch.

## Alcance

**Incluye:** módulo `level-06` (interior Teatro), sistema de resonadores con cadena temporal (timer "eco" 20 s), conduits de frecuencia visibles en Visión como pista del orden, palcos móviles de 3 alturas, escenario giratorio, compuerta doble de dos bandas, Vigías ×2 + Torreta ×1, válvula #6.
**No incluye:** acústica real (la "cadena" es lógica + feedback sonoro procedural).

## Tareas

- [ ] `Resonator` (nodo especial): acepta inyección, suena, y mantiene "eco" con decaimiento visible (anillo luminoso) durante 20 s.
- [ ] Lógica de cadena: orden correcto → puerta acústica abre; orden incorrecto → reset con feedback, sin daño.
- [ ] Conduits de frecuencia entre resonadores (capas fantasma de Visión) como pista de orden.
- [ ] Palcos móviles: 3 plataformas-balcón con ciclos desfasados (sincronizables).
- [ ] `PUZ-06-C` compuerta doble: inyecciones simultáneas de 2 ranuras (media + alta) en 2 receptores con ventana común.
- [ ] Sonido de cadena: acorde que crece por cada resonador correcto (motor audio de E18 si está; fallback: tonos por banda).
- [ ] Válvula #6 + estaciones st-n6-01/02.

## Entregables

- N6 con el puzle-estrella de secuencia temporal, jugable y sonoro.

## DoD

1. La cadena es resolvable por oído solo (RF-110 aplicado) y por Visión (pistas).
2. Reset por orden incorrecto es claro y no punitivo.
3. Timer de 20 s justo en playtest (ajustable por Balanza +10%/−10%).
4. 60 FPS; typecheck/lint/build OK.

## Riesgos

- El timer puede frustrar: itera con jugadores; ventana mínima garantizada por matriz de Balanza (SPEC 05 §4.2).
