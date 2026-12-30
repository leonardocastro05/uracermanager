import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  buildWeekendTyreRulesEmail,
  DIFFICULTIES,
  DISCIPLINES_CONFIG,
  EXTRA_CLASS_RIVAL_TEAM,
  generateRotatingMarketIds,
  generateSponsorPool,
  getDisciplineBankruptcyEmail,
  getDisciplineCircuits,
  getDisciplinePostAcceptEmails,
  getRequiredDriverCount,
  getSeasonCalendar,
  getTierAiSkillBoost,
  getWeekendTyreAllocation,
  INITIAL_CAR_PARTS,
  INITIAL_HQ_MODULES,
  isMulticlassRace,
  isSharedCarDiscipline,
  MULTICLASS_GT_TEAMS,
  MULTICLASS_HYP_TEAMS,
  RIVAL_TEAMS_DATA,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  getMaxTierIndex,
  isCategoryUnlocked,
  makeCategoryKey,
} from '../data/progressionTree';
import {
  HELMET_SKINS,
  hydrateOnlineProfile,
  INTELLIGENCE_PACKS,
  MONEY_PACKS,
  ONLINE_SPONSORS,
  REPAIR_PACKS,
  TRACK_SKINS,
} from '../data/onlineData';
import {
  AccountState,
  AppView,
  CarLivery,
  CarPartId,
  CarSetup,
  CommunityRaceRoom,
  DifficultyId,
  DisciplineId,
  DriverImportance,
  GameSettings,
  HelmetSkinId,
  HiredDriver,
  HQModuleId,
  InboxMessage,
  MarketDriver,
  MarketStaff,
  LeagueRaceCancelReason,
  LeagueRaceCarSnapshot,
  LeagueRaceCommandKind,
  LeagueRaceCommandPayload,
  LeagueRaceEvent,
  LeagueRaceResult,
  LeagueRaceSnapshot,
  LeagueRaceStatus,
  LeagueRaceSummary,
  OnlineAuctionState,
  OnlineCarPartId,
  OnlineCarStatId,
  OnlineChatMessage,
  OnlineDriverTrainingArea,
  OnlineHQBuildingId,
  OnlineHQModuleId,
  OnlineLeague,
  OnlineMarketDriver,
  OnlinePodiumSummary,
  OnlinePreRaceStrategy,
  OnlineProfileState,
  OnlineRankedTier,
  PracticeParamFeedback,
  PracticeSessionReport,
  RankedServerPlayer,
  RecentSignupEvent,
  SessionTimesheetRow,
  SetupFeedbackLevel,
  SponsorContract,
  SponsorSlotType,
  StaffImportance,
  StaffRole,
  StandingsDriverEntry,
  StandingsTeamEntry,
  CustomStoryConfig,
  StoryState,
  StoryTab,
  TrackSkinId,
  TyreCompoundId,
} from '../types';

export const SPONSOR_REFRESH_COST_M = 0.25;

const SETTINGS_STORAGE_KEY = 'ms_manager_settings_v2';
const LEGACY_SENSITIVE_STORAGE_KEYS = [
  'ms_manager_account_v2',
  'ms_manager_story_v3',
  'ms_manager_auth_session_v1',
  'ms_manager_users_v1',
  'ms_manager_online_profile_v1',
  'ms_manager_online_leagues_v1',
  'ms_manager_ranked_server_v1',
];

export const DEFAULT_STORY_TEAM_NAME = 'uRacer Racing Team';

const DEFAULT_ACCOUNT: AccountState = {
  username: 'Invitado',
  teamName: DEFAULT_STORY_TEAM_NAME,
  xp: 0,
  level: 1,
  onlineWins: 0,
  onlineRaces: 0,
};

const DEFAULT_SETTINGS: GameSettings = {
  audioEnabled: true,
  musicVolume: 55,
  sfxVolume: 75,
  musicSource: 'rock_synth',
  quality3D: 'media',
  defaultRaceCamera: 'satelite',
  language: 'es',
};

const DEFAULT_LIVERY: CarLivery = {
  primaryColor: '#f59e0b',
  secondaryColor: '#12141c',
  accentColor: '#dc2626',
  number: '27',
  finish: 'carbono',
};

const DEFAULT_ONLINE_LIVERY: CarLivery = {
  primaryColor: '#dc2626',
  secondaryColor: '#12141c',
  accentColor: '#fbbf24',
  number: '11',
  finish: 'brillo',
};

function createFreshOnlineProfile(): OnlineProfileState {
  return hydrateOnlineProfile({}, Date.now());
}

const PTS_TABLE: Record<number, number> = {
  1: 25,
  2: 18,
  3: 15,
  4: 12,
  5: 10,
  6: 8,
  7: 6,
  8: 4,
  9: 2,
  10: 1,
};

function buildInitialStandings(
  teamName: string,
  teamColor: string,
  drivers: HiredDriver[],
  discipline: DisciplineId = 'monoplazas'
): { driverStandings: StandingsDriverEntry[]; teamStandings: StandingsTeamEntry[] } {
  const reqDrivers = getRequiredDriverCount(discipline);
  const driverStandings: StandingsDriverEntry[] = [];
  const teamStandings: StandingsTeamEntry[] = [
    { teamName, teamColor, isPlayer: true, points: 0, wins: 0 },
  ];

  drivers.slice(0, reqDrivers).forEach((d) => {
    driverStandings.push({
      id: d.id,
      name: d.name,
      teamName,
      teamColor,
      isPlayer: true,
      points: 0,
      wins: 0,
      podiums: 0,
    });
  });

  if (drivers.length < reqDrivers) {
    for (let slot = drivers.length + 1; slot <= reqDrivers; slot++) {
      driverStandings.push({
        id: `p${slot}-placeholder`,
        name: `Piloto Titular #${slot}`,
        teamName,
        teamColor,
        isPlayer: true,
        points: 0,
        wins: 0,
        podiums: 0,
      });
    }
  }

  RIVAL_TEAMS_DATA.forEach((rt) => {
    teamStandings.push({
      teamName: rt.team,
      teamColor: rt.primary,
      isPlayer: false,
      points: 0,
      wins: 0,
    });
    rt.drivers.forEach((rd) => {
      driverStandings.push({
        id: rd.id,
        name: rd.name,
        teamName: rt.team,
        teamColor: rt.primary,
        isPlayer: false,
        points: 0,
        wins: 0,
        podiums: 0,
      });
    });
  });

  return { driverStandings, teamStandings };
}

function createStoryState(
  difficulty: DifficultyId,
  discipline: DisciplineId,
  teamName: string,
  options: { tabletUnlocked: boolean; bankruptcyOfferAccepted: boolean }
): StoryState {
  const diff = DIFFICULTIES.find((d) => d.id === difficulty) ?? DIFFICULTIES[1];
  const rep = difficulty === 'simple' ? 50 : difficulty === 'desafiante' ? 38 : 34;
  const fama = difficulty === 'estresante' ? 30 : 38;
  const { driverStandings, teamStandings } = buildInitialStandings(
    teamName,
    DEFAULT_LIVERY.primaryColor,
    [],
    discipline
  );

  const starterOffer = getDisciplineBankruptcyEmail(discipline);
  const initialEmails: InboxMessage[] = options.bankruptcyOfferAccepted
    ? [
        { ...starterOffer, read: true },
        ...getDisciplinePostAcceptEmails(discipline).map((e) => ({ ...e })),
      ]
    : [{ ...starterOffer }];

  const initialMarket = generateRotatingMarketIds({
    seriesTierIndex: 0,
    reputacion: rep,
    hiredDriverIds: [],
    hiredStaffIds: [],
    missingStaffRoles: ['race_engineer', 'tech_engineer', 'strategist'],
    needMoreDrivers: true,
  });

  return {
    initialized: true,
    discipline,
    seriesTierIndex: 0,
    difficulty,
    teamName,
    budgetM: diff.startBudgetM,
    moral: difficulty === 'simple' ? 76 : difficulty === 'desafiante' ? 60 : 54,
    reputacion: rep,
    fama,
    tabletUnlocked: options.tabletUnlocked,
    bankruptcyOfferAccepted: options.bankruptcyOfferAccepted,
    hqModules: INITIAL_HQ_MODULES.map((m) => ({ ...m })),
    carParts: INITIAL_CAR_PARTS.map((p) => ({ ...p })),
    simulatorLevel: 1,
    simulatorXpPct: 0,
    tyreBrandName: null,
    tyreBrandPriceM: 1.25,
    drivers: [],
    staff: {
      race_engineer: null,
      tech_engineer: null,
      strategist: null,
    },
    rosterUnlockedNotified: false,
    tutorialDismissed: !options.bankruptcyOfferAccepted,
    raceSponsor: null,
    objectiveSponsor: null,
    sponsorPool: generateSponsorPool(rep, fama, 0, 0),
    emails: initialEmails,
    weekend: {
      roundIndex: 0,
      phase: 'locked',
      currentSetup: { aero: 50, tyrePressure: 21.5, suspension: 50, gearRatio: 50 },
      p1Score: null,
      p2Score: null,
      p3Score: null,
      practiceReports: [],
      gridPosition: null,
      driver2GridPosition: null,
      tyreStock: getWeekendTyreAllocation(discipline, 0),
    },
    standingsPoints: 0,
    racesCompleted: 0,
    seasonsCompleted: 0,
    seasonEndPendingChoice: false,
    completedCategories: [],
    objectiveFailStreak: 0,
    badResultStreak: 0,
    driverStandings,
    teamStandings,
    roundHistory: [],
    bankrupt: false,
    livery: { ...DEFAULT_LIVERY },
    marketDriverIds: initialMarket.driverIds,
    marketStaffIds: initialMarket.staffIds,
  };
}

const LEGACY_DEFAULT_STORY_NAMES = new Set([
  'Scuderia Apex',
  'Nueva Escudería',
  'uRacer Factory Team',
  'Tu Escudería',
  'Escudería',
]);

function normalizeLoadedStory(
  raw: StoryState | null,
  accountTeamName?: string
): StoryState | null {
  if (!raw) return null;

  const trimmedRawTeam = raw.teamName?.trim() ?? '';
  const trimmedAccountTeam = accountTeamName?.trim() ?? '';
  const shouldNormalizeTeamName =
    !raw.customConfig &&
    (!trimmedRawTeam ||
      LEGACY_DEFAULT_STORY_NAMES.has(trimmedRawTeam) ||
      (trimmedAccountTeam.length > 0 &&
        trimmedRawTeam === trimmedAccountTeam &&
        trimmedRawTeam !== DEFAULT_STORY_TEAM_NAME));
  const resolvedTeamName = shouldNormalizeTeamName ? DEFAULT_STORY_TEAM_NAME : trimmedRawTeam || DEFAULT_STORY_TEAM_NAME;

  const normalizedHq = INITIAL_HQ_MODULES.map((tmpl) => {
    const existing = raw.hqModules?.find((m) => m.id === tmpl.id);
    if (!existing) return { ...tmpl };
    const safeLevel = Math.max(tmpl.id === 'tyres' ? 0 : 1, Math.min(10, existing.level));
    return {
      ...existing,
      maxLevel: 10,
      bonusText: tmpl.bonusText,
      upgradeCostM: safeLevel <= 1 ? tmpl.upgradeCostM : existing.upgradeCostM,
    };
  });

  const hiredDriverIds = (raw.drivers ?? []).map((d) => d.id);
  const hiredStaffIds = [
    raw.staff?.race_engineer?.id,
    raw.staff?.tech_engineer?.id,
    raw.staff?.strategist?.id,
  ].filter((id): id is string => Boolean(id));
  const missingStaffRoles: StaffRole[] = [];
  if (!raw.staff?.race_engineer) missingStaffRoles.push('race_engineer');
  if (!raw.staff?.tech_engineer) missingStaffRoles.push('tech_engineer');
  if (!raw.staff?.strategist) missingStaffRoles.push('strategist');

  const needsMarketBackfill =
    !raw.marketDriverIds?.length || !raw.marketStaffIds?.length;
  const backfilledMarket = needsMarketBackfill
    ? generateRotatingMarketIds({
        seriesTierIndex: raw.seriesTierIndex ?? 0,
        reputacion: raw.reputacion ?? 40,
        hiredDriverIds,
        hiredStaffIds,
        missingStaffRoles,
        needMoreDrivers:
          (raw.drivers?.length ?? 0) < getRequiredDriverCount(raw.discipline),
      })
    : null;

  const baseNormalized: StoryState = {
    ...raw,
    teamName: resolvedTeamName,
    driverStandings: shouldNormalizeTeamName
      ? (raw.driverStandings ?? []).map((ds) =>
          ds.isPlayer ? { ...ds, teamName: resolvedTeamName } : ds
        )
      : raw.driverStandings,
    teamStandings: shouldNormalizeTeamName
      ? (raw.teamStandings ?? []).map((ts) =>
          ts.isPlayer ? { ...ts, teamName: resolvedTeamName } : ts
        )
      : raw.teamStandings,
    roundHistory: shouldNormalizeTeamName
      ? (raw.roundHistory ?? []).map((rh) =>
          rh.winnerTeam === trimmedRawTeam ? { ...rh, winnerTeam: resolvedTeamName } : rh
        )
      : raw.roundHistory,
    hqModules: normalizedHq,
    marketDriverIds: raw.marketDriverIds?.length
      ? raw.marketDriverIds
      : backfilledMarket?.driverIds,
    marketStaffIds: raw.marketStaffIds?.length
      ? raw.marketStaffIds
      : backfilledMarket?.staffIds,
  };

  const expected = getWeekendTyreAllocation(raw.discipline, raw.seriesTierIndex);
  if (!expected) {
    if (!baseNormalized.weekend.tyreStock) return baseNormalized;
    return {
      ...baseNormalized,
      weekend: { ...baseNormalized.weekend, tyreStock: undefined },
    };
  }
  const hasValidStock = Boolean(
    baseNormalized.weekend.tyreStock &&
      typeof baseNormalized.weekend.tyreStock.S === 'number' &&
      typeof baseNormalized.weekend.tyreStock.M === 'number' &&
      typeof baseNormalized.weekend.tyreStock.H === 'number' &&
      typeof baseNormalized.weekend.tyreStock.W === 'number'
  );
  const rulesPrefix = `mail-tyrerules-t${raw.seriesTierIndex}`;
  const hasRulesMail = baseNormalized.emails.some((e) => e.id.startsWith(rulesPrefix));
  const tierLabel =
    DISCIPLINES_CONFIG[raw.discipline]?.tiers[raw.seriesTierIndex]?.name ?? 'Campeonato';
  return {
    ...baseNormalized,
    weekend: {
      ...baseNormalized.weekend,
      tyreStock: hasValidStock ? baseNormalized.weekend.tyreStock : expected,
    },
    emails: hasRulesMail
      ? baseNormalized.emails
      : [
          buildWeekendTyreRulesEmail(
            raw.seriesTierIndex,
            tierLabel,
            expected,
            `Temporada ${raw.seasonsCompleted + 1}`
          ),
          ...baseNormalized.emails,
        ],
  };
}

export function isRosterComplete(story: StoryState | null): boolean {
  if (!story) return false;
  return (
    story.drivers.length === getRequiredDriverCount(story.discipline) &&
    story.staff.race_engineer !== null &&
    story.staff.tech_engineer !== null &&
    story.staff.strategist !== null
  );
}

export function getDriverReleasePayoutM(driver: HiredDriver): number {
  if (driver.marketPriceM <= 0 || driver.id.startsWith('d-acad-')) return 0;
  // Compensación de traspaso/rescisión: 38% base de su cláusula + hasta +17% según contrato vigente (máx 55% para evitar explotar compra-venta)
  const ratio = 0.38 + Math.min(10, Math.max(0, driver.racesRemaining)) * 0.017;
  return Number(
    Math.min(driver.marketPriceM * 0.55, Math.max(0.25, driver.marketPriceM * ratio)).toFixed(2)
  );
}

export function getDriverRenewalFeeM(driver: HiredDriver): number {
  if (driver.tier === 'elite') return 1.4;
  if (driver.tier === 'pro') return 0.95;
  if (driver.tier === 'novato') return 0.6;
  return 0.35;
}

export function getSponsorBuyoutPenaltyM(contract: SponsorContract): number {
  const baseVal =
    contract.slotType === 'race' ? contract.payPerRaceM : contract.objectiveBonusM;
  return Number((baseVal * 3).toFixed(2));
}

export function isTyreBuildingUnlocked(story: StoryState, accountLevel: number): boolean {
  return story.seasonsCompleted >= 1 && accountLevel >= 10;
}

export function evaluateSetupProximity(setup: CarSetup, ideal: CarSetup): {
  score: number;
  aeroDiff: number;
  pressureDiff: number;
  suspensionDiff: number;
  gearDiff: number;
  label: SetupFeedbackLevel;
} {
  const aeroDiff = Math.abs(setup.aero - ideal.aero);
  const pressureDiff = Math.abs(setup.tyrePressure - ideal.tyrePressure) * 14;
  const suspensionDiff = Math.abs(setup.suspension - ideal.suspension);
  const gearDiff = Math.abs(setup.gearRatio - ideal.gearRatio);
  const avgPenalty = (aeroDiff + pressureDiff + suspensionDiff + gearDiff) / 4;
  const score = Math.max(12, Math.min(100, Math.round(100 - avgPenalty * 1.15)));
  const label: SetupFeedbackLevel =
    score >= 90 ? 'ÓPTIMO' : score >= 74 ? 'CERCA' : score >= 52 ? 'LEJOS' : 'MUY LEJOS';
  return { score, aeroDiff, pressureDiff, suspensionDiff, gearDiff, label };
}

function classifyParamStatus(diff: number): SetupFeedbackLevel {
  if (diff <= 4) return 'ÓPTIMO';
  if (diff <= 11) return 'CERCA';
  if (diff <= 22) return 'LEJOS';
  return 'MUY LEJOS';
}

export function buildPracticeSessionReport(
  phase: 'p1' | 'p2' | 'p3',
  setup: CarSetup,
  ideal: CarSetup,
  techBonus: number,
  techStars: number,
  compound: TyreCompoundId = 'M',
  timesheet?: SessionTimesheetRow[]
): PracticeSessionReport {
  const evalRes = evaluateSetupProximity(setup, ideal);
  const finalScore = Math.min(100, evalRes.score + techBonus);
  const finalLabel: SetupFeedbackLevel =
    finalScore >= 90 ? 'ÓPTIMO' : finalScore >= 74 ? 'CERCA' : finalScore >= 52 ? 'LEJOS' : 'MUY LEJOS';

  const aeroStatus = classifyParamStatus(evalRes.aeroDiff);
  const pressureStatus = classifyParamStatus(evalRes.pressureDiff);
  const suspStatus = classifyParamStatus(evalRes.suspensionDiff);
  const gearStatus = classifyParamStatus(evalRes.gearDiff);

  const aeroHint =
    aeroStatus === 'ÓPTIMO'
      ? 'Equilibrio aerodinámico clavado entre recta y curva.'
      : setup.aero < ideal.aero
        ? aeroStatus === 'CERCA'
          ? 'Muy cerca: un punto más de carga daría más apoyo.'
          : 'Falta agarre en curva rápida: pide más carga.'
        : aeroStatus === 'CERCA'
          ? 'Muy cerca: descarga ligeramente para ganar punta.'
          : 'Demasiada resistencia en recta: reduce carga.';

  const pressureHint =
    pressureStatus === 'ÓPTIMO'
      ? 'Temperatura y huella de goma en ventana ideal.'
      : setup.tyrePressure < ideal.tyrePressure
        ? pressureStatus === 'CERCA'
          ? 'Muy cerca: sube un poco la presión para estabilizar.'
          : 'Goma blanda en apoyo lateral: presión demasiado baja.'
        : pressureStatus === 'CERCA'
          ? 'Muy cerca: baja ligeramente la presión.'
          : 'Sobrecalentamiento central: presión demasiado alta.';

  const suspHint =
    suspStatus === 'ÓPTIMO'
      ? 'Paso por pianos y estabilidad en frenada perfectos.'
      : setup.suspension < ideal.suspension
        ? suspStatus === 'CERCA'
          ? 'Muy cerca: endurece un punto la suspensión.'
          : 'Coche algo blando en cambios de dirección: endurece.'
        : suspStatus === 'CERCA'
          ? 'Muy cerca: ablanda ligeramente para traccionar.'
          : 'Rebote excesivo en pianos: suspensión muy rígida.';

  const gearHint =
    gearStatus === 'ÓPTIMO'
      ? 'Escalado de marchas perfecto al final de recta.'
      : setup.gearRatio < ideal.gearRatio
        ? gearStatus === 'CERCA'
          ? 'Muy cerca: alarga un punto la caja de cambios.'
          : 'Llega pronto al corte: relación demasiado corta.'
        : gearStatus === 'CERCA'
          ? 'Muy cerca: acorta ligeramente para acelerar mejor.'
          : 'Poca aceleración saliendo de curvas: marchas muy largas.';

  const params: PracticeParamFeedback[] = [
    {
      key: 'aero',
      label: 'Carga Aerodinámica',
      testedValue: `${setup.aero}%`,
      status: aeroStatus,
      hint: aeroHint,
    },
    {
      key: 'tyrePressure',
      label: 'Presión Neumáticos',
      testedValue: `${setup.tyrePressure.toFixed(1)} PSI`,
      status: pressureStatus,
      hint: pressureHint,
    },
    {
      key: 'suspension',
      label: 'Suspensión',
      testedValue: `${setup.suspension}%`,
      status: suspStatus,
      hint: suspHint,
    },
    {
      key: 'gearRatio',
      label: 'Relación Marchas',
      testedValue: `${setup.gearRatio}%`,
      status: gearStatus,
      hint: gearHint,
    },
  ];

  const engineerNote =
    finalLabel === 'ÓPTIMO'
      ? techStars >= 3.5
        ? 'Telemetría de laboratorio: el monoplaza está listo para exprimir la Qualy.'
        : 'Gran tanda en pista, el piloto se siente muy cómodo con este reglaje.'
      : finalLabel === 'CERCA'
        ? 'Base competitiva. Ajusta los detalles señalados en rojo o ámbar para la siguiente tanda.'
        : 'Reglaje descompensado en pista. Revisa cada parámetro abajo antes de volver a salir.';

  return {
    phase,
    compound,
    setup: { ...setup },
    score: finalScore,
    label: finalLabel,
    params,
    engineerNote,
    timesheet,
  };
}

