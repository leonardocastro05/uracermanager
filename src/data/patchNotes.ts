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
