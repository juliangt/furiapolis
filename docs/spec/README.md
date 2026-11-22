# FURIÁPOLIS — Especificación de Desarrollo (SPEC)

> **Fuente de verdad de diseño:** [docs/gdd_furiapolis.md](../gdd_furiapolis.md)
> **Base técnica existente:** scaffold del repo (Three.js r187 + R3F + Rapier + Zustand + pipeline `.glb`/Draco) — ver [README.md](../../README.md)
> **Estado:** v1.0 · **Fecha:** 2026-11-22
> **Regla de oro:** si este spec y el GDD entran en conflicto en diseño, gana el GDD; en técnica, gana este spec y el README del repo.

---

## 1. Propósito

Traducir el GDD a requisitos verificables y decisiones técnicas concretas, de modo que cualquier etapa del [plan de desarrollo](../plan/README.md) pueda ejecutarse sin re-interpretar el diseño. Todo requisito tiene un identificador (`RF-xxx` funcional / `RNF-xxx` técnico) y criterios de aceptación medibles.

## 2. Mapa de documentos

| Doc | Contenido |
| --- | --- |
| [01-requisitos-funcionales.md](01-requisitos-funcionales.md) | Requisitos funcionales por sistema, con prioridad y criterio de aceptación |
| [02-requisitos-tecnicos.md](02-requisitos-tecnicos.md) | Requisitos no funcionales, integración con el scaffold, presupuesto de rendimiento, esquema de guardado |
| [03-sistema-frecuencias-diapason.md](03-sistema-frecuencias-diapason.md) | Diseño detallado del Diapasón Cronométrico: datos, modos, targeting, tunables |
| [04-vision-esquematica.md](04-vision-esquematica.md) | Modo Visión Esquemática: pipeline de render, capas reveladas, colores por banda |
| [05-estabilidad-progreso.md](05-estabilidad-progreso.md) | Estabilidad Armónica, Estaciones de Calibración, guardado, La Balanza y matriz de consecuencias |
| [06-personaje-camara-input.md](06-personaje-camara-input.md) | Controlador de Kael, cámara orbital, mapa de input (teclado + gamepad) |
| [07-enemigos.md](07-enemigos.md) | Bestiario mecánico: FSM, detección, parámetros y colocación por nivel |
| [08-jefe-final.md](08-jefe-final.md) | MOLOCH-DEL-PLATA: arena, 3 fases, Armonía Cero |
| [09-niveles.md](09-niveles.md) | Ficha de los 8 niveles: puzles (IDs `PUZ-xx`), enemigos, checkpoints, válvulas |
| [10-narrativa-finales.md](10-narrativa-finales.md) | Personajes, canales de diálogo, beats por nivel y los 3 finales |
| [11-ui-hud.md](11-ui-hud.md) | HUD, pantallas, feedback y accesibilidad |
| [12-audio-procedural.md](12-audio-procedural.md) | Audio procedural Web Audio: síntesis por Hz, capas por estrato, mezcla |

## 3. Alcance

**Dentro del alcance (v1 de la campaña):**
- Campaña completa de 8 niveles verticales con las 4 mecánicas del Diapasón.
- Visión Esquemática, Estabilidad Armónica, Estaciones de Calibración y guardado.
- Los 4 enemigos del bestiario + jefe final de 3 fases.
- La Balanza de Furiápolis (8 decisiones) y los 3 finales.
- Kit modular de 20 piezas Blender + assets por nivel (ver [docs/blender/README.md](../blender/README.md)).
- Audio procedural con Web Audio API (sin muestras de audio grandes).
- HUD, menús, pausa, ajustes y accesibilidad básica.

**Fuera del alcance (excluido explícitamente):**
- Combate armado, multijugador, modding.
- Localización a otros idiomas (solo español).
- Versión móvil / táctil (gamepad y teclado+ratón solamente).
- Muestras de audio/musicas pregrabadas extensas (solo síntesis + sonidos de apoyo mínimos).
- Editor de niveles in-game; los niveles se componen en código/scene files del repo.

## 4. Glosario

| Término | Definición |
| --- | --- |
| **Banda de frecuencia** | Rango de Hz con código visual/sonoro: **Baja** 10–25 Hz (ámbar), **Media** 30–60 Hz (cian), **Alta** 70–120 Hz (carmesí/violeta) |
| **Muestra de frecuencia** | Par `(Hz, fase)` capturado de un nodo emisor; se guarda en una ranura del Diapasón |
| **Ranura** | Cada una de las 3 posiciones de memoria del Diapasón (`slot 0..2`) |
| **Emisor** | Nodo mecánico que "emite" una frecuencia capturable (turbina, péndulo, bobina) |
| **Receptor** | Mecanismo que acepta una frecuencia inyectada y cambia de estado (compuerta, plataforma, reflector) |
| **Fase invertida** | Muestra con polaridad opuesta: invierte el efecto (subir→bajar, atraer→repeler) |
| **Estabilidad Armónica** | "Salud" sin número visible (0–100 interno); su baja degrada el feedback audiovisual |
| **Visión Esquemática** | Modo de render expresionista (plano arquitectónico B/N) que revela capas ocultas |
| **Balanza de Furiápolis** | Decisión binaria al final de cada nivel: +1 Cristal (Torres) o +1 Hierro (Subsuelo) |
| **Armonía Cero** | Estado objetivo del jefe: desfase 0 Hz entre el Corazón y la ciudad |
| **Kit modular** | Catálogo de ~20 piezas Blender reutilizables para componer niveles |
| **Estrato** | Banda vertical de la ciudad (Abisal, Portuario, Cívico, Celeste) con propia atmósfera/paleta |
| **Estación de Calibración** | Punto de control: restaura Estabilidad al 100% y guarda progreso |
| **Pulso de Resonancia** | Onda expansiva del Diapasón: paraliza autómatas 5 s, disipa niebla 8 s, cuesta 25 de Estabilidad |

## 5. Convención de requisitos

- **ID:** `RF-xxx` (funcional, agrupado por centenas según sistema) y `RNF-xxx` (no funcional).
- **Prioridad:** `P0` = imprescindible para la campaña completa; `P1` = necesario para calidad de release; `P2` = deseable / post-release.
- **Criterio de aceptación (AC):** condición verificable por un tercero, sin ambigüedad. Una etapa del plan solo se cierra cuando todos sus AC pasan.
- Los valores numéricos de gameplay viven como **tunables en `core/config`** (nunca hardcodeados); este spec fija el valor inicial y su rango aceptable.
