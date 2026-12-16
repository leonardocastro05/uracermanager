import {
  CarPartState,
  DifficultyConfig,
  DisciplineId,
  HQModuleState,
  InboxMessage,
  MarketDriver,
  MarketStaff,
  SponsorContract,
  StaffRole,
  TyreCompoundId,
} from '../types';

export const ASSETS = {
  loadingBg: '/assets/aistudio/WhatsApp_Image_2026-12-12_at_21.55.28_da6b74e5.jpeg',
  storyCardBg: '/assets/aistudio/WhatsApp_Image_2026-12-12_at_21.55.28_da6b74e5.jpeg',
  onlineCardBg: '/assets/aistudio/WhatsApp_Image_2026-12-12_at_21.55.40_29d22168.jpeg',
  carBlueprint: '/src/assets/images/f1_car_schematic_1796639520780.jpg',
  driverMarcus: '/src/assets/images/driver_marcus_vance_1796639520757.jpg',
  driverElara: '/src/assets/images/driver_elara_kostas_1796639521519.jpg',
  managerAvatar: '/src/assets/images/avatar_manager_1796639521657.jpg',
};

export interface DisciplineTierMeta {
  name: string;
  badge: string;
  lapMultiplier: number;
  prizeMultiplier: number;
}

export const DISCIPLINES_CONFIG: Record<
  DisciplineId,
  {
    id: DisciplineId;
    title: string;
    subtitle: string;
    image: string;
    description: string;
    highlightNote: string;
    tiers: DisciplineTierMeta[];
  }
> = {
  monoplazas: {
    id: 'monoplazas',
    title: 'MONOPLAZAS',
    subtitle: 'OPEN WHEEL F3 · F2 · MUNDIAL ÉLITE',
    image: ASSETS.carBlueprint,
    description:
      'Asciende desde la categoría junior de monoplazas hasta la élite mundial con gestión de batería ERS y trabajo duro.',
    highlightNote: 'Categoría base clásica: carreras de 11–13 vueltas que escalan exponencialmente al ascender. Obligatorio ganar para ascender',
    tiers: [
      { name: 'Open Wheel F3 Nacional', badge: 'TIER 1 · BASE', lapMultiplier: 1.0, prizeMultiplier: 0.9 },
      { name: 'Continental F2 Series', badge: 'TIER 2 · INTERMEDIA', lapMultiplier: 1.42, prizeMultiplier: 1.25 },
      { name: 'Mundial Open Wheel Élite', badge: 'TIER 3 · ÉLITE', lapMultiplier: 2.05, prizeMultiplier: 1.75 },
    ],
  },
  gt: {
    id: 'gt',
    title: 'GT & TURISMOS',
    subtitle: 'TURISMOS · GT4 · GT3 · GT2',
    image: ASSETS.loadingBg,
    description:
      'Competiciones de carrocería cerrada con 1 coche compartido por 2 pilotos con salud limitada y junto a Hypercars desde GT3.',
    highlightNote: 'Progresión por 4 divisiones: Turismos -> GT4 -> GT3 ( 40 coches) -> GT2 Pro.',
    tiers: [
      { name: 'Copa Nacional Turismos', badge: 'TIER 1 · BASE', lapMultiplier: 1.0, prizeMultiplier: 0.88 },
      { name: 'Campeonato GT4 Europeo', badge: 'TIER 2 · GT4', lapMultiplier: 1.38, prizeMultiplier: 1.15 },
      { name: 'GT3 World Challenge', badge: 'TIER 3 · GT3 MULTICLASE', lapMultiplier: 1.92, prizeMultiplier: 1.45 },
      { name: 'Super GT2 Championship', badge: 'TIER 4 · ÉLITE GT MULTICLASE', lapMultiplier: 2.65, prizeMultiplier: 1.8 },
    ],
  },
  resistencia: {
    id: 'resistencia',
    title: 'PROTOTIPOS & RESISTENCIA',
    subtitle: 'LMP3 · LMP2 · HYPERCAR 24H',
    image: ASSETS.onlineCardBg,
    description:
      'Carreras por tiempo (10–15 min) con 3 pilotos compartiendo un mismo vehículo. Repostajes activado y paradas obligatorias.',
    highlightNote: 'Calendarios de 6, 8 y 10 circuitos amplios. En Hypercar 24H: parrilla de 40 coches (HYP + GT).',
    tiers: [
      { name: 'Copa Endurance LMP3', badge: 'TIER 1 · 6 CITAS · 10 MIN', lapMultiplier: 1.18, prizeMultiplier: 1.1 },
      { name: 'World Endurance LMP2', badge: 'TIER 2 · 8 CITAS · 12 MIN', lapMultiplier: 1.68, prizeMultiplier: 1.55 },
      { name: 'Hypercar 24H World Series', badge: 'TIER 3 · 10 CITAS · 15 MIN', lapMultiplier: 2.42, prizeMultiplier: 2.15 },
    ],
  },
};

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'simple',
    name: 'SIMPLE',
    tagline: 'Enfoque accesible y finanzas relajadas',
    xpMultiplier: 0.7,
    baseXpPerRace: 16,
    startBudgetM: 28.0,
    moralDecayRisk: 'Baja caída de moral y paciencia',
    pressPressure: 'Negociaciones permisivas y prensa indulgente',
    sponsorBonus: 'Patrocinios generosos desde el inicio',
    features: [
      'Mayor liquidez inicial y primas asequibles por posición',
      'Desgaste moderado de piezas mecánicas tras cada GP',
      'Negociaciones de contrato favorables con pilotos y técnicos',
      'Multiplicador global de XP de cuenta: 0.70x',
    ],
  },
  {
    id: 'desafiante',
    name: 'DESAFIANTE',
    tagline: 'Estándar equilibrado y realista',
    xpMultiplier: 1.0,
    baseXpPerRace: 22,
    startBudgetM: 20.5,
    moralDecayRisk: 'Caída moderada si fallas objetivos',
    pressPressure: 'Prensa crítica y negociaciones realistas',
    sponsorBonus: 'Contratos equilibrados según reputación',
    features: [
      'Experiencia auténtica de gestión sin ayudas artificiales',
      'Piezas de coche sufren desgaste real: invierte en Fiabilidad',
      'Estrellas de otras categorías exigen sueldo, rol y bonos altos',
      'Multiplicador global de XP de cuenta: 1.00x',
    ],
  },
  {
    id: 'estresante',
    name: 'ESTRESANTE',
    tagline: 'Presión extrema de élite y control de Fama',
    xpMultiplier: 1.4,
    baseXpPerRace: 30,
    startBudgetM: 19.0,
    moralDecayRisk: 'Desplome severo ante abandonos o malos puestos',
    pressPressure: 'Negociación implacable y sistema de Fama activo',
    sponsorBonus: 'Primas duras con penalizaciones si fracasas',
    features: [
      'Activa el indicador de FAMA además de Moral y Reputación',
      'Desgaste mecánico severo y alto riesgo de avería si apuras piezas',
      'Negociaciones muy exigentes en despacho (2 oportunidades)',
      'Máxima recompensa de XP global: 1.40x',
    ],
  },
];