export interface RaceClassificationRow {
  position: number;
  id: string;
  name: string;
  teamName: string;
  teamColor: string;
  isPlayer: boolean;
  gapSec: number;
  pitStops: number;
  pointsEarned: number;
  dnf?: boolean;
  carClass?: 'HYP' | 'GT';
  classPosition?: number;
  dsqReason?: string;
}

export interface PostRacePressArticle {
  outlet: string;
  headline: string;
  subheadline: string;
  quote: string;
  tone: 'elogio' | 'positivo' | 'neutro' | 'critica' | 'crisis';
  reasons: string[];
}

export interface PostRaceSponsorReport {
  raceSponsorName: string | null;
  raceSponsorPayM: number;
  raceSponsorRemaining: number;
  objectiveSponsorName: string | null;
  objectiveLabel: string | null;
  objectiveTargetPos: number | null;
  objectiveMet: boolean;
  objectiveBonusM: number;
  objectiveRemaining: number;
  failStreak: number;
  sponsorReactionLevel:
    | 'ninguno'
    | 'cumplido'
    | 'advertencia'
    | 'enfado'
    | 'ultimatum'
    | 'rescindido';
  sponsorMessage: string;
  expiredSponsors: string[];
}

export interface RaceCompletionSummary {
  circuitName: string;
  roundNumber: number;
  racePoints: number;
  xpEarned: number;
  prizeM: number;
  sponsorM: number;
  tyreM: number;
  salariesM: number;
  moralDelta: number;
  repDelta: number;
  famaDelta: number;
  avgWearLoss: number;
  seasonFinished: boolean;
  classification: RaceClassificationRow[];
  pressArticle: PostRacePressArticle;
  sponsorReport: PostRaceSponsorReport;
}

