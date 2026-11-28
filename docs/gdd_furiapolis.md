# FURIÁPOLIS — Documento de Diseño de Juego (GDD)

**Género:** Aventura de Puzles Arquitectónicos, Exploración Vertical y Sigilo Mecánico en 3D  
**Vista:** Tercera Persona (Cámara orbital dinámica con modo Visión Esquemática)  
**Estética:** Expresionismo Alemán (*Metropolis*, 1927) + Art Déco / Racionalismo Monumental Porteño (Buenos Aires)  
**Stack Técnico:** Three.js + React Three Fiber + Rapier Physics + Zustand + Blender (`.glb`)  

---

## 1. Visión General y Concepto (High Concept)

**Furiápolis** es una megaciudad vertical construida sobre la desembocadura de un estuario brumoso. Su arquitectura fusiona la monumentalidad ciclópea, las pasarelas aéreas y las fábricas subterráneas de *Metropolis* con la identidad arquitectónica de **Buenos Aires**: rascacielos escalonados estilo *Art Déco* y racionalista, cúpulas de cobre oxidado en verde cardenillo, galerías abovedadas, túneles de subte de ladrillo y hierro remachado, y gigantescas instalaciones portuarias sobre un río de aguas oscuras.

La ciudad funciona como un único organismo mecánico-eléctrico regido por el **Reloj de Diez Horas**. Tú encarnas a **Juan**, un Afinador neutral del Gremio de Relojeros cuya misión no es destruir la ciudad ni liderar una revuelta armada, sino **restaurar la sincronía armónica** entre el subsuelo obrero y las torres de cristal antes de que una resonancia catastrófica parta la metrópolis en dos.

---

## 2. Mundo y Geografía Vertical de Furiápolis

La ciudad se divide en **cuatro estratos verticales** claramente diferenciados por su iluminación, paleta de colores, materiales y diseño sonoro:

1. **El Estrato Abisal (Cota -60m a -20m — El Subte y las Calderas del Estuario):**
   * *Atmósfera:* Vapor espeso, iluminación naranja volcánico y sombras duras en negro tinta.
   * *Arquitectura:* Túneles abovedados inspirados en las líneas antiguas del subte porteño, muros de ladrillo visto reforzados con vigas de acero remachado, cisternas de agua de río, turbinas hidráulicas gigantes y hornos de fundición.
2. **El Estrato Portuario e Industrial (Cota -20m a +30m — Los Diques y Silos; incluye el Palacio de las Aguas, N4, a +25m):**
   * *Atmósfera:* Niebla húmeda gris-azulada, luces de sodio amarillas, reflectores de búsqueda y lluvia fina.
   * *Arquitectura:* Inspirada en Puerto Madero, Dock Sud y Barracas: silos de grano convertidos en condensadores de energía, grúas pórtico colosales, puentes transbordadores de hierro (estilo Puente Nicolás Avellaneda) y galpones ferroviarios.
3. **El Estrato Cívico y Residencial (Cota +30m a +120m — Las Avenidas y Pasajes):**
   * *Atmósfera:* Contraste marcado entre calles sombrías y fachadas iluminadas por farolas monumentales.
   * *Arquitectura:* Avenidas anchas de escala sobrehumana (inspiradas en Av. de Mayo y Diagonal Norte), edificios con mansardas, cúpulas metálicas verdes, galerías comerciales cubiertas con vitrales geométricos y estaciones de tranvía aéreo.
4. **El Estrato Celeste (Cota +120m a +350m — Las Torres de Cristal y los Jardines Eternos):**
   * *Atmósfera:* Luz dorada y blanca cegadora, cielo tormentoso en el horizonte, viento constante.
   * *Arquitectura:* Rascacielos escalonados, terrazas ajardinadas suspendidas entre torres mediante puentes de acero y cristal, observatorios astronómicos y antenas de transmisión.

---

## 3. Edificaciones Emblemáticas (Hitos Arquitectónicos Jugables)

Cada distrito cuenta con monumentos híbridos que funcionan como niveles o centros neurálgicos:

