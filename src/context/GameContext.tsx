import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DIFFICULTIES,
  DISCIPLINES_CONFIG,
  generateSponsorPool,
  getDisciplineBankruptcyEmail,
  getDisciplineCircuits,
  getDisciplinePostAcceptEmails,
  getSeasonCalendar,
  INITIAL_CAR_PARTS,
  INITIAL_HQ_MODULES,
  RIVAL_TEAMS_DATA,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  getMaxTierIndex,
  isCategoryUnlocked,
  makeCategoryKey,
} from '../data/progressionTree';
import {
  computeFairnessScore,
  computeOnlineLevelProgress,
  generateInitialRankedPlayers,
  generateOnlineMarketPool,
  getOnlineHqUpgradeCostM,
  getWeeklyRankedPrizeM,
  INITIAL_ONLINE_HQ_MODULES,
  INITIAL_PUBLIC_LEAGUES,
  ONLINE_SPONSORS,
  TRACK_SKINS,
} from '../data/onlineData';
import {
  AccountState,
  AppView,
  CarLivery,
  CarPartId,
  CarSetup,
  DifficultyId,
  DisciplineId,
  DriverImportance,
  GameSettings,
  HiredDriver,
  HQModuleId,
  InboxMessage,
  MarketDriver,
  MarketStaff,
  OnlineHQModuleId,
  OnlineLeague,
  OnlineMarketDriver,
  OnlineProfileState,
  OnlineRankedTier,
  PracticeParamFeedback,
  PracticeSessionReport,
  RankedServerPlayer,
  SessionTimesheetRow,
  SetupFeedbackLevel,
  SponsorContract,
  SponsorSlotType,
  StaffImportance,
  StandingsDriverEntry,
  StandingsTeamEntry,
  StoryState,
  StoryTab,
  TrackSkinId,
  TyreCompoundId,
} from '../types';

const ACCOUNT_STORAGE_KEY = 'ms_manager_account_v2';
const STORY_STORAGE_KEY = 'ms_manager_story_v3';
const AUTH_SESSION_KEY = 'ms_manager_auth_session_v1';
const AUTH_USERS_KEY = 'ms_manager_users_v1';
const SETTINGS_STORAGE_KEY = 'ms_manager_settings_v2';
const ONLINE_PROFILE_STORAGE_KEY = 'ms_manager_online_profile_v1';
const ONLINE_LEAGUES_STORAGE_KEY = 'ms_manager_online_leagues_v1';
const RANKED_SERVER_STORAGE_KEY = 'ms_manager_ranked_server_v1';

interface StoredUserRecord {
  username: string;
  teamName: string;
  email?: string;
  password: string;
  account: AccountState;
}

const DEFAULT_ACCOUNT: AccountState = {
  username: 'Mánager Alfa',
  teamName: 'Scuderia Apex',
  xp: 120,
  level: 2,
  onlineWins: 1,
  onlineRaces: 4,
};

const DEFAULT_SETTINGS: GameSettings = {
  audioEnabled: true,
  musicVolume: 55,
  sfxVolume: 75,
  musicSource: 'rock_synth',
  musicTrackUrl: '/audio/opening.mp3',
  quality3D: 'auto',
  defaultRaceCamera: 'satelite',
};

const DEFAULT_LIVERY: CarLivery = {
  primaryColor: '#00dce3',
  secondaryColor: '#12121d',
  accentColor: '#e00600',
  number: '27',
  finish: 'carbono',
};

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
  drivers: HiredDriver[]
): { driverStandings: StandingsDriverEntry[]; teamStandings: StandingsTeamEntry[] } {
  const driverStandings: StandingsDriverEntry[] = [];
  const teamStandings: StandingsTeamEntry[] = [
    { teamName, teamColor, isPlayer: true, points: 0, wins: 0 },
  ];

  drivers.forEach((d, i) => {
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
    if (i > 1) return;
  });

  if (drivers.length === 0) {
    driverStandings.push(
      {
        id: 'p1-placeholder',
        name: 'Piloto Titular #1',
        teamName,
        teamColor,
        isPlayer: true,
        points: 0,
        wins: 0,
        podiums: 0,
      },
      {
        id: 'p2-placeholder',
        name: 'Piloto Titular #2',
        teamName,
        teamColor,
        isPlayer: true,
        points: 0,
        wins: 0,
        podiums: 0,
      }
    );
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
  const rep = difficulty === 'simple' ? 50 : difficulty === 'desafiante' ? 42 : 34;
  const fama = difficulty === 'estresante' ? 30 : 38;
  const { driverStandings, teamStandings } = buildInitialStandings(
    teamName,
    DEFAULT_LIVERY.primaryColor,
    []
  );

  const starterOffer = getDisciplineBankruptcyEmail(discipline);
  const initialEmails: InboxMessage[] = options.bankruptcyOfferAccepted
    ? [
        { ...starterOffer, read: true },
        ...getDisciplinePostAcceptEmails(discipline).map((e) => ({ ...e })),
      ]
    : [{ ...starterOffer }];

  return {
    initialized: true,
    discipline,
    seriesTierIndex: 0,
    difficulty,
    teamName,
    budgetM: diff.startBudgetM,
    moral: difficulty === 'simple' ? 76 : difficulty === 'desafiante' ? 66 : 54,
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
  };
}

export function isRosterComplete(story: StoryState | null): boolean {
  if (!story) return false;
  return (
    story.drivers.length === 2 &&
    story.staff.race_engineer !== null &&
    story.staff.tech_engineer !== null &&
    story.staff.strategist !== null
  );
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
  loginAccount: (username: string, password: string) => { ok: boolean; error?: string };
  registerAccount: (payload: {
    username: string;
    teamName: string;
    email?: string;
    password: string;
  }) => { ok: boolean; error?: string };
  quickDemoLogin: () => void;
  restoreAlphaAccount: () => void;
  logoutAccount: () => void;
  replayIntro: () => void;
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
  submitPracticeSetup: (
    phase: 'p1' | 'p2' | 'p3',
    setup: CarSetup,
    compound: TyreCompoundId,
    practiceDriverSlot?: 1 | 2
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
    }[]
  ) => RaceCompletionSummary;
  resolveSeasonEnd: (
    targetDisciplineOrAscend: DisciplineId | boolean,
    targetTierIndex?: number
  ) => void;
  // Online Completo
  onlineProfile: OnlineProfileState;
  onlineLeagues: OnlineLeague[];
  rankedServerPlayers: RankedServerPlayer[];
  unlockOnlineTestLevel10: () => void;
  buyCoinPack: (coins: number, priceEur: number) => void;
  buyMoneyWithCoins: (moneyM: number, coinsCost: number) => boolean;
  buyTrackSkin: (skinId: TrackSkinId, priceEur: number, famaBonus: number) => void;
  equipTrackSkin: (skinId: TrackSkinId) => void;
  selectOnlineSponsor: (sponsorId: string) => void;
  upgradeOnlineHQ: (moduleId: OnlineHQModuleId) => void;
  refreshOnlineMarket: (useCoins?: boolean) => void;
  buyOnlineDriver: (driver: OnlineMarketDriver) => boolean;
  sellOnlineDriver: (driverId: string) => void;
  createOnlineLeague: (payload: {
    name: string;
    description: string;
    country: string;
    scheduleTime: string;
    discipline: DisciplineId;
    logoUrl: string;
  }) => boolean;
  joinOnlineLeague: (leagueId: string) => void;
  selectActiveLeague: (leagueId: string | null) => void;
  completeOnlineLeagueRace: (
    leagueId: string,
    p1Pos: number,
    p2Pos: number,
    raceClassification?: { id: string; name: string; teamName: string; position: number; dnf?: boolean }[]
  ) => { xpEarned: number; newOnlineLevel: number; coinsEarned: number; prizeM: number };
  closeOrClaimRankedCycle: () => {
    oldTier: OnlineRankedTier;
    newTier: OnlineRankedTier;
    rankPos: number;
    prizeM: number;
    outcomeLabel: string;
  };
  completeOnlineRace: (pos: number) => { xpEarned: number };
}

