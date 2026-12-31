export type AppView =
  | 'auth'
  | 'loading'
  | 'main_menu'
  | 'category_select'
  | 'prologue_1986'
  | 'story_pc'
  | 'online_mode'
  | 'car_customizer';

export type StoryTab =
  | 'home'
  | 'hq'
  | 'garage'
  | 'roster'
  | 'market'
  | 'sponsors'
  | 'inbox'
  | 'calendar'
  | 'training';

export type DisciplineId = 'monoplazas' | 'gt' | 'resistencia';

export type DifficultyId = 'simple' | 'desafiante' | 'estresante';

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  tagline: string;
  xpMultiplier: number;
  baseXpPerRace: number;
  startBudgetM: number;
  moralDecayRisk: string;
  pressPressure: string;
  sponsorBonus: string;
  features: string[];
}

export type DriverTier = 'formativo' | 'novato' | 'pro' | 'elite';

export interface MarketDriver {
  id: string;
  name: string;
  nationality: string;
  age: number;
  stars: number;
  tier: DriverTier;
  level: number; // OVR 55-98
  potential: number; // POT 65-99
  marketPriceM: number;
  salaryPerRaceM: number;
  attack: number;
  defense: number;
  press: number;
  pace: number;
  patience: number; // 0-100
  specialty: string;
}

export type DriverImportance = 'PRIMER PILOTO' | 'SEGUNDO PILOTO' | 'RESERVA / DESARROLLO';

export interface HiredDriver extends MarketDriver {
  racesRemaining: number;
  contractTotalRaces: number;
  seasonGoalBonusM: number;
  importance: DriverImportance;
  practiceXpPct?: number; // 0-99 hacia +1 POT
}

export type StaffRole = 'race_engineer' | 'tech_engineer' | 'strategist';
export type StaffImportance = 'JEFE DE ÁREA' | 'ESPECIALISTA TITULAR';

export interface MarketStaff {
  id: string;
  name: string;
  role: StaffRole;
  roleLabel: string;
  age: number;
  stars: number;
  rating: number;
  salaryPerRaceM: number;
  signingFeeM: number;
  specialty: string;
  racesRemaining?: number;
  seasonGoalBonusM?: number;
  importance?: StaffImportance;
}

export type HQModuleId =
  | 'engine'
  | 'battery'
  | 'drs'
  | 'front_wing'
  | 'rear_wing'
  | 'reliability'
  | 'tyres';

export type HQBuildingId =
  | 'engine'
  | 'technology'
  | 'wings'
  | 'reliability'
  | 'tyres';

export interface HQModuleState {
  id: HQModuleId;
  buildingId: HQBuildingId;
  name: string;
  level: number;
  maxLevel: number;
  unlocked: boolean;
  description: string;
  bonusText: string;
  upgradeCostM: number;
}

export type CarPartId =
  | 'engine'
  | 'battery'
  | 'drs'
  | 'front_wing'
  | 'rear_wing'
  | 'chassis';

export interface CarPartState {
  id: CarPartId;
  name: string;
  health: number; // 0-100
  replaceCostM: number;
  performanceImpact: string;
}

export type EmailCategory =
  | 'inversores'
  | 'prensa'
  | 'patrocinadores'
  | 'ingenieria'
  | 'mercado';

export type SponsorSlotType = 'race' | 'objective';

export interface SponsorContract {
  id: string;
  slotType: SponsorSlotType;
  brandName: string;
  tierLabel: string;
  payPerRaceM: number;
  objectiveBonusM: number;
  objectiveLabel: string;
  targetPos: number;
  durationRaces: number;
  racesRemaining: number;
  minReputation: number;
}

export interface InboxMessage {
  id: string;
  category: EmailCategory;
  sender: string;
  subject: string;
  body: string;
  timestamp: string;
  read: boolean;
  isBankruptcyOffer?: boolean;
}

export interface CarSetup {
  aero: number; // 0-100
  tyrePressure: number; // 18.0 - 25.0 PSI
  suspension: number; // 0-100
  gearRatio: number; // 0-100
}

