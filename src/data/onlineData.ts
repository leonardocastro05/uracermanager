import {
  DisciplineId,
  HelmetSkinId,
  OnlineAuctionLot,
  OnlineAuctionState,
  OnlineCarPart,
  OnlineCarStatId,
  OnlineCarStats,
  OnlineDriverState,
  OnlineHQBuildingId,
  OnlineHQBuildingState,
  OnlineHQModuleId,
  OnlineHQModuleState,
  OnlineLeague,
  OnlineMarketDriver,
  OnlineProfileState,
  OnlineRankedTier,
  OnlineSponsorOffer,
  OnlineStaffMember,
  OnlineStaffRole,
  RankedServerPlayer,
  TrackSkinId,
} from '../types';

export interface CoinPackOffer {
  id: string;
  coins: number;
  priceEur: number;
  tag?: string;
}

export const COIN_PACKS: CoinPackOffer[] = [
  { id: 'coins-5', coins: 5, priceEur: 1.99 },
  { id: 'coins-12', coins: 12, priceEur: 4.99, tag: 'POPULAR' },
  { id: 'coins-18', coins: 18, priceEur: 7.99 },
  { id: 'coins-30', coins: 30, priceEur: 12.99, tag: 'AHORRO' },
  { id: 'coins-50', coins: 50, priceEur: 19.99 },
  { id: 'coins-80', coins: 80, priceEur: 29.99, tag: 'MEJOR VALOR' },
];

export interface MoneyPackOffer {
  id: string;
  moneyM: number;
  coinsCost: number;
  bonusLabel?: string;
}

export const MONEY_PACKS: MoneyPackOffer[] = [
  { id: 'money-5m', moneyM: 5, coinsCost: 5 },
  { id: 'money-10m', moneyM: 10, coinsCost: 8, bonusLabel: '+25% EXTRA' },
  { id: 'money-30m', moneyM: 30, coinsCost: 15, bonusLabel: 'DOBLE LIQUIDEZ' },
];

export interface IntelligencePackOffer {
  id: string;
  points: number;
  coinsCost: number;
  label: string;
}

export const INTELLIGENCE_PACKS: IntelligencePackOffer[] = [
  { id: 'int-10', points: 10, coinsCost: 5, label: 'Pack Datos Básicos' },
  { id: 'int-30', points: 30, coinsCost: 12, label: 'Pack Telemetría Pro' },
  { id: 'int-75', points: 75, coinsCost: 24, label: 'Pack Ingeniería Élite' },
];

export interface RepairPackOffer {
  id: string;
  restorePct: number;
  coinsCost: number;
  label: string;
}

export const REPAIR_PACKS: RepairPackOffer[] = [
  { id: 'rep-35', restorePct: 35, coinsCost: 2, label: 'Kit Revisión Rápida (+35% piezas)' },
  { id: 'rep-100', restorePct: 100, coinsCost: 5, label: 'Overhaul Completo (100% piezas)' },
];

export interface TrackSkinOffer {
  id: TrackSkinId;
  name: string;
  subtitle: string;
  description: string;
  coinsCost: number;
  famaBonus: number;
  previewGradient: string;
  accentHex: string;
  /** Si es false, se mantiene implementada en código pero oculta/reservada para futuras novedades */
  forSale?: boolean;
}

export const TRACK_SKINS: TrackSkinOffer[] = [
  {
    id: 'default',
    name: 'Asfalto Oficial FIA',
    subtitle: 'ESTÁNDAR DE CIRCUITO',
    description: 'Acabado clásico de circuito con pianos rojos y blancos y entorno diurno realista.',
    coinsCost: 0,
    famaBonus: 0,
    previewGradient: 'linear-gradient(135deg, #1f2937 0%, #374151 60%, #e00600 100%)',
    accentHex: '#00dce3',
    forSale: true,
  },
  {
    id: 'galactic',
    name: 'Temática Galáctica',
    subtitle: 'SKIN VISUAL ESTRELLA · SOLO COSMÉTICO',
    description:
      'Compite bajo una bóveda estelar 3D con planeta anillado, nebulosas púrpuras y pianos luminosos violeta-cian. Sube tu Fama sin dar ventaja mecánica.',
    coinsCost: 12,
    famaBonus: 18,
    previewGradient: 'linear-gradient(135deg, #070316 0%, #3b0764 52%, #00f7ff 100%)',
    accentHex: '#a855f7',
    forSale: true,
  },
  {
    id: 'neon_cyber',
    name: 'Circuito Neón Nocturno',
    subtitle: 'AMBIENTACIÓN NOCTURNA · SOLO COSMÉTICO',
    description:
      'Asfalto oscuro satinado con pianos láser turquesa-magenta y vallas luminosas de gran premio urbano.',
    coinsCost: 10,
    famaBonus: 15,
    previewGradient: 'linear-gradient(135deg, #060919 0%, #0e7490 55%, #ec4899 100%)',
    accentHex: '#ec4899',
    forSale: true,
  },
  {
    id: 'solar_desert',
    name: 'Cañón Crepúsculo Solar',
    subtitle: 'ATMOSFÉRICO · SOLO COSMÉTICO',
    description:
      'Trazado rodeado de arena cálida al atardecer con pianos dorado-carbón y atmósfera ambarina.',
    coinsCost: 8,
    famaBonus: 14,
    previewGradient: 'linear-gradient(135deg, #2b1810 0%, #92400e 55%, #f59e0b 100%)',
    accentHex: '#f59e0b',
    forSale: false,
  },
  {
    id: 'tropical_beach',
    name: 'Paraíso Playa Tropical',
    subtitle: 'COSTA SOL Y PALMERAS · SOLO COSMÉTICO',
    description:
      'Arenas doradas junto a un océano turquesa cristalino, palmeras cocoteras 3D y pianos coral.',
    coinsCost: 8,
    famaBonus: 14,
    previewGradient: 'linear-gradient(135deg, #0284c7 0%, #06b6d4 52%, #fbbf24 100%)',
    accentHex: '#06b6d4',
    forSale: true,
  },
  {
    id: 'underwater_abyss',
    name: 'Abismo Submarino',
    subtitle: 'BAJO EL MAR · SOLO COSMÉTICO',
    description:
      'Circuito sumergido con lecho marino luminoso, arrecifes de coral bioluminiscentes y burbujas ascendentes.',
    coinsCost: 14,
    famaBonus: 20,
    previewGradient: 'linear-gradient(135deg, #062c43 0%, #0891b2 55%, #2dd4bf 100%)',
    accentHex: '#2dd4bf',
    forSale: true,
  },
  {
    id: 'lunar_base',
    name: 'Base Lunar Ártemis',
    subtitle: 'EN LA LUNA · SOLO COSMÉTICO',
    description:
      'Regolito gris repleto de cráteres, cúpulas lunares presurizadas, campo de estrellas y la Tierra en el horizonte.',
    coinsCost: 13,
    famaBonus: 19,
    previewGradient: 'linear-gradient(135deg, #090d16 0%, #475569 55%, #38bdf8 100%)',
    accentHex: '#38bdf8',
    forSale: true,
  },
  {
    id: 'volcanic_caldera',
    name: 'Caldera Volcánica',
    subtitle: 'RÍOS DE LAVA · SOLO COSMÉTICO',
    description:
      'Roca basáltica agrietada con canales de magma incandescente, picos de obsidiana y pianos en llamas.',
    coinsCost: 12,
    famaBonus: 18,
    previewGradient: 'linear-gradient(135deg, #1c0a06 0%, #9a3412 52%, #f97316 100%)',
    accentHex: '#ea580c',
    forSale: true,
  },
  {
    id: 'sakura_spring',
    name: 'Primavera Sakura',
    subtitle: 'CEREZOS EN FLOR · SOLO COSMÉTICO',
    description:
      'Parque primaveral luminoso cubierto de cerezos japoneses rosados en plena floración y pianos blanco-rosa.',
    coinsCost: 10,
    famaBonus: 16,
    previewGradient: 'linear-gradient(135deg, #0284c7 0%, #f472b6 55%, #fbcfe8 100%)',
    accentHex: '#f472b6',
    forSale: false,
  },
  {
    id: 'sahara_dunes',
    name: 'Dunas del Sáhara',
    subtitle: 'DESIERTO DIURNO · SOLO COSMÉTICO',
    description:
      'Dunas esculpidas por el viento bajo cielo azul radiante, mesetas de arenisca y pianos ocre-oro.',
    coinsCost: 9,
    famaBonus: 15,
    previewGradient: 'linear-gradient(135deg, #0369a1 0%, #d97706 58%, #fde047 100%)',
    accentHex: '#eab308',
    forSale: false,
  },
  {
    id: 'arctic_glacier',
    name: 'Glaciar y Aurora Boreal',
    subtitle: 'POLO NORTE · SOLO COSMÉTICO',
    description:
      'Hielo polar fracturado, enormes icebergs cristalinos, pinos nevados y una aurora boreal brillando en el cielo.',
    coinsCost: 11,
    famaBonus: 17,
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #0d9488 48%, #bae6fd 100%)',
    accentHex: '#7dd3fc',
    forSale: false,
  },
  {
    id: 'orbital_station',
    name: 'Estación Orbital',
    subtitle: 'PLATAFORMA ESPACIAL · SOLO COSMÉTICO',
    description:
      'Cubierta de titanio suspendida en órbita terrestre con gigantescos paneles solares fotovoltaicos y estrellas.',
    coinsCost: 16,
    famaBonus: 22,
    previewGradient: 'linear-gradient(135deg, #030712 0%, #312e81 55%, #22d3ee 100%)',
    accentHex: '#6366f1',
    forSale: false,
  },
  {
    id: 'autumn_redwood',
    name: 'Bosque de Otoño Dorado',
    subtitle: 'VALLE OTOÑAL · SOLO COSMÉTICO',
    description:
      'Arboledas carmesí y ámbar bañadas en luz dorada de tarde sobre un valle tapizado de hojas.',
    coinsCost: 7,
    famaBonus: 13,
    previewGradient: 'linear-gradient(135deg, #451a03 0%, #b45309 55%, #ef4444 100%)',
    accentHex: '#d97706',
    forSale: false,
  },
];

