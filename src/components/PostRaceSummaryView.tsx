import React, { useMemo, useState } from 'react';
import { RaceCompletionSummary } from '../context/GameContext';
import { isSharedCarDiscipline } from '../data/gameData';
import { StoryState } from '../types';
import { BroadcastBoardEntry, BroadcastGridBoard } from './BroadcastGridBoard';
import { MoralRepMeters } from './MoralRepMeters';
import { SponsorLogo } from './SponsorLogo';

type PostRaceStep = 1 | 2 | 3 | 4;
type PostRaceMsgTab = 'press' | 'fixed' | 'objective';

export function PostRaceSummaryView({
  story,
  summary,
  onClose,
}: {
  story: StoryState;
  summary: { p1Pos: number; p2Pos: number } & RaceCompletionSummary;
  onClose: () => void;
}) {
  const isSharedCar = isSharedCarDiscipline(story.discipline);
  const isGT = isSharedCar;
  const visibleSteps = useMemo<{ id: PostRaceStep; shortLabel: string; label: string }[]>(
    () =>
      isGT
        ? [
            { id: 1, shortLabel: '1. Carrera', label: '1. Clasificación' },
            { id: 3, shortLabel: '2. Equipos', label: '2. Constructores' },
            { id: 4, shortLabel: '3. Prensa', label: '3. Prensa y Patrocinio' },
          ]
        : [
            { id: 1, shortLabel: '1. Carrera', label: '1. Clasificación' },
            { id: 2, shortLabel: '2. Pilotos', label: '2. Mundial Pilotos' },
            { id: 3, shortLabel: '3. Equipos', label: '3. Constructores' },
            { id: 4, shortLabel: '4. Prensa', label: '4. Prensa y Patrocinio' },
          ],
    [isGT]
  );
  const [step, setStep] = useState<PostRaceStep>(1);
  const [activeMsg, setActiveMsg] = useState<PostRaceMsgTab>('press');
  const activeStep: PostRaceStep = isGT && step === 2 ? 3 : step;
  const activeStepIdx = Math.max(
    0,
    visibleSteps.findIndex((s) => s.id === activeStep)
  );

  const racePtsByDriver = useMemo(() => {
    const map = new Map<string, number>();
    summary.classification.forEach((r) => {
      map.set(r.id, r.pointsEarned);
      map.set(r.name, r.pointsEarned);
    });
    return map;
  }, [summary.classification]);

  const racePtsByTeam = useMemo(() => {
    const map = new Map<string, number>();
    summary.classification.forEach((r) => {
      map.set(r.teamName, (map.get(r.teamName) ?? 0) + r.pointsEarned);
    });
    return map;
  }, [summary.classification]);

  const raceEntries: BroadcastBoardEntry[] = useMemo(
    () =>
      summary.classification.map((row) => ({
        id: `${row.position}-${row.id}`,
        position: row.position,
        name: row.name,
        teamName: row.teamName,
        teamColor: row.teamColor,
        isPlayer: row.isPlayer,
        carClass: row.carClass,
        metricPrimary: row.dsqReason
          ? 'DSQ'
          : row.dnf
            ? 'DNF'
            : row.position === 1
              ? 'LÍDER'
              : `+${row.gapSec.toFixed(3)}s`,
        metricSecondary: row.dsqReason
          ? `${row.dsqReason} · ${row.pitStops}P`
          : row.dnf
            ? `Abandono · ${row.pitStops}P`
            : `${row.classPosition ? `C${row.classPosition} · ` : ''}${
                row.pointsEarned > 0 ? `+${row.pointsEarned} PTS · ` : ''
              }${row.pitStops}P`,
        showPortrait: true,
      })),
    [summary.classification]
  );

  const driverStandingsEntries: BroadcastBoardEntry[] = useMemo(
    () =>
      story.driverStandings.map((ds, idx) => {
        const ptsToday = racePtsByDriver.get(ds.id) ?? racePtsByDriver.get(ds.name) ?? 0;
        return {
          id: ds.id,
          position: idx + 1,
          name: ds.name,
          teamName: ds.teamName,
          teamColor: ds.teamColor,
          isPlayer: ds.isPlayer,
          metricPrimary: `${ds.points} PTS`,
          metricSecondary:
            ptsToday > 0
              ? `+${ptsToday} hoy · ${ds.wins}V`
              : `${ds.wins}V · ${ds.podiums}P`,
          showPortrait: true,
        };
      }),
    [story.driverStandings, racePtsByDriver]
  );

  const teamStandingsEntries: BroadcastBoardEntry[] = useMemo(
    () =>
      story.teamStandings.map((ts, idx) => {
        const ptsToday = racePtsByTeam.get(ts.teamName) ?? 0;
        return {
          id: ts.teamName,
          position: idx + 1,
          name: ts.teamName,
          teamColor: ts.teamColor,
          isPlayer: ts.isPlayer,
          metricPrimary: `${ts.points} PTS`,
          metricSecondary: ptsToday > 0 ? `+${ptsToday} hoy · ${ts.wins}V` : `${ts.wins} victorias`,
          showPortrait: false,
        };
      }),
    [story.teamStandings, racePtsByTeam]
  );

  const pressToneStyle = useMemo(() => {
    switch (summary.pressArticle.tone) {
      case 'elogio':
        return {
          border: 'border-emerald-400/55',
          tagText: 'text-emerald-300',
          tagLabel: 'PORTADA ELOGIOSA',
          bg: 'bg-emerald-950/20',
        };
      case 'positivo':
        return {
          border: 'border-cyan-400/50',
          tagText: 'text-cyan-300',
          tagLabel: 'CRÓNICA FAVORABLE',
          bg: 'bg-cyan-950/20',
        };
      case 'neutro':
        return {
          border: 'border-outline-variant/45',
          tagText: 'text-on-surface-variant',
          tagLabel: 'ANÁLISIS NEUTRO',
          bg: 'bg-[#0b101d]',
        };
      case 'critica':
        return {
          border: 'border-amber-400/60',
          tagText: 'text-amber-300',
          tagLabel: 'CRÍTICA DE PRENSA',
          bg: 'bg-amber-950/25',
        };
      case 'crisis':
        return {
          border: 'border-red-500/70',
          tagText: 'text-red-300',
          tagLabel: 'CRISIS MEDIÁTICA',
          bg: 'bg-red-950/30',
        };
    }
  }, [summary.pressArticle.tone]);

  const sponsorReactionMeta = useMemo(() => {
    switch (summary.sponsorReport.sponsorReactionLevel) {
      case 'cumplido':
        return {
          border: 'border-emerald-400/55 bg-emerald-950/20',
          label: 'OBJETIVO CUMPLIDO',
          color: 'text-emerald-300',
        };
      case 'advertencia':
        return {
          border: 'border-amber-400/55 bg-amber-950/20',
          label: 'AVISO COMERCIAL',
          color: 'text-amber-300',
        };
      case 'enfado':
        return {
          border: 'border-orange-500/65 bg-orange-950/25',
          label: 'PATROCINADOR MOLESTO',
          color: 'text-orange-300',
        };
      case 'ultimatum':
        return {
          border: 'border-red-500/75 bg-red-950/30',
          label: 'ULTIMÁTUM ACTIVO',
          color: 'text-red-300',
        };
      case 'rescindido':
        return {
          border: 'border-red-600 bg-red-950/45',
          label: 'CONTRATO RESCINDIDO',
          color: 'text-red-200',
        };
      default:
        return {
          border: 'border-outline-variant/40 bg-[#0b101d]',
          label: 'SIN CONTRATO DE OBJETIVOS',
          color: 'text-on-surface-variant',
        };
    }
  }, [summary.sponsorReport.sponsorReactionLevel]);

  const msgTabs: { id: PostRaceMsgTab; label: string }[] = [
    { id: 'press', label: 'PRENSA' },
    { id: 'fixed', label: 'PATROCINADOR FIJO' },
    { id: 'objective', label: 'OBJETIVO' },
  ];

  const cycleMsg = (dir: -1 | 1) => {
    const idx = msgTabs.findIndex((m) => m.id === activeMsg);
    const nextIdx = (idx + dir + msgTabs.length) % msgTabs.length;
    setActiveMsg(msgTabs[nextIdx].id);
  };

  return (
    <div className="min-h-screen w-full bg-[#06080f] p-2.5 sm:p-6 flex flex-col justify-center">
      <div className="max-w-6xl mx-auto w-full space-y-3 sm:space-y-4">
        {/* Cabecera post-carrera */}
        <div className="bg-[#0b101c] border border-outline-variant/45 p-3.5 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-xs text-primary-fixed-dim font-label-caps">
                <span>Ronda {summary.roundNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{summary.circuitName}</span>
              </div>
              <h1 className="font-display-lg text-xl sm:text-3xl text-white mt-0.5">
                {isSharedCar
                  ? summary.classification.some((r) => r.isPlayer && r.dsqReason)
                    ? 'DESCALIFICADO (DSQ · RELEVO)'
                    : summary.classification.some((r) => r.isPlayer && r.dnf)
                      ? 'ABANDONO (DNF)'
                      : `P${summary.p1Pos} · ${
                          story.discipline === 'resistencia' ? 'RESISTENCIA' : 'GT'
                        }`
                  : `P${summary.p1Pos} · P${summary.p2Pos}`}
              </h1>
            </div>

            <div className="flex flex-wrap gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-data-mono tabular-nums">
              <div className="px-2.5 py-1.5 bg-[#070a12] border border-outline-variant/35">
                <span className="text-on-surface-variant mr-1.5">PTS</span>
                <span className="text-primary-fixed-dim font-bold">+{summary.racePoints}</span>
              </div>
              <div className="px-2.5 py-1.5 bg-[#070a12] border border-outline-variant/35">
                <span className="text-on-surface-variant mr-1.5">PREMIO</span>
                <span className="text-emerald-400 font-bold">+€{summary.prizeM.toFixed(2)}M</span>
              </div>
              <div className="px-2.5 py-1.5 bg-[#070a12] border border-outline-variant/35">
                <span className="text-on-surface-variant mr-1.5">XP</span>
                <span className="text-white font-bold">+{summary.xpEarned}</span>
              </div>
            </div>
          </div>

          {/* Navegación por pantallas post-carrera */}
          <div
            className={`grid gap-1.5 sm:gap-2 ${
              isGT ? 'grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
            }`}
          >
            {visibleSteps.map((t) => {
              const active = activeStep === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStep(t.id)}
                  className={`px-3 py-2.5 min-h-[42px] text-left font-label-caps text-[10px] border transition-colors cursor-pointer truncate ${
                    active
                      ? 'bg-primary-fixed-dim text-on-primary border-primary-fixed-dim'
                      : 'bg-[#070a12] text-on-surface-variant border-outline-variant/35 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{t.shortLabel}</span>
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenido animado por pantalla */}
        <div className="overflow-hidden">
          <div key={activeStep} className="animate-broadcast-slide">
            {activeStep === 1 && (
              <div className="space-y-3">
                <div className="max-h-[58vh] overflow-y-auto custom-scrollbar">
                  <BroadcastGridBoard
                    title="CLASIFICACIÓN FINAL"
                    subtitle={`GP ${summary.circuitName.toUpperCase()} · SALARIOS -€${summary.salariesM.toFixed(2)}M · PIEZAS -${summary.avgWearLoss}%`}
                    entries={raceEntries}
                    mode="race"
                    compact
                  />
                </div>
              </div>
            )}

            {!isGT && activeStep === 2 && (
              <div className="max-h-[58vh] overflow-y-auto custom-scrollbar">
                <BroadcastGridBoard
                  title="MUNDIAL DE PILOTOS"
                  subtitle={`TEMPORADA ACTUAL · ${story.driverStandings.length} PILOTOS`}
                  entries={driverStandingsEntries}
                  mode="drivers"
                  compact
                />
              </div>
            )}

            {activeStep === 3 && (
              <div className="max-h-[58vh] overflow-y-auto custom-scrollbar">
                <BroadcastGridBoard
                  title="MUNDIAL DE CONSTRUCTORES"
                  subtitle={`COPA DE ESCUDERÍAS · ${story.teamStandings.length} EQUIPOS`}
                  entries={teamStandingsEntries}
                  mode="teams"
                />
              </div>
            )}

            {activeStep === 4 && (
              <div className="space-y-3.5 sm:space-y-4">
                {/* Selector animado de mensajes post-carrera (Prensa / Patrocinador Fijo / Objetivo) */}
                <div className="bg-[#0b101c] border border-outline-variant/45 p-3.5 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {msgTabs.map((mt) => (
                        <button
                          key={mt.id}
                          type="button"
                          onClick={() => setActiveMsg(mt.id)}
                          className={`px-3 py-2 min-h-[38px] font-label-caps text-[10px] border cursor-pointer transition-colors ${
                            activeMsg === mt.id
                              ? 'bg-primary-fixed-dim text-on-primary border-primary-fixed-dim'
                              : 'bg-[#070b14] text-on-surface-variant border-outline-variant/35 hover:text-white'
                          }`}
                        >
                          {mt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => cycleMsg(-1)}
                        className="w-9 h-9 border border-outline-variant/40 bg-[#070b14] text-white hover:border-primary-fixed-dim cursor-pointer flex items-center justify-center"
                        aria-label="Mensaje anterior"
                      >
                        <span className="material-symbols-outlined text-base">chevron_left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cycleMsg(1)}
                        className="w-9 h-9 border border-outline-variant/40 bg-[#070b14] text-white hover:border-primary-fixed-dim cursor-pointer flex items-center justify-center"
                        aria-label="Siguiente mensaje"
                      >
                        <span className="material-symbols-outlined text-base">chevron_right</span>
                      </button>
                    </div>
                  </div>

                  {/* Tarjeta animada entre mensajes */}
                  <div key={activeMsg} className="animate-msg-slide">
                    {activeMsg === 'press' && (
                      <div className={`border p-4 sm:p-5 space-y-2.5 ${pressToneStyle.border} ${pressToneStyle.bg}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className={`font-label-caps text-[10px] ${pressToneStyle.tagText}`}>
                            {pressToneStyle.tagLabel}
                          </span>
                          <span className="text-on-surface-variant font-data-mono text-[11px]">
                            {summary.pressArticle.outlet}
                          </span>
                        </div>
                        <h2 className="font-display-lg text-xl sm:text-3xl text-white text-balance">
                          {summary.pressArticle.headline}
                        </h2>
                        <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
                          {summary.pressArticle.subheadline}
                        </p>
                      </div>
                    )}

                    {activeMsg === 'fixed' && (
                      <div className="border border-cyan-400/45 bg-[#091220] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {summary.sponsorReport.raceSponsorName && (
                            <SponsorLogo
                              brandName={summary.sponsorReport.raceSponsorName}
                              size={56}
                              className="w-12 h-12 sm:w-14 sm:h-14 shrink-0"
                            />
                          )}
                          <div className="space-y-1 min-w-0">
                            <span className="font-label-caps text-[10px] text-cyan-300 block">
                              PATROCINADOR FIJO POR CARRERA
                            </span>
                            <h3 className="font-headline-md text-lg sm:text-2xl text-white truncate">
                              {summary.sponsorReport.raceSponsorName ?? 'Sin contrato activo'}
                            </h3>
                            <span className="font-data-mono text-xs text-on-surface-variant block tabular-nums">
                              {summary.sponsorReport.raceSponsorName
                                ? summary.sponsorReport.raceSponsorRemaining > 0
                                  ? `${summary.sponsorReport.raceSponsorRemaining} carreras restantes`
                                  : 'Última carrera del acuerdo'
                                : 'Visita Patrocinadores para firmar'}
                            </span>
                          </div>
                        </div>
                        {summary.sponsorReport.raceSponsorName && (
                          <span className="font-data-mono text-xl sm:text-2xl text-emerald-400 font-bold tabular-nums shrink-0">
                            +€{summary.sponsorReport.raceSponsorPayM.toFixed(2)}M
                          </span>
                        )}
                      </div>
                    )}

                    {activeMsg === 'objective' && (
                      <div className={`border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${sponsorReactionMeta.border}`}>
                        <div className="flex items-center gap-3.5 min-w-0">
                          {summary.sponsorReport.objectiveSponsorName && (
                            <SponsorLogo
                              brandName={summary.sponsorReport.objectiveSponsorName}
                              size={56}
                              className="w-12 h-12 sm:w-14 sm:h-14 shrink-0"
                            />
                          )}
                          <div className="space-y-1 min-w-0">
                            <span className={`font-label-caps text-[10px] block ${sponsorReactionMeta.color}`}>
                              {sponsorReactionMeta.label}
                            </span>
                            <h3 className="font-headline-md text-lg sm:text-2xl text-white truncate">
                              {summary.sponsorReport.objectiveSponsorName ?? 'Sin objetivo firmado'}
                            </h3>
                            {summary.sponsorReport.objectiveSponsorName && (
                              <span className="font-data-mono text-xs text-on-surface-variant block tabular-nums">
                                {summary.sponsorReport.objectiveLabel}
                                {summary.sponsorReport.failStreak > 0
                                  ? ` · Fallos seguidos: ${summary.sponsorReport.failStreak}`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </div>
                        {summary.sponsorReport.objectiveSponsorName && (
                          <span
                            className={`font-data-mono text-xl sm:text-2xl font-bold tabular-nums shrink-0 ${
                              summary.sponsorReport.objectiveMet ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {summary.sponsorReport.objectiveMet
                              ? `+€${summary.sponsorReport.objectiveBonusM.toFixed(2)}M`
                              : 'FALLADO'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Indicadores visuales de Moral / Reputación / Fama */}
                <MoralRepMeters
                  moral={story.moral}
                  reputacion={story.reputacion}
                  fama={story.fama}
                  showFama
                  deltaMoral={summary.moralDelta}
                  deltaRep={summary.repDelta}
                  deltaFama={summary.famaDelta}
                />

                {/* Resumen directo con Logos de ambos Patrocinadores */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveMsg('fixed')}
                    className={`bg-[#0b101c] border p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                      activeMsg === 'fixed'
                        ? 'border-cyan-400/75'
                        : 'border-outline-variant/40 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {summary.sponsorReport.raceSponsorName && (
                        <SponsorLogo brandName={summary.sponsorReport.raceSponsorName} size={42} />
                      )}
                      <div className="min-w-0">
                        <span className="font-label-caps text-[9px] text-cyan-300 block">
                          PATROCINIO FIJO
                        </span>
                        <span className="font-headline-md text-sm sm:text-base text-white truncate block">
                          {summary.sponsorReport.raceSponsorName ?? 'Sin contrato'}
                        </span>
                      </div>
                    </div>
                    {summary.sponsorReport.raceSponsorName && (
                      <span className="font-data-mono text-sm sm:text-base text-emerald-400 font-bold tabular-nums shrink-0">
                        +€{summary.sponsorReport.raceSponsorPayM.toFixed(2)}M
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveMsg('objective')}
                    className={`border p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                      activeMsg === 'objective'
                        ? 'border-cyan-400/75 bg-[#0b101c]'
                        : sponsorReactionMeta.border
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {summary.sponsorReport.objectiveSponsorName && (
                        <SponsorLogo brandName={summary.sponsorReport.objectiveSponsorName} size={42} />
                      )}
                      <div className="min-w-0">
                        <span className={`font-label-caps text-[9px] block truncate ${sponsorReactionMeta.color}`}>
                          {sponsorReactionMeta.label}
                        </span>
                        <span className="font-headline-md text-sm sm:text-base text-white truncate block">
                          {summary.sponsorReport.objectiveSponsorName ?? 'Sin objetivo'}
                        </span>
                      </div>
                    </div>
                    {summary.sponsorReport.objectiveSponsorName && (
                      <span
                        className={`font-data-mono text-sm sm:text-base font-bold tabular-nums shrink-0 ${
                          summary.sponsorReport.objectiveMet ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {summary.sponsorReport.objectiveMet
                          ? `+€${summary.sponsorReport.objectiveBonusM.toFixed(2)}M`
                          : 'FALLADO'}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pie de navegación entre pantallas */}
        <div className="bg-[#0b101c] border border-outline-variant/45 px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            {activeStepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStep(visibleSteps[activeStepIdx - 1].id)}
                className="px-4 py-2.5 min-h-[44px] border border-outline-variant/50 text-on-surface hover:text-white font-label-caps text-[10px] sm:text-xs cursor-pointer"
              >
                ← ANTERIOR
              </button>
            )}
            <span className="font-data-mono text-xs text-on-surface-variant tabular-nums">
              {activeStepIdx + 1} / {visibleSteps.length}
            </span>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {activeStepIdx < visibleSteps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep(visibleSteps[activeStepIdx + 1].id)}
                className="px-6 sm:px-8 py-3 min-h-[44px] bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
              >
                CONTINUAR →
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-6 sm:px-8 py-3 min-h-[44px] bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
              >
                CONTINUAR AL PADDOCK
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