interface GameContextValue {
  view: AppView;
  setView: (v: AppView) => void;
  storyTab: StoryTab;
  setStoryTab: (t: StoryTab) => void;
  selectedDiscipline: DisciplineId;
  setSelectedDiscipline: (d: DisciplineId) => void;
  account: AccountState;
  isAuthenticated: boolean;
  introReplayNonce: number;
  settings: GameSettings;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  musicEnergyMode: 'tension' | 'drop' | 'paddock';
  setMusicEnergyMode: (mode: 'tension' | 'drop' | 'paddock') => void;
  loginAccount: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerAccount: (payload: {
    username: string;
    teamName: string;
    email?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logoutAccount: () => void;
  getAdminStatus: () => Promise<{
    hasAdmin: boolean;
    envPasscodeConfigured: boolean;
    envUsernameRequired: boolean;
    isAdmin: boolean;
  } | null>;
  claimAdminAccess: (payload: {
    passcode?: string;
    currentPassword?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  listAdminAccounts: () => Promise<{
    admins: Array<{
      id: string;
      username: string;
      teamName: string;
      level: number;
      xp: number;
      isAdmin: boolean;
    }>;
    envAdmin2Configured: boolean;
  } | null>;
  createSecondaryAdminAccount: (payload: {
    username: string;
    teamName: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; admins?: Array<{
    id: string;
    username: string;
    teamName: string;
    level: number;
    xp: number;
    isAdmin: boolean;
  }> }>;
  story: StoryState | null;
  onlineLivery: CarLivery;
  customizerReturnTarget: 'story_pc' | 'online_mode' | 'main_menu';
  openCarCustomizer: (from: 'story_pc' | 'online_mode' | 'main_menu') => void;
  exitCarCustomizer: () => void;
  updateLivery: (patch: Partial<CarLivery>) => void;
  toast: string | null;
  clearToast: () => void;
  showToast: (msg: string) => void;
  // Story & Tablet Lifecycle
  open2026TabletOffer: () => void;
  unlockTablet: () => void;
  acceptBankruptcyAndStart: (diff: DifficultyId) => void;
  startStoryWithDifficulty: (diff: DifficultyId) => void;
  startCustomStory: (config: CustomStoryConfig) => void;
  continueStory: () => void;
  saveAndExitStory: () => void;
  deleteStoryAndRestart: () => void;
  dismissTutorial: () => void;
  acknowledgeCalendarUnlock: () => void;
  // HQ 3D & Part Durability & Training App
  upgradeHQModule: (moduleId: HQModuleId) => void;
  replaceCarPart: (partId: CarPartId) => void;
  upgradeSimulator: () => void;
  runSimulatorTraining: () => void;
  createTyreBrand: (brandName: string) => void;
  // Roster & Office Market
  hireDriver: (
    driver: MarketDriver,
    salaryPerRaceM: number,
    importance: DriverImportance,
    durationRaces: number,
    seasonGoalBonusM: number
  ) => boolean;
  releaseDriver: (driverId: string) => void;
  renewDriver: (
    driverId: string,
    extraRaces?: number,
    newSalaryM?: number,
    bonusM?: number,
    importance?: DriverImportance
  ) => boolean;
  hireAcademyEmergencyDriver: () => boolean;
  penalizeDriverPatience: (driverId: string, dropAmount: number) => void;
  hireStaff: (
    staff: MarketStaff,
    salaryPerRaceM?: number,
    importance?: StaffImportance,
    durationRaces?: number,
    seasonGoalBonusM?: number
  ) => boolean;
  // Sponsors App & Inbox
  markEmailRead: (id: string) => void;
  signSponsorContract: (offer: SponsorContract) => boolean;
  breakSponsorContract: (slotType: SponsorSlotType) => boolean;
  refreshSponsorOffers: () => void;
  // Weekend & Race & Season Progression
  setWeekendPhase: (phase: StoryState['weekend']['phase']) => void;
  consumeWeekendTyre: (counts: Partial<Record<TyreCompoundId, number>>) => void;
  ensureEmergencyRaceTyres: (minDrySets: number) => void;
  submitPracticeSetup: (
    phase: 'p1' | 'p2' | 'p3',
    setup: CarSetup,
    compound: TyreCompoundId,
    practiceDriverSlot?: 1 | 2 | 3,
    practiceScope?: 'both' | 'p1' | 'p2'
  ) => PracticeSessionReport;
  completeQualy: (p1Grid: number, p2Grid: number, gridResults?: SessionTimesheetRow[]) => void;
  completeStoryRace: (
    p1Pos: number,
    p2Pos: number,
    raceClassification?: {
      id: string;
      name: string;
      teamName: string;
      position: number;
      teamColor?: string;
      gapSec?: number;
      pitStops?: number;
      isPlayer?: boolean;
      dnf?: boolean;
      carClass?: 'HYP' | 'GT';
      classPosition?: number;
      dsqReason?: string;
    }[]
  ) => RaceCompletionSummary;
  resolveSeasonEnd: (
    targetDisciplineOrAscend: DisciplineId | boolean,
    targetTierIndex?: number
  ) => void;
  // Online Completo
  onlineProfile: OnlineProfileState;
  onlineLeagues: OnlineLeague[];
  onlineAuctions: OnlineAuctionState | null;
  communityRooms: CommunityRaceRoom[];
  rankedServerPlayers: RankedServerPlayer[];
  recentSignups: RecentSignupEvent[];
  latestSignupBanner: RecentSignupEvent | null;
  dismissSignupBanner: () => void;
  lastOnlinePodium: OnlinePodiumSummary | null;
  clearOnlinePodium: () => void;
  serverClockOffsetMs: number;
  liveRaceSnapshot: LeagueRaceSnapshot | null;
  liveRaceEvents: LeagueRaceEvent[];
  lastRaceCommandAck: {
    raceId: string;
    clientCmdId: string;
    accepted: boolean;
    seq?: number;
    tick?: number;
    duplicate?: boolean;
    code?: string;
    reason?: string;
    at: number;
  } | null;
  lastRaceFinished: {
    raceId: string;
    leagueId: string;
    result: LeagueRaceResult;
    nextRace?: LeagueRaceSummary | null;
  } | null;
  lastRaceCancelled: {
    raceId: string;
    leagueId: string;
    reason: LeagueRaceCancelReason;
    nextRace?: LeagueRaceSummary | null;
  } | null;
  wsConnected: boolean;
  joinRaceRoom: (raceId: string) => () => void;
  leaveRaceRoom: (raceId: string) => void;
  sendRaceCommand: (
    raceId: string,
    kind: LeagueRaceCommandKind,
    payload?: LeagueRaceCommandPayload
  ) => string | null;
  subscribeLeagueWs: (leagueId: string) => () => void;
  refreshOnlineLeagues: () => Promise<void>;
  fetchLeagueRaceDetail: (
    leagueId: string,
    raceId: string
  ) => Promise<{
    race: LeagueRaceSummary;
    snapshot: LeagueRaceSnapshot | null;
    result: LeagueRaceResult | null;
    serverNowUtc: number;
  } | null>;
  clearLiveRaceState: () => void;
  startCoinCheckout: (packId: string) => Promise<{ ok: boolean; url?: string; error?: string }>;
  startCustomStoryCheckout: () => Promise<{
    ok: boolean;
    url?: string;
    alreadyUnlocked?: boolean;
    error?: string;
  }>;
  startDonationCheckout: (
    amountEur: number
  ) => Promise<{ ok: boolean; url?: string; error?: string }>;
  buyMoneyWithCoins: (packId: string) => Promise<boolean>;
  buyIntelligenceWithCoins: (packId: string) => Promise<boolean>;
  buyRepairWithCoins: (packId: string) => Promise<boolean>;
  unlockTrackSkin: (skinId: TrackSkinId) => Promise<boolean>;
  equipTrackSkin: (skinId: TrackSkinId) => Promise<void>;
  unlockHelmetSkin: (helmetId: HelmetSkinId) => Promise<boolean>;
  equipHelmetSkin: (helmetId: HelmetSkinId) => Promise<void>;
  selectOnlineSponsor: (sponsorId: string) => Promise<void>;
  upgradeOnlineHQ: (moduleId: OnlineHQModuleId) => Promise<void>;
  upgradeOnlineHQBuilding: (buildingId: OnlineHQBuildingId) => Promise<boolean>;
  upgradeOnlineCarStat: (statId: OnlineCarStatId) => Promise<boolean>;
  repairOnlineCarPart: (partId: OnlineCarPartId | 'all') => Promise<boolean>;
  updateOnlineCarConfig: (patch: {
    carClass?: DisciplineId;
    tyreSupplier?: string;
    fuelSupplier?: string;
  }) => Promise<boolean>;
  trainOnlineDriver: (area?: OnlineDriverTrainingArea) => Promise<{
    ok: boolean;
    leveledUpStats?: string[];
  }>;
  healOnlineDriver: (useCoins?: boolean) => Promise<boolean>;
  activateOnlineStaff: (staffId: string) => Promise<boolean>;
  releaseOnlineStaff: (staffId: string) => Promise<boolean>;
  refreshOnlineAuctions: () => Promise<void>;
  placeAuctionBid: (lotId: string, bidAmountM?: number) => Promise<boolean>;
  refreshOnlineMarket: (useCoins?: boolean) => Promise<void>;
  buyOnlineDriver: (driver: OnlineMarketDriver) => Promise<boolean>;
  sellOnlineDriver: (driverId: string) => Promise<void>;
  createOnlineLeague: (payload: {
    name: string;
    description: string;
    country: string;
    scheduleTime: string;
    timezone?: string;
    raceDays?: number[];
    discipline: DisciplineId;
    logoUrl: string;
    calendarCircuitIds?: string[];
  }) => Promise<boolean>;
  joinOnlineLeague: (leagueId: string) => Promise<void>;
  leaveOnlineLeague: (leagueId: string) => Promise<boolean>;
  deleteOnlineLeague: (leagueId: string) => Promise<boolean>;
  selectActiveLeague: (leagueId: string | null) => Promise<void>;
  sendLeagueChat: (leagueId: string, text: string) => Promise<boolean>;
  saveLeagueStrategy: (leagueId: string, strategy: Partial<OnlinePreRaceStrategy>) => Promise<boolean>;
  runLeaguePractice: (
    leagueId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ) => Promise<{ ok: boolean; lapTimeSec?: number; bestLapSec?: number; runsUsed?: number; feedback?: string }>;
  runLeagueQualy: (
    leagueId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ) => Promise<{ ok: boolean; lapTimeSec?: number; gridPosition?: number }>;
  completeOnlineLeagueRace: (
    leagueId: string,
    p1Pos: number,
    p2Pos: number,
    raceClassification?: {
      id: string;
      name: string;
      teamName: string;
      teamColor?: string;
      gapSec?: number;
      position: number;
      dnf?: boolean;
    }[]
  ) => Promise<{
    xpEarned: number;
    newOnlineLevel: number;
    coinsEarned: number;
    prizeM: number;
    podiumSummary?: OnlinePodiumSummary;
  }>;
  refreshCommunityRooms: () => Promise<void>;
  sendCommunityChat: (roomId: string, text: string) => Promise<boolean>;
  saveCommunityStrategy: (roomId: string, strategy: Partial<OnlinePreRaceStrategy>) => Promise<boolean>;
  runCommunityPractice: (
    roomId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ) => Promise<{ ok: boolean; lapTimeSec?: number; bestLapSec?: number; runsUsed?: number; feedback?: string }>;
  runCommunityQualy: (
    roomId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ) => Promise<{ ok: boolean; lapTimeSec?: number; gridPosition?: number }>;
  completeCommunityRace: (
    roomId: string,
    p1Pos: number,
    p2Pos: number,
    raceClassification?: {
      id: string;
      name: string;
      teamName: string;
      teamColor?: string;
      gapSec?: number;
      position: number;
      dnf?: boolean;
    }[]
  ) => Promise<{
    xpEarned: number;
    newOnlineLevel: number;
    prizeM: number;
    podiumSummary?: OnlinePodiumSummary;
  }>;
  subscribeWsRoom: (roomKey: string) => () => void;
  closeOrClaimRankedCycle: () => Promise<{
    ok: boolean;
    error?: string;
    oldTier?: OnlineRankedTier;
    newTier?: OnlineRankedTier;
    rankPos?: number;
    prizeM?: number;
    outcomeLabel?: string;
  }>;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const authTokenRef = useRef<string | null>(null);
  const skipNextSyncRef = useRef(false);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [view, setView] = useState<AppView>('auth');
  const [storyTab, setStoryTab] = useState<StoryTab>('home');
  const [selectedDiscipline, setSelectedDiscipline] = useState<DisciplineId>('monoplazas');
  const [toast, setToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [introReplayNonce, setIntroReplayNonce] = useState(0);
  const [musicEnergyMode, setMusicEnergyMode] = useState<'tension' | 'drop' | 'paddock'>('paddock');

  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GameSettings> & { musicSource?: string };
        const safeSource: GameSettings['musicSource'] =
          parsed.musicSource === 'synth' ? 'synth' : 'rock_synth';
        return {
          ...DEFAULT_SETTINGS,
          audioEnabled:
            typeof parsed.audioEnabled === 'boolean'
              ? parsed.audioEnabled
              : DEFAULT_SETTINGS.audioEnabled,
          musicVolume:
            typeof parsed.musicVolume === 'number' ? parsed.musicVolume : DEFAULT_SETTINGS.musicVolume,
          sfxVolume:
            typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : DEFAULT_SETTINGS.sfxVolume,
          musicSource: safeSource,
          quality3D:
            parsed.quality3D === 'alta'
              ? 'alta'
              : (parsed.quality3D as string) === 'baja' ||
                  (parsed.quality3D as string) === 'rendimiento'
                ? 'baja'
                : 'media',
          defaultRaceCamera: parsed.defaultRaceCamera === 'seguir' ? 'seguir' : 'satelite',
          language: parsed.language === 'en' ? 'en' : 'es',
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [account, setAccount] = useState<AccountState>(DEFAULT_ACCOUNT);
  const [story, setStory] = useState<StoryState | null>(null);
  const [onlineLivery, setOnlineLivery] = useState<CarLivery>({ ...DEFAULT_ONLINE_LIVERY });
  const [onlineProfile, setOnlineProfile] = useState<OnlineProfileState>(() =>
    createFreshOnlineProfile()
  );
  const [onlineLeagues, setOnlineLeagues] = useState<OnlineLeague[]>([]);
  const [onlineAuctions, setOnlineAuctions] = useState<OnlineAuctionState | null>(null);
  const [communityRooms, setCommunityRooms] = useState<CommunityRaceRoom[]>([]);
  const [rankedServerPlayers, setRankedServerPlayers] = useState<RankedServerPlayer[]>([]);
  const [recentSignups, setRecentSignups] = useState<RecentSignupEvent[]>([]);
  const [latestSignupBanner, setLatestSignupBanner] = useState<RecentSignupEvent | null>(null);
  const [lastOnlinePodium, setLastOnlinePodium] = useState<OnlinePodiumSummary | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState<number>(0);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [liveRaceSnapshot, setLiveRaceSnapshot] = useState<LeagueRaceSnapshot | null>(null);
  const [liveRaceEvents, setLiveRaceEvents] = useState<LeagueRaceEvent[]>([]);
  const [lastRaceCommandAck, setLastRaceCommandAck] = useState<{
    raceId: string;
    clientCmdId: string;
    accepted: boolean;
    seq?: number;
    tick?: number;
    duplicate?: boolean;
    code?: string;
    reason?: string;
    at: number;
  } | null>(null);
  const [lastRaceFinished, setLastRaceFinished] = useState<{
    raceId: string;
    leagueId: string;
    result: LeagueRaceResult;
    nextRace?: LeagueRaceSummary | null;
  } | null>(null);
  const [lastRaceCancelled, setLastRaceCancelled] = useState<{
    raceId: string;
    leagueId: string;
    reason: LeagueRaceCancelReason;
    nextRace?: LeagueRaceSummary | null;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const subscribedRoomsRef = useRef<Set<string>>(new Set(['global']));
  const subscribedLeagueIdsRef = useRef<Set<string>>(new Set());
  const activeRaceRoomRef = useRef<string | null>(null);
  const raceCmdCounterRef = useRef<number>(0);

  const [customizerReturnTarget, setCustomizerReturnTarget] = useState<
    'story_pc' | 'online_mode' | 'main_menu'
  >('main_menu');

  // Scrub legacy plaintext credential/save keys from localStorage on boot
  useEffect(() => {
    try {
      LEGACY_SENSITIVE_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const apiRequest = async <T,>(
    url: string,
    init: { method?: string; body?: unknown } = {}
  ): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (authTokenRef.current) {
      headers.Authorization = `Bearer ${authTokenRef.current}`;
    }

    try {
      const res = await fetch(url, {
        method: init.method ?? 'GET',
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status === 401 && authTokenRef.current) {
          authTokenRef.current = null;
          setIsAuthenticated(false);
          setAccount(DEFAULT_ACCOUNT);
          setStory(null);
          setOnlineProfile(createFreshOnlineProfile());
          setRankedServerPlayers([]);
          setView('auth');
        }
        return {
          ok: false,
          status: res.status,
          error:
            typeof json.error === 'string'
              ? json.error
              : 'No se pudo completar la operación en el servidor.',
        };
      }
      return { ok: true, data: json as T };
    } catch {
      return {
        ok: false,
        status: 0,
        error: 'Error de conexión con el servidor. Comprueba tu red e inténtalo de nuevo.',
      };
    }
  };

  // Sync Story, OnlineLivery, and Account XP to external SQLite backend when authenticated
  useEffect(() => {
    if (!isAuthenticated || !authTokenRef.current) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void apiRequest('/api/game/state', {
        method: 'PUT',
        body: {
          story,
          onlineLivery,
          account: { xp: account.xp },
        },
      });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [isAuthenticated, story, onlineLivery, account.xp]);

  // Desbloqueo automático de Neumáticos cuando se cumplen ambas condiciones
  useEffect(() => {
    if (!story) return;
    const tyreMod = story.hqModules.find((m) => m.id === 'tyres');
    const shouldUnlock = isTyreBuildingUnlocked(story, account.level);
    if (tyreMod && !tyreMod.unlocked && shouldUnlock) {
      setStory((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          hqModules: prev.hqModules.map((m) =>
            m.id === 'tyres' ? { ...m, unlocked: true, level: Math.max(1, m.level) } : m
          ),
          emails: [
            {
              id: `mail-tyre-unlock-${Date.now()}`,
              category: 'ingenieria',
              sender: 'Dirección Técnica HQ',
              subject: '¡Edificio de Neumáticos DESBLOQUEADO!',
              body: 'Has completado al menos 1 temporada entera y alcanzado el Nivel 10 de cuenta. Ya puedes construir el Edificio de Neumáticos en el Cuartel General 3D y lanzar tu propia marca comercial al público.',
              timestamp: `Temporada ${prev.seasonsCompleted + 1}`,
              read: false,
            },
            ...prev.emails,
          ],
        };
      });
    }
  }, [account.level, story?.seasonsCompleted, story?.hqModules]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const updateSettings = (patch: Partial<GameSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      musicSource:
        patch.musicSource === 'synth' || patch.musicSource === 'rock_synth'
          ? patch.musicSource
          : prev.musicSource,
    }));
  };

  interface AuthSuccessPayload {
    token: string;
    account: AccountState;
    story: StoryState | null;
    onlineProfile: OnlineProfileState;
    onlineLivery: CarLivery;
    leagues: OnlineLeague[];
    rankedPlayers: RankedServerPlayer[];
    communityRooms?: CommunityRaceRoom[];
    auctions?: OnlineAuctionState;
    serverNow?: number;
    recentSignups?: RecentSignupEvent[];
  }

  const hydrateAuthenticatedSession = (payload: AuthSuccessPayload) => {
    authTokenRef.current = payload.token;
    skipNextSyncRef.current = true;
    setAccount(payload.account);
    setStory(normalizeLoadedStory(payload.story, payload.account.teamName));
    setOnlineProfile(hydrateOnlineProfile(payload.onlineProfile));
    setOnlineLivery(payload.onlineLivery ?? { ...DEFAULT_ONLINE_LIVERY });
    setOnlineLeagues(Array.isArray(payload.leagues) ? payload.leagues : []);
    setOnlineAuctions(payload.auctions ?? null);
    if (typeof payload.serverNow === 'number') {
      setServerClockOffsetMs(payload.serverNow - Date.now());
    }
    setCommunityRooms(payload.communityRooms ?? []);
    setRankedServerPlayers(payload.rankedPlayers ?? []);
    setRecentSignups(payload.recentSignups ?? []);
    setIsAuthenticated(true);
    setView('main_menu');
  };

  const loginAccount = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { ok: false, error: 'Introduce tu usuario y contraseña.' };
    }
    const res = await apiRequest<AuthSuccessPayload>('/api/auth/login', {
      method: 'POST',
      body: { username: cleanUser, password },
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    hydrateAuthenticatedSession(res.data);
    showToast(`Bienvenido de nuevo al paddock, ${res.data.account.username}.`);
    return { ok: true };
  };

  const registerAccount = async (payload: {
    username: string;
    teamName: string;
    email?: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiRequest<AuthSuccessPayload>('/api/auth/register', {
      method: 'POST',
      body: {
        username: payload.username.trim(),
        teamName: payload.teamName.trim(),
        email: payload.email?.trim() || undefined,
        password: payload.password,
      },
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    hydrateAuthenticatedSession(res.data);
    showToast(
      `Escudería ${res.data.account.teamName ?? ''} registrada con éxito. ¡Bienvenido, ${res.data.account.username}!`
    );
    return { ok: true };
  };

  const logoutAccount = () => {
    const tokenToRevoke = authTokenRef.current;
    if (tokenToRevoke) {
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenToRevoke}`,
        },
      }).catch(() => {});
    }
    authTokenRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setAccount(DEFAULT_ACCOUNT);
    setStory(null);
    setOnlineLivery({ ...DEFAULT_ONLINE_LIVERY });
    setOnlineProfile(createFreshOnlineProfile());
    setOnlineLeagues([]);
    setOnlineAuctions(null);
    setCommunityRooms([]);
    setRankedServerPlayers([]);
    setLastOnlinePodium(null);
    setLiveRaceSnapshot(null);
    setLiveRaceEvents([]);
    setLastRaceCommandAck(null);
    setLastRaceFinished(null);
    setLastRaceCancelled(null);
    activeRaceRoomRef.current = null;
    subscribedLeagueIdsRef.current.clear();
    setSettingsOpen(false);
    setIsAuthenticated(false);
    setIntroReplayNonce((n) => n + 1);
    setView('auth');
    showToast('Sesión cerrada correctamente.');
  };

  const getAdminStatus = async () => {
    if (!isAuthenticated || !authTokenRef.current) return null;
    const res = await apiRequest<{
      hasAdmin: boolean;
      envPasscodeConfigured: boolean;
      envUsernameRequired: boolean;
      isAdmin: boolean;
    }>('/api/admin/status');
    return res.ok ? res.data : null;
  };

  const claimAdminAccess = async (payload: {
    passcode?: string;
    currentPassword?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiRequest<Omit<AuthSuccessPayload, 'token'>>('/api/admin/claim', {
      method: 'POST',
      body: payload,
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    skipNextSyncRef.current = true;
    setAccount(res.data.account);
    setStory(normalizeLoadedStory(res.data.story, res.data.account.teamName));
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    setOnlineLivery(res.data.onlineLivery ?? { ...DEFAULT_ONLINE_LIVERY });
    setOnlineLeagues(Array.isArray(res.data.leagues) ? res.data.leagues : []);
    setOnlineAuctions(res.data.auctions ?? null);
    setCommunityRooms(res.data.communityRooms ?? []);
    if (typeof res.data.serverNow === 'number') {
      setServerClockOffsetMs(res.data.serverNow - Date.now());
    }
    setRankedServerPlayers(res.data.rankedPlayers ?? []);
    showToast('Acceso Admin activado. Modo Online desbloqueado.');
    return { ok: true };
  };

  const listAdminAccounts = async () => {
    if (!isAuthenticated || !authTokenRef.current || !account.isAdmin) return null;
    const res = await apiRequest<{
      admins: Array<{
        id: string;
        username: string;
        teamName: string;
        level: number;
        xp: number;
        isAdmin: boolean;
      }>;
      envAdmin2Configured: boolean;
    }>('/api/admin/accounts');
    return res.ok ? res.data : null;
  };

  const createSecondaryAdminAccount = async (payload: {
    username: string;
    teamName: string;
    password: string;
  }) => {
    const res = await apiRequest<{
      created: {
        id: string;
        username: string;
        teamName: string;
        level: number;
        xp: number;
        isAdmin: boolean;
      };
      admins: Array<{
        id: string;
        username: string;
        teamName: string;
        level: number;
        xp: number;
        isAdmin: boolean;
      }>;
    }>('/api/admin/accounts', {
      method: 'POST',
      body: payload,
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    showToast(`Cuenta admin "${res.data.created.username}" creada.`);
    return { ok: true, admins: res.data.admins };
  };

  const addAccountXp = (amount: number) => {
    setAccount((prev) => {
      const totalXp = prev.xp + amount;
      const newLevel = Math.floor(totalXp / 100) + 1;
      return { ...prev, xp: totalXp, level: newLevel };
    });
  };

  const openCarCustomizer = (from: 'story_pc' | 'online_mode' | 'main_menu') => {
    setCustomizerReturnTarget(from);
    setView('car_customizer');
  };

  const exitCarCustomizer = () => {
    if (customizerReturnTarget === 'online_mode') {
      setView('online_mode');
    } else if (customizerReturnTarget === 'story_pc' && story) {
      setView('story_pc');
    } else {
      setView('main_menu');
    }
  };

  const updateLivery = (patch: Partial<CarLivery>) => {
    const editingStory =
      (view === 'story_pc' || (view === 'car_customizer' && customizerReturnTarget === 'story_pc')) &&
      Boolean(story);
    if (editingStory) {
      setStory((prev) => (prev ? { ...prev, livery: { ...prev.livery, ...patch } } : prev));
    } else {
      setOnlineLivery((prev) => ({ ...prev, ...patch }));
    }
  };

  const open2026TabletOffer = () => {
    const teamName = DEFAULT_STORY_TEAM_NAME;
    const pending = createStoryState('desafiante', selectedDiscipline, teamName, {
      tabletUnlocked: false,
      bankruptcyOfferAccepted: false,
    });
    setStory(pending);
    setStoryTab('home');
    setView('story_pc');
  };

  const unlockTablet = () => {
    setStory((prev) => (prev ? { ...prev, tabletUnlocked: true } : prev));
  };

  const acceptBankruptcyAndStart = (diff: DifficultyId) => {
    const teamName = DEFAULT_STORY_TEAM_NAME;
    const fresh = createStoryState(diff, selectedDiscipline, teamName, {
      tabletUnlocked: true,
      bankruptcyOfferAccepted: true,
    });
    setStory(fresh);
    setStoryTab('home');
    setView('story_pc');
    showToast(`¡Control aceptado! Tablet OS inicializada (${diff.toUpperCase()}).`);
  };

  const startStoryWithDifficulty = (diff: DifficultyId) => {
    acceptBankruptcyAndStart(diff);
  };

  const startCustomStory = (config: CustomStoryConfig) => {
    const cleanName = config.teamName.trim().slice(0, 32) || DEFAULT_STORY_TEAM_NAME;
    const discCfg = DISCIPLINES_CONFIG[config.discipline];
    const maxTierIdx = Math.max(0, (discCfg?.tiers.length ?? 1) - 1);
    const tierIdx = Math.max(0, Math.min(maxTierIdx, Math.round(config.startingTierIndex)));
    const budgetM = Math.max(1, Math.min(250, Number(config.startingBudgetM) || 20));
    const moral = Math.max(20, Math.min(100, Math.round(config.startingMoral)));
    const reputacion = Math.max(10, Math.min(95, Math.round(config.startingReputation)));
    const aiSkillOffset = Math.max(-8, Math.min(10, Math.round(config.aiSkillOffset)));

    const sanitized: CustomStoryConfig = {
      teamName: cleanName,
      discipline: config.discipline,
      startingTierIndex: tierIdx,
      startingBudgetM: budgetM,
      aiSkillOffset,
      baseDifficulty: config.baseDifficulty,
      startingMoral: moral,
      startingReputation: reputacion,
    };

    const base = createStoryState(sanitized.baseDifficulty, sanitized.discipline, cleanName, {
      tabletUnlocked: true,
      bankruptcyOfferAccepted: true,
    });
    const customMarket = generateRotatingMarketIds({
      seriesTierIndex: tierIdx,
      reputacion,
      hiredDriverIds: [],
      hiredStaffIds: [],
      missingStaffRoles: ['race_engineer', 'tech_engineer', 'strategist'],
      needMoreDrivers: true,
    });
    const customStory: StoryState = {
      ...base,
      teamName: cleanName,
      seriesTierIndex: tierIdx,
      budgetM,
      moral,
      reputacion,
      fama: Math.max(15, Math.min(90, Math.round(reputacion * 0.9))),
      sponsorPool: generateSponsorPool(reputacion, Math.round(reputacion * 0.9), tierIdx, 0),
      weekend: {
        ...base.weekend,
        tyreStock: getWeekendTyreAllocation(sanitized.discipline, tierIdx),
      },
      marketDriverIds: customMarket.driverIds,
      marketStaffIds: customMarket.staffIds,
      customConfig: sanitized,
    };
    setSelectedDiscipline(sanitized.discipline);
    setStory(customStory);
    setStoryTab('home');
    setView('story_pc');
    showToast(`Historia personalizada "${cleanName}" iniciada.`);
  };

  const continueStory = () => {
    if (story) {
      setStoryTab(story.bankruptcyOfferAccepted ? 'home' : 'inbox');
      setView('story_pc');
    } else {
      setView('category_select');
    }
  };

  const saveAndExitStory = () => {
    if (story && authTokenRef.current) {
      void apiRequest('/api/game/state', {
        method: 'PUT',
        body: { story, onlineLivery, account: { xp: account.xp } },
      });
      showToast('Tablet OS, progreso y telemetría guardados en servidor.');
    }
    setView('main_menu');
  };

  const deleteStoryAndRestart = () => {
    setStory(null);
    if (authTokenRef.current) {
      void apiRequest('/api/game/state', {
        method: 'PUT',
        body: { story: null, onlineLivery, account: { xp: account.xp } },
      });
    }
    setView('category_select');
    showToast('Partida eliminada. Elige disciplina para iniciar de nuevo.');
  };

  const dismissTutorial = () => {
    setStory((prev) => (prev ? { ...prev, tutorialDismissed: true } : prev));
  };

  const acknowledgeCalendarUnlock = () => {
    setStory((prev) =>
      prev
        ? {
            ...prev,
            rosterUnlockedNotified: true,
            weekend: {
              ...prev.weekend,
              phase: prev.weekend.phase === 'locked' ? 'p1' : prev.weekend.phase,
            },
          }
        : prev
    );
  };

  const upgradeHQModule = (moduleId: HQModuleId) => {
    if (!story) return;
    const mod = story.hqModules.find((m) => m.id === moduleId);
    if (!mod) return;
    if (moduleId === 'tyres' && !isTyreBuildingUnlocked(story, account.level) && !mod.unlocked) {
      showToast('El Edificio de Neumáticos requiere 1 temporada completa y Nivel 10 de cuenta.');
      return;
    }
    if (!mod.unlocked) return;
    if (mod.level >= mod.maxLevel) {
      showToast(`${mod.name} ya está al nivel máximo.`);
      return;
    }
    if (story.budgetM < mod.upgradeCostM) {
      showToast(`Presupuesto insuficiente (necesitas €${mod.upgradeCostM.toFixed(2)}M).`);
      return;
    }

    setStory((prev) => {
      if (!prev) return prev;
      const updated = prev.hqModules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              level: m.level + 1,
              upgradeCostM: Number((m.upgradeCostM * 1.22).toFixed(2)),
            }
          : m
      );
      return {
        ...prev,
        budgetM: Number((prev.budgetM - mod.upgradeCostM).toFixed(2)),
        reputacion: Math.min(100, prev.reputacion + 2),
        hqModules: updated,
      };
    });
    showToast(`${mod.name} ampliado a Nivel ${mod.level + 1}.`);
  };

  const replaceCarPart = (partId: CarPartId) => {
    if (!story) return;
    const part = story.carParts.find((p) => p.id === partId);
    if (!part) return;
    if (part.health >= 98) {
      showToast(`${part.name} ya se encuentra prácticamente nuevo.`);
      return;
    }
    if (story.budgetM < part.replaceCostM) {
      showToast(`Saldo insuficiente para comprar pieza nueva (€${part.replaceCostM.toFixed(2)}M).`);
      return;
    }

    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        budgetM: Number((prev.budgetM - part.replaceCostM).toFixed(2)),
        carParts: prev.carParts.map((p) => (p.id === partId ? { ...p, health: 100 } : p)),
      };
    });
    showToast(`Pieza nueva montada: ${part.name} restaurado al 100% de vida.`);
  };

  const upgradeSimulator = () => {
    if (!story) return;
    const cost = 3.2 * story.simulatorLevel;
    if (story.simulatorLevel >= 5) {
      showToast('El Simulador de Entrenamiento ya está al nivel máximo.');
      return;
    }
    if (story.budgetM < cost) {
      showToast(`Presupuesto insuficiente (€${cost.toFixed(1)}M requeridos).`);
      return;
    }
    const nextLvl = story.simulatorLevel + 1;
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        budgetM: Number((prev.budgetM - cost).toFixed(2)),
        simulatorLevel: nextLvl,
      };
    });
    showToast(`Simulador mejorado a Nivel ${nextLvl}.`);
  };

  const runSimulatorTraining = () => {
    if (!story) return;
    if (story.drivers.length === 0) {
      showToast('Contrata al menos un piloto antes de usar la app Entrenamiento.');
      return;
    }
    const cost = 0.6;
    if (story.budgetM < cost) {
      showToast('Saldo insuficiente para sesión de entrenamiento (€0.6M).');
      return;
    }
    const gain =
      story.difficulty === 'simple'
        ? story.simulatorLevel + 1
        : story.difficulty === 'desafiante'
          ? story.simulatorLevel
          : Math.max(1, Math.ceil(story.simulatorLevel * 0.7));

    setStory((prev) => {
      if (!prev) return prev;
      const updatedDrivers = prev.drivers.map((d) => {
        const cap = d.potential;
        const nextAttack = Math.min(cap, d.attack + gain);
        const nextDef = Math.min(cap, d.defense + gain);
        const nextPress = Math.min(cap, d.press + gain);
        const nextPace = Math.min(cap, d.pace + Math.ceil(gain * 0.65));
        const nextLevel = Math.min(
          cap,
          Math.round((nextAttack + nextDef + nextPress + nextPace) / 4)
        );
        return {
          ...d,
          attack: nextAttack,
          defense: nextDef,
          press: nextPress,
          pace: nextPace,
          level: Math.max(d.level, nextLevel),
        };
      });
      return {
        ...prev,
        budgetM: Number((prev.budgetM - cost).toFixed(2)),
        drivers: updatedDrivers,
      };
    });
    showToast(`Entrenamiento completado (+${gain} atributos hasta el límite de potencial).`);
  };

  const createTyreBrand = (brandName: string) => {
    if (!story) return;
    const clean = brandName.trim();
    if (!clean) return;
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tyreBrandName: clean,
        reputacion: Math.min(100, prev.reputacion + 6),
        fama: Math.min(100, prev.fama + 8),
      };
    });
    showToast(`Marca de neumáticos "${clean}" lanzada al mercado comercial.`);
  };

  const hireDriver = (
    driver: MarketDriver,
    salaryPerRaceM: number,
    importance: DriverImportance,
    durationRaces: number,
    seasonGoalBonusM: number
  ) => {
    if (!story) return false;
    const maxDrivers = getRequiredDriverCount(story.discipline);
    if (story.drivers.length >= maxDrivers) {
      showToast(`Ya tienes ${maxDrivers} pilotos titulares. Rescinde uno antes de fichar.`);
      return false;
    }
    if (story.drivers.some((d) => d.id === driver.id)) {
      showToast('Este piloto ya forma parte de tu plantilla.');
      return false;
    }
    if (story.budgetM < driver.marketPriceM) {
      showToast(`Presupuesto insuficiente (€${driver.marketPriceM.toFixed(2)}M requeridos).`);
      return false;
    }

    const hired: HiredDriver = {
      ...driver,
      salaryPerRaceM,
      racesRemaining: durationRaces,
      contractTotalRaces: durationRaces,
      seasonGoalBonusM,
      importance,
    };

    setStory((prev) => {
      if (!prev) return prev;
      const nextDrivers = [...prev.drivers, hired];
      const alreadyInStandings = prev.driverStandings.some((e) => e.id === hired.id);
      let assigned = alreadyInStandings;
      // Sincronizar placeholders en clasificación de pilotos sin duplicar IDs
      const mappedStandings = prev.driverStandings.map((entry) => {
        if (assigned) return entry;
        if (
          entry.isPlayer &&
          (entry.id === 'p1-placeholder' ||
            entry.id === 'p2-placeholder' ||
            entry.id === 'p3-placeholder')
        ) {
          assigned = true;
          return { ...entry, id: hired.id, name: hired.name };
        }
        return entry;
      });
      if (!assigned) {
        mappedStandings.push({
          id: hired.id,
          name: hired.name,
          teamName: prev.teamName,
          teamColor: prev.livery.primaryColor,
          isPlayer: true,
          points: 0,
          wins: 0,
          podiums: 0,
        });
      }
      const seenStandingIds = new Set<string>();
      const nextStandings = mappedStandings.filter((e) => {
        if (seenStandingIds.has(e.id)) return false;
        seenStandingIds.add(e.id);
        return true;
      });

      const next: StoryState = {
        ...prev,
        budgetM: Number((prev.budgetM - driver.marketPriceM).toFixed(2)),
        drivers: nextDrivers,
        driverStandings: nextStandings,
      };
      if (isRosterComplete(next) && next.weekend.phase === 'locked') {
        next.weekend = { ...next.weekend, phase: 'p1' };
      }
      return next;
    });
    showToast(`¡${driver.name} ha firmado como ${importance} por ${durationRaces} carreras!`);
    return true;
  };

  const releaseDriver = (driverId: string) => {
    if (!story) return;
    const target = story.drivers.find((d) => d.id === driverId);
    if (!target) return;
    const payoutM = getDriverReleasePayoutM(target);

    setStory((prev) => {
      if (!prev) return prev;
      const releasedIdx = prev.drivers.findIndex((d) => d.id === driverId);
      const placeholderId =
        releasedIdx === 2
          ? 'p3-placeholder'
          : releasedIdx === 1
            ? 'p2-placeholder'
            : 'p1-placeholder';
      const placeholderName =
        releasedIdx === 2
          ? 'Piloto Titular #3'
          : releasedIdx === 1
            ? 'Piloto Titular #2'
            : 'Piloto Titular #1';
      return {
        ...prev,
        budgetM: Number((prev.budgetM + payoutM).toFixed(2)),
        drivers: prev.drivers.filter((d) => d.id !== driverId),
        driverStandings: prev.driverStandings.map((entry) =>
          entry.id === driverId &&
          entry.points === 0 &&
          entry.wins === 0 &&
          entry.podiums === 0
            ? { ...entry, id: placeholderId, name: placeholderName }
            : entry
        ),
      };
    });
    showToast(
      payoutM > 0
        ? `${target.name} rescindido/traspasado (+€${payoutM.toFixed(2)}M recuperados en caja).`
        : `${target.name} liberado de la plantilla.`
    );
  };

  const renewDriver = (
    driverId: string,
    extraRaces = 6,
    newSalaryM?: number,
    bonusM?: number,
    importance?: DriverImportance
  ): boolean => {
    if (!story) return false;
    const target = story.drivers.find((d) => d.id === driverId);
    if (!target) return false;
    const cost = getDriverRenewalFeeM(target);
    const projectedBudget = Number((story.budgetM - cost).toFixed(2));
    if (projectedBudget < -3.5) {
      showToast(
        `Crédito insuficiente para renovar (€${cost.toFixed(2)}M; límite de descubierto -€3.50M). Rescinde un piloto para hacer caja.`
      );
      return false;
    }
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        budgetM: Number((prev.budgetM - cost).toFixed(2)),
        drivers: prev.drivers.map((d) =>
          d.id === driverId
            ? {
                ...d,
                racesRemaining: d.racesRemaining + extraRaces,
                contractTotalRaces: d.contractTotalRaces + extraRaces,
                salaryPerRaceM: newSalaryM ?? d.salaryPerRaceM,
                seasonGoalBonusM: bonusM ?? d.seasonGoalBonusM,
                importance: importance ?? d.importance,
                patience: Math.min(100, d.patience + 18),
              }
            : d
        ),
      };
    });
    showToast(
      projectedBudget < 0
        ? `Renovado (+${extraRaces} carreras) a crédito (-€${Math.abs(projectedBudget).toFixed(2)}M en saldo).`
        : `Contrato renovado (+${extraRaces} carreras y +18% paciencia).`
    );
    return true;
  };

  const hireAcademyEmergencyDriver = (): boolean => {
    if (!story) return false;
    const maxDrivers = getRequiredDriverCount(story.discipline);
    if (story.drivers.length >= maxDrivers) {
      showToast(`Ya tienes ${maxDrivers} pilotos titulares en tu plantilla.`);
      return false;
    }
    const academyNames = ['Lucas Serrano', 'Mateo Vidal', 'Chloe Martin', 'Kenji Mori'];
    const usedNames = new Set(story.drivers.map((d) => d.name));
    const pickedName =
      academyNames.find((n) => !usedNames.has(n)) ?? `Joven Promesa #${story.drivers.length + 1}`;
    const academyDriver: HiredDriver = {
      id: `d-acad-${Date.now()}`,
      name: pickedName,
      nationality: 'ESP',
      age: 18,
      stars: 1.5,
      tier: 'formativo',
      level: 56,
      potential: 74,
      marketPriceM: 0,
      salaryPerRaceM: 0.08,
      attack: 56,
      defense: 55,
      press: 62,
      pace: 56,
      patience: 92,
      specialty: 'Piloto de cantera sin coste de fichaje',
      racesRemaining: 8,
      contractTotalRaces: 8,
      seasonGoalBonusM: 0.25,
      importance: 'SEGUNDO PILOTO',
    };

    setStory((prev) => {
      if (!prev) return prev;
      const nextDrivers = [...prev.drivers, academyDriver];
      let assigned = false;
      const mappedStandings = prev.driverStandings.map((entry) => {
        if (assigned) return entry;
        if (
          entry.isPlayer &&
          (entry.id === 'p1-placeholder' ||
            entry.id === 'p2-placeholder' ||
            entry.id === 'p3-placeholder')
        ) {
          assigned = true;
          return { ...entry, id: academyDriver.id, name: academyDriver.name };
        }
        return entry;
      });
      if (!assigned) {
        mappedStandings.push({
          id: academyDriver.id,
          name: academyDriver.name,
          teamName: prev.teamName,
          teamColor: prev.livery.primaryColor,
          isPlayer: true,
          points: 0,
          wins: 0,
          podiums: 0,
        });
      }
      const next: StoryState = {
        ...prev,
        drivers: nextDrivers,
        driverStandings: mappedStandings,
      };
      if (isRosterComplete(next) && next.weekend.phase === 'locked') {
        next.weekend = { ...next.weekend, phase: 'p1' };
      }
      return next;
    });
    showToast(`${pickedName} promocionado desde la Academia (€0.00M fichaje).`);
    return true;
  };

  const penalizeDriverPatience = (driverId: string, dropAmount: number) => {
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        drivers: prev.drivers.map((d) =>
          d.id === driverId
            ? { ...d, patience: Math.max(5, Math.round(d.patience - dropAmount)) }
            : d
        ),
      };
    });
  };

  const hireStaff = (
    staff: MarketStaff,
    salaryPerRaceM?: number,
    importance: StaffImportance = 'ESPECIALISTA TITULAR',
    durationRaces = 12,
    seasonGoalBonusM = 0.5
  ) => {
    if (!story) return false;
    if (story.budgetM < staff.signingFeeM) {
      showToast(`Saldo insuficiente (€${staff.signingFeeM.toFixed(2)}M requeridos).`);
      return false;
    }

    const signedStaff: MarketStaff = {
      ...staff,
      salaryPerRaceM: salaryPerRaceM ?? staff.salaryPerRaceM,
      importance,
      racesRemaining: durationRaces,
      seasonGoalBonusM,
    };

    setStory((prev) => {
      if (!prev) return prev;
      const next: StoryState = {
        ...prev,
        budgetM: Number((prev.budgetM - staff.signingFeeM).toFixed(2)),
        staff: {
          ...prev.staff,
          [staff.role]: signedStaff,
        },
      };
      if (isRosterComplete(next) && next.weekend.phase === 'locked') {
        next.weekend = { ...next.weekend, phase: 'p1' };
      }
      return next;
    });
    showToast(`${staff.name} contratado como ${staff.roleLabel} (${importance}).`);
    return true;
  };

  const markEmailRead = (id: string) => {
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        emails: prev.emails.map((m) => (m.id === id ? { ...m, read: true } : m)),
      };
    });
  };

  const signSponsorContract = (offer: SponsorContract): boolean => {
    if (!story) return false;
    if (story.reputacion < offer.minReputation) {
      showToast(
        `${offer.brandName} exige Reputación ${offer.minReputation}+ (actual: ${story.reputacion}).`
      );
      return false;
    }

    const existing =
      offer.slotType === 'race' ? story.raceSponsor : story.objectiveSponsor;
    const penaltyM = existing ? getSponsorBuyoutPenaltyM(existing) : 0;

    if (penaltyM > 0 && story.budgetM < penaltyM) {
      showToast(
        `No puedes pagar la penalización 3x (€${penaltyM.toFixed(2)}M) para romper el contrato de ${existing!.brandName}.`
      );
      return false;
    }

    setStory((prev) => {
      if (!prev) return prev;
      const nextBudget = Number((prev.budgetM - penaltyM).toFixed(2));
      const newPool = generateSponsorPool(
        prev.reputacion,
        prev.fama,
        prev.seriesTierIndex,
        prev.seasonsCompleted
      );
      return {
        ...prev,
        budgetM: nextBudget,
        raceSponsor: offer.slotType === 'race' ? { ...offer } : prev.raceSponsor,
        objectiveSponsor:
          offer.slotType === 'objective' ? { ...offer } : prev.objectiveSponsor,
        objectiveFailStreak:
          offer.slotType === 'objective' ? 0 : prev.objectiveFailStreak ?? 0,
        sponsorPool: newPool,
      };
    });

    if (penaltyM > 0) {
      showToast(
        `Contrato anterior rescindido (-€${penaltyM.toFixed(2)}M penalización 3x). Firmado con ${offer.brandName}.`
      );
    } else {
      showToast(`Acuerdo comercial firmado con ${offer.brandName}.`);
    }
    return true;
  };

  const breakSponsorContract = (slotType: SponsorSlotType): boolean => {
    if (!story) return false;
    const existing = slotType === 'race' ? story.raceSponsor : story.objectiveSponsor;
    if (!existing) return false;
    const penaltyM = getSponsorBuyoutPenaltyM(existing);
    if (story.budgetM < penaltyM) {
      showToast(
        `Saldo insuficiente para pagar la cláusula 3x (€${penaltyM.toFixed(2)}M).`
      );
      return false;
    }
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        budgetM: Number((prev.budgetM - penaltyM).toFixed(2)),
        raceSponsor: slotType === 'race' ? null : prev.raceSponsor,
        objectiveSponsor: slotType === 'objective' ? null : prev.objectiveSponsor,
      };
    });
    showToast(
      `Contrato con ${existing.brandName} cancelado (-€${penaltyM.toFixed(2)}M de penalización 3x).`
    );
    return true;
  };

  const refreshSponsorOffers = () => {
    if (!story) return;
    if (story.budgetM < SPONSOR_REFRESH_COST_M) {
      showToast(
        `Saldo insuficiente para buscar nuevas ofertas (€${SPONSOR_REFRESH_COST_M.toFixed(2)}M requeridos).`
      );
      return;
    }
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        budgetM: Number((prev.budgetM - SPONSOR_REFRESH_COST_M).toFixed(2)),
        sponsorPool: generateSponsorPool(
          prev.reputacion,
          prev.fama,
          prev.seriesTierIndex,
          prev.seasonsCompleted
        ),
      };
    });
    showToast(
      `Nuevas ofertas recibidas según tu prestigio (-€${SPONSOR_REFRESH_COST_M.toFixed(2)}M).`
    );
  };

  const setWeekendPhase = (phase: StoryState['weekend']['phase']) => {
    setStory((prev) =>
      prev ? { ...prev, weekend: { ...prev.weekend, phase } } : prev
    );
  };

  const consumeWeekendTyre = (counts: Partial<Record<TyreCompoundId, number>>) => {
    setStory((prev) => {
      if (!prev?.weekend.tyreStock) return prev;
      const stock = { ...prev.weekend.tyreStock };
      (Object.keys(counts) as TyreCompoundId[]).forEach((cmp) => {
        const amt = counts[cmp] ?? 0;
        if (amt > 0) {
          stock[cmp] = Math.max(0, (stock[cmp] ?? 0) - amt);
        }
      });
      return {
        ...prev,
        weekend: {
          ...prev.weekend,
          tyreStock: stock,
        },
      };
    });
  };

  const ensureEmergencyRaceTyres = (minDrySets: number) => {
    setStory((prev) => {
      if (!prev?.weekend.tyreStock) return prev;
      const stock = { ...prev.weekend.tyreStock };
      const totalDry = (stock.S ?? 0) + (stock.M ?? 0) + (stock.H ?? 0);
      if (totalDry >= minDrySets) return prev;
      stock.H = (stock.H ?? 0) + (minDrySets - totalDry);
      return {
        ...prev,
        weekend: {
          ...prev.weekend,
          tyreStock: stock,
        },
      };
    });
  };

  const submitPracticeSetup = (
    phase: 'p1' | 'p2' | 'p3',
    setup: CarSetup,
    compound: TyreCompoundId,
    practiceDriverSlot: 1 | 2 | 3 = 1,
    practiceScope: 'both' | 'p1' | 'p2' = 'both'
  ): PracticeSessionReport => {
    const disc = story?.discipline ?? 'monoplazas';
    const isGT = disc === 'gt';
    const isSinglePracticeDriver = isSharedCarDiscipline(disc);
    const isGTDiv1 = isGT && (story?.seriesTierIndex ?? 0) === 0;
    const activeCalendar = getSeasonCalendar(disc, story?.seriesTierIndex ?? 0);
    const circuit =
      activeCalendar[(story?.weekend.roundIndex ?? 0) % activeCalendar.length];
    const effectiveSetup = isGTDiv1 ? { ...circuit.idealSetup } : setup;
    const effectiveCompound: TyreCompoundId =
      isGTDiv1 && compound !== 'W' ? 'H' : compound;
    const techBonus = story?.staff.tech_engineer
      ? Math.round((story.staff.tech_engineer.rating - 55) / 6)
      : 0;
    const techStars = story?.staff.tech_engineer?.stars ?? 1.5;
    const evalRes = evaluateSetupProximity(effectiveSetup, circuit.idealSetup);
    const phaseIdx = phase === 'p1' ? 1 : phase === 'p2' ? 2 : 3;
    const baseSec = circuit.baseLapSec ?? 82.4;

    const getLvl = (id: string) => story?.hqModules.find((m) => m.id === id)?.level ?? 1;
    const hqPaceDelta =
      (getLvl('engine') - 1) * 0.1 +
      (getLvl('front_wing') - 1) * 0.07 +
      (getLvl('rear_wing') - 1) * 0.07;

    const rawRows: Omit<SessionTimesheetRow, 'position' | 'gapSec'>[] = [];

    const p1 = story?.drivers[0];
    const p2 = story?.drivers[1];
    const p3 = story?.drivers[2];
    const effectiveSlot: 1 | 2 | 3 = isSinglePracticeDriver
      ? practiceDriverSlot
      : practiceScope === 'p2'
        ? 2
        : 1;
    const runSingleOpenWheel = !isSinglePracticeDriver && practiceScope !== 'both';
    const selectedDriver =
      effectiveSlot === 3 ? (p3 ?? p1) : effectiveSlot === 2 ? (p2 ?? p1) : (p1 ?? p2);
    const playerColor = story?.livery.primaryColor ?? '#00dce3';
    const teamLabel = story?.teamName ?? DEFAULT_STORY_TEAM_NAME;

    const compPaceSec = (c: TyreCompoundId) => -TYRE_COMPOUND_META[c].paceBonus * 42;

    const p1SkillDelta = ((p1?.pace ?? 74) - 76) * 0.085;
    const p2SkillDelta = ((p2?.pace ?? 71) - 76) * 0.085;
    const setupDelta = (84 - evalRes.score) * 0.036;

    if (isSinglePracticeDriver || runSingleOpenWheel) {
      const selSkillDelta = ((selectedDriver?.pace ?? 74) - 76) * 0.085;
      rawRows.push({
        id: selectedDriver?.id ?? `player-${effectiveSlot}`,
        name: selectedDriver?.name ?? `Piloto ${effectiveSlot}`,
        teamName: teamLabel,
        teamColor: playerColor,
        compound: effectiveCompound,
        lapTimeSec: Number(
          (baseSec + 0.56 + setupDelta - selSkillDelta - hqPaceDelta + compPaceSec(effectiveCompound)).toFixed(3)
        ),
        isPlayer: true,
      });
    } else {
      rawRows.push({
        id: p1?.id ?? 'player-1',
        name: p1?.name ?? 'Piloto 1',
        teamName: teamLabel,
        teamColor: playerColor,
        compound: effectiveCompound,
        lapTimeSec: Number(
          (baseSec + 0.55 + setupDelta - p1SkillDelta - hqPaceDelta + compPaceSec(effectiveCompound)).toFixed(3)
        ),
        isPlayer: true,
      });

      rawRows.push({
        id: p2?.id ?? 'player-2',
        name: p2?.name ?? 'Piloto 2',
        teamName: teamLabel,
        teamColor: playerColor,
        compound: effectiveCompound,
        lapTimeSec: Number(
          (baseSec + 0.85 + setupDelta - p2SkillDelta - hqPaceDelta + compPaceSec(effectiveCompound)).toFixed(3)
        ),
        isPlayer: true,
      });
    }

    const aiCompounds: TyreCompoundId[] = isGTDiv1 ? ['H'] : ['S', 'M', 'H'];
    const tierAiBoost = getTierAiSkillBoost(story?.seriesTierIndex ?? 0);
    const customAiPracticeMod = story?.customConfig
      ? -(story.customConfig.aiSkillOffset * 0.085)
      : story?.difficulty === 'desafiante'
        ? -0.22
        : 0;
    RIVAL_TEAMS_DATA.forEach((rt, tIdx) => {
      rt.drivers.forEach((drv, dIdx) => {
        const aiComp = aiCompounds[(tIdx + dIdx + phaseIdx) % aiCompounds.length];
        const aiSkillDelta = (drv.skill + tierAiBoost - 76) * 0.085;
        const microVar = (((tIdx * 7 + dIdx * 3 + phaseIdx * 5) % 9) - 4) * 0.045;
        rawRows.push({
          id: drv.id,
          name: drv.name,
          teamName: rt.team,
          teamColor: rt.primary,
          compound: aiComp,
          lapTimeSec: Number(
            (baseSec + 0.65 - aiSkillDelta + compPaceSec(aiComp) + microVar + customAiPracticeMod).toFixed(3)
          ),
          isPlayer: false,
        });
      });
    });

    rawRows.sort((a, b) => a.lapTimeSec - b.lapTimeSec);
    const bestLap = rawRows[0].lapTimeSec;
    const timesheet: SessionTimesheetRow[] = rawRows.map((row, idx) => ({
      ...row,
      position: idx + 1,
      gapSec: idx === 0 ? 0 : Number((row.lapTimeSec - bestLap).toFixed(3)),
    }));

    const baseReport = buildPracticeSessionReport(
      phase,
      effectiveSetup,
      circuit.idealSetup,
      techBonus,
      techStars,
      effectiveCompound,
      timesheet
    );

    // XP de práctica hacia Simulador y Potencial de los pilotos participantes
    const simXpGainPct = isGTDiv1 ? 16 : 8 + (evalRes.score >= 85 ? 2 : 0);
    const driverXpGainPct = isGTDiv1 ? 30 : 20 + (evalRes.score >= 88 ? 4 : 0);

    const testedDriverIds =
      isSinglePracticeDriver || runSingleOpenWheel
        ? selectedDriver?.id
          ? [selectedDriver.id]
          : []
        : [p1?.id, p2?.id].filter((id): id is string => Boolean(id));
    const testedDriverLabel =
      isSinglePracticeDriver || runSingleOpenWheel
        ? selectedDriver?.name ?? `Piloto ${effectiveSlot}`
        : `${p1?.name ?? 'Piloto 1'} y ${p2?.name ?? 'Piloto 2'}`;

    const prevSimLvl = story?.simulatorLevel ?? 1;
    const rawNextSimXp = (story?.simulatorXpPct ?? 0) + simXpGainPct;
    const simLeveledUp = prevSimLvl < 5 && rawNextSimXp >= 100;
    const nextSimLvl = simLeveledUp ? Math.min(5, prevSimLvl + 1) : prevSimLvl;
    const nextSimXp =
      nextSimLvl >= 5 ? Math.min(100, rawNextSimXp) : rawNextSimXp % 100;

    const potentialLeveledNames: string[] = [];
    const nextDriversPreview = (story?.drivers ?? []).map((d) => {
      if (!testedDriverIds.includes(d.id)) return d;
      if (d.potential >= 99) return { ...d, practiceXpPct: 100 };
      const sumXp = (d.practiceXpPct ?? 0) + driverXpGainPct;
      if (sumXp >= 100) {
        potentialLeveledNames.push(d.name);
        return {
          ...d,
          potential: Math.min(99, d.potential + 1),
          practiceXpPct: sumXp % 100,
        };
      }
      return { ...d, practiceXpPct: sumXp };
    });

    const setsConsumed = isSinglePracticeDriver || runSingleOpenWheel ? 1 : 2;

    const report: PracticeSessionReport = {
      ...(isGTDiv1
        ? {
            ...baseReport,
            engineerNote:
              'División 1 Turismos: setup homologado fijo para toda la parrilla. Concéntrate en el consumo de combustible, la salud de tu dupla y las ventanas de relevo.',
          }
        : baseReport),
      testedDriverIds,
      testedDriverLabel,
      simulatorXpGainPct: simXpGainPct,
      simulatorLeveledUp: simLeveledUp,
      driverXpGainPct,
      potentialLeveledNames,
    };

    if (story) {
      setStory((prev) => {
        if (!prev) return prev;
        const nextPhase = isGTDiv1
          ? 'qualy'
          : phase === 'p1'
            ? 'p2'
            : phase === 'p2'
              ? 'p3'
              : 'qualy';
        const prevReports = (prev.weekend.practiceReports ?? []).filter((r) => r.phase !== phase);
        const nextTyreStock = prev.weekend.tyreStock
          ? {
              ...prev.weekend.tyreStock,
              [effectiveCompound]: Math.max(
                0,
                (prev.weekend.tyreStock[effectiveCompound] ?? 0) - setsConsumed
              ),
            }
          : undefined;
        return {
          ...prev,
          simulatorLevel: nextSimLvl,
          simulatorXpPct: nextSimXp,
          drivers: nextDriversPreview,
          weekend: {
            ...prev.weekend,
            currentSetup: effectiveSetup,
            phase: nextPhase,
            p1Score: phase === 'p1' ? report.score : prev.weekend.p1Score,
            p2Score: isGTDiv1
              ? report.score
              : phase === 'p2'
                ? report.score
                : prev.weekend.p2Score,
            p3Score: isGTDiv1
              ? report.score
              : phase === 'p3'
                ? report.score
                : prev.weekend.p3Score,
            practiceReports: [...prevReports, report],
            tyreStock: nextTyreStock,
          },
        };
      });
      const potToast =
        potentialLeveledNames.length > 0
          ? ` ¡+1 POTENCIAL para ${potentialLeveledNames.join(' y ')}!`
          : '';
      const simToast = simLeveledUp ? ` ¡Simulador subió a Nivel ${nextSimLvl}!` : '';
      showToast(
        isGTDiv1
          ? `Práctica Única completada (${effectiveCompound}). +${simXpGainPct}% Sim · +${driverXpGainPct}% XP.${potToast}${simToast}`
          : `${phase.toUpperCase()} completada (${report.score}%). +${simXpGainPct}% Sim · +${driverXpGainPct}% XP.${potToast}${simToast}`
      );
    }

    return report;
  };

  const completeQualy = (p1Grid: number, p2Grid: number, gridResults?: SessionTimesheetRow[]) => {
    setStory((prev) => {
      if (!prev) return prev;
      const isShared = isSharedCarDiscipline(prev.discipline);
      return {
        ...prev,
        weekend: {
          ...prev.weekend,
          phase: 'qualy_done',
          gridPosition: p1Grid,
          driver2GridPosition: isShared ? p1Grid : p2Grid,
          gridResults,
        },
      };
    });
    showToast(
      story?.discipline === 'resistencia'
        ? `Clasificación Resistencia finalizada: P${p1Grid} en clase con el prototipo compartido.`
        : story?.discipline === 'gt'
          ? `Clasificación GT finalizada: P${p1Grid} en parrilla con el coche compartido.`
          : `Clasificación finalizada: P${p1Grid} y P${p2Grid} en parrilla.`
    );
  };

  const completeStoryRace = (
    p1Pos: number,
    p2Pos: number,
    raceClassification?: {
      id: string;
      name: string;
      teamName: string;
      position: number;
      teamColor?: string;
      gapSec?: number;
      pitStops?: number;
      isPlayer?: boolean;
      dnf?: boolean;
      carClass?: 'HYP' | 'GT';
      classPosition?: number;
      dsqReason?: string;
    }[]
  ): RaceCompletionSummary => {
    const diff =
      DIFFICULTIES.find((d) => d.id === (story?.difficulty ?? 'desafiante')) ?? DIFFICULTIES[1];
    const disc = story?.discipline ?? 'monoplazas';
    const tierIdx = story?.seriesTierIndex ?? 0;
    const disciplineMeta = DISCIPLINES_CONFIG[disc];
    const tierMeta = disciplineMeta.tiers[tierIdx] ?? disciplineMeta.tiers[0];
    const isStress = story?.difficulty === 'estresante';
    const isSimple = story?.difficulty === 'simple';

    const isShared = isSharedCarDiscipline(disc);
    const isMulti = isMulticlassRace(disc, tierIdx);
    const playerClass: 'HYP' | 'GT' = disc === 'gt' ? 'GT' : 'HYP';

    const playerRow = raceClassification?.find((rc) => rc.isPlayer);
    const playerDnf = Boolean(raceClassification?.some((rc) => rc.isPlayer && rc.dnf));
    const playerDsq = Boolean(raceClassification?.some((rc) => rc.isPlayer && rc.dsqReason));
    const evalPos = isMulti ? playerRow?.classPosition ?? p1Pos : p1Pos;
    const bestPos = isShared ? evalPos : Math.min(p1Pos, p2Pos);
    const posSummaryText = isShared ? `P${evalPos}` : `P${p1Pos} y P${p2Pos}`;
    const posSlashText = isShared ? `P${evalPos}` : `P${p1Pos} / P${p2Pos}`;

    const xpEarned = Math.round(
      diff.baseXpPerRace * (!playerDnf && !playerDsq && evalPos <= 10 ? 1.25 : 1.0)
    );
    addAccountXp(xpEarned);

    const racePoints = isShared
      ? playerDnf || playerDsq
        ? 0
        : PTS_TABLE[evalPos] ?? 0
      : (PTS_TABLE[p1Pos] ?? 0) + (PTS_TABLE[p2Pos] ?? 0);
    const diffMoneyMult = isSimple ? 1.3 : isStress ? 0.82 : 0.94;

    const prizeM = Number(
      (
        (Math.max(1, 21 - evalPos) * 0.24 + (racePoints > 0 ? 1.4 : 0.35)) *
        diffMoneyMult *
        tierMeta.prizeMultiplier
      ).toFixed(2)
    );

    const raceSp = story?.raceSponsor ?? null;
    const objSp = story?.objectiveSponsor ?? null;
    const objectiveMet = !playerDsq && (objSp ? bestPos <= objSp.targetPos : bestPos <= 12);

    const raceSpPay = raceSp ? Number((raceSp.payPerRaceM * diffMoneyMult).toFixed(2)) : 0;
    const objSpPay =
      objSp && objectiveMet ? Number((objSp.objectiveBonusM * diffMoneyMult).toFixed(2)) : 0;
    const sponsorM = Number((raceSpPay + objSpPay).toFixed(2));

    const prevObjFailStreak = story?.objectiveFailStreak ?? 0;
    const nextObjFailStreak = objSp ? (objectiveMet ? 0 : prevObjFailStreak + 1) : 0;
    const prevBadStreak = story?.badResultStreak ?? 0;
    const nextBadStreak = bestPos > 12 ? prevBadStreak + 1 : 0;

    const tyreMod = story?.hqModules.find((m) => m.id === 'tyres');
    const tyreM =
      story?.tyreBrandName && tyreMod?.unlocked
        ? Number((story.tyreBrandPriceM * (1 + tyreMod.level * 0.16)).toFixed(2))
        : 0;

    const salariesM = story
      ? Number(
          (
            story.drivers.reduce((acc, d) => acc + d.salaryPerRaceM, 0) +
            (story.staff.race_engineer?.salaryPerRaceM ?? 0) +
            (story.staff.tech_engineer?.salaryPerRaceM ?? 0) +
            (story.staff.strategist?.salaryPerRaceM ?? 0)
          ).toFixed(2)
        )
      : 0;

    const currentRound = story?.weekend.roundIndex ?? 0;
    const activeCalendar = getSeasonCalendar(
      story?.discipline ?? 'monoplazas',
      story?.seriesTierIndex ?? 0
    );
    const circuit = activeCalendar[currentRound % activeCalendar.length];
    const teamLabel = story?.teamName ?? DEFAULT_STORY_TEAM_NAME;
    const leadDriverName = story?.drivers[0]?.name ?? 'Piloto 1';

    // Evaluación mediática y consecuencias naturales en Moral, Reputación y Fama
    let pressTone: PostRacePressArticle['tone'] = 'neutro';
    if (bestPos <= 3) {
      pressTone = 'elogio';
    } else if (bestPos <= 10 && (!objSp || objectiveMet)) {
      pressTone = 'positivo';
    } else if ((!objSp && bestPos <= 12) || (objSp && objectiveMet && bestPos <= 14)) {
      pressTone = 'neutro';
    } else if (nextObjFailStreak >= 2 || nextBadStreak >= 2 || bestPos >= 16) {
      pressTone = 'crisis';
    } else {
      pressTone = 'critica';
    }

    let moralDelta =
      bestPos <= 3
        ? 8
        : bestPos <= 10
          ? 5
          : bestPos <= 12
            ? 1
            : isStress
              ? -6
              : isSimple
                ? -2
                : -4;
    let repDelta =
      bestPos <= 3
        ? 6
        : bestPos <= 6
          ? 4
          : bestPos <= 10
            ? 2
            : bestPos <= 12
              ? 0
              : isStress
                ? -5
                : isSimple
                  ? -1
                  : -3;
    let famaDelta =
      bestPos <= 3 ? 8 : bestPos <= 10 ? 4 : bestPos <= 12 ? 0 : isStress ? -5 : -2;

    const pressReasons: string[] = [];

    if (pressTone === 'elogio') {
      moralDelta += 2;
      repDelta += 2;
      famaDelta += 3;
      pressReasons.push(`Portadas elogiosas tras lograr podio/victoria (P${bestPos}) en ${circuit.name}.`);
    } else if (pressTone === 'positivo') {
      pressReasons.push(`Crónica favorable por sumar puntos sólidos en ${circuit.name}.`);
    } else if (pressTone === 'neutro') {
      pressReasons.push(`Valoración discreta de la prensa tras terminar ${posSummaryText}.`);
    } else if (pressTone === 'critica') {
      moralDelta -= isStress ? 4 : 2;
      repDelta -= isStress ? 3 : 2;
      famaDelta -= isStress ? 4 : 2;
      pressReasons.push(
        `Ataque de la prensa en ${circuit.name} por finalizar ${posSummaryText} sin cumplir expectativas.`
      );
    } else if (pressTone === 'crisis') {
      moralDelta -= isStress ? 6 : 4;
      repDelta -= isStress ? 5 : 3;
      famaDelta -= isStress ? 6 : 3;
      pressReasons.push(
        `Titulares muy duros cuestionando al muro (${nextBadStreak >= 2 ? `${nextBadStreak} carreras seguidas sin ritmo` : `resultado P${bestPos}`}).`
      );
    }

    let sponsorReactionLevel: PostRaceSponsorReport['sponsorReactionLevel'] = 'ninguno';
    let sponsorMessage =
      'No tienes patrocinador por objetivos activo. Firma uno en Patrocinadores para obtener primas extra.';

    if (objSp) {
      if (objectiveMet) {
        sponsorReactionLevel = 'cumplido';
        moralDelta += 2;
        repDelta += 1;
        famaDelta += 1;
        sponsorMessage = `${objSp.brandName} celebra el cumplimiento de "${objSp.objectiveLabel}" (P${bestPos}) y transfiere €${objSpPay.toFixed(2)}M.`;
        pressReasons.push(`Objetivo cumplido con ${objSp.brandName} (+€${objSpPay.toFixed(2)}M).`);
      } else if (nextObjFailStreak === 1) {
        sponsorReactionLevel = 'advertencia';
        moralDelta -= 1;
        repDelta -= 1;
        sponsorMessage = `${objSp.brandName} expresa su malestar: pedía ${objSp.objectiveLabel} y vuestro mejor coche fue P${bestPos}. Exigen reacción inmediata.`;
        pressReasons.push(`1.er incumplimiento con ${objSp.brandName} (aviso comercial).`);
      } else if (nextObjFailStreak === 2) {
        sponsorReactionLevel = 'enfado';
        moralDelta -= 3;
        repDelta -= 3;
        famaDelta -= isStress ? 4 : 2;
        sponsorMessage = `ENFADO DE ${objSp.brandName}: 2.ª carrera consecutiva fallando "${objSp.objectiveLabel}". Envían correo metiendo presión directa.`;
        pressReasons.push(`2º fallo seguido con ${objSp.brandName}: presión directa sobre el equipo.`);
      } else {
        if (isStress) {
          sponsorReactionLevel = 'rescindido';
          moralDelta -= 5;
          repDelta -= 6;
          famaDelta -= 6;
          sponsorMessage = `CONTRATO RESCINDIDO: Tras ${nextObjFailStreak} fiascos seguidos, ${objSp.brandName} rompe el acuerdo unilateralmente por bajo rendimiento.`;
          pressReasons.push(`Ruptura unilateral de ${objSp.brandName} tras ${nextObjFailStreak} fallos seguidos.`);
        } else {
          sponsorReactionLevel = 'ultimatum';
          moralDelta -= 4;
          repDelta -= 5;
          famaDelta -= 3;
          sponsorMessage = `ULTIMÁTUM FINAL DE ${objSp.brandName}: ${nextObjFailStreak} carreras seguidas incumpliendo. Si no cambia la dinámica, cortarán el grifo.`;
          pressReasons.push(`Ultimátum comercial de ${objSp.brandName} (${nextObjFailStreak} fallos seguidos).`);
        }
      }
    }

    const outlets = [
      'Motorsport Tribune',
      'Paddock Confidencial',
      'La Gaceta del Motor',
      'Apex Press Internacional',
    ];
    const pressOutlet = outlets[currentRound % outlets.length];

    let pressHeadline = `${teamLabel} cumple el expediente en ${circuit.name}`;
    let pressSubheadline = `Actuación correcta con ${leadDriverName} en ${posSummaryText} al caer la bandera a cuadros.`;
    let pressQuote = `"No fue un día brillante, pero sumamos datos útiles para la próxima cita." — Rueda de prensa post-GP`;

    if (playerDsq) {
      pressHeadline = `SANCIÓN EN ${circuit.name.toUpperCase()}: ${teamLabel} descalificado por relevo obligatorio`;
      pressSubheadline = `Dirección de Carrera excluye el prototipo al no rodar los 3 pilotos titulares en pista durante la carrera de resistencia.`;
      pressQuote = `"El reglamento exige que los 3 pilotos completen relevo en pista; fallo grave del muro." — ${pressOutlet}`;
    } else if (pressTone === 'elogio') {
      pressHeadline = `¡Golpe de autoridad de ${teamLabel} en ${circuit.name}!`;
      pressSubheadline = `El muro acierta de pleno y lleva el coche al P${bestPos}, desatando euforia en el paddock y entre patrocinadores.`;
      pressQuote = `"Hoy el equipo ejecutó cada parada y cada relevo como candidatos reales al título." — ${pressOutlet}`;
    } else if (pressTone === 'positivo') {
      pressHeadline = `${teamLabel} suma puntos valiosos en ${circuit.name}`;
      pressSubheadline = `Solidez estratégica que deja a la escudería bien posicionada en la zona noble (${posSlashText}).`;
      pressQuote = `"Hay margen de mejora, pero la dirección técnica va por el camino correcto." — ${pressOutlet}`;
    } else if (pressTone === 'critica') {
      pressHeadline = `Duras críticas contra ${teamLabel} tras otro GP decepcionante en ${circuit.name}`;
      pressSubheadline =
        objSp && !objectiveMet
          ? `Acabar en ${posSummaryText} incumple el contrato con ${objSp.brandName} y abre grietas sobre la gestión de carrera.`
          : `Sin ritmo ni respuesta desde boxes, el equipo se queda fuera de la pelea (${posSlashText}).`;
      pressQuote = `"Con esta gestión de pista y este desgaste es imposible convencer a nadie en el paddock." — Columna de opinión, ${pressOutlet}`;
    } else if (pressTone === 'crisis') {
      pressHeadline = `CRISIS ABIERTA EN ${teamLabel.toUpperCase()}: La prensa señala al mánager tras el fiasco de ${circuit.name}`;
      pressSubheadline =
        nextObjFailStreak >= 2 && objSp
          ? `${nextObjFailStreak} carreras seguidas fallando ante ${objSp.brandName}. Los patrocinadores pierden la paciencia y el proyecto pierde credibilidad.`
          : `Desplome hasta ${posSlashText} que dispara la presión interna, hunde la moral del garaje y daña la imagen pública.`;
      pressQuote = `"O el muro reacciona de inmediato o perderán patrocinadores, moral y prestigio esta misma temporada." — Editorial urgente, ${pressOutlet}`;
    }

    const pressArticle: PostRacePressArticle = {
      outlet: pressOutlet,
      headline: pressHeadline,
      subheadline: pressSubheadline,
      quote: pressQuote,
      tone: pressTone,
      reasons: pressReasons,
    };

    // Desgaste de piezas mitigado por Zona de Fiabilidad + Ingeniero Técnico
    const reliabilityLvl =
      story?.hqModules.find((m) => m.id === 'reliability')?.level ?? 1;
    const techRating = story?.staff.tech_engineer?.rating ?? 60;
    const enduranceMult = story?.discipline === 'resistencia' ? 1.25 : 1.0;
    const diffWearMult = isStress ? 1.22 : isSimple ? 0.78 : 1.0;
    const wearMitigation = Math.max(
      0.3,
      1 - (reliabilityLvl - 1) * 0.068 - ((techRating - 55) / 45) * 0.25
    );
    const basePartWear = 13.5 * enduranceMult * diffWearMult * wearMitigation;
    const avgWearLoss = Number(basePartWear.toFixed(1));

    const seasonFinished = currentRound + 1 >= activeCalendar.length;

    // Construir tabla completa de clasificación final de la carrera (20 o 40 coches)
    const colorByTeam = new Map<string, string>();
    if (story) {
      colorByTeam.set(story.teamName, story.livery.primaryColor);
    }
    RIVAL_TEAMS_DATA.forEach((rt) => colorByTeam.set(rt.team, rt.primary));
    colorByTeam.set(EXTRA_CLASS_RIVAL_TEAM.team, EXTRA_CLASS_RIVAL_TEAM.primary);
    MULTICLASS_HYP_TEAMS.forEach((rt) => colorByTeam.set(rt.team, rt.primary));
    MULTICLASS_GT_TEAMS.forEach((rt) => colorByTeam.set(rt.team, rt.primary));

    let classificationRows: RaceClassificationRow[] = [];
    if (raceClassification && raceClassification.length > 0) {
      const sortedRc = [...raceClassification].sort((a, b) => a.position - b.position);
      const classRankCounters: Record<'HYP' | 'GT', number> = { HYP: 0, GT: 0 };
      classificationRows = sortedRc.map((rc) => {
        const isPl = Boolean(
          rc.isPlayer ||
            (story &&
              (rc.teamName === story.teamName ||
                story.drivers.some((d) => d.id === rc.id || d.name === rc.name)))
        );
        const rowClass = rc.carClass;
        let clsPos = rc.classPosition;
        if (rowClass) {
          classRankCounters[rowClass] += 1;
          if (!clsPos) clsPos = classRankCounters[rowClass];
        }
        const scoringPos = isMulti ? clsPos ?? rc.position : rc.position;
        const awardedPts =
          rc.dnf || rc.dsqReason
            ? 0
            : !isMulti || !rowClass || rowClass === playerClass
              ? PTS_TABLE[scoringPos] ?? 0
              : PTS_TABLE[scoringPos] ?? 0;
        return {
          position: rc.position,
          id: rc.id,
          name: rc.name,
          teamName: rc.teamName,
          teamColor: rc.teamColor ?? colorByTeam.get(rc.teamName) ?? '#94a3b8',
          isPlayer: isPl,
          gapSec: rc.gapSec ?? (rc.position === 1 ? 0 : Number(((rc.position - 1) * 2.35).toFixed(3))),
          pitStops: rc.pitStops ?? 1,
          pointsEarned: awardedPts,
          dnf: rc.dnf,
          carClass: rowClass,
          classPosition: clsPos,
          dsqReason: rc.dsqReason,
        };
      });
    } else if (story) {
      const usedPositions = new Set<number>([p1Pos, p2Pos]);
      const aiPositions: number[] = [];
      for (let pos = 1; pos <= 20; pos++) {
        if (!usedPositions.has(pos)) aiPositions.push(pos);
      }
      let aiCursor = 0;
      classificationRows = story.driverStandings
        .map((ds, idx) => {
          const pos = ds.isPlayer
            ? story.drivers.findIndex((d) => d.id === ds.id) === 1 || ds.id === 'p2-placeholder'
              ? p2Pos
              : p1Pos
            : aiPositions[aiCursor++] ?? Math.min(20, idx + 1);
          return {
            position: pos,
            id: ds.id,
            name: ds.name,
            teamName: ds.teamName,
            teamColor: ds.teamColor,
            isPlayer: ds.isPlayer,
            gapSec: pos === 1 ? 0 : Number(((pos - 1) * 2.35).toFixed(3)),
            pitStops: 1,
            pointsEarned: PTS_TABLE[pos] ?? 0,
          };
        })
        .sort((a, b) => a.position - b.position);
    }

    const expiredSponsors: string[] = [];
    if (raceSp && raceSp.racesRemaining <= 1) expiredSponsors.push(raceSp.brandName);
    if (objSp && (objSp.racesRemaining <= 1 || sponsorReactionLevel === 'rescindido')) {
      expiredSponsors.push(objSp.brandName);
    }

    const raceRemainingAfter = raceSp ? Math.max(0, raceSp.racesRemaining - 1) : 0;
    const objRemainingAfter =
      objSp && sponsorReactionLevel !== 'rescindido'
        ? Math.max(0, objSp.racesRemaining - 1)
        : 0;

    const sponsorReport: PostRaceSponsorReport = {
      raceSponsorName: raceSp?.brandName ?? null,
      raceSponsorPayM: raceSpPay,
      raceSponsorRemaining: raceRemainingAfter,
      objectiveSponsorName: objSp?.brandName ?? null,
      objectiveLabel: objSp?.objectiveLabel ?? null,
      objectiveTargetPos: objSp?.targetPos ?? null,
      objectiveMet,
      objectiveBonusM: objSpPay,
      objectiveRemaining: objRemainingAfter,
      failStreak: nextObjFailStreak,
      sponsorReactionLevel,
      sponsorMessage,
      expiredSponsors,
    };

    setStory((prev) => {
      if (!prev) return prev;
      const nextBudget = Number(
        (prev.budgetM + prizeM + sponsorM + tyreM - salariesM).toFixed(2)
      );
      const nextMoral = Math.max(0, Math.min(100, prev.moral + moralDelta));
      const nextRep = Math.max(0, Math.min(100, prev.reputacion + repDelta));
      const nextFama = Math.max(0, Math.min(100, prev.fama + famaDelta));
      const bankrupt = nextBudget <= -8 || nextMoral === 0 || nextRep === 0;

      const activeCircuit = activeCalendar[prev.weekend.roundIndex % activeCalendar.length];
      const nextRoundIndex = (prev.weekend.roundIndex + 1) % activeCalendar.length;
      const nextCircuit = activeCalendar[nextRoundIndex];

      // Desgastar cada pieza individualmente con pequeña variación
      const nextParts = prev.carParts.map((part, idx) => {
        const variance = 0.85 + ((idx * 7 + prev.racesCompleted * 3) % 5) * 0.08;
        const loss = basePartWear * variance;
        return {
          ...part,
          health: Math.max(5, Number((part.health - loss).toFixed(1))),
        };
      });

      const posByDriverKey = new Map<string, number>();
      classificationRows.forEach((row) => {
        const standingPos = isMulti ? row.classPosition ?? row.position : row.position;
        posByDriverKey.set(row.id, standingPos);
        posByDriverKey.set(row.name, standingPos);
      });

      const teamPointsGain = new Map<string, { pts: number; wins: number }>();
      const addTeamGain = (tName: string, pts: number, win: boolean) => {
        const cur = teamPointsGain.get(tName) ?? { pts: 0, wins: 0 };
        if (isSharedCarDiscipline(prev.discipline)) {
          // En GT y Resistencia cada escudería puntúa con su mejor coche/coche único
          teamPointsGain.set(tName, {
            pts: Math.max(cur.pts, pts),
            wins: cur.wins || win ? 1 : 0,
          });
        } else {
          teamPointsGain.set(tName, { pts: cur.pts + pts, wins: cur.wins + (win ? 1 : 0) });
        }
      };

      let winnerName = prev.drivers[0]?.name ?? 'Piloto 1';
      let winnerTeam = prev.teamName;

      const nextDriverStandings = prev.driverStandings
        .map((ds, idx) => {
          let finishPos = 20;
          let isDnf = false;
          if (ds.isPlayer) {
            isDnf = playerDnf || playerDsq;
            if (isSharedCarDiscipline(prev.discipline)) {
              finishPos = evalPos;
            } else {
              const pIdx = prev.drivers.findIndex((d) => d.id === ds.id);
              finishPos = pIdx === 1 || ds.id === 'p2-placeholder' ? p2Pos : p1Pos;
            }
          } else {
            finishPos =
              posByDriverKey.get(ds.id) ??
              posByDriverKey.get(ds.name) ??
              Math.min(20, idx + 1);
            const matchedRow = classificationRows.find(
              (r) => r.id === ds.id || r.name === ds.name
            );
            isDnf = Boolean(matchedRow?.dnf || matchedRow?.dsqReason);
          }
          const pts = isDnf ? 0 : PTS_TABLE[finishPos] ?? 0;
          const isWin = !isDnf && finishPos === 1;
          if (isWin) {
            winnerName = ds.name;
            winnerTeam = ds.teamName;
          }
          addTeamGain(ds.teamName, pts, isWin);
          return {
            ...ds,
            points: ds.points + pts,
            wins: ds.wins + (isWin ? 1 : 0),
            podiums: ds.podiums + (!isDnf && finishPos <= 3 ? 1 : 0),
          };
        })
        .sort((a, b) => b.points - a.points || b.wins - a.wins);

      const nextTeamStandings = prev.teamStandings
        .map((ts) => {
          const g = teamPointsGain.get(ts.teamName) ?? { pts: 0, wins: 0 };
          return {
            ...ts,
            points: ts.points + g.pts,
            wins: ts.wins + g.wins,
          };
        })
        .sort((a, b) => b.points - a.points || b.wins - a.wins);

      const updatedDrivers = prev.drivers.map((d) => ({
        ...d,
        racesRemaining: Math.max(0, d.racesRemaining - 1),
        patience: Math.max(
          10,
          Math.min(
            100,
            d.patience +
              (bestPos <= 10
                ? 3
                : prev.difficulty === 'estresante'
                  ? -9
                  : -4)
          )
        ),
      }));

      // Reducir duración de patrocinadores (o rescindir objetivo si hubo ruptura en modo Estresante)
      const nextRaceSp =
        prev.raceSponsor && prev.raceSponsor.racesRemaining > 1
          ? { ...prev.raceSponsor, racesRemaining: prev.raceSponsor.racesRemaining - 1 }
          : null;
      const nextObjSp =
        sponsorReactionLevel === 'rescindido'
          ? null
          : prev.objectiveSponsor && prev.objectiveSponsor.racesRemaining > 1
            ? { ...prev.objectiveSponsor, racesRemaining: prev.objectiveSponsor.racesRemaining - 1 }
            : null;

      // Generar emails automáticos de Prensa, Patrocinadores enfadados y Finanzas
      const generatedEmails: InboxMessage[] = [];
      const stamp = `Carrera ${prev.racesCompleted + 1}`;
      const baseId = Date.now();

      if (pressTone === 'critica' || pressTone === 'crisis' || pressTone === 'elogio') {
        generatedEmails.push({
          id: `mail-press-${baseId}`,
          category: 'prensa',
          sender: pressArticle.outlet,
          subject: pressArticle.headline,
          body: `${pressArticle.subheadline} ${pressArticle.quote} Impacto directo: Moral (${moralDelta >= 0 ? '+' : ''}${moralDelta}), Reputación (${repDelta >= 0 ? '+' : ''}${repDelta}) y Fama (${famaDelta >= 0 ? '+' : ''}${famaDelta}).`,
          timestamp: stamp,
          read: false,
        });
      }

      if (objSp && !objectiveMet) {
        if (sponsorReactionLevel === 'rescindido') {
          generatedEmails.push({
            id: `mail-sp-angry-${baseId + 1}`,
            category: 'patrocinadores',
            sender: `${objSp.brandName} · Dirección Ejecutiva`,
            subject: `RESCISIÓN DE CONTRATO: ${objSp.brandName} abandona el equipo`,
            body: `Tras acumular ${nextObjFailStreak} carreras seguidas sin cumplir "${objSp.objectiveLabel}" (hoy P${bestPos}), ejecutamos la cláusula de salida por rendimiento insuficiente. Hemos retirado nuestra marca del monoplaza.`,
            timestamp: stamp,
            read: false,
          });
        } else if (nextObjFailStreak >= 2) {
          generatedEmails.push({
            id: `mail-sp-angry-${baseId + 1}`,
            category: 'patrocinadores',
            sender: `${objSp.brandName} · Dirección Comercial`,
            subject:
              nextObjFailStreak >= 3
                ? `ULTIMÁTUM FINAL DE ${objSp.brandName}: ${nextObjFailStreak} fallos consecutivos`
                : `ADVERTENCIA SERIA · ${objSp.brandName}: Segundo fiasco seguido`,
            body: `Nuestra paciencia se agota. Firmamos para lograr "${objSp.objectiveLabel}" y acumuláis ${nextObjFailStreak} Grandes Premios seguidos por debajo del objetivo (hoy P${bestPos}). Si no revertís la situación en ${nextCircuit.name}, tomaremos medidas drásticas contra vuestro caché.`,
            timestamp: stamp,
            read: false,
          });
        } else {
          generatedEmails.push({
            id: `mail-sp-warn-${baseId + 1}`,
            category: 'patrocinadores',
            sender: `${objSp.brandName} · Patrocinios`,
            subject: `${objSp.brandName}: Objetivo incumplido en ${activeCircuit.name}`,
            body: `Hoy terminasteis en P${bestPos}, lejos del objetivo pactado (${objSp.objectiveLabel}). Esperamos una mejora clara en ${nextCircuit.name} para proteger nuestra inversión.`,
            timestamp: stamp,
            read: false,
          });
        }
      }

      generatedEmails.push({
        id: `mail-res-${baseId + 2}`,
        category: bestPos <= 12 ? 'inversores' : 'prensa',
        sender: bestPos <= 12 ? 'Junta Directiva' : 'Dirección Financiera',
        subject: `${activeCircuit.name}: Balance oficial (${posSlashText})`,
        body: `Ingresos: +€${prizeM}M premios, +€${sponsorM}M patrocinios. Salarios: -€${salariesM}M. Desgaste medio: -${avgWearLoss}%. Próximo GP: ${nextCircuit.name}.`,
        timestamp: stamp,
        read: false,
      });

      const criticalParts = nextParts.filter((p) => p.health < 42);
      if (criticalParts.length > 0) {
        generatedEmails.push({
          id: `mail-parts-${baseId + 3}`,
          category: 'ingenieria',
          sender: 'Zona de Fiabilidad HQ',
          subject: `ALERTA DE FIABILIDAD: ${criticalParts.length} pieza(s) en riesgo`,
          body: `Las siguientes piezas han caído por debajo del 42% de vida útil: ${criticalParts.map((p) => `${p.name} (${Math.round(p.health)}%)`).join(', ')}. Entra al Cuartel General 3D para sustituirlas antes de sufrir un abandono.`,
          timestamp: stamp,
          read: false,
        });
      }

      const expiringDrivers = updatedDrivers.filter((d) => d.racesRemaining <= 2);
      if (expiringDrivers.length > 0) {
        generatedEmails.push({
          id: `mail-expdrv-${baseId + 4}`,
          category: 'mercado',
          sender: 'Agencia de Contratos',
          subject: `Contrato a punto de expirar: ${expiringDrivers.map((d) => d.name).join(', ')}`,
          body: `Uno de tus pilotos tiene 2 carreras o menos de contrato vigente. Visita Plantilla para renovarlo antes de perderlo.`,
          timestamp: stamp,
          read: false,
        });
      }

      if ((prev.raceSponsor && !nextRaceSp) || (prev.objectiveSponsor && !nextObjSp && sponsorReactionLevel !== 'rescindido')) {
        generatedEmails.push({
          id: `mail-expsp-${baseId + 5}`,
          category: 'patrocinadores',
          sender: 'Departamento Comercial',
          subject: 'Contrato de patrocinio finalizado · Nuevas ofertas disponibles',
          body: `Ha expirado uno de tus acuerdos comerciales. Gracias a tu reputación (${nextRep}/100), han llegado nuevas marcas a la app Patrocinadores.`,
          timestamp: stamp,
          read: false,
        });
      }

      if (nextRep >= 58 && prev.reputacion < 58) {
        generatedEmails.push({
          id: `mail-mktstar-${baseId + 6}`,
          category: 'mercado',
          sender: 'Ojeadores del Paddock',
          subject: 'Mejores patrocinios y pilotos Pro interesados en tu equipo',
          body: `Tu reputación ha subido a ${nextRep}. Nuevas marcas de categoría Nacional/Pro y mejores pilotos están dispuestos a negociar en tu despacho.`,
          timestamp: stamp,
          read: false,
        });
      }

      const nextSponsorPool = generateSponsorPool(
        nextRep,
        nextFama,
        prev.seriesTierIndex,
        prev.seasonsCompleted + (seasonFinished ? 1 : 0)
      );

      const missingRoles: StaffRole[] = [];
      if (!prev.staff.race_engineer) missingRoles.push('race_engineer');
      if (!prev.staff.tech_engineer) missingRoles.push('tech_engineer');
      if (!prev.staff.strategist) missingRoles.push('strategist');
      const rotatedMarket = generateRotatingMarketIds({
        seriesTierIndex: prev.seriesTierIndex,
        reputacion: nextRep,
        hiredDriverIds: updatedDrivers.map((d) => d.id),
        hiredStaffIds: [
          prev.staff.race_engineer?.id,
          prev.staff.tech_engineer?.id,
          prev.staff.strategist?.id,
        ].filter((id): id is string => Boolean(id)),
        missingStaffRoles: missingRoles,
        needMoreDrivers: updatedDrivers.length < getRequiredDriverCount(prev.discipline),
      });

      return {
        ...prev,
        budgetM: nextBudget,
        moral: nextMoral,
        reputacion: nextRep,
        fama: nextFama,
        bankrupt,
        objectiveFailStreak: sponsorReactionLevel === 'rescindido' ? 0 : nextObjFailStreak,
        badResultStreak: nextBadStreak,
        carParts: nextParts,
        drivers: updatedDrivers,
        raceSponsor: nextRaceSp,
        objectiveSponsor: nextObjSp,
        sponsorPool: nextSponsorPool,
        marketDriverIds: rotatedMarket.driverIds,
        marketStaffIds: rotatedMarket.staffIds,
        standingsPoints: prev.standingsPoints + racePoints,
        racesCompleted: prev.racesCompleted + 1,
        seasonsCompleted: seasonFinished ? prev.seasonsCompleted + 1 : prev.seasonsCompleted,
        seasonEndPendingChoice: seasonFinished,
        completedCategories: seasonFinished
          ? Array.from(
              new Set([
                ...(prev.completedCategories ?? []),
                makeCategoryKey(prev.discipline, prev.seriesTierIndex),
              ])
            )
          : prev.completedCategories ?? [],
        driverStandings: nextDriverStandings,
        teamStandings: nextTeamStandings,
        roundHistory: [
          ...prev.roundHistory,
          {
            roundIndex: prev.weekend.roundIndex,
            circuitName: activeCircuit.name,
            winnerName,
            winnerTeam,
            p1Pos,
            p2Pos,
          },
        ],
        emails: [...generatedEmails, ...prev.emails].slice(0, 45),
        weekend: {
          roundIndex: seasonFinished ? 0 : nextRoundIndex,
          phase: 'p1',
          currentSetup: { aero: 50, tyrePressure: 21.5, suspension: 50, gearRatio: 50 },
          p1Score: null,
          p2Score: null,
          p3Score: null,
          practiceReports: [],
          gridPosition: null,
          driver2GridPosition: null,
          gridResults: undefined,
          tyreStock: getWeekendTyreAllocation(prev.discipline, prev.seriesTierIndex),
        },
      };
    });

    return {
      circuitName: circuit.name,
      roundNumber: currentRound + 1,
      racePoints,
      xpEarned,
      prizeM,
      sponsorM,
      tyreM,
      salariesM,
      moralDelta,
      repDelta,
      famaDelta,
      avgWearLoss,
      seasonFinished,
      classification: classificationRows,
      pressArticle,
      sponsorReport,
    };
  };

  const resolveSeasonEnd = (
    targetDisciplineOrAscend: DisciplineId | boolean,
    targetTierIndex?: number
  ) => {
    if (!story) return;
    let nextDiscipline: DisciplineId = story.discipline;
    let nextTier: number = story.seriesTierIndex;

    if (typeof targetDisciplineOrAscend === 'boolean') {
      const maxTier = getMaxTierIndex(story.discipline);
      nextTier = targetDisciplineOrAscend
        ? Math.min(maxTier, story.seriesTierIndex + 1)
        : story.seriesTierIndex;
    } else {
      const candidateDisc = targetDisciplineOrAscend;
      const maxTier = getMaxTierIndex(candidateDisc);
      const candidateTier = Math.max(0, Math.min(maxTier, targetTierIndex ?? 0));
      if (isCategoryUnlocked(story, candidateDisc, candidateTier)) {
        nextDiscipline = candidateDisc;
        nextTier = candidateTier;
      }
    }

    const discMeta = DISCIPLINES_CONFIG[nextDiscipline];
    const switchedDiscipline = nextDiscipline !== story.discipline;
    const ascended = !switchedDiscipline && nextTier > story.seriesTierIndex;

    const { driverStandings, teamStandings } = buildInitialStandings(
      story.teamName,
      story.livery.primaryColor,
      story.drivers,
      nextDiscipline
    );

    const playerTeamRank =
      story.teamStandings.findIndex((t) => t.isPlayer) + 1 || 10;
    const goalBonusOut =
      playerTeamRank <= 3
        ? story.drivers.reduce((s, d) => s + d.seasonGoalBonusM, 0)
        : 0;
    const champPrize = Math.max(2.0, (11 - playerTeamRank) * 1.4);

    setSelectedDiscipline(nextDiscipline);

    setStory((prev) => {
      if (!prev) return prev;
      const tierLabel = discMeta.tiers[nextTier]?.name ?? 'Campeonato';
      const nextRep = Math.min(
        100,
        prev.reputacion + (ascended ? 10 : switchedDiscipline ? 7 : 4)
      );
      const nextCompleted = Array.from(
        new Set([
          ...(prev.completedCategories ?? []),
          makeCategoryKey(prev.discipline, prev.seriesTierIndex),
        ])
      );
      const nextSponsorPool = generateSponsorPool(
        nextRep,
        prev.fama,
        nextTier,
        prev.seasonsCompleted
      );

      const nextTyreStock = getWeekendTyreAllocation(nextDiscipline, nextTier);
      const enteredLimitedSeries =
        Boolean(nextTyreStock) &&
        (nextDiscipline !== prev.discipline || nextTier !== prev.seriesTierIndex);
      const seasonStamp = `Temporada ${prev.seasonsCompleted + 1}`;
      const newEmails: InboxMessage[] = [
        {
          id: `mail-newseason-${Date.now()}`,
          category: 'inversores',
          sender: 'Dirección del Campeonato',
          subject: switchedDiscipline
            ? `¡Salto de Disciplina: ${tierLabel} (${discMeta.title})!`
            : ascended
              ? `¡ASCENSO CONFIRMADO a ${tierLabel}!`
              : `Nueva Temporada en ${tierLabel}`,
          body: `Has finalizado P${playerTeamRank} en Constructores (+€${champPrize.toFixed(1)}M de premio final${goalBonusOut > 0 ? `, -€${goalBonusOut.toFixed(1)}M en bonos de objetivos a pilotos` : ''}). ¡Arranca tu nueva etapa en ${tierLabel}!`,
          timestamp: seasonStamp,
          read: false,
        },
      ];
      if (enteredLimitedSeries && nextTyreStock) {
        newEmails.unshift(
          buildWeekendTyreRulesEmail(nextTier, tierLabel, nextTyreStock, seasonStamp)
        );
      }

      const nextRosterReady =
        prev.drivers.length === getRequiredDriverCount(nextDiscipline) &&
        Boolean(prev.staff.race_engineer && prev.staff.tech_engineer && prev.staff.strategist);

      const missingRoles: StaffRole[] = [];
      if (!prev.staff.race_engineer) missingRoles.push('race_engineer');
      if (!prev.staff.tech_engineer) missingRoles.push('tech_engineer');
      if (!prev.staff.strategist) missingRoles.push('strategist');
      const nextSeasonMarket = generateRotatingMarketIds({
        seriesTierIndex: nextTier,
        reputacion: nextRep,
        hiredDriverIds: prev.drivers.map((d) => d.id),
        hiredStaffIds: [
          prev.staff.race_engineer?.id,
          prev.staff.tech_engineer?.id,
          prev.staff.strategist?.id,
        ].filter((id): id is string => Boolean(id)),
        missingStaffRoles: missingRoles,
        needMoreDrivers: prev.drivers.length < getRequiredDriverCount(nextDiscipline),
      });

      return {
        ...prev,
        discipline: nextDiscipline,
        seriesTierIndex: nextTier,
        seasonEndPendingChoice: false,
        completedCategories: nextCompleted,
        standingsPoints: 0,
        budgetM: Number((prev.budgetM + champPrize - goalBonusOut).toFixed(2)),
        reputacion: nextRep,
        sponsorPool: nextSponsorPool,
        marketDriverIds: nextSeasonMarket.driverIds,
        marketStaffIds: nextSeasonMarket.staffIds,
        driverStandings,
        teamStandings,
        roundHistory: [],
        weekend: {
          ...prev.weekend,
          roundIndex: 0,
          phase: nextRosterReady ? 'p1' : 'locked',
          p1Score: null,
          p2Score: null,
          p3Score: null,
          practiceReports: [],
          gridPosition: null,
          driver2GridPosition: null,
          gridResults: undefined,
          tyreStock: nextTyreStock,
        },
        emails: [...newEmails, ...prev.emails],
      };
    });

    const nextTierName = discMeta.tiers[nextTier]?.name ?? discMeta.title;
    showToast(
      switchedDiscipline
        ? `Cambio confirmado: ${discMeta.title} · ${nextTierName}`
        : ascended
          ? `¡Ascendido a ${nextTierName}!`
          : `Nueva temporada iniciada en ${nextTierName}.`
    );
  };

  const buyMoneyWithCoins = async (packId: string): Promise<boolean> => {
    const pack = MONEY_PACKS.find((p) => p.id === packId);
    if (!pack) return false;
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/store/redeem-money',
      {
        method: 'POST',
        body: { packId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(
      `Canje completado: +${pack.moneyM}M en tu presupuesto Online (-${pack.coinsCost} Coins).`
    );
    return true;
  };

  const buyIntelligenceWithCoins = async (packId: string): Promise<boolean> => {
    const pack = INTELLIGENCE_PACKS.find((p) => p.id === packId);
    if (!pack) return false;
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/store/redeem-intelligence',
      {
        method: 'POST',
        body: { packId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(`+${pack.points} Puntos de Inteligencia añadidos (-${pack.coinsCost} Coins).`);
    return true;
  };

  const buyRepairWithCoins = async (packId: string): Promise<boolean> => {
    const pack = REPAIR_PACKS.find((p) => p.id === packId);
    if (!pack) return false;
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/store/redeem-repair',
      {
        method: 'POST',
        body: { packId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(`Piezas restauradas +${pack.restorePct}% (-${pack.coinsCost} Coins).`);
    return true;
  };

  const unlockTrackSkin = async (skinId: TrackSkinId): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState; alreadyOwned: boolean }>(
      '/api/online/store/unlock-skin',
      { method: 'POST', body: { skinId } }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    const meta = TRACK_SKINS.find((s) => s.id === skinId);
    showToast(
      res.data.alreadyOwned
        ? `Aspecto visual "${meta?.name ?? skinId}" equipado en tus pistas 3D.`
        : `Skin "${meta?.name ?? skinId}" desbloqueada con Coins y equipada (+${meta?.famaBonus ?? 0} Fama).`
    );
    return true;
  };

  const equipTrackSkin = async (skinId: TrackSkinId) => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/store/equip-skin',
      {
        method: 'POST',
        body: { skinId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    const meta = TRACK_SKINS.find((s) => s.id === skinId);
    showToast(`Aspecto visual "${meta?.name ?? skinId}" equipado en tus pistas 3D.`);
  };

  const unlockHelmetSkin = async (helmetId: HelmetSkinId): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState; alreadyOwned: boolean }>(
      '/api/online/store/unlock-helmet',
      { method: 'POST', body: { helmetId } }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    const meta = HELMET_SKINS.find((h) => h.id === helmetId);
    showToast(
      res.data.alreadyOwned
        ? `Casco 3D "${meta?.name ?? helmetId}" equipado en tu piloto.`
        : `Casco "${meta?.name ?? helmetId}" desbloqueado y equipado (+${meta?.famaBonus ?? 0} Fama).`
    );
    return true;
  };

  const equipHelmetSkin = async (helmetId: HelmetSkinId) => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/store/equip-helmet',
      {
        method: 'POST',
        body: { helmetId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    const meta = HELMET_SKINS.find((h) => h.id === helmetId);
    showToast(`Casco 3D "${meta?.name ?? helmetId}" equipado en tu piloto.`);
  };

  const selectOnlineSponsor = async (sponsorId: string) => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>('/api/online/sponsor', {
      method: 'POST',
      body: { sponsorId },
    });
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    const sp = ONLINE_SPONSORS.find((s) => s.id === sponsorId);
    if (sp) {
      showToast(`Patrocinador Online activado: ${sp.brandName} (+${sp.rewardCoins} Coins/meta).`);
    }
  };

  const upgradeOnlineHQ = async (moduleId: OnlineHQModuleId) => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      upgradedModule: string;
      nextLevel: number;
    }>('/api/online/hq/upgrade', {
      method: 'POST',
      body: { moduleId },
    });
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(`${res.data.upgradedModule} mejorado a Nivel ${res.data.nextLevel}.`);
  };

  const upgradeOnlineHQBuilding = async (buildingId: OnlineHQBuildingId): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      upgradedModule: string;
      nextLevel: number;
    }>('/api/online/hq/upgrade', {
      method: 'POST',
      body: { buildingId },
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(`¡${res.data.upgradedModule} ampliado instantáneamente a Nivel ${res.data.nextLevel}!`);
    return true;
  };

  const upgradeOnlineCarStat = async (statId: OnlineCarStatId): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      statId: OnlineCarStatId;
      newValue: number;
    }>('/api/online/car/upgrade-stat', {
      method: 'POST',
      body: { statId },
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    return true;
  };

  const repairOnlineCarPart = async (partId: OnlineCarPartId | 'all'): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      totalCostM: number;
    }>('/api/online/car/repair', {
      method: 'POST',
      body: { partId },
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(`Reparación completada (-€${res.data.totalCostM.toFixed(2)}M).`);
    return true;
  };

  const updateOnlineCarConfig = async (patch: {
    carClass?: DisciplineId;
    tyreSupplier?: string;
    fuelSupplier?: string;
  }): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>('/api/online/car/config', {
      method: 'POST',
      body: patch,
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    return true;
  };

  const trainOnlineDriver = async (area?: OnlineDriverTrainingArea) => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      gainPct: number;
      leveledUpStats: string[];
    }>('/api/online/driver/train', {
      method: 'POST',
      body: { area },
    });
    if (!res.ok) {
      showToast(res.error);
      return { ok: false };
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    if (res.data.leveledUpStats.length > 0) {
      showToast(`¡Entrenamiento completado! Mejora en: ${res.data.leveledUpStats.join(', ')}.`);
    } else {
      showToast(`Sesión completada (+${res.data.gainPct}% progreso).`);
    }
    return { ok: true, leveledUpStats: res.data.leveledUpStats };
  };

  const healOnlineDriver = async (useCoins = false): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>('/api/online/driver/heal', {
      method: 'POST',
      body: { useCoins },
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast('Salud del piloto restaurada al 100%.');
    return true;
  };

  const activateOnlineStaff = async (staffId: string): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>('/api/online/staff/activate', {
      method: 'POST',
      body: { staffId },
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast('Miembro de personal activado en el garaje titular.');
    return true;
  };

  const releaseOnlineStaff = async (staffId: string): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState; refund: number }>(
      '/api/online/staff/release',
      {
        method: 'POST',
        body: { staffId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    showToast(`Personal liberado (+€${res.data.refund.toFixed(2)}M recuperados).`);
    return true;
  };

  const refreshOnlineAuctions = async () => {
    const res = await apiRequest<{
      auctions: OnlineAuctionState;
      onlineProfile: OnlineProfileState;
      serverNow: number;
    }>('/api/online/market/auctions');
    if (!res.ok) return;
    setOnlineAuctions(res.data.auctions);
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    if (typeof res.data.serverNow === 'number') {
      setServerClockOffsetMs(res.data.serverNow - Date.now());
    }
  };

  const placeAuctionBid = async (lotId: string, bidAmountM?: number): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      auctions: OnlineAuctionState;
      serverNow: number;
    }>('/api/online/market/bid', {
      method: 'POST',
      body: { lotId, bidAmountM },
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    setOnlineAuctions(res.data.auctions);
    if (typeof res.data.serverNow === 'number') {
      setServerClockOffsetMs(res.data.serverNow - Date.now());
    }
    showToast('Puja registrada. Lideras este lote hasta que expire el reloj de 10 minutos.');
    return true;
  };

  const refreshOnlineMarket = async (useCoins = false) => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/market/refresh',
      {
        method: 'POST',
        body: { useCoins },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(res.data.onlineProfile);
    showToast('Mercado Online actualizado con nuevos pilotos aleatorios (Nvl 1–50).');
  };

  const buyOnlineDriver = async (driver: OnlineMarketDriver): Promise<boolean> => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState; driver: OnlineMarketDriver }>(
      '/api/online/market/buy',
      { method: 'POST', body: { driverId: driver.id } }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(res.data.onlineProfile);
    showToast(
      `Fichaje directo completado: ${res.data.driver.name} (Nvl ${res.data.driver.level}) se une al equipo.`
    );
    return true;
  };

  const sellOnlineDriver = async (driverId: string) => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      soldDriver: OnlineMarketDriver;
      refund: number;
    }>('/api/online/market/sell', {
      method: 'POST',
      body: { driverId },
    });
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(res.data.onlineProfile);
    showToast(
      `${res.data.soldDriver.name} traspasado (+€${res.data.refund.toFixed(2)}M recuperados).`
    );
  };

  const createOnlineLeague = async (payload: {
    name: string;
    description: string;
    country: string;
    scheduleTime: string;
    timezone?: string;
    raceDays?: number[];
    discipline: DisciplineId;
    logoUrl: string;
    calendarCircuitIds?: string[];
  }): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      leagues: OnlineLeague[];
      createdLeague: OnlineLeague;
      feeM: number;
    }>('/api/online/leagues', {
      method: 'POST',
      body: payload,
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(res.data.onlineProfile);
    setOnlineLeagues(res.data.leagues);
    showToast(
      `¡Liga "${res.data.createdLeague.name}" fundada (-€${res.data.feeM}M)! Código: ${res.data.createdLeague.inviteCode}`
    );
    return true;
  };

  const refreshOnlineLeagues = async () => {
    if (!authTokenRef.current) return;
    const r = await apiRequest<{ leagues: OnlineLeague[] }>('/api/online/leagues');
    if (r.ok) {
      setOnlineLeagues(Array.isArray(r.data.leagues) ? r.data.leagues : []);
    }
  };

  const fetchLeagueRaceDetail = async (leagueId: string, raceId: string) => {
    if (!authTokenRef.current) return null;
    const r = await apiRequest<{
      race: LeagueRaceSummary;
      snapshot: LeagueRaceSnapshot | null;
      result: LeagueRaceResult | null;
      serverNowUtc: number;
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}/races/${encodeURIComponent(raceId)}`);
    if (!r.ok) return null;
    if (typeof r.data.serverNowUtc === 'number') {
      setServerClockOffsetMs(r.data.serverNowUtc - Date.now());
    }
    return r.data;
  };

  useEffect(() => {
    // Sincronizar reloj del servidor para cuenta atrás exacta (UTC + zona horaria de liga)
    fetch('/api/online/server-clock')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { serverNowUtc?: number; nowMs?: number } | null) => {
        const srv = typeof data?.serverNowUtc === 'number' ? data.serverNowUtc : data?.nowMs;
        if (typeof srv === 'number') {
          setServerClockOffsetMs(srv - Date.now());
        }
      })
      .catch(() => {});

    // Cargar últimas cuentas creadas (para mostrar aviso no intrusivo en Home)
    fetch('/api/recent-signups')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { signups?: RecentSignupEvent[] } | null) => {
        if (data?.signups?.length) {
          setRecentSignups(data.signups);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!latestSignupBanner) return;
    const t = window.setTimeout(() => setLatestSignupBanner(null), 6500);
    return () => window.clearTimeout(t);
  }, [latestSignupBanner]);

  // WebSocket en tiempo real (chat, salas comunidad, ligas, carreras autoritativas, monedas Stripe, altas nuevas)
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;
    let clockPingTimer: number | null = null;

    const connectWs = () => {
      if (closedByCleanup) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'clock:ping', clientSentAt: Date.now() }));
        if (authTokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth', token: authTokenRef.current }));
        }
        subscribedRoomsRef.current.forEach((room) => {
          ws.send(JSON.stringify({ type: 'subscribe', room }));
        });
        subscribedLeagueIdsRef.current.forEach((leagueId) => {
          ws.send(JSON.stringify({ type: 'league:subscribe', leagueId }));
        });
        if (activeRaceRoomRef.current) {
          ws.send(JSON.stringify({ type: 'race:join', raceId: activeRaceRoomRef.current }));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
          if (msg.type === 'ws:ready' || msg.type === 'clock:pong') {
            const srvNow = msg.serverNowUtc;
            if (typeof srvNow === 'number') {
              const clientSentAt = typeof msg.clientSentAt === 'number' ? msg.clientSentAt : Date.now();
              const rtt = Math.max(0, Date.now() - clientSentAt);
              setServerClockOffsetMs(srvNow + rtt / 2 - Date.now());
            }
          } else if (msg.type === 'user:registered' && msg.event && typeof msg.event === 'object') {
            const ev = msg.event as RecentSignupEvent;
            setRecentSignups((prev) => [ev, ...prev.filter((x) => x.id !== ev.id)].slice(0, 8));
            setLatestSignupBanner(ev);
          } else if (msg.type === 'coins:credited' && msg.onlineProfile) {
            setOnlineProfile(msg.onlineProfile as OnlineProfileState);
            showToast(`¡Pago confirmado! +${Number(msg.coins ?? 0)} Coins añadidos a tu cuenta.`);
          } else if (msg.type === 'custom_story:unlocked' && msg.account) {
            setAccount(msg.account as AccountState);
            showToast('¡"Diseña tu historia" desbloqueado para siempre en tu cuenta!');
          } else if (msg.type === 'chat:message' && msg.message) {
            const chatMsg = msg.message as OnlineChatMessage;
            if (typeof msg.leagueId === 'string') {
              const targetId = msg.leagueId;
              setOnlineLeagues((prev) =>
                prev.map((lg) => {
                  if (lg.id !== targetId) return lg;
                  const prevChat = lg.chatMessages ?? [];
                  if (prevChat.some((m) => m.id === chatMsg.id)) return lg;
                  return { ...lg, chatMessages: [...prevChat.slice(-99), chatMsg] };
                })
              );
            } else if (typeof msg.roomId === 'string') {
              const targetRoom = msg.roomId;
              setCommunityRooms((prev) =>
                prev.map((rm) => {
                  if (rm.id !== targetRoom) return rm;
                  if (rm.chatMessages.some((m) => m.id === chatMsg.id)) return rm;
                  return { ...rm, chatMessages: [...rm.chatMessages.slice(-79), chatMsg] };
                })
              );
            }
          } else if (msg.type === 'league:snapshot' && msg.league && typeof msg.league === 'object') {
            const snapLeague = msg.league as OnlineLeague;
            setOnlineLeagues((prev) => {
              const exists = prev.some((l) => l.id === snapLeague.id);
              if (!exists) return [...prev, snapLeague];
              return prev.map((l) => (l.id === snapLeague.id ? snapLeague : l));
            });
          } else if (msg.type === 'race:snapshot' && msg.race && typeof msg.race === 'object') {
            const snap = msg as unknown as LeagueRaceSnapshot;
            if (typeof snap.serverNowUtc === 'number') {
              setServerClockOffsetMs(snap.serverNowUtc - Date.now());
            }
            if (!activeRaceRoomRef.current || activeRaceRoomRef.current === snap.race.id) {
              setLiveRaceSnapshot(snap);
              setLiveRaceEvents(Array.isArray(snap.events) ? snap.events : []);
            }
          } else if (msg.type === 'race:tick' && typeof msg.raceId === 'string') {
            const raceId = msg.raceId;
            if (typeof msg.serverNowUtc === 'number') {
              setServerClockOffsetMs(msg.serverNowUtc - Date.now());
            }
            setLiveRaceSnapshot((prev) => {
              if (!prev || prev.race.id !== raceId) return prev;
              return {
                ...prev,
                weather: (msg.weather as LeagueRaceSnapshot['weather']) ?? prev.weather,
                cars: Array.isArray(msg.cars)
                  ? (msg.cars as LeagueRaceCarSnapshot[])
                  : prev.cars,
                serverNowUtc: typeof msg.serverNowUtc === 'number' ? msg.serverNowUtc : prev.serverNowUtc,
                race: {
                  ...prev.race,
                  status: 'running',
                  lastTick: typeof msg.tick === 'number' ? msg.tick : prev.race.lastTick,
                  simElapsedMs: typeof msg.simElapsedMs === 'number' ? msg.simElapsedMs : prev.race.simElapsedMs,
                },
              };
            });
          } else if (msg.type === 'race:event' && typeof msg.raceId === 'string' && msg.event) {
            const ev = msg.event as LeagueRaceEvent;
            if (activeRaceRoomRef.current === msg.raceId) {
              setLiveRaceEvents((prev) => {
                if (prev.some((x) => x.id === ev.id)) return prev;
                return [...prev, ev].slice(-80);
              });
            }
          } else if (msg.type === 'race:command:ack' && typeof msg.raceId === 'string') {
            setLastRaceCommandAck({
              raceId: msg.raceId,
              clientCmdId: String(msg.clientCmdId ?? ''),
              accepted: Boolean(msg.accepted),
              seq: typeof msg.seq === 'number' ? msg.seq : undefined,
              tick: typeof msg.tick === 'number' ? msg.tick : undefined,
              duplicate: Boolean(msg.duplicate),
              code: typeof msg.code === 'string' ? msg.code : undefined,
              reason: typeof msg.reason === 'string' ? msg.reason : undefined,
              at: Date.now(),
            });
          } else if (msg.type === 'race:lifecycle' && typeof msg.raceId === 'string' && typeof msg.leagueId === 'string') {
            const raceId = msg.raceId;
            const leagueId = msg.leagueId;
            const status = msg.status as LeagueRaceStatus;
            const cancelReason = (msg.cancelReason ?? null) as LeagueRaceCancelReason;
            setOnlineLeagues((prev) =>
              prev.map((lg) => {
                if (lg.id !== leagueId || !lg.nextRace || lg.nextRace.id !== raceId) return lg;
                return {
                  ...lg,
                  nextRace: {
                    ...lg.nextRace,
                    status,
                    cancelReason,
                    lobbyOpensAtUtc:
                      typeof msg.lobbyOpensAtUtc === 'number' ? msg.lobbyOpensAtUtc : lg.nextRace.lobbyOpensAtUtc,
                    scheduledStartAtUtc:
                      typeof msg.scheduledStartAtUtc === 'number'
                        ? msg.scheduledStartAtUtc
                        : lg.nextRace.scheduledStartAtUtc,
                    actualStartedAtUtc:
                      typeof msg.actualStartedAtUtc === 'number' || msg.actualStartedAtUtc === null
                        ? (msg.actualStartedAtUtc as number | null)
                        : lg.nextRace.actualStartedAtUtc,
                    finishedAtUtc:
                      typeof msg.finishedAtUtc === 'number' || msg.finishedAtUtc === null
                        ? (msg.finishedAtUtc as number | null)
                        : lg.nextRace.finishedAtUtc,
                    entrantCount:
                      typeof msg.entrantCount === 'number' ? msg.entrantCount : lg.nextRace.entrantCount,
                    settled: typeof msg.settled === 'boolean' ? msg.settled : lg.nextRace.settled,
                  },
                };
              })
            );
            setLiveRaceSnapshot((prev) => {
              if (!prev || prev.race.id !== raceId) return prev;
              return {
                ...prev,
                race: {
                  ...prev.race,
                  status,
                  cancelReason,
                  actualStartedAtUtc:
                    typeof msg.actualStartedAtUtc === 'number' || msg.actualStartedAtUtc === null
                      ? (msg.actualStartedAtUtc as number | null)
                      : prev.race.actualStartedAtUtc,
                  finishedAtUtc:
                    typeof msg.finishedAtUtc === 'number' || msg.finishedAtUtc === null
                      ? (msg.finishedAtUtc as number | null)
                      : prev.race.finishedAtUtc,
                  entrantCount:
                    typeof msg.entrantCount === 'number' ? msg.entrantCount : prev.race.entrantCount,
                  settled: typeof msg.settled === 'boolean' ? msg.settled : prev.race.settled,
                },
              };
            });
            if (authTokenRef.current && (status === 'lobby' || status === 'running')) {
              void refreshOnlineLeagues();
            }
          } else if (msg.type === 'race:finished' && typeof msg.raceId === 'string' && msg.result) {
            const raceId = msg.raceId;
            const leagueId = String(msg.leagueId ?? '');
            const result = msg.result as LeagueRaceResult;
            const nextRace = (msg.nextRace ?? null) as LeagueRaceSummary | null;
            setLastRaceFinished({ raceId, leagueId, result, nextRace });
            setLiveRaceSnapshot((prev) => {
              if (!prev || prev.race.id !== raceId) return prev;
              return {
                ...prev,
                race: { ...prev.race, status: 'finished', settled: true, finishedAtUtc: result.finishedAtUtc },
              };
            });
            if (authTokenRef.current) {
              void refreshOnlineLeagues();
              void apiRequest<{
                account?: AccountState;
                onlineProfile?: OnlineProfileState;
                rankedPlayers?: RankedServerPlayer[];
              }>('/api/auth/me').then((r) => {
                if (r.ok) {
                  if (r.data.account) setAccount(r.data.account);
                  if (r.data.onlineProfile) {
                    setOnlineProfile(hydrateOnlineProfile(r.data.onlineProfile));
                  }
                  if (Array.isArray(r.data.rankedPlayers)) {
                    setRankedServerPlayers(r.data.rankedPlayers);
                  }
                }
              }).catch(() => {});
            }
          } else if (msg.type === 'race:cancelled' && typeof msg.raceId === 'string') {
            const raceId = msg.raceId;
            const leagueId = String(msg.leagueId ?? '');
            const reason = (msg.reason ?? 'fewer_than_2_players') as LeagueRaceCancelReason;
            const nextRace = (msg.nextRace ?? null) as LeagueRaceSummary | null;
            setLastRaceCancelled({ raceId, leagueId, reason, nextRace });
            setLiveRaceSnapshot((prev) => {
              if (!prev || prev.race.id !== raceId) return prev;
              return {
                ...prev,
                race: { ...prev.race, status: 'cancelled', cancelReason: reason, settled: true },
              };
            });
            if (authTokenRef.current) {
              void refreshOnlineLeagues();
            }
          } else if (
            (msg.type === 'leagues:refresh' || msg.type === 'league:updated' || msg.type === 'league:deleted') &&
            authTokenRef.current
          ) {
            void refreshOnlineLeagues();
            if (msg.type === 'league:deleted' && typeof msg.leagueId === 'string') {
              const deletedId = msg.leagueId;
              setOnlineProfile((prev) => {
                if (!prev.joinedLeagueIds.includes(deletedId) && prev.activeLeagueId !== deletedId) {
                  return prev;
                }
                const nextJoined = prev.joinedLeagueIds.filter((id) => id !== deletedId);
                return {
                  ...prev,
                  joinedLeagueIds: nextJoined,
                  activeLeagueId: prev.activeLeagueId === deletedId ? nextJoined[0] ?? null : prev.activeLeagueId,
                };
              });
            }
          } else if (msg.type === 'community:updated' && authTokenRef.current) {
            void apiRequest<{ rooms: CommunityRaceRoom[] }>('/api/online/community').then((r) => {
              if (r.ok) setCommunityRooms(r.data.rooms);
            });
          } else if (msg.type === 'auction:updated' && msg.auctions && authTokenRef.current) {
            setOnlineAuctions(msg.auctions as OnlineAuctionState);
            void apiRequest<{ auctions: OnlineAuctionState; onlineProfile: OnlineProfileState; serverNow: number }>(
              '/api/online/market/auctions'
            ).then((r) => {
              if (r.ok) {
                setOnlineAuctions(r.data.auctions);
                setOnlineProfile(hydrateOnlineProfile(r.data.onlineProfile));
                if (typeof r.data.serverNow === 'number') {
                  setServerClockOffsetMs(r.data.serverNow - Date.now());
                }
              }
            });
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connectWs, 2500);
        }
      };
    };

    connectWs();
    clockPingTimer = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'clock:ping', clientSentAt: Date.now() }));
      }
    }, 30000);

    return () => {
      closedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (clockPingTimer !== null) window.clearInterval(clockPingTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
    };
  }, [isAuthenticated]);

  const subscribeWsRoom = (roomKey: string) => {
    subscribedRoomsRef.current.add(roomKey);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'subscribe', room: roomKey }));
    }
    return () => {
      subscribedRoomsRef.current.delete(roomKey);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'unsubscribe', room: roomKey }));
      }
    };
  };

  const subscribeLeagueWs = (leagueId: string) => {
    subscribedLeagueIdsRef.current.add(leagueId);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'league:subscribe', leagueId }));
    }
    return () => {
      subscribedLeagueIdsRef.current.delete(leagueId);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'league:unsubscribe', leagueId }));
      }
    };
  };

  const joinRaceRoom = (raceId: string) => {
    activeRaceRoomRef.current = raceId;
    setLastRaceFinished((prev) => (prev && prev.raceId === raceId ? prev : null));
    setLastRaceCancelled((prev) => (prev && prev.raceId === raceId ? prev : null));
    setLiveRaceSnapshot((prev) => (prev && prev.race.id === raceId ? prev : null));
    setLiveRaceEvents([]);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'race:join', raceId }));
    }
    return () => {
      if (activeRaceRoomRef.current === raceId) {
        activeRaceRoomRef.current = null;
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'race:leave', raceId }));
      }
    };
  };

  const leaveRaceRoom = (raceId: string) => {
    if (activeRaceRoomRef.current === raceId) {
      activeRaceRoomRef.current = null;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'race:leave', raceId }));
    }
  };

  const sendRaceCommand = (
    raceId: string,
    kind: LeagueRaceCommandKind,
    payload: LeagueRaceCommandPayload = {}
  ): string | null => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      showToast('Reconectando al servidor de carrera...');
      return null;
    }
    raceCmdCounterRef.current += 1;
    const clientCmdId = `cmd_${Date.now().toString(36)}_${raceCmdCounterRef.current}`;
    wsRef.current.send(
      JSON.stringify({
        type: 'race:command',
        raceId,
        clientCmdId,
        kind,
        payload,
      })
    );
    return clientCmdId;
  };

  const clearLiveRaceState = () => {
    if (activeRaceRoomRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'race:leave', raceId: activeRaceRoomRef.current }));
    }
    activeRaceRoomRef.current = null;
    setLiveRaceSnapshot(null);
    setLiveRaceEvents([]);
    setLastRaceCommandAck(null);
    setLastRaceFinished(null);
    setLastRaceCancelled(null);
  };

  const pendingStripeSessionRef = useRef<{ kind: 'coins' | 'custom_story'; sid: string } | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const status = params.get('checkout');
      const sid = params.get('session_id');
      if (status === 'success' && sid && /^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sid)) {
        pendingStripeSessionRef.current = { kind: 'coins', sid };
        showToast('Pago completado en Stripe. Verificando tus Coins...');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (status === 'custom_story_success' && sid && /^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sid)) {
        pendingStripeSessionRef.current = { kind: 'custom_story', sid };
        showToast('Pago recibido en Stripe. Desbloqueando "Diseña tu historia"...');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (status === 'donation_success') {
        const cents = Number(params.get('amount') ?? 0);
        const label = Number.isFinite(cents) && cents >= 100 ? ` (${(cents / 100).toFixed(2).replace('.', ',')} €)` : '';
        showToast(`¡Muchas gracias por tu apoyo${label}! Nos ayudas a mantener vivo uRacerManager.`);
        window.history.replaceState({}, '', window.location.pathname);
      } else if (status === 'donation_cancelled') {
        showToast('Donación cancelada. No se ha realizado ningún cargo.');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (status === 'cancelled') {
        showToast('Compra cancelada en Stripe. No se ha realizado ningún cargo.');
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !pendingStripeSessionRef.current) return;
    const pending = pendingStripeSessionRef.current;
    pendingStripeSessionRef.current = null;
    if (pending.kind === 'custom_story') {
      void apiRequest<{
        unlocked: boolean;
        newlyUnlocked: boolean;
        account: AccountState;
      }>('/api/stripe/custom-story/verify', {
        method: 'POST',
        body: { sessionId: pending.sid },
      }).then((res) => {
        if (res.ok && res.data.unlocked) {
          setAccount(res.data.account);
          showToast('¡"Diseña tu historia" desbloqueado! Ya puedes crear tu propio universo.');
        } else if (!res.ok) {
          showToast(res.error);
        }
      });
      return;
    }
    void apiRequest<{
      credited: boolean;
      coins: number;
      onlineProfile: OnlineProfileState;
    }>('/api/online/store/verify-session', {
      method: 'POST',
      body: { sessionId: pending.sid },
    }).then((res) => {
      if (res.ok) {
        setOnlineProfile(res.data.onlineProfile);
        if (res.data.credited) {
          showToast(`¡Pago confirmado! +${res.data.coins} Coins añadidos a tu cuenta.`);
        } else {
          showToast(`Compra verificada (+${res.data.coins} Coins ya acreditados en tu saldo).`);
        }
      }
    });
  }, [isAuthenticated]);

  const startCoinCheckout = async (
    packId: string
  ): Promise<{ ok: boolean; url?: string; error?: string }> => {
    const res = await apiRequest<{ configured?: boolean; url?: string; error?: string }>(
      '/api/online/store/checkout',
      {
        method: 'POST',
        body: { packId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return { ok: false, error: res.error };
    }
    return { ok: true, url: res.data.url };
  };

  const startCustomStoryCheckout = async (): Promise<{
    ok: boolean;
    url?: string;
    alreadyUnlocked?: boolean;
    error?: string;
  }> => {
    const res = await apiRequest<{
      configured?: boolean;
      alreadyUnlocked?: boolean;
      account?: AccountState;
      url?: string;
      error?: string;
    }>('/api/stripe/custom-story/checkout', {
      method: 'POST',
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    if (res.data.alreadyUnlocked && res.data.account) {
      setAccount(res.data.account);
      return { ok: true, alreadyUnlocked: true };
    }
    return { ok: true, url: res.data.url };
  };

  const startDonationCheckout = async (
    amountEur: number
  ): Promise<{ ok: boolean; url?: string; error?: string }> => {
    const res = await apiRequest<{ configured?: boolean; url?: string; error?: string }>(
      '/api/stripe/donation/checkout',
      {
        method: 'POST',
        body: { amountEur },
      }
    );
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    return { ok: true, url: res.data.url };
  };

  const joinOnlineLeague = async (leagueId: string) => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      leagues: OnlineLeague[];
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}/join`, {
      method: 'POST',
    });
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(res.data.onlineProfile);
    setOnlineLeagues(res.data.leagues);
    const joined = res.data.leagues.find((l) => l.id === leagueId);
    if (joined) {
      showToast(`Te has unido a "${joined.name}" (${joined.scheduleTime} · ${joined.country}).`);
    }
  };

  const leaveOnlineLeague = async (leagueId: string): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      leagues: OnlineLeague[];
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}/leave`, {
      method: 'POST',
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(res.data.onlineProfile);
    setOnlineLeagues(res.data.leagues);
    showToast('Has salido de la liga correctamente.');
    return true;
  };

  const deleteOnlineLeague = async (leagueId: string): Promise<boolean> => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      leagues: OnlineLeague[];
      deletedLeagueId: string;
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineProfile(res.data.onlineProfile);
    setOnlineLeagues(res.data.leagues);
    showToast('Liga eliminada de forma permanente de la base de datos.');
    return true;
  };

  const selectActiveLeague = async (leagueId: string | null) => {
    const res = await apiRequest<{ onlineProfile: OnlineProfileState }>(
      '/api/online/leagues/select',
      {
        method: 'POST',
        body: { leagueId },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setOnlineProfile(res.data.onlineProfile);
  };

  const sendLeagueChat = async (leagueId: string, text: string): Promise<boolean> => {
    const res = await apiRequest<{ message: OnlineChatMessage; league: OnlineLeague }>(
      `/api/online/leagues/${encodeURIComponent(leagueId)}/chat`,
      {
        method: 'POST',
        body: { text },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineLeagues((prev) =>
      prev.map((lg) => (lg.id === leagueId ? res.data.league : lg))
    );
    return true;
  };

  const saveLeagueStrategy = async (
    leagueId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ): Promise<boolean> => {
    const res = await apiRequest<{ strategy: OnlinePreRaceStrategy; leagues: OnlineLeague[] }>(
      `/api/online/leagues/${encodeURIComponent(leagueId)}/strategy`,
      {
        method: 'POST',
        body: strategy,
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setOnlineLeagues(res.data.leagues);
    showToast('Setup y estrategia guardados para la carrera.');
    return true;
  };

  const runLeaguePractice = async (
    leagueId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ): Promise<{
    ok: boolean;
    lapTimeSec?: number;
    bestLapSec?: number;
    runsUsed?: number;
    feedback?: string;
  }> => {
    const res = await apiRequest<{
      lapTimeSec: number;
      bestLapSec: number;
      runsUsed: number;
      feedback: string;
      leagues: OnlineLeague[];
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}/practice`, {
      method: 'POST',
      body: strategy,
    });
    if (!res.ok) {
      showToast(res.error);
      return { ok: false };
    }
    setOnlineLeagues(res.data.leagues);
    showToast(
      `Práctica ${res.data.runsUsed}/3 · Vuelta: ${res.data.lapTimeSec.toFixed(3)}s`
    );
    return { ok: true, ...res.data };
  };

  const runLeagueQualy = async (
    leagueId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ): Promise<{ ok: boolean; lapTimeSec?: number; gridPosition?: number }> => {
    const res = await apiRequest<{
      lapTimeSec: number;
      gridPosition: number;
      leagues: OnlineLeague[];
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}/qualy`, {
      method: 'POST',
      body: strategy,
    });
    if (!res.ok) {
      showToast(res.error);
      return { ok: false };
    }
    setOnlineLeagues(res.data.leagues);
    showToast(
      `Clasificación (1 vuelta): P${res.data.gridPosition} en parrilla (${res.data.lapTimeSec.toFixed(3)}s).`
    );
    return {
      ok: true,
      lapTimeSec: res.data.lapTimeSec,
      gridPosition: res.data.gridPosition,
    };
  };

  const completeOnlineLeagueRace = async (
    leagueId: string,
    p1Pos: number,
    p2Pos: number,
    raceClassification?: {
      id: string;
      name: string;
      teamName: string;
      teamColor?: string;
      gapSec?: number;
      position: number;
      dnf?: boolean;
    }[]
  ) => {
    const res = await apiRequest<{
      account: AccountState;
      onlineProfile: OnlineProfileState;
      leagues: OnlineLeague[];
      rankedPlayers: RankedServerPlayer[];
      reward: {
        xpEarned: number;
        newOnlineLevel: number;
        coinsEarned: number;
        prizeM: number;
        intelligenceEarned?: number;
      };
      podiumSummary?: OnlinePodiumSummary;
    }>(`/api/online/leagues/${encodeURIComponent(leagueId)}/race`, {
      method: 'POST',
      body: { p1Pos, p2Pos, raceClassification },
    });
    if (!res.ok) {
      showToast(res.error);
      return {
        xpEarned: 0,
        newOnlineLevel: onlineProfile.onlineLevel,
        coinsEarned: 0,
        prizeM: 0,
      };
    }

    skipNextSyncRef.current = true;
    setAccount(res.data.account);
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    setOnlineLeagues(res.data.leagues);
    setRankedServerPlayers(res.data.rankedPlayers);
    if (res.data.podiumSummary) {
      setLastOnlinePodium(res.data.podiumSummary);
    }

    const { xpEarned, coinsEarned, prizeM, intelligenceEarned } = res.data.reward;
    showToast(
      `Carrera de Liga cerrada (P${p1Pos}): +${xpEarned} XP, +€${prizeM}M${intelligenceEarned ? `, +${intelligenceEarned} P. Int` : ''}${coinsEarned > 0 ? ` y +${coinsEarned} Coins` : ''}.`
    );
    return { ...res.data.reward, podiumSummary: res.data.podiumSummary };
  };

  const refreshCommunityRooms = async () => {
    const res = await apiRequest<{ rooms: CommunityRaceRoom[] }>('/api/online/community');
    if (res.ok) setCommunityRooms(res.data.rooms);
  };

  const sendCommunityChat = async (roomId: string, text: string): Promise<boolean> => {
    const res = await apiRequest<{ message: OnlineChatMessage; room: CommunityRaceRoom }>(
      `/api/online/community/${encodeURIComponent(roomId)}/chat`,
      {
        method: 'POST',
        body: { text },
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setCommunityRooms((prev) => prev.map((rm) => (rm.id === roomId ? res.data.room : rm)));
    return true;
  };

  const saveCommunityStrategy = async (
    roomId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ): Promise<boolean> => {
    const res = await apiRequest<{ strategy: OnlinePreRaceStrategy; room: CommunityRaceRoom }>(
      `/api/online/community/${encodeURIComponent(roomId)}/strategy`,
      {
        method: 'POST',
        body: strategy,
      }
    );
    if (!res.ok) {
      showToast(res.error);
      return false;
    }
    setCommunityRooms((prev) => prev.map((rm) => (rm.id === roomId ? res.data.room : rm)));
    showToast('Estrategia guardada en la sala comunitaria.');
    return true;
  };

  const runCommunityPractice = async (
    roomId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ) => {
    const res = await apiRequest<{
      lapTimeSec: number;
      bestLapSec: number;
      runsUsed: number;
      feedback: string;
      room: CommunityRaceRoom;
    }>(`/api/online/community/${encodeURIComponent(roomId)}/practice`, {
      method: 'POST',
      body: strategy,
    });
    if (!res.ok) {
      showToast(res.error);
      return { ok: false };
    }
    setCommunityRooms((prev) => prev.map((rm) => (rm.id === roomId ? res.data.room : rm)));
    showToast(`Práctica ${res.data.runsUsed}/3 · Vuelta: ${res.data.lapTimeSec.toFixed(3)}s`);
    return { ok: true, ...res.data };
  };

  const runCommunityQualy = async (
    roomId: string,
    strategy: Partial<OnlinePreRaceStrategy>
  ) => {
    const res = await apiRequest<{
      lapTimeSec: number;
      gridPosition: number;
      room: CommunityRaceRoom;
    }>(`/api/online/community/${encodeURIComponent(roomId)}/qualy`, {
      method: 'POST',
      body: strategy,
    });
    if (!res.ok) {
      showToast(res.error);
      return { ok: false };
    }
    setCommunityRooms((prev) => prev.map((rm) => (rm.id === roomId ? res.data.room : rm)));
    showToast(
      `Clasificación Comunidad (1 vuelta): P${res.data.gridPosition} (${res.data.lapTimeSec.toFixed(3)}s).`
    );
    return {
      ok: true,
      lapTimeSec: res.data.lapTimeSec,
      gridPosition: res.data.gridPosition,
    };
  };

  const completeCommunityRace = async (
    roomId: string,
    p1Pos: number,
    p2Pos: number,
    raceClassification?: {
      id: string;
      name: string;
      teamName: string;
      teamColor?: string;
      gapSec?: number;
      position: number;
      dnf?: boolean;
    }[]
  ) => {
    const res = await apiRequest<{
      account: AccountState;
      onlineProfile: OnlineProfileState;
      rooms: CommunityRaceRoom[];
      reward: {
        xpEarned: number;
        newOnlineLevel: number;
        prizeM: number;
        intelligenceEarned?: number;
      };
      podiumSummary?: OnlinePodiumSummary;
    }>(`/api/online/community/${encodeURIComponent(roomId)}/race`, {
      method: 'POST',
      body: { p1Pos, p2Pos, raceClassification },
    });
    if (!res.ok) {
      showToast(res.error);
      return { xpEarned: 0, newOnlineLevel: onlineProfile.onlineLevel, prizeM: 0 };
    }
    skipNextSyncRef.current = true;
    setAccount(res.data.account);
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    setCommunityRooms(res.data.rooms);
    if (res.data.podiumSummary) {
      setLastOnlinePodium(res.data.podiumSummary);
    }
    showToast(
      `Carrera Comunidad finalizada (P${p1Pos}): +${res.data.reward.xpEarned} XP, +€${res.data.reward.prizeM}M${res.data.reward.intelligenceEarned ? ` y +${res.data.reward.intelligenceEarned} P. Int` : ''}.`
    );
    return { ...res.data.reward, podiumSummary: res.data.podiumSummary };
  };

  const closeOrClaimRankedCycle = async () => {
    const res = await apiRequest<{
      onlineProfile: OnlineProfileState;
      rankedPlayers: RankedServerPlayer[];
      outcome: {
        oldTier: OnlineRankedTier;
        newTier: OnlineRankedTier;
        rankPos: number;
        prizeM: number;
        outcomeLabel: string;
      };
    }>('/api/online/ranked/claim-cycle', {
      method: 'POST',
    });
    if (!res.ok) {
      showToast(res.error);
      return { ok: false, error: res.error };
    }
    setOnlineProfile(hydrateOnlineProfile(res.data.onlineProfile));
    setRankedServerPlayers(res.data.rankedPlayers);
    const { outcomeLabel, prizeM } = res.data.outcome;
    showToast(
      `Ciclo Ranked 7 días cerrado: ${outcomeLabel}${prizeM > 0 ? ` (+€${prizeM}M premio)` : ''}.`
    );
    return { ok: true, ...res.data.outcome };
  };

  return (
    <GameContext.Provider
      value={{
        view,
        setView,
        storyTab,
        setStoryTab,
        selectedDiscipline,
        setSelectedDiscipline,
        account,
        isAuthenticated,
        introReplayNonce,
        settings,
        settingsOpen,
        setSettingsOpen,
        updateSettings,
        musicEnergyMode,
        setMusicEnergyMode,
        loginAccount,
        registerAccount,
        logoutAccount,
        getAdminStatus,
        claimAdminAccess,
        listAdminAccounts,
        createSecondaryAdminAccount,
        story,
        onlineLivery,
        customizerReturnTarget,
        openCarCustomizer,
        exitCarCustomizer,
        updateLivery,
        toast,
        clearToast: () => setToast(null),
        showToast,
        open2026TabletOffer,
        unlockTablet,
        acceptBankruptcyAndStart,
        startStoryWithDifficulty,
        startCustomStory,
        continueStory,
        saveAndExitStory,
        deleteStoryAndRestart,
        dismissTutorial,
        acknowledgeCalendarUnlock,
        upgradeHQModule,
        replaceCarPart,
        upgradeSimulator,
        runSimulatorTraining,
        createTyreBrand,
        hireDriver,
        releaseDriver,
        renewDriver,
        hireAcademyEmergencyDriver,
        penalizeDriverPatience,
        hireStaff,
        markEmailRead,
        signSponsorContract,
        breakSponsorContract,
        refreshSponsorOffers,
        setWeekendPhase,
        consumeWeekendTyre,
        ensureEmergencyRaceTyres,
        submitPracticeSetup,
        completeQualy,
        completeStoryRace,
        resolveSeasonEnd,
        onlineProfile,
        onlineLeagues,
        onlineAuctions,
        communityRooms,
        rankedServerPlayers,
        recentSignups,
        latestSignupBanner,
        dismissSignupBanner: () => setLatestSignupBanner(null),
        lastOnlinePodium,
        clearOnlinePodium: () => setLastOnlinePodium(null),
        serverClockOffsetMs,
        liveRaceSnapshot,
        liveRaceEvents,
        lastRaceCommandAck,
        lastRaceFinished,
        lastRaceCancelled,
        wsConnected,
        joinRaceRoom,
        leaveRaceRoom,
        sendRaceCommand,
        subscribeLeagueWs,
        refreshOnlineLeagues,
        fetchLeagueRaceDetail,
        clearLiveRaceState,
        startCoinCheckout,
        startCustomStoryCheckout,
        startDonationCheckout,
        buyMoneyWithCoins,
        buyIntelligenceWithCoins,
        buyRepairWithCoins,
        unlockTrackSkin,
        equipTrackSkin,
        unlockHelmetSkin,
        equipHelmetSkin,
        selectOnlineSponsor,
        upgradeOnlineHQ,
        upgradeOnlineHQBuilding,
        upgradeOnlineCarStat,
        repairOnlineCarPart,
        updateOnlineCarConfig,
        trainOnlineDriver,
        healOnlineDriver,
        activateOnlineStaff,
        releaseOnlineStaff,
        refreshOnlineAuctions,
        placeAuctionBid,
        refreshOnlineMarket,
        buyOnlineDriver,
        sellOnlineDriver,
        createOnlineLeague,
        joinOnlineLeague,
        leaveOnlineLeague,
        deleteOnlineLeague,
        selectActiveLeague,
        sendLeagueChat,
        saveLeagueStrategy,
        runLeaguePractice,
        runLeagueQualy,
        completeOnlineLeagueRace,
        refreshCommunityRooms,
        sendCommunityChat,
        saveCommunityStrategy,
        runCommunityPractice,
        runCommunityQualy,
        completeCommunityRace,
        subscribeWsRoom,
        closeOrClaimRankedCycle,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
