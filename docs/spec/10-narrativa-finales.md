# SPEC 10 — Narrativa, personajes y finales

> Estado: v1.0 · Fuente: [GDD §1, §4, §9](../gdd_furiapolis.md) · Cubre RF-090…RF-093. El texto final de líneas se escribe en producción; este doc fija estructura, tono y contenido obligatorio.

---

## 1. Personajes (fichas de dirección)

| Personaje | Rol | Canal | Voz/tono |
| --- | --- | --- | --- |
| **Kael** (El Afinador) | Protagonista jugable | — (sin líneas habladas en v1; narración pasiva) | Pragmatismo de artesano |
| **Clara / La Voz de los Túneles** | Guía y conciencia obrera; nunca aparece físicamente | Tubos acústicos de bronce + radio de mantenimiento | Cálida, directa, con urgencia de quien conoce las máquinas por su respiración |
| **Aurelio Vance / El Director de la Torre** | Antagonista ambiguo; ofrece orden y accesos | Pantallas monocromáticas gigantes en fachadas | Frio burocrático elevado a liturgia; habla en cifras y promesas |
| **El Doctor Varga** | Antagonista secundario (N7) | Presencial en su laboratorio + altavoces | Obsesivo, grandilocuente, con arrependimiento filtrado |
| **MOLOCH-DEL-PLATA** | El Corazón; no habla: **resuena** | Latidos + interferencia en tubos | Sin texto (salvo 3 líneas de "resonancia" en F3, opcionales) |

## 2. Canales de diálogo (normativos)

1. **Tubos acústicos** (prop `prop.voice-tube`): audio + subtítulo; punto 3D físico en la escena. Clara solo suena por aquí (o radio en zonas sin tubos).
2. **Pantallas de Vance** (prop `prop.vance-screen`): texto monocromo grande sobre pantalla + voz sintética grave; reutilizan la misma pantalla en varias fachadas.
3. **Notas del Gremio** (opcional P2): papeles coleccionables con lore de Afinadores.

Reglas: todo diálogo tiene subtítulo (RF-093); ningún beat bloquea el control > duración de la línea; las líneas se disparan por zona/trigger con cooldown para no repetirse.

## 3. Beats por nivel (contenido obligatorio mínimo)

| Nivel | Beat obligatorio | Mensaje funcional |
| --- | --- | --- |
| N1 | Clara contacta a Kael por tubo del andén; le explica absorber/inyectar | Tutorial diegético |
| N1 | Vance aparece en pantalla al activar la subestación: "La ciudad agradece el orden" | Presenta antagonista y tema |
| N2 | Clara advierte de la presión de calderas ("la Usina respira mal") | Da urgencia al timer de válvula maestra |
| N3 | Los Turnos del Vapor reconocen a Kael como "uno de los que no corta la luz" | Facciones: afinador neutral |
| N4 | Vance ofrece ascensores expresos si Kael prioriza las torres (siembra la Balanza) | Refuerza decisión |
| N5 | La Junta despliega reflectores: Vance "protege la belleza" | La vigilancia se vuelve explícita |
| N6 | Clara: "el Teatro era del pueblo; ahora afina a su dueño" | Peso simbólico del Teatro |
| N7 | Varga confronta a Kael: "¿Acaso no oyes la disonancia, Afinador?" | Motivación del villano; desconexión del emisor |
| N8 | Vance último ofrecimiento antes de la arena; Clara da el visto bueno del Gremio | Cierre de arcos antes del jefe |
| N8 | Secuencia de final según Balanza (SPEC 05 §4.3) | 3 escenas finales + rótulo |

## 4. Los 3 finales (contenido de escena)

1. **Mediador (4/4):** el Reloj recalibra; los puentes entre estratos se abren; luz de las torres ilumina el subsuelo sin sobrecargar calderas; Kael entrega el Diapasón al consejo mixto; amanecer sobre el estuario desde el Obelisco. Composición: Obelisco + horizonte iluminándose + cúpulas verdes.
2. **Torre de Cristal (≥5 Cristal):** torres brillan y se elevan; los ascensores se cortan; utopía flotante silenciosa; subsuelo en penumbra de vapor frío. Composición: contrapicado de torres despegándose del humo; abajo, farolas de sodio agonizando.
3. **Subsuelo de Hierro (≥5 Hierro):** energía a fábricas y puerto; torres se apagan como gigantes dormidos; la élite desciende; chimeneas del Riachuelo a máxima potencia bajo cielo de humo. Composición: silueta de la Usina rugiendo; ventanas de torres apagándose una a una.

Cada final: 60–90 s, cine de escena con cámara scripted (el scaffold ya tiene modos cinemáticos), rótulo del final + resumen de la Balanza + créditos.

## 5. Tono y estilo de textos

- Español rioplatense neutro, sin modismos excesivos; léxico técnico-mecánico (presión, desfase, resonancia, cota, turno).
- Vance: oraciones largas, promedios y cifras. Clara: oraciones cortas, imperativos protectores. Varga: preguntas retóricas y metalurgia del alma.
- UI diegética: los textos de la Balanza usan lenguaje de válvulas y turnos, no de menú de juego.

## 6. Implementación

- Datos de diálogo en `core/config/story.config.ts` (id, canal, nivel, trigger, líneas, subtítulos); disparo por bus de eventos (`level:enter`, `puzzle:solved`, `balance:chosen`).
- Sin cinemáticas con modelos hablando en v1 (coste de animación facial); los personajes "hablan" por sus canales, que ya son diegéticos.