* **El Coloso Kavanagh-Moloch:** Una mole escalonada de hormigón y acero sin ornamentos superficiales, con forma de proa de barco apuntando al río. En su interior alberga los contrapesos gravitacionales que equilibran todo el distrito sur.
* **La Torre Barolo-Rotwang:** Un rascacielos esotérico de estética gótico-industrial dividido en tres secciones (Infierno subterráneo, Purgatorio de engranajes y Paraíso en la cúpula). Culmina en un faro giratorio de alto voltaje que transmite pulsos de sincronización mental a toda la ciudad.
* **La Usina del Riachuelo (Inspirada en la Usina Pedro de Mendoza / Puerto Nuevo):** Una catedral industrial de ladrillo y torres almenadas donde el agua del río se transforma en vapor de alta presión para mover las dinamos principales.
* **El Palacio de las Aguas Corrientes (El Depósito Central):** Un edificio palaciego recubierto de piezas cerámicas ornamentales por fuera, pero que en su interior esconde un laberinto puramente funcional de tanques de hierro fundido, válvulas gigantes y tuberías de presión.
* **El Obelisco Cronométrico (Plaza de la Convergencia):** Una aguja monumental de piedra blanca y latón situada en el cruce de las grandes avenidas elevadas. Actúa como el eje físico del Reloj de Diez Horas y punto de acceso hacia la Cúpula de Babel.
* **La Confitería del Molino Aéreo:** Una torre con un molino de aspas de bronce y vitrales iluminados en una esquina elevada. Sirve como refugio neutral del Gremio de Afinadores y punto de mejora de herramientas.
* **El Teatro Colón Mecánico:** Un coliseo acústico donde las cajas de resonancia subterráneas amplifican las frecuencias de la ciudad. Sus escenarios giratorios y tramoyas funcionan como un puzle gigante de movimiento vertical.

---

## 4. Personajes y Facciones

### Personajes Principales
1. **Juan (El Afinador — Protagonista):**
   * *Perfil:* Técnico veterano del Gremio de Relojeros. Viste un impermeable pesado de cuero y lana oscura, botas aislantes y un visor óptico monoculares abatible sobre su ojo izquierdo.
   * *Habilidad distintiva:* Maneja el **Diapasón Cronométrico**, una herramienta de precisión acoplada a su antebrazo derecho.
2. **Clara / La Voz de los Túneles (Inspirada en María):**
   * *Perfil:* Ingeniera hidráulica y líder espiritual de los turnos subterráneos. Nunca aparece físicamente en combate; se comunica a través de los tubos acústicos de bronce y radios de mantenimiento.
   * *Rol:* Advierte sobre fugas de vapor, motines inminentes y rutas secretas de los trabajadores.
3. **Oliverio Vance / El Director de la Torre (Inspirado en Joh Fredersen):**
   * *Perfil:* Arquitecto Jefe de la Junta Directiva de Furiápolis. Se proyecta en pantallas monocromáticas gigantes ubicadas en las fachadas de los edificios.
   * *Rol:* Ofrece acceso a ascensores expresos y planos maestros si Juan prioriza el suministro eléctrico de las torres superiores.
4. **El Doctor Varga (Inspirado en Rotwang):**
   * *Perfil:* Ex-arquitecto caído en desgracia que habita en la Torre Barolo-Rotwang. Obsesionado con fusionar la conciencia humana con la maquinaria de la ciudad.
   * *Rol:* Antagonista secundario y creador de los Autómatas Vigía.

### Facciones
* **El Gremio de Afinadores:** Neutrales por juramento; mantienen los relojes y válvulas de transición.
* **Los Turnos del Vapor (Obreros):** Habitan los estratos abisal y portuario. Controlan las calderas, los trenes subterráneos y las compuertas hidráulicas.
* **La Junta de Cristal (Élite):** Habitan los estratos cívico y celeste. Controlan los reflectores, las redes de comunicación y los autómatas de seguridad.

---

## 5. Mecánicas de Juego y Sistemas Profundos

### 5.1. El Diapasón Cronométrico (Herramienta Principal)
El Diapasón cuenta con **3 ranuras de frecuencia** (desbloqueables progresivamente) y 4 modos de operación:
El juego arranca con el ratón desactivado por defecto (opt-in en Ajustes); las teclas canónicas son:
1. **Absorber (`Z` / `LT` mantenido):** Apunta a un nodo mecánico activo (turbina, péndulo, bobina) y captura su frecuencia exacta en Hertz (`Hz`) y su fase de onda.
2. **Inyectar (`C` / `RT` mantenido):** Transfiere la frecuencia almacenada a un receptor (compuerta, puente, plataforma, reflector) para alterar su velocidad o estado.
3. **Invertir Fase (`Q` / `LB`):** Invierte la polaridad de la frecuencia almacenada (por ejemplo, convierte un movimiento de elevación en descenso, o una atracción magnética en repulsión).
4. **Pulso de Resonancia (`R` / `RB` mantenido):** Libera una onda expansiva que paraliza temporalmente a los autómatas cercanos (Vigía, Torreta y Enjambre) y disipa niebla densa, consumiendo un 25% de la **Estabilidad Armónica**.

