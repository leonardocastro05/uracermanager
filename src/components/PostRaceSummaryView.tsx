import React, { useMemo, useState } from 'react';
import { RaceCompletionSummary } from '../context/GameContext';
import { StoryState } from '../types';

type PostRaceStep = 1 | 2 | 3 | 4;

const STEP_TABS: { id: PostRaceStep; label: string }[] = [
  { id: 1, label: '1. Clasificación Final' },
  { id: 2, label: '2. Mundial de Pilotos' },
  { id: 3, label: '3. Constructores' },
  { id: 4, label: '4. Patrocinadores y Prensa' },
];

function formatDelta(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

export function PostRaceSummaryView({
  story,
  summary,
  onClose,
}: {
  story: StoryState;
  summary: { p1Pos: number; p2Pos: number } & RaceCompletionSummary;
  onClose: () => void;
}) {
  const [step, setStep] = useState<PostRaceStep>(1);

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
          tagLabel: 'CRÍTICA DURA DE PRENSA',
          bg: 'bg-amber-950/25',
        };
      case 'crisis':
        return {
          border: 'border-red-500/70',
          tagText: 'text-red-300',
          tagLabel: 'ATAQUE MEDIÁTICO · CRISIS',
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
          label: 'PRIMER AVISO COMERCIAL',
          color: 'text-amber-300',
        };
      case 'enfado':
        return {
          border: 'border-orange-500/65 bg-orange-950/25',
          label: 'PATROCINADOR ENFADADO (CORREO ENVIADO)',
          color: 'text-orange-300',
        };
      case 'ultimatum':
        return {
          border: 'border-red-500/75 bg-red-950/30',
          label: 'ULTIMÁTUM POR INCUMPLIMIENTO',
          color: 'text-red-300',
        };
      case 'rescindido':
        return {
          border: 'border-red-600 bg-red-950/45',
          label: 'CONTRATO RESCINDIDO UNILATERALMENTE',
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

  return (
    <div className="min-h-screen w-full bg-[#06080f] p-4 sm:p-8 flex flex-col justify-center">
      <div className="max-w-6xl mx-auto w-full space-y-5">
        {/* Cabecera fija de secuencia post-carrera */}
        <div className="bg-[#0b101c] border border-outline-variant/45 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-primary-fixed-dim font-label-caps">
                <span>Ronda {summary.roundNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{summary.circuitName}</span>
              </div>
              <h1 className="font-display-lg text-2xl sm:text-3xl text-white mt-1">
                Piloto 1: P{summary.p1Pos} · Piloto 2: P{summary.p2Pos}
              </h1>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-data-mono tabular-nums">
              <div className="px-3 py-2 bg-[#070a12] border border-outline-variant/35">
                <span className="text-on-surface-variant mr-2">PUNTOS</span>
                <span className="text-primary-fixed-dim font-bold">+{summary.racePoints}</span>
              </div>
              <div className="px-3 py-2 bg-[#070a12] border border-outline-variant/35">
                <span className="text-on-surface-variant mr-2">PREMIO</span>
                <span className="text-emerald-400 font-bold">+€{summary.prizeM.toFixed(2)}M</span>
              </div>
              <div className="px-3 py-2 bg-[#070a12] border border-outline-variant/35">
                <span className="text-on-surface-variant mr-2">XP</span>
                <span className="text-white font-bold">+{summary.xpEarned}</span>
              </div>
            </div>
          </div>

          {/* Navegación por las 4 pantallas */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
            {STEP_TABS.map((t) => {
              const active = step === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStep(t.id)}
                  className={`px-3.5 py-2.5 text-left font-label-caps text-[10px] border transition-colors cursor-pointer whitespace-nowrap truncate ${
                    active
                      ? 'bg-primary-fixed-dim text-on-primary border-primary-fixed-dim'
                      : 'bg-[#070a12] text-on-surface-variant border-outline-variant/35 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Carrusel horizontal animado (4 pantallas con desplazamiento lateral) */}
        <div className="overflow-hidden">
          <div
            className="flex items-start transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(-${(step - 1) * 100}%)` }}
          >
            {/* PASO 1: CLASIFICACIÓN FINAL DE CARRERA */}
            <div className="w-full shrink-0">
              <div className="bg-[#0b101c] border border-outline-variant/45 overflow-hidden">
                <div className="bg-[#12192b] px-5 py-3.5 border-b border-outline-variant/35 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-headline-md text-base text-white">
                    Clasificación Final · {summary.circuitName}
                  </h2>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-data-mono tabular-nums text-on-surface-variant">
                    <span>Salarios: -€{summary.salariesM.toFixed(2)}M</span>
                    <span aria-hidden="true">·</span>
                    <span>Patrocinios: +€{summary.sponsorM.toFixed(2)}M</span>
                    <span aria-hidden="true">·</span>
                    <span>Piezas: -{summary.avgWearLoss}%</span>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[54vh] overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-[#090d18] z-10">
                      <tr className="border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                        <th className="py-3 px-4">Pos</th>
                        <th className="py-3 px-4">Piloto</th>
                        <th className="py-3 px-4">Escudería</th>
                        <th className="py-3 px-4 text-right">Paradas</th>
                        <th className="py-3 px-4 text-right">Diferencia</th>
                        <th className="py-3 px-4 text-right">Puntos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {summary.classification.map((row) => (
                        <tr
                          key={`${row.position}-${row.id}`}
                          className={
                            row.isPlayer ? 'bg-primary-fixed-dim/14 font-bold' : 'hover:bg-white/[0.03]'
                          }
                        >
                          <td className="py-2.5 px-4 font-data-mono text-primary-fixed-dim">
                            {row.position}º
                          </td>
                          <td className="py-2.5 px-4 text-white">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-1.5 h-4 shrink-0"
                                style={{ backgroundColor: row.teamColor }}
                              />
                              <span>{row.name}</span>
                              {row.isPlayer && (
                                <span className="text-[10px] font-label-caps text-primary-fixed-dim">
                                  (TU EQUIPO)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-on-surface-variant">{row.teamName}</td>
                          <td className="py-2.5 px-4 text-right font-data-mono text-on-surface-variant">
                            {row.pitStops}
                          </td>
                          <td className="py-2.5 px-4 text-right font-data-mono text-white">
                            {row.position === 1 ? 'LÍDER' : `+${row.gapSec.toFixed(3)}s`}
                          </td>
                          <td className="py-2.5 px-4 text-right font-data-mono text-emerald-400 font-bold">
                            {row.pointsEarned > 0 ? `+${row.pointsEarned}` : '0'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* PASO 2: CAMPEONATO DEL MUNDO DE PILOTOS */}
            <div className="w-full shrink-0">
              <div className="bg-[#0b101c] border border-outline-variant/45 overflow-hidden">
                <div className="bg-[#12192b] px-5 py-3.5 border-b border-outline-variant/35 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline-md text-base text-white">
                    Mundial de Pilotos
                  </h2>
                  <span className="font-data-mono text-xs text-primary-fixed-dim tabular-nums">
                    {story.driverStandings.length} PILOTOS
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[54vh] overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-[#090d18] z-10">
                      <tr className="border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                        <th className="py-3 px-4">Pos</th>
                        <th className="py-3 px-4">Piloto</th>
                        <th className="py-3 px-4">Escudería</th>
                        <th className="py-3 px-4 text-right">Victorias</th>
                        <th className="py-3 px-4 text-right">Podios</th>
                        <th className="py-3 px-4 text-right">Hoy</th>
                        <th className="py-3 px-4 text-right">Total Pts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {story.driverStandings.map((ds, idx) => {
                        const ptsToday =
                          racePtsByDriver.get(ds.id) ?? racePtsByDriver.get(ds.name) ?? 0;
                        return (
                          <tr
                            key={ds.id}
                            className={
                              ds.isPlayer ? 'bg-primary-fixed-dim/14 font-bold' : 'hover:bg-white/[0.03]'
                            }
                          >
                            <td className="py-2.5 px-4 font-data-mono text-primary-fixed-dim">
                              {idx + 1}º
                            </td>
                            <td className="py-2.5 px-4 text-white">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="w-1.5 h-4 shrink-0"
                                  style={{ backgroundColor: ds.teamColor }}
                                />
                                <span>{ds.name}</span>
                                {ds.isPlayer && (
                                  <span className="text-[10px] font-label-caps text-primary-fixed-dim">
                                    (TU EQUIPO)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-on-surface-variant">{ds.teamName}</td>
                            <td className="py-2.5 px-4 text-right font-data-mono text-white">
                              {ds.wins}
                            </td>
                            <td className="py-2.5 px-4 text-right font-data-mono text-on-surface-variant">
                              {ds.podiums}
                            </td>
                            <td className="py-2.5 px-4 text-right font-data-mono text-cyan-300">
                              {ptsToday > 0 ? `+${ptsToday}` : '-'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-data-mono text-emerald-400 font-bold">
                              {ds.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* PASO 3: CAMPEONATO DE CONSTRUCTORES */}
            <div className="w-full shrink-0">
              <div className="bg-[#0b101c] border border-outline-variant/45 overflow-hidden">
                <div className="bg-[#12192b] px-5 py-3.5 border-b border-outline-variant/35 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline-md text-base text-white">
                    Mundial de Constructores
                  </h2>
                  <span className="font-data-mono text-xs text-primary-fixed-dim tabular-nums">
                    {story.teamStandings.length} ESCUDERÍAS
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[54vh] overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-[#090d18] z-10">
                      <tr className="border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                        <th className="py-3 px-4">Pos</th>
                        <th className="py-3 px-4">Escudería</th>
                        <th className="py-3 px-4 text-right">Victorias</th>
                        <th className="py-3 px-4 text-right">Puntos GP</th>
                        <th className="py-3 px-4 text-right">Total Pts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {story.teamStandings.map((ts, idx) => {
                        const ptsToday = racePtsByTeam.get(ts.teamName) ?? 0;
                        return (
                          <tr
                            key={ts.teamName}
                            className={
                              ts.isPlayer ? 'bg-primary-fixed-dim/14 font-bold' : 'hover:bg-white/[0.03]'
                            }
                          >
                            <td className="py-3 px-4 font-data-mono text-primary-fixed-dim">
                              {idx + 1}º
                            </td>
                            <td className="py-3 px-4 text-white">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="w-2 h-4 shrink-0"
                                  style={{ backgroundColor: ts.teamColor }}
                                />
                                <span>{ts.teamName}</span>
                                {ts.isPlayer && (
                                  <span className="text-[10px] font-label-caps text-primary-fixed-dim">
                                    (TU ESCUDERÍA)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-data-mono text-white">
                              {ts.wins}
                            </td>
                            <td className="py-3 px-4 text-right font-data-mono text-cyan-300">
                              {ptsToday > 0 ? `+${ptsToday}` : '-'}
                            </td>
                            <td className="py-3 px-4 text-right font-data-mono text-emerald-400 font-bold">
                              {ts.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* PASO 4: PATROCINADORES Y REACCIÓN DE LA PRENSA (VISUAL Y CONCISO) */}
            <div className="w-full shrink-0 space-y-5">
              <div className={`border p-6 space-y-4 ${pressToneStyle.border} ${pressToneStyle.bg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={`font-label-caps ${pressToneStyle.tagText}`}>
                    {pressToneStyle.tagLabel}
                  </span>
                  <span className="text-on-surface-variant font-data-mono">
                    {summary.pressArticle.outlet}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-display-lg text-2xl sm:text-3xl text-white text-balance">
                    {summary.pressArticle.headline}
                  </h2>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {summary.pressArticle.subheadline}
                  </p>
                </div>

                {/* Indicadores visuales de Moral / Reputación / Fama */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 font-data-mono tabular-nums">
                  {[
                    { label: 'MORAL', val: story.moral, delta: summary.moralDelta },
                    { label: 'REPUTACIÓN', val: story.reputacion, delta: summary.repDelta },
                    { label: 'FAMA', val: story.fama, delta: summary.famaDelta },
                  ].map((ind) => (
                    <div
                      key={ind.label}
                      className="p-3.5 bg-[#070a12] border border-outline-variant/35 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-on-surface-variant">{ind.label}</span>
                        <span
                          className={`text-xs font-bold ${
                            ind.delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatDelta(ind.delta)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex-1 h-2 bg-white/10 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              ind.delta >= 0 ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${Math.max(4, Math.min(100, ind.val))}%` }}
                          />
                        </div>
                        <span className="text-sm text-white font-bold">{ind.val}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tarjetas de Patrocinadores */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#0b101c] border border-outline-variant/45 p-5 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="font-label-caps text-[10px] text-cyan-300 block">
                      PATROCINADOR FIJO
                    </span>
                    <h3 className="font-headline-md text-xl text-white">
                      {summary.sponsorReport.raceSponsorName ?? 'Sin contrato activo'}
                    </h3>
                    {summary.sponsorReport.raceSponsorName && (
                      <span className="font-data-mono text-xs text-on-surface-variant block tabular-nums">
                        {summary.sponsorReport.raceSponsorRemaining > 0
                          ? `${summary.sponsorReport.raceSponsorRemaining} carreras restantes`
                          : 'Última carrera del acuerdo'}
                      </span>
                    )}
                  </div>
                  {summary.sponsorReport.raceSponsorName && (
                    <span className="font-data-mono text-lg text-emerald-400 font-bold tabular-nums shrink-0">
                      +€{summary.sponsorReport.raceSponsorPayM.toFixed(2)}M
                    </span>
                  )}
                </div>

                <div className={`border p-5 flex items-center justify-between gap-4 ${sponsorReactionMeta.border}`}>
                  <div className="space-y-1">
                    <span className={`font-label-caps text-[10px] block ${sponsorReactionMeta.color}`}>
                      {sponsorReactionMeta.label}
                    </span>
                    <h3 className="font-headline-md text-xl text-white">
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
                  {summary.sponsorReport.objectiveSponsorName && (
                    <span
                      className={`font-data-mono text-lg font-bold tabular-nums shrink-0 ${
                        summary.sponsorReport.objectiveMet ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {summary.sponsorReport.objectiveMet
                        ? `+€${summary.sponsorReport.objectiveBonusM.toFixed(2)}M`
                        : 'FALLADO'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pie de navegación entre pantallas */}
        <div className="bg-[#0b101c] border border-outline-variant/45 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as PostRaceStep)}
                className="px-5 py-2.5 border border-outline-variant/50 text-on-surface hover:text-white font-label-caps text-xs cursor-pointer"
              >
                ← ANTERIOR
              </button>
            )}
            <span className="font-data-mono text-xs text-on-surface-variant">
              {step} / 4
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as PostRaceStep)}
                className="px-8 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
              >
                CONTINUAR →
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-8 py-3 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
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
