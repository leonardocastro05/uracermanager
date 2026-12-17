import React, { useState } from 'react';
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
import { OnlinePodiumModal } from './OnlinePodiumModal';
import { OnlineStorePanel } from './OnlineStorePanel';
import { OnlineTeamGaragePanel } from './OnlineTeamGaragePanel';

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

  const lvl = computeOnlineLevelProgress(onlineProfile.onlineXp);

  if (!account.isAdmin) {
    return (
      <div className="min-h-screen flex flex-col relative overflow-hidden bg-sky-50 text-slate-900">
        <div className="fixed inset-0 z-0 pointer-events-none">
          <ImageWithFallback
            src={ASSETS.onlineCardBg}
            alt="Circuito Online al amanecer"
            className="w-full h-full object-cover brightness-105 saturate-125"
            fallbackIcon="public"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/55 via-sky-50/45 to-amber-50/65" />
        </div>

        <div className="relative z-10">
          <MainHeader onBack={() => setView('main_menu')} />
        </div>

        <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-xl w-full bg-white/92 backdrop-blur-md border border-sky-200 shadow-2xl p-6 sm:p-10 space-y-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-rose-500 text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl">lock</span>
              </div>
              <div>
                <p className="font-label-caps text-[10px] text-rose-600">
                  Modo en remodelación · Acceso restringido
                </p>
                <h1 className="font-display-lg text-2xl sm:text-3xl text-slate-900 uppercase mt-1">
                  Modo Online Bloqueado
                </h1>
              </div>
            </div>

            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              Estamos rediseñando por completo la experiencia multijugador Online. Solo la cuenta
              Administradora tiene acceso durante esta fase.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => setView('category_select')}
                className="px-6 py-3 min-h-[44px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-headline-md text-xs tracking-widest cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Ir al Modo Historia
              </button>
              <button
                type="button"
                onClick={() => setView('main_menu')}
                className="px-6 py-3 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-headline-md text-xs tracking-widest cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Volver al Menú
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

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
      <div className="min-h-screen bg-[#070b15]">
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
      {lastOnlinePodium && (
        <OnlinePodiumModal summary={lastOnlinePodium} onClose={clearOnlinePodium} />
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
          className={`bg-white/85 border-b border-white/90 shadow-[0_10px_32px_rgba(14,116,144,0.12)] px-4 py-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${
            activeTab === 'car' || activeTab === 'hq'
              ? 'w-full'
              : 'border backdrop-blur-md'
          }`}
        >
          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Secciones Online">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-4 py-2 min-h-[40px] flex items-center gap-2 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-white/75 hover:bg-white text-slate-800 border border-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg leading-none">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Recursos rápidos + Patrocinador activo + Nivel Online */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-5 text-xs tabular-nums">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-400 shrink-0">
                <ImageWithFallback
                  src={ASSETS.managerAvatar}
                  alt="Avatar mánager"
                  className="w-full h-full object-cover"
                  fallbackIcon="person"
                />
              </div>
              <div>
                <span className="text-[10px] font-bold text-sky-700 block">
                  Nivel {lvl.level}/50 ({lvl.progressPct}%)
                </span>
                <span className="font-extrabold text-slate-900 block">
                  {account.teamName || 'uRacer Racing Team'}
                </span>
              </div>
            </div>

            <div className="h-7 w-px bg-slate-900/15 hidden sm:block" aria-hidden="true" />

            <div>
              <span className="text-[10px] font-bold text-emerald-700 block">Presupuesto</span>
              <span className="text-sm font-extrabold text-slate-900">
                €{onlineProfile.onlineBudgetM.toFixed(2)}M
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-sky-700 block">P. Int</span>
              <span className="text-sm font-extrabold text-slate-900">
                {onlineProfile.intelligencePoints}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-amber-700 block">Coins</span>
              <span className="text-sm font-extrabold text-slate-900">
                {onlineProfile.coins}
              </span>
            </div>

            <div className="hidden md:block">
              <label className="sr-only" htmlFor="online-sponsor-select">
                Patrocinador Online
              </label>
              <select
                id="online-sponsor-select"
                value={onlineProfile.activeSponsorId ?? ONLINE_SPONSORS[0].id}
                onChange={(e) => void selectOnlineSponsor(e.target.value)}
                className="px-2.5 py-2 bg-white/90 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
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
          </div>
        </section>

        {/* Panel activo de los 5 pilares */}
        <div className="flex-1 flex flex-col">
          {activeTab === 'car' && <OnlineCarPanel />}
          {activeTab === 'team' && <OnlineTeamGaragePanel />}
          {activeTab === 'league' && (
            <OnlineLeaguePanel onStartLiveRace={handleStartLiveRace} />
          )}
          {activeTab === 'hq' && <OnlineCampusHQPanel />}
          {activeTab === 'store' && <OnlineStorePanel />}
        </div>
      </main>
    </div>
  );
}
