import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  computeOnlineHealthLossPerRace,
  ONLINE_CIRCUITS,
  STAFF_ROLE_LABELS,
} from '../data/onlineData';
import {
  OnlineAuctionLot,
  OnlineDriverState,
  OnlineDriverTrainingArea,
} from '../types';
import { PersonPortrait } from './PersonPortrait';

type GarageTab = 'resumen' | 'entrenamiento' | 'transferencias';

const TRAINING_AREAS: {
  id: OnlineDriverTrainingArea;
  label: string;
  desc: string;
  icon: string;
}[] = [
  { id: 'conduccion', label: 'Conducción', desc: 'Talento, curva rápida y curva lenta.', icon: 'sports_motorsports' },
  { id: 'ataque', label: 'Ataque', desc: 'Adelantamientos y agresividad en recta.', icon: 'speed' },
  { id: 'defensa', label: 'Defensa', desc: 'Cierre de trazada y concentración.', icon: 'shield' },
  { id: 'mental', label: 'Mental', desc: 'Tranquilidad, experiencia y moral.', icon: 'psychology' },
  { id: 'fisico', label: 'Físico', desc: 'Reduce la pérdida de salud tras cada carrera.', icon: 'fitness_center' },
  { id: 'todo', label: 'General', desc: 'Reparte el progreso entre habilidades clave.', icon: 'auto_awesome' },
];