export const SALE_TRACK_SKINS: TrackSkinOffer[] = TRACK_SKINS.filter(
  (skin) => skin.id !== 'default' && skin.forSale !== false
);

export interface HelmetSkinOffer {
  id: HelmetSkinId;
  name: string;
  subtitle: string;
  description: string;
  coinsCost: number;
  famaBonus: number;
  previewGradient: string;
  accentHex: string;
}

export const HELMET_SKINS: HelmetSkinOffer[] = [
  {
    id: 'default',
    name: 'Casco Oficial FIA',
    subtitle: 'ESTÁNDAR DE COMPETICIÓN',
    description:
      'Casco integral de fibra de carbono con visera iridiscente y aleta aerodinámica sincronizada con tu coche.',
    coinsCost: 0,
    famaBonus: 0,
    previewGradient: 'linear-gradient(135deg, #1e293b 0%, #0284c7 65%, #38bdf8 100%)',
    accentHex: '#0284c7',
  },
  {
    id: 'panda',
    name: 'Casco Panda',
    subtitle: 'EDICIÓN ANIMAL · SOLO COSMÉTICO',
    description:
      'Carcasa blanco nieve con orejitas redondas en 3D, antifaz negro característico y hocico simpático.',
    coinsCost: 8,
    famaBonus: 12,
    previewGradient: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 52%, #1e293b 100%)',
    accentHex: '#1e293b',
  },
  {
    id: 'frog',
    name: 'Casco Sapo',
    subtitle: 'EDICIÓN ANFIBIA · SOLO COSMÉTICO',
    description:
      'Cúpula verde esmeralda brillante coronada con dos grandes ojos saltones en 3D y sonrisa ancha.',
    coinsCost: 9,
    famaBonus: 14,
    previewGradient: 'linear-gradient(135deg, #16a34a 0%, #4ade80 60%, #fde047 100%)',
    accentHex: '#16a34a',
  },
  {
    id: 'hotdog',
    name: 'Casco Perrito Salchicha',
    subtitle: 'EDICIÓN DELI · SOLO COSMÉTICO',
    description:
      'Dos panecillos dorados abrazando una salchicha brillante en relieve con zigzag de mostaza en la cresta.',
    coinsCost: 11,
    famaBonus: 16,
    previewGradient: 'linear-gradient(135deg, #d97706 0%, #f59e0b 48%, #b91c1c 100%)',
    accentHex: '#b91c1c',
  },
  {
    id: 'unicorn',
    name: 'Casco Unicornio',
    subtitle: 'EDICIÓN FANTASÍA · SOLO COSMÉTICO',
    description:
      'Blanco nacarado con orejitas pastel, crin multicolor en cascada y un cuerno dorado en espiral 3D.',
    coinsCost: 14,
    famaBonus: 18,
    previewGradient: 'linear-gradient(135deg, #fdf4ff 0%, #f472b6 55%, #facc15 100%)',
    accentHex: '#ec4899',
  },
  {
    id: 'koala',
    name: 'Casco Koala',
    subtitle: 'EDICIÓN AUSTRALIA · SOLO COSMÉTICO',
    description:
      'Gris eucalipto con grandes orejas peludas bicolores a los lados y su inconfundible nariz ovalada.',
    coinsCost: 10,
    famaBonus: 15,
    previewGradient: 'linear-gradient(135deg, #64748b 0%, #cbd5e1 62%, #10b981 100%)',
    accentHex: '#64748b',
  },
  {
    id: 'moon',
    name: 'Casco Luna Llena',
    subtitle: 'EDICIÓN ESPACIAL · SOLO COSMÉTICO',
    description:
      'Esfera lunar plateada con cráteres en relieve, visera dorada y un halo orbital girando alrededor.',
    coinsCost: 12,
    famaBonus: 17,
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #475569 52%, #fde047 100%)',
    accentHex: '#eab308',
  },
];

export const SALE_HELMET_SKINS: HelmetSkinOffer[] = HELMET_SKINS.filter(
  (helmet) => helmet.id !== 'default'
);