export const INITIAL_HQ_MODULES: HQModuleState[] = [
  {
    id: 'engine',
    buildingId: 'engine',
    name: 'Unidad de Potencia',
    level: 1,
    maxLevel: 10,
    unlocked: true,
    description: 'V6 híbrido y gestión de combustión.',
    bonusText: '+2.0% potencia máxima y aceleración en salida por nivel',
    upgradeCostM: 2.6,
  },
  {
    id: 'battery',
    buildingId: 'technology',
    name: 'Batería ERS',
    level: 1,
    maxLevel: 10,
    unlocked: true,
    description: 'Celdas de alta densidad MGU-K y recuperación de frenada independientes del DRS.',
    bonusText: '+9% capacidad y recarga de batería eléctrica por nivel',
    upgradeCostM: 1.9,
  },
  {
    id: 'drs',
    buildingId: 'technology',
    name: 'Actuador DRS',
    level: 1,
    maxLevel: 10,
    unlocked: true,
    description: 'Mecanismo hidráulico de baja latencia e impulsos en recta por separado de la batería.',
    bonusText: '+1.8% punta en zona DRS y menor resistencia al aire por nivel',
    upgradeCostM: 1.8,
  },
  {
    id: 'front_wing',
    buildingId: 'wings',
    name: 'Alerón Delantero',
    level: 1,
    maxLevel: 10,
    unlocked: true,
    description: 'Planos frontales e incidencia de giro en curvas lentas y medias.',
    bonusText: '+2.0% mordida delantera y estabilidad en frenada por nivel',
    upgradeCostM: 1.85,
  },
  {
    id: 'rear_wing',
    buildingId: 'wings',
    name: 'Alerón Trasero',
    level: 1,
    maxLevel: 10,
    unlocked: true,
    description: 'Plano principal trasero, difusor superior y eficiencia de carga en curva rápida.',
    bonusText: '+2.0% tracción trasera y paso por curva rápida por nivel',
    upgradeCostM: 1.9,
  },
  {
    id: 'reliability',
    buildingId: 'reliability',
    name: 'Zona de Fiabilidad y Control de Piezas',
    level: 1,
    maxLevel: 10,
    unlocked: true,
    description:
      'Laboratorio de fatiga de materiales. Reduce el desgaste de todas tus piezas en carrera para no tener que sustituirlas tan a menudo.',
    bonusText: '-7% desgaste de piezas por carrera y -12% probabilidad de avería por nivel',
    upgradeCostM: 2.3,
  },
  {
    id: 'tyres',
    buildingId: 'tyres',
    name: 'Edificio de Neumáticos',
    level: 0,
    maxLevel: 10,
    unlocked: false,
    description:
      'Planta exclusiva de marca comercial propia. Requiere completar 1 temporada entera y alcanzar Nivel 10 de cuenta.',
    bonusText: 'Genera ingresos comerciales por carrera y reduce la degradación de goma',
    upgradeCostM: 4.2,
  },
];

export const INITIAL_CAR_PARTS: CarPartState[] = [
  {
    id: 'engine',
    name: 'Bloque Motor V6',
    health: 100,
    replaceCostM: 2.4,
    performanceImpact: 'Afecta potencia y riesgo de rotura en recta',
  },
  {
    id: 'battery',
    name: 'Celdas Batería ERS',
    health: 100,
    replaceCostM: 1.5,
    performanceImpact: 'Afecta descarga eléctrica y recuperación en frenada',
  },
  {
    id: 'drs',
    name: 'Sistema Actuador DRS',
    health: 100,
    replaceCostM: 1.1,
    performanceImpact: 'Afecta velocidad con ala abierta y consistencia de cierre',
  },
  {
    id: 'front_wing',
    name: 'Alerón Delantero',
    health: 100,
    replaceCostM: 1.3,
    performanceImpact: 'Afecta precisión en entrada de curva y desgaste frontal',
  },
  {
    id: 'rear_wing',
    name: 'Alerón Trasero',
    health: 100,
    replaceCostM: 1.4,
    performanceImpact: 'Afecta carga trasera, tracción y salida de horquillas',
  },
  {
    id: 'chassis',
    name: 'Chasis y Suspensión',
    health: 100,
    replaceCostM: 1.9,
    performanceImpact: 'Afecta paso por pianos, estabilidad y vida de gomas',
  },
];

