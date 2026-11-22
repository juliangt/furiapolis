# SPEC 08 — Jefe final: MOLOCH-DEL-PLATA

> Estado: v1.0 · Fuente: [GDD §8](../gdd_furiapolis.md) · Cubre RF-070…RF-074.

---

## 1. La arena (Nivel 8 — Cúpula de Babel, cota +350 m)

- Plataforma circular suspendida sobre el mar de nubes, bajo tormenta eléctrica; **esfera armilar central** (bronce, acero y cristal líquido, Ø12 m) rodeada por **4 anillos concéntricos giratorios** (pasarelas de Ø 18/26/34/42 m aprox.).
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
| Enemigos | 3 Autómatas Vigía desplegados sobre las pasarelas medias (comportamiento estándar, conejos visibles en Visión) |
| Ataque: láseres del núcleo | 2 haces rotativos desde el centro, altura 1.2 m, 10°/s; daño 25/s; **bloqueables** por la geometría inclinada (raycast real) |
| Plataformas | Los anillos se **inclinan** hasta 12° con oscilación de 8 s de periodo |
| Estrategia | Usar la inclinación como cobertura; cegar Vigías manipulando reflectores de la cúpula (inyectar en 2 reflectores `prop.n5.searchlight` reutilizados); canalizar energía de las 2 bobinas laterales (alta) hacia los 2 reguladores secundarios del anillo medio |
| Apertura de fase | Con 2 reguladores secundarios + 3 Vigías neutralizados/cegados ≥ 10 s, el núcleo se expone |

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
- El estado del jefe vive en `bossStore` (fase, reguladores, timers) y en el checkpoint de las estaciones de la arena.
- Todas las constantes de fase en `core/config/boss.config.ts`.

## 6. Criterios de aceptación

1. Las 3 fases son completables usando solo mecánicas enseñadas en la campaña (sin mecánica nueva).
2. Los láseres de F2 respetan oclusión real; la cobertura por inclinación funciona de forma reproducible.
3. La secuencia de F3 es legible: el juego marca visualmente absorber → invertir → proyectar (sin tutorial textual).
4. Derrota en cualquier fase reintentará esa fase, nunca desde F1 (RF-074).
