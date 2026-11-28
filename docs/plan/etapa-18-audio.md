# ETAPA 18 — Audio procedural completo

**Estado:** ✅ cerrada — motor completo (E18) — [#19](https://github.com/juliangt/furiapolis/issues/19) resuelta por el [PR #78](https://github.com/juliangt/furiapolis/pull/78) (estado verificado en el issue #145) · **Issue:** [#19](https://github.com/juliangt/furiapolis/issues/19) · **Tamaño:** M · **Depende de:** E03 (puede ejecutarse en paralelo con E10–E17) · **Spec:** [12](../spec/12-audio-procedural.md)

## Objetivo

Motor de audio completo: síntesis por banda con Hz exacto, ambiente por estrato, latido de Estabilidad, stings normativos y mezcla por buses con ajustes.

## Ya hecho (E03, E05)

Grafo de buses con compresor y `AudioContext` perezoso; síntesis por banda con el multiplicador exacto de Hz; latido de Estabilidad con su planificador; stings de captura, canalización, inyección aceptada y rechazada, inversión, pulso, calibración y desarme.

## Tareas (una por parte, en orden)

- [x] Emisores en el mundo (RF-116): atenuación por distancia y paneo estéreo desde el registro de nodos, con tope de emisores audibles.
- [x] Ambientes por estrato (4 presets con eventos procedurales) y *crossfade* de 3 s; renombrar los ids provisionales de estrato a los canónicos (`abisal`, `portuario`, `civico`, `celeste`). **HECHO (E18 parte 2, issue #19):** `AMBIENCE_CONFIG` data-driven (capas de drone + eventos con intervalos aleatorios min/max por estrato) + `AmbienceScheduler` (`core/audio/ambience.ts`, crossfade 3 s vía `setTargetAtTime` tc 1 s, pausa/reanudación como el latido), cableado en `hooks.ts` al `levelId` de `campaignStore`. Ruido marrón generado por el motor (buffer 2 s, cero muestras). Ids renombrados en `levels.config.ts` (`colosal`→`civico` N5/N6, `altisferico`→`celeste` N7/N8).
- [x] Stings restantes: chillido de Vigía, detención de torreta, Balanza confirmada, Armonía Cero, bloqueo y desbloqueo del Diapasón. **HECHO (E18 parte 3, issue #19):** el chillido ya existía (E09, `watcher:shrieked`); añadidos `turretStopSpec` (nuevo evento de bus `turret:frozen`, emitido en el borde de congelación de `SearchlightTurret`), `balanceConfirmedSpec` (`balance:decision-confirmed`), `harmonyZeroSpec` (silencio real de 1 s vía `delayS` del motor + acorde mayor en 220 Hz, en `boss:defeated`) y `diapasonLockSpec`/`diapasonUnlockSpec` (`tool:locked`/`tool:unlocked`). Todos sintetizados (cero muestras), cada uno exactamente una vez por evento (los emisores disparan solo en bordes de estado).
- [x] Silencio de ambiente de 0.5 s antes del golpe del Pulso. **HECHO (E18 parte 4, issue #19):** `AmbienceScheduler.duck()` (máquina de estados idle→ducking→silent→idle en `core/audio/ambience.ts`), disparado por el borde de carga del pulso (`toolStore.pulseCharge`) en `hooks.ts` — rampa a 0 en 0.1 s + silencio de 0.5 s (fin exacto en el golpe, `AMBIENCE_CONFIG.pulseDuck`), restauración en 1.5 s; cancelación inmediata si la carga se libera antes del golpe; respeta la pausa. Testado en `ambience.test.ts` (timings, restore, cancelación, pausa).
- [x] Límite de 24 voces; el audio respeta la pausa y el reloj de juego. **HECHO (E18 parte 5, issue #19):** presupuesto de voces (`VoiceBudget`, `core/audio/voiceBudget.ts`, cap configurable `VOICE_BUDGET_CONFIG.maxVoices = 24` en `audio.config.ts`) con expulsión por prioridad latido > stings > murmullo > ambiente > espacial (dentro de un mismo nivel, FIFO); los one-shots se cortan al ser expulsados y las voces sostenidas se liberan con su cola de fade. Auditoría de pausa: el murmullo de diálogo se corta en pausa y no arranca líneas en pausa; el latido ya no se re-arma por suscripciones de store en pausa; `AmbienceScheduler.setStratum` en pausa ya no crea voces fantasma (el `resume()` re-fadea el estrato). Volúmenes de ajustes ya cableados en vivo (`hooks.ts` → `engine.setVolume`) con `setTargetAtTime` (constante `AUDIO_VOLUME_SMOOTHING_S`, sin clics).
- [x] Conectar los volúmenes de ajustes (ya persistidos) con la pantalla de E19. **HECHO el cableado motor (E18 parte 5, issue #19):** la suscripción store→motor existe (`hooks.ts`, master incluido); la pantalla de ajustes es tarea de E19.
- [ ] Test de 24 voces sin *crackle*; prueba de oído: un puzle de frecuencia resoluble solo escuchando (RF-110). **PARCIAL (E18 parte 6, issue #19):** código hecho — `frequency:injected` resuena en el Hz EXACTO de la muestra inyectada y `frequency:rejected` en el Hz de la muestra intentada (las dos notas difieren dentro de una banda); sonda dev `__audioProbe` (`stress(n)` / `budget()`) para la prueba de 24 voces. Pendiente la verificación humana en navegador (escuchar sin *crackle* con 24 voces y resolver un puzle solo de oído, Safari incluido).

## Entregables

- Audio completo integrado en N1, N5 y N7 como muestra de los 4 estratos.

## DoD

1. Un puzle de frecuencia resoluble solo de oído (RF-110).
2. Cambiar de estrato cambia el paisaje sonoro (*crossfade* de 3 s).
3. El latido escala con la Estabilidad (RF-112).
4. Sin *crackle* con 24 voces; `npm run typecheck && npm run lint && npm run test && npm run build` en verde; documentación actualizada.

## Riesgos

- **Política de *autoplay*:** iniciar el `AudioContext` con el primer input (menú) y verificar en Safari.
- **Orden de ejecución:** E09 (chillido) y E14 (cadena de resonancia) necesitan sus firmas; si E18 aún no llegó, usan tonos provisionales por banda.