export const MARKET_DRIVERS: MarketDriver[] = [
  // FORMATIVO (6) - categoría inicial más baja
  {
    id: 'd-for-1',
    name: 'Lucas Valero',
    nationality: 'ESP',
    age: 18,
    stars: 1.5,
    tier: 'formativo',
    level: 58,
    potential: 78,
    marketPriceM: 0.6,
    salaryPerRaceM: 0.12,
    attack: 57,
    defense: 55,
    press: 60,
    pace: 59,
    patience: 90,
    specialty: 'Joven promesa con amplio margen de evolución',
  },
  {
    id: 'd-for-2',
    name: 'Emma Lindstrom',
    nationality: 'FIN',
    age: 19,
    stars: 2.0,
    tier: 'formativo',
    level: 61,
    potential: 81,
    marketPriceM: 0.75,
    salaryPerRaceM: 0.14,
    attack: 59,
    defense: 62,
    press: 58,
    pace: 62,
    patience: 87,
    specialty: 'Regularidad limpia en tráfico',
  },
  {
    id: 'd-for-3',
    name: 'Noah Pellegrini',
    nationality: 'ITA',
    age: 17,
    stars: 2.0,
    tier: 'formativo',
    level: 60,
    potential: 86,
    marketPriceM: 0.9,
    salaryPerRaceM: 0.15,
    attack: 63,
    defense: 56,
    press: 62,
    pace: 61,
    patience: 84,
    specialty: 'Gran potencial en clasificación',
  },
  {
    id: 'd-for-4',
    name: 'Tomás Ferreira',
    nationality: 'POR',
    age: 20,
    stars: 1.5,
    tier: 'formativo',
    level: 57,
    potential: 73,
    marketPriceM: 0.5,
    salaryPerRaceM: 0.1,
    attack: 58,
    defense: 59,
    press: 61,
    pace: 56,
    patience: 92,
    specialty: 'Económico y constante sin errores',
  },
  {
    id: 'd-for-5',
    name: 'Mina Park',
    nationality: 'KOR',
    age: 19,
    stars: 2.0,
    tier: 'formativo',
    level: 62,
    potential: 84,
    marketPriceM: 0.95,
    salaryPerRaceM: 0.16,
    attack: 64,
    defense: 60,
    press: 65,
    pace: 63,
    patience: 85,
    specialty: 'Frenadas valientes al interior',
  },
  {
    id: 'd-for-6',
    name: 'Hugo Vasseur',
    nationality: 'BEL',
    age: 21,
    stars: 2.0,
    tier: 'formativo',
    level: 63,
    potential: 76,
    marketPriceM: 0.85,
    salaryPerRaceM: 0.16,
    attack: 62,
    defense: 64,
    press: 63,
    pace: 63,
    patience: 88,
    specialty: 'Cuidado mecánico de caja y motor',
  },

  // NOVATO (6)
  {
    id: 'd-nov-1',
    name: 'Mateo Herrera',
    nationality: 'ESP',
    age: 20,
    stars: 2.5,
    tier: 'novato',
    level: 67,
    potential: 84,
    marketPriceM: 1.4,
    salaryPerRaceM: 0.25,
    attack: 68,
    defense: 64,
    press: 66,
    pace: 68,
    patience: 82,
    specialty: 'Salidas agresivas y primer sector rápido',
  },
  {
    id: 'd-nov-2',
    name: 'Chloe Moreau',
    nationality: 'FRA',
    age: 21,
    stars: 3.0,
    tier: 'novato',
    level: 71,
    potential: 86,
    marketPriceM: 1.9,
    salaryPerRaceM: 0.32,
    attack: 70,
    defense: 71,
    press: 73,
    pace: 72,
    patience: 80,
    specialty: 'Consistencia en tandas largas',
  },
  {
    id: 'd-nov-3',
    name: 'Liam O’Connor',
    nationality: 'IRL',
    age: 22,
    stars: 2.5,
    tier: 'novato',
    level: 65,
    potential: 79,
    marketPriceM: 1.15,
    salaryPerRaceM: 0.2,
    attack: 65,
    defense: 64,
    press: 69,
    pace: 65,
    patience: 88,
    specialty: 'Ahorro de combustible y gomas',
  },
  {
    id: 'd-nov-4',
    name: 'Kaito Takahashi',
    nationality: 'JPN',
    age: 19,
    stars: 3.5,
    tier: 'novato',
    level: 73,
    potential: 91,
    marketPriceM: 2.4,
    salaryPerRaceM: 0.4,
    attack: 75,
    defense: 69,
    press: 64,
    pace: 74,
    patience: 76,
    specialty: 'Frenada tardía y talento generacional',
  },
  {
    id: 'd-nov-5',
    name: 'Sofia Lindqvist',
    nationality: 'SWE',
    age: 22,
    stars: 2.5,
    tier: 'novato',
    level: 68,
    potential: 82,
    marketPriceM: 1.5,
    salaryPerRaceM: 0.28,
    attack: 66,
    defense: 71,
    press: 70,
    pace: 67,
    patience: 84,
    specialty: 'Especialista en asfalto mojado',
  },
  {
    id: 'd-nov-6',
    name: 'Bruno Conti',
    nationality: 'ITA',
    age: 21,
    stars: 3.0,
    tier: 'novato',
    level: 70,
    potential: 83,
    marketPriceM: 2.0,
    salaryPerRaceM: 0.34,
    attack: 72,
    defense: 66,
    press: 75,
    pace: 70,
    patience: 78,
    specialty: 'Vuelta rápida en clasificación',
  },

  // PRO (6)
  {
    id: 'd-pro-1',
    name: 'Elara Kostas',
    nationality: 'GRC',
    age: 24,
    stars: 4.0,
    tier: 'pro',
    level: 82,
    potential: 90,
    marketPriceM: 4.2,
    salaryPerRaceM: 0.72,
    attack: 81,
    defense: 81,
    press: 84,
    pace: 83,
    patience: 68,
    specialty: 'Cuidado extremo de neumáticos',
  },
  {
    id: 'd-pro-2',
    name: 'Marcus Vance',
    nationality: 'GBR',
    age: 26,
    stars: 4.5,
    tier: 'pro',
    level: 86,
    potential: 91,
    marketPriceM: 5.8,
    salaryPerRaceM: 0.95,
    attack: 88,
    defense: 82,
    press: 77,
    pace: 87,
    patience: 60,
    specialty: 'Ritmo demoledor a una vuelta',
  },
  {
    id: 'd-pro-3',
    name: 'Henrik Solberg',
    nationality: 'NOR',
    age: 27,
    stars: 3.5,
    tier: 'pro',
    level: 79,
    potential: 84,
    marketPriceM: 3.5,
    salaryPerRaceM: 0.62,
    attack: 78,
    defense: 83,
    press: 79,
    pace: 79,
    patience: 72,
    specialty: 'Defensa sólida rueda con rueda',
  },
  {
    id: 'd-pro-4',
    name: 'Gabriel Silva',
    nationality: 'BRA',
    age: 25,
    stars: 4.0,
    tier: 'pro',
    level: 81,
    potential: 88,
    marketPriceM: 4.6,
    salaryPerRaceM: 0.78,
    attack: 84,
    defense: 77,
    press: 86,
    pace: 82,
    patience: 64,
    specialty: 'Adelantamientos exteriores',
  },
  {
    id: 'd-pro-5',
    name: 'Nadia Al-Mansoor',
    nationality: 'ARE',
    age: 23,
    stars: 3.5,
    tier: 'pro',
    level: 80,
    potential: 89,
    marketPriceM: 3.9,
    salaryPerRaceM: 0.65,
    attack: 79,
    defense: 79,
    press: 88,
    pace: 80,
    patience: 70,
    specialty: 'Feedback técnico de setup',
  },
  {
    id: 'd-pro-6',
    name: 'Tobias Becker',
    nationality: 'GER',
    age: 28,
    stars: 4.0,
    tier: 'pro',
    level: 81,
    potential: 84,
    marketPriceM: 4.4,
    salaryPerRaceM: 0.75,
    attack: 80,
    defense: 85,
    press: 74,
    pace: 81,
    patience: 66,
    specialty: 'Relanzamientos tras Safety Car',
  },

  // ÉLITE (6)
  {
    id: 'd-eli-1',
    name: 'Lorenzo Bellini',
    nationality: 'ITA',
    age: 27,
    stars: 5.0,
    tier: 'elite',
    level: 95,
    potential: 98,
    marketPriceM: 14.5,
    salaryPerRaceM: 2.4,
    attack: 96,
    defense: 92,
    press: 90,
    pace: 97,
    patience: 42,
    specialty: 'Dominio absoluto en clasificación y carrera',
  },
  {
    id: 'd-eli-2',
    name: 'Aiden Sterling',
    nationality: 'GBR',
    age: 29,
    stars: 5.0,
    tier: 'elite',
    level: 94,
    potential: 96,
    marketPriceM: 13.8,
    salaryPerRaceM: 2.2,
    attack: 94,
    defense: 95,
    press: 94,
    pace: 95,
    patience: 45,
    specialty: 'Maestro en urbanos y lluvia intensa',
  },
  {
    id: 'd-eli-3',
    name: 'Viktor Novak',
    nationality: 'CZE',
    age: 25,
    stars: 4.5,
    tier: 'elite',
    level: 91,
    potential: 96,
    marketPriceM: 11.2,
    salaryPerRaceM: 1.85,
    attack: 93,
    defense: 88,
    press: 81,
    pace: 94,
    patience: 48,
    specialty: 'Vueltas rápidas con goma degradada',
  },
  {
    id: 'd-eli-4',
    name: 'Sora Watanabe',
    nationality: 'JPN',
    age: 26,
    stars: 4.5,
    tier: 'elite',
    level: 90,
    potential: 94,
    marketPriceM: 10.6,
    salaryPerRaceM: 1.7,
    attack: 90,
    defense: 91,
    press: 89,
    pace: 92,
    patience: 50,
    specialty: 'Precisión milimétrica en chicanes',
  },
  {
    id: 'd-eli-5',
    name: 'Bastien Laurent',
    nationality: 'FRA',
    age: 30,
    stars: 4.5,
    tier: 'elite',
    level: 90,
    potential: 92,
    marketPriceM: 9.8,
    salaryPerRaceM: 1.6,
    attack: 89,
    defense: 93,
    press: 92,
    pace: 90,
    patience: 52,
    specialty: 'Gestión táctica bajo máxima presión',
  },
  {
    id: 'd-eli-6',
    name: 'Carlos Mendoza',
    nationality: 'MEX',
    age: 28,
    stars: 4.5,
    tier: 'elite',
    level: 91,
    potential: 93,
    marketPriceM: 10.4,
    salaryPerRaceM: 1.75,
    attack: 91,
    defense: 94,
    press: 88,
    pace: 91,
    patience: 49,
    specialty: 'Conservación milagrosa de neumáticos',
  },
];

