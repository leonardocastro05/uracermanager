import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  BANKRUPTCY_OFFER_EMAIL,
  CIRCUITS_CALENDAR,
  DIFFICULTIES,
  DISCIPLINES_CONFIG,
  generateSponsorPool,
  INITIAL_CAR_PARTS,
  INITIAL_HQ_MODULES,
  POST_ACCEPT_EMAILS,
  RIVAL_TEAMS_DATA,
} from '../data/gameData';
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
  RankedServerPlayer,
  SponsorContract,
  SponsorSlotType,
  StaffImportance,
  StandingsDriverEntry,
  StandingsTeamEntry,
  StoryState,
  StoryTab,
  TrackSkinId,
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

  const initialEmails: InboxMessage[] = options.bankruptcyOfferAccepted
    ? [{ ...BANKRUPTCY_OFFER_EMAIL, read: true }, ...POST_ACCEPT_EMAILS.map((e) => ({ ...e }))]
    : [{ ...BANKRUPTCY_OFFER_EMAIL }];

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
      gridPosition: null,
      driver2GridPosition: null,
    },
    standingsPoints: 0,
    racesCompleted: 0,
    seasonsCompleted: 0,
    seasonEndPendingChoice: false,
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
  label: 'MUY LEJOS' | 'LEJOS' | 'CERCA' | 'ÓPTIMO';
} {
  const aeroDiff = Math.abs(setup.aero - ideal.aero);
  const pressureDiff = Math.abs(setup.tyrePressure - ideal.tyrePressure) * 14;
  const suspensionDiff = Math.abs(setup.suspension - ideal.suspension);
  const gearDiff = Math.abs(setup.gearRatio - ideal.gearRatio);
  const avgPenalty = (aeroDiff + pressureDiff + suspensionDiff + gearDiff) / 4;
  const score = Math.max(12, Math.min(100, Math.round(100 - avgPenalty * 1.15)));
  const label =
    score >= 90 ? 'ÓPTIMO' : score >= 74 ? 'CERCA' : score >= 52 ? 'LEJOS' : 'MUY LEJOS';
  return { score, aeroDiff, pressureDiff, suspensionDiff, gearDiff, label };
}

export interface RaceCompletionSummary {
  xpEarned: number;
  prizeM: number;
  sponsorM: number;
  tyreM: number;
  salariesM: number;
  moralDelta: number;
  repDelta: number;
  avgWearLoss: number;
  seasonFinished: boolean;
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
    bonusM?: number
  ) => void;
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
  submitPracticeSetup: (phase: 'p1' | 'p2' | 'p3', setup: CarSetup) => number;
  completeQualy: (p1Grid: number, p2Grid: number) => void;
  completeStoryRace: (
    p1Pos: number,
    p2Pos: number,
    raceClassification?: { id: string; name: string; teamName: string; position: number; dnf?: boolean }[]
  ) => RaceCompletionSummary;
  resolveSeasonEnd: (ascend: boolean) => void;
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

