export type PatchChangeCategory = 'NUEVO' | 'BALANCE' | 'VISUAL' | 'MEJORA';

export interface PatchChangeItem {
  category: PatchChangeCategory;
  text: string;
}

export interface PatchNoteEntry {
  version: string;
  date: string;
  title: string;
  summary: string;
  changes: PatchChangeItem[];
}

export const PATCH_NOTES: PatchNoteEntry[] = [
  {
    version: 'v0.9.31',
    date: '31 Dic 2026',
    title: 'Pit lane realista, mecánicos animados y audio de boxes en todo el calendario',
    summary:
      'Rediseñamos por completo el pit lane y las paradas en boxes en los 30 circuitos del juego (offline y online), con trayectoria suave, equipo de mecánicos animados, semáforo de salida, reglas inteligentes de cámara/velocidad y efectos de sonido en tiempo real.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Pit lane mejorado en los 30 circuitos: entrada y salida suavizadas (incluyendo trazados técnicos como Mónaco, Brasil, Japón, Bélgica y Reino Unido), línea y pórtico de limitador a 80 km/h, 10 cajones numerados (01–10) y semáforo de salida elevado rojo → ámbar → verde visible desde el cockpit.',
      },
      {
        category: 'VISUAL',
        text: 'Equipo de mecánicos animado en cada box: gatos delantero y trasero sincronizados con la elevación y caída real del coche, 4 operarios con pistolas neumáticas (vibración y chispas) y 4 portaneumáticos con el compuesto activo. Si hay tuerca atascada, el mecánico afectado insiste más tiempo con chispas reforzadas.',
      },
      {
        category: 'BALANCE',
        text: 'Simulación unificada offline y online (autoritativa en el servidor): paradas base entre 2,0 y 4,0 s según el nivel del equipo, fallos poco frecuentes de tuerca atascada en una rueda concreta y espera real en double-stack cuando ambos compañeros entran juntos.',
      },
      {
        category: 'MEJORA',
        text: 'Cámara cockpit bloqueada a un piloto con botón de cambio rápido P1/P2. En offline, la velocidad pasa automáticamente a 1X al entrar tu piloto vigilado a boxes y recupera la velocidad previa al salir o cambiar de piloto (nunca queda atascada en 1X); si para el otro coche, aparece un aviso discreto con botón para verlo.',
      },
      {
        category: 'NUEVO',
        text: 'Audio procedural de boxes en offline y online: limitador de 80 km/h en el carril, golpe hidráulico de gatos al subir y bajar, 4 ráfagas estéreo de pistola neumática (con reintento en caso de tuerca atascada) y doble pitido de semáforo verde al liberar el coche.',
      },
    ],
  },
  {
    version: 'v0.9.30',
    date: '28 Dic 2026',
    title: 'Acceso directo a clasificación en todas las categorías',
    summary:
      'Corregimos el bloqueo del botón SALIR A CLASIFICACIÓN (3:00) al finalizar P3 en GT, GT2 y Resistencia y eliminamos la ventana emergente previa de selección de piloto.',
    changes: [
      {
        category: 'MEJORA',
        text: 'Solucionado el fallo por el cual el selector de piloto quedaba oculto detrás del informe de P3 impidiendo entrar a qualy sin volver antes a la tablet.',
      },
      {
        category: 'MEJORA',
        text: 'Eliminado el modal previo «¿Con qué piloto quieres salir?»: ahora todas las categorías (Monoplazas, GT/GT2/GT3/GT4 y Resistencia) entran directamente a pista con el coche detenido en boxes.',
      },
      {
        category: 'VISUAL',
        text: 'El selector de piloto en boxes muestra ahora «ELIGE PILOTO» mientras el coche espera en el garaje para elegir titular o preparar relevos directamente en pista.',
      },
    ],
  },
  {
    version: 'v0.9.29',
    date: '28 Dic 2026',
    title: 'Geometría y texturas realistas en los impactos y fricción del prólogo',
    summary:
      'Sustituimos todas las piezas geométricas simples y de aspecto plástico en los accidentes del prólogo por modelos esculpidos y texturas procedurales realistas para la barrera de neumáticos, el guardarraíl, las chispas, los escombros, el humo y el fuego.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Barrera de neumáticos esculpida con centro hueco real (LatheGeometry) y textura procedural de banda de rodadura/caucho desgastado mate con tonos sobrios de seguridad en lugar de cilindros sólidos brillantes.',
      },
      {
        category: 'VISUAL',
        text: 'Guardarraíl Armco metálico de doble onda corrugada (ExtrudeGeometry) con acero galvanizado cepillado, postes en perfil I y marca dinámica de quemadura/transferencia de pintura en el muro justo en la zona de fricción del choque.',
      },
      {
        category: 'VISUAL',
        text: 'Chispas transformadas en estelas afiladas alineadas con la velocidad, humo/polvo/fuego renderizados como nubes suaves orientadas a cámara (sin polígonos facetados) y fragmentos irregulares de fibra de carbono y pintura saliendo despedidos al impactar.',
      },
      {
        category: 'MEJORA',
        text: 'Árboles y arbustos con silueta orgánica suavizada, caseta de comisarios detallada con pilares y baliza, e inclinación permanente de suspensión tras el impacto contra la barrera.',
      },
    ],
  },
  {
    version: 'v0.9.28',
    date: '28 Dic 2026',
    title: 'Garaje 3D nítido sin niebla blanca y nuevo prólogo con cámara externa realista',
    summary:
      'Eliminamos el velado blanco por exceso de bloom e iluminación en el Garaje 3D y rehicimos por completo los 3 accidentes del prólogo (1986, 1994 y 1999) grabados a pie de pista desde una cámara externa en mano con mínimo texto.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Corregida la niebla blanca del Garaje 3D (Historia y Online): elevado el umbral de bloom HDR en interiores y día, sustituida la niebla exponencial por niebla lejana fuera del box, equilibrada la iluminación de estudio y añadido suelo epoxi gris-azulado con micro-ruido mineral para que la laca PBR del coche brille con nitidez.',
      },
      {
        category: 'NUEVO',
        text: 'Reconstrucción total de los 3 accidentes del prólogo (Italia 1986, Alemania 1994 bajo lluvia y 24H 1999 de noche) desde la perspectiva de un trabajador/comisario grabando tras la valla de protección con paneo en mano, sacudida por impacto y zoom posterior.',
      },
      {
        category: 'VISUAL',
        text: 'Los nuevos accidentes aplican todo el motor gráfico actual: ruido procedural y mapas PBR con AO en pista/pianos/terreno, cielo HDRI con nubes raymarched, sombras suaves PCFSoft, faros volumétricos que siguen el giro del coche, GPU instancing (bosques, valla, barrera de neumáticos dispersable, chispas, grava, humo y fuego) y etalonaje con grano de película de archivo.',
      },
      {
        category: 'NUEVO',
        text: 'Audio procedural en el accidente con pasadas Doppler de motor según categoría, chirrido de neumáticos e impacto metálico, acompañado de un visor minimalista de cámara (REC, código de tiempo y botón de saltar) sin párrafos de texto.',
      },
    ],
  },
  {
    version: 'v0.9.27',
    date: '28 Dic 2026',
    title: 'Corrección de tamaño y recortes en interfaz móvil horizontal',
    summary:
      'Optimización completa de altura y proporción en móviles en horizontal para que el Campus 3D, el Cuartel General, el Garaje 3D, los paneles de Online y el aviso de Calendario Desbloqueado quepan enteros sin recortes.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Cabecera principal, barra de estado y dock inferior más compactos en pantallas bajas (móvil horizontal), además de ajuste real de altura con 100dvh para evitar que el navegador recorte los bordes.',
      },
      {
        category: 'VISUAL',
        text: 'Eliminadas alturas mínimas fijas en Campus 3D, Garaje 3D, Sede Online 3D y Garaje Online 3D para que las escenas y botones inferiores se vean completos.',
      },
      {
        category: 'MEJORA',
        text: 'El Cuartel General 3D ahora se divide lado a lado en móvil horizontal (vista 3D a la izquierda y pestañas/mejoras desplazables a la derecha) en lugar de quedar cortado abajo.',
      },
      {
        category: 'MEJORA',
        text: 'Etiquetas del Campus 3D acotadas dentro de los bordes con cámara ligeramente más abierta, panel lateral y dock del Garaje 3D adaptados y tarjeta de «¡Calendario Desbloqueado!» compactada.',
      },
    ],
  },
  {
    version: 'v0.9.26',
    date: '27 Dic 2026',
    title: 'Salto gráfico PBR, cielo con nubes raymarched, faros y etalonaje fílmico',
    summary:
      'Rediseño visual y sonoro integral de los 30 circuitos, los coches, el Cuartel General, el Campus y el Garaje 3D con materiales PBR reales, ruido procedural en pista y motores, sombras suaves, faros volumétricos nocturnos y color grading con grano fino.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Biomas y oclusión ambiental (AO) propios en los 30 circuitos y 12 skins: bosques alpinos, selva, otoño, cerezos, desiertos, cañones rojos, costas y ciudades nocturnas con montañas lejanas y reflejos de cielo HDRI.',
      },
      {
        category: 'VISUAL',
        text: 'Cielo y nubes volumétricas raymarched que reaccionan en tiempo real al clima (soleado, nublado, lluvia) y al ciclo día/atardecer/noche de Resistencia.',
      },
      {
        category: 'VISUAL',
        text: 'Mapeado de texturas PBR escalado por longitud real de pista, mayor detalle de malla, ruido procedural en asfalto/pianos/terreno y vida entorno con GPU instancing (arbustos, cactus, rocas, banderas animadas y partículas atmosféricas).',
      },
      {
        category: 'VISUAL',
        text: 'Pintura PBR de carrocerías con laca transparente ultrabrillante, micro-copos metálicos, sombra de contacto AO bajo cada coche y sombras suaves PCFSoft de alta resolución.',
      },
      {
        category: 'NUEVO',
        text: 'Faros volumétricos direccionales que siguen la orientación del coche durante carreras nocturnas, atardecer de resistencia y lluvia.',
      },
      {
        category: 'NUEVO',
        text: 'Ruido procedural de combustión y admisión personalizado por motor/categoría con petardeos de escape en los cambios de marcha.',
      },
      {
        category: 'VISUAL',
        text: 'Etalonaje de color cinematográfico (color grading) con bloom suave, viñeteado y grano de película animado en carreras, Cuartel General, Campus Online/Historia y Garaje 3D.',
      },
    ],
  },
  {
    version: 'v0.9.25',
    date: '23 Dic 2026',
    title: 'Nuevo circuito: Estados Unidos (primera carrera en ligas iniciales)',
    summary:
      'Añadimos el nuevo trazado técnico de Estados Unidos con silueta especial de 38 curvas y lo colocamos como Ronda 1 del calendario en las categorías iniciales de Monoplazas, GT y Resistencia.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Circuito «Estados Unidos» trazado con curvas suaves de silueta cerrada, pit lane en la recta oeste, 2 zonas DRS, sectores S1–S3 y complejo de horquillas encadenadas en la zona sur.',
      },
      {
        category: 'MEJORA',
        text: 'Colocado como la primera carrera del calendario en Regional F4, Copa Nacional Turismos y Copa Endurance LMP3 para poder probarlo al instante.',
      },
    ],
  },
  {
    version: 'v0.9.24',
    date: '22 Dic 2026',
    title: 'PWA instalable, modo móvil horizontal y guía gratuita (0 €)',
    summary:
      'uRacer Manager ya se puede instalar en Android, iPhone y PC desde el navegador en orientación horizontal fija, con iconos de marca, indicador sin conexión y controles táctiles mejorados.',
    changes: [
      {
        category: 'NUEVO',
        text: 'App Web Progresiva (PWA) completa: manifiesto en horizontal fija, iconos 192/512/maskable/iOS, actualización automática de la interfaz y caché segura que nunca guarda datos de ligas ni API.',
      },
      {
        category: 'NUEVO',
        text: 'Botón «Instalar App» en la cabecera y en Ajustes (con guía paso a paso para iPhone/iPad) y banner discreto cuando se pierde la conexión.',
      },
      {
        category: 'VISUAL',
        text: 'Experiencia móvil horizontal mejorada: áreas seguras para muescas, aviso giratorio opcional si sostienes el móvil en vertical, botones de carrera más grandes para el pulgar y opción para ocultar/mostrar el HUD de estrategia.',
      },
      {
        category: 'NUEVO',
        text: 'Soporte listo para verificación de dominio (assetlinks.json) y guía gratuita para publicar en itch.io o generar un APK descargable gratis con PWABuilder manteniendo Stripe.',
      },
    ],
  },
  {
    version: 'v0.9.23',
    date: '22 Dic 2026',
    title: 'Paradas en boxes sin repostar en GT y tiempo real de combustible',
    summary:
      'Ahora puedes entrar a boxes en GT solo para cambiar neumáticos sin estar obligado a repostar, dando sentido estratégico real a salir con 75 L o 100 L de inicio.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Opción «NO» (0 L) añadida en «Repostaje objetivo en box» tanto en la previa de carrera como en el panel en vivo del coche compartido GT.',
      },
      {
        category: 'BALANCE',
        text: 'Tiempo de repostaje proporcional en GT y Online: entrar sin repostar ahorra segundos valiosos en el box (+0.0 s extra), mientras rellenar añade tiempo real según los litros cargados.',
      },
      {
        category: 'MEJORA',
        text: 'La IA también evita repostar innecesariamente cuando ya lleva combustible suficiente para llegar a la meta.',
      },
    ],
  },
  {
    version: 'v0.9.22',
    date: '20 Dic 2026',
    title: 'Físicas multiclase sin fantasmas, menú a pantalla completa, inglés y arreglos clave',
    summary:
      'Corregimos la cámara de práctica con el segundo piloto y la salida inicial de clasificación, estrenamos el menú principal dividido a pantalla completa e inglés en Ajustes, limpiamos el Modo Online y rehicimos las físicas Hypercar vs GT para que nunca se atraviesen como fantasmas.',
    changes: [
      {
        category: 'BALANCE',
        text: 'Físicas multiclase realistas (Hypercar vs GT): ahora se usa distancia circular real del circuito incluso al doblar coches. Los GT detectan con antelación a los Hypercars, se apartan claramente hacia el borde opuesto y levantan ligeramente, mientras un escudo anti-fantasma impide superposiciones a 1x, 2x y 4x.',
      },
      {
        category: 'MEJORA',
        text: 'Cámara de práctica con el segundo piloto corregida: la vista Satélite sigue correctamente al piloto 2 cuando rueda en solitario en lugar de quedarse detenida en la pista.',
      },
      {
        category: 'NUEVO',
        text: 'Selector de piloto inicial en Clasificación (GT y Resistencia): ahora pregunta qué piloto quieres sacar primero antes de empezar la sesión y permite cambiar de piloto en el box sin lanzar el coche antes de tiempo.',
      },
      {
        category: 'VISUAL',
        text: 'Menú principal rediseñado a pantalla completa dividida (Modo Historia a la izquierda y Modo Online a la derecha), manteniendo «Diseña tu historia» y «Donaciones» flotando limpiamente por encima.',
      },
      {
        category: 'NUEVO',
        text: 'Idioma inglés añadido en Ajustes (Español / English) con traducción instantánea del menú, cabecera, ajustes e indicadores principales.',
      },
      {
        category: 'BALANCE',
        text: 'Modo Online depurado: retiramos la pestaña de Proveedores del coche y limitamos los Puntos de Inteligencia (y mejoras de monoplaza) estrictamente a la liga activa, reseteándolos al salir, cambiar de liga o terminar la temporada (las carreras de comunidad no otorgan Puntos de Inteligencia).',
      },
    ],
  },
  {
    version: 'v0.9.21',
    date: '19 Dic 2026',
    title: 'Diseña tu historia (3,99 €), Donaciones en el menú y ajuste de cámaras',
    summary:
      'Estrenamos el nuevo modo personalizado «Diseña tu historia» desbloqueable vía Stripe por 3,99 €, añadimos un botón discreto de donaciones voluntarias únicamente en el menú principal y retiramos la cámara en primera persona.',
    changes: [
      {
        category: 'NUEVO',
        text: '«Diseña tu historia» (pago único de 3,99 € con Stripe): crea tu propio universo eligiendo nombre de escudería, disciplina, división inicial, presupuesto libre (1M € a 250M €), dificultad exacta de la IA (-8 a +10), reglas económicas, moral y reputación.',
      },
      {
        category: 'NUEVO',
        text: 'Botón discreto de Donaciones en la esquina inferior derecha del menú principal: permite enviar un apoyo voluntario (2 €, 5 €, 10 €, 20 € o importe personalizado entre 1 € y 500 €) mediante Stripe. Nunca se muestra en pista ni dentro de las partidas.',
      },
      {
        category: 'MEJORA',
        text: 'Cámara en primera persona (PILOTO) retirada de Carrera, Clasificación y Prólogo para mantener una experiencia más limpia y consistente a velocidad 4x. Permanecen Satélite, Coche (P1/P2) y el modo Cámara fotográfica.',
      },
    ],
  },
  {
    version: 'v0.9.20',
    date: '19 Dic 2026',
    title: 'Cámara en Primera Persona (Piloto) y Modo Cámara Fotográfica',
    summary:
      'Renovamos las vistas 3D en pista: retiramos la cámara Helicóptero, estrenamos la perspectiva Onboard en primera persona del piloto y convertimos la cámara libre en un modo Cámara fotográfica que pausa la carrera para fotografiar el monoplaza.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Vista PILOTO (Primera Persona): cámara onboard situada en el cockpit mirando sobre el halo, volante y morro, adaptada a Monoplazas, GT y Prototipos de Resistencia con FOV ampliado para mayor sensación de velocidad.',
      },
      {
        category: 'NUEVO',
        text: 'Modo CÁMARA (Fotógrafos): pausa automáticamente la carrera o la clasificación en solitario, encuadra el monoplaza en un ángulo 3/4 bajo y activa un visor DSLR con botón para capturar y descargar fotografías PNG.',
      },
      {
        category: 'MEJORA',
        text: 'Cámara Helicóptero retirada de la barra de vistas en Carrera, Clasificación y Prólogo para dejar un selector más limpio: Satélite, Piloto, Coche y Cámara.',
      },
    ],
  },
  {
    version: 'v0.9.19',
    date: '19 Dic 2026',
    title: 'Campus 3D Interactivo del Modo Historia y Viaje al Este',
    summary:
      'Sustituimos el escritorio plano de tarjetas por una infraestructura completa en 3D con edificios navegables, Plantilla y Mercado unidos, Email y Calendario en el footer, y un buzón/señal al Este con transición de viento y nieve hacia el Cuartel General.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Nuevo Campus 3D interactivo en el Modo Historia con rotación libre, selección directa sobre cada edificio y tu coche de competición real aparcado frente al Garaje 3D con tu decoración actual.',
      },
      {
        category: 'NUEVO',
        text: 'Edificios dedicados: Plantilla y Mercado unidos en el Edificio Central (con pestañas internas), Garaje 3D, Pabellón de Patrocinadores y Cúpula de Entrenamiento.',
      },
      {
        category: 'NUEVO',
        text: 'Buzón y señal «ESTE → Cuartel General» en la salida oriental nevada: al pulsarlo se dispara una transición animada de viento y nieve que carga el Cuartel General 3D (y permite regresar del mismo modo).',
      },
      {
        category: 'MEJORA',
        text: 'Email y Calendario retirados del mapa principal y situados únicamente en la barra inferior (footer) para despejar el campus 3D.',
      },
    ],
  },
  {
    version: 'v0.9.18',
    date: '19 Dic 2026',
    title: 'Rediseño Luminoso del Modo Historia: Transparencia y Colores Vivos',
    summary:
      'Redecoramos por completo la interfaz del Modo Offline / Historia con la estética clara, translúcida y vibrante del Modo Online, conservando el alto contraste oscuro en la telemetría 3D en pista.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Nuevo fondo soleado de circuito y paneles de cristal esmerilado en la selección de categoría, el sistema Tablet OS, el escritorio de apps y el dock inferior del Modo Historia.',
      },
      {
        category: 'VISUAL',
        text: 'Rediseño a colores vivos y tipografía clara en Calendario, Clasificaciones, Taller de Reglajes (Setup), Plantilla, Mercado, Despacho, Patrocinadores, Correo, Entrenamiento, HQ 3D y Árbol de Progresión de Temporada.',
      },
      {
        category: 'MEJORA',
        text: 'El botón de renovación del Despacho muestra ahora siempre el coste real dinámico calculado según el nivel del piloto.',
      },
    ],
  },
  {
    version: 'v0.9.17',
    date: '18 Dic 2026',
    title: 'Clasificación Más Ágil: 3 Minutos en Todas las Categorías',
    summary:
      'Atendiendo al feedback de los jugadores, acortamos la sesión de clasificación de 5 a 3 minutos en Monoplazas, GT & Turismos y Resistencia para un ritmo más directo e intenso.',
    changes: [
      {
        category: 'BALANCE',
        text: 'Duración de la Clasificación reducida de 5:00 a 3:00 en todos los modos de campaña (Open Wheel F3, Continental F2, Mundial F1, GT & Turismos y Prototipos & Resistencia).',
      },
      {
        category: 'MEJORA',
        text: 'Salidas a pista de la IA reescaladas para que toda la parrilla complete sus vueltas rápidas con tráfico dinámico dentro del nuevo límite de 3 minutos.',
      },
    ],
  },
  {
    version: 'v0.9.16',
    date: '18 Dic 2026',
    title: 'Diseñador 3D Unificado, Tienda 6+6 (Pistas y Cascos) y Protección Económica',
    summary:
      'Estrenamos la colección de cascos 3D temáticos y nuevas ambientaciones de circuito en tienda (6 pistas + 6 cascos), unificamos el diseñador 3D de escudería y blindamos la economía del Modo Historia contra bloqueos tras invertir en fiabilidad.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Tienda de Cascos 3D: 6 nuevos cascos cosméticos con geometría propia (Panda, Sapo, Perrito Salchicha, Unicornio, Koala y Luna Llena) visibles tanto en el Garaje 3D como sobre el piloto en carrera.',
      },
      {
        category: 'NUEVO',
        text: 'Nuevas ambientaciones 3D de pista y catálogo curado «6 y 6»: llegan Paraíso Playa Tropical, Abismo Submarino, Base Lunar Ártemis y Caldera Volcánica junto a Galáctica y Neón Nocturno (6 pistas y 6 cascos a la venta, reservando otros trazados para futuras novedades).',
      },
      {
        category: 'MEJORA',
        text: 'Diseñador 3D del coche integrado directamente en la vista de Garaje en ambos modos de juego, junto a estrellas amarillas rellenas en los perfiles de equipo y regla de plantilla mínima en personal de reserva.',
      },
      {
        category: 'BALANCE',
        text: 'Solución anti-bloqueo económico en Modo Historia: rescindir a un piloto devuelve ahora entre un 38% y un 55% de su cláusula de mercado, la renovación escala por nivel (€0.35M–€1.40M) permitiendo crédito temporal hasta -€3.50M, y los equipos sin caja con asiento libre pueden subir un piloto de Cantera gratis (€0.00M).',
      },
    ],
  },
  {
    version: 'v0.9.15',
    date: '17 Dic 2026',
    title: 'Renovación Integral del Modo Online: Subastas de 10 min, Ligas, HQ 3D y Garaje 3D',
    summary:
      'Rediseño luminoso y completo del multijugador Online con nuevo sistema de ligas, mercado por pujas en tiempo real, estadísticas 1–50 para carreras a un solo piloto, Sede HQ 3D y Tienda con confirmación de compra.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Nuevo lobby Online luminoso con el circuito de fondo, paneles translúcidos y modal de confirmación previa antes de abrir la pasarela de pago Stripe.',
      },
      {
        category: 'NUEVO',
        text: 'Ligas y Página del Club: cada mánager compite en 1 liga activa a la vez con banner propio y clasificación de jugadores, gestionando en Garaje 3D a su piloto único (salud dependiente del físico) junto a jefe de equipo, ingeniero y estratega.',
      },
      {
        category: 'NUEVO',
        text: 'Mercado de Subastas en Tiempo Real cada 10 minutos reales para fichar pilotos y personal (niveles 1–50): el traspaso se lo lleva el mánager con la puja más alta al agotarse el reloj.',
      },
      {
        category: 'NUEVO',
        text: 'Sede HQ 3D interactiva (Nv. 1–50) y Entrenamiento: mejoras instantáneas con animación de obra en Inteligencia, Tecnología (DRS/Batería), Entrenamiento y Fiabilidad (chasis, motor y alerones) para impulsar tu coche desde la vista 3D.',
      },
    ],
  },
  {
    version: 'v0.9.14',
    date: '16 Dic 2026',
    title: 'Rediseño Artístico 3D de Circuitos, Zoom Libre y Equilibrio',
    summary:
      'Salto visual en todos los trazados 3D con biomas desérticos, gradas arquitectónicas con público articulado, edificios HQ de cada escudería en pista, prototipo de Resistencia renovado, zoom regulable por el jugador y ajustes clave de gestión.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Entorno 3D renovado en los circuitos: nuevos árboles multicapa en trazados naturales, gradas de 4 niveles con palco VIP, techo en voladizo y focos de estadio, junto a público articulado con rostro y brazos animados en las tribunas.',
      },
      {
        category: 'VISUAL',
        text: 'Biomas desérticos y HQ de los equipos en el paddock: los circuitos calurosos y de desierto eliminan la arboleda para rodearse de arena ondulada, dunas 3D y mesetas rocosas, sumando además edificios HQ individuales de cada escudería junto al paddock y el trazado.',
      },
      {
        category: 'VISUAL',
        text: 'Rediseño integral de los prototipos de Resistencia (LMP3, LMP2 e Hypercar) y sincronización de las cámaras del Prólogo con el nuevo encuadre alto por defecto, ajustable al gusto con rueda del ratón, gesto táctil o selector de zoom.',
      },
      {
        category: 'BALANCE',
        text: 'Módulos de mejora de la HQ ampliados de 5 a 10 niveles, impulso competitivo de la IA en el modo Desafiante y nuevo coste económico al solicitar rondas adicionales de ofertas de patrocinio.',
      },
      {
        category: 'NUEVO',
        text: 'Mercado dinámico de pilotos y técnicos (rota su oferta disponible tras cada fin de semana de Gran Premio), nombre oficial uRacer Racing Team por defecto en todas las categorías del Modo Historia y retirada de carga externa de modelos .glb para garantizar partidas limpias.',
      },
    ],
  },
  {
    version: 'v0.9.13',
    date: '15 Dic 2026',
    title: 'Modo Resistencia (3 Pilotos) y Parrillas Multiclase de 40 Coches',
    summary:
      'Desbloqueo público de Prototipos & Resistencia con carreras cronometradas (1X/2X/4X), regla obligatoria de 3 pilotos, salud mínima del 20% compartida con GT, repostaje discreto y tráfico multiclase Hypercar + GT de 40 coches.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Modo Resistencia abierto: carreras por reloj (10 min LMP3 · 6 citas, 12 min LMP2 · 8 citas y 15 min Hypercar 24H · 10 citas) con selector de velocidad 1X, 2X y 4X en circuitos amplios.',
      },
      {
        category: 'NUEVO',
        text: 'Plantilla de 3 pilotos compartiendo 1 prototipo con cronómetro individual en pista: todos deben salir a pista al menos una vez o el equipo queda descalificado (DSQ).',
      },
      {
        category: 'NUEVO',
        text: 'Parrillas multiclase de 40 coches (20 Hypercars + 20 GT) desde GT3 en GT & Turismos y en Hypercar 24H de Resistencia, con gestión real de tráfico y banderas azules.',
      },
      {
        category: 'BALANCE',
        text: 'Salud mínima del piloto fijada al 20% compartida entre GT y Resistencia (penalización de ritmo bajo el 30% sin accidente) y repostaje discreto en Resistencia (100%, 80%, 60%, 40%, 20% o 0%).',
      },
    ],
  },
  {
    version: 'v0.9.12',
    date: '15 Dic 2026',
    title: 'Cámaras Más Cercanas, Qualy a Boxes y Guardado Persistente en MongoDB',
    summary:
      'Acercamiento de encuadre en las vistas aéreas 3D, regreso a boxes al terminar la clasificación, equilibrio de presupuestos iniciales y persistencia en MongoDB.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Mayor zoom en las cámaras 3D Satélite y Helicóptero para seguir con mayor detalle los monoplazas y duelos rueda a rueda (configurable en RaceTrack3D).',
      },
      {
        category: 'MEJORA',
        text: 'Al agotarse el tiempo de Clasificación, todos los coches en pista regresan automáticamente a sus boxes antes de desplegar la parrilla oficial de salida.',
      },
      {
        category: 'BALANCE',
        text: 'Presupuesto inicial ajustado: Simple 28 M, Desafiante 25 M y Estresante 19 M.',
      },
      {
        category: 'MEJORA',
        text: 'Cuentas, partidas, ligas y datos online se guardan ahora en MongoDB Atlas mediante MONGODB_URI para conservar el progreso entre despliegues.',
      },
    ],
  },
  {
    version: 'v0.9.11',
    date: '14 Dic 2026',
    title: 'Clasificación Renovada (1X/2X/4X) y Stock Oficial de Neumáticos en F2 y F1',
    summary:
      'La sesión de clasificación estrena una interfaz táctica gemela a la de carrera con selector de compuestos y velocidades 1X, 2X y 4X. Además, Continental F2 y el Mundial Open Wheel Élite introducen un límite oficial de juegos de neumáticos por Gran Premio.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Nueva interfaz de Clasificación al estilo carrera: barra inferior con cámaras 3D/2D, meteorología, Pausa/Reanudar y velocidades 1X, 2X y 4X junto a tarjetas individuales con selector de compuestos y salida a boxes.',
      },
      {
        category: 'NUEVO',
        text: 'Stock oficial de neumáticos por fin de semana en Continental F2 (5 Blandos, 6 Medios, 5 Duros, 4 Lluvia) y Mundial F1 (7 Blandos, 6 Medios, 5 Duros, 4 Lluvia) compartido entre Prácticas, Clasificación y Carrera.',
      },
      {
        category: 'MEJORA',
        text: 'Al ascender a Continental F2 o F1 recibirás un correo oficial de Dirección Técnica con la normativa completa y la asignación exacta de neumáticos para todo el Gran Premio.',
      },
      {
        category: 'MEJORA',
        text: 'En Prácticas libres ahora puedes rodar con ambos coches (2 juegos) o enviar a pista solo a P1 o P2 (1 juego) para ahorrar gomas de cara a Clasificación y Carrera.',
      },
    ],
  },
  {
    version: 'v0.9.10',
    date: '14 Dic 2026',
    title: 'Vista Panorámica 3D en Calendario y Carga Limpia',
    summary:
      'La previsualización 3D de cada Gran Premio ahora muestra el trazado al completo con animación aérea, y se han eliminado los carteles de texto al cargar vistas 3D.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Nueva cámara panorámica 3D en el calendario: parte cerca de la recta principal y realiza un suave zoom de alejamiento orbital para mostrar el circuito entero.',
      },
      {
        category: 'MEJORA',
        text: 'Eliminados todos los textos flotantes de carga ("Cargando maqueta 3D", "Cargando clasificación 3D", etc.) para lograr transiciones más limpias.',
      },
    ],
  },
  {
    version: 'v0.9.9',
    date: '14 Dic 2026',
    title: 'Cámaras 3D Proporcionales al Tamaño de Pista',
    summary:
      'Calibración dinámica de la altura, distancia y encuadre de todas las cámaras 3D para adaptarse proporcionalmente a la nueva escala de los circuitos.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Las vistas Satélite, Helicóptero, Seguir Piloto y Cámara Libre ajustan automáticamente su altura, retroceso y horizonte según el largo, radio y anchura real de cada circuito.',
      },
      {
        category: 'MEJORA',
        text: 'El modo Satélite para dos pilotos amplía dinámicamente el encuadre cuando ambos coches ruedan cerca, manteniendo claras las trazadas y duelos 2-3 wide sin recortes de niebla.',
      },
    ],
  },
  {
    version: 'v0.9.8',
    date: '14 Dic 2026',
    title: 'Circuitos Ampliados, Trazadas Reales y Wheel-to-Wheel Auténtico',
    summary:
      'Rediseño profundo de la escala de los circuitos y del motor de físicas en pista para ofrecer duelos reales rueda a rueda, trazadas clásicas y tráfico realista.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Circuitos 2,4× más largos y grandes en 3D con anchura calibrada para 2–3 coches máximo en paralelo (y 2 coches máximo en trazados urbanos estrechos).',
      },
      {
        category: 'MEJORA',
        text: 'Trazada real automática en carrera y clasificación: los coches se abren al exterior en frenada, atacan el vértice interior y salen al piano exterior girando el morro de forma natural.',
      },
      {
        category: 'BALANCE',
        text: 'Adelantamientos basados en huecos reales: solo es posible pasar si se abre un espacio lateral; si el rival defiende y cierra la puerta, el perseguidor queda bloqueado sufriendo atrás en aire sucio y con mayor desgaste de gomas.',
      },
    ],
  },
  {
    version: 'v0.9.7',
    date: '14 Dic 2026',
    title: 'Bloqueo de Salida al Paddock en Clasificación y Carrera',
    summary:
      'Para garantizar una competición justa sin reinicios de sesión, ya no es posible regresar al Paddock una vez comienzan la clasificación o la carrera.',
    changes: [
      {
        category: 'BALANCE',
        text: 'Eliminado el botón PADDOCK durante la clasificación en vivo y en la barra de control de carrera tras apagar el semáforo, evitando reiniciar la sesión ante un mal resultado.',
      },
    ],
  },
  {
    version: 'v0.9.6',
    date: '14 Dic 2026',
    title: 'Nuevo Sonido de Motor en Monoplazas y Open Wheel F3',
    summary:
      'Rediseño completo del sintetizador de audio en pista para eliminar vibraciones agudas molestas y ofrecer un sonido de motor más natural y agradable.',
    changes: [
      {
        category: 'MEJORA',
        text: 'Open Wheel F3 y Monoplazas ahora utilizan síntesis armónica orgánica con cuerpo de escape cálido en lugar de ondas diente de sierra constantes, eliminando el pitido agudo continuo.',
      },
      {
        category: 'MEJORA',
        text: 'Añadida simulación progresiva de marchas (subida en rectas y reducción suave al frenar en curva) para dar ritmo real sin fatiga auditiva.',
      },
    ],
  },
  {
    version: 'v0.9.5',
    date: '14 Dic 2026',
    title: 'Cruce Completo de Meta y Cámara Final Cinematográfica',
    summary:
      'El final de cada Gran Premio ahora respeta la bandera a cuadros para toda la parrilla antes de mostrar los resultados.',
    changes: [
      {
        category: 'MEJORA',
        text: 'Cuando el líder cruza la meta se activa la Bandera a Cuadros y la carrera espera a que todos los pilotos activos completen su paso por meta mientras los que ya terminaron ruedan en vuelta de honor.',
      },
      {
        category: 'VISUAL',
        text: 'Al cruzar el último piloto, el HUD se oculta y la cámara 3D se eleva y aleja suavemente del circuito antes de fundirse hacia la pantalla de clasificación post-carrera.',
      },
    ],
  },
  {
    version: 'v0.9.4',
    date: '14 Dic 2026',
    title: 'Prólogo Flashback, Rebalance del Duro y Ritmo de Carrera',
    summary:
      'Ajustes clave de jugabilidad basados en el feedback de la comunidad para dar más peso a la estrategia en boxes y al progreso por categorías.',
    changes: [
      {
        category: 'NUEVO',
        text: 'Buzón de Notas del Parche añadido junto a tu nombre de usuario en la barra superior para consultar cada actualización.',
      },
      {
        category: 'VISUAL',
        text: 'La carrera del prólogo histórico y la escena del accidente ahora cuentan con cielo naranja de flashback, neblina cálida e iluminación retro.',
      },
      {
        category: 'BALANCE',
        text: 'Neumático Duro (H) rebalanceado: por debajo del 50% entra en zona crítica (CLIFF), perdiendo velocidad punta, tracción en curva y aceleración en recta para exigir parada en boxes.',
      },
      {
        category: 'BALANCE',
        text: 'Controles de simulación unificados a 1X y 3X (eliminando 2X y 4X) para disfrutar mejor de los adelantamientos y decisiones estratégicas.',
      },
      {
        category: 'MEJORA',
        text: 'Carreras de categoría base ajustadas a 11–13 vueltas; al ascender de división escalan exponencialmente tanto las vueltas como el nivel competitivo de la IA.',
      },
    ],
  },
  {
    version: 'v0.9.3',
    date: '12 Dic 2026',
    title: 'Renovación uRacer Manager · Fase Beta',
    summary:
      'Nueva identidad visual en obsidiana y ámbar, limpieza de interfaz y preparación de los modos avanzados.',
    changes: [
      {
        category: 'VISUAL',
        text: 'Nueva paleta Obsidian & Sunset Amber aplicada al menú principal, cabecera del paddock e imágenes oficiales de campaña y multijugador.',
      },
      {
        category: 'MEJORA',
        text: 'Limpieza de la intro y los ajustes del paddock eliminando controles redundantes para una navegación más directa.',
      },
      {
        category: 'NUEVO',
        text: 'Marca de agua Beta visible en pantalla y bloqueo temporal del Modo Online y Resistencia mientras se ultiman sus sistemas.',
      },
    ],
  },
];

export const LATEST_PATCH_VERSION = PATCH_NOTES[0]?.version ?? 'v0.9.4';
