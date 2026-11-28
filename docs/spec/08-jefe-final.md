# SPEC 08 — Jefe final: MOLOCH-DEL-PLATA

> Estado: v1.2 · Fecha: 2026-11-27 · **Implementación:** completa (arena y 3 fases en E16; reflectores de la cúpula #129; torretas y enjambres de acceso/F2 #130; válvula #8 y compuerta #112) · Fuente: [GDD §8](../gdd_furiapolis.md) · Cubre RF-070…RF-074.
>
> v1.1 añade los requisitos físicos de la arena (§7). v1.2 corrige los diámetros de anillo y la cadencia de tilt a los valores de `boss.config.ts`, y refleja la inversión de gravedad real (#174).

---

## 1. La arena (Nivel 8 — La Arena del Corazón, cota +350 m)

- Plataforma circular suspendida sobre el mar de nubes, bajo tormenta eléctrica; **esfera armilar central** (bronce, acero y cristal líquido, Ø12 m) rodeada por **4 anillos concéntricos giratorios** (pasarelas de 3 m de banda; Ø exteriores 18/32/46/60 m, con 4 m de hueco libre entre bordes — `boss.config.ts` `rings`).
- Puentes radiales conectan anillos; se abren/cierran según fase. Estación de Calibración en la entrada y en la plataforma central inferior (nodo de la Fase 3).
- El desfase entre el Corazón y la ciudad es el "HP" abstracto: la pelea no daña al jefe, lo **sincroniza**.

## 2. Fase 1 — La Resonancia del Vapor

| Elemento | Definición |
| --- | --- |
| Rotación del núcleo | Errática (velocidad 0.3–1.2 rad/s con rampas aleatorias de 4 s) |
| Ataque: ondas de calor a ras de suelo | Anillo expansivo cada 6 s ±1 s, altura 0.4 m: se salta (ventana de salto generosa 0.25 s); daño 30 por contacto |
| Ataque: chorros de vapor | Válvulas perimetrales del anillo exterior: 2 activas a la vez, ciclo 5 s, columna Ø1 m, daño 20/s |
| Objetivo del jugador | Absorber la frecuencia estable **20 Hz (baja)** de los péndulos perimetrales (4, `prop.n8.pendulum`) e inyectarla en los **4 reguladores** (`prop.n8.ring-regulator`) del primer anillo |
| Apertura de fase | Con los 4 reguladores frenados, la rotación baja a 0.1 rad/s y se abren los puentes al anillo interior |

## 3. Fase 2 — La Guardia de Cristal

| Elemento | Definición |
| --- | --- |
| Enemigos | 3 Autómatas Vigía desplegados sobre las pasarelas medias (comportamiento estándar, conos visibles en Visión) |
| Ataque: láseres del núcleo | 2 haces rotativos desde el centro, altura 1.2 m, 10°/s; daño 25/s; **bloqueables** por la geometría inclinada (raycast real) |
| Plataformas | Los anillos se **inclinan** hasta 12°: el ataque `ring-tilt` dispara cada 16 s y reproduce UN ciclo completo de 8 s (8 s inclinado + 8 s de reposo NIVEL — `boss.config.ts`) |
| Estrategia | Usar la inclinación como cobertura; cegar Vigías manipulando reflectores de la cúpula (2 reflectores `prop.n5.searchlight` reutilizados sobre el anillo exterior, r 27 m, columnas opuestas — inyectar la muestra ALTA de las bobinas en AMBOS: cada inyección los enciende 16 s, con los dos encendidos los 3 Vigías quedan cegados); canalizar energía de las 2 bobinas laterales (alta) hacia los 2 reguladores secundarios del anillo medio |
| Apertura de fase | Con 2 reguladores secundarios + 3 Vigías neutralizados/cegados ≥ 10 s, el núcleo se expone. **CEGADO = reflejo (issue #129):** la vía prevista es el reflejo — con los 2 reflectores encendidos a la vez, el blindaje cubre a los 3 Vigías sin necesidad del Diapasón (una ventana de 16 s cubre la espera de 10 s con margen; re-inyectar re-arma la ventana). El aturdimiento por Pulso de Resonancia sigue contando como ruta alternativa |

**Implementación (issue #129):** reglas puras en `core/systems/bossReflectors.ts` (decaimiento/inyección/cobertura, con tests); temporizadores y borde ciego en `bossStore` (`reflectorFlaresS`, `watchersBlinded`, `noteReflectorInjected`, eventos `boss:reflector-lit` / `boss:watchers-blinded`); montaje en `entities/MolochPhase2.tsx` (`DomeReflector` + `BlindConductor`, que vuelca el borde en el runtime genérico `entities/detectionSuppression.ts` consumido por el Vigía — ojo denegado, el drenaje del cono se corta en el acto). Cartel de entrada (`level-08.sign.vigias`) actualizado a la mecánica |

## 4. Fase 3 — El Pulso de Diez Horas

| Elemento | Definición |
| --- | --- |
| Estética | Escena en expresionismo puro: B/N de alto contraste con destellos rojos y dorados (override de post-proceso propio de la fase) |
| El Corazón | Late como un corazón gigante (1.2 m de pulsación visual); cada latido cada **6 s** invierte la gravedad local de la arena durante 3 s (0.3× y luego −0.5× de impulso ascendente) |
| Secuencia de victoria | ① Aprovechar baja gravedad para alcanzar las plataformas elevadas → ② **Absorber** la frecuencia caótica directamente del Corazón (muestra blanca, fuera de banda) → ③ **Invertir fase** sobre la Estación de Calibración central → ④ **Proyectar** (inyectar) de vuelta al Corazón |
| Armonía Cero | Al proyectar, desfase → 0 Hz: el Corazón se estabiliza, los anillos se detienen alineados y se dispara la secuencia de final (SPEC 10) |

- La frecuencia caótica solo puede absorberse durante la ventana de latido (2 s tras cada pulso).
- Errores (inyectar sin invertir) → contragolpe: onda de calor masiva + gravedad invertida extra 2 s (castigo legible, no muerte instantánea).

## 5. Estado, derrota y reintento

- Derrota (Estabilidad 0 o caída al vacío de la arena) → respawn en la Estación de la arena conservando la fase alcanzada (RF-074): F1 con reguladores limpios; F2 igual; F3 igual.
- El estado del jefe vive en `bossStore` (fase, reguladores, timers) y, dentro de la sesión, en los checkpoints de las estaciones de la arena. **Al recargar la partida se vuelve a la última Estación de la arena alcanzada** (entrada → F1; central → F3): la fase alcanzada se conserva entre intentos, no entre sesiones.
- Todas las constantes de fase en `core/config/boss.config.ts`.

## 6. Requisitos físicos de la arena

La arena es, en la práctica, un nivel de transportadores y peligros en movimiento. Depende de:

| Dependencia | Por qué | Etapa |
| --- | --- | --- |
| Arrastre angular del transportador (RF-134) | El jugador de pie en un anillo que gira debe viajar con él | E07c |
| Anillo de calor y chorros con ciclo (RF-133) | Onda expansiva a ras de suelo; válvulas perimetrales que alternan | E07c |
| Zonas de gravedad (RF-054) | Latidos de F3 | E15 |

Reglas derivadas de [SPEC 13](13-fisica-plataformas-peligros.md):

1. **Anillos-pasarela:** Ø exteriores 18 / 32 / 46 / 60 m (banda constante de 3 m, 4 m de hueco entre bordes — reconciliación ENM-05 §6). El hueco de 4 m está en el límite del alcance del salto corriendo (4.16 m), así que **nunca son el camino**: siempre hay puentes radiales abiertos.
2. **Velocidad de los anillos:** ≤ 0.12 rad/s (≤ 2.5 m/s en el borde exterior), que es el tope de herencia de velocidad del transportador. La rotación errática de la Fase 1 (0.3–1.2 rad/s) es la del **núcleo**, que es visual y no transitable.
3. **Inclinación de F2:** hasta 12°, muy por debajo de la pendiente máxima del controlador (45°): el jugador no resbala. Inclinarse con el jugador a bordo es un caso de prueba obligatorio.
4. **Caída entre anillos:** *kill volume* anular bajo toda la arena → respawn en la Estación de la arena, fase conservada.
5. **Ondas de calor:** anillo expansivo de 0.4 m de alto. Para respetar la ventana de salto de 0.25 s, su anchura debe ser ≥ 0.25 × velocidad de expansión (p. ej. 0.6 m a 2.4 m/s). Daño de 30 por contacto con recarga propia.
6. **Gravedad de F3:** cada latido INVIERTA la gravedad local de la arena (impulso ascendente, con 0.3× como fase intermedia) durante 3 s (#174: inversión real — el pulso F3 usa la misma maquinaria de zonas de gravedad que PUZ-07-B).

## 7. Criterios de aceptación

1. Las 3 fases son completables usando solo mecánicas enseñadas en la campaña (sin mecánica nueva).
2. Los láseres de F2 respetan oclusión real; la cobertura por inclinación funciona de forma reproducible.
3. La secuencia de F3 es legible: el juego marca visualmente absorber → invertir → proyectar (sin tutorial textual).
4. Derrota en cualquier fase reintentará esa fase, nunca desde F1 (RF-074).
5. Ningún anillo, puente u onda empuja o atrapa a Juan (RF-135), y viajar en un anillo no produce deslizamiento ni corte de cámara.