export const MARKET_STAFF: MarketStaff[] = [
  // Ingenieros de Carrera (predicción de lluvia y radio)
  {
    id: 'st-re-0',
    name: 'Diego Morales',
    role: 'race_engineer',
    roleLabel: 'Ingeniero de Carrera',
    age: 25,
    stars: 1.5,
    rating: 58,
    salaryPerRaceM: 0.1,
    signingFeeM: 0.3,
    specialty: '1.5★ · Radar básico: avisa de la lluvia casi cuando ya cae en pista.',
  },
  {
    id: 'st-re-3',
    name: 'Tomás Reyes',
    role: 'race_engineer',
    roleLabel: 'Ingeniero de Carrera',
    age: 29,
    stars: 2.5,
    rating: 69,
    salaryPerRaceM: 0.16,
    signingFeeM: 0.55,
    specialty: '2.5★ · Anticipación media (1 vuelta antes) para cambio a intermedios.',
  },
  {
    id: 'st-re-1',
    name: 'Elena Navarro',
    role: 'race_engineer',
    roleLabel: 'Ingeniero de Carrera',
    age: 34,
    stars: 3.5,
    rating: 78,
    salaryPerRaceM: 0.25,
    signingFeeM: 0.9,
    specialty: '3.5★ · Radar fiable: avisa de lluvia con 2 vueltas de margen.',
  },
  {
    id: 'st-re-2',
    name: 'Marco Bellucci',
    role: 'race_engineer',
    roleLabel: 'Ingeniero de Carrera',
    age: 41,
    stars: 4.5,
    rating: 89,
    salaryPerRaceM: 0.45,
    signingFeeM: 1.8,
    specialty: '4.5★ · Radar de precisión: anticipa lluvia con 3–4 vueltas de antelación.',
  },
  {
    id: 'st-re-5',
    name: 'Claire Dubois',
    role: 'race_engineer',
    roleLabel: 'Ingeniero de Carrera',
    age: 38,
    stars: 5.0,
    rating: 96,
    salaryPerRaceM: 0.65,
    signingFeeM: 2.8,
    specialty: '5.0★ · Élite meteorológica: predice frentes de lluvia con 5 vueltas de ventaja.',
  },

  // Ingenieros Técnicos (duración de piezas y rendimiento del monoplaza)
  {
    id: 'st-te-0',
    name: 'Pau Ferrer',
    role: 'tech_engineer',
    roleLabel: 'Ingeniero Técnico',
    age: 27,
    stars: 1.5,
    rating: 59,
    salaryPerRaceM: 0.11,
    signingFeeM: 0.35,
    specialty: '1.5★ · Mantenimiento básico sin ahorro extra de vida de piezas.',
  },
  {
    id: 'st-te-3',
    name: 'Kenji Sato',
    role: 'tech_engineer',
    roleLabel: 'Ingeniero Técnico',
    age: 31,
    stars: 3.0,
    rating: 73,
    salaryPerRaceM: 0.2,
    signingFeeM: 0.7,
    specialty: '3.0★ · Reduce -10% el desgaste de piezas y mejora la respuesta del ERS.',
  },
  {
    id: 'st-te-2',
    name: 'Hannah Lindholm',
    role: 'tech_engineer',
    roleLabel: 'Ingeniero Técnico',
    age: 36,
    stars: 3.5,
    rating: 80,
    salaryPerRaceM: 0.3,
    signingFeeM: 1.1,
    specialty: '3.5★ · Reduce -16% desgaste de piezas y añade ritmo estable en curva.',
  },
  {
    id: 'st-te-1',
    name: 'Dr. Julian Thorne',
    role: 'tech_engineer',
    roleLabel: 'Ingeniero Técnico',
    age: 46,
    stars: 4.5,
    rating: 90,
    salaryPerRaceM: 0.5,
    signingFeeM: 2.1,
    specialty: '4.5★ · Reduce -24% desgaste mecánico y gran ganancia aerodinámica en pista.',
  },
  {
    id: 'st-te-5',
    name: 'Adrian Mercer',
    role: 'tech_engineer',
    roleLabel: 'Ingeniero Técnico',
    age: 50,
    stars: 5.0,
    rating: 97,
    salaryPerRaceM: 0.72,
    signingFeeM: 3.1,
    specialty: '5.0★ · Genio de fábrica: -30% fatiga de piezas y máximo rendimiento del coche.',
  },

  // Estrategas (velocidad de paradas en boxes)
  {
    id: 'st-st-0',
    name: 'Rafa Gómez',
    role: 'strategist',
    roleLabel: 'Estratega',
    age: 26,
    stars: 1.5,
    rating: 57,
    salaryPerRaceM: 0.1,
    signingFeeM: 0.3,
    specialty: '1.5★ · Pit stops lentos (~4.4s) y margen ajustado en tráfico.',
  },
  {
    id: 'st-st-2',
    name: 'Jean Dupont',
    role: 'strategist',
    roleLabel: 'Estratega',
    age: 30,
    stars: 3.0,
    rating: 75,
    salaryPerRaceM: 0.22,
    signingFeeM: 0.75,
    specialty: '3.0★ · Paradas sólidas (~3.2s) y cálculo limpio de desgaste.',
  },
  {
    id: 'st-st-3',
    name: 'Arjun Patel',
    role: 'strategist',
    roleLabel: 'Estratega',
    age: 39,
    stars: 4.0,
    rating: 85,
    salaryPerRaceM: 0.38,
    signingFeeM: 1.35,
    specialty: '4.0★ · Pit crew rápido (~2.6s) y ventanas agresivas de undercut.',
  },
  {
    id: 'st-st-1',
    name: 'Sienna Rossi',
    role: 'strategist',
    roleLabel: 'Estratega',
    age: 35,
    stars: 4.5,
    rating: 92,
    salaryPerRaceM: 0.48,
    signingFeeM: 1.9,
    specialty: '4.5★ · Paradas relámpago (~2.2s) y reacción inmediata al Safety Car.',
  },
  {
    id: 'st-st-5',
    name: 'Klara Lindqvist',
    role: 'strategist',
    roleLabel: 'Estratega',
    age: 42,
    stars: 5.0,
    rating: 97,
    salaryPerRaceM: 0.68,
    signingFeeM: 2.9,
    specialty: '5.0★ · Récord en pit lane (~1.95s) y estrategia maestra de carrera.',
  },
];