const GameContext = createContext<GameContextValue | null>(null);

function hasValidAuthSession(): boolean {
  try {
    return localStorage.getItem(AUTH_SESSION_KEY) === 'active';
  } catch {
    return false;
  }
}

function normalizeUserKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function readStoredUsers(): StoredUserRecord[] {
  try {
    const raw = localStorage.getItem(AUTH_USERS_KEY);
    if (raw) return JSON.parse(raw) as StoredUserRecord[];
  } catch {
    // ignore
  }
  return [];
}

function upsertStoredUser(acc: AccountState, password = ''): void {
  try {
    const users = readStoredUsers();
    const key = normalizeUserKey(acc.username);
    const idx = users.findIndex((u) => normalizeUserKey(u.username) === key);
    if (idx >= 0) {
      users[idx] = {
        ...users[idx],
        username: acc.username,
        teamName: acc.teamName ?? users[idx].teamName,
        email: acc.email ?? users[idx].email,
        password: password || users[idx].password,
        account: acc,
      };
    } else {
      users.push({
        username: acc.username,
        teamName: acc.teamName ?? 'Scuderia Apex',
        email: acc.email,
        password,
        account: acc,
      });
    }
    localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore
  }
}

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => hasValidAuthSession());
  const [view, setView] = useState<AppView>(() =>
    hasValidAuthSession() ? 'main_menu' : 'auth'
  );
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
        const parsed = JSON.parse(raw) as Partial<GameSettings>;
        const safeUrl =
          parsed.musicTrackUrl && parsed.musicTrackUrl.startsWith('blob:')
            ? DEFAULT_SETTINGS.musicTrackUrl
            : parsed.musicTrackUrl ?? DEFAULT_SETTINGS.musicTrackUrl;
        return { ...DEFAULT_SETTINGS, ...parsed, musicTrackUrl: safeUrl };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [account, setAccount] = useState<AccountState>(() => {
    try {
      const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (raw) return { ...DEFAULT_ACCOUNT, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_ACCOUNT;
  });

  const [story, setStory] = useState<StoryState | null>(() => {
    try {
      const raw = localStorage.getItem(STORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoryState;
        if (parsed && Array.isArray(parsed.hqModules) && Array.isArray(parsed.carParts)) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [onlineLivery, setOnlineLivery] = useState<CarLivery>({
    primaryColor: '#e00600',
    secondaryColor: '#12121d',
    accentColor: '#00f7ff',
    number: '11',
    finish: 'brillo',
  });

  const [onlineProfile, setOnlineProfile] = useState<OnlineProfileState>(() => {
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const starterPool = generateOnlineMarketPool(1, 12);
    const defaultProfile: OnlineProfileState = {
      onlineLevel: 1,
      onlineXp: 0,
      coins: 4,
      onlineBudgetM: 8.5,
      onlineFama: 25,
      leaguesCreatedCount: 0,
      activeLeagueId: null,
      joinedLeagueIds: [],
      ownedTrackSkins: ['default'],
      equippedTrackSkin: 'default',
      hqModules: INITIAL_ONLINE_HQ_MODULES.map((m) => ({ ...m })),
      drivers: starterPool.slice(0, 2),
      marketPool: starterPool.slice(2),
      activeSponsorId: ONLINE_SPONSORS[0].id,
      sponsorProgressRaces: 0,
      rankedTier: 'Learner',
      weeklyWins: 0,
      weeklyPoints: 0,
      weeklyRaces: 0,
      lastCycleClaimAt: Date.now(),
      cycleDurationDays: 7,
      rankedCycleEndsAt: Date.now() + sevenDaysMs,
    };
    try {
      const raw = localStorage.getItem(ONLINE_PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OnlineProfileState>;
        return {
          ...defaultProfile,
          ...parsed,
          hqModules: Array.isArray(parsed.hqModules)
            ? parsed.hqModules
            : defaultProfile.hqModules,
          ownedTrackSkins: Array.isArray(parsed.ownedTrackSkins)
            ? parsed.ownedTrackSkins
            : ['default'],
        };
      }
    } catch {
      // ignore
    }
    return defaultProfile;
  });

  const [onlineLeagues, setOnlineLeagues] = useState<OnlineLeague[]>(() => {
    try {
      const raw = localStorage.getItem(ONLINE_LEAGUES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as OnlineLeague[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_PUBLIC_LEAGUES;
  });

  const [rankedServerPlayers, setRankedServerPlayers] = useState<RankedServerPlayer[]>(() => {
    try {
      const raw = localStorage.getItem(RANKED_SERVER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RankedServerPlayer[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return generateInitialRankedPlayers();
  });

  const [customizerReturnTarget, setCustomizerReturnTarget] = useState<
    'story_pc' | 'online_mode' | 'main_menu'
  >('main_menu');

  useEffect(() => {
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
      upsertStoredUser(account);
    } catch {
      // ignore
    }
  }, [account]);

  useEffect(() => {
    try {
      if (story) {
        localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify(story));
      } else {
        localStorage.removeItem(STORY_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [story]);

  useEffect(() => {
    try {
      const toStore = {
        ...settings,
        musicTrackUrl: settings.musicTrackUrl.startsWith('blob:')
          ? DEFAULT_SETTINGS.musicTrackUrl
          : settings.musicTrackUrl,
      };
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(ONLINE_PROFILE_STORAGE_KEY, JSON.stringify(onlineProfile));
    } catch {
      // ignore
    }
  }, [onlineProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(ONLINE_LEAGUES_STORAGE_KEY, JSON.stringify(onlineLeagues));
    } catch {
      // ignore
    }
  }, [onlineLeagues]);

  useEffect(() => {
    try {
      localStorage.setItem(RANKED_SERVER_STORAGE_KEY, JSON.stringify(rankedServerPlayers));
    } catch {
      // ignore
    }
  }, [rankedServerPlayers]);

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
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const loginAccount = (username: string, password: string): { ok: boolean; error?: string } => {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { ok: false, error: 'Introduce tu usuario y contraseña.' };
    }
    const cleanKey = normalizeUserKey(cleanUser);
    const users = readStoredUsers();
    const matched = users.find((u) => normalizeUserKey(u.username) === cleanKey);
    if (matched) {
      if (matched.password && matched.password !== password) {
        return { ok: false, error: 'Contraseña incorrecta.' };
      }
      upsertStoredUser(account);
      setAccount(matched.account);
      localStorage.setItem(AUTH_SESSION_KEY, 'active');
      setIsAuthenticated(true);
      setView('main_menu');
      showToast(`Bienvenido de nuevo al paddock, ${matched.account.username}.`);
      return { ok: true };
    }

    if (
      users.length === 0 ||
      normalizeUserKey(account.username) === cleanKey ||
      cleanKey === 'manager alfa'
    ) {
      if (password.length < 4) {
        return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
      }
      upsertStoredUser(account);
      const nextAcc: AccountState =
        normalizeUserKey(account.username) === cleanKey
          ? account
          : cleanKey === 'manager alfa'
            ? { ...DEFAULT_ACCOUNT, username: 'Mánager Alfa', level: 77, xp: 7600 }
            : { ...DEFAULT_ACCOUNT, username: cleanUser };
      upsertStoredUser(nextAcc, password);
      setAccount(nextAcc);
      localStorage.setItem(AUTH_SESSION_KEY, 'active');
      setIsAuthenticated(true);
      setView('main_menu');
      showToast(`Sesión iniciada como ${nextAcc.username}.`);
      return { ok: true };
    }

    return { ok: false, error: 'Usuario no encontrado. Regístrate en la pestaña contigua.' };
  };

  const registerAccount = (payload: {
    username: string;
    teamName: string;
    email?: string;
    password: string;
  }): { ok: boolean; error?: string } => {
    const cleanUser = payload.username.trim();
    const cleanTeam = payload.teamName.trim();
    if (cleanUser.length < 2) {
      return { ok: false, error: 'El nombre de usuario necesita al menos 2 caracteres.' };
    }
    if (cleanTeam.length < 2) {
      return { ok: false, error: 'Indica el nombre de tu escudería.' };
    }
    if (payload.password.length < 6) {
      return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
    }

    upsertStoredUser(account);
    const users = readStoredUsers();
    if (users.some((u) => normalizeUserKey(u.username) === normalizeUserKey(cleanUser))) {
      return { ok: false, error: 'Ese nombre de usuario ya está registrado.' };
    }

    const newAcc: AccountState = {
      username: cleanUser,
      teamName: cleanTeam,
      email: payload.email?.trim() || undefined,
      xp: 0,
      level: 1,
      onlineWins: 0,
      onlineRaces: 0,
    };

    const nextUsers: StoredUserRecord[] = [
      ...users,
      {
        username: cleanUser,
        teamName: cleanTeam,
        email: newAcc.email,
        password: payload.password,
        account: newAcc,
      },
    ];
    try {
      localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(nextUsers));
      localStorage.setItem(AUTH_SESSION_KEY, 'active');
    } catch {
      // ignore
    }

    setAccount(newAcc);
    setIsAuthenticated(true);
    setView('main_menu');
    showToast(`Escudería ${cleanTeam} registrada. ¡Bienvenido, ${cleanUser}!`);
    return { ok: true };
  };

  const quickDemoLogin = () => {
    localStorage.setItem(AUTH_SESSION_KEY, 'active');
    setIsAuthenticated(true);
    setView('main_menu');
    showToast(`Acceso directo al paddock (${account.username}).`);
  };

  const restoreAlphaAccount = () => {
    upsertStoredUser(account);
    const users = readStoredUsers();
    const existingAlpha = users.find((u) => normalizeUserKey(u.username) === 'manager alfa');
    const baseAcc = existingAlpha?.account ?? DEFAULT_ACCOUNT;
    const restoredAcc: AccountState = {
      ...baseAcc,
      username: 'Mánager Alfa',
      teamName: baseAcc.teamName || story?.teamName || 'Scuderia Apex',
      level: Math.max(baseAcc.level || 1, 77),
      xp: Math.max(baseAcc.xp || 0, 7600),
      onlineWins: Math.max(baseAcc.onlineWins || 0, 1),
      onlineRaces: Math.max(baseAcc.onlineRaces || 0, 4),
    };
    upsertStoredUser(restoredAcc, existingAlpha?.password ?? '');
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(restoredAcc));
      localStorage.setItem(AUTH_SESSION_KEY, 'active');
    } catch {
      // ignore
    }
    setAccount(restoredAcc);
    setSettingsOpen(false);
    setIsAuthenticated(true);
    setView('main_menu');
    showToast('Cuenta Mánager Alfa recuperada al Nivel 77.');
  };

  const logoutAccount = () => {
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // ignore
    }
    setSettingsOpen(false);
    setIsAuthenticated(false);
    setIntroReplayNonce((n) => n + 1);
    setView('auth');
    showToast('Sesión cerrada correctamente.');
  };

  const replayIntro = () => {
    setSettingsOpen(false);
    setIntroReplayNonce((n) => n + 1);
    setView('auth');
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
    if (customizerReturnTarget === 'story_pc' && story) {
      setStory((prev) => (prev ? { ...prev, livery: { ...prev.livery, ...patch } } : prev));
    } else {
      setOnlineLivery((prev) => ({ ...prev, ...patch }));
    }
  };

  const open2026TabletOffer = () => {
    const teamName = account.teamName?.trim() || 'Scuderia Apex';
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
    const teamName = account.teamName?.trim() || 'Scuderia Apex';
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

  const continueStory = () => {
    if (story) {
      setStoryTab(story.bankruptcyOfferAccepted ? 'home' : 'inbox');
      setView('story_pc');
    } else {
      setView('category_select');
    }
  };

  const saveAndExitStory = () => {
    if (story) {
      localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify(story));
      showToast('Tablet OS, progreso y telemetría guardados automáticamente.');
    }
    setView('main_menu');
  };

  const deleteStoryAndRestart = () => {
    localStorage.removeItem(STORY_STORAGE_KEY);
    setStory(null);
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
              upgradeCostM: Number((m.upgradeCostM * 1.38).toFixed(2)),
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
    if (story.drivers.length >= 2) {
      showToast('Ya tienes 2 pilotos titulares. Rescinde uno antes de fichar.');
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
          (entry.id === 'p1-placeholder' || entry.id === 'p2-placeholder')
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
    setStory((prev) => {
      if (!prev) return prev;
      const releasedIdx = prev.drivers.findIndex((d) => d.id === driverId);
      const placeholderId = releasedIdx === 1 ? 'p2-placeholder' : 'p1-placeholder';
      const placeholderName =
        releasedIdx === 1 ? 'Piloto Titular #2' : 'Piloto Titular #1';
      return {
        ...prev,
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
    showToast('Piloto liberado de la plantilla.');
  };

  const renewDriver = (
    driverId: string,
    extraRaces = 6,
    newSalaryM?: number,
    bonusM?: number,
    importance?: DriverImportance
  ): boolean => {
    if (!story) return false;
    const cost = 1.1;
    if (story.budgetM < cost) {
      showToast('Saldo insuficiente para prima de renovación (€1.1M).');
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
    showToast(`Contrato renovado (+${extraRaces} carreras y +18% paciencia).`);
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
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sponsorPool: generateSponsorPool(
          prev.reputacion,
          prev.fama,
          prev.seriesTierIndex,
          prev.seasonsCompleted
        ),
      };
    });
    showToast('Nuevas ofertas de patrocinadores recibidas según tu prestigio.');
  };

  const setWeekendPhase = (phase: StoryState['weekend']['phase']) => {
    setStory((prev) =>
      prev ? { ...prev, weekend: { ...prev.weekend, phase } } : prev
    );
  };

  const submitPracticeSetup = (
    phase: 'p1' | 'p2' | 'p3',
    setup: CarSetup,
    compound: TyreCompoundId,
    practiceDriverSlot: 1 | 2 = 1
  ): PracticeSessionReport => {
    const disc = story?.discipline ?? 'monoplazas';
    const isGT = disc === 'gt';
    const isRes = disc === 'resistencia';
    const isSinglePracticeDriver = isGT || isRes;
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
      (getLvl('engine') - 1) * 0.16 +
      (getLvl('front_wing') - 1) * 0.11 +
      (getLvl('rear_wing') - 1) * 0.11;

    const rawRows: Omit<SessionTimesheetRow, 'position' | 'gapSec'>[] = [];

    const p1 = story?.drivers[0];
    const p2 = story?.drivers[1];
    const selectedDriver = practiceDriverSlot === 2 ? (p2 ?? p1) : (p1 ?? p2);
    const playerColor = story?.livery.primaryColor ?? '#00dce3';
    const teamLabel = story?.teamName ?? 'Tu Escudería';

    const compPaceSec = (c: TyreCompoundId) => -TYRE_COMPOUND_META[c].paceBonus * 42;

    const p1SkillDelta = ((p1?.pace ?? 74) - 76) * 0.085;
    const p2SkillDelta = ((p2?.pace ?? 71) - 76) * 0.085;
    const setupDelta = (84 - evalRes.score) * 0.036;

    if (isSinglePracticeDriver) {
      const selSkillDelta = ((selectedDriver?.pace ?? 74) - 76) * 0.085;
      rawRows.push({
        id: selectedDriver?.id ?? `player-${practiceDriverSlot}`,
        name: selectedDriver?.name ?? `Piloto ${practiceDriverSlot}`,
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
    RIVAL_TEAMS_DATA.forEach((rt, tIdx) => {
      rt.drivers.forEach((drv, dIdx) => {
        const aiComp = aiCompounds[(tIdx + dIdx + phaseIdx) % aiCompounds.length];
        const aiSkillDelta = (drv.skill - 76) * 0.085;
        const microVar = (((tIdx * 7 + dIdx * 3 + phaseIdx * 5) % 9) - 4) * 0.045;
        rawRows.push({
          id: drv.id,
          name: drv.name,
          teamName: rt.team,
          teamColor: rt.primary,
          compound: aiComp,
          lapTimeSec: Number((baseSec + 0.65 - aiSkillDelta + compPaceSec(aiComp) + microVar).toFixed(3)),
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

    const testedDriverIds = isSinglePracticeDriver
      ? selectedDriver?.id
        ? [selectedDriver.id]
        : []
      : [p1?.id, p2?.id].filter((id): id is string => Boolean(id));
    const testedDriverLabel = isSinglePracticeDriver
      ? selectedDriver?.name ?? `Piloto ${practiceDriverSlot}`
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
      return {
        ...prev,
        weekend: {
          ...prev.weekend,
          phase: 'qualy_done',
          gridPosition: p1Grid,
          driver2GridPosition: prev.discipline === 'gt' ? p1Grid : p2Grid,
          gridResults,
        },
      };
    });
    showToast(
      story?.discipline === 'gt'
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
    }[]
  ): RaceCompletionSummary => {
    const diff =
      DIFFICULTIES.find((d) => d.id === (story?.difficulty ?? 'desafiante')) ?? DIFFICULTIES[1];
    const disciplineMeta = DISCIPLINES_CONFIG[story?.discipline ?? 'monoplazas'];
    const tierMeta =
      disciplineMeta.tiers[story?.seriesTierIndex ?? 0] ?? disciplineMeta.tiers[0];
    const isStress = story?.difficulty === 'estresante';
    const isSimple = story?.difficulty === 'simple';

    const isGT = story?.discipline === 'gt';
    const playerDnf = Boolean(raceClassification?.some((rc) => rc.isPlayer && rc.dnf));
    const xpEarned = Math.round(diff.baseXpPerRace * (!playerDnf && p1Pos <= 10 ? 1.25 : 1.0));
    addAccountXp(xpEarned);

    const racePoints = isGT
      ? playerDnf
        ? 0
        : PTS_TABLE[p1Pos] ?? 0
      : (PTS_TABLE[p1Pos] ?? 0) + (PTS_TABLE[p2Pos] ?? 0);
    const diffMoneyMult = isSimple ? 1.3 : isStress ? 0.82 : 1.0;

    const prizeM = Number(
      (
        (Math.max(1, 21 - p1Pos) * 0.24 + (racePoints > 0 ? 1.4 : 0.35)) *
        diffMoneyMult *
        tierMeta.prizeMultiplier
      ).toFixed(2)
    );

    const bestPos = Math.min(p1Pos, p2Pos);
    const raceSp = story?.raceSponsor ?? null;
    const objSp = story?.objectiveSponsor ?? null;
    const objectiveMet = objSp ? bestPos <= objSp.targetPos : bestPos <= 12;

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
        ? Number((story.tyreBrandPriceM * (1 + tyreMod.level * 0.28)).toFixed(2))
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
    const teamLabel = story?.teamName ?? 'Tu Escudería';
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
      pressReasons.push(`Valoración discreta de la prensa tras terminar P${p1Pos} y P${p2Pos}.`);
    } else if (pressTone === 'critica') {
      moralDelta -= isStress ? 4 : 2;
      repDelta -= isStress ? 3 : 2;
      famaDelta -= isStress ? 4 : 2;
      pressReasons.push(
        `Ataque de la prensa en ${circuit.name} por finalizar P${p1Pos} y P${p2Pos} sin cumplir expectativas.`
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
    let pressSubheadline = `Actuación correcta con ${leadDriverName} en P${p1Pos} y P${p2Pos} al caer la bandera a cuadros.`;
    let pressQuote = `"No fue un día brillante, pero sumamos datos útiles para la próxima cita." — Rueda de prensa post-GP`;

    if (pressTone === 'elogio') {
      pressHeadline = `¡Golpe de autoridad de ${teamLabel} en ${circuit.name}!`;
      pressSubheadline = `El muro acierta de pleno y lleva el monoplaza al P${bestPos}, desatando euforia en el paddock y entre patrocinadores.`;
      pressQuote = `"Hoy el equipo ejecutó cada parada y cada vuelta como candidatos reales al título." — ${pressOutlet}`;
    } else if (pressTone === 'positivo') {
      pressHeadline = `${teamLabel} suma puntos valiosos en ${circuit.name}`;
      pressSubheadline = `Solidez estratégica que deja a la escudería bien posicionada en la zona noble (P${p1Pos} / P${p2Pos}).`;
      pressQuote = `"Hay margen de mejora, pero la dirección técnica va por el camino correcto." — ${pressOutlet}`;
    } else if (pressTone === 'critica') {
      pressHeadline = `Duras críticas contra ${teamLabel} tras otro GP decepcionante en ${circuit.name}`;
      pressSubheadline =
        objSp && !objectiveMet
          ? `Acabar en P${p1Pos} y P${p2Pos} incumple el contrato con ${objSp.brandName} y abre grietas sobre la gestión de carrera.`
          : `Sin ritmo ni respuesta desde boxes, el equipo se queda fuera de la pelea (P${p1Pos} / P${p2Pos}).`;
      pressQuote = `"Con esta gestión de pista y este desgaste es imposible convencer a nadie en el paddock." — Columna de opinión, ${pressOutlet}`;
    } else if (pressTone === 'crisis') {
      pressHeadline = `CRISIS ABIERTA EN ${teamLabel.toUpperCase()}: La prensa señala al mánager tras el fiasco de ${circuit.name}`;
      pressSubheadline =
        nextObjFailStreak >= 2 && objSp
          ? `${nextObjFailStreak} carreras seguidas fallando ante ${objSp.brandName}. Los patrocinadores pierden la paciencia y el proyecto pierde credibilidad.`
          : `Desplome hasta P${p1Pos} / P${p2Pos} que dispara la presión interna, hunde la moral del garaje y daña la imagen pública.`;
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
      0.32,
      1 - (reliabilityLvl - 1) * 0.12 - ((techRating - 55) / 45) * 0.25
    );
    const basePartWear = 13.5 * enduranceMult * diffWearMult * wearMitigation;
    const avgWearLoss = Number(basePartWear.toFixed(1));

    const seasonFinished = currentRound + 1 >= activeCalendar.length;

    // Construir tabla completa de clasificación final de la carrera (20 coches)
    const colorByTeam = new Map<string, string>();
    if (story) {
      colorByTeam.set(story.teamName, story.livery.primaryColor);
    }
    RIVAL_TEAMS_DATA.forEach((rt) => colorByTeam.set(rt.team, rt.primary));

    let classificationRows: RaceClassificationRow[] = [];
    if (raceClassification && raceClassification.length > 0) {
      classificationRows = [...raceClassification]
        .sort((a, b) => a.position - b.position)
        .map((rc) => {
          const isPl = Boolean(
            rc.isPlayer ||
              (story &&
                (rc.teamName === story.teamName ||
                  story.drivers.some((d) => d.id === rc.id || d.name === rc.name)))
          );
          return {
            position: rc.position,
            id: rc.id,
            name: rc.name,
            teamName: rc.teamName,
            teamColor: rc.teamColor ?? colorByTeam.get(rc.teamName) ?? '#94a3b8',
            isPlayer: isPl,
            gapSec: rc.gapSec ?? (rc.position === 1 ? 0 : Number(((rc.position - 1) * 2.35).toFixed(3))),
            pitStops: rc.pitStops ?? 1,
            pointsEarned: rc.dnf ? 0 : PTS_TABLE[rc.position] ?? 0,
            dnf: rc.dnf,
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
        posByDriverKey.set(row.id, row.position);
        posByDriverKey.set(row.name, row.position);
      });

      const teamPointsGain = new Map<string, { pts: number; wins: number }>();
      const addTeamGain = (tName: string, pts: number, win: boolean) => {
        const cur = teamPointsGain.get(tName) ?? { pts: 0, wins: 0 };
        if (prev.discipline === 'gt') {
          // En GT cada escudería puntúa con su mejor coche en meta (equilibrio 1 coche compartido)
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
            isDnf = playerDnf;
            if (prev.discipline === 'gt') {
              finishPos = p1Pos;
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
            isDnf = Boolean(matchedRow?.dnf);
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
        subject: `${activeCircuit.name}: Balance oficial (P${p1Pos} / P${p2Pos})`,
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
      story.drivers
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
        driverStandings,
        teamStandings,
        roundHistory: [],
        weekend: {
          ...prev.weekend,
          roundIndex: 0,
          phase: isRosterComplete(prev) ? 'p1' : 'locked',
          p1Score: null,
          p2Score: null,
          p3Score: null,
          practiceReports: [],
          gridPosition: null,
          driver2GridPosition: null,
          gridResults: undefined,
        },
        emails: [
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
            timestamp: `Temporada ${prev.seasonsCompleted + 1}`,
            read: false,
          },
          ...prev.emails,
        ],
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

  const unlockOnlineTestLevel10 = () => {
    setAccount((prev) => {
      if (prev.level >= 10) return prev;
      return {
        ...prev,
        level: 10,
        xp: Math.max(prev.xp, 900),
      };
    });
    showToast('Modo Pruebas activado: cuenta global subida a Nivel 10 (Modo Online desbloqueado).');
  };

  const buyCoinPack = (coins: number, priceEur: number) => {
    setOnlineProfile((prev) => ({
      ...prev,
      coins: prev.coins + coins,
    }));
    showToast(`Compra simulada (${priceEur.toFixed(2).replace('.', ',')}€): +${coins} Coins acreditadas.`);
  };

  const buyMoneyWithCoins = (moneyM: number, coinsCost: number): boolean => {
    if (onlineProfile.coins < coinsCost) {
      showToast(`No tienes suficientes Coins (${coinsCost} requeridas).`);
      return false;
    }
    setOnlineProfile((prev) => ({
      ...prev,
      coins: prev.coins - coinsCost,
      onlineBudgetM: Number((prev.onlineBudgetM + moneyM).toFixed(2)),
    }));
    showToast(`Canje completado: +${moneyM}M en tu presupuesto Online (-${coinsCost} Coins).`);
    return true;
  };

  const buyTrackSkin = (skinId: TrackSkinId, priceEur: number, famaBonus: number) => {
    if (onlineProfile.ownedTrackSkins.includes(skinId)) {
      equipTrackSkin(skinId);
      return;
    }
    setOnlineProfile((prev) => ({
      ...prev,
      ownedTrackSkins: [...prev.ownedTrackSkins, skinId],
      equippedTrackSkin: skinId,
      onlineFama: prev.onlineFama + famaBonus,
    }));
    const meta = TRACK_SKINS.find((s) => s.id === skinId);
    showToast(
      `Skin "${meta?.name ?? skinId}" desbloqueada (${priceEur.toFixed(2).replace('.', ',')}€) y equipada (+${famaBonus} Fama).`
    );
  };

  const equipTrackSkin = (skinId: TrackSkinId) => {
    if (!onlineProfile.ownedTrackSkins.includes(skinId)) return;
    setOnlineProfile((prev) => ({ ...prev, equippedTrackSkin: skinId }));
    const meta = TRACK_SKINS.find((s) => s.id === skinId);
    showToast(`Aspecto visual "${meta?.name ?? skinId}" equipado en tus pistas 3D.`);
  };

  const selectOnlineSponsor = (sponsorId: string) => {
    const sp = ONLINE_SPONSORS.find((s) => s.id === sponsorId);
    if (!sp) return;
    if (onlineProfile.onlineLevel < sp.minOnlineLevel) {
      showToast(`${sp.brandName} exige Nivel Online ${sp.minOnlineLevel}.`);
      return;
    }
    setOnlineProfile((prev) => ({ ...prev, activeSponsorId: sp.id }));
    showToast(`Patrocinador Online activado: ${sp.brandName} (+${sp.rewardCoins} Coins/meta).`);
  };

  const upgradeOnlineHQ = (moduleId: OnlineHQModuleId) => {
    const mod = onlineProfile.hqModules.find((m) => m.id === moduleId);
    if (!mod) return;
    if (mod.level >= mod.maxLevel) {
      showToast(`${mod.name} ya alcanzó el nivel máximo (50).`);
      return;
    }
    if (mod.level >= onlineProfile.onlineLevel) {
      showToast(
        `Tope alcanzado: necesitas Nivel Online ${mod.level + 1} para mejorar ${mod.name}.`
      );
      return;
    }
    if (onlineProfile.onlineBudgetM < mod.upgradeCostM) {
      showToast(`Presupuesto insuficiente (€${mod.upgradeCostM.toFixed(2)}M requeridos).`);
      return;
    }

    const nextLvl = mod.level + 1;
    setOnlineProfile((prev) => ({
      ...prev,
      onlineBudgetM: Number((prev.onlineBudgetM - mod.upgradeCostM).toFixed(2)),
      hqModules: prev.hqModules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              level: nextLvl,
              upgradeCostM: getOnlineHqUpgradeCostM(nextLvl, moduleId),
            }
          : m
      ),
    }));
    showToast(`${mod.name} mejorado a Nivel ${nextLvl}.`);
  };

  const refreshOnlineMarket = (useCoins = false) => {
    const marketLvl =
      onlineProfile.hqModules.find((m) => m.id === 'market')?.level ?? 1;
    if (useCoins) {
      if (onlineProfile.coins < 1) {
        showToast('Necesitas 1 Coin para ojeo inmediato del mercado.');
        return;
      }
    }
    const freshPool = generateOnlineMarketPool(marketLvl, 12);
    setOnlineProfile((prev) => ({
      ...prev,
      coins: useCoins ? prev.coins - 1 : prev.coins,
      marketPool: freshPool,
    }));
    showToast('Mercado Online actualizado con nuevos pilotos aleatorios (Nvl 1–50).');
  };

  const buyOnlineDriver = (driver: OnlineMarketDriver): boolean => {
    if (onlineProfile.drivers.length >= 2) {
      showToast('Ya tienes 2 pilotos en tu alineación de liga. Vende uno primero.');
      return false;
    }
    if (onlineProfile.onlineBudgetM < driver.priceM) {
      showToast(`Presupuesto insuficiente (€${driver.priceM.toFixed(2)}M requeridos).`);
      return false;
    }
    setOnlineProfile((prev) => ({
      ...prev,
      onlineBudgetM: Number((prev.onlineBudgetM - driver.priceM).toFixed(2)),
      drivers: [...prev.drivers, driver],
      marketPool: prev.marketPool.filter((d) => d.id !== driver.id),
    }));
    showToast(`Fichaje directo completado: ${driver.name} (Nvl ${driver.level}) se une al equipo.`);
    return true;
  };

  const sellOnlineDriver = (driverId: string) => {
    const target = onlineProfile.drivers.find((d) => d.id === driverId);
    if (!target) return;
    const refund = Number((target.priceM * 0.72).toFixed(2));
    setOnlineProfile((prev) => ({
      ...prev,
      onlineBudgetM: Number((prev.onlineBudgetM + refund).toFixed(2)),
      drivers: prev.drivers.filter((d) => d.id !== driverId),
    }));
    showToast(`${target.name} traspasado (+€${refund.toFixed(2)}M recuperados).`);
  };

  const createOnlineLeague = (payload: {
    name: string;
    description: string;
    country: string;
    scheduleTime: string;
    discipline: DisciplineId;
    logoUrl: string;
  }): boolean => {
    const feeM = onlineProfile.leaguesCreatedCount === 0 ? 5 : 15;
    if (onlineProfile.onlineBudgetM < feeM) {
      showToast(
        `Saldo insuficiente para fundar la liga (requiere €${feeM}M en tu presupuesto Online).`
      );
      return false;
    }
    const cleanName = payload.name.trim();
    if (cleanName.length < 3) {
      showToast('Indica un nombre de al menos 3 caracteres para la liga.');
      return false;
    }

    const newId = `lg-user-${Date.now()}`;
    const code = `${cleanName.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, 'MS')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newLeague: OnlineLeague = {
      id: newId,
      name: cleanName,
      description:
        payload.description.trim() ||
        'Liga abierta multijugador creada para competir con amigos y comunidad.',
      country: payload.country || 'España',
      scheduleTime: payload.scheduleTime || '21:00',
      discipline: payload.discipline,
      logoUrl: payload.logoUrl,
      creatorName: account.username,
      inviteCode: code,
      isPublic: true,
      roundNumber: 1,
      totalRounds: getDisciplineCircuits(payload.discipline).length,
      nextCircuitId: getDisciplineCircuits(payload.discipline)[0]?.id ?? 'espana',
      members: [
        {
          id: 'player-self',
          managerName: account.username,
          teamName: account.teamName || 'Scuderia Apex',
          country: payload.country || 'España',
          isPlayer: true,
          points: 0,
          wins: 0,
          podiums: 0,
          fastestLaps: 0,
          racesCompleted: 0,
          teamColor: onlineLivery.primaryColor,
        },
      ],
    };

    setOnlineLeagues((prev) => [newLeague, ...prev]);
    setOnlineProfile((prev) => ({
      ...prev,
      onlineBudgetM: Number((prev.onlineBudgetM - feeM).toFixed(2)),
      leaguesCreatedCount: prev.leaguesCreatedCount + 1,
      activeLeagueId: newId,
      joinedLeagueIds: [...prev.joinedLeagueIds, newId],
    }));
    showToast(`¡Liga "${cleanName}" fundada (-€${feeM}M)! Código de invitación: ${code}`);
    return true;
  };

  const joinOnlineLeague = (leagueId: string) => {
    const target = onlineLeagues.find((l) => l.id === leagueId);
    if (!target) return;

    setOnlineLeagues((prev) =>
      prev.map((lg) => {
        if (lg.id !== leagueId) return lg;
        const alreadyIn = lg.members.some((m) => m.id === 'player-self');
        if (alreadyIn) return lg;
        return {
          ...lg,
          members: [
            ...lg.members,
            {
              id: 'player-self',
              managerName: account.username,
              teamName: account.teamName || 'Scuderia Apex',
              country: 'España',
              isPlayer: true,
              points: 0,
              wins: 0,
              podiums: 0,
              fastestLaps: 0,
              racesCompleted: 0,
              teamColor: onlineLivery.primaryColor,
            },
          ],
        };
      })
    );

    setOnlineProfile((prev) => ({
      ...prev,
      activeLeagueId: leagueId,
      joinedLeagueIds: prev.joinedLeagueIds.includes(leagueId)
        ? prev.joinedLeagueIds
        : [...prev.joinedLeagueIds, leagueId],
    }));
    showToast(`Te has unido a "${target.name}" (${target.scheduleTime} · ${target.country}).`);
  };

  const selectActiveLeague = (leagueId: string | null) => {
    setOnlineProfile((prev) => ({ ...prev, activeLeagueId: leagueId }));
  };

  const completeOnlineLeagueRace = (
    leagueId: string,
    p1Pos: number,
    p2Pos: number,
    raceClassification?: { id: string; name: string; teamName: string; position: number; dnf?: boolean }[]
  ) => {
    const bestPos = Math.min(p1Pos, p2Pos);
    const ptsEarned = (PTS_TABLE[p1Pos] ?? 0) + (PTS_TABLE[p2Pos] ?? 0);
    const wonRace = bestPos === 1;
    const podiumCount = (p1Pos <= 3 ? 1 : 0) + (p2Pos <= 3 ? 1 : 0);

    const activeSp = ONLINE_SPONSORS.find((s) => s.id === onlineProfile.activeSponsorId);
    const sponsorMet = activeSp ? bestPos <= activeSp.targetPos : false;
    const coinsEarned = sponsorMet && activeSp ? activeSp.rewardCoins : 0;
    const sponsorMoneyM = sponsorMet && activeSp ? activeSp.rewardMoneyM : 0;
    const racePrizeM = Number((Math.max(0.5, (21 - bestPos) * 0.22)).toFixed(2));
    const totalPrizeM = Number((racePrizeM + sponsorMoneyM).toFixed(2));

    const xpEarned = Math.round(68 + (21 - bestPos) * 7 + (wonRace ? 45 : 0));
    const newTotalXp = onlineProfile.onlineXp + xpEarned;
    const levelState = computeOnlineLevelProgress(newTotalXp);

    setOnlineLeagues((prev) =>
      prev.map((lg) => {
        if (lg.id !== leagueId) return lg;
        const leagueCircuitIds = getDisciplineCircuits(lg.discipline).map((c) => c.id);
        const nextRound = lg.roundNumber >= lg.totalRounds ? 1 : lg.roundNumber + 1;
        const nextCircuitId = leagueCircuitIds[lg.roundNumber % leagueCircuitIds.length] ?? 'espana';
        const updatedMembers = lg.members
          .map((m, idx) => {
            if (m.id === 'player-self') {
              return {
                ...m,
                points: m.points + ptsEarned,
                wins: m.wins + (wonRace ? 1 : 0),
                podiums: m.podiums + podiumCount,
                fastestLaps: m.fastestLaps + (bestPos <= 2 ? 1 : 0),
                racesCompleted: m.racesCompleted + 1,
              };
            }
            const rivalMatch = raceClassification?.find((rc) => rc.teamName === m.teamName);
            const rivalPos = rivalMatch?.position ?? Math.min(18, 3 + idx * 2);
            const rPts = PTS_TABLE[rivalPos] ?? 2;
            return {
              ...m,
              points: m.points + rPts,
              wins: m.wins + (rivalPos === 1 ? 1 : 0),
              podiums: m.podiums + (rivalPos <= 3 ? 1 : 0),
              racesCompleted: m.racesCompleted + 1,
            };
          })
          .sort((a, b) => b.points - a.points || b.wins - a.wins);

        return {
          ...lg,
          roundNumber: nextRound,
          nextCircuitId,
          members: updatedMembers,
        };
      })
    );

    const nextWeeklyWins = onlineProfile.weeklyWins + (wonRace ? 1 : 0);
    const nextWeeklyPoints = onlineProfile.weeklyPoints + ptsEarned;
    const nextWeeklyRaces = onlineProfile.weeklyRaces + 1;

    setOnlineProfile((prev) => ({
      ...prev,
      onlineXp: newTotalXp,
      onlineLevel: levelState.level,
      coins: prev.coins + coinsEarned,
      onlineBudgetM: Number((prev.onlineBudgetM + totalPrizeM).toFixed(2)),
      onlineFama: Math.min(200, prev.onlineFama + (wonRace ? 4 : 1)),
      weeklyWins: nextWeeklyWins,
      weeklyPoints: nextWeeklyPoints,
      weeklyRaces: nextWeeklyRaces,
      sponsorProgressRaces: prev.sponsorProgressRaces + 1,
    }));

    setAccount((prev) => ({
      ...prev,
      xp: prev.xp + 28,
      level: Math.floor((prev.xp + 28) / 100) + 1,
      onlineRaces: prev.onlineRaces + 1,
      onlineWins: prev.onlineWins + (wonRace ? 1 : 0),
    }));

    showToast(
      `Carrera de Liga cerrada (P${p1Pos} / P${p2Pos}): +${xpEarned} XP Online, +€${totalPrizeM}M${coinsEarned > 0 ? ` y +${coinsEarned} Coins` : ''}.`
    );

    return {
      xpEarned,
      newOnlineLevel: levelState.level,
      coinsEarned,
      prizeM: totalPrizeM,
    };
  };

  const closeOrClaimRankedCycle = () => {
    const tierOrder: OnlineRankedTier[] = [
      'Learner',
      'Amateur',
      'Professional',
      'King',
      'GOAT',
    ];
    const currentTier = onlineProfile.rankedTier;
    const tierPlayers = [
      ...rankedServerPlayers.filter((p) => p.tier === currentTier),
      {
        id: 'player-self',
        managerName: account.username,
        teamName: account.teamName || 'Scuderia Apex',
        country: 'España',
        tier: currentTier,
        weeklyWins: onlineProfile.weeklyWins,
        weeklyPoints: onlineProfile.weeklyPoints,
        weeklyRaces: onlineProfile.weeklyRaces,
        fairnessScore: computeFairnessScore(
          onlineProfile.weeklyWins,
          onlineProfile.weeklyPoints,
          onlineProfile.weeklyRaces
        ),
        isPlayer: true,
      },
    ].sort(
      (a, b) =>
        b.weeklyWins - a.weeklyWins ||
        b.fairnessScore - a.fairnessScore ||
        b.weeklyPoints - a.weeklyPoints
    );

    const rankPos = tierPlayers.findIndex((p) => p.isPlayer) + 1;
    const totalInTier = tierPlayers.length;
    const prizeM = getWeeklyRankedPrizeM(currentTier, rankPos);
    const tierIdx = tierOrder.indexOf(currentTier);

    let newTier: OnlineRankedTier = currentTier;
    let outcomeLabel = `Mantienes división ${currentTier.toUpperCase()} (P${rankPos}/${totalInTier})`;

    if (rankPos <= 10 && tierIdx < tierOrder.length - 1) {
      newTier = tierOrder[tierIdx + 1];
      outcomeLabel = `¡ASCENSO! Top ${rankPos} -> Subes a ${newTier.toUpperCase()}`;
    } else if (rankPos > totalInTier - 3 && tierIdx > 0) {
      newTier = tierOrder[tierIdx - 1];
      outcomeLabel = `Descenso de ciclo (P${rankPos}/${totalInTier}) -> Bajas a ${newTier.toUpperCase()}`;
    }

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    setOnlineProfile((prev) => ({
      ...prev,
      rankedTier: newTier,
      onlineBudgetM: Number((prev.onlineBudgetM + prizeM).toFixed(2)),
      weeklyWins: 0,
      weeklyPoints: 0,
      weeklyRaces: 0,
      lastCycleClaimAt: Date.now(),
      rankedCycleEndsAt: Date.now() + sevenDaysMs,
    }));

    setRankedServerPlayers(generateInitialRankedPlayers());

    showToast(
      `Ciclo Ranked 7 días cerrado: ${outcomeLabel}${prizeM > 0 ? ` (+€${prizeM}M premio)` : ''}.`
    );

    return {
      oldTier: currentTier,
      newTier,
      rankPos,
      prizeM,
      outcomeLabel,
    };
  };

  const completeOnlineRace = (pos: number) => {
    const hqBoost = story
      ? Math.floor(story.hqModules.reduce((sum, m) => sum + m.level, 0) / 3)
      : 0;
    const xpEarned = Math.max(15, 35 - pos * 2 + hqBoost * 2);
    setAccount((prev) => {
      const totalXp = prev.xp + xpEarned;
      return {
        ...prev,
        xp: totalXp,
        level: Math.floor(totalXp / 100) + 1,
        onlineRaces: prev.onlineRaces + 1,
        onlineWins: pos === 1 ? prev.onlineWins + 1 : prev.onlineWins,
      };
    });
    return { xpEarned };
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
        quickDemoLogin,
        restoreAlphaAccount,
        logoutAccount,
        replayIntro,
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
        penalizeDriverPatience,
        hireStaff,
        markEmailRead,
        signSponsorContract,
        breakSponsorContract,
        refreshSponsorOffers,
        setWeekendPhase,
        submitPracticeSetup,
        completeQualy,
        completeStoryRace,
        resolveSeasonEnd,
        onlineProfile,
        onlineLeagues,
        rankedServerPlayers,
        unlockOnlineTestLevel10,
        buyCoinPack,
        buyMoneyWithCoins,
        buyTrackSkin,
        equipTrackSkin,
        selectOnlineSponsor,
        upgradeOnlineHQ,
        refreshOnlineMarket,
        buyOnlineDriver,
        sellOnlineDriver,
        createOnlineLeague,
        joinOnlineLeague,
        selectActiveLeague,
        completeOnlineLeagueRace,
        closeOrClaimRankedCycle,
        completeOnlineRace,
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