function renderStarIcons(stars: number) {
  const full = Math.floor(stars);
  const half = stars - full >= 0.5;
  const starPath =
    'M12 2.2l2.92 6.08 6.7.93-4.88 4.7 1.18 6.69L12 17.42 6.08 20.6l1.18-6.69L2.38 9.21l6.7-.93L12 2.2z';
  const leftHalfPath =
    'M12 2.2v15.22l-5.92 3.18 1.18-6.69-4.88-4.7 6.7-.93L12 2.2z';

  return (
    <div
      className="inline-flex items-center gap-0.5"
      title={`${stars.toFixed(1)} / 5 estrellas`}
      aria-label={`${stars.toFixed(1)} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((i) => {
        const isFull = i <= full;
        const isHalf = !isFull && half && i === full + 1;
        return (
          <svg
            key={i}
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0"
            aria-hidden="true"
          >
            <path
              d={starPath}
              fill={isFull ? '#facc15' : '#cbd5e1'}
              stroke={isFull ? '#d97706' : '#94a3b8'}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {isHalf && (
              <path
                d={leftHalfPath}
                fill="#facc15"
                stroke="#d97706"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            )}
          </svg>
        );
      })}
    </div>
  );
}

function formatAuctionCountdown(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function OnlineTeamGaragePanel() {
  const {
    account,
    onlineProfile,
    onlineLivery,
    onlineAuctions,
    serverClockOffsetMs,
    refreshOnlineAuctions,
    placeAuctionBid,
    trainOnlineDriver,
    healOnlineDriver,
    activateOnlineStaff,
    releaseOnlineStaff,
  } = useGame();

  const [tab, setTab] = useState<GarageTab>('resumen');
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [selectedLot, setSelectedLot] = useState<OnlineAuctionLot | null>(null);
  const [bidDraftM, setBidDraftM] = useState<number>(0);
  const [marketFilter, setMarketFilter] = useState<'all' | 'driver' | 'staff'>('all');
  const [trainingArea, setTrainingArea] = useState<OnlineDriverTrainingArea>(
    onlineProfile.titularDriver.activeTrainingArea ?? 'conduccion'
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const driver = onlineProfile.titularDriver;
  const entrenamientoLvl =
    onlineProfile.hqBuildings.find((b) => b.id === 'entrenamiento')?.level ?? 1;
  const trainingGainPerSession = Math.min(95, Number((28 + (entrenamientoLvl - 1) * 2.5).toFixed(1)));
  const healthLossPerRace = computeOnlineHealthLossPerRace(driver.physical);

  useEffect(() => {
    setTrainingArea(onlineProfile.titularDriver.activeTrainingArea ?? 'conduccion');
  }, [onlineProfile.titularDriver.activeTrainingArea]);

  useEffect(() => {
    if (tab === 'transferencias' && !onlineAuctions) {
      void refreshOnlineAuctions();
    }
  }, [tab, onlineAuctions]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const serverNowMs = nowMs + serverClockOffsetMs;
  const auctionMsLeft = onlineAuctions ? Math.max(0, onlineAuctions.endsAt - serverNowMs) : 0;

  useEffect(() => {
    if (tab === 'transferencias' && onlineAuctions && auctionMsLeft === 0) {
      const t = window.setTimeout(() => {
        void refreshOnlineAuctions();
      }, 1500);
      return () => window.clearTimeout(t);
    }
  }, [tab, onlineAuctions, auctionMsLeft]);

  const syncedSelectedLot = selectedLot
    ? onlineAuctions?.lots.find((l) => l.id === selectedLot.id) ?? selectedLot
    : null;

  const openLotModal = (lot: OnlineAuctionLot) => {
    setSelectedLot(lot);
    setBidDraftM(lot.minNextBidM);
  };

  const staffSlots = [
    { role: 'team_principal' as const, member: onlineProfile.staffActive.team_principal },
    { role: 'engineer' as const, member: onlineProfile.staffActive.engineer },
    { role: 'strategist' as const, member: onlineProfile.staffActive.strategist },
  ];

  const renderDriverModal = (d: OnlineDriverState) => {
    const favCircuitLabel =
      ONLINE_CIRCUITS.find((c) => c.id === d.favCircuitId)?.label ?? 'Montmeló';
    const drivingRows = [
      { label: 'Talento', val: d.skills.talent },
      { label: 'Curvas rápidas', val: d.skills.fastCorners },
      { label: 'Curvas lentas', val: d.skills.slowCorners },
      { label: 'Defensa', val: d.skills.defense },
      { label: 'Ataque', val: d.skills.attack },
    ];
    const mentalRows = [
      { label: 'Tranquilidad', val: d.mental.composure },
      { label: 'Experiencia', val: d.mental.experience },
      { label: 'Concentración', val: d.mental.focus },
      { label: 'Moral', val: d.mental.morale },
      { label: 'Conocimiento', val: d.mental.knowledge },
    ];

    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) setDriverModalOpen(false);
        }}
      >
        <div className="w-full max-w-2xl bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_64px_rgba(15,23,42,0.28)] overflow-hidden">
          <div className="px-6 py-4 bg-gradient-to-r from-sky-50 via-white to-indigo-50 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <PersonPortrait
                seedKey={d.name}
                role="driver"
                teamColor={onlineLivery.primaryColor}
                size={48}
                className="w-12 h-12 border border-slate-300 shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-sky-700">
                    Nivel {d.level}/50 · {d.nationality} · {d.age} años
                  </span>
                  {renderStarIcons(d.stars)}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900">{d.name}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDriverModalOpen(false)}
              className="p-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
              aria-label="Cerrar ficha de piloto"
            >
              <span className="material-symbols-outlined text-base block">close</span>
            </button>
          </div>

          <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-semibold text-slate-500 block">Físico (1–50)</span>
                <span className="text-lg font-extrabold text-slate-900 tabular-nums">{d.physical}/50</span>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200">
                <span className="text-[11px] font-semibold text-emerald-700 block">Salud Actual</span>
                <span className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {Math.round(d.health)}%
                </span>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200">
                <span className="text-[11px] font-semibold text-amber-700 block">Salario</span>
                <span className="text-lg font-extrabold text-amber-800 tabular-nums">
                  €{d.salaryPerRaceM.toFixed(2)}M
                </span>
              </div>
              <div className="p-3 bg-indigo-50 border border-indigo-200">
                <span className="text-[11px] font-semibold text-indigo-700 block">Circuito Fav.</span>
                <span className="text-sm font-bold text-indigo-900">{favCircuitLabel}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-700 border-b border-slate-200 pb-1">
                  Conducción (Escala 1–50)
                </h4>
                {drivingRows.map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-700">{row.label}</span>
                      <span className="text-slate-900 font-extrabold tabular-nums">{row.val}/50</span>
                    </div>
                    <div className="h-2 bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-sky-600"
                        style={{ width: `${(row.val / 50) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-violet-700 border-b border-slate-200 pb-1">
                  Mental & Paddock (Escala 1–50)
                </h4>
                {mentalRows.map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-700">{row.label}</span>
                      <span className="text-slate-900 font-extrabold tabular-nums">{row.val}/50</span>
                    </div>
                    <div className="h-2 bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-violet-600"
                        style={{ width: `${(row.val / 50) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 bg-sky-50/90 border border-sky-200 text-xs text-slate-700 leading-relaxed">
              <strong>Sistema de Piloto Único Online:</strong> compites con este único piloto titular en
              Monoplazas, GT y Hypercar sin relevos. Con Físico <strong>{d.physical}/50</strong>, su
              desgaste físico es de solo <strong>-{healthLossPerRace.toFixed(2)}%</strong> por carrera.
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 font-store text-slate-900">
      {driverModalOpen && renderDriverModal(driver)}

      {/* Modal de puja de Subasta (Piloto o Personal 1-50) */}
      {syncedSelectedLot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLot(null);
          }}
        >
          <div className="w-full max-w-xl bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_64px_rgba(15,23,42,0.28)] overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-amber-50 via-white to-sky-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-amber-700 block">
                  {syncedSelectedLot.kind === 'driver'
                    ? 'Subasta de Piloto Titular (Escala 1–50)'
                    : 'Subasta de Personal Técnico (Escala 1–50)'}
                </span>
                <h4 className="text-xl font-extrabold text-slate-900">
                  {syncedSelectedLot.driver?.name ?? syncedSelectedLot.staff?.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLot(null)}
                className="p-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                aria-label="Cerrar subasta"
              >
                <span className="material-symbols-outlined text-base block">close</span>
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Nivel{' '}
                    {syncedSelectedLot.driver?.level ?? syncedSelectedLot.staff?.level}/50 ·{' '}
                    {syncedSelectedLot.driver?.specialty ?? syncedSelectedLot.staff?.roleLabel}
                  </span>
                  <div className="mt-1">
                    {renderStarIcons(
                      syncedSelectedLot.driver?.stars ?? syncedSelectedLot.staff?.stars ?? 2
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-semibold text-slate-500 block">Salario / Carrera</span>
                  <span className="text-base font-extrabold text-emerald-700 tabular-nums">
                    €
                    {(
                      syncedSelectedLot.driver?.salaryPerRaceM ??
                      syncedSelectedLot.staff?.salaryPerRaceM ??
                      0.4
                    ).toFixed(2)}
                    M
                  </span>
                </div>
              </div>

              {syncedSelectedLot.driver && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {[
                    { l: 'Talento', v: syncedSelectedLot.driver.skills.talent },
                    { l: 'Curvas Ráp.', v: syncedSelectedLot.driver.skills.fastCorners },
                    { l: 'Curvas Lent.', v: syncedSelectedLot.driver.skills.slowCorners },
                    { l: 'Ataque', v: syncedSelectedLot.driver.skills.attack },
                    { l: 'Defensa', v: syncedSelectedLot.driver.skills.defense },
                    { l: 'Físico', v: syncedSelectedLot.driver.physical },
                    { l: 'Tranquilidad', v: syncedSelectedLot.driver.mental.composure },
                    { l: 'Experiencia', v: syncedSelectedLot.driver.mental.experience },
                    { l: 'Concentración', v: syncedSelectedLot.driver.mental.focus },
                  ].map((st) => (
                    <div key={st.l} className="p-2.5 bg-white border border-slate-200 flex justify-between">
                      <span className="text-slate-600 font-medium">{st.l}</span>
                      <span className="font-extrabold text-slate-900 tabular-nums">{st.v}/50</span>
                    </div>
                  ))}
                </div>
              )}

              {syncedSelectedLot.staff && (
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 text-xs text-slate-700 space-y-1">
                  <p>
                    <strong>Puesto:</strong> {syncedSelectedLot.staff.roleLabel} ({syncedSelectedLot.staff.nationality})
                  </p>
                  <p>
                    <strong>Especialidad:</strong> {syncedSelectedLot.staff.specialty}
                  </p>
                  <p>
                    Al ganar la subasta se incorporará a tu Personal de Reserva para activarlo cuando quieras.
                  </p>
                </div>
              )}

              <div className="p-4 bg-amber-50/85 border border-amber-300 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-amber-800 block">
                      Puja actual más alta
                    </span>
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      €{syncedSelectedLot.currentBidM.toFixed(2)}M
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      Líder de subasta ({formatAuctionCountdown(auctionMsLeft)})
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {syncedSelectedLot.highestBidderTeam
                        ? `${syncedSelectedLot.highestBidderTeam}${
                            syncedSelectedLot.highestBidderName === account.username ? ' (TÚ)' : ''
                          }`
                        : 'Sin pujas todavía'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {[0, 0.25, 0.5, 1.0].map((inc) => {
                    const target = Number((syncedSelectedLot.minNextBidM + inc).toFixed(2));
                    const active = Math.abs(bidDraftM - target) < 0.01;
                    return (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => setBidDraftM(target)}
                        className={`px-3 py-1.5 text-xs font-bold border cursor-pointer tabular-nums ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {inc === 0 ? `Mín (€${target.toFixed(2)}M)` : `+€${inc.toFixed(2)}M`}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-slate-700">
                    Tu presupuesto: <strong className="tabular-nums">€{onlineProfile.onlineBudgetM.toFixed(2)}M</strong>
                  </span>
                  <button
                    type="button"
                    disabled={
                      busyKey !== null ||
                      syncedSelectedLot.highestBidderName === account.username ||
                      onlineProfile.onlineBudgetM < bidDraftM ||
                      auctionMsLeft <= 0
                    }
                    onClick={async () => {
                      setBusyKey(`bid-${syncedSelectedLot.id}`);
                      try {
                        const ok = await placeAuctionBid(syncedSelectedLot.id, bidDraftM);
                        if (ok) {
                          setBidDraftM(Number((bidDraftM + 0.15).toFixed(2)));
                        }
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="px-5 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                  >
                    {syncedSelectedLot.highestBidderName === account.username
                      ? 'Ya lideras esta subasta'
                      : busyKey === `bid-${syncedSelectedLot.id}`
                        ? 'Enviando puja...'
                        : `Pujar €${bidDraftM.toFixed(2)}M`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navegación interna de Garaje */}
      <div className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'resumen', label: 'Resumen' },
              { id: 'entrenamiento', label: 'Entrenamiento' },
              { id: 'transferencias', label: 'Transferencias (Subasta 10m)' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2.5 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="px-3 text-xs font-semibold text-slate-600">
          Presupuesto Equipo:{' '}
          <strong className="text-emerald-700 tabular-nums">
            €{onlineProfile.onlineBudgetM.toFixed(2)}M
          </strong>
        </div>
      </div>

      {tab === 'resumen' && (
        <div className="space-y-5">
          {/* 1 Solo Piloto Titular (para Monoplazas, GT y Hypercar) */}
          <section className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 pb-2.5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Piloto Titular del Equipo (1 Piloto Único Online)
                </h3>
                <p className="text-xs text-slate-600">
                  Compite contigo en Monoplazas, GT y Hypercar sin cambios de piloto en boxes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDriverModalOpen(true)}
                className="px-4 py-2 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Ver Estadísticas (1–50)
              </button>
            </div>

            <div className="bg-white/80 border border-white p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center shadow-sm">
              <div className="md:col-span-4 flex items-center gap-4">
                <PersonPortrait
                  seedKey={driver.name}
                  role="driver"
                  teamColor={onlineLivery.primaryColor}
                  size={72}
                  className="w-18 h-18 border-2 border-sky-500/60 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <span className="text-xs font-bold text-sky-700 block">
                    Nivel {driver.level} / 50 · {driver.nationality}
                  </span>
                  <h4 className="text-xl font-extrabold text-slate-900 truncate">
                    {driver.name}
                  </h4>
                  {renderStarIcons(driver.stars)}
                </div>
              </div>

              <div className="md:col-span-5 space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-600">
                      Salud física (Físico {driver.physical}/50 · -{healthLossPerRace.toFixed(1)}%/carrera)
                    </span>
                    <span className="font-extrabold text-emerald-700 tabular-nums">
                      {Math.round(driver.health)}%
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        driver.health < 45 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, driver.health)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                  <div className="bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                    <span className="text-[10px] text-slate-500 block">Talento</span>
                    <strong className="text-slate-900 tabular-nums">{driver.skills.talent}/50</strong>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                    <span className="text-[10px] text-slate-500 block">Ataque/Def</span>
                    <strong className="text-slate-900 tabular-nums">
                      {driver.skills.attack}/{driver.skills.defense}
                    </strong>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                    <span className="text-[10px] text-slate-500 block">Mental</span>
                    <strong className="text-slate-900 tabular-nums">{driver.mental.focus}/50</strong>
                  </div>
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col gap-2 text-right border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-4">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">Contrato</span>
                  <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {driver.contractRaces} carreras
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">Salario</span>
                  <span className="text-sm font-extrabold text-emerald-700 tabular-nums">
                    €{driver.salaryPerRaceM.toFixed(2)}M / carrera
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('entrenamiento')}
                  className="mt-1 px-3 py-2 min-h-[38px] bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  Entrenar / Salud
                </button>
              </div>
            </div>
          </section>

          {/* Personal Activo (Jefe de Equipo, Ingeniero, Estratega) */}
          <section className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 pb-2.5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Personal Técnico Activo</h3>
                <p className="text-xs text-slate-600">
                  Tu piloto cuenta con su propio Jefe de Equipo, Ingeniero y Estratega.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('transferencias')}
                className="px-4 py-2 min-h-[40px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                Pujar en Subasta
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {staffSlots.map(({ role, member }) => (
                <div
                  key={role}
                  className="bg-white/80 border border-white p-4 flex items-center gap-3.5 shadow-sm"
                >
                  <PersonPortrait
                    seedKey={member?.name ?? role}
                    role="staff"
                    teamColor={onlineLivery.primaryColor}
                    size={54}
                    className="w-14 h-14 border border-slate-300 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="text-[11px] font-bold text-indigo-700 block">
                      {STAFF_ROLE_LABELS[role]}
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900 truncate">
                      {member?.name ?? 'Vacante'}
                    </h4>
                    {member && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 tabular-nums">
                            Nvl {member.level}/50
                          </span>
                          {renderStarIcons(member.stars)}
                        </div>
                        <p className="text-[11px] text-slate-600 truncate">
                          €{member.salaryPerRaceM.toFixed(2)}M · {member.contractRaces} carr.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Personal de Reserva */}
          <section className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-2">
              <h3 className="text-lg font-bold text-slate-900">
                Personal de Reserva ({onlineProfile.staffReserve.length})
              </h3>
              <span className="text-[11px] font-medium text-slate-600">
                Para sustituir a un titular, puja en Transferencias y pulsa Activar. Nunca puedes quedarte con 0 empleados.
              </span>
            </div>
            {onlineProfile.staffReserve.length === 0 ? (
              <p className="text-xs text-slate-600 py-3">
                No tienes personal en reserva. Tu personal activo no puede despedirse sin tener un
                sustituto fichado por subasta.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold">
                      <th className="py-2 px-3">Rol</th>
                      <th className="py-2 px-3">Personal</th>
                      <th className="py-2 px-3">Nivel</th>
                      <th className="py-2 px-3">Salario</th>
                      <th className="py-2 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {onlineProfile.staffReserve.map((st) => {
                      const activeForRole = onlineProfile.staffActive[st.role];
                      const activeCount = [
                        onlineProfile.staffActive.team_principal,
                        onlineProfile.staffActive.engineer,
                        onlineProfile.staffActive.strategist,
                      ].filter(Boolean).length;
                      const cannotFireOnlyStaff =
                        !activeForRole ||
                        (activeCount + onlineProfile.staffReserve.length <= 1);
                      return (
                        <tr key={st.id}>
                          <td className="py-2.5 px-3 font-bold text-indigo-700">{st.roleLabel}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {st.name} · <span className="text-slate-500 font-normal">{st.specialty}</span>
                          </td>
                          <td className="py-2.5 px-3 tabular-nums font-bold">
                            Nvl {st.level}/50
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">€{st.salaryPerRaceM.toFixed(2)}M</td>
                          <td className="py-2.5 px-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => void activateOnlineStaff(st.id)}
                              className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Activar
                            </button>
                            <button
                              type="button"
                              disabled={cannotFireOnlyStaff}
                              title={
                                cannotFireOnlyStaff
                                  ? 'No puedes despedir al único empleado disponible para este puesto.'
                                  : 'Liberar personal de reserva'
                              }
                              onClick={() => void releaseOnlineStaff(st.id)}
                              className="px-3 py-1.5 bg-slate-200 hover:bg-rose-100 text-slate-800 hover:text-rose-800 font-bold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              Liberar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'entrenamiento' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Izquierda: Selector de Área de Entrenamiento */}
          <section className="lg:col-span-7 bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-2.5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Entrenamiento de Piloto Titular
                </h3>
                <p className="text-xs text-slate-600">
                  Elige el área a entrenar para {driver.name} (Nvl {driver.level}/50).
                </p>
              </div>
              <span className="text-xs font-bold text-indigo-700">
                Edificio Entrenamiento Nvl {entrenamientoLvl} (+{trainingGainPerSession}% / sesión)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {TRAINING_AREAS.map((area) => {
                const selected = trainingArea === area.id;
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => setTrainingArea(area.id)}
                    className={`p-3.5 border text-left flex items-start gap-3 cursor-pointer transition-all ${
                      selected
                        ? 'bg-sky-600 border-sky-700 text-white shadow-sm'
                        : 'bg-white/80 hover:bg-white border-white text-slate-900'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-2xl shrink-0 ${
                        selected ? 'text-white' : 'text-sky-600'
                      }`}
                    >
                      {area.icon}
                    </span>
                    <div>
                      <span className="text-sm font-extrabold block">{area.label}</span>
                      <span
                        className={`text-xs block mt-0.5 ${
                          selected ? 'text-sky-100' : 'text-slate-600'
                        }`}
                      >
                        {area.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-4 bg-white/80 border border-white space-y-3 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700">Progreso hacia +1/+2 puntos de estadística</span>
                <span className="text-sky-700 tabular-nums">
                  {Math.round(driver.trainingProgressPct)}%
                </span>
              </div>
              <div className="h-3 bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, driver.trainingProgressPct)}%` }}
                />
              </div>

              <button
                type="button"
                disabled={onlineProfile.onlineBudgetM < 0.35 || busyKey !== null}
                onClick={async () => {
                  setBusyKey('train');
                  try {
                    await trainOnlineDriver(trainingArea);
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="w-full py-3 min-h-[44px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap disabled:opacity-40 transition-colors"
              >
                {busyKey === 'train'
                  ? 'Entrenando en simulador...'
                  : `Entrenar ${TRAINING_AREAS.find((a) => a.id === trainingArea)?.label ?? ''} (€0.35M)`}
              </button>
            </div>
          </section>

          {/* Derecha: Estado físico y recuperación */}
          <section className="lg:col-span-5 bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-slate-900 border-b border-slate-900/10 pb-2.5">
                Salud y Preparación Física
              </h3>

              <div className="bg-white/80 border border-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">Salud Actual</span>
                  <span className="text-2xl font-extrabold text-emerald-700 tabular-nums">
                    {Math.round(driver.health)}%
                  </span>
                </div>
                <div className="h-3 bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      driver.health < 45 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, driver.health)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Nivel Físico actual: <strong>{driver.physical}/50</strong>. Cuanto mayor sea el
                  Físico, menos salud perderá tu piloto titular en las carreras de Online.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={driver.health >= 99.5 || onlineProfile.onlineBudgetM < 0.5 || busyKey !== null}
                onClick={async () => {
                  setBusyKey('heal-cash');
                  try {
                    await healOnlineDriver(false);
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="w-full py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-40 transition-colors"
              >
                Fisioterapia · Recuperar 100% (€0.50M)
              </button>
              <button
                type="button"
                disabled={driver.health >= 99.5 || onlineProfile.coins < 1 || busyKey !== null}
                onClick={async () => {
                  setBusyKey('heal-coins');
                  try {
                    await healOnlineDriver(true);
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="w-full py-2.5 min-h-[42px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-40 transition-colors"
              >
                Recuperación Express · 100% (1 Coin)
              </button>
            </div>
          </section>
        </div>
      )}

      {tab === 'transferencias' && (
        <section className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-5">
          {/* Cabecera con temporizador real de 10 minutos */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-900/10 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-lg font-bold text-slate-900">
                  Mercado Global de Subastas (Ronda #{onlineAuctions?.roundNumber ?? 1})
                </h3>
                <span className="text-xs font-extrabold text-rose-700 tabular-nums">
                  Cierre real en: {formatAuctionCountdown(auctionMsLeft)}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Ciclos de 10 minutos reales sincronizados con el servidor (no se pueden saltar).
                Gana quien mantenga la puja más alta al llegar el contador a 00:00.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-white/70 p-1 border border-slate-200 self-start">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'driver', label: 'Pilotos' },
                  { id: 'staff', label: 'Personal' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMarketFilter(f.id)}
                  className={`px-3.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    marketFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {!onlineAuctions ? (
            <div className="p-8 text-center text-sm text-slate-600">
              Sincronizando mercado de subastas con el servidor...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {onlineAuctions.lots
                .filter((l) => marketFilter === 'all' || l.kind === marketFilter)
                .map((lot) => {
                  const isDriver = lot.kind === 'driver';
                  const name = lot.driver?.name ?? lot.staff?.name ?? 'Candidato';
                  const lvl = lot.driver?.level ?? lot.staff?.level ?? 1;
                  const stars = lot.driver?.stars ?? lot.staff?.stars ?? 1;
                  const salary = lot.driver?.salaryPerRaceM ?? lot.staff?.salaryPerRaceM ?? 0.2;
                  const leadingMe = lot.highestBidderName === account.username;

                  return (
                    <button
                      key={lot.id}
                      type="button"
                      onClick={() => openLotModal(lot)}
                      className={`text-left bg-white/85 hover:bg-white border p-4 space-y-3 cursor-pointer transition-all shadow-sm ${
                        leadingMe ? 'border-emerald-500 ring-2 ring-emerald-400/30' : 'border-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonPortrait
                            seedKey={name}
                            role={isDriver ? 'driver' : 'staff'}
                            teamColor={isDriver ? '#0284c7' : '#6366f1'}
                            size={44}
                            className="w-11 h-11 border border-slate-300 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold text-sky-700 block">
                              {isDriver ? 'Piloto Titular' : lot.staff?.roleLabel} · Nvl {lvl}/50
                            </span>
                            <h4 className="text-sm font-extrabold text-slate-900 truncate">
                              {name}
                            </h4>
                          </div>
                        </div>
                        {renderStarIcons(stars)}
                      </div>

                      {lot.driver ? (
                        <div className="grid grid-cols-3 gap-1.5 text-[11px] text-slate-700">
                          <div className="bg-slate-50 px-2 py-1 border border-slate-200">
                            Talento: <strong>{lot.driver.skills.talent}</strong>
                          </div>
                          <div className="bg-slate-50 px-2 py-1 border border-slate-200">
                            Físico: <strong>{lot.driver.physical}</strong>
                          </div>
                          <div className="bg-slate-50 px-2 py-1 border border-slate-200">
                            Mental: <strong>{lot.driver.mental.focus}</strong>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 truncate">
                          Especialidad: <strong>{lot.staff?.specialty}</strong>
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 text-xs">
                        <div>
                          <span className="text-slate-500 block text-[10px]">
                            Salario: €{salary.toFixed(2)}M · {lot.bidCount} pujas
                          </span>
                          <span className="font-bold text-slate-800">
                            {lot.highestBidderTeam
                              ? leadingMe
                                ? 'Lideras tú'
                                : `Líder: ${lot.highestBidderTeam}`
                              : 'Sin postor'}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-semibold text-amber-700 block">
                            Puja actual
                          </span>
                          <span className="text-base font-extrabold text-slate-900 tabular-nums">
                            €{lot.currentBidM.toFixed(2)}M
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