export const RIVAL_TEAMS_DATA: {
  team: string;
  primary: string;
  secondary: string;
  accent: string;
  drivers: { id: string; name: string; short: string; num: string; skill: number }[];
}[] = [
  {
    team: 'Scuderia Rossa',
    primary: '#e00600',
    secondary: '#171720',
    accent: '#ffdd50',
    drivers: [
      { id: 'ai-rossa-1', name: 'L. Knecht', short: 'Knecht', num: '16', skill: 91 },
      { id: 'ai-rossa-2', name: 'M. Sava', short: 'Sava', num: '55', skill: 87 },
    ],
  },
  {
    team: 'Velox Racing',
    primary: '#2563eb',
    secondary: '#0f172a',
    accent: '#f43f5e',
    drivers: [
      { id: 'ai-velox-1', name: 'T. Bergqvist', short: 'Bergqvist', num: '1', skill: 93 },
      { id: 'ai-velox-2', name: 'R. Franco', short: 'Franco', num: '11', skill: 85 },
    ],
  },
  {
    team: 'Papaya Aero',
    primary: '#ff8700',
    secondary: '#12121d',
    accent: '#00f7ff',
    drivers: [
      { id: 'ai-papaya-1', name: 'E. Wood', short: 'Wood', num: '4', skill: 89 },
      { id: 'ai-papaya-2', name: 'A. Patel', short: 'Patel', num: '81', skill: 86 },
    ],
  },
  {
    team: 'Silver Arrow GP',
    primary: '#94a3b8',
    secondary: '#0f172a',
    accent: '#00f7ff',
    drivers: [
      { id: 'ai-silver-1', name: 'D. Carroll', short: 'Carroll', num: '63', skill: 88 },
      { id: 'ai-silver-2', name: 'J. Stanley', short: 'Stanley', num: '44', skill: 84 },
    ],
  },
  {
    team: 'Emerald Works',
    primary: '#10b981',
    secondary: '#0f172a',
    accent: '#fde047',
    drivers: [
      { id: 'ai-emerald-1', name: 'C. López', short: 'López', num: '14', skill: 83 },
      { id: 'ai-emerald-2', name: 'H. Dietz', short: 'Dietz', num: '18', skill: 78 },
    ],
  },
  {
    team: 'Azure Alpine',
    primary: '#ec4899',
    secondary: '#1e293b',
    accent: '#38bdf8',
    drivers: [
      { id: 'ai-azure-1', name: 'N. Asplund', short: 'Asplund', num: '10', skill: 80 },
      { id: 'ai-azure-2', name: 'P. Maes', short: 'Maes', num: '31', skill: 76 },
    ],
  },
  {
    team: 'Cobalt Williams',
    primary: '#0284c7',
    secondary: '#090d16',
    accent: '#facc15',
    drivers: [
      { id: 'ai-cobalt-1', name: 'G. Silva', short: 'Silva', num: '23', skill: 77 },
      { id: 'ai-cobalt-2', name: 'K. Baba', short: 'Baba', num: '2', skill: 73 },
    ],
  },
  {
    team: 'Toro Blanco',
    primary: '#e2e8f0',
    secondary: '#1e293b',
    accent: '#ef4444',
    drivers: [
      { id: 'ai-toro-1', name: 'F. Souza', short: 'Souza', num: '22', skill: 75 },
      { id: 'ai-toro-2', name: 'L. Fleming', short: 'Fleming', num: '3', skill: 71 },
    ],
  },
  {
    team: 'Nordic Haas',
    primary: '#475569',
    secondary: '#dc2626',
    accent: '#f8fafc',
    drivers: [
      { id: 'ai-nordic-1', name: 'O. Dean', short: 'Dean', num: '27', skill: 72 },
      { id: 'ai-nordic-2', name: 'V. Winter', short: 'Winter', num: '20', skill: 69 },
    ],
  },
];

// Décima escudería rival para completar parrillas multiclase de 20 coches en la categoría del jugador (1 + 19 IA)
export const EXTRA_CLASS_RIVAL_TEAM: {
  team: string;
  primary: string;
  secondary: string;
  accent: string;
  drivers: { id: string; name: string; short: string; num: string; skill: number }[];
} = {
  team: 'Iberia Motorsport',
  primary: '#f97316',
  secondary: '#18181b',
  accent: '#fde047',
  drivers: [
    { id: 'ai-iberia-1', name: 'A. Soler', short: 'Soler', num: '37', skill: 74 },
  ],
};

// 20 Prototipos Hypercar para carreras multiclase cuando el jugador compite en GT3 / GT2
export const MULTICLASS_HYP_TEAMS: {
  team: string;
  primary: string;
  secondary: string;
  accent: string;
  drivers: { id: string; name: string; short: string; num: string; skill: number }[];
}[] = [
  {
    team: 'Toyota Gazoo Proto',
    primary: '#dc2626',
    secondary: '#111827',
    accent: '#f8fafc',
    drivers: [
      { id: 'mc-hyp-1', name: 'K. Nakajima', short: 'Nakajima', num: '7', skill: 92 },
      { id: 'mc-hyp-2', name: 'B. Hartley', short: 'Hartley', num: '8', skill: 90 },
    ],
  },
  {
    team: 'Maranelo AF Corse',
    primary: '#b91c1c',
    secondary: '#1c1917',
    accent: '#facc15',
    drivers: [
      { id: 'mc-hyp-3', name: 'A. Pier Guidi', short: 'Pier Guidi', num: '51', skill: 91 },
      { id: 'mc-hyp-4', name: 'A. Fuoco', short: 'Fuoco', num: '50', skill: 89 },
    ],
  },
  {
    team: 'Stuttgart Penske',
    primary: '#f1f5f9',
    secondary: '#991b1b',
    accent: '#111827',
    drivers: [
      { id: 'mc-hyp-5', name: 'K. Estre', short: 'Estre', num: '5', skill: 90 },
      { id: 'mc-hyp-6', name: 'L. Vanthoor', short: 'Vanthoor', num: '6', skill: 88 },
    ],
  },
  {
    team: 'Detroit V-Series',
    primary: '#eab308',
    secondary: '#0f172a',
    accent: '#38bdf8',
    drivers: [
      { id: 'mc-hyp-7', name: 'E. Bamber', short: 'Bamber', num: '2', skill: 87 },
      { id: 'mc-hyp-8', name: 'S. Bourdais', short: 'Bourdais', num: '3', skill: 86 },
    ],
  },
  {
    team: 'Alpine Endurance',
    primary: '#2563eb',
    secondary: '#0f172a',
    accent: '#f43f5e',
    drivers: [
      { id: 'mc-hyp-9', name: 'C. Milesi', short: 'Milesi', num: '35', skill: 85 },
      { id: 'mc-hyp-10', name: 'M. Schumacher', short: 'Schumacher', num: '36', skill: 84 },
    ],
  },
  {
    team: 'Munich M Hybrid',
    primary: '#1d4ed8',
    secondary: '#f8fafc',
    accent: '#ef4444',
    drivers: [
      { id: 'mc-hyp-11', name: 'D. Vanthoor', short: 'D. Vanthoor', num: '15', skill: 85 },
      { id: 'mc-hyp-12', name: 'R. Rast', short: 'Rast', num: '20', skill: 84 },
    ],
  },
  {
    team: 'Lion TotalEnergies',
    primary: '#475569',
    secondary: '#1e293b',
    accent: '#a3e635',
    drivers: [
      { id: 'mc-hyp-13', name: 'J. Vergne', short: 'Vergne', num: '93', skill: 83 },
      { id: 'mc-hyp-14', name: 'M. Jensen', short: 'Jensen', num: '94', skill: 82 },
    ],
  },
  {
    team: 'Silverstone Valkyrie',
    primary: '#059669',
    secondary: '#064e3b',
    accent: '#d9f99d',
    drivers: [
      { id: 'mc-hyp-15', name: 'H. Tincknell', short: 'Tincknell', num: '007', skill: 82 },
      { id: 'mc-hyp-16', name: 'M. Sorensen', short: 'Sorensen', num: '009', skill: 80 },
    ],
  },
  {
    team: 'Sant Agata Iron',
    primary: '#65a30d',
    secondary: '#111827',
    accent: '#facc15',
    drivers: [
      { id: 'mc-hyp-17', name: 'M. Bortolotti', short: 'Bortolotti', num: '63', skill: 81 },
      { id: 'mc-hyp-18', name: 'E. Mortara', short: 'Mortara', num: '19', skill: 79 },
    ],
  },
  {
    team: 'Jota Hertz Gold',
    primary: '#d97706',
    secondary: '#18181b',
    accent: '#fef08a',
    drivers: [
      { id: 'mc-hyp-19', name: 'W. Stevens', short: 'Stevens', num: '12', skill: 83 },
      { id: 'mc-hyp-20', name: 'N. Nato', short: 'Nato', num: '38', skill: 80 },
    ],
  },
];