export interface CircuitSvgSpec {
  trackPath: string;
  pitPath: string;
  drsPaths: string[];
  bridgeOverlayPath?: string;
  startLine: { x1: number; y1: number; x2: number; y2: number };
  direction: 'CW' | 'CCW';
  directionArrow: { x: number; y: number; angle: number };
  sectorMarkers: { label: string; x: number; y: number }[];
  keyCorners: { name: string; x: number; y: number }[];
}

export interface CircuitSpec {
  id: string;
  name: string;
  country: string;
  laps: number;
  baseLapSec: number;
  disciplines: DisciplineId[];
  characteristics: string;
  idealSetup: CarSetup;
  svg: CircuitSvgSpec;
}

export type WeekendPhase = 'locked' | 'p1' | 'p2' | 'p3' | 'qualy' | 'qualy_done' | 'race';

export type TyreCompoundId = 'S' | 'M' | 'H' | 'W';

export type SetupFeedbackLevel = 'MUY LEJOS' | 'LEJOS' | 'CERCA' | 'ÓPTIMO';

export interface SessionTimesheetRow {
  position: number;
  id: string;
  name: string;
  teamName: string;
  teamColor: string;
  compound: TyreCompoundId;
  lapTimeSec: number;
  gapSec: number;
  isPlayer: boolean;
  carClass?: 'HYP' | 'GT';
  classPosition?: number;
  dsqReason?: string;
}

export interface PracticeParamFeedback {
  key: 'aero' | 'tyrePressure' | 'suspension' | 'gearRatio';
  label: string;
  testedValue: string;
  status: SetupFeedbackLevel;
  hint: string;
}

export interface PracticeSessionReport {
  phase: 'p1' | 'p2' | 'p3';
  compound: TyreCompoundId;
  setup: CarSetup;
  score: number;
  label: SetupFeedbackLevel;
  params: PracticeParamFeedback[];
  engineerNote: string;
  timesheet?: SessionTimesheetRow[];
  testedDriverIds?: string[];
  testedDriverLabel?: string;
  simulatorXpGainPct?: number;
  simulatorLeveledUp?: boolean;
  driverXpGainPct?: number;
  potentialLeveledNames?: string[];
}

export interface WeekendState {
  roundIndex: number;
  phase: WeekendPhase;
  currentSetup: CarSetup;
  p1Score: number | null;
  p2Score: number | null;
  p3Score: number | null;
  practiceReports?: PracticeSessionReport[];
  gridPosition: number | null;
  driver2GridPosition: number | null;
  gridResults?: SessionTimesheetRow[];
  tyreStock?: Record<TyreCompoundId, number>;
}

export type HelmetSkinId =
  | 'default'
  | 'panda'
  | 'frog'
  | 'hotdog'
  | 'unicorn'
  | 'koala'
  | 'moon';

export interface CarLivery {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  number: string;
  finish: 'mate' | 'brillo' | 'carbono';
  helmetSkin?: HelmetSkinId;
}

export interface AccountState {
  username: string;
  teamName?: string;
  email?: string;
  xp: number;
  level: number;
  onlineWins: number;
  onlineRaces: number;
  isAdmin?: boolean;
  customStoryUnlocked?: boolean;
}

export interface GameSettings {
  audioEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  musicSource: 'rock_synth' | 'synth';
  quality3D: 'baja' | 'media' | 'alta';
  defaultRaceCamera: 'satelite' | 'seguir';
  language: 'es' | 'en';
}

export interface StandingsDriverEntry {
  id: string;
  name: string;
  teamName: string;
  teamColor: string;
  isPlayer: boolean;
  points: number;
  wins: number;
  podiums: number;
}

export interface StandingsTeamEntry {
  teamName: string;
  teamColor: string;
  isPlayer: boolean;
  points: number;
  wins: number;
}

export interface RoundHistoryEntry {
  roundIndex: number;
  circuitName: string;
  winnerName: string;
  winnerTeam: string;
  p1Pos: number;
  p2Pos: number;
}

export interface CustomStoryConfig {
  teamName: string;
  discipline: DisciplineId;
  startingTierIndex: number;
  startingBudgetM: number;
  aiSkillOffset: number; // -8 (muy fácil) to +10 (leyenda)
  baseDifficulty: DifficultyId;
  startingMoral: number;
  startingReputation: number;
}