### 5.2. Visión Esquemática (Modo Expresionista)
Al activar el visor óptico (`V` / clic en `L3`), el renderizado en Three.js cambia mediante un shader personalizado:
* La geometría sólida pasa a un estilo de plano arquitectónico en blanco, negro y líneas de contorno.
* Se revelan cables ocultos bajo el suelo, tuberías de presión dentro de los muros y los **conos de visión** de los Autómatas Vigía.
* Cada frecuencia tiene un código visual y sonoro único:
  * **Baja Frecuencia (`10–25 Hz` — Ámbar):** Movimientos pesados, lentos y de gran fuerza (puentes levadizos, pistones gigantes).
  * **Media Frecuencia (`30–60 Hz` — Cian):** Mecanismos de precisión, ascensores, engranajes de relojería.
  * **Alta Frecuencia (`70–120 Hz` — Carmesí/Violeta):** Bobinas eléctricas, campos de fuerza, reflectores estroboscópicos.

### 5.3. Estabilidad Armónica (Salud y Tensión)
No existe barra de vida numérica. La integridad de Juan se mide por su **Estabilidad Armónica**:
* **Fuentes de daño:** Exposición prolongada a zonas desincronizadas, chorros de vapor a alta presión, descargas eléctricas y haces de detección de los Autómatas.
* **Feedback visual y sonoro (Three.js Post-Processing):** A medida que baja la estabilidad, aumenta la aberración cromática en los bordes de pantalla, las sombras del entorno se alargan de forma antinatural (guiño al cine expresionista — **aplazado**: decisión pendiente en el issue #133) y el latido mecánico del audio se acelera.
* **Recuperación:** Interactuar con **Estaciones de Calibración** (altares de bronce con diapasones maestros) restaura la estabilidad al 100% y guarda el progreso.

### 5.4. La Balanza de Furiápolis (Decisiones y Consecuencias)
Al final de cada distrito (8 veces en total a lo largo de la campaña), Juan debe operar una **Válvula de Distribución Principal** con dos opciones:
* **Desviar hacia las Torres (+1 Cristal):** Reduce la presencia de Autómatas y reflectores en el siguiente nivel, pero sobrecarga la maquinaria inferior (más fugas de vapor, plataformas inestables y puzles de tiempo más exigentes).
* **Desviar hacia el Subsuelo (+1 Hierro):** Estabiliza las plataformas y reduce los peligros ambientales, pero la Junta de Cristal despliega patrullas más densas y autómatas avanzados.

---

## 6. Campaña Completa: 8 Niveles Verticales

La campaña cubre un ciclo completo del Reloj de Diez Horas, ascendiendo desde las profundidades del estuario hasta la cúspide de la metrópolis:

### Nivel 1: Las Bóvedas del Subte Profundo *(Cota -60m)*
* **Ambientación:** Túneles de ladrillo, andenes abandonados, trenes de carga detenidos y vapor filtrándose por las rejillas.
* **Objetivo:** Reactivar la subestación eléctrica subterránea para poner en marcha el funicular de carga hacia el puerto.
* **Mecánica clave:** Tutorial de **Absorción e Inyección básica**. Mover vagones sobre vías giratorias sincronizando motores de tracción.

### Nivel 2: La Usina del Riachuelo *(Cota -30m)*
* **Ambientación:** Salas de calderas monumentales, pasarelas metálicas sobre canales de agua oscura y turbinas hidráulicas de 20 metros de diámetro.
* **Objetivo:** Equilibrar la presión de las cuatro calderas principales antes de que estalle la válvula maestra.
* **Mecánica clave:** **Inversión de Fase**. Alternar el flujo de vapor entre pistones ascendentes y descendentes para escalar la sala central.

### Nivel 3: Los Diques y el Puente Transbordador *(Cota 0m)*
* **Ambientación:** Puerto industrial brumoso, silos gigantes, grúas pórtico y un puente transbordador suspendido sobre el río.
* **Objetivo:** Cruzar el canal principal maniobrando la barquilla del puente transbordador y alineando las grúas de carga.
* **Mecánica clave:** **Sincronización de Plataformas Móviles**. Ralentizar el ciclo de las grúas para saltar entre contenedores suspendidos.

### Nivel 4: El Palacio de las Aguas y los Tanques *(Cota +25m)*
* **Ambientación:** Interior laberíntico de hierro fundido, columnas ornamentales y depósitos de agua a presión que abastecen a toda la ciudad.
* **Objetivo:** Redirigir el suministro hidráulico hacia el distrito cívico sin inundar los niveles inferiores.
* **Mecánica clave:** **Puzles de Presión y Nivel**. Manipular frecuencias de bombeo para subir o bajar el nivel del agua en cámaras selladas.

### Nivel 5: Las Galerías de la Avenida Colosal *(Cota +60m)*
* **Ambientación:** Calles monumentales con fachadas *Art Déco*, cúpulas de cobre verde, pasajes cubiertos por vitrales y reflectores antiaéreos barriendo el cielo.
* **Objetivo:** Infiltrarse en la estación central de comunicaciones cruzando la avenida vigilada.
* **Mecánica clave:** **Sigilo y Manipulación de Sombras**. Usar el Diapasón para girar reflectores monumentales y crear corredores de sombra frente a los Autómatas Vigía.

### Nivel 6: El Teatro Colón Mecánico *(Cota +95m)*
* **Ambientación:** Un auditorio colosal donde los palcos son plataformas móviles y el foso de la orquesta es un mecanismo de engranajes acústicos.
* **Objetivo:** Afinar los tres resonadores del escenario para abrir el paso hacia el puente aéreo del Coloso Kavanagh-Moloch.
* **Mecánica clave:** **Puzles Acústicos y Resonancia en Cadena**. Encadenar frecuencias en un orden específico antes de que el eco se disipe.

### Nivel 7: La Torre Barolo-Rotwang *(Cota +140m a +240m)*
* **Ambientación:** Ascenso vertiginoso por una estructura de escaleras helicoidales, pasarelas de cristal sobre el vacío y bobinas eléctricas gigantes.
* **Objetivo:** Alcanzar el laboratorio de Varga en la cúpula y desconectar el emisor de pulsos que somete a los turnos obreros.
* **Mecánica clave:** **Gravedad Alterada y Alta Frecuencia**. Navegar campos electromagnéticos que invierten (caminar por el techo) o reducen la gravedad al cambiar la frecuencia de las bobinas.

### Nivel 8: La Arena del Corazón — Cúpula de Babel *(Cota +350m)*
* **Ambientación:** La cúspide absoluta de Furiápolis. Una plataforma circular suspendida sobre el mar de nubes y rascacielos iluminados, bajo una tormenta eléctrica.
* **Objetivo:** Enfrentar y estabilizar a **MOLOCH-DEL-PLATA (El Corazón de Furiápolis)**.

---

## 7. Bestiario Mecánico (Obstáculos y Enemigos)

En *Furiápolis* no hay combate armado tradicional; los enemigos son sistemas automatizados que deben ser evadidos, cegados o desincronizados:

1. **Autómata Vigía (Modelo *Maschinenmensch*):**
   * *Comportamiento:* Patrulla rutas fijas proyectando un cono de luz estroboscópica. Si detecta a Juan, emite un chillido metálico que bloquea el Diapasón durante 5 segundos y alerta a unidades cercanas.
   * *Cómo neutralizarlo:* Cortar su línea de visión manipulando sombras/compuertas o aturdirlo con un *Pulso de Resonancia*.
2. **Sabueso de Riel (Dron Ferroviario):**
   * *Comportamiento:* Se desplaza a gran velocidad sobre rieles electrificados en los niveles industriales y portuario.
   * *Cómo neutralizarlo:* Inyectar una frecuencia de `0 Hz` o invertir la fase en el tramo de vía por el que circula para frenarlo o desviarlo.
3. **Torreta Reflectora (Ojo de la Junta):**
   * *Comportamiento:* Fija en muros y cúpulas; barre amplias zonas con haces de luz cálida intensa que drenan rápidamente la Estabilidad Armónica.
   * *Cómo neutralizarlo:* Absorber la frecuencia de su motor de rotación para detenerla en un ángulo seguro.
4. **Enjambre de Chispa (Anomalía Eléctrica):**
   * *Comportamiento:* Esferas de plasma generadas por sobrecargas en bobinas dañadas (Niveles 7 y 8). Persiguen fuentes de alta frecuencia.
   * *Cómo neutralizarlo:* Vaciar las ranuras de alta frecuencia del Diapasón o atraerlas hacia pararrayos de descarga.

---

## 8. Jefe Final: MOLOCH-DEL-PLATA (El Corazón de Furiápolis)

El núcleo central de la ciudad es una colosal esfera armilar de bronce, acero y cristal líquido suspendida en el centro de la Cúpula de Babel, rodeada por **4 anillos concéntricos giratorios** que actúan como pasarelas de combate.

### Fase 1: La Resonancia del Vapor (Anillos Exteriores)
* **Dinámica:** El núcleo gira de forma errática expulsando ondas expansivas de calor a ras de suelo (que deben saltarse) y chorros de vapor desde las válvulas perimetrales.
* **Estrategia:** Juan debe capturar la frecuencia estable (`20 Hz`) de los péndulos perimetrales e inyectarla en los 4 reguladores del primer anillo para frenar su rotación y abrir los puentes hacia el anillo interior.

### Fase 2: La Guardia de Cristal (Anillos Medios)
* **Dinámica:** El núcleo despliega 3 Autómatas Vigía sobre las pasarelas giratorias mientras proyecta haces láser desde su centro. Las plataformas comienzan a inclinarse en ángulos pronunciados. Dos Enjambres de Chispa merodean la arena cazando fuentes de alta frecuencia — incluida la muestra que Juan carga para los reguladores secundarios.
* **Estrategia:** Usar la inclinación de las plataformas como cobertura contra los láseres, cegar a los autómatas manipulando los reflectores de la cúpula (inyectar la frecuencia alta en los dos reflectores: con los dos encendidos, los Vigías quedan ciegos el tiempo suficiente) y canalizar energía de las bobinas laterales hacia los reguladores secundarios.

### Fase 3: El Pulso de Diez Horas (Núcleo Expuesto)
* **Dinámica:** La escena adopta una estética expresionista pura (blanco y negro de alto contraste con destellos rojos y dorados). El núcleo late como un corazón gigante; cada latido invierte temporalmente la gravedad local en la arena.
* **Estrategia:** Aprovechar los intervalos de baja gravedad para alcanzar las plataformas elevadas, **absorber la frecuencia caótica directamente del Corazón**, invertir su fase en una Estación de Calibración central y proyectarla de vuelta para llevar el sistema a **Armonía Cero (`0 Hz` de desfase)**.

---

## 9. Finales Múltiples (Segun la Balanza de Furiápolis)

El desenlace se determina por las 8 decisiones tomadas en las Válvulas de Distribución y la resolución del jefe final:

1. **Final del Mediador (Equilibrio: 4 Cristal / 4 Hierro):**
   * *Desenlace:* El Reloj de Diez Horas se recalibra en un ritmo armónico estable. Los puentes entre los estratos se abren permanentemente; la luz de las torres ilumina los niveles inferiores sin sobrecargar las calderas. Juan entrega el Diapasón al nuevo consejo mixto y observa el amanecer sobre el estuario desde el Obelisco Cronométrico.
2. **Final de la Torre de Cristal (Mayoría Cristal — 5 o más):**
   * *Desenlace:* Las torres superiores brillan con una intensidad cegadora y se elevan aún más sobre las nubes, desconectándose físicamente de los estratos inferiores mediante el corte de los ascensores. Furiápolis se convierte en una utopía flotante silenciosa, mientras el subsuelo queda sumido en una penumbra perpetua de vapor frío.
3. **Final del Subsuelo de Hierro (Mayoría Hierro — 5 o más):**
   * *Desenlace:* La energía se redirige por completo a las fábricas y al puerto. Las torres superiores se apagan una a una como gigantes dormidos; la élite desciende hacia los niveles medios mientras las chimeneas del Riachuelo rugen a máxima potencia, iniciando una nueva era puramente industrial bajo un cielo cubierto de humo.

---

## 10. Directrices Técnicas para Implementación (Three.js + Blender)

Para mantener un rendimiento óptimo de **60 FPS en navegador** y facilitar el desarrollo asistido por agentes de IA:

* **Kit Modular en Blender (`.glb`):** Construir un catálogo base de 20 piezas reutilizables (muros de ladrillo abovedado, columnas Art Déco, cúpulas verdes, barandillas de hierro, engranajes de 3 tamaños, tuberías modulares, farolas, válvulas y el modelo riggeado de Juan y el Autómata Vigía).
* **Instanciación (`InstancedMesh`):** Utilizar instanciación en React Three Fiber para repetir miles de remaches, columnas, vigas y luminarias en los paisajes urbanos de fondo sin penalizar las *draw calls*.
* **Iluminación y Niebla:** Combinar `FogExp2` dinámica por estrato (naranja denso abajo, azul húmedo en el puerto, dorado claro arriba) con luces direccionales con sombras suaves (`PCFSoftShadowMap`) y materiales emisivos para ventanas y bobinas.
* **Audio Procedural (Web Audio API):** Generar sintetizadores de ondas sinusoidales y triangulares en tiempo real que respondan al valor exacto en `Hz` de los objetos cercanos, permitiendo que el jugador pueda resolver puzles tanto de oído como visualmente.