// 20 coches GT3 para carreras multiclase cuando el jugador compite en Hypercar 24H
export const MULTICLASS_GT_TEAMS: {
  team: string;
  primary: string;
  secondary: string;
  accent: string;
  drivers: { id: string; name: string; short: string; num: string; skill: number }[];
}[] = [
  {
    team: 'Manthey PureRxcing',
    primary: '#eab308',
    secondary: '#18181b',
    accent: '#22c55e',
    drivers: [
      { id: 'mc-gt-1', name: 'K. Bachler', short: 'Bachler', num: '92', skill: 88 },
      { id: 'mc-gt-2', name: 'R. Lietz', short: 'Lietz', num: '91', skill: 87 },
    ],
  },
  {
    team: 'WRT M4 GT3',
    primary: '#2563eb',
    secondary: '#0f172a',
    accent: '#38bdf8',
    drivers: [
      { id: 'mc-gt-3', name: 'V. Rossi', short: 'Rossi', num: '46', skill: 86 },
      { id: 'mc-gt-4', name: 'A. Farfus', short: 'Farfus', num: '31', skill: 87 },
    ],
  },
  {
    team: 'Vista GT Red',
    primary: '#dc2626',
    secondary: '#1e293b',
    accent: '#facc15',
    drivers: [
      { id: 'mc-gt-5', name: 'D. Rigon', short: 'Rigon', num: '54', skill: 86 },
      { id: 'mc-gt-6', name: 'A. Rovera', short: 'Rovera', num: '55', skill: 85 },
    ],
  },
  {
    team: 'Iron Dames Pink',
    primary: '#ec4899',
    secondary: '#1e1b4b',
    accent: '#f8fafc',
    drivers: [
      { id: 'mc-gt-7', name: 'S. Bovy', short: 'Bovy', num: '85', skill: 84 },
      { id: 'mc-gt-8', name: 'M. Gatting', short: 'Gatting', num: '83', skill: 83 },
    ],
  },
  {
    team: 'United Orange GT',
    primary: '#f97316',
    secondary: '#0f172a',
    accent: '#00f7ff',
    drivers: [
      { id: 'mc-gt-9', name: 'N. Pino', short: 'Pino', num: '95', skill: 84 },
      { id: 'mc-gt-10', name: 'G. Saucy', short: 'Saucy', num: '59', skill: 83 },
    ],
  },
  {
    team: 'Heart of Racing',
    primary: '#0284c7',
    secondary: '#111827',
    accent: '#22d3ee',
    drivers: [
      { id: 'mc-gt-11', name: 'D. Mancinelli', short: 'Mancinelli', num: '27', skill: 82 },
      { id: 'mc-gt-12', name: 'A. Riberas', short: 'Riberas', num: '23', skill: 84 },
    ],
  },
  {
    team: 'TF Sport Corvette',
    primary: '#facc15',
    secondary: '#171717',
    accent: '#ef4444',
    drivers: [
      { id: 'mc-gt-13', name: 'C. Eastwood', short: 'Eastwood', num: '81', skill: 83 },
      { id: 'mc-gt-14', name: 'D. Juncadella', short: 'Juncadella', num: '82', skill: 85 },
    ],
  },
  {
    team: 'Akkodis ASP Lexus',
    primary: '#14b8a6',
    secondary: '#0f172a',
    accent: '#fde047',
    drivers: [
      { id: 'mc-gt-15', name: 'K. van der Linde', short: 'van der Linde', num: '78', skill: 85 },
      { id: 'mc-gt-16', name: 'J. Hawksworth', short: 'Hawksworth', num: '87', skill: 82 },
    ],
  },
  {
    team: 'Proton Mustang GT',
    primary: '#3b82f6',
    secondary: '#1e293b',
    accent: '#f8fafc',
    drivers: [
      { id: 'mc-gt-17', name: 'B. Barker', short: 'Barker', num: '77', skill: 81 },
      { id: 'mc-gt-18', name: 'D. Olsen', short: 'Olsen', num: '88', skill: 82 },
    ],
  },
  {
    team: 'D Station Aston',
    primary: '#10b981',
    secondary: '#064e3b',
    accent: '#f8fafc',
    drivers: [
      { id: 'mc-gt-19', name: 'M. Sorensen', short: 'M. Sorensen', num: '777', skill: 80 },
      { id: 'mc-gt-20', name: 'T. Fujii', short: 'Fujii', num: '778', skill: 78 },
    ],
  },
];

const SPONSOR_BRANDS_BY_TIER = {
  low: [
    'Taller Ibérico Motorsport',
    'Lubricantes Veloce',
    'Baterías Norte',
    'Café Circuito',
    'Frenos Solís',
    'Transportes Atlas',
  ],
  mid: [
    'VoltCore Energy',
    'Chronos Aero Watches',
    'Kinetix Cloud Systems',
    'Solvex Synthetic Fuels',
    'Helios Solar Grids',
    'Nordic Carbon Works',
  ],
  high: [
    'Aetherion Quantum Tech',
    'Vanguard Global Banking',
    'Orion Aerospace Group',
    'Sovereign Luxury Motors',
    'Apex Prime Telecommunications',
    'Zenith HyperCompute',
  ],
};

export function generateSponsorPool(
  reputacion: number,
  fama: number,
  seriesTierIndex: number,
  seasonsCompleted: number
): SponsorContract[] {
  const prestige = reputacion * 0.6 + fama * 0.25 + seriesTierIndex * 18 + seasonsCompleted * 15;
  const offers: SponsorContract[] = [];

  const pickBrand = (bucket: 'low' | 'mid' | 'high', offset: number) => {
    const arr = SPONSOR_BRANDS_BY_TIER[bucket];
    return arr[(Math.floor(Math.random() * arr.length) + offset) % arr.length];
  };

  // 3 ofertas por Carrera
  for (let i = 0; i < 3; i++) {
    const tierRoll = prestige > 85 && i === 2 ? 'high' : prestige > 52 && i >= 1 ? 'mid' : 'low';
    const basePay =
      tierRoll === 'high'
        ? 2.2 + Math.random() * 1.4
        : tierRoll === 'mid'
          ? 1.1 + Math.random() * 0.7
          : 0.45 + Math.random() * 0.4;
    const duration = 4 + Math.floor(Math.random() * 5) * 2; // 4, 6, 8, 10, 12

    offers.push({
      id: `sp-race-${Date.now()}-${i}-${Math.round(Math.random() * 999)}`,
      slotType: 'race',
      brandName: pickBrand(tierRoll, i),
      tierLabel: tierRoll === 'high' ? 'GLOBAL ÉLITE' : tierRoll === 'mid' ? 'NACIONAL / PRO' : 'LOCAL / BASE',
      payPerRaceM: Number(basePay.toFixed(2)),
      objectiveBonusM: 0,
      objectiveLabel: 'Pago fijo garantizado por cada GP disputado',
      targetPos: 20,
      durationRaces: duration,
      racesRemaining: duration,
      minReputation: tierRoll === 'high' ? 68 : tierRoll === 'mid' ? 42 : 0,
    });
  }

  // 3 ofertas por Objetivo
  for (let i = 0; i < 3; i++) {
    const tierRoll = prestige > 82 && i === 2 ? 'high' : prestige > 50 && i >= 1 ? 'mid' : 'low';
    const targetPos = tierRoll === 'high' ? 6 : tierRoll === 'mid' ? 10 : 14;
    const bonusPay =
      tierRoll === 'high'
        ? 3.6 + Math.random() * 1.8
        : tierRoll === 'mid'
          ? 1.9 + Math.random() * 0.9
          : 0.85 + Math.random() * 0.5;
    const duration = 5 + Math.floor(Math.random() * 4) * 2; // 5, 7, 9, 11

    offers.push({
      id: `sp-obj-${Date.now()}-${i}-${Math.round(Math.random() * 999)}`,
      slotType: 'objective',
      brandName: pickBrand(tierRoll, i + 3),
      tierLabel: tierRoll === 'high' ? 'GLOBAL ÉLITE' : tierRoll === 'mid' ? 'NACIONAL / PRO' : 'LOCAL / BASE',
      payPerRaceM: 0,
      objectiveBonusM: Number(bonusPay.toFixed(2)),
      objectiveLabel: `Terminar P${targetPos} o mejor en carrera`,
      targetPos,
      durationRaces: duration,
      racesRemaining: duration,
      minReputation: tierRoll === 'high' ? 65 : tierRoll === 'mid' ? 38 : 0,
    });
  }

  return offers;
}

