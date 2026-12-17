import {
  DisciplineId,
  OnlineHQModuleId,
  OnlineHQModuleState,
  OnlineLeague,
  OnlineMarketDriver,
  OnlineRankedTier,
  OnlineSponsorOffer,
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

export interface TrackSkinOffer {
  id: TrackSkinId;
  name: string;
  subtitle: string;
  description: string;
  coinsCost: number;
  famaBonus: number;
  previewGradient: string;
  accentHex: string;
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
  },
];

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
