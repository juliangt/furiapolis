# FURIÁPOLIS — Especificación de Desarrollo (SPEC)

> **Fuente de verdad de diseño:** [docs/gdd_furiapolis.md](../gdd_furiapolis.md)
> **Base técnica:** [README.md](../../README.md) (arquitectura y convenciones) y el código en `main`
> **Estado:** v1.2 · **Fecha:** 2026-11-27 · **Alineada con el código en `main` (regenerado en el issue #145, tras el cierre de E01–E20)**
> **Regla de oro:** si este spec y el GDD entran en conflicto en diseño, gana el GDD; en técnica, gana este spec y el README del repo.
> **Regla de sincronía:** lo que dice «implementado» describe el código de `main` en la fecha de arriba. Si el código y este spec divergen, el PR que los separa corrige el spec en el mismo cambio o abre un issue que lo haga.

---

## 1. Propósito

Traducir el GDD a requisitos verificables y decisiones técnicas concretas, de modo que cualquier etapa del [plan de desarrollo](../plan/README.md) pueda ejecutarse sin re-interpretar el diseño. Todo requisito tiene un identificador (`RF-xxx` funcional / `RNF-xxx` técnico) y criterios de aceptación medibles.

## 2. Mapa de documentos

| Doc | Contenido | Implementación |
| --- | --- | --- |
| [01-requisitos-funcionales.md](01-requisitos-funcionales.md) | Requisitos funcionales por sistema, con prioridad, criterio de aceptación y **estado** | matriz de trazabilidad regenerada (#145) |
| [02-requisitos-tecnicos.md](02-requisitos-tecnicos.md) | Requisitos no funcionales, módulos, eventos, entidades, guardado y pipeline reales | módulos completos (E01–E20) |
| [03-sistema-frecuencias-diapason.md](03-sistema-frecuencias-diapason.md) | Diapasón Cronométrico: datos, operaciones, puntería, reglas especiales | hecho |
| [04-vision-esquematica.md](04-vision-esquematica.md) | Visión Esquemática: pipeline de render, capas reveladas, colores por banda | hecho (#124, #128) |
| [05-estabilidad-progreso.md](05-estabilidad-progreso.md) | Estabilidad Armónica, Estaciones, guardado, reglas de muerte, La Balanza | hecho (sombras alargadas aplazadas, #133) |
| [06-personaje-camara-input.md](06-personaje-camara-input.md) | Controlador de Juan, animación, cámara orbital, mapa de input | hecho (E07d + mocap #58) |
| [07-enemigos.md](07-enemigos.md) | Bestiario mecánico: FSM, detección, parámetros y colocación por nivel | hecho (E09–E15, #130) |
| [08-jefe-final.md](08-jefe-final.md) | MOLOCH-DEL-PLATA: arena, 3 fases, Armonía Cero | hecho (E16, #112, #129) |
| [09-niveles.md](09-niveles.md) | Ficha de los 8 niveles: puzles (IDs `PUZ-xx`), enemigos, checkpoints, válvulas y reglas de construcción | los 8 niveles jugables completos |
| [10-narrativa-finales.md](10-narrativa-finales.md) | Personajes (producción e integración), canales de diálogo, beats por nivel y los 3 finales | hecho (beats #125; finales E17) |
| [11-ui-hud.md](11-ui-hud.md) | HUD, pantallas, feedback, accesibilidad y capa de textos | hecho (E19, #119) |
| [12-audio-procedural.md](12-audio-procedural.md) | Audio procedural Web Audio: síntesis por Hz, capas por estrato, mezcla | hecho (E18 + música #172) |
| [13-fisica-plataformas-peligros.md](13-fisica-plataformas-peligros.md) | Física, colisión del kit, transportadores, contrato del receptor, peligros, reloj de juego | hecho |

## 3. Alcance

**Dentro del alcance (v1 de la campaña):**
- Campaña completa de 8 niveles verticales con las 4 operaciones del Diapasón.
- Visión Esquemática, Estabilidad Armónica, Estaciones de Calibración y guardado.
- Los 4 enemigos del bestiario + jefe final de 3 fases.
- La Balanza de Furiápolis (8 decisiones) y los 3 finales.
- Kit modular de 20 piezas Blender + assets por nivel (ver [docs/blender/README.md](../blender/README.md)).
- Audio procedural con Web Audio API (sin muestras de audio grandes).
- HUD, menús, pausa, ajustes y accesibilidad básica.
- **Personajes jugables:** Juan riggeado con su set de animaciones y el Diapasón montado en el antebrazo ([SPEC 06 §1.3](06-personaje-camara-input.md)).

**Fuera de alcance (excluido explícitamente):**
- Combate armado, multijugador, modding.
- Traducción a otros idiomas. El juego está **solo en español**, pero todo texto de jugador pasa por un catálogo de claves ([SPEC 11 §6](11-ui-hud.md)): nunca se escribe directamente en un componente.
- Versión móvil / táctil (gamepad y teclado+ratón solamente).
- Muestras de audio o voces pregrabadas (solo síntesis; los personajes «hablan» por subtítulos).
- Cuerpos físicos dinámicos con significado de juego ([SPEC 13 §1](13-fisica-plataformas-peligros.md)).
- Editor de niveles *in-game*; los niveles se componen con archivos de datos del repo.
- Nivel jugable de la Confitería del Molino Aéreo (es un interludio, [SPEC 09](09-niveles.md)).

## 4. Glosario

| Término | Definición |
| --- | --- |
| **Banda de frecuencia** | Rango de Hz con código visual/sonoro: **Baja** 10–25 Hz (ámbar), **Media** 30–60 Hz (cian), **Alta** 70–120 Hz (carmesí/violeta) |
| **Muestra** | Terceta `(Hz, fase, banda)` capturada de un emisor; se guarda en una ranura del Diapasón |
| **Ranura** | Cada una de las 3 posiciones de memoria del Diapasón (`slot 0..2`) |
| **Emisor** | Nodo mecánico que emite una frecuencia capturable (turbina, péndulo, bobina) |
| **Receptor** | Mecanismo que acepta una muestra inyectada y cambia de estado (compuerta, plataforma, reflector) |
| **Mecanismo** | Componente de escena que responde a un receptor: anima, transporta o dispara, y devuelve el receptor a reposo |
| **Fase invertida** | Muestra con polaridad opuesta: invierte el efecto (subir→bajar, atraer→repeler) |
| **Estabilidad Armónica** | «Salud» sin número visible (0–100 interno); su baja degrada el feedback audiovisual |
| **Visión Esquemática** | Modo de render expresionista (plano arquitectónico B/N) que revela capas ocultas |
| **Balanza de Furiápolis** | Decisión binaria al final de cada nivel: +1 Cristal (Torres) o +1 Hierro (Subsuelo) |
| **Armonía Cero** | Estado objetivo del jefe: desfase 0 Hz entre el Corazón y la ciudad |
| **Kit modular** | Catálogo de 20 piezas Blender reutilizables para componer niveles |
| **Proxy de colisión** | Forma simple (caja, cilindro) declarada junto a una pieza de kit; los `.glb` no aportan colisión |
| **Estrato** | Banda vertical de la ciudad: `abisal`, `portuario`, `civico`, `celeste`, con propia atmósfera y paleta |
| **Estación de Calibración** | Punto de control: restaura la Estabilidad al 100 % y guarda el progreso |
| **Pulso de Resonancia** | Onda expansiva del Diapasón: paraliza autómatas 5 s, disipa niebla 8 s, cuesta 25 de Estabilidad |
| **Latch** | Paso de puzle que queda fijado y ya no retrocede al morir; se guarda en `puzzlesSolved` |
| **Sub-flag** | Latch de paso intermedio con espacio de nombres (`PUZ-01-D.powered`) dentro de `puzzlesSolved` |
| **Transportador** (*carrier*) | Plataforma de cuerpo cinemático que mueve al jugador mediante el contrato de arrastre |
| **Arrastre** (*carry*) | Delta por frame que un transportador entrega al controlador para llevar al jugador |
| **Disparador** (*trigger volume*) | Caja que detecta la entrada del centro de la cápsula: muerte, daño o evento |
| **Reloj de juego** | Único delta del que bebe toda simulación; vale 0 en pausa |

## 5. Convención de requisitos

- **ID:** `RF-xxx` (funcional, agrupado por centenas según sistema) y `RNF-xxx` (no funcional).
- **Prioridad:** `P0` = imprescindible para la campaña completa; `P1` = necesario para calidad de release; `P2` = deseable / post-release.
- **Criterio de aceptación (AC):** condición verificable por un tercero, sin ambigüedad. Una etapa del plan solo se cierra cuando todos sus AC pasan.
- **Estado:** `hecho` (el código en `main` cumple el criterio), `parcial` (parte del criterio existe; la nota dice qué falta) o `pendiente` (sin implementar; entre paréntesis, la etapa que lo entrega).
- Los valores numéricos de gameplay viven como **tunables en `core/config`** (nunca hardcodeados); este spec fija el valor inicial y su rango aceptable.

## 6. Decisiones de la v1.1

Cada entrada es vinculante hasta que una etapa la revise; el motivo está en el diagnóstico del PR que introduce esta versión.

| # | Decisión | Requisito |
| --- | --- | --- |
| D-01 | La caída de Juan la integra el controlador con 20 m/s²; la gravedad del mundo (−9.81) no interviene en el juego. Sin cuerpos dinámicos en v1 | RF-130 |
| D-02 | Los `.glb` no aportan colisión. Cada pieza de kit declara un proxy simple como metadato del registry | RF-131 |
| D-03 | La puntería exige línea de visión y el alcance (12 m) se mide desde Juan, no desde la cámara | RF-057 |
| D-04 | Cámara: **ratón libre con *pointer lock*** (validado en E07b: los puzles se resuelven con pointer lock y respaldo de arrastre). `Esc` libera el puntero y pausa | RF-005, RF-105 |
| D-05 | Gamepad: Correr pasa a `B` (mantener). `RT` queda solo para Inyectar | RF-006 |
| D-06 | El Diapasón no tiene selección de modo: cada operación tiene su botón. El «modo» es una etiqueta informativa | SPEC 03 §3 |
| D-07 | Inyectar no consume la muestra. Nueva acción «descartar muestra» para vaciar la ranura activa | RF-058 |
| D-08 | `0 Hz` se absorbe de un **emisor nulificador** (activo, emite 0 Hz, blanco). Los receptores estándar lo rechazan; solo los que declaran `acceptsZeroHz` lo aceptan (N3 y N4) | RF-017 |
| D-09 | Al morir, los latches de puzle se conservan y las ranuras vuelven al contenido del checkpoint | RF-037, RF-138 |
| D-10 | Invertir Fase se presenta en N1 (PUZ-01-B) como introducción suave; N2 sigue siendo su puzle-escuela | RF-082 |
| D-11 | La mejora de ranura se entrega en el interludio de fin de nivel (N2 y N5); la Confitería no es un nivel jugable | RF-088 |
| D-12 | Sin voces grabadas: los personajes hablan por subtítulos sobre un murmullo sintético | RF-090 |
| D-13 | Todo texto de jugador vive en un catálogo de claves; los hints usan glifos de acción, no nombres de tecla | RF-109 |
| D-14 | Los mecanismos de puzle viven en la escena como composición; las reglas (validaciones, latches, cadena, balanza) viven en `core` | SPEC 02 §6 |
| D-15 | El plan conserva E01–E20 y añade etapas intermedias con sufijo (E07b, E07c…); no se renumera | plan |
| D-16 | Ids canónicos de estrato: `abisal`, `portuario`, `civico`, `celeste` | SPEC 12 §3 |
| D-17 | **Validada en E09 (prototipo `?scene=stealth` + sala final).** El Vigía detecta con cono + línea de visión + Juan iluminado por algún foco de la zona. El cono del Vigía es su campo de visión, no una luz | RF-060 |