function pickRandomDistinct<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(0, count));
}

export function generateRotatingMarketIds(params: {
  seriesTierIndex: number;
  reputacion: number;
  hiredDriverIds: string[];
  hiredStaffIds: string[];
  missingStaffRoles?: StaffRole[];
  needMoreDrivers?: boolean;
}): { driverIds: string[]; staffIds: string[] } {
  const {
    seriesTierIndex,
    reputacion,
    hiredDriverIds,
    hiredStaffIds,
    missingStaffRoles = [],
    needMoreDrivers = false,
  } = params;

  const availableDrivers = MARKET_DRIVERS.filter((d) => !hiredDriverIds.includes(d.id));
  const formativos = availableDrivers.filter((d) => d.tier === 'formativo');
  const novatos = availableDrivers.filter((d) => d.tier === 'novato');
  const pros = availableDrivers.filter((d) => d.tier === 'pro');
  const elites = availableDrivers.filter((d) => d.tier === 'elite');

  // Mercado impredecible: hay fines de semana flojos y otros donde asoman fichajes potentes
  const luckyWeekendRoll = Math.random();
  const chosenDrivers: MarketDriver[] = [];

  if (seriesTierIndex === 0) {
    const formCount = needMoreDrivers ? 3 : luckyWeekendRoll > 0.65 ? 2 : 3;
    const novCount = luckyWeekendRoll > 0.55 ? 2 : 1;
    const proCount = luckyWeekendRoll > 0.48 || reputacion >= 55 ? 1 : 0;
    const eliteCount = luckyWeekendRoll > 0.8 ? 1 : 0;
    chosenDrivers.push(
      ...pickRandomDistinct(formativos, formCount),
      ...pickRandomDistinct(novatos, novCount),
      ...pickRandomDistinct(pros, proCount),
      ...pickRandomDistinct(elites, eliteCount)
    );
  } else if (seriesTierIndex === 1) {
    const formCount = needMoreDrivers ? 2 : 1;
    const novCount = luckyWeekendRoll > 0.5 ? 2 : 3;
    const proCount = luckyWeekendRoll > 0.42 ? 2 : 1;
    const eliteCount = luckyWeekendRoll > 0.72 || reputacion >= 70 ? 1 : 0;
    chosenDrivers.push(
      ...pickRandomDistinct(formativos, formCount),
      ...pickRandomDistinct(novatos, novCount),
      ...pickRandomDistinct(pros, proCount),
      ...pickRandomDistinct(elites, eliteCount)
    );
  } else {
    const novCount = luckyWeekendRoll < 0.3 ? 2 : 1;
    const proCount = luckyWeekendRoll > 0.45 ? 3 : 2;
    const eliteCount = luckyWeekendRoll > 0.35 ? 2 : 1;
    chosenDrivers.push(
      ...pickRandomDistinct(novatos, novCount),
      ...pickRandomDistinct(pros, proCount),
      ...pickRandomDistinct(elites, eliteCount)
    );
    if (needMoreDrivers) {
      chosenDrivers.push(...pickRandomDistinct(formativos, 1));
    }
  }

  // Rellenar hasta 6 candidatos únicos por fin de semana
  const chosenDriverIds = new Set(chosenDrivers.map((d) => d.id));
  const fallbackDrivers = pickRandomDistinct(
    availableDrivers.filter((d) => !chosenDriverIds.has(d.id)),
    Math.max(0, 6 - chosenDriverIds.size)
  );
  fallbackDrivers.forEach((d) => chosenDriverIds.add(d.id));

  // Trabajadores: 6 perfiles rotativos por fin de semana garantizando cubrir vacantes críticas
  const availableStaff = MARKET_STAFF.filter((s) => !hiredStaffIds.includes(s.id));
  const chosenStaffIds = new Set<string>();

  const roles: StaffRole[] = ['race_engineer', 'tech_engineer', 'strategist'];
  roles.forEach((role) => {
    const rolePool = availableStaff.filter((s) => s.role === role);
    if (missingStaffRoles.includes(role) && rolePool.length > 0) {
      // Garantizar al menos 1 candidato contratable si el rol está vacío (incluye accesibles)
      const accessible = rolePool.filter((s) => s.stars <= 3.5);
      const pickFrom = accessible.length > 0 && Math.random() < 0.72 ? accessible : rolePool;
      const picked = pickRandomDistinct(pickFrom, 1);
      picked.forEach((s) => chosenStaffIds.add(s.id));
    } else if (rolePool.length > 0 && Math.random() > 0.18) {
      const picked = pickRandomDistinct(rolePool, 1);
      picked.forEach((s) => chosenStaffIds.add(s.id));
    }
  });

  // Completar hasta 6 trabajadores rotativos en el mercado del fin de semana
  const remainingStaff = availableStaff.filter((s) => !chosenStaffIds.has(s.id));
  // Sesgo ligero según tier para que las estrellas 4.5-5.0 no salgan siempre el primer día
  const weightedPool = remainingStaff.filter(
    (s) => s.stars <= (seriesTierIndex >= 2 ? 5 : seriesTierIndex === 1 ? 4.5 : 4.0) || Math.random() > 0.65
  );
  const extraStaff = pickRandomDistinct(
    weightedPool.length > 0 ? weightedPool : remainingStaff,
    Math.max(0, 6 - chosenStaffIds.size)
  );
  extraStaff.forEach((s) => chosenStaffIds.add(s.id));

  if (chosenStaffIds.size < 6) {
    pickRandomDistinct(
      availableStaff.filter((s) => !chosenStaffIds.has(s.id)),
      6 - chosenStaffIds.size
    ).forEach((s) => chosenStaffIds.add(s.id));
  }

  return {
    driverIds: Array.from(chosenDriverIds).slice(0, 6),
    staffIds: Array.from(chosenStaffIds).slice(0, 6),
  };
}

export {
  CIRCUITS_CALENDAR,
  getDisciplineCircuits,
  getSeasonCalendar,
} from './circuitsCalendar';
export {
  ALL_COMPOUNDS,
  DEFAULT_TYRE_CLIFF_PCT,
  estimateTyreStintLaps,
  formatCountdownSec,
  formatLapTimeSec,
  getActualRaceLaps,
  getDisciplineWearMult,
  getEnduranceRaceDurationSec,
  getRequiredDriverCount,
  getTierAiSkillBoost,
  getTyreCliffEffects,
  getTyreCliffThreshold,
  getTyreWearMitigation,
  getWeekendTyreAllocation,
  HARD_TYRE_CLIFF_PCT,
  isMulticlassRace,
  isSharedCarDiscipline,
  TYRE_COMPOUND_META,
  WEEKEND_TYRE_ALLOCATION,
} from './tyrePhysics';