export interface StoryState {
  initialized: boolean;
  discipline: DisciplineId;
  seriesTierIndex: number; // 0 = lowest tier, 1 = mid, 2 = top (or up to 3)
  difficulty: DifficultyId;
  customConfig?: CustomStoryConfig;
  teamName: string;
  budgetM: number;
  moral: number;
  reputacion: number;
  fama: number;
  tabletUnlocked: boolean;
  bankruptcyOfferAccepted: boolean;
  hqModules: HQModuleState[];
  carParts: CarPartState[];
  simulatorLevel: number;
  simulatorXpPct?: number;
  tyreBrandName: string | null;
  tyreBrandPriceM: number;
  drivers: HiredDriver[];
  staff: {
    race_engineer: MarketStaff | null;
    tech_engineer: MarketStaff | null;
    strategist: MarketStaff | null;
  };
  rosterUnlockedNotified: boolean;
  tutorialDismissed: boolean;
  raceSponsor: SponsorContract | null;
  objectiveSponsor: SponsorContract | null;
  sponsorPool: SponsorContract[];
  emails: InboxMessage[];
  weekend: WeekendState;
  standingsPoints: number;
  racesCompleted: number;
  seasonsCompleted: number;
  seasonEndPendingChoice: boolean;
  completedCategories?: string[];
  objectiveFailStreak?: number;
  badResultStreak?: number;
  driverStandings: StandingsDriverEntry[];
  teamStandings: StandingsTeamEntry[];
  roundHistory: RoundHistoryEntry[];
  bankrupt: boolean;
  livery: CarLivery;
  marketDriverIds?: string[];
  marketStaffIds?: string[];
}

// =========================================================================
// MODO ONLINE · LIGAS, COINS, SKINS, HQ 3D Y RANKED INTERNACIONAL
// =========================================================================

export type TrackSkinId =
  | 'default'
  | 'galactic'
  | 'neon_cyber'
  | 'solar_desert'
  | 'tropical_beach'
  | 'underwater_abyss'
  | 'lunar_base'
  | 'volcanic_caldera'
  | 'sakura_spring'
  | 'sahara_dunes'
  | 'arctic_glacier'
  | 'orbital_station'
  | 'autumn_redwood';

export type OnlineRankedTier = 'Learner' | 'Amateur' | 'Professional' | 'King' | 'GOAT';

export type OnlineHQModuleId = 'engine' | 'aero' | 'drs' | 'chassis' | 'market';

export interface OnlineHQModuleState {
  id: OnlineHQModuleId;
  name: string;
  level: number;
  maxLevel: number;
  description: string;
  bonusText: string;
  upgradeCostM: number;
}

// Nueva Sede Central Online externa (Img 10)
export type OnlineHQBuildingId =
  | 'inteligencia'
  | 'tecnologia'
  | 'entrenamiento'
  | 'fiabilidad';

export interface OnlineHQBuildingState {
  id: OnlineHQBuildingId;
  name: string;
  subtitle: string;
  level: number;
  maxLevel: number; // 50, capado al Nivel Online del jugador
  description: string;
  bonusText: string;
  upgradeCostM: number;
}

export type OnlineDriverTrainingArea =
  | 'conduccion'
  | 'defensa'
  | 'ataque'
  | 'mental'
  | 'fisico'
  | 'todo';

export interface OnlineDriverSkills {
  talent: number; // 1 a 50
  fastCorners: number; // 1 a 50
  slowCorners: number; // 1 a 50
  defense: number; // 1 a 50
  attack: number; // 1 a 50
}

export interface OnlineDriverMental {
  composure: number; // Tranquilidad (1 a 50)
  experience: number; // Experiencia (1 a 50)
  focus: number; // Concentración (1 a 50)
  morale: number; // Moral (1 a 50)
  knowledge: number; // Conocimiento (1 a 50)
}

