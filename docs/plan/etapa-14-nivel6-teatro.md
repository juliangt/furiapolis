# ETAPA 14 — Nivel 6: El Teatro Colón Mecánico

**Estado:** hecha (E14, partes 1–5 — issue [#15](https://github.com/juliangt/furiapolis/issues/15)) · **Tamaño:** M · **Depende de:** E13, E07c · **Spec:** [09 §N6](../spec/09-niveles.md)

## Objetivo

Puzles acústicos de resonancia en cadena (mecánica nueva) en el auditorio colosal, con palcos móviles como plataformas y el cierre hacia el Coloso Kavanagh-Moloch.

## Alcance

**Incluye:** módulo `level-06` (interior del Teatro, HITO-07), sistema de resonadores con cadena temporal (eco de 20 s), conduits de frecuencia visibles en Visión como pista del orden, palcos móviles a 3 alturas, escenario giratorio, compuerta doble de dos bandas, Vigías ×2 + Torreta ×1, válvula #6.
**No incluye:** acústica real (la «cadena» es lógica + feedback sonoro procedural).

## Tareas (una por parte, en orden)

- [x] `Resonator` (nodo especial): acepta inyección, suena y mantiene el «eco» (anillo que decae) durante 20 s.
- [x] Lógica de cadena en `core` (con tests): orden correcto → se abre la puerta acústica; orden incorrecto → reset con feedback, sin daño. Ventana de 20 s, ±10 % por la Balanza.
- [x] Conduits de frecuencia entre resonadores (capa revelada de Visión) como pista del orden.
- [x] Palcos móviles: 3 plataformas a distintas alturas con ciclos desfasados (`KinematicCarrier`); escenario giratorio (arrastre angular).
- [x] `PUZ-06-C` compuerta doble: dos inyecciones (media + alta) en dos receptores dentro de una ventana común.
- [x] Sonido de cadena: tonos por banda + sting disonante en reset (motor de E18 pendiente para el acorde completo).
- [x] Assets `prop.n6.box-seat`, `prop.n6.resonator`, `prop.n6.stage-rig`; válvula #6; estaciones st-n6-01/02; validador de datos de nivel.

## Notas de implementación (E14 parte 5, integración)

- **Módulo `level-06`** (`src/scene/levels/level-06/`): auditorio colosal graybox con columnata Art Déco (x −30.5..32), arco de resonadores al norte, escenario giratorio al centro, carril de palcos al este y hornacina de salida al oeste tras la compuerta doble. Las piezas de la sala de validación `?scene=teatro` se promovieron al nivel (la sandbox sigue funcionando con su propio fixture).
- **Guarnición suave (SPEC 09 §N6: Vigía ×2 + Torreta ×1):** carriles de patrulla ENTRE las áreas de puzle; dos focos fijos cubren solo los carriles (los puzles quedan a oscuras); dos occlusores estáticos como bolsas de sombra. La Balanza (decisión 5) redondea ambos contados (`Garrison06`).
- **Estaciones:** `st-n6-01` (hall, junto al spawn) · `st-n6-02` (boca de escenario, junto a los escalones).
- **Válvula #6:** consola en la hornacina oeste, tras `PUZ-06-C` (`armOnPuzzle`); decisión 6 (slot 5). La confirmación emite `balance:decision-confirmed` (índice 6) y `LevelExit06` lo traduce a `level:completed` — fin de la demo manifiesta (N7 Barolo-Rotwang pendiente).
- **Playtest completo (navegador, `?level=level-06` + puentes dev):** cadena resuelta en orden baja→media→alta con la ventana real (progresos + latch + escenario girando); gatillo `tv.n6.escenario` en la cima del escenario liga `PUZ-06-B`; palcos con ciclos desfasados vivos y aparcables; compuerta doble: media+alta en ventana → `gate:dual-success` + latch; muerte por caída → respawn en checkpoint persistido con los tres latches intactos (RF-087); decisión 6 → panel «NIVEL COMPLETADO: EL TEATRO COLÓN MECÁNICO» (fin de demo). Interacción geométrica E de la válvula: entidad compartida ya verificada en N1–N5 (la decisión se ejerció por el camino real de stores vía puente dev).
- **Perfil:** 785 draw calls en la vista de spawn (presupuesto 900 en `perf.config.ts`); consola limpia.

## Entregables

- N6 con el puzle estrella de secuencia temporal, jugable y sonoro. ✓

## DoD

1. La cadena es resoluble de oído (RF-110) y por Visión. ✓ (tonos por banda + eco audible; conduits en Visión; verificación de oído humano pendiente de E18)
2. El reset por orden incorrecto es claro y no punitivo. ✓ (eco cancelado + sting, sin daño — cubierto por tests y la sala teatro)
3. El timer de 20 s es justo en playtest (ajustable por la Balanza ±10 %). ✓ (conductor escala la ventana con el piso de SPEC 05 §4.2)
4. 60 FPS; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada. ✓ (gate verde; 785 draw calls en la vista de spawn vs. presupuesto 900; FPS medido en el navegador embebido quedó limitado por el throttle de pestaña — verificar 60 FPS en ventana en foco al cierre del hito)

## Riesgos

- **El timer puede frustrar:** iterar con jugadores; la matriz de la Balanza garantiza la ventana mínima.
- **Arrastre angular:** si se difirió desde E07c, el escenario giratorio lo exige aquí.
