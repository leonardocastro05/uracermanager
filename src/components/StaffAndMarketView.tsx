import React, { useState } from 'react';
import {
  DISCIPLINES_CONFIG,
  getRequiredDriverCount,
  MARKET_DRIVERS,
  MARKET_STAFF,
} from '../data/gameData';
import {
  getDriverReleasePayoutM,
  getDriverRenewalFeeM,
  isRosterComplete,
  useGame,
} from '../context/GameContext';
import {
  DriverImportance,
  DriverTier,
  HiredDriver,
  MarketDriver,
  MarketStaff,
  StaffImportance,
  StaffRole,
} from '../types';
import { PersonPortrait } from './PersonPortrait';

function StarRating({ stars }: { stars: number }) {
  const items = [1, 2, 3, 4, 5];
  const full = Math.floor(stars);
  const half = stars - full >= 0.5;
  const starPath =
    'M12 2.2l2.92 6.08 6.7.93-4.88 4.7 1.18 6.69L12 17.42 6.08 20.6l1.18-6.69L2.38 9.21l6.7-.93L12 2.2z';
  const leftHalfPath =
    'M12 2.2v15.22l-5.92 3.18 1.18-6.69-4.88-4.7 6.7-.93L12 2.2z';

  return (
    <div className="flex items-center gap-0.5" aria-label={`${stars} de 5 estrellas`}>
      {items.map((n) => {
        const isFull = n <= full;
        const isHalf = !isFull && half && n === full + 1;
        return (
          <svg key={n} viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path
              d={starPath}
              fill={isFull ? '#facc15' : '#334155'}
              stroke={isFull ? '#d97706' : '#64748b'}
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
      <span className="font-data-mono text-xs text-tertiary-fixed-dim ml-1.5 tabular-nums">
        {stars.toFixed(1)}/5
      </span>
    </div>
  );
}

export function RosterView({ onGoMarket }: { onGoMarket: () => void }) {
  const {
    story,
    renewDriver,
    penalizeDriverPatience,
    releaseDriver,
    hireAcademyEmergencyDriver,
  } = useGame();
  const [renewTarget, setRenewTarget] = useState<HiredDriver | null>(null);
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);
  if (!story) return null;

  const rosterDone = isRosterComplete(story);
  const requiredDrivers = getRequiredDriverCount(story.discipline);

  const staffSlots: {
    role: StaffRole;
    title: string;
    icon: string;
    desc: string;
    effectDetail: (s: MarketStaff) => string;
  }[] = [
    {
      role: 'race_engineer',
      title: 'Ingeniero de Carrera',
      icon: 'engineering',
      desc: 'Predicción de lluvia y avisos estratégicos por radio en carrera.',
      effectDetail: (s) =>
        s.stars >= 4.5
          ? 'Anticipa frentes de lluvia hasta 4–5 vueltas antes en carrera.'
          : s.stars >= 3
            ? 'Predice lluvia con ~2 vueltas de margen.'
            : 'Radar básico: avisa de la lluvia casi encima de pista.',
    },
    {
      role: 'tech_engineer',
      title: 'Ingeniero Técnico',
      icon: 'build',
      desc: 'Protege la durabilidad de tus piezas y mejora el ritmo del monoplaza.',
      effectDetail: (s) => {
        const savePct = Math.round(((s.rating - 55) / 45) * 28);
        return `Ahorra ~${Math.max(4, savePct)}% desgaste de piezas y aporta ritmo en pista.`;
      },
    },
    {
      role: 'strategist',
      title: 'Estratega',
      icon: 'psychology',
      desc: 'Controla la velocidad de las paradas en boxes durante cada GP.',
      effectDetail: (s) => {
        const pitSec = Math.max(1.9, 4.9 - (s.stars - 1) * 0.72).toFixed(2);
        return `Tiempo medio de parada en boxes: ~${pitSec} segundos.`;
      },
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-label-caps text-primary-fixed-dim">
            PLANTILLA OFICIAL · PILOTOS Y ESPECIALISTAS
          </span>
          <h2 className="font-display-lg text-2xl sm:text-4xl text-primary mt-1 uppercase">
            Plantilla de {story.teamName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`font-data-mono text-xs px-3 py-1.5 border ${
              rosterDone
                ? 'border-emerald-400/50 text-emerald-400 bg-emerald-500/10'
                : 'border-secondary/50 text-secondary bg-secondary/10'
            }`}
          >
            {rosterDone
              ? 'PLANTILLA COMPLETA · CALENDARIO ACTIVO'
              : `FALTAN ${Math.max(0, requiredDrivers - story.drivers.length)} PILOTO(S) Y ${
                  Object.values(story.staff).filter((s) => s === null).length
                } TÉCNICO(S)`}
          </span>
          <button
            type="button"
            onClick={onGoMarket}
            className="px-4 py-2 bg-primary-fixed-dim text-on-primary font-label-caps text-[10px] cursor-pointer hover:brightness-110"
          >
            ABRIR MERCADO
          </button>
        </div>
      </div>

      {/* Pilotos Titulares (2 o 3 según disciplina) */}
      <section className="space-y-4">
        <h3 className="font-label-caps text-secondary tracking-widest">
          PILOTOS TITULARES ({story.drivers.length}/{requiredDrivers})
        </h3>
        <div
          className={`grid grid-cols-1 ${
            requiredDrivers === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
          } gap-5`}
        >
          {Array.from({ length: requiredDrivers }, (_, idx) => idx).map((idx) => {
            const driver = story.drivers[idx];
            if (!driver) {
              return (
                <div
                  key={idx}
                  className="glass-panel p-6 border border-dashed border-outline-variant/50 flex flex-col items-center justify-center text-center min-h-[240px] gap-3"
                >
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/50">
                    person_add
                  </span>
                  <p className="font-headline-md text-lg text-on-surface-variant">
                    Asiento #{idx + 1} Vacante
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={onGoMarket}
                      className="px-5 py-2.5 bg-secondary-container text-on-secondary-container font-label-caps text-[10px] cursor-pointer"
                    >
                      NEGOCIAR EN EL MERCADO
                    </button>
                    {story.budgetM < 0.75 && (
                      <button
                        type="button"
                        onClick={hireAcademyEmergencyDriver}
                        className="px-4 py-2.5 border border-emerald-400/55 bg-emerald-500/15 text-emerald-300 font-label-caps text-[10px] cursor-pointer hover:bg-emerald-500/25"
                      >
                        SUBIR PILOTO CANTERA (€0.00M)
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const renewalFeeM = getDriverRenewalFeeM(driver);
            const payoutM = getDriverReleasePayoutM(driver);
            const renewalOnCredit = story.budgetM < renewalFeeM;
            const renewalAllowed = story.budgetM - renewalFeeM >= -3.5;

            return (
              <div
                key={driver.id}
                className="glass-panel p-4 sm:p-6 border border-primary-fixed-dim/35 space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PersonPortrait
                      seedKey={driver.name}
                      role="driver"
                      teamColor={story.livery.primaryColor}
                      size={56}
                      className="w-12 h-12 sm:w-14 sm:h-14 border border-primary-fixed-dim/40"
                    />
                    <div className="min-w-0">
                      <span className="font-label-caps text-[9px] sm:text-[10px] text-primary-fixed-dim block truncate">
                        {driver.importance} · {driver.tier.toUpperCase()} · {driver.nationality}
                      </span>
                      <h4 className="font-headline-md text-lg sm:text-2xl text-primary mt-0.5 truncate">
                        {driver.name}
                      </h4>
                      <StarRating stars={driver.stars} />
                    </div>
                  </div>
                  <div className="text-right font-data-mono text-xs space-y-0.5 ml-auto">
                    <p className="text-primary">€{driver.salaryPerRaceM.toFixed(2)}M / carrera</p>
                    <p
                      className={
                        driver.racesRemaining <= 2
                          ? 'text-secondary font-bold'
                          : 'text-on-surface-variant'
                      }
                    >
                      {driver.racesRemaining} carreras restantes
                    </p>
                    <p className="text-tertiary-fixed-dim">
                      Bono objetivo: €{(driver.seasonGoalBonusM ?? 0).toFixed(2)}M
                    </p>
                  </div>
                </div>

                {/* Nivel Actual vs Potencial */}
                <div className="grid grid-cols-2 gap-3 bg-[#090d18] border border-outline-variant/30 p-3">
                  <div>
                    <span className="font-label-caps text-[9px] text-on-surface-variant block">
                      NIVEL ACTUAL (OVR)
                    </span>
                    <span className="font-data-mono text-xl font-bold text-white tabular-nums">
                      {driver.level}
                    </span>
                  </div>
                  <div>
                    <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                      POTENCIAL MÁXIMO
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="font-data-mono text-xl font-bold text-primary-fixed-dim tabular-nums">
                        {driver.potential}
                      </span>
                      <span className="font-data-mono text-[10px] text-amber-300 tabular-nums">
                        {driver.potential >= 99 ? 'MÁX' : `+XP ${driver.practiceXpPct ?? 0}%`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Estadísticas */}
                <div className="grid grid-cols-4 gap-2.5 text-xs">
                  <div className="p-2.5 bg-surface-container-lowest border border-outline-variant/25">
                    <span className="text-on-surface-variant block text-[10px]">ATAQUE</span>
                    <span className="font-data-mono text-base text-primary tabular-nums">
                      {driver.attack}
                    </span>
                  </div>
                  <div className="p-2.5 bg-surface-container-lowest border border-outline-variant/25">
                    <span className="text-on-surface-variant block text-[10px]">DEFENSA</span>
                    <span className="font-data-mono text-base text-primary tabular-nums">
                      {driver.defense}
                    </span>
                  </div>
                  <div className="p-2.5 bg-surface-container-lowest border border-outline-variant/25">
                    <span className="text-on-surface-variant block text-[10px]">PRENSA</span>
                    <span className="font-data-mono text-base text-primary tabular-nums">
                      {driver.press}
                    </span>
                  </div>
                  <div className="p-2.5 bg-surface-container-lowest border border-outline-variant/25">
                    <span className="text-on-surface-variant block text-[10px]">RITMO</span>
                    <span className="font-data-mono text-base text-primary-fixed-dim tabular-nums">
                      {driver.pace}
                    </span>
                  </div>
                </div>

                {/* Paciencia: renovación + impacto en pista */}
                <div className="space-y-1.5">
                  <div className="flex justify-between font-label-caps text-[10px]">
                    <span className="text-on-surface-variant">
                      PACIENCIA (RENOVACIÓN Y RENDIMIENTO)
                    </span>
                    <span
                      className={`font-data-mono tabular-nums ${
                        driver.patience < 40 ? 'text-secondary' : 'text-emerald-400'
                      }`}
                    >
                      {driver.patience}%
                    </span>
                  </div>
                  <div className="h-2 bg-white/10">
                    <div
                      className={`h-full ${
                        driver.patience < 40 ? 'bg-secondary-container' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${driver.patience}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    {driver.patience < 40
                      ? 'Alerta: baja paciencia reduce su ritmo en pista y dificultará su renovación.'
                      : 'Paciencia sólida: rinde al máximo en carrera y facilita negociar renovación.'}
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={!renewalAllowed}
                      onClick={() => setRenewTarget(driver)}
                      className="flex-1 min-w-[170px] py-2 px-3 border border-primary-fixed-dim/40 text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/15 cursor-pointer disabled:opacity-40"
                    >
                      RENOVAR (€{renewalFeeM.toFixed(2)}M
                      {renewalOnCredit && renewalAllowed ? ' · CRÉDITO' : ''})
                    </button>
                    {confirmReleaseId === driver.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            releaseDriver(driver.id);
                            setConfirmReleaseId(null);
                          }}
                          className="px-3 py-2 bg-secondary-container text-on-secondary-container font-label-caps text-[10px] cursor-pointer"
                        >
                          CONFIRMAR {payoutM > 0 ? `(+€${payoutM.toFixed(2)}M)` : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReleaseId(null)}
                          className="px-2.5 py-2 border border-outline-variant/40 text-on-surface-variant font-label-caps text-[10px] cursor-pointer"
                        >
                          NO
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReleaseId(driver.id)}
                        className="px-3.5 py-2 border border-secondary/45 text-secondary font-label-caps text-[10px] hover:bg-secondary/15 cursor-pointer"
                      >
                        RESCINDIR {payoutM > 0 ? `(+€${payoutM.toFixed(2)}M)` : ''}
                      </button>
                    )}
                  </div>
                  {renewalOnCredit && (
                    <p className="text-[11px] text-amber-300/90">
                      {renewalAllowed
                        ? 'Saldo corto: puedes renovar a crédito (hasta -€3.50M) o rescindir para recuperar liquidez.'
                        : 'Crédito agotado (-€3.50M): rescinde un piloto para recuperar caja y mantener el equipo.'}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3 Especialistas Técnicos */}
      <section className="space-y-4">
        <h3 className="font-label-caps text-secondary tracking-widest">
          ESPECIALISTAS DEL MURO ({Object.values(story.staff).filter(Boolean).length}/3)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {staffSlots.map((slot) => {
            const person = story.staff[slot.role];
            return (
              <div
                key={slot.role}
                className="glass-panel p-5 border border-outline-variant/35 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-primary-fixed-dim">
                      {slot.icon}
                    </span>
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      {slot.title}
                    </span>
                  </div>
                  {person ? (
                    <>
                      <div className="flex items-center gap-3">
                        <PersonPortrait
                          seedKey={person.name}
                          role="staff"
                          teamColor={story.livery.primaryColor}
                          size={48}
                          className="w-12 h-12 border border-outline-variant/45 shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="font-headline-md text-lg sm:text-xl text-primary truncate">
                            {person.name}
                          </h4>
                          <span className="font-data-mono text-[10px] text-on-surface-variant block truncate">
                            {person.importance ?? 'ESPECIALISTA TITULAR'} · {person.rating} OVR
                          </span>
                        </div>
                      </div>
                      <StarRating stars={person.stars} />
                      <div className="p-3 bg-[#090d18] border border-outline-variant/30 text-xs text-primary">
                        {slot.effectDetail(person)}
                      </div>
                      <p className="font-data-mono text-xs text-on-surface-variant">
                        €{person.salaryPerRaceM.toFixed(2)}M/c · {person.racesRemaining ?? 10} carr.
                      </p>
                    </>
                  ) : (
                    <>
                      <h4 className="font-headline-md text-lg text-on-surface-variant">
                        Puesto Vacante
                      </h4>
                      <p className="text-xs text-on-surface-variant leading-relaxed">{slot.desc}</p>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onGoMarket}
                  className="w-full py-2.5 border border-outline-variant/40 hover:border-primary-fixed-dim text-primary font-label-caps text-[10px] cursor-pointer"
                >
                  {person ? 'NEGOCIAR REEMPLAZO' : 'NEGOCIAR EN MERCADO'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {renewTarget && (
        <OfficeNegotiationModal
          target={{ kind: 'renew', driver: renewTarget }}
          onClose={() => setRenewTarget(null)}
          onAcceptDriver={(drv, sal, imp, dur, bonus) => {
            const ok = renewDriver(drv.id, dur, sal, bonus, imp);
            if (ok) setRenewTarget(null);
          }}
          onAcceptStaff={() => {}}
          onFailRenew={(driverId, penalty) => penalizeDriverPatience(driverId, penalty)}
        />
      )}
    </div>
  );
}

export function MarketView() {
  const { story, hireDriver, hireStaff } = useGame();
  const [marketTab, setMarketTab] = useState<'drivers' | 'staff'>('drivers');
  const [driverTier, setDriverTier] = useState<'all' | DriverTier>('all');
  const [staffFilter, setStaffFilter] = useState<'all' | StaffRole>('all');
  const [negotiatingTarget, setNegotiatingTarget] = useState<
    | { kind: 'driver'; driver: MarketDriver }
    | { kind: 'staff'; staff: MarketStaff }
    | null
  >(null);

  if (!story) return null;

  const discMeta = DISCIPLINES_CONFIG[story.discipline];
  const currentLeagueName = discMeta.tiers[story.seriesTierIndex]?.name ?? 'Categoría Base';

  const marketDriversPool = story.marketDriverIds?.length
    ? MARKET_DRIVERS.filter((d) => story.marketDriverIds!.includes(d.id))
    : MARKET_DRIVERS;
  const marketStaffPool = story.marketStaffIds?.length
    ? MARKET_STAFF.filter((s) => story.marketStaffIds!.includes(s.id))
    : MARKET_STAFF;

  const visibleDrivers = marketDriversPool.filter((d) =>
    driverTier === 'all' ? true : d.tier === driverTier
  );
  const visibleStaff = marketStaffPool.filter((s) =>
    staffFilter === 'all' ? true : s.role === staffFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-label-caps text-primary-fixed-dim">
            MERCADO DE FICHAJES · {currentLeagueName.toUpperCase()} · DIFICULTAD{' '}
            {story.difficulty.toUpperCase()}
          </span>
          <h2 className="font-display-lg text-2xl sm:text-4xl text-primary mt-1 uppercase">
            Mercado y Despacho
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            El mercado rota después de cada fin de semana de carrera: algunos GPs traen perfiles
            modestos y tras 1–2 citas pueden aparecer mejores fichajes.
          </p>
        </div>

        <div className="flex bg-surface-container-low p-1 border border-outline-variant/35 shrink-0">
          <button
            type="button"
            onClick={() => setMarketTab('drivers')}
            className={`px-4 py-2 font-label-caps text-[10px] cursor-pointer ${
              marketTab === 'drivers'
                ? 'bg-primary-fixed-dim/20 text-primary-fixed-dim border border-primary-fixed-dim/40'
                : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            PILOTOS ({marketDriversPool.length})
          </button>
          <button
            type="button"
            onClick={() => setMarketTab('staff')}
            className={`px-4 py-2 font-label-caps text-[10px] cursor-pointer ${
              marketTab === 'staff'
                ? 'bg-primary-fixed-dim/20 text-primary-fixed-dim border border-primary-fixed-dim/40'
                : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            TRABAJADORES ({marketStaffPool.length})
          </button>
        </div>
      </div>

      {marketTab === 'drivers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `TODOS (${marketDriversPool.length})` },
                { id: 'formativo', label: 'FORMATIVO' },
                { id: 'novato', label: 'NOVATO' },
                { id: 'pro', label: 'PRO' },
                { id: 'elite', label: 'ÉLITE' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDriverTier(t.id)}
                className={`px-4 py-2 font-label-caps text-[10px] border cursor-pointer ${
                  driverTier === t.id
                    ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                    : 'border-outline-variant/30 text-on-surface-variant hover:text-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {visibleDrivers.length === 0 ? (
            <div className="glass-panel p-6 border border-outline-variant/35 text-center space-y-2">
              <p className="font-headline-md text-base text-primary">
                Sin pilotos de esta categoría disponibles este fin de semana
              </p>
              <p className="text-xs text-on-surface-variant">
                El mercado cambia tras cada fin de semana de carrera. Prueba otro filtro o vuelve
                después del próximo Gran Premio.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleDrivers.map((drv) => {
              const alreadyHired = story.drivers.some((d) => d.id === drv.id);
              const categoryLocked = drv.tier === 'elite' && story.seriesTierIndex === 0;
              return (
                <div
                  key={drv.id}
                  className="glass-panel p-4 sm:p-5 border border-outline-variant/35 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <PersonPortrait
                          seedKey={drv.name}
                          role="driver"
                          teamColor={
                            drv.tier === 'elite'
                              ? '#f59e0b'
                              : drv.tier === 'pro'
                                ? '#00dce3'
                                : '#64748b'
                          }
                          size={48}
                          className="w-12 h-12 border border-white/15 shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="font-label-caps text-[9px] text-primary-fixed-dim block truncate">
                            {drv.tier.toUpperCase()} · {drv.nationality} · {drv.age} AÑOS
                          </span>
                          <h3 className="font-headline-md text-base sm:text-lg text-primary mt-0.5 truncate">
                            {drv.name}
                          </h3>
                        </div>
                      </div>
                      <div className="text-right font-data-mono text-xs shrink-0">
                        <span className="text-white block">NVL {drv.level}</span>
                        <span className="text-primary-fixed-dim text-[10px]">
                          POT {drv.potential}
                        </span>
                      </div>
                    </div>

                    <StarRating stars={drv.stars} />
                    <p className="text-xs text-on-surface-variant">{drv.specialty}</p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-outline-variant/20">
                    <div className="flex justify-between font-data-mono text-xs">
                      <span className="text-on-surface-variant">
                        Cláusula: <strong className="text-primary">€{drv.marketPriceM}M</strong>
                      </span>
                      <span className="text-on-surface-variant">
                        Base:{' '}
                        <strong className="text-primary-fixed-dim">€{drv.salaryPerRaceM}M/c</strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={alreadyHired}
                      onClick={() => setNegotiatingTarget({ kind: 'driver', driver: drv })}
                      className={`w-full py-2.5 font-label-caps text-[10px] transition-all ${
                        alreadyHired
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 cursor-default'
                          : categoryLocked
                            ? 'bg-surface-container-highest border border-secondary/40 text-secondary hover:bg-secondary/15 cursor-pointer'
                            : 'bg-secondary-container text-on-secondary-container hover:brightness-110 cursor-pointer'
                      }`}
                    >
                      {alreadyHired
                        ? 'EN TU PLANTILLA'
                        : categoryLocked
                          ? 'LLAMAR AL DESPACHO (CATEGORÍA ÉLITE)'
                          : 'INVITAR AL DESPACHO'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {marketTab === 'staff' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `TODOS (${marketStaffPool.length})` },
                { id: 'race_engineer', label: 'ING. DE CARRERA' },
                { id: 'tech_engineer', label: 'ING. TÉCNICO' },
                { id: 'strategist', label: 'ESTRATEGA' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStaffFilter(f.id)}
                className={`px-4 py-2 font-label-caps text-[10px] border cursor-pointer ${
                  staffFilter === f.id
                    ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                    : 'border-outline-variant/30 text-on-surface-variant hover:text-primary'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visibleStaff.length === 0 ? (
            <div className="glass-panel p-6 border border-outline-variant/35 text-center space-y-2">
              <p className="font-headline-md text-base text-primary">
                Sin especialistas de este rol en el mercado actual
              </p>
              <p className="text-xs text-on-surface-variant">
                El mercado de trabajadores se renueva después de cada fin de semana de carrera.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {visibleStaff.map((st) => {
              const hiredThis = story.staff[st.role]?.id === st.id;
              return (
                <div
                  key={st.id}
                  className="glass-panel p-4 sm:p-5 border border-outline-variant/35 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <PersonPortrait
                        seedKey={st.name}
                        role="staff"
                        teamColor="#38bdf8"
                        size={48}
                        className="w-12 h-12 border border-white/15 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="font-label-caps text-[9px] sm:text-[10px] text-primary-fixed-dim block truncate">
                          {st.roleLabel}
                        </span>
                        <div className="flex justify-between items-baseline gap-2">
                          <h3 className="font-headline-md text-base sm:text-lg text-primary truncate">
                            {st.name}
                          </h3>
                          <span className="font-data-mono text-xs sm:text-sm text-secondary shrink-0">
                            {st.rating} OVR
                          </span>
                        </div>
                      </div>
                    </div>
                    <StarRating stars={st.stars} />
                    <p className="text-xs text-on-surface-variant leading-relaxed">{st.specialty}</p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-outline-variant/20">
                    <div className="flex justify-between font-data-mono text-xs">
                      <span>Fichaje: €{st.signingFeeM}M</span>
                      <span>Base: €{st.salaryPerRaceM}M/c</span>
                    </div>
                    <button
                      type="button"
                      disabled={hiredThis}
                      onClick={() => setNegotiatingTarget({ kind: 'staff', staff: st })}
                      className={`w-full py-2.5 font-label-caps text-[10px] ${
                        hiredThis
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 cursor-default'
                          : 'bg-primary-fixed-dim text-on-primary hover:brightness-110 cursor-pointer'
                      }`}
                    >
                      {hiredThis ? 'CONTRATADO' : 'NEGOCIAR EN DESPACHO'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {negotiatingTarget && (
        <OfficeNegotiationModal
          target={negotiatingTarget}
          onClose={() => setNegotiatingTarget(null)}
          onAcceptDriver={(drv, sal, imp, dur, bonus) => {
            const ok = hireDriver(drv, sal, imp, dur, bonus);
            if (ok) setNegotiatingTarget(null);
          }}
          onAcceptStaff={(st, sal, imp, dur, bonus) => {
            const ok = hireStaff(st, sal, imp, dur, bonus);
            if (ok) setNegotiatingTarget(null);
          }}
        />
      )}
    </div>
  );
}

type OfferClauseFeedback = {
  label: string;
  ok: boolean;
  note: string;
};

type SubmittedOfferResult = {
  offerNumber: number;
  accepted: boolean;
  patienceDrop: number;
  clauses: OfferClauseFeedback[];
};

function OfficeNegotiationModal({
  target,
  onClose,
  onAcceptDriver,
  onAcceptStaff,
  onFailRenew,
}: {
  target:
    | { kind: 'driver'; driver: MarketDriver }
    | { kind: 'staff'; staff: MarketStaff }
    | { kind: 'renew'; driver: HiredDriver };
  onClose: () => void;
  onAcceptDriver: (
    drv: MarketDriver,
    salaryM: number,
    imp: DriverImportance,
    durationRaces: number,
    bonusM: number
  ) => void;
  onAcceptStaff: (
    st: MarketStaff,
    salaryM: number,
    imp: StaffImportance,
    durationRaces: number,
    bonusM: number
  ) => void;
  onFailRenew?: (driverId: string, patiencePenalty: number) => void;
}) {
  const { story, showToast } = useGame();
  const isDriverLike = target.kind === 'driver' || target.kind === 'renew';
  const isRenew = target.kind === 'renew';
  const baseSalary = isDriverLike ? target.driver.salaryPerRaceM : target.staff.salaryPerRaceM;
  const candidateName = isDriverLike ? target.driver.name : target.staff.name;
  const candidateStars = isDriverLike ? target.driver.stars : target.staff.stars;

  const initialPatience = (() => {
    if (target.kind === 'renew') return Math.max(30, Math.min(100, target.driver.patience));
    if (story?.difficulty === 'estresante') return 85;
    if (story?.difficulty === 'desafiante') return 90;
    return 100;
  })();

  const [officePatience, setOfficePatience] = useState<number>(initialPatience);
  const [attempt, setAttempt] = useState(1);
  const [failed, setFailed] = useState(false);
  const [lastOfferResult, setLastOfferResult] = useState<SubmittedOfferResult | null>(null);

  const [salaryOffer, setSalaryOffer] = useState(() =>
    isRenew ? target.driver.salaryPerRaceM : Number((baseSalary * 0.92).toFixed(2))
  );
  const [driverImp, setDriverImp] = useState<DriverImportance>(
    isRenew ? target.driver.importance : 'PRIMER PILOTO'
  );
  const [staffImp, setStaffImp] = useState<StaffImportance>('JEFE DE ÁREA');
  const [seasonBonusM, setSeasonBonusM] = useState(() =>
    isRenew ? target.driver.seasonGoalBonusM : isDriverLike ? 1.0 : 0.4
  );
  const [durationRaces, setDurationRaces] = useState(isRenew ? 6 : 10);

  const categoryImpossible =
    target.kind === 'driver' && target.driver.tier === 'elite' && (story?.seriesTierIndex ?? 0) === 0;

  const [officeDialogue, setOfficeDialogue] = useState<string>(() => {
    if (categoryImpossible) {
      return '“Estoy en la máxima categoría. No voy a descender al nivel inicial salvo que asciendas primero.”';
    }
    if (isRenew && target.kind === 'renew' && target.driver.patience < 45) {
      return '“No estoy nada contento últimamente, así que ve al grano con tu oferta si quieres que renueve.”';
    }
    if (isRenew) {
      return '“Hablemos de ampliar mi contrato. Hazme una propuesta firme y valoraré si seguimos juntos.”';
    }
    return '“Tomemos asiento en el despacho. Preséntame tu propuesta de salario, rol, prima por objetivos y duración.”';
  });

  if (!story) return null;

  const evaluateSubmittedOffer = (): {
    accepted: boolean;
    score: number;
    targetBar: number;
    clauses: OfferClauseFeedback[];
  } => {
    const proHardPenalty =
      isDriverLike &&
      target.driver.tier === 'pro' &&
      story.seriesTierIndex === 0 &&
      story.reputacion < 52
        ? -18
        : 0;

    const diffTargetOffset =
      story.difficulty === 'simple' ? -10 : story.difficulty === 'desafiante' ? 6 : 12;

    const tierBaseTarget = isDriverLike
      ? target.driver.tier === 'elite'
        ? 92
        : target.driver.tier === 'pro'
          ? 76
          : target.driver.tier === 'novato'
            ? 62
            : 50
      : Math.round(46 + target.staff.stars * 8);

    // En renovación, la baja paciencia previa encarece las exigencias del piloto
    const renewPatienceOffset =
      target.kind === 'renew' && target.driver.patience < 50 ? 7 : 0;

    const targetBar = Math.min(
      98,
      Math.max(42, tierBaseTarget + diffTargetOffset + renewPatienceOffset)
    );

    const salaryRatio = salaryOffer / Math.max(0.08, baseSalary);
    const salaryPts = (salaryRatio - 0.75) * 44;
    const impPts = isDriverLike
      ? driverImp === 'PRIMER PILOTO'
        ? 14
        : driverImp === 'SEGUNDO PILOTO'
          ? 5
          : -10
      : staffImp === 'JEFE DE ÁREA'
        ? 12
        : 4;
    const bonusPts = Math.min(18, seasonBonusM * 5.2);
    const durPts = durationRaces >= 6 && durationRaces <= 16 ? 8 : durationRaces > 18 ? 3 : 2;
    const repPts = (story.reputacion - 45) * 0.25;
    const categoryBlock = categoryImpossible ? -65 : proHardPenalty;

    const score = Math.max(
      4,
      Math.min(100, Math.round(27 + salaryPts + impPts + bonusPts + durPts + repPts + categoryBlock))
    );

    const expectedSalaryMin =
      story.difficulty === 'estresante' ? 1.18 : story.difficulty === 'desafiante' ? 1.08 : 0.94;
    const salaryOk = salaryRatio >= expectedSalaryMin;
    const bonusThreshold = isDriverLike ? (target.driver.tier === 'pro' || target.driver.tier === 'elite' ? 1.8 : 1.0) : 0.6;
    const bonusOk = seasonBonusM >= bonusThreshold;
    const roleOk = isDriverLike
      ? target.driver.tier === 'formativo'
        ? driverImp !== 'RESERVA / DESARROLLO'
        : target.driver.tier === 'novato'
          ? driverImp !== 'RESERVA / DESARROLLO'
          : driverImp === 'PRIMER PILOTO'
      : staffImp === 'JEFE DE ÁREA' || target.staff.stars < 3.5;
    const durOk = durationRaces >= 6 && durationRaces <= 16;

    const clauses: OfferClauseFeedback[] = [
      {
        label: 'Salario',
        ok: salaryOk,
        note: salaryOk
          ? 'Acorde a su nivel en pista.'
          : salaryRatio < 0.85
            ? 'Muy por debajo de su caché (oferta insultante).'
            : 'Insuficiente: pide subir el fijo por carrera.',
      },
      {
        label: 'Bono Objetivo',
        ok: bonusOk,
        note: bonusOk
          ? 'Prima competitiva por rendimiento.'
          : 'Exige una prima de fin de temporada más ambiciosa.',
      },
      {
        label: 'Importancia',
        ok: roleOk,
        note: roleOk
          ? 'Rol deportivo aceptado.'
          : isDriverLike
            ? 'Quiere mayor estatus dentro del equipo.'
            : 'Un perfil de su prestigio aspira a Jefe de Área.',
      },
      {
        label: 'Duración',
        ok: durOk,
        note: durOk
          ? 'Duración equilibrada.'
          : durationRaces < 6
            ? 'Contrato demasiado corto: busca estabilidad.'
            : 'Demasiado largo sin garantías extras.',
      },
    ];

    return {
      accepted: score >= targetBar,
      score,
      targetBar,
      clauses,
    };
  };

  const handleSubmit = () => {
    if (categoryImpossible) {
      setFailed(true);
      setOfficePatience(0);
      setOfficeDialogue(
        '“Lo siento, tu categoría actual está muy por debajo de mi nivel. Imposible firmar.”'
      );
      showToast(`${candidateName} rechaza bajar a tu categoría actual.`);
      return;
    }

    const res = evaluateSubmittedOffer();

    if (res.accepted) {
      if (target.kind === 'driver') {
        onAcceptDriver(
          target.driver,
          Number(salaryOffer.toFixed(2)),
          driverImp,
          durationRaces,
          Number(seasonBonusM.toFixed(2))
        );
      } else if (target.kind === 'renew') {
        onAcceptDriver(
          target.driver,
          Number(salaryOffer.toFixed(2)),
          driverImp,
          durationRaces,
          Number(seasonBonusM.toFixed(2))
        );
      } else {
        onAcceptStaff(
          target.staff,
          Number(salaryOffer.toFixed(2)),
          staffImp,
          durationRaces,
          Number(seasonBonusM.toFixed(2))
        );
      }
      return;
    }

    // Solo al lanzar la oferta calculamos la pérdida de paciencia y damos feedback
    const gap = Math.max(1, res.targetBar - res.score);
    const diffScale =
      story.difficulty === 'simple' ? 0.78 : story.difficulty === 'desafiante' ? 1.08 : 1.18;
    const rawDrop = gap <= 8 ? 24 : gap <= 20 ? 36 : 52;
    const patienceDrop = Math.round(rawDrop * diffScale);
    const nextPatience = Math.max(0, officePatience - patienceDrop);

    setOfficePatience(nextPatience);
    setLastOfferResult({
      offerNumber: attempt,
      accepted: false,
      patienceDrop,
      clauses: res.clauses,
    });

    if (nextPatience <= 0) {
      setFailed(true);
      if (target.kind === 'renew' && onFailRenew) {
        onFailRenew(target.driver.id, 18);
      }
      setOfficeDialogue(
        '“Se acabó mi paciencia. Esta propuesta no respeta lo que valgo, doy la reunión por terminada.”'
      );
      showToast(`Paciencia agotada: ${candidateName} abandona el despacho.`);
    } else {
      setAttempt((a) => a + 1);
      setOfficeDialogue(
        gap <= 10
          ? '“Estamos cerca del acuerdo, pero necesito que revises los puntos marcados antes de perder la paciencia.”'
          : '“Esa oferta está lejos de lo que busco. Mejora seriamente las condiciones si quieres seguir negociando.”'
      );
      showToast(
        `${candidateName} rechaza la oferta (-${patienceDrop}% paciencia · queda ${nextPatience}%).`
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-panel border border-primary-fixed-dim/55 max-w-2xl w-full overflow-hidden shadow-2xl my-auto">
        {/* Escena visual de Despacho Ejecutivo */}
        <div className="bg-gradient-to-r from-[#121622] via-[#1c2333] to-[#121622] border-b border-outline-variant/40 p-5 sm:p-6">
          <div className="flex justify-between items-start gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <PersonPortrait
                seedKey={candidateName}
                role={isDriverLike ? 'driver' : 'staff'}
                teamColor={story.livery.primaryColor}
                size={56}
                className="w-13 h-13 sm:w-14 sm:h-14 border border-primary-fixed-dim/50 shrink-0"
              />
              <div className="min-w-0">
                <span className="font-label-caps text-[9px] sm:text-[10px] text-primary-fixed-dim block truncate">
                  {isRenew ? 'RENOVACIÓN' : 'DESPACHO'} · OFERTA #{attempt}
                </span>
                <h3 className="font-headline-md text-lg sm:text-2xl text-white truncate">
                  {candidateName}
                </h3>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-0.5">
                  <StarRating stars={candidateStars} />
                  <span className="font-data-mono text-[11px] sm:text-xs text-on-surface-variant">
                    {isDriverLike
                      ? `${target.driver.tier.toUpperCase()} · NVL ${target.driver.level}/${target.driver.potential}`
                      : `${target.staff.roleLabel} · ${target.staff.rating} OVR`}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg block">close</span>
            </button>
          </div>

          <div className="mt-4 bg-[#090c14] border border-outline-variant/35 p-3.5 text-sm text-primary italic">
            {officeDialogue}
          </div>
        </div>

        {/* Barra de Paciencia del Candidato (sin revelar si le gusta la oferta en curso) */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="bg-[#090d18] border border-outline-variant/35 p-4 space-y-2">
            <div className="flex justify-between font-label-caps text-[10px]">
              <span className="text-on-surface-variant">PACIENCIA DEL CANDIDATO EN MESA</span>
              <span
                className={`font-data-mono tabular-nums ${
                  officePatience <= 30
                    ? 'text-red-400'
                    : officePatience <= 60
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                }`}
              >
                {officePatience}% RESTANTE
              </span>
            </div>
            <div className="h-3 bg-white/10">
              <div
                className={`h-full transition-all duration-300 ${
                  officePatience <= 30
                    ? 'bg-red-500'
                    : officePatience <= 60
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${officePatience}%` }}
              />
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Solo conocerás su respuesta cuando presentes formalmente la oferta. Cada rechazo consume
              su paciencia.
            </p>
          </div>

          {/* Respuesta específica SOLO tras haber lanzado una oferta */}
          {lastOfferResult && (
            <div className="bg-[#0b101c] border border-amber-400/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label-caps text-[10px] text-amber-300">
                  RESPUESTA A TU OFERTA #{lastOfferResult.offerNumber}
                </span>
                <span className="font-data-mono text-xs text-red-400">
                  -{lastOfferResult.patienceDrop}% PACIENCIA
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {lastOfferResult.clauses.map((c) => (
                  <div
                    key={c.label}
                    className={`p-2.5 border text-xs ${
                      c.ok
                        ? 'border-emerald-500/35 bg-emerald-500/5'
                        : 'border-red-500/40 bg-red-500/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-label-caps text-[10px]">
                      <span className="text-white">{c.label}</span>
                      <span className={c.ok ? 'text-emerald-400' : 'text-red-400'}>
                        {c.ok ? 'BIEN' : 'MEJORAR'}
                      </span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">{c.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!failed ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-label-caps text-[10px] text-on-surface-variant">
                      SALARIO POR CARRERA
                    </span>
                    <span className="font-data-mono text-primary-fixed-dim tabular-nums">
                      €{salaryOffer.toFixed(2)}M
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Number((baseSalary * 0.65).toFixed(2))}
                    max={Number((baseSalary * 2.1).toFixed(2))}
                    step={0.04}
                    value={salaryOffer}
                    onChange={(e) => setSalaryOffer(Number(e.target.value))}
                    className="w-full telemetry-range"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-label-caps text-[10px] text-on-surface-variant">
                      BONO OBJETIVO FIN DE TEMPORADA
                    </span>
                    <span className="font-data-mono text-emerald-400 tabular-nums">
                      €{seasonBonusM.toFixed(2)}M
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6.0}
                    step={0.2}
                    value={seasonBonusM}
                    onChange={(e) => setSeasonBonusM(Number(e.target.value))}
                    className="w-full telemetry-range"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-label-caps text-[10px] text-on-surface-variant">
                    {isRenew ? 'AMPLIACIÓN DE CONTRATO' : 'DURACIÓN DEL CONTRATO'}
                  </span>
                  <span className="font-data-mono text-white tabular-nums">
                    {isRenew ? `+${durationRaces} carreras` : `${durationRaces} carreras`}
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  step={2}
                  value={durationRaces}
                  onChange={(e) => setDurationRaces(Number(e.target.value))}
                  className="w-full telemetry-range"
                />
              </div>

              <div>
                <span className="font-label-caps text-[10px] text-on-surface-variant block mb-2">
                  IMPORTANCIA EN EL EQUIPO
                </span>
                {isDriverLike ? (
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      ['PRIMER PILOTO', 'SEGUNDO PILOTO', 'RESERVA / DESARROLLO'] as DriverImportance[]
                    ).map((imp) => (
                      <button
                        key={imp}
                        type="button"
                        onClick={() => setDriverImp(imp)}
                        className={`py-2 px-1 font-label-caps text-[9px] border cursor-pointer ${
                          driverImp === imp
                            ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                            : 'border-outline-variant/30 text-on-surface-variant'
                        }`}
                      >
                        {imp}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {(['JEFE DE ÁREA', 'ESPECIALISTA TITULAR'] as StaffImportance[]).map((imp) => (
                      <button
                        key={imp}
                        type="button"
                        onClick={() => setStaffImp(imp)}
                        className={`py-2 px-2 font-label-caps text-[9px] border cursor-pointer ${
                          staffImp === imp
                            ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                            : 'border-outline-variant/30 text-on-surface-variant'
                        }`}
                      >
                        {imp}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                className="w-full py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
              >
                {isRenew ? 'PRESENTAR OFERTA DE RENOVACIÓN (€1.1M)' : 'PRESENTAR CONTRATO EN DESPACHO'}
              </button>
            </div>
          ) : (
            <div className="text-center space-y-3 py-2">
              <p className="font-headline-md text-lg text-secondary">NEGOCIACIÓN CERRADA</p>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 border border-outline-variant/40 font-label-caps text-xs cursor-pointer"
              >
                SALIR DEL DESPACHO
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