export interface OnlineDriverState {
  id: string;
  name: string;
  nationality: string;
  age: number;
  level: number; // 1 a 50
  stars: number; // 0.5 a 5
  salaryPerRaceM: number;
  contractRaces: number;
  specialty: string;
  favCircuitId: string;
  skills: OnlineDriverSkills;
  mental: OnlineDriverMental;
  physical: number; // Físico (1 a 50) -> frena caída de salud en carrera
  health: number; // 20 a 100
  trainingProgressPct: number; // 0 a 100
  activeTrainingArea: OnlineDriverTrainingArea;
}

export type OnlineStaffRole = 'team_principal' | 'engineer' | 'strategist';

export interface OnlineStaffMember {
  id: string;
  name: string;
  nationality: string;
  role: OnlineStaffRole;
  roleLabel: string;
  level: number; // 1 a 50
  stars: number; // 1 a 5
  salaryPerRaceM: number;
  contractRaces: number;
  specialty: string;
}

export type OnlineCarStatId =
  | 'acceleration'
  | 'braking'
  | 'cooling'
  | 'aero'
  | 'fuelSaving'
  | 'handling'
  | 'reliability'
  | 'tyreSaving';

export interface OnlineCarStats {
  acceleration: number; // 1 a 100
  braking: number;
  cooling: number;
  aero: number;
  fuelSaving: number;
  handling: number;
  reliability: number;
  tyreSaving: number;
}

export type OnlineCarPartId = 'chassis' | 'engine' | 'wings';

export interface OnlineCarPart {
  id: OnlineCarPartId;
  name: string;
  health: number; // 0 a 100
  repairCostM: number;
}

export interface OnlineAuctionBidEntry {
  userId: string;
  username: string;
  teamName: string;
  amountM: number;
  createdAt: number;
}

export interface OnlineAuctionLot {
  id: string;
  kind: 'driver' | 'staff';
  driver?: OnlineDriverState;
  staff?: OnlineStaffMember;
  startingBidM: number;
  currentBidM: number;
  minNextBidM: number;
  highestBidderUserId: string | null;
  highestBidderName: string | null;
  highestBidderTeam: string | null;
  bidCount: number;
  bidsHistory: OnlineAuctionBidEntry[];
}

export interface OnlineAuctionState {
  roundNumber: number;
  startedAt: number;
  endsAt: number;
  lots: OnlineAuctionLot[];
}

export interface OnlineMarketDriver {
  id: string;
  name: string;
  nationality: string;
  age: number;
  level: number; // 1 a 50
  priceM: number;
  salaryPerRaceM: number;
  pace: number;
  attack: number;
  defense: number;
  consistency: number;
  specialty: string;
}

export interface OnlineLeagueMember {
  id: string;
  managerName: string;
  teamName: string;
  country: string;
  isPlayer: boolean;
  points: number;
  wins: number;
  podiums: number;
  fastestLaps: number;
  racesCompleted: number;
  teamColor: string;
}

export interface OnlineChatMessage {
  id: string;
  userId: string;
  username: string;
  teamName: string;
  text: string;
  createdAt: number;
  isSystem?: boolean;
}

export interface OnlinePracticeEntry {
  userId: string;
  managerName: string;
  teamName: string;
  teamColor: string;
  bestLapSec: number;
  runsUsed: number;
  updatedAt: number;
}

export interface OnlineQualyGridEntry {
  userId: string;
  managerName: string;
  teamName: string;
  teamColor: string;
  lapTimeSec: number;
  position: number;
  isPlayer?: boolean;
}

export interface OnlinePreRaceStrategy {
  setup: CarSetup;
  startCompound: TyreCompoundId;
  nextCompound: TyreCompoundId;
  startFuelLiters: number;
  refuelTargetLiters: number;
  locked?: boolean;
  updatedAt: number;
}

export interface OnlinePodiumEntry {
  position: number;
  name: string;
  teamName: string;
  teamColor: string;
  gapSec?: number;
  isPlayer?: boolean;
}

export interface OnlinePodiumSummary {
  eventTitle: string;
  circuitName: string;
  podium: OnlinePodiumEntry[];
  playerP1Pos: number;
  playerP2Pos: number;
  xpEarned: number;
  intelligenceEarned?: number;
  prizeM: number;
  coinsEarned: number;
  isCommunity?: boolean;
  championAnnouncement?: string | null;
}