function readStoredUsers(): StoredUserRecord[] {
  try {
    const raw = localStorage.getItem(AUTH_USERS_KEY);
    if (raw) return JSON.parse(raw) as StoredUserRecord[];
  } catch {
    // ignore
  }
  return [];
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
    const users = readStoredUsers();
    const matched = users.find(
      (u) => u.username.toLowerCase() === cleanUser.toLowerCase()
    );
    if (matched) {
      if (matched.password !== password) {
        return { ok: false, error: 'Contraseña incorrecta.' };
      }
      setAccount(matched.account);
      localStorage.setItem(AUTH_SESSION_KEY, 'active');
      setIsAuthenticated(true);
      setView('main_menu');
      showToast(`Bienvenido de nuevo al paddock, ${matched.account.username}.`);
      return { ok: true };
    }

    if (users.length === 0 || account.username.toLowerCase() === cleanUser.toLowerCase()) {
      if (password.length < 4) {
        return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
      }
      const nextAcc: AccountState =
        account.username.toLowerCase() === cleanUser.toLowerCase()
          ? account
          : { ...DEFAULT_ACCOUNT, username: cleanUser };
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

    const users = readStoredUsers();
    if (users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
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
      // Sincronizar placeholders en clasificación de pilotos
      const nextStandings = prev.driverStandings.map((entry) => {
        if (entry.isPlayer && entry.id === 'p1-placeholder' && nextDrivers.length === 1) {
          return { ...entry, id: hired.id, name: hired.name };
        }
        if (entry.isPlayer && entry.id === 'p2-placeholder' && nextDrivers.length === 2) {
          return { ...entry, id: hired.id, name: hired.name };
        }
        return entry;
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
      return {
        ...prev,
        drivers: prev.drivers.filter((d) => d.id !== driverId),
      };
    });
    showToast('Piloto liberado de la plantilla.');
  };

  const renewDriver = (
    driverId: string,
    extraRaces = 6,
    newSalaryM?: number,
    bonusM?: number
  ) => {
    if (!story) return;
    const cost = 1.1;
    if (story.budgetM < cost) {
      showToast('Saldo insuficiente para prima de renovación (€1.1M).');
      return;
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
                salaryPerRaceM: newSalaryM ?? d.salaryPerRaceM,
                seasonGoalBonusM: bonusM ?? d.seasonGoalBonusM,
                patience: Math.min(100, d.patience + 18),
              }
            : d
        ),
      };
    });
    showToast(`Contrato renovado (+${extraRaces} carreras y +18% paciencia).`);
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

  const submitPracticeSetup = (phase: 'p1' | 'p2' | 'p3', setup: CarSetup): number => {
    if (!story) return 50;
    const circuit =
      CIRCUITS_CALENDAR[story.weekend.roundIndex % CIRCUITS_CALENDAR.length];
    const evalRes = evaluateSetupProximity(setup, circuit.idealSetup);
    const techBonus = story.staff.tech_engineer
      ? Math.round((story.staff.tech_engineer.rating - 55) / 6)
      : 0;
    const finalScore = Math.min(100, evalRes.score + techBonus);

    setStory((prev) => {
      if (!prev) return prev;
      const nextPhase = phase === 'p1' ? 'p2' : phase === 'p2' ? 'p3' : 'qualy';
      return {
        ...prev,
        weekend: {
          ...prev.weekend,
          currentSetup: setup,
          phase: nextPhase,
          p1Score: phase === 'p1' ? finalScore : prev.weekend.p1Score,
          p2Score: phase === 'p2' ? finalScore : prev.weekend.p2Score,
          p3Score: phase === 'p3' ? finalScore : prev.weekend.p3Score,
        },
      };
    });

    showToast(`${phase.toUpperCase()} completada: afinación al ${finalScore}% (${evalRes.label}).`);
    return finalScore;
  };

  const completeQualy = (p1Grid: number, p2Grid: number) => {
    setStory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        weekend: {
          ...prev.weekend,
          phase: 'qualy_done',
          gridPosition: p1Grid,
          driver2GridPosition: p2Grid,
        },
      };
    });
    showToast(`Clasificación finalizada: P${p1Grid} y P${p2Grid} en parrilla.`);
  };

  const completeStoryRace = (
    p1Pos: number,
    p2Pos: number,
    raceClassification?: { id: string; name: string; teamName: string; position: number; dnf?: boolean }[]
  ): RaceCompletionSummary => {
    const diff =
      DIFFICULTIES.find((d) => d.id === (story?.difficulty ?? 'desafiante')) ?? DIFFICULTIES[1];
    const disciplineMeta = DISCIPLINES_CONFIG[story?.discipline ?? 'monoplazas'];
    const tierMeta =
      disciplineMeta.tiers[story?.seriesTierIndex ?? 0] ?? disciplineMeta.tiers[0];

    const xpEarned = Math.round(diff.baseXpPerRace * (p1Pos <= 10 ? 1.25 : 1.0));
    addAccountXp(xpEarned);

    const racePoints = (PTS_TABLE[p1Pos] ?? 0) + (PTS_TABLE[p2Pos] ?? 0);
    const diffMoneyMult =
      story?.difficulty === 'simple' ? 1.3 : story?.difficulty === 'desafiante' ? 1.0 : 0.82;

    const prizeM = Number(
      (
        (Math.max(1, 21 - p1Pos) * 0.24 + (racePoints > 0 ? 1.4 : 0.35)) *
        diffMoneyMult *
        tierMeta.prizeMultiplier
      ).toFixed(2)
    );

    const raceSp = story?.raceSponsor ?? null;
    const objSp = story?.objectiveSponsor ?? null;
    const raceSpPay = raceSp ? raceSp.payPerRaceM * diffMoneyMult : 0;
    const objSpPay =
      objSp && (p1Pos <= objSp.targetPos || p2Pos <= objSp.targetPos)
        ? objSp.objectiveBonusM * diffMoneyMult
        : 0;
    const sponsorM = Number((raceSpPay + objSpPay).toFixed(2));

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

    const goodResult = p1Pos <= 12;
    const moralDelta = goodResult
      ? 6
      : story?.difficulty === 'estresante'
        ? -11
        : story?.difficulty === 'desafiante'
          ? -6
          : -2;
    const repDelta =
      p1Pos <= 6
        ? 6
        : p1Pos <= 12
          ? 2
          : story?.difficulty === 'estresante'
            ? -8
            : story?.difficulty === 'desafiante'
              ? -4
              : -1;

    // Desgaste de piezas mitigado por Zona de Fiabilidad + Ingeniero Técnico
    const reliabilityLvl =
      story?.hqModules.find((m) => m.id === 'reliability')?.level ?? 1;
    const techRating = story?.staff.tech_engineer?.rating ?? 60;
    const enduranceMult = story?.discipline === 'resistencia' ? 1.25 : 1.0;
    const diffWearMult =
      story?.difficulty === 'estresante' ? 1.22 : story?.difficulty === 'simple' ? 0.78 : 1.0;
    const wearMitigation = Math.max(
      0.32,
      1 - (reliabilityLvl - 1) * 0.12 - ((techRating - 55) / 45) * 0.25
    );
    const basePartWear = 13.5 * enduranceMult * diffWearMult * wearMitigation;
    const avgWearLoss = Number(basePartWear.toFixed(1));

    const currentRound = story?.weekend.roundIndex ?? 0;
    const seasonFinished = currentRound + 1 >= CIRCUITS_CALENDAR.length;

    setStory((prev) => {
      if (!prev) return prev;
      const nextBudget = Number(
        (prev.budgetM + prizeM + sponsorM + tyreM - salariesM).toFixed(2)
      );
      const nextMoral = Math.max(0, Math.min(100, prev.moral + moralDelta));
      const nextRep = Math.max(0, Math.min(100, prev.reputacion + repDelta));
      const nextFama = Math.max(0, Math.min(100, prev.fama + (p1Pos <= 10 ? 6 : -4)));
      const bankrupt = nextBudget <= -8 || nextMoral === 0 || nextRep === 0;

      const circuit = CIRCUITS_CALENDAR[prev.weekend.roundIndex % CIRCUITS_CALENDAR.length];
      const nextRoundIndex = (prev.weekend.roundIndex + 1) % CIRCUITS_CALENDAR.length;
      const nextCircuit = CIRCUITS_CALENDAR[nextRoundIndex];

      // Desgastar cada pieza individualmente con pequeña variación
      const nextParts = prev.carParts.map((part, idx) => {
        const variance = 0.85 + ((idx * 7 + prev.racesCompleted * 3) % 5) * 0.08;
        const loss = basePartWear * variance;
        return {
          ...part,
          health: Math.max(5, Number((part.health - loss).toFixed(1))),
        };
      });

      // Actualizar clasificación de pilotos y escuderías
      const clsMap = new Map<string, number>();
      if (raceClassification && raceClassification.length > 0) {
        raceClassification.forEach((rc) => clsMap.set(rc.id, rc.position));
      } else {
        clsMap.set(prev.drivers[0]?.id ?? 'p1-placeholder', p1Pos);
        clsMap.set(prev.drivers[1]?.id ?? 'p2-placeholder', p2Pos);
      }

      // Asignar puntos consistentes a rivales y jugadores
      const usedPositions = new Set<number>([p1Pos, p2Pos]);
      const aiPositions: number[] = [];
      for (let pos = 1; pos <= 20; pos++) {
        if (!usedPositions.has(pos)) aiPositions.push(pos);
      }
      let aiCursor = 0;

      const teamPointsGain = new Map<string, { pts: number; wins: number }>();
      const addTeamGain = (tName: string, pts: number, win: boolean) => {
        const cur = teamPointsGain.get(tName) ?? { pts: 0, wins: 0 };
        teamPointsGain.set(tName, { pts: cur.pts + pts, wins: cur.wins + (win ? 1 : 0) });
      };

      let winnerName = prev.drivers[0]?.name ?? 'Piloto 1';
      let winnerTeam = prev.teamName;

      const nextDriverStandings = prev.driverStandings
        .map((ds, idx) => {
          let finishPos = 20;
          if (ds.isPlayer) {
            const pIdx = prev.drivers.findIndex((d) => d.id === ds.id);
            finishPos = pIdx === 1 || ds.id === 'p2-placeholder' ? p2Pos : p1Pos;
          } else {
            const matchFromRace = raceClassification?.find((rc) => rc.name === ds.name);
            finishPos = matchFromRace
              ? matchFromRace.position
              : aiPositions[aiCursor++] ?? Math.min(20, idx + 1);
          }
          const pts = PTS_TABLE[finishPos] ?? 0;
          const isWin = finishPos === 1;
          if (isWin) {
            winnerName = ds.name;
            winnerTeam = ds.teamName;
          }
          addTeamGain(ds.teamName, pts, isWin);
          return {
            ...ds,
            points: ds.points + pts,
            wins: ds.wins + (isWin ? 1 : 0),
            podiums: ds.podiums + (finishPos <= 3 ? 1 : 0),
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
          Math.min(100, d.patience + (goodResult ? 3 : prev.difficulty === 'estresante' ? -8 : -4))
        ),
      }));

      // Reducir duración de patrocinadores
      const nextRaceSp =
        prev.raceSponsor && prev.raceSponsor.racesRemaining > 1
          ? { ...prev.raceSponsor, racesRemaining: prev.raceSponsor.racesRemaining - 1 }
          : null;
      const nextObjSp =
        prev.objectiveSponsor && prev.objectiveSponsor.racesRemaining > 1
          ? { ...prev.objectiveSponsor, racesRemaining: prev.objectiveSponsor.racesRemaining - 1 }
          : null;

      // Generar emails automáticos de notificación
      const generatedEmails: InboxMessage[] = [];
      const stamp = `Carrera ${prev.racesCompleted + 1}`;

      generatedEmails.push({
        id: `mail-res-${Date.now()}`,
        category: goodResult ? 'inversores' : 'prensa',
        sender: goodResult ? 'Junta Directiva' : 'Prensa Internacional',
        subject: goodResult
          ? `${circuit.name}: Resultado sólido (P${p1Pos} / P${p2Pos})`
          : `${circuit.name}: Presión mediática tras acabar P${p1Pos} / P${p2Pos}`,
        body: `Resumen financiero: +€${prizeM}M premios, +€${sponsorM}M patrocinios, -€${salariesM}M salarios. Desgaste medio de piezas: -${avgWearLoss}%. Próxima cita: ${nextCircuit.name}.`,
        timestamp: stamp,
        read: false,
      });

      const criticalParts = nextParts.filter((p) => p.health < 42);
      if (criticalParts.length > 0) {
        generatedEmails.push({
          id: `mail-parts-${Date.now() + 1}`,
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
          id: `mail-expdrv-${Date.now() + 2}`,
          category: 'mercado',
          sender: 'Agencia de Contratos',
          subject: `Contrato a punto de expirar: ${expiringDrivers.map((d) => d.name).join(', ')}`,
          body: `Uno de tus pilotos tiene 2 carreras o menos de contrato vigente. Visita Plantilla para renovarlo antes de perderlo.`,
          timestamp: stamp,
          read: false,
        });
      }

      if ((prev.raceSponsor && !nextRaceSp) || (prev.objectiveSponsor && !nextObjSp)) {
        generatedEmails.push({
          id: `mail-expsp-${Date.now() + 3}`,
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
          id: `mail-mktstar-${Date.now() + 4}`,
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
        carParts: nextParts,
        drivers: updatedDrivers,
        raceSponsor: nextRaceSp,
        objectiveSponsor: nextObjSp,
        sponsorPool: nextSponsorPool,
        standingsPoints: prev.standingsPoints + racePoints,
        racesCompleted: prev.racesCompleted + 1,
        seasonsCompleted: seasonFinished ? prev.seasonsCompleted + 1 : prev.seasonsCompleted,
        seasonEndPendingChoice: seasonFinished,
        driverStandings: nextDriverStandings,
        teamStandings: nextTeamStandings,
        roundHistory: [
          ...prev.roundHistory,
          {
            roundIndex: prev.weekend.roundIndex,
            circuitName: circuit.name,
            winnerName,
            winnerTeam,
            p1Pos,
            p2Pos,
          },
        ],
        emails: [...generatedEmails, ...prev.emails].slice(0, 40),
        weekend: {
          roundIndex: seasonFinished ? 0 : nextRoundIndex,
          phase: 'p1',
          currentSetup: { aero: 50, tyrePressure: 21.5, suspension: 50, gearRatio: 50 },
          p1Score: null,
          p2Score: null,
          p3Score: null,
          gridPosition: null,
          driver2GridPosition: null,
        },
      };
    });

    return {
      xpEarned,
      prizeM,
      sponsorM,
      tyreM,
      salariesM,
      moralDelta,
      repDelta,
      avgWearLoss,
      seasonFinished,
    };
  };

  const resolveSeasonEnd = (ascend: boolean) => {
    if (!story) return;
    const discMeta = DISCIPLINES_CONFIG[story.discipline];
    const maxTier = discMeta.tiers.length - 1;
    const nextTier = ascend ? Math.min(maxTier, story.seriesTierIndex + 1) : story.seriesTierIndex;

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

    setStory((prev) => {
      if (!prev) return prev;
      const tierLabel = discMeta.tiers[nextTier]?.name ?? 'Campeonato';
      return {
        ...prev,
        seriesTierIndex: nextTier,
        seasonEndPendingChoice: false,
        standingsPoints: 0,
        budgetM: Number((prev.budgetM + champPrize - goalBonusOut).toFixed(2)),
        reputacion: Math.min(100, prev.reputacion + (ascend ? 10 : 4)),
        driverStandings,
        teamStandings,
        roundHistory: [],
        weekend: {
          ...prev.weekend,
          roundIndex: 0,
          phase: isRosterComplete(prev) ? 'p1' : 'locked',
        },
        emails: [
          {
            id: `mail-newseason-${Date.now()}`,
            category: 'inversores',
            sender: 'Dirección del Campeonato',
            subject: ascend
              ? `¡ASCENSO CONFIRMADO a ${tierLabel}!`
              : `Nueva Temporada en ${tierLabel}`,
            body: `Has finalizado P${playerTeamRank} en Constructores (+€${champPrize.toFixed(1)}M de premio final${goalBonusOut > 0 ? `, -€${goalBonusOut.toFixed(1)}M en bonos de objetivos a pilotos` : ''}). ¡Arranca la nueva temporada!`,
            timestamp: `Temporada ${prev.seasonsCompleted + 1}`,
            read: false,
          },
          ...prev.emails,
        ],
      };
    });

    showToast(
      ascend
        ? `¡Ascendido a ${discMeta.tiers[nextTier]?.name}!`
        : 'Nueva temporada iniciada en la misma categoría.'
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
      totalRounds: 14,
      nextCircuitId: 'espana',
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

    const circuitIds = CIRCUITS_CALENDAR.map((c) => c.id);
    setOnlineLeagues((prev) =>
      prev.map((lg) => {
        if (lg.id !== leagueId) return lg;
        const nextRound = lg.roundNumber >= lg.totalRounds ? 1 : lg.roundNumber + 1;
        const nextCircuitId = circuitIds[(lg.roundNumber) % circuitIds.length];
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