export const ONLINE_SPONSORS: OnlineSponsorOffer[] = [
  {
    id: 'sp-on-volt',
    brandName: 'VoltPulse Energy',
    requirementLabel: 'Completa la carrera (Top 16)',
    targetPos: 16,
    rewardCoins: 1,
    rewardMoneyM: 0.65,
    minOnlineLevel: 1,
  },
  {
    id: 'sp-on-apexcloud',
    brandName: 'ApexCloud Telemetry',
    requirementLabel: 'Finaliza en el Top 10 con cualquiera de tus pilotos',
    targetPos: 10,
    rewardCoins: 2,
    rewardMoneyM: 1.15,
    minOnlineLevel: 3,
  },
  {
    id: 'sp-on-krypton',
    brandName: 'Krypton Aero Labs',
    requirementLabel: 'Consigue un Top 5 en carrera de Liga',
    targetPos: 5,
    rewardCoins: 3,
    rewardMoneyM: 1.8,
    minOnlineLevel: 8,
  },
  {
    id: 'sp-on-hyperion',
    brandName: 'Hyperion Quantum',
    requirementLabel: 'Sube al Podio (Top 3) en Liga Oficial',
    targetPos: 3,
    rewardCoins: 4,
    rewardMoneyM: 2.6,
    minOnlineLevel: 15,
  },
  {
    id: 'sp-on-sovereign',
    brandName: 'Sovereign World Bank',
    requirementLabel: 'Gana la carrera de Liga (P1)',
    targetPos: 1,
    rewardCoins: 6,
    rewardMoneyM: 4.0,
    minOnlineLevel: 25,
  },
];

export const ONLINE_CIRCUITS: { id: string; label: string; badge: string }[] = [
  { id: 'barein', label: 'Baréin', badge: 'NOCTURNO DESIERTO' },
  { id: 'italia', label: 'Monza', badge: 'TEMPLO VELOCIDAD' },
  { id: 'portugal_sur', label: 'Portimão', badge: 'MONTAÑA RUSA' },
  { id: 'espana', label: 'Montmeló', badge: 'TÉCNICO AERO' },
  { id: 'nurburgring_sprint', label: 'Nürburgring (Pequeño)', badge: 'SPRINT EIFEL' },
];

export function computeOnlinePlacementXp(bestPos: number): number {
  if (bestPos === 1) return 200;
  if (bestPos >= 2 && bestPos <= 5) return 150;
  return 50;
}

// Curva progresiva de XP Online (Nvl 1-5 ágil; Nvl 20 y 50 exigentes)
export function onlineXpForNextLevel(level: number): number {
  if (level >= 50) return 0;
  const n = Math.max(0, level - 1);
  return Math.round(95 + n * 45 + Math.pow(n, 1.72) * 14);
}

export function computeOnlineLevelProgress(totalXp: number): {
  level: number;
  xpInLevel: number;
  xpNeeded: number;
  progressPct: number;
} {
  let remaining = Math.max(0, Math.round(totalXp));
  let level = 1;
  while (level < 50) {
    const req = onlineXpForNextLevel(level);
    if (remaining < req) {
      return {
        level,
        xpInLevel: remaining,
        xpNeeded: req,
        progressPct: Math.min(100, Math.round((remaining / req) * 100)),
      };
    }
    remaining -= req;
    level++;
  }
  return { level: 50, xpInLevel: 0, xpNeeded: 0, progressPct: 100 };
}

export const INITIAL_ONLINE_HQ_MODULES: OnlineHQModuleState[] = [
  {
    id: 'engine',
    name: 'Edificio Motor',
    level: 1,
    maxLevel: 50,
    description: 'Dinamómetro híbrido y calibración de par en recta para velocidad pura.',
    bonusText: '+0.42% potencia punta por nivel',
    upgradeCostM: 1.4,
  },
  {
    id: 'aero',
    name: 'Túnel Aerodinámico',
    level: 1,
    maxLevel: 50,
    description: 'Carga en curva rápida y estabilidad lateral en apoyos largos.',
    bonusText: '+0.40% velocidad de paso por curva por nivel',
    upgradeCostM: 1.4,
  },
  {
    id: 'drs',
    name: 'Actuador DRS',
    level: 1,
    maxLevel: 50,
    description: 'Apertura ultrarrápida y menor resistencia aerodinámica en zona de adelantamiento.',
    bonusText: '+0.45% eficacia DRS en recta por nivel',
    upgradeCostM: 1.25,
  },
  {
    id: 'chassis',
    name: 'Taller de Chasis',
    level: 1,
    maxLevel: 50,
    description: 'Monocasco de carbono reforzado que reduce el desgaste de gomas y fatiga.',
    bonusText: '-0.8% desgaste de neumáticos por nivel',
    upgradeCostM: 1.3,
  },
  {
    id: 'market',
    name: 'Centro de Mercado',
    level: 1,
    maxLevel: 50,
    description: 'Red internacional de ojeadores: eleva el % de aparición de pilotos Nvl 25–50.',
    bonusText: '+1.45% probabilidad de pilotos altos por nivel',
    upgradeCostM: 1.6,
  },
];

export function getOnlineHqUpgradeCostM(currentLevel: number, moduleId: OnlineHQModuleId): number {
  const base = moduleId === 'market' ? 1.6 : moduleId === 'drs' ? 1.25 : 1.4;
  return Number((base * Math.pow(1.135, Math.max(0, currentLevel - 1))).toFixed(2));
}

export function getHighLevelDriverChancePct(marketLevel: number): number {
  return Math.min(68, Number((3 + (marketLevel - 1) * 1.45).toFixed(1)));
}

const DRIVER_FIRST = [
  'Lucas', 'Mateo', 'Hugo', 'Álex', 'Niklas', 'Liam', 'Soren', 'Kaito', 'Enzo', 'Marco',
  'Rafael', 'Dani', 'Theo', 'Yuki', 'Oliver', 'Nolan', 'Sebastián', 'Iker', 'Lando', 'Gabriel',
];
const DRIVER_LAST = [
  'Salinas', 'Keller', 'Morales', 'Vidal', 'Lindholm', 'Sato', 'Moretti', 'Pinto', 'Almeida',
  'Bauer', 'Mendoza', 'Cano', 'Richter', 'Vargas', 'Novak', 'Castellanos', 'Ferreira', 'Kovac',
];
const NATIONALITIES = ['ESP', 'ITA', 'ALE', 'GBR', 'FRA', 'BRA', 'JPN', 'MEX', 'POR', 'SUE'];
const SPECIALTIES = [
  'Salida explosiva',
  'Gestión de gomas',
  'Maestro en mojado',
  'Ataque tardío',
  'Ritmo en clasificación',
  'Consistencia en stints',
];

export function generateOnlineMarketPool(marketLevel: number, count = 12): OnlineMarketDriver[] {
  const highChance = getHighLevelDriverChancePct(marketLevel) / 100;
  const drivers: OnlineMarketDriver[] = [];

  for (let i = 0; i < count; i++) {
    const roll = Math.random();
    let level: number;
    if (roll < highChance * 0.28) {
      level = 39 + Math.floor(Math.random() * 12);
    } else if (roll < highChance) {
      level = 24 + Math.floor(Math.random() * 15);
    } else if (roll < highChance + 0.32) {
      level = 10 + Math.floor(Math.random() * 14);
    } else {
      level = 1 + Math.floor(Math.random() * 9);
    }

    const first = DRIVER_FIRST[Math.floor(Math.random() * DRIVER_FIRST.length)];
    const last = DRIVER_LAST[Math.floor(Math.random() * DRIVER_LAST.length)];
    const nat = NATIONALITIES[Math.floor(Math.random() * NATIONALITIES.length)];
    const spec = SPECIALTIES[Math.floor(Math.random() * SPECIALTIES.length)];

    const pace = Math.min(99, 54 + Math.round(level * 0.88 + Math.random() * 5));
    const consistency = Math.min(99, 52 + Math.round(level * 0.86 + Math.random() * 6));
    const attack = Math.min(99, 53 + Math.round(level * 0.87 + Math.random() * 6));
    const defense = Math.min(99, 51 + Math.round(level * 0.85 + Math.random() * 6));
    const priceM = Number((0.45 + Math.pow(level, 1.32) * 0.145).toFixed(2));
    const salaryPerRaceM = Number((0.05 + level * 0.015).toFixed(2));

    drivers.push({
      id: `on-drv-${Date.now()}-${i}-${Math.floor(Math.random() * 999)}`,
      name: `${first} ${last}`,
      nationality: nat,
      age: 18 + ((level + i) % 14),
      level,
      pace,
      attack,
      defense,
      consistency,
      priceM,
      salaryPerRaceM,
      specialty: spec,
    });
  }

  return drivers.sort((a, b) => a.level - b.level);
}