export type LeagueRaceStatus =
  | 'scheduled'
  | 'lobby'
  | 'running'
  | 'finished'
  | 'cancelled';

export type LeagueRaceCancelReason = 'fewer_than_2_players' | 'admin_cancelled' | 'league_deleted' | null;

export type LeagueRacePaceMode = 'conservar' | 'normal' | 'empujar';

export type LeagueRaceCommandKind =
  | 'pace_mode'
  | 'pit_request'
  | 'pit_cancel'
  | 'set_next_compound'
  | 'set_refuel';

export interface LeagueRaceCommandPayload {
  paceMode?: LeagueRacePaceMode;
  compound?: TyreCompoundId;
  refuelTargetLiters?: 0 | 50 | 75 | 100;
}

export interface LeagueRaceEntrantSnapshot {
  userId: string;
  managerName: string;
  teamName: string;
  teamColor: string;
  secondaryColor: string;
  accentColor: string;
  number: string;
  gridPosition: number;
  driverName: string;
  driverPace: number;
  driverPhysical: number;
  carBonusSec: number;
  reliabilityMitigation: number;
  strategy: OnlinePreRaceStrategy;
}

export interface LeagueRaceCarSnapshot {
  userId: string;
  managerName: string;
  teamName: string;
  teamColor: string;
  secondaryColor: string;
  accentColor: string;
  number: string;
  driverName: string;
  position: number;
  gridPosition: number;
  lap: number;
  progress: number; // 0..1 around current lap
  totalProgress: number; // monotonic race distance (lap + progress)
  lateralOffset: number;
  gapMs: number;
  compound: TyreCompoundId;
  nextCompound: TyreCompoundId;
  tyreWear: number; // 0..100
  fuelLiters: number;
  refuelTargetLiters: 0 | 50 | 75 | 100;
  paceMode: LeagueRacePaceMode;
  inPit: boolean;
  pitPhase: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
  pitProgress: number;
  pitBoxT?: number;
  pitStopDurationSec?: number;
  pitStopElapsedSec?: number;
  pitDoubleStackWait?: boolean;
  pitFumbleSec?: number;
  pitFumbleWheel?: 'FL' | 'FR' | 'RL' | 'RR' | null;
  pitRequested: boolean;
  pitStops: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  finished: boolean;
  finishTimeMs: number | null;
  dnf: boolean;
  wasAbsent: boolean;
}

export interface LeagueRaceEvent {
  id: string;
  tick: number;
  simElapsedMs: number;
  kind: 'race_start' | 'overtake' | 'pit_in' | 'pit_out' | 'fastest_lap' | 'weather_change' | 'finish' | 'race_finished';
  userId?: string;
  message: string;
}

export interface LeagueRaceStandingResult {
  userId: string;
  managerName: string;
  teamName: string;
  teamColor: string;
  position: number;
  gridPosition: number;
  lapsCompleted: number;
  totalTimeMs: number;
  gapMs: number;
  bestLapMs: number | null;
  pitStops: number;
  pointsAwarded: number;
  fastestLap: boolean;
  wasAbsent: boolean;
  dnf: boolean;
}

export interface LeagueRaceResult {
  raceId: string;
  leagueId: string;
  seasonNumber: number;
  roundNumber: number;
  circuitId: string;
  finishedAtUtc: number;
  simVersion: number;
  rngSeed: string;
  standings: LeagueRaceStandingResult[];
  fastestLapUserId: string | null;
  eventsSummary: LeagueRaceEvent[];
}

export interface LeagueRaceSummary {
  id: string;
  leagueId: string;
  seasonNumber: number;
  roundNumber: number;
  circuitId: string;
  discipline: DisciplineId;
  timezone: string;
  lobbyOpensAtUtc: number;
  scheduledStartAtUtc: number;
  actualStartedAtUtc: number | null;
  finishedAtUtc: number | null;
  status: LeagueRaceStatus;
  cancelReason: LeagueRaceCancelReason;
  totalLaps: number;
  tickRateHz: number;
  lastTick: number;
  simElapsedMs: number;
  entrantCount: number;
  settled: boolean;
}

