import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  onlineBattlefieldAudio,
  OnlineMusicMode,
} from '../audio/onlineBattlefieldAudio';
import { audioEngine } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';
import { ASSETS, getDisciplineCircuits } from '../data/gameData';
import {
  computeOnlineLevelProgress,
  ONLINE_SPONSORS,
} from '../data/onlineData';
import {
  CircuitSpec,
  CommunityRaceRoom,
  OnlineLeague,
} from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { LiveRaceView, OnlineRaceOverride } from './LiveRaceView';
import { MainHeader } from './MainHeader';
import { OnlineCampusHQPanel } from './OnlineCampusHQPanel';
import { OnlineCarPanel } from './OnlineCarPanel';
import { OnlineLeaguePanel } from './OnlineLeaguePanel';
import { OnlineLiveRaceView } from './OnlineLiveRaceView';
import { OnlineMusicControl } from './OnlineMusicControl';
import { OnlinePodiumModal } from './OnlinePodiumModal';
import { OnlineIntroTrailer3D } from './OnlineIntroTrailer3D';
import { OnlineStorePanel } from './OnlineStorePanel';
import { OnlineTeamGaragePanel } from './OnlineTeamGaragePanel';
import { OnlineWelcomeModal } from './OnlineWelcomeModal';

type OnlinePillarTab = 'car' | 'team' | 'league' | 'hq' | 'store';

interface ActiveRaceSession {
  kind: 'league' | 'community';
  targetId: string;
  circuit: CircuitSpec;
  override: OnlineRaceOverride;
}