export function buildWeekendTyreRulesEmail(
  tierIndex: number,
  tierName: string,
  stock: Record<TyreCompoundId, number>,
  timestamp: string
): InboxMessage {
  const totalSets = stock.S + stock.M + stock.H + stock.W;
  return {
    id: `mail-tyrerules-t${tierIndex}-${Date.now()}`,
    category: 'ingenieria',
    sender: 'Dirección Técnica FIA · Normativa',
    subject: `Reglamento ${tierName}: Stock limitado de neumáticos por GP`,
    body: `Bienvenido a ${tierName}. A partir de esta categoría entra en vigor el límite de juegos de neumáticos por fin de semana, compartido entre tus dos monoplazas durante Prácticas (P1-P3), Clasificación y Carrera (${totalSets} juegos en total). Dotación asignada para cada Gran Premio: ${stock.S} Blandos (S), ${stock.M} Medios (M), ${stock.H} Duros (H) y ${stock.W} de Lluvia (W). Cada juego que consumas en entrenamientos libres o qualy se descontará de tu reserva para la carrera del domingo.`,
    timestamp,
    read: false,
  };
}

export const BANKRUPTCY_OFFER_EMAIL: InboxMessage = {
  id: 'mail-rescue-2026',
  category: 'inversores',
  sender: 'Junta Liquidadora · uRacer Racing Team (2026)',
  subject: 'OFERTA URGENTE: Toma el control de la escudería en bancarrota',
  body: 'Año 2026. Han pasado 40 años desde tu brutal accidente en Italia 1986. Nuestra escudería está al borde de la disolución total por deudas y falta de liderazgo. Queremos traspasarte el control absoluto desde esta tablet oficial para reconstruir el cuartel general, fichar pilotos y técnicos, y devolver el coche a lo más alto. Si aceptas el cargo, instalaremos todo el ecosistema de gestión en tu dispositivo.',
  timestamp: '2026 · URGENTE',
  read: false,
  isBankruptcyOffer: true,
};

export function getDisciplineBankruptcyEmail(discipline: DisciplineId): InboxMessage {
  if (discipline === 'gt') {
    return {
      ...BANKRUPTCY_OFFER_EMAIL,
      subject: 'OFERTA URGENTE: Dirige nuestro equipo de GT & Turismos en quiebra',
      body: 'Año 2026. Han pasado más de 30 años desde aquel aquaplaning bajo el diluvio en Alemania 1994 que truncó tu etapa al volante. Nuestra estructura de Turismos y GT está al borde del cierre por deudas. Necesitamos a alguien que domine la estrategia de un solo coche compartido entre dos pilotos, sus relevos por fatiga y el cálculo exacto de combustible en boxes.',
    };
  }
  if (discipline === 'resistencia') {
    return {
      ...BANKRUPTCY_OFFER_EMAIL,
      subject: 'OFERTA URGENTE: Rescata nuestra escudería de Prototipos 24H',
      body: 'Año 2026. Aún se recuerda tu accidente nocturno en las 24H de Francia 1999. Hoy nuestra escudería de resistencia lucha por sobrevivir a la bancarrota. Toma el mando desde esta tablet oficial para reconstruir el campus técnico, gestionar fiabilidad extrema y volver a la gloria en larga distancia.',
    };
  }
  return BANKRUPTCY_OFFER_EMAIL;
}

export const POST_ACCEPT_EMAILS: InboxMessage[] = [
  {
    id: 'mail-prensa-2026',
    category: 'prensa',
    sender: 'Diario Motor & Paddock',
    subject: 'Titular 2026: El regreso del superviviente del muro a la dirección',
    body: 'La prensa internacional analiza con escepticismo el rescate de la escudería. Empiezas desde la categoría más baja: ni los pilotos élite ni las grandes marcas apostarán por ti hasta que demuestres resultados reales.',
    timestamp: '2026 · Hoy',
    read: false,
  },
  {
    id: 'mail-ing-parts',
    category: 'ingenieria',
    sender: 'Departamento de Fiabilidad',
    subject: 'Protocolo de desgaste de piezas y Edificio de Neumáticos',
    body: 'Recuerda vigilar la vida de Motor, Batería, DRS, Alerón Delantero, Alerón Trasero y Chasis desde el Cuartel General 3D. Además, el Edificio de Neumáticos permanecerá cerrado hasta completar 1 temporada entera y alcanzar Nivel 10 de cuenta.',
    timestamp: '2026 · Hoy',
    read: false,
  },
  {
    id: 'mail-sp-welcome',
    category: 'patrocinadores',
    sender: 'Agencia Comercial Paddock',
    subject: 'Primeras ofertas de patrocinio disponibles en tu app Patrocinadores',
    body: 'Ya tienes abiertas propuestas tanto de Patrocinador por Carrera como por Objetivo. Recuerda que romper un contrato vigente antes de tiempo conlleva una penalización del triple (3x) de su valor ofrecido.',
    timestamp: '2026 · Hoy',
    read: false,
  },
];

export function getDisciplinePostAcceptEmails(discipline: DisciplineId): InboxMessage[] {
  if (discipline === 'gt') {
    return [
      {
        id: 'mail-gt-reglamento',
        category: 'ingenieria',
        sender: 'Reglamento Copa Nacional Turismos',
        subject: 'Normativa División 1: Setup Fijo, 1 Coche / 2 Pilotos y Salud Mínima 20%',
        body: 'Bienvenido a la División 1 de GT & Turismos. Toda la parrilla corre con reglajes homologados fijos y compuestos Duros (H) en seco o Lluvia (W). Tus dos pilotos compartirán un mismo coche: vigila su barra de salud (su límite físico mínimo es 20%, perdiendo ritmo al acercarse al límite), gestiona los litros de combustible y releva en boxes cuando corresponda. Además, a partir de GT3 competirás en parrillas multiclase de 40 coches junto a los Hypercars.',
        timestamp: '2026 · Hoy',
        read: false,
      },
      ...POST_ACCEPT_EMAILS,
    ];
  }
  if (discipline === 'resistencia') {
    return [
      {
        id: 'mail-endurance-reglamento',
        category: 'ingenieria',
        sender: 'Comisión Mundial de Resistencia (WEC)',
        subject: 'Normativa Resistencia: 3 Pilotos Obligatorios, Carreras por Tiempo y Repostaje',
        body: 'Bienvenido al Mundial de Prototipos y Resistencia. Cada equipo ficha 3 pilotos titulares que comparten 1 prototipo en carreras cronometradas (10 min en LMP3 · 6 citas, 12 min en LMP2 · 8 citas y 15 min en Hypercar 24H · 10 citas, con selector 1X/2X/4X). Es OBLIGATORIO que los 3 pilotos salgan a pista al menos una vez o el equipo será descalificado (DSQ). La salud del piloto no baja del 20% (compartido con GT), podrás repostar 100%, 80%, 60%, 40%, 20% o 0%, y en Hypercar 24H compartirás pista en formato multiclase de 40 coches (20 Hypercars + 20 GT).',
        timestamp: '2026 · Hoy',
        read: false,
      },
      ...POST_ACCEPT_EMAILS,
    ];
  }
  return POST_ACCEPT_EMAILS;
}