export interface LeagueRaceSnapshot {
  race: LeagueRaceSummary;
  weather: 'soleado' | 'nublado' | 'lluvia';
  cars: LeagueRaceCarSnapshot[];
  events: LeagueRaceEvent[];
  yourLastCmdSeq: number;
  serverNowUtc: number;
}

export interface OnlineLeague {
  id: string;
  name: string;
  description: string;
  country: string;
  scheduleTime: string; // HH:MM local in league timezone
  timezone?: string; // IANA timezone, e.g. "Europe/Madrid"
  raceDays?: number[]; // ISO weekdays 1..7
  lobbyLeadSec?: number; // default 600 (10 minutes)
  discipline: DisciplineId;
  logoUrl: string; // 300x300 dataUrl o SVG local
  creatorName: string;
  creatorUserId?: string | null;
  inviteCode: string;
  isPublic: boolean;
  seasonNumber?: number;
  roundNumber: number;
  totalRounds: number;
  nextCircuitId: string;
  calendarCircuitIds?: string[];
  members: OnlineLeagueMember[];
  lastRaceDayStamp?: string;
  chatMessages?: OnlineChatMessage[];
  practiceEntries?: OnlinePracticeEntry[];
  qualyGrid?: OnlineQualyGridEntry[];
  strategiesByUser?: Record<string, OnlinePreRaceStrategy>;
  lastChampionBanner?: string;
  nextRace?: LeagueRaceSummary | null;
  recentResults?: LeagueRaceResult[];
}

export interface CommunityRaceRoom {
  id: string;
  circuitId: string;
  circuitName: string;
  discipline: DisciplineId;
  raceNumber: number;
  practiceEntries: OnlinePracticeEntry[];
  qualyGrid: OnlineQualyGridEntry[];
  chatMessages: OnlineChatMessage[];
  strategiesByUser: Record<string, OnlinePreRaceStrategy>;
  lastUpdatedAt: number;
}

export interface RecentSignupEvent {
  id: string;
  username: string;
  createdAt: number;
}

export interface OnlineSponsorOffer {
  id: string;
  brandName: string;
  requirementLabel: string;
  targetPos: number;
  rewardCoins: number;
  rewardMoneyM: number;
  minOnlineLevel: number;
}

export interface RankedServerPlayer {
  id: string;
  managerName: string;
  teamName: string;
  country: string;
  tier: OnlineRankedTier;
  weeklyWins: number;
  weeklyPoints: number;
  weeklyRaces: number;
  fairnessScore: number; // Normalizado para equilibrar ligas de distinto horario
  isPlayer: boolean;
}

export interface OnlineProfileState {
  onlineLevel: number; // 1 a 50
  onlineXp: number;
  coins: number;
  onlineBudgetM: number;
  onlineFama: number;
  intelligencePoints: number;
  leaguesCreatedCount: number; // 1ª cuesta 5M, las siguientes 15M
  activeLeagueId: string | null;
  joinedLeagueIds: string[];
  ownedTrackSkins: TrackSkinId[];
  equippedTrackSkin: TrackSkinId;
  ownedHelmets: HelmetSkinId[];
  equippedHelmet: HelmetSkinId;
  carClass: DisciplineId;
  carStats: OnlineCarStats;
  carParts: OnlineCarPart[];
  suppliers: {
    tyreSupplier: string;
    fuelSupplier: string;
  };
  hqBuildings: OnlineHQBuildingState[];
  hqModules: OnlineHQModuleState[];
  titularDriver: OnlineDriverState;
  staffActive: {
    team_principal: OnlineStaffMember | null;
    engineer: OnlineStaffMember | null;
    strategist: OnlineStaffMember | null;
  };
  staffReserve: OnlineStaffMember[];
  drivers: OnlineMarketDriver[];
  marketPool: OnlineMarketDriver[];
  activeSponsorId: string | null;
  sponsorProgressRaces: number;
  rankedTier: OnlineRankedTier;
  weeklyWins: number;
  weeklyPoints: number;
  weeklyRaces: number;
  lastCycleClaimAt: number;
  cycleDurationDays: number;
  rankedCycleEndsAt: number;
}