export function OnlineModeScreen() {
  const {
    account,
    settings,
    onlineProfile,
    onlineLivery,
    onlineLeagues,
    communityRooms,
    lastOnlinePodium,
    clearOnlinePodium,
    setView,
    selectOnlineSponsor,
    completeOnlineLeagueRace,
    completeCommunityRace,
    sendLeagueChat,
    sendCommunityChat,
  } = useGame();

  const [activeTab, setActiveTab] = useState<OnlinePillarTab>('league');
  const [raceSession, setRaceSession] = useState<ActiveRaceSession | null>(null);
  const [activeLeagueRace, setActiveLeagueRace] = useState<{
    league: OnlineLeague;
    raceId: string;
  } | null>(null);
  const [leagueMusicMode, setLeagueMusicMode] = useState<OnlineMusicMode>('lobby');
  const [showWelcome, setShowWelcome] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [openWelcomeAfterTrailer, setOpenWelcomeAfterTrailer] = useState(false);

  const desiredMusicMode: OnlineMusicMode = raceSession
    ? 'race'
    : activeLeagueRace
      ? leagueMusicMode
      : 'lobby';
  const desiredMusicModeRef = useRef<OnlineMusicMode>(desiredMusicMode);
  desiredMusicModeRef.current = desiredMusicMode;

  const handleLeagueMusicModeChange = useCallback((mode: OnlineMusicMode) => {
    setLeagueMusicMode(mode);
  }, []);

  useEffect(() => {
    onlineBattlefieldAudio.setGlobalAudioEnabled(settings.audioEnabled);
  }, [settings.audioEnabled]);

  useEffect(() => {
    audioEngine.stopAllMusic();
    onlineBattlefieldAudio.setMode(desiredMusicMode);
    if (onlineBattlefieldAudio.isActive()) {
      return;
    }
    void onlineBattlefieldAudio.start(desiredMusicMode);
  }, [desiredMusicMode]);

  useEffect(() => {
    audioEngine.stopAllMusic();

    const cleanupListeners = () => {
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
    };

    const onFirstInteraction = () => {
      cleanupListeners();
      void onlineBattlefieldAudio.unlock().then((ok) => {
        if (ok) {
          void onlineBattlefieldAudio.start(desiredMusicModeRef.current);
        }
      });
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true });

    // If AudioContext was already unlocked earlier in the session, start right away
    void onlineBattlefieldAudio.start(desiredMusicModeRef.current);

    return () => {
      cleanupListeners();
      onlineBattlefieldAudio.stop();
    };
  }, []);

  const userKey = (account.username || 'guest').toLowerCase();
  const welcomeStorageKey = `uracer_online_welcome_seen_v1:${userKey}`;
  const trailerStorageKey = `uracer_online_trailer_seen_v1:${userKey}`;

  useEffect(() => {
    try {
      const seenTrailer = Boolean(localStorage.getItem(trailerStorageKey));
      const seenWelcome = Boolean(localStorage.getItem(welcomeStorageKey));
      if (!seenTrailer) {
        setShowTrailer(true);
        setOpenWelcomeAfterTrailer(!seenWelcome);
      } else if (!seenWelcome) {
        setShowWelcome(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [trailerStorageKey, welcomeStorageKey]);

  const finishTrailer = () => {
    try {
      localStorage.setItem(trailerStorageKey, '1');
    } catch {
      // ignore storage errors
    }
    setShowTrailer(false);
    if (openWelcomeAfterTrailer) {
      setOpenWelcomeAfterTrailer(false);
      setShowWelcome(true);
    }
  };

  const dismissWelcome = () => {
    try {
      localStorage.setItem(welcomeStorageKey, '1');
    } catch {
      // ignore storage errors
    }
    setShowWelcome(false);
  };

  const lvl = computeOnlineLevelProgress(onlineProfile.onlineXp);

  const handleStartLiveRace = ({
    kind,
    league,
    room,
  }: {
    kind: 'league' | 'community';
    league?: OnlineLeague;
    room?: CommunityRaceRoom;
  }) => {
    const disc = league?.discipline ?? room?.discipline ?? onlineProfile.carClass;
    const circuitId = league?.nextCircuitId ?? room?.circuitId ?? 'barein';
    const circuits = getDisciplineCircuits(disc);
    const circuit = circuits.find((c) => c.id === circuitId) ?? circuits[0];

    const statValues = Object.values(onlineProfile.carStats) as number[];
    const avgCarStat =
      statValues.reduce((s, v) => s + v, 0) / Math.max(1, statValues.length);
    const avgPartHealth =
      onlineProfile.carParts.reduce((s, p) => s + p.health, 0) /
      Math.max(1, onlineProfile.carParts.length);
    const wearPenalty = avgPartHealth < 70 ? -Math.round((70 - avgPartHealth) * 0.12) : 0;
    const carPerformanceBonus = Math.round((avgCarStat - 20) * 0.22) + wearPenalty;

    const tecLvl =
      onlineProfile.hqBuildings.find((b) => b.id === 'tecnologia')?.level ?? 1;
    const fiabLvl =
      onlineProfile.hqBuildings.find((b) => b.id === 'fiabilidad')?.level ?? 1;

    const qualyPos =
      league?.qualyGrid?.find((q) => q.managerName === account.username)?.position ??
      room?.qualyGrid?.find((q) => q.managerName === account.username)?.position;

    const preRaceStrategy =
      league?.strategiesByUser?.[account.username] ??
      room?.strategiesByUser?.[account.username];

    const driverPace = 45 + Math.round(onlineProfile.titularDriver.level * 1.05);

    const override: OnlineRaceOverride = {
      teamName: account.teamName || 'uRacer Racing Team',
      livery: {
        ...onlineLivery,
        helmetSkin: onlineProfile.equippedHelmet,
      },
      discipline: disc,
      trackSkin: onlineProfile.equippedTrackSkin,
      drivers: [
        {
          id: onlineProfile.titularDriver.id,
          name: onlineProfile.titularDriver.name,
          pace: driverPace,
        },
      ],
      hqStats: {
        engineLvl: Math.max(1, Math.round(onlineProfile.carStats.acceleration / 5)),
        aeroLvl: Math.max(1, Math.round(onlineProfile.carStats.aero / 5)),
        drsLvl: tecLvl,
        chassisLvl: fiabLvl,
      },
      tecnologiaLvl: tecLvl,
      driverPhysical: onlineProfile.titularDriver.physical,
      driverHealth: onlineProfile.titularDriver.health,
      carPerformanceBonus,
      leagueMembers: league?.members,
      gridPosition: qualyPos,
      preRaceStrategy,
      isCommunity: kind === 'community',
      chat: league
        ? {
            title: `Radio & Foro · ${league.name}`,
            messages: league.chatMessages ?? [],
            onSend: (txt: string) => sendLeagueChat(league.id, txt),
          }
        : room
          ? {
              title: `Sala En Vivo · ${room.circuitName}`,
              messages: room.chatMessages ?? [],
              onSend: (txt: string) => sendCommunityChat(room.id, txt),
            }
          : undefined,
    };

    setRaceSession({
      kind,
      targetId: league?.id ?? room?.id ?? '',
      circuit,
      override,
    });
  };

  if (activeLeagueRace) {
    const liveLeague =
      onlineLeagues.find((l) => l.id === activeLeagueRace.league.id) ?? activeLeagueRace.league;
    return (
      <OnlineLiveRaceView
        league={liveLeague}
        raceId={activeLeagueRace.raceId}
        onExit={() => {
          setLeagueMusicMode('lobby');
          setActiveLeagueRace(null);
        }}
        onMusicModeChange={handleLeagueMusicModeChange}
      />
    );
  }

  if (raceSession) {
    const liveLeague =
      raceSession.kind === 'league'
        ? onlineLeagues.find((l) => l.id === raceSession.targetId)
        : undefined;
    const liveRoom =
      raceSession.kind === 'community'
        ? communityRooms.find((r) => r.id === raceSession.targetId)
        : undefined;

    const syncedOverride: OnlineRaceOverride = {
      ...raceSession.override,
      chat: liveLeague
        ? {
            title: `Radio & Foro · ${liveLeague.name}`,
            messages: liveLeague.chatMessages ?? [],
            onSend: (txt: string) => sendLeagueChat(liveLeague.id, txt),
          }
        : liveRoom
          ? {
              title: `Sala En Vivo · ${liveRoom.circuitName}`,
              messages: liveRoom.chatMessages ?? [],
              onSend: (txt: string) => sendCommunityChat(liveRoom.id, txt),
            }
          : raceSession.override.chat,
    };

    return (
      <div className="min-h-screen bg-[#070b15] relative">
        <div className="fixed bottom-3 right-3 z-40">
          <OnlineMusicControl variant="dark" dropUp />
        </div>
        <LiveRaceView
          fullscreen
          circuit={raceSession.circuit}
          onlineRaceConfig={syncedOverride}
          onExitPaddock={() => setRaceSession(null)}
          onRaceComplete={async (p1Pos, p2Pos, classification) => {
            if (raceSession.kind === 'league') {
              await completeOnlineLeagueRace(raceSession.targetId, p1Pos, p2Pos, classification);
            } else {
              await completeCommunityRace(raceSession.targetId, p1Pos, p2Pos, classification);
            }
            setRaceSession(null);
          }}
        />
      </div>
    );
  }

  const navItems: { id: OnlinePillarTab; label: string; icon: string }[] = [
    { id: 'car', label: 'Coche', icon: 'directions_car' },
    { id: 'team', label: 'Equipo', icon: 'groups' },
    { id: 'league', label: 'Liga', icon: 'flag' },
    { id: 'hq', label: 'Sede Central', icon: 'apartment' },
    { id: 'store', label: 'Tienda', icon: 'shopping_cart' },
  ];

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden bg-sky-100 text-slate-900">
      {showTrailer && (
        <OnlineIntroTrailer3D playerLivery={onlineLivery} onComplete={finishTrailer} />
      )}
      {lastOnlinePodium && !showTrailer && (
        <OnlinePodiumModal summary={lastOnlinePodium} onClose={clearOnlinePodium} />
      )}
      {showWelcome && !showTrailer && (
        <OnlineWelcomeModal
          username={account.username && account.username !== 'Invitado' ? account.username : undefined}
          onClose={dismissWelcome}
        />
      )}

      {/* Fondo luminoso del Modo Online */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <ImageWithFallback
          src={ASSETS.onlineCardBg}
          alt="Parrilla y circuito del Modo Online"
          className="w-full h-full object-cover brightness-110 saturate-125"
          fallbackIcon="public"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-sky-100/40 via-white/15 to-amber-100/45" />
      </div>

      {/* Header superior conservado */}
      <div className="relative z-20">
        <MainHeader onBack={() => setView('main_menu')} />
      </div>

      <main
        className={`relative z-10 flex-1 w-full flex flex-col font-store ${
          activeTab === 'car' || activeTab === 'hq'
            ? ''
            : 'max-w-[1380px] mx-auto px-4 sm:px-8 py-5 sm:py-7 gap-5'
        }`}
      >
        {/* Barra superior de las 5 áreas + recursos del jugador */}
        <section
          className={`relative z-30 bg-white/85 border-b border-white/90 shadow-[0_10px_32px_rgba(14,116,144,0.12)] px-3.5 py-2 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 ${
            activeTab === 'car' || activeTab === 'hq'
              ? 'w-full'
              : 'border backdrop-blur-md'
          }`}
        >
          <nav className="flex flex-wrap xl:flex-nowrap items-center gap-1" aria-label="Secciones Online">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-2 min-h-[38px] flex items-center gap-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-white/75 hover:bg-white text-slate-800 border border-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px] leading-none">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Recursos rápidos + Patrocinador activo + Nivel Online */}
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-3 text-xs tabular-nums min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-400 shrink-0">
                <ImageWithFallback
                  src={ASSETS.managerAvatar}
                  alt="Avatar mánager"
                  className="w-full h-full object-cover"
                  fallbackIcon="person"
                />
              </div>
              <div>
                <span className="text-[10px] font-bold text-sky-700 block whitespace-nowrap">
                  Nivel {lvl.level}/50 ({lvl.progressPct}%)
                </span>
                <span className="font-extrabold text-slate-900 block whitespace-nowrap">
                  {account.teamName || 'uRacer Racing Team'}
                </span>
              </div>
            </div>

            <div className="h-7 w-px bg-slate-900/15 hidden sm:block shrink-0" aria-hidden="true" />

            <div className="shrink-0">
              <span className="text-[10px] font-bold text-emerald-700 block">Presupuesto</span>
              <span className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
                €{onlineProfile.onlineBudgetM.toFixed(2)}M
              </span>
            </div>
            <div className="shrink-0">
              <span className="text-[10px] font-bold text-sky-700 block">P. Int</span>
              <span className="text-sm font-extrabold text-slate-900">
                {onlineProfile.intelligencePoints}
              </span>
            </div>
            <div className="shrink-0">
              <span className="text-[10px] font-bold text-amber-700 block">Coins</span>
              <span className="text-sm font-extrabold text-slate-900">
                {onlineProfile.coins}
              </span>
            </div>

            <div className="hidden md:block shrink min-w-0">
              <label className="sr-only" htmlFor="online-sponsor-select">
                Patrocinador Online
              </label>
              <select
                id="online-sponsor-select"
                value={onlineProfile.activeSponsorId ?? ONLINE_SPONSORS[0].id}
                onChange={(e) => void selectOnlineSponsor(e.target.value)}
                className="px-2 py-2 bg-white/90 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer max-w-[185px] truncate"
              >
                {ONLINE_SPONSORS.map((sp) => (
                  <option
                    key={sp.id}
                    value={sp.id}
                    disabled={lvl.level < sp.minOnlineLevel}
                  >
                    {sp.brandName} (+{sp.rewardCoins}c · Nvl {sp.minOnlineLevel})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <OnlineMusicControl variant="light" />

              <button
                type="button"
                onClick={() => setShowWelcome(true)}
                title="Guía del Modo Online / Online Mode Guide"
                aria-label="Abrir guía del Modo Online / Open Online Mode guide"
                className="w-9 h-9 flex items-center justify-center bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 font-extrabold cursor-pointer shrink-0 transition-colors"
              >
                <span className="material-symbols-outlined text-lg leading-none">help</span>
              </button>
            </div>
          </div>
        </section>

        {/* Panel activo de los 5 pilares */}
        <div className="flex-1 flex flex-col">
          {activeTab === 'car' && <OnlineCarPanel />}
          {activeTab === 'team' && <OnlineTeamGaragePanel />}
          {activeTab === 'league' && (
            <OnlineLeaguePanel
              onStartLiveRace={handleStartLiveRace}
              onOpenLeagueRace={(league, raceId) => setActiveLeagueRace({ league, raceId })}
            />
          )}
          {activeTab === 'hq' && <OnlineCampusHQPanel />}
          {activeTab === 'store' && <OnlineStorePanel />}
        </div>
      </main>
    </div>
  );
}