export function makeLeagueLogoDataUrl(
  bg1: string,
  bg2: string,
  accent: string,
  monogram: string
): string {
  const safeMono = monogram.slice(0, 3).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="300" height="300" fill="url(#g)"/>
    <polygon points="150,24 268,88 268,212 150,276 32,212 32,88" fill="#0b0f1c" stroke="${accent}" stroke-width="10"/>
    <polygon points="150,48 246,100 246,200 150,252 54,200 54,100" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="3"/>
    <text x="150" y="168" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="68" font-weight="900">${safeMono}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const PRESET_LEAGUE_LOGOS: { id: string; label: string; url: string }[] = [
  {
    id: 'preset-cyan',
    label: 'Apex Cian',
    url: makeLeagueLogoDataUrl('#042f2e', '#090d16', '#00f7ff', 'APX'),
  },
  {
    id: 'preset-red',
    label: 'Scuderia Roja',
    url: makeLeagueLogoDataUrl('#450a0a', '#090d16', '#ef4444', 'SCR'),
  },
  {
    id: 'preset-gold',
    label: 'Corona Oro',
    url: makeLeagueLogoDataUrl('#451a03', '#090d16', '#f59e0b', 'KNG'),
  },
  {
    id: 'preset-galaxy',
    label: 'Galáctica',
    url: makeLeagueLogoDataUrl('#2e1065', '#090d16', '#a855f7', 'GLX'),
  },
];

export const INITIAL_PUBLIC_LEAGUES: OnlineLeague[] = [
  {
    id: 'lg-iberian-gp',
    name: 'Liga Ibérica Nocturna',
    description:
      'Campeonato público de habla hispana y portuguesa (1 carrera al día L–V, descanso S–D). Ideal para competir cada noche con estrategia limpia.',
    country: 'España',
    scheduleTime: '21:00',
    discipline: 'monoplazas' as DisciplineId,
    logoUrl: PRESET_LEAGUE_LOGOS[0].url,
    creatorName: 'CarlosM_F1',
    creatorUserId: null,
    inviteCode: 'IBERIA-2100',
    isPublic: true,
    seasonNumber: 1,
    roundNumber: 3,
    totalRounds: 15,
    nextCircuitId: 'espana',
    chatMessages: [
      {
        id: 'msg-ib-1',
        userId: 'system',
        username: 'Comisariado FIA Online',
        teamName: 'Dirección de Liga',
        text: 'Bienvenidos al foro oficial de Liga Ibérica Nocturna. Temporada de 15 carreras (L–V, fin de semana descanso).',
        createdAt: 1700000000000,
        isSystem: true,
      },
    ],
    members: [
      { id: 'm1', managerName: 'CarlosM_F1', teamName: 'Iberia Racing', country: 'España', isPlayer: false, points: 48, wins: 1, podiums: 2, fastestLaps: 1, racesCompleted: 2, teamColor: '#00dce3' },
      { id: 'm2', managerName: 'Marta_GT', teamName: 'Madrid GP', country: 'España', isPlayer: false, points: 41, wins: 1, podiums: 1, fastestLaps: 0, racesCompleted: 2, teamColor: '#e00600' },
      { id: 'm3', managerName: 'TiagoVeloz', teamName: 'Lusitania Works', country: 'Portugal', isPlayer: false, points: 30, wins: 0, podiums: 1, fastestLaps: 1, racesCompleted: 2, teamColor: '#10b981' },
      { id: 'm4', managerName: 'DaniApex', teamName: 'Levante Sport', country: 'España', isPlayer: false, points: 24, wins: 0, podiums: 0, fastestLaps: 0, racesCompleted: 2, teamColor: '#f59e0b' },
      { id: 'm5', managerName: 'Valeria_99', teamName: 'Norte Motorsport', country: 'España', isPlayer: false, points: 18, wins: 0, podiums: 0, fastestLaps: 0, racesCompleted: 2, teamColor: '#8b5cf6' },
    ],
  },
  {
    id: 'lg-gt-eurocup',
    name: 'Euro GT3 Challenge',
    description:
      'Carreras de turismos y GT3 con equilibrio BoP e impulsos Push-to-Pass. 15 rondas diarias de lunes a viernes.',
    country: 'Italia',
    scheduleTime: '19:30',
    discipline: 'gt' as DisciplineId,
    logoUrl: PRESET_LEAGUE_LOGOS[1].url,
    creatorName: 'LorenzoV8',
    creatorUserId: null,
    inviteCode: 'GT3-EURO',
    isPublic: true,
    seasonNumber: 1,
    roundNumber: 2,
    totalRounds: 15,
    nextCircuitId: 'italia',
    chatMessages: [
      {
        id: 'msg-gt-1',
        userId: 'system',
        username: 'Comisariado FIA Online',
        teamName: 'Dirección de Liga',
        text: 'Foro abierto de Euro GT3 Challenge. Recuerda completar tus 3 prácticas y la vuelta de qualy antes del cierre de 5 minutos.',
        createdAt: 1700000000000,
        isSystem: true,
      },
    ],
    members: [
      { id: 'g1', managerName: 'LorenzoV8', teamName: 'Milano Squadra', country: 'Italia', isPlayer: false, points: 25, wins: 1, podiums: 1, fastestLaps: 0, racesCompleted: 1, teamColor: '#e00600' },
      { id: 'g2', managerName: 'Maxime_FR', teamName: 'Azur GT', country: 'Francia', isPlayer: false, points: 18, wins: 0, podiums: 1, fastestLaps: 1, racesCompleted: 1, teamColor: '#3b82f6' },
      { id: 'g3', managerName: 'Klara_DE', teamName: 'Stuttgart RS', country: 'Alemania', isPlayer: false, points: 15, wins: 0, podiums: 1, fastestLaps: 0, racesCompleted: 1, teamColor: '#f97316' },
      { id: 'g4', managerName: 'HugoPaddock', teamName: 'Barna GT', country: 'España', isPlayer: false, points: 12, wins: 0, podiums: 0, fastestLaps: 0, racesCompleted: 1, teamColor: '#00dce3' },
    ],
  },
  {
    id: 'lg-24h-world',
    name: 'World Endurance 24H',
    description:
      'Prototipos de resistencia con repostaje, relevos de piloto y ciclo completo Día -> Noche. Campeonato de 15 rondas.',
    country: 'Francia',
    scheduleTime: '22:15',
    discipline: 'resistencia' as DisciplineId,
    logoUrl: PRESET_LEAGUE_LOGOS[3].url,
    creatorName: 'PierreLeMans',
    creatorUserId: null,
    inviteCode: 'WEC-2215',
    isPublic: true,
    seasonNumber: 1,
    roundNumber: 4,
    totalRounds: 15,
    nextCircuitId: 'nurburgring_sprint',
    chatMessages: [
      {
        id: 'msg-wec-1',
        userId: 'system',
        username: 'Comisariado FIA Online',
        teamName: 'Dirección de Liga',
        text: 'Bienvenidos a World Endurance 24H. Coordinad aquí estrategias de stints y horarios.',
        createdAt: 1700000000000,
        isSystem: true,
      },
    ],
    members: [
      { id: 'e1', managerName: 'PierreLeMans', teamName: 'Sarthe Proto', country: 'Francia', isPlayer: false, points: 62, wins: 2, podiums: 3, fastestLaps: 1, racesCompleted: 3, teamColor: '#3b82f6' },
      { id: 'e2', managerName: 'Kenji_WEC', teamName: 'Fuji Hypercar', country: 'Japón', isPlayer: false, points: 54, wins: 1, podiums: 2, fastestLaps: 1, racesCompleted: 3, teamColor: '#ef4444' },
      { id: 'e3', managerName: 'Oliver_UK', teamName: 'Britannia Works', country: 'Reino Unido', isPlayer: false, points: 43, wins: 0, podiums: 2, fastestLaps: 0, racesCompleted: 3, teamColor: '#10b981' },
    ],
  },
  {
    id: 'lg-latam-pro',
    name: 'América Latina Open GP',
    description:
      'Liga abierta multijugador de 15 carreras en horario americano. Rivalidades limpias y premios semanales Ranked.',
    country: 'México',
    scheduleTime: '20:00',
    discipline: 'monoplazas' as DisciplineId,
    logoUrl: PRESET_LEAGUE_LOGOS[2].url,
    creatorName: 'ChecoManager',
    creatorUserId: null,
    inviteCode: 'LATAM-20',
    isPublic: true,
    seasonNumber: 1,
    roundNumber: 1,
    totalRounds: 15,
    nextCircuitId: 'barein',
    chatMessages: [
      {
        id: 'msg-lat-1',
        userId: 'system',
        username: 'Comisariado FIA Online',
        teamName: 'Dirección de Liga',
        text: 'Arranca la Temporada 1 de América Latina Open GP (15 carreras · Lunes a Viernes 20:00).',
        createdAt: 1700000000000,
        isSystem: true,
      },
    ],
    members: [
      { id: 'l1', managerName: 'ChecoManager', teamName: 'Azteca F1', country: 'México', isPlayer: false, points: 0, wins: 0, podiums: 0, fastestLaps: 0, racesCompleted: 0, teamColor: '#10b981' },
      { id: 'l2', managerName: 'BetoBrasil', teamName: 'Paulista GP', country: 'Brasil', isPlayer: false, points: 0, wins: 0, podiums: 0, fastestLaps: 0, racesCompleted: 0, teamColor: '#f59e0b' },
      { id: 'l3', managerName: 'SantiARG', teamName: 'Plata Racing', country: 'Argentina', isPlayer: false, points: 0, wins: 0, podiums: 0, fastestLaps: 0, racesCompleted: 0, teamColor: '#00dce3' },
    ],
  },
];

// =========================================================================
// SISTEMA RANKED INTERNACIONAL (CICLOS DE 7 DÍAS)
// =========================================================================
export const RANK_BADGE_URLS = {
  Learner: '/ranks/learner.svg',
  Amateur: '/ranks/amateur.svg',
  Professional: '/ranks/pro.svg',
  King: '/ranks/king.svg',
  GOAT: '/ranks/goat.svg',
  GOAT_S: '/ranks/goat_s.svg',
};

export interface RankTierMeta {
  id: OnlineRankedTier;
  name: string;
  badgeUrl: string;
  accentColor: string;
  promoteCount: number;
  relegateCount: number;
  prizeSummary: string;
}

export const RANK_TIERS_META: RankTierMeta[] = [
  {
    id: 'Learner',
    name: 'Learner',
    badgeUrl: RANK_BADGE_URLS.Learner,
    accentColor: '#34d399',
    promoteCount: 10,
    relegateCount: 0,
    prizeSummary: 'Rango inicial universal (L). Top 10 del ciclo ascienden a Amateur.',
  },
  {
    id: 'Amateur',
    name: 'Amateur',
    badgeUrl: RANK_BADGE_URLS.Amateur,
    accentColor: '#38bdf8',
    promoteCount: 10,
    relegateCount: 3,
    prizeSummary: 'Top 10 se reparten 5M totales · Top 10 suben · Últimos 3 bajan.',
  },
  {
    id: 'Professional',
    name: 'Professional',
    badgeUrl: RANK_BADGE_URLS.Professional,
    accentColor: '#a855f7',
    promoteCount: 10,
    relegateCount: 3,
    prizeSummary: 'Top 10 se reparten 7M totales · Top 10 suben · Últimos 3 bajan.',
  },
  {
    id: 'King',
    name: 'King',
    badgeUrl: RANK_BADGE_URLS.King,
    accentColor: '#f59e0b',
    promoteCount: 10,
    relegateCount: 3,
    prizeSummary: 'Top 5 ganan 7M cada uno · Puestos 6–10 reparten 5M · Top 10 suben.',
  },
  {
    id: 'GOAT',
    name: 'GOAT',
    badgeUrl: RANK_BADGE_URLS.GOAT,
    accentColor: '#fde047',
    promoteCount: 0,
    relegateCount: 3,
    prizeSummary: 'Top 3 del servidor: Icono Cabra exclusivo + 15M c/u · Resto: Rango S · Últimos 3 bajan.',
  },
];

export function getRankBadgeForPlayer(
  tier: OnlineRankedTier,
  positionInTier: number
): string {
  if (tier === 'GOAT') {
    return positionInTier <= 3 ? RANK_BADGE_URLS.GOAT : RANK_BADGE_URLS.GOAT_S;
  }
  return RANK_BADGE_URLS[tier];
}

function splitPoolTop10(totalPoolM: number, rankPos: number): number {
  const weights = [0.22, 0.16, 0.13, 0.11, 0.09, 0.08, 0.07, 0.06, 0.05, 0.03];
  if (rankPos < 1 || rankPos > 10) return 0;
  return Number((totalPoolM * weights[rankPos - 1]).toFixed(2));
}

function splitPool6To10(totalPoolM: number, rankPos: number): number {
  const weights = [0.28, 0.24, 0.2, 0.16, 0.12];
  if (rankPos < 6 || rankPos > 10) return 0;
  return Number((totalPoolM * weights[rankPos - 6]).toFixed(2));
}

export function getWeeklyRankedPrizeM(tier: OnlineRankedTier, rankPos: number): number {
  if (tier === 'Learner') return 0;
  if (tier === 'Amateur') return splitPoolTop10(5, rankPos);
  if (tier === 'Professional') return splitPoolTop10(7, rankPos);
  if (tier === 'King') {
    if (rankPos >= 1 && rankPos <= 5) return 7;
    if (rankPos >= 6 && rankPos <= 10) return splitPool6To10(5, rankPos);
    return 0;
  }
  if (tier === 'GOAT') {
    return rankPos >= 1 && rankPos <= 3 ? 15 : 0;
  }
  return 0;
}

export function computeFairnessScore(wins: number, points: number, races: number): number {
  const effectiveRaces = Math.max(1, Math.min(7, races));
  const winRate = races > 0 ? wins / Math.max(races, 1) : 0;
  return Math.round(wins * 120 + (points / effectiveRaces) * 4 + winRate * 160);
}

const RANKED_BOT_NAMES = [
  'Kaito_GP', 'SofiaApex', 'Lukas_DE', 'Marco_IT', 'LiamRacing', 'ElenaTurbo', 'NunoPT',
  'Victor_FR', 'Hector_ES', 'Chloe_UK', 'Taro_JP', 'Bruno_BR', 'Jonas_SE', 'Sven_NL',
  'Gael_AR', 'Diego_MX', 'Mateus_PT', 'Aina_CAT', 'Oscar_DK', 'Leo_CH', 'Mila_AT',
  'Rafa_COL', 'Theo_BE', 'Yuna_KR',
];

const RANKED_COUNTRIES = [
  'Japón', 'España', 'Alemania', 'Italia', 'Reino Unido', 'Francia', 'Portugal', 'Brasil', 'México', 'Suecia',
];

export function generateInitialRankedPlayers(): RankedServerPlayer[] {
  const list: RankedServerPlayer[] = [];
  const tiers: OnlineRankedTier[] = ['Learner', 'Amateur', 'Professional', 'King', 'GOAT'];

  tiers.forEach((tier, tIdx) => {
    const count = 16;
    for (let i = 0; i < count; i++) {
      const baseWins =
        tIdx === 4
          ? 7 - Math.floor(i / 3)
          : tIdx === 3
            ? 5 - Math.floor(i / 4)
            : Math.max(0, 4 - Math.floor(i / 3));
      const races = Math.max(baseWins + 1, 4 + ((i + tIdx) % 4));
      const pts = baseWins * 25 + (races - baseWins) * (10 + (15 - i) * 0.8);
      const name = `${RANKED_BOT_NAMES[(i + tIdx * 5) % RANKED_BOT_NAMES.length]}_${tIdx + 1}${i + 1}`;
      list.push({
        id: `rk-${tier}-${i}`,
        managerName: name,
        teamName: `${name.split('_')[0]} Motorsport`,
        country: RANKED_COUNTRIES[(i + tIdx * 2) % RANKED_COUNTRIES.length],
        tier,
        weeklyWins: baseWins,
        weeklyPoints: Math.round(pts),
        weeklyRaces: races,
        fairnessScore: computeFairnessScore(baseWins, pts, races),
        isPlayer: false,
      });
    }
  });

  return list;
}

// =========================================================================
// NUEVO MODO ONLINE: SEDE CENTRAL 4 EDIFICIOS, COCHE, PILOTO 1-50 Y SUBASTA 10M
// =========================================================================

export const ONLINE_AUCTION_DURATION_MS = 10 * 60 * 1000; // 10 minutos reales sincronizados

export function getOnlineHqBuildingUpgradeCostM(
  currentLevel: number,
  buildingId: OnlineHQBuildingId
): number {
  const base =
    buildingId === 'inteligencia'
      ? 1.5
      : buildingId === 'tecnologia'
        ? 1.35
        : buildingId === 'entrenamiento'
          ? 1.25
          : 1.3;
  return Number((base * Math.pow(1.135, Math.max(0, currentLevel - 1))).toFixed(2));
}

export function getIntelligencePointsPerRace(inteligenciaLevel: number): number {
  return Math.max(2, 2 + Math.floor((Math.max(1, inteligenciaLevel) - 1) * 0.65));
}

export const INITIAL_ONLINE_HQ_BUILDINGS: OnlineHQBuildingState[] = [
  {
    id: 'inteligencia',
    name: 'Inteligencia',
    subtitle: 'Centro de Datos & Telemetría',
    level: 1,
    maxLevel: 50,
    description:
      'Determina los Puntos de Inteligencia que ganas automáticamente tras cada carrera (sin importar tu resultado) para mejorar cualquier área del coche.',
    bonusText: '+2 P. Inteligencia base tras cada carrera (+0.65/nivel)',
    upgradeCostM: getOnlineHqBuildingUpgradeCostM(1, 'inteligencia'),
  },
  {
    id: 'tecnologia',
    name: 'Tecnología',
    subtitle: 'Batería ERS & Actuador DRS',
    level: 1,
    maxLevel: 50,
    description:
      'Optimiza el sistema DRS y la batería en carrera: reduce la velocidad de descarga de la batería al activarla y eleva el empuje en recta.',
    bonusText: '-4% desgaste batería ERS y +1.5% potencia DRS por nivel',
    upgradeCostM: getOnlineHqBuildingUpgradeCostM(1, 'tecnologia'),
  },
  {
    id: 'entrenamiento',
    name: 'Entrenamiento',
    subtitle: 'Simulador & Centro de Alto Rendimiento',
    level: 1,
    maxLevel: 50,
    description:
      'Acelera el progreso de entrenamiento de tu piloto titular en el área elegida (Conducción, Defensa, Ataque, Mental o Físico).',
    bonusText: '+8% velocidad de entrenamiento por nivel',
    upgradeCostM: getOnlineHqBuildingUpgradeCostM(1, 'entrenamiento'),
  },
  {
    id: 'fiabilidad',
    name: 'Fiabilidad',
    subtitle: 'Fábrica de Reparación Chasis · Motor · Alerones',
    level: 1,
    maxLevel: 50,
    description:
      'Fábrica dedicada a reparar las 3 áreas esenciales del vehículo Online (Chasis, Motor y Alerones) con menor desgaste y coste reducido.',
    bonusText: '-2.5% coste de reparación y menos desgaste por carrera',
    upgradeCostM: getOnlineHqBuildingUpgradeCostM(1, 'fiabilidad'),
  },
];

export interface OnlineCarStatMeta {
  id: OnlineCarStatId;
  label: string;
  description: string;
  accentHex: string;
}

export const ONLINE_CAR_STAT_META: OnlineCarStatMeta[] = [
  { id: 'acceleration', label: 'Aceleración', description: 'Salida de curva lenta y arrancada.', accentHex: '#0284c7' },
  { id: 'braking', label: 'Frenado', description: 'Estabilidad y distancia de frenada tardía.', accentHex: '#e11d48' },
  { id: 'cooling', label: 'Refrigeración', description: 'Control térmico de motor y frenos.', accentHex: '#0d9488' },
  { id: 'aero', label: 'Aerodinámica', description: 'Paso por curva rápida y velocidad con DRS.', accentHex: '#6366f1' },
  { id: 'fuelSaving', label: 'Ahorro de combustible', description: 'Reduce el consumo en litros por vuelta.', accentHex: '#d97706' },
  { id: 'handling', label: 'Conducción', description: 'Agilidad y tracción en cambios de dirección.', accentHex: '#059669' },
  { id: 'reliability', label: 'Fiabilidad', description: 'Resistencia mecánica de Chasis, Motor y Alerones.', accentHex: '#2563eb' },
  { id: 'tyreSaving', label: 'Ahorro de neumáticos', description: 'Menor degradación por vuelta en cada stint.', accentHex: '#ea580c' },
];

export const INITIAL_ONLINE_CAR_STATS: OnlineCarStats = {
  acceleration: 22,
  braking: 20,
  cooling: 19,
  aero: 21,
  fuelSaving: 18,
  handling: 20,
  reliability: 21,
  tyreSaving: 19,
};

export const INITIAL_ONLINE_CAR_PARTS: OnlineCarPart[] = [
  { id: 'chassis', name: 'Chasis', health: 100, repairCostM: 0.75 },
  { id: 'engine', name: 'Motor', health: 100, repairCostM: 0.95 },
  { id: 'wings', name: 'Alerones', health: 100, repairCostM: 0.65 },
];

export const ONLINE_TYRE_SUPPLIERS = ['Pirex Corsa', 'Bridgestone Pro', 'Michi Apex'];
export const ONLINE_FUEL_SUPPLIERS = ['Shell V-Online', 'Petronax Hyper', 'Repsol E-Fuel'];

export function computeOnlineHealthLossPerRace(physicalStat: number): number {
  const clamped = Math.max(1, Math.min(50, physicalStat));
  // Al no haber relevo de piloto en Online, la salud baja muy lento; Físico 50 pierde ~1.6%/carrera, Físico 1 ~5.5%/carrera
  return Number((5.6 - ((clamped - 1) / 49) * 4.0).toFixed(2));
}

export function levelToStars(level1to50: number): number {
  const raw = Math.max(0.5, Math.min(5, (level1to50 / 50) * 5));
  return Math.round(raw * 2) / 2;
}

export function generateOnlineDriver1to50(
  targetLevel?: number,
  seedOffset = 0
): OnlineDriverState {
  const level = Math.max(
    1,
    Math.min(50, targetLevel ?? 6 + Math.floor(Math.random() * 43))
  );
  const clamp50 = (n: number) => Math.max(1, Math.min(50, Math.round(n)));
  const jitter = () => Math.round((Math.random() - 0.5) * 8);

  const first = DRIVER_FIRST[(Math.floor(Math.random() * DRIVER_FIRST.length) + seedOffset) % DRIVER_FIRST.length];
  const last = DRIVER_LAST[(Math.floor(Math.random() * DRIVER_LAST.length) + seedOffset) % DRIVER_LAST.length];
  const nat = NATIONALITIES[(Math.floor(Math.random() * NATIONALITIES.length) + seedOffset) % NATIONALITIES.length];
  const spec = SPECIALTIES[(Math.floor(Math.random() * SPECIALTIES.length) + seedOffset) % SPECIALTIES.length];
  const favCircuitId = ONLINE_CIRCUITS[(seedOffset + level) % ONLINE_CIRCUITS.length].id;

  const skills = {
    talent: clamp50(level + jitter()),
    fastCorners: clamp50(level + jitter()),
    slowCorners: clamp50(level + jitter()),
    defense: clamp50(level + jitter()),
    attack: clamp50(level + jitter()),
  };
  const mental = {
    composure: clamp50(level + jitter()),
    experience: clamp50(level + jitter()),
    focus: clamp50(level + jitter()),
    morale: clamp50(Math.max(24, level + jitter())),
    knowledge: clamp50(level + jitter()),
  };
  const physical = clamp50(level + jitter());

  const avgSkill =
    (skills.talent +
      skills.fastCorners +
      skills.slowCorners +
      skills.defense +
      skills.attack +
      physical) /
    6;
  const computedLevel = clamp50(avgSkill);

  return {
    id: `ondrv-${Date.now()}-${seedOffset}-${Math.floor(Math.random() * 9999)}`,
    name: `${first} ${last}`,
    nationality: nat,
    age: 18 + ((computedLevel + seedOffset) % 15),
    level: computedLevel,
    stars: levelToStars(computedLevel),
    salaryPerRaceM: Number((0.12 + computedLevel * 0.042).toFixed(2)),
    contractRaces: 25,
    specialty: spec,
    favCircuitId,
    skills,
    mental,
    physical,
    health: 96,
    trainingProgressPct: 0,
    activeTrainingArea: 'conduccion',
  };
}

export function createStarterOnlineDriver(username = 'Titular'): OnlineDriverState {
  const base = generateOnlineDriver1to50(14, 2);
  return {
    ...base,
    id: 'ondrv-starter-1',
    name: `${username} Jr.`.slice(0, 26),
    health: 100,
    contractRaces: 25,
    salaryPerRaceM: 0.45,
  };
}

const STAFF_NAMES = [
  'Ismael Rodríguez',
  'Luke Thomas',
  'Thomas Wood',
  'Elena Navarro',
  'Marcello Conti',
  'Claire Dubois',
  'Henrik Lind',
  'Sora Takahashi',
  'Mateus Costa',
  'Nadia Weber',
];

export const STAFF_ROLE_LABELS: Record<OnlineStaffRole, string> = {
  team_principal: 'Jefe de Equipo',
  engineer: 'Ingeniero',
  strategist: 'Estratega',
};

const STAFF_SPECIALTIES: Record<OnlineStaffRole, string[]> = {
  team_principal: ['Negociación salarial', 'Gestión de garaje', 'Cohesión de equipo'],
  engineer: ['Telemetría en vivo', 'Ajuste aerodinámico', 'Fiabilidad híbrida'],
  strategist: ['Undercut agresivo', 'Ventana de lluvia', 'Ahorro de combustible'],
};

export function generateOnlineStaffMember(
  role?: OnlineStaffRole,
  targetLevel?: number,
  seedOffset = 0
): OnlineStaffMember {
  const roles: OnlineStaffRole[] = ['team_principal', 'engineer', 'strategist'];
  const pickedRole = role ?? roles[seedOffset % roles.length];
  const level = Math.max(1, Math.min(50, targetLevel ?? 8 + Math.floor(Math.random() * 41)));
  const name = STAFF_NAMES[(Math.floor(Math.random() * STAFF_NAMES.length) + seedOffset) % STAFF_NAMES.length];
  const nat = NATIONALITIES[(Math.floor(Math.random() * NATIONALITIES.length) + seedOffset) % NATIONALITIES.length];
  const specs = STAFF_SPECIALTIES[pickedRole];

  return {
    id: `onstf-${Date.now()}-${seedOffset}-${Math.floor(Math.random() * 9999)}`,
    name,
    nationality: nat,
    role: pickedRole,
    roleLabel: STAFF_ROLE_LABELS[pickedRole],
    level,
    stars: levelToStars(level),
    salaryPerRaceM: Number((0.08 + level * 0.028).toFixed(2)),
    contractRaces: 25,
    specialty: specs[seedOffset % specs.length],
  };
}

export function createStarterOnlineStaff(): {
  team_principal: OnlineStaffMember;
  engineer: OnlineStaffMember;
  strategist: OnlineStaffMember;
} {
  return {
    team_principal: { ...generateOnlineStaffMember('team_principal', 14, 0), id: 'onstf-init-tp' },
    engineer: { ...generateOnlineStaffMember('engineer', 14, 1), id: 'onstf-init-eng' },
    strategist: { ...generateOnlineStaffMember('strategist', 14, 2), id: 'onstf-init-str' },
  };
}

export function generateOnlineAuctionRound(roundNumber = 1, now = Date.now()): OnlineAuctionState {
  const lots: OnlineAuctionLot[] = [];
  const driverLevels = [10, 18, 26, 34, 42, 48];
  driverLevels.forEach((lvl, idx) => {
    const driver = generateOnlineDriver1to50(
      Math.max(1, Math.min(50, lvl + Math.floor(Math.random() * 5) - 2)),
      idx
    );
    const startBid = Number((0.4 + Math.pow(driver.level, 1.24) * 0.085).toFixed(2));
    lots.push({
      id: `lot-drv-${roundNumber}-${idx}`,
      kind: 'driver',
      driver,
      startingBidM: startBid,
      currentBidM: startBid,
      minNextBidM: Number((startBid + 0.15).toFixed(2)),
      highestBidderUserId: null,
      highestBidderName: null,
      highestBidderTeam: null,
      bidCount: 0,
      bidsHistory: [],
    });
  });

  const staffSpecs: { role: OnlineStaffRole; lvl: number }[] = [
    { role: 'team_principal', lvl: 16 },
    { role: 'engineer', lvl: 28 },
    { role: 'strategist', lvl: 38 },
    { role: 'engineer', lvl: 46 },
    { role: 'strategist', lvl: 20 },
    { role: 'team_principal', lvl: 35 },
  ];
  staffSpecs.forEach((cfg, idx) => {
    const staff = generateOnlineStaffMember(cfg.role, cfg.lvl, idx + 3);
    const startBid = Number((0.25 + Math.pow(staff.level, 1.18) * 0.06).toFixed(2));
    lots.push({
      id: `lot-stf-${roundNumber}-${idx}`,
      kind: 'staff',
      staff,
      startingBidM: startBid,
      currentBidM: startBid,
      minNextBidM: Number((startBid + 0.1).toFixed(2)),
      highestBidderUserId: null,
      highestBidderName: null,
      highestBidderTeam: null,
      bidCount: 0,
      bidsHistory: [],
    });
  });

  return {
    roundNumber,
    startedAt: now,
    endsAt: now + ONLINE_AUCTION_DURATION_MS,
    lots,
  };
}

export function hydrateOnlineProfile(
  raw: Partial<OnlineProfileState> | null | undefined,
  now = Date.now()
): OnlineProfileState {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const src = raw ?? {};
  const safeNum = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  const starterDriver = createStarterOnlineDriver();
  const starterStaff = createStarterOnlineStaff();

  const existingBuildings = Array.isArray(src.hqBuildings) ? src.hqBuildings : [];
  const hqBuildings: OnlineHQBuildingState[] = INITIAL_ONLINE_HQ_BUILDINGS.map((tmpl) => {
    const found = existingBuildings.find((b) => b.id === tmpl.id);
    if (!found) return { ...tmpl };
    const lvl = Math.max(1, Math.min(50, Math.round(safeNum(found.level, 1))));
    return {
      ...tmpl,
      level: lvl,
      upgradeCostM: getOnlineHqBuildingUpgradeCostM(lvl, tmpl.id),
    };
  });

  const existingParts = Array.isArray(src.carParts) ? src.carParts : [];
  const carParts: OnlineCarPart[] = INITIAL_ONLINE_CAR_PARTS.map((tmpl) => {
    const found = existingParts.find((p) => p.id === tmpl.id);
    return found
      ? {
          ...tmpl,
          health: Math.max(0, Math.min(100, safeNum(found.health, 100))),
        }
      : { ...tmpl };
  });

  const rawDriver = src.titularDriver;
  const titularDriver: OnlineDriverState = rawDriver
    ? {
        ...starterDriver,
        ...rawDriver,
        skills: { ...starterDriver.skills, ...(rawDriver.skills ?? {}) },
        mental: { ...starterDriver.mental, ...(rawDriver.mental ?? {}) },
        physical: Math.max(1, Math.min(50, safeNum(rawDriver.physical, starterDriver.physical))),
        health: Math.max(20, Math.min(100, safeNum(rawDriver.health, 100))),
        trainingProgressPct: Math.max(0, Math.min(99.9, safeNum(rawDriver.trainingProgressPct, 0))),
      }
    : starterDriver;

  const carStats: OnlineCarStats = {
    ...INITIAL_ONLINE_CAR_STATS,
    ...(src.carStats ?? {}),
  };

  // En Online un jugador solo puede pertenecer a 1 liga a la vez
  const joinedLeagueIds =
    Array.isArray(src.joinedLeagueIds) && src.joinedLeagueIds.length > 0
      ? [src.joinedLeagueIds[0]]
      : [];
  const activeLeagueId =
    src.activeLeagueId && joinedLeagueIds.includes(src.activeLeagueId)
      ? src.activeLeagueId
      : joinedLeagueIds[0] ?? null;

  const xp = Math.max(0, safeNum(src.onlineXp, 0));
  const levelInfo = computeOnlineLevelProgress(xp);

  return {
    onlineLevel: levelInfo.level,
    onlineXp: xp,
    coins: Math.max(0, safeNum(src.coins, 4)),
    onlineBudgetM: Number(safeNum(src.onlineBudgetM, 8.5).toFixed(2)),
    onlineFama: Math.max(0, safeNum(src.onlineFama, 25)),
    intelligencePoints: Math.max(0, safeNum(src.intelligencePoints, 6)),
    leaguesCreatedCount: Math.max(0, safeNum(src.leaguesCreatedCount, 0)),
    activeLeagueId,
    joinedLeagueIds,
    ownedTrackSkins:
      Array.isArray(src.ownedTrackSkins) && src.ownedTrackSkins.length > 0
        ? src.ownedTrackSkins
        : ['default'],
    equippedTrackSkin: src.equippedTrackSkin ?? 'default',
    ownedHelmets:
      Array.isArray(src.ownedHelmets) && src.ownedHelmets.length > 0
        ? src.ownedHelmets
        : ['default'],
    equippedHelmet: src.equippedHelmet ?? 'default',
    carClass:
      src.carClass === 'gt' || src.carClass === 'resistencia' ? src.carClass : 'monoplazas',
    carStats,
    carParts,
    suppliers: {
      tyreSupplier: src.suppliers?.tyreSupplier || ONLINE_TYRE_SUPPLIERS[0],
      fuelSupplier: src.suppliers?.fuelSupplier || ONLINE_FUEL_SUPPLIERS[0],
    },
    hqBuildings,
    hqModules:
      Array.isArray(src.hqModules) && src.hqModules.length > 0
        ? src.hqModules
        : INITIAL_ONLINE_HQ_MODULES.map((m) => ({ ...m })),
    titularDriver,
    staffActive: {
      team_principal: src.staffActive?.team_principal ?? starterStaff.team_principal,
      engineer: src.staffActive?.engineer ?? starterStaff.engineer,
      strategist: src.staffActive?.strategist ?? starterStaff.strategist,
    },
    staffReserve: Array.isArray(src.staffReserve) ? src.staffReserve : [],
    drivers: Array.isArray(src.drivers) ? src.drivers : [],
    marketPool: Array.isArray(src.marketPool) ? src.marketPool : [],
    activeSponsorId: src.activeSponsorId ?? ONLINE_SPONSORS[0].id,
    sponsorProgressRaces: Math.max(0, safeNum(src.sponsorProgressRaces, 0)),
    rankedTier: src.rankedTier ?? 'Learner',
    weeklyWins: Math.max(0, safeNum(src.weeklyWins, 0)),
    weeklyPoints: Math.max(0, safeNum(src.weeklyPoints, 0)),
    weeklyRaces: Math.max(0, safeNum(src.weeklyRaces, 0)),
    lastCycleClaimAt: safeNum(src.lastCycleClaimAt, now),
    cycleDurationDays: safeNum(src.cycleDurationDays, 7),
    rankedCycleEndsAt: safeNum(src.rankedCycleEndsAt, now + sevenDaysMs),
  };
}

