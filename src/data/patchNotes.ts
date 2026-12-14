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
