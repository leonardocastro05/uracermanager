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
