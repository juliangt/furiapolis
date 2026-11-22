# SPEC 07 — Bestiario mecánico (enemigos)

> Estado: v1.0 · Fuente: [GDD §7](../gdd_furiapolis.md) · Cubre RF-060…RF-066. Sin combate armado: evadir, cegar o desincronizar.

---

## 0. Reglas comunes

- FSM simple por enemigo, tick en `BaseActor.onTick`; parámetros en `enemies.config.ts`.
- El daño enemigo solo drena Estabilidad (RF-066); nunca knockback ni muerte instantánea.
- Tras respawn del jugador, todos los enemigos vuelven a patrulla/estado inicial.
- El cono de detección dibujado en Visión Esquemática es el MISMO dato que usa la lógica (RF-065).
- Al ser aturdidos por el Pulso: estado `stunned` 5 s (luz apagada, sin detección, animación de chispas).

## 1. Autómata Vigía (Modelo *Maschinenmensch*) — `enemy.watcher`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Patrulla ruta fija (waypoints) proyectando cono de luz estroboscópica |
| Detección | Cono horizontal 60° × 20 m; requiere línea de visión sin oclusión; las sombras reales la rompen |
| Al detectar | Fase `alert` 0.6 s (giro + chillido): bloquea el Diapasón 5 s (`tool:locked`) y alerta a Vigías en 15 m |
| Persecución | Persigue 8 s dentro de su zona de patrulla (radio 25 m); si pierde visión 3 s → `search` 6 s → vuelve a `patrol` |
| Daño | 15/s mientras el cono mantiene al jugador en `alert`/`chase` |
| Neutralización | ① cortar línea de visión (sombras de reflectores, compuertas); ② Pulso de Resonancia (aturdimiento 5 s) |
| No puede | Salir de su zona, abrir compuertas, subir escaleras (bloqueado por geometría del nivel) |

**FSM:** `patrol → alert → chase → search → patrol` · `patrol|alert|chase → stunned (pulso) → patrol`.

**Colocación:** N4: 2 unidades introductorias (patrullas lentas 1.2 m/s) · N5: 4 · N6: 2 (en palcos) · N7: 2 · Jefe F2: 3 sobre anillos.

## 2. Sabueso de Riel (dron ferroviario) — `enemy.railhound`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Circula por tramo de riel electrificado a 8 m/s, vaivén de vigilancia en extremos |
| Detección | Línea frontal 30 m sobre su riel (no usa conos); si embiste al jugador: descarga 30 (contacto) |
| Neutralización | Inyectar `0 Hz` en el tramo (lo detiene 12 s, luego reinicia lento 2 m/s) o fase invertida en tramo de aguja (lo desvía a vía muerta) |
| Particular | Su ruta es fija al riel: el nivel define tramos "tratables" con nodos de inyección |

**FSM:** `patrol (riel) → braking (0 Hz) → stalled → patrol` · `patrol → diverted (aguja) → patrol (otro tramo)`.

**Colocación:** N3 (2 rieles de muelle) y N4 (riel interior). En N1 aparece uno "inactivo" como decoración didáctica (sin detección) para enseñar la mecánica en N3.

## 3. Torreta Reflectora (Ojo de la Junta) — `enemy.searchlight-turret`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Fija en muros/cúpulas; barra un arco definido con haz de luz cálida intensa |
| Detección | El haz ES la detección: al tocar al jugador aplica daño y alerta a Vigías cercanos |
| Daño | 25/s mientras el haz intersecta la cápsula del jugador |
| Neutralización | Absorber la frecuencia de su motor de rotación (media, ~48 Hz): la torreta queda congelada en su ángulo actual hasta nueva inyección |
| Particular | Su motor es un emisor apuntable (la torreta es a la vez enemigo y fuente de frecuencia media) |

**FSM:** `sweep → lock (haz sobre jugador, +alerta) → sweep` · `sweep|lock → frozen (motor absorbido) → sweep`.

**Colocación:** N4: 0–1 (según Balanza) · N5: 3 · N6: 1 · N8 (acceso a cúpula): 2.

## 4. Enjambre de Chispa (anomalía eléctrica) — `enemy.spark-swarm`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Esfera de plasma Ø0.8 m generada por bobinas dañadas; flota y persigue **fuentes de alta frecuencia** (ranuras altas del Diapasón, bobinas activas) |
| Persecución | Velocidad 4.5 m/s, aceleración lenta (esquivable corriendo); al tocar: descarga 30 con cooldown 1 s |
| Neutralización | ① vaciar/consumir ranuras altas (pierde objetivo y deambula); ② atraerlo a un pararrayos: al acercarse < 2 m del pararrayos activo, se descarga y desaparece |
| Particular | No patrulla ni detecta "jugador": detecta frecuencia alta. Con ranuras altas llenas cerca, ES una amenaza que el propio jugador provoca |

**FSM:** `wander → seek (fuente alta) → discharge (contacto o pararrayos) → die`.

**Colocación:** N7 (4) y N8 (arena, 2 en F2+). Pararrayos: `prop.n8.lightning-rod`.

## 5. Tabla de parámetros inicial (`enemies.config.ts`)

| Enemigo | Velocidad | Detección | Daño | Aturdible por Pulso | Bloquea Diapasón |
| --- | --- | --- | --- | --- | --- |
| Vigía | 1.2 patrulla / 3.0 persecución | cono 60°×20 m | 15/s | sí (5 s) | sí (5 s) |
| Sabueso | 8 patrulla / 2 tras stall | línea 30 m | 30 contacto | no (no aplicable) | no |
| Torreta | barrido 15°/s | haz | 25/s | sí (congela 8 s) | no |
| Enjambre | 4.5 persecución | proximidad fuente alta 18 m | 30 contacto | sí (5 s) | no |

## 6. Ajuste por La Balanza (aplicación de la matriz de SPEC 05)

- **+Cristal** en la decisión previa: −25% Vigías (redondeo abajo, mínimo 1), −1 Torreta; más fugas de vapor y plataformas rápidas.
- **+Hierro**: +25% Vigías (redondeo arriba), +1 Torreta; plataformas lentas y menos vapor.
- Los spawns definidos por nivel marcan el máximo; la Balanza activa/desactiva unidades de la lista, nunca crea spawns nuevos.
