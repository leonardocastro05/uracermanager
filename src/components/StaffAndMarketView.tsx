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
              fill={isFull ? '#facc15' : '#e2e8f0'}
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
      <span className="text-xs font-extrabold text-amber-700 ml-1.5 tabular-nums">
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
    <div className="space-y-6 font-store text-slate-900">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white/82 backdrop-blur-md border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] p-4 sm:p-5">
        <div>
          <span className="text-xs font-bold text-indigo-700">
            Plantilla oficial · Pilotos y especialistas
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
            Plantilla de {story.teamName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`text-xs font-extrabold px-3 py-1.5 border ${
              rosterDone
                ? 'border-emerald-300 text-emerald-800 bg-emerald-50/90'
                : 'border-rose-300 text-rose-800 bg-rose-50/90'
            }`}
          >
            {rosterDone
              ? 'Plantilla completa · Calendario activo'
              : `Faltan ${Math.max(0, requiredDrivers - story.drivers.length)} piloto(s) y ${
                  Object.values(story.staff).filter((s) => s === null).length
                } técnico(s)`}
          </span>
          <button
            type="button"
            onClick={onGoMarket}
            className="px-4 py-2 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer shadow-sm transition-colors"
          >
            Abrir mercado
          </button>
        </div>
      </div>

      {/* Pilotos Titulares (2 o 3 según disciplina) */}
      <section className="space-y-3.5">
        <h3 className="text-xs font-extrabold text-slate-800 bg-white/75 inline-block px-3 py-1 border border-white/90">
          Pilotos titulares ({story.drivers.length}/{requiredDrivers})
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
                  className="bg-white/75 backdrop-blur-md p-6 border border-dashed border-slate-300 flex flex-col items-center justify-center text-center min-h-[240px] gap-3 shadow-sm"
                >
                  <span className="material-symbols-outlined text-4xl text-slate-400">
                    person_add
                  </span>
                  <p className="text-lg font-extrabold text-slate-700">Asiento #{idx + 1} vacante</p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={onGoMarket}
                      className="px-5 py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer"
                    >
                      Negociar en el mercado
                    </button>
                    {story.budgetM < 0.75 && (
                      <button
                        type="button"
                        onClick={hireAcademyEmergencyDriver}
                        className="px-4 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs cursor-pointer"
                      >
                        Subir piloto cantera (€0.00M)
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
                className="bg-white/88 backdrop-blur-md p-5 sm:p-6 border border-white/95 shadow-[0_12px_30px_rgba(14,116,144,0.12)] space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PersonPortrait
                      seedKey={driver.name}
                      role="driver"
                      teamColor={story.livery.primaryColor}
                      size={56}
                      className="w-12 h-12 sm:w-14 sm:h-14 border border-slate-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-sky-700 block truncate">
                        {driver.importance} · {driver.tier.toUpperCase()} · {driver.nationality}
                      </span>
                      <h4 className="text-lg sm:text-2xl font-extrabold text-slate-900 mt-0.5 truncate">
                        {driver.name}
                      </h4>
                      <StarRating stars={driver.stars} />
                    </div>
                  </div>
                  <div className="text-right text-xs space-y-0.5 ml-auto tabular-nums">
                    <p className="font-extrabold text-slate-900">
                      €{driver.salaryPerRaceM.toFixed(2)}M / carrera
                    </p>
                    <p
                      className={
                        driver.racesRemaining <= 2
                          ? 'text-rose-600 font-extrabold'
                          : 'text-slate-600 font-semibold'
                      }
                    >
                      {driver.racesRemaining} carreras restantes
                    </p>
                    <p className="text-amber-700 font-bold">
                      Bono objetivo: €{(driver.seasonGoalBonusM ?? 0).toFixed(2)}M
                    </p>
                  </div>
                </div>

                {/* Nivel Actual vs Potencial */}
                <div className="grid grid-cols-2 gap-3 bg-slate-50/90 border border-slate-200 p-3">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 block">
                      Nivel actual (OVR)
                    </span>
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                      {driver.level}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-violet-700 block">
                      Potencial máximo
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-extrabold text-violet-700 tabular-nums">
                        {driver.potential}
                      </span>
                      <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                        {driver.potential >= 99 ? 'Máx' : `+XP ${driver.practiceXpPct ?? 0}%`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Estadísticas */}
                <div className="grid grid-cols-4 gap-2 text-xs text-center tabular-nums">
                  <div className="p-2.5 bg-slate-50/90 border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10px]">Ataque</span>
                    <span className="text-base font-extrabold text-slate-900">{driver.attack}</span>
                  </div>
                  <div className="p-2.5 bg-slate-50/90 border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10px]">Defensa</span>
                    <span className="text-base font-extrabold text-slate-900">
                      {driver.defense}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50/90 border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10px]">Prensa</span>
                    <span className="text-base font-extrabold text-slate-900">{driver.press}</span>
                  </div>
                  <div className="p-2.5 bg-sky-50/90 border border-sky-200">
                    <span className="text-sky-700 font-bold block text-[10px]">Ritmo</span>
                    <span className="text-base font-extrabold text-sky-800">{driver.pace}</span>
                  </div>
                </div>

                {/* Paciencia: renovación + impacto en pista */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-600">Paciencia (renovación y rendimiento)</span>
                    <span
                      className={`tabular-nums font-extrabold ${
                        driver.patience < 40 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {driver.patience}%
                    </span>
                  </div>
                  <div className="h-2 bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full ${
                        driver.patience < 40 ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${driver.patience}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600">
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
                      className="flex-1 min-w-[170px] py-2.5 px-3 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      Renovar (€{renewalFeeM.toFixed(2)}M
                      {renewalOnCredit && renewalAllowed ? ' · Crédito' : ''})
                    </button>
                    {confirmReleaseId === driver.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            releaseDriver(driver.id);
                            setConfirmReleaseId(null);
                          }}
                          className="px-3 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer"
                        >
                          Confirmar {payoutM > 0 ? `(+€${payoutM.toFixed(2)}M)` : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReleaseId(null)}
                          className="px-2.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReleaseId(driver.id)}
                        className="px-3.5 py-2.5 bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 font-extrabold text-xs cursor-pointer transition-colors"
                      >
                        Rescindir {payoutM > 0 ? `(+€${payoutM.toFixed(2)}M)` : ''}
                      </button>
                    )}
                  </div>
                  {renewalOnCredit && (
                    <p className="text-xs font-semibold text-amber-800">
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
      <section className="space-y-3.5">
        <h3 className="text-xs font-extrabold text-slate-800 bg-white/75 inline-block px-3 py-1 border border-white/90">
          Especialistas del muro ({Object.values(story.staff).filter(Boolean).length}/3)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {staffSlots.map((slot) => {
            const person = story.staff[slot.role];
            return (
              <div
                key={slot.role}
                className="bg-white/88 backdrop-blur-md p-5 border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-sky-700">
                    <span className="material-symbols-outlined text-xl">{slot.icon}</span>
                    <span className="text-xs font-extrabold">{slot.title}</span>
                  </div>
                  {person ? (
                    <>
                      <div className="flex items-center gap-3">
                        <PersonPortrait
                          seedKey={person.name}
                          role="staff"
                          teamColor={story.livery.primaryColor}
                          size={48}
                          className="w-12 h-12 border border-slate-300 shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                            {person.name}
                          </h4>
                          <span className="text-[11px] font-semibold text-slate-600 block truncate tabular-nums">
                            {person.importance ?? 'Especialista titular'} · {person.rating} OVR
                          </span>
                        </div>
                      </div>
                      <StarRating stars={person.stars} />
                      <div className="p-3 bg-sky-50/90 border border-sky-200 text-xs font-medium text-sky-950">
                        {slot.effectDetail(person)}
                      </div>
                      <p className="text-xs font-semibold text-slate-600 tabular-nums">
                        €{person.salaryPerRaceM.toFixed(2)}M/c · {person.racesRemaining ?? 10} carr.
                      </p>
                    </>
                  ) : (
                    <>
                      <h4 className="text-lg font-extrabold text-slate-500">Puesto vacante</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{slot.desc}</p>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onGoMarket}
                  className="w-full py-2.5 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer transition-colors"
                >
                  {person ? 'Negociar reemplazo' : 'Negociar en mercado'}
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
    <div className="space-y-5 font-store text-slate-900">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white/82 backdrop-blur-md border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] p-4 sm:p-5">
        <div>
          <span className="text-xs font-bold text-rose-700">
            Mercado de fichajes · {currentLeagueName} · Dificultad {story.difficulty}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
            Mercado y Despacho
          </h2>
          <p className="text-xs sm:text-sm text-slate-700 mt-1 max-w-2xl">
            El mercado rota después de cada fin de semana de carrera: algunos GPs traen perfiles
            modestos y tras 1–2 citas pueden aparecer mejores fichajes.
          </p>
        </div>

        <div className="flex bg-white/90 p-1 border border-slate-200 shrink-0 shadow-sm">
          <button
            type="button"
            onClick={() => setMarketTab('drivers')}
            className={`px-4 py-2 min-h-[38px] font-extrabold text-xs cursor-pointer transition-colors ${
              marketTab === 'drivers'
                ? 'bg-sky-600 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Pilotos ({marketDriversPool.length})
          </button>
          <button
            type="button"
            onClick={() => setMarketTab('staff')}
            className={`px-4 py-2 min-h-[38px] font-extrabold text-xs cursor-pointer transition-colors ${
              marketTab === 'staff'
                ? 'bg-sky-600 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Trabajadores ({marketStaffPool.length})
          </button>
        </div>
      </div>

      {marketTab === 'drivers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `Todos (${marketDriversPool.length})` },
                { id: 'formativo', label: 'Formativo' },
                { id: 'novato', label: 'Novato' },
                { id: 'pro', label: 'Pro' },
                { id: 'elite', label: 'Élite' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDriverTier(t.id)}
                className={`px-4 py-2 min-h-[36px] text-xs font-extrabold border cursor-pointer transition-colors ${
                  driverTier === t.id
                    ? 'bg-amber-400 border-amber-400 text-slate-950 shadow-sm'
                    : 'bg-white/80 border-white/95 text-slate-700 hover:bg-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {visibleDrivers.length === 0 ? (
            <div className="bg-white/82 backdrop-blur-md p-6 border border-white/95 text-center space-y-2 shadow-sm">
              <p className="font-extrabold text-base text-slate-900">
                Sin pilotos de esta categoría disponibles este fin de semana
              </p>
              <p className="text-xs text-slate-600">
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
                  className="bg-white/88 backdrop-blur-md p-4 sm:p-5 border border-white/95 shadow-[0_8px_24px_rgba(14,116,144,0.1)] flex flex-col justify-between gap-4"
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
                                ? '#0284c7'
                                : '#64748b'
                          }
                          size={48}
                          className="w-12 h-12 border border-slate-300 shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-sky-700 block truncate">
                            {drv.tier.toUpperCase()} · {drv.nationality} · {drv.age} años
                          </span>
                          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5 truncate">
                            {drv.name}
                          </h3>
                        </div>
                      </div>
                      <div className="text-right text-xs font-bold shrink-0 tabular-nums">
                        <span className="text-slate-900 block">Nvl {drv.level}</span>
                        <span className="text-violet-700 text-[11px]">Pot {drv.potential}</span>
                      </div>
                    </div>

                    <StarRating stars={drv.stars} />
                    <p className="text-xs text-slate-600">{drv.specialty}</p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-200">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span className="text-slate-600">
                        Cláusula: <strong className="text-slate-900">€{drv.marketPriceM}M</strong>
                      </span>
                      <span className="text-slate-600">
                        Base:{' '}
                        <strong className="text-emerald-700">€{drv.salaryPerRaceM}M/c</strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={alreadyHired}
                      onClick={() => setNegotiatingTarget({ kind: 'driver', driver: drv })}
                      className={`w-full py-2.5 min-h-[40px] font-extrabold text-xs transition-colors ${
                        alreadyHired
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-default'
                          : categoryLocked
                            ? 'bg-amber-100 border border-amber-300 text-amber-900 hover:bg-amber-200 cursor-pointer'
                            : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                      }`}
                    >
                      {alreadyHired
                        ? 'En tu plantilla'
                        : categoryLocked
                          ? 'Llamar al despacho (Élite)'
                          : 'Invitar al despacho'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {marketTab === 'staff' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `Todos (${marketStaffPool.length})` },
                { id: 'race_engineer', label: 'Ing. de carrera' },
                { id: 'tech_engineer', label: 'Ing. técnico' },
                { id: 'strategist', label: 'Estratega' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStaffFilter(f.id)}
                className={`px-4 py-2 min-h-[36px] text-xs font-extrabold border cursor-pointer transition-colors ${
                  staffFilter === f.id
                    ? 'bg-amber-400 border-amber-400 text-slate-950 shadow-sm'
                    : 'bg-white/80 border-white/95 text-slate-700 hover:bg-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visibleStaff.length === 0 ? (
            <div className="bg-white/82 backdrop-blur-md p-6 border border-white/95 text-center space-y-2 shadow-sm">
              <p className="font-extrabold text-base text-slate-900">
                Sin especialistas de este rol en el mercado actual
              </p>
              <p className="text-xs text-slate-600">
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
                  className="bg-white/88 backdrop-blur-md p-4 sm:p-5 border border-white/95 shadow-[0_8px_24px_rgba(14,116,144,0.1)] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <PersonPortrait
                        seedKey={st.name}
                        role="staff"
                        teamColor="#0284c7"
                        size={48}
                        className="w-12 h-12 border border-slate-300 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-bold text-sky-700 block truncate">
                          {st.roleLabel}
                        </span>
                        <div className="flex justify-between items-baseline gap-2">
                          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                            {st.name}
                          </h3>
                          <span className="text-xs font-extrabold text-indigo-700 shrink-0 tabular-nums">
                            {st.rating} OVR
                          </span>
                        </div>
                      </div>
                    </div>
                    <StarRating stars={st.stars} />
                    <p className="text-xs text-slate-600 leading-relaxed">{st.specialty}</p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-200">
                    <div className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums">
                      <span>Fichaje: €{st.signingFeeM}M</span>
                      <span className="text-emerald-700">Base: €{st.salaryPerRaceM}M/c</span>
                    </div>
                    <button
                      type="button"
                      disabled={hiredThis}
                      onClick={() => setNegotiatingTarget({ kind: 'staff', staff: st })}
                      className={`w-full py-2.5 min-h-[40px] font-extrabold text-xs transition-colors ${
                        hiredThis
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-default'
                          : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                      }`}
                    >
                      {hiredThis ? 'Contratado' : 'Negociar en despacho'}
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
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto font-store text-slate-900">
      <div className="bg-white/95 backdrop-blur-md border border-white max-w-2xl w-full overflow-hidden shadow-2xl my-auto">
        {/* Escena visual de Despacho Ejecutivo */}
        <div className="bg-gradient-to-r from-sky-50 via-white to-amber-50 border-b border-slate-200 p-5 sm:p-6">
          <div className="flex justify-between items-start gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <PersonPortrait
                seedKey={candidateName}
                role={isDriverLike ? 'driver' : 'staff'}
                teamColor={story.livery.primaryColor}
                size={56}
                className="w-13 h-13 sm:w-14 sm:h-14 border border-slate-300 shrink-0"
              />
              <div className="min-w-0">
                <span className="text-[11px] font-extrabold text-sky-700 block truncate">
                  {isRenew ? 'Renovación' : 'Despacho'} · Oferta #{attempt}
                </span>
                <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900 truncate">
                  {candidateName}
                </h3>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-0.5">
                  <StarRating stars={candidateStars} />
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {isDriverLike
                      ? `${target.driver.tier.toUpperCase()} · Nvl ${target.driver.level}/${target.driver.potential}`
                      : `${target.staff.roleLabel} · ${target.staff.rating} OVR`}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 bg-white border border-slate-300 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg block">close</span>
            </button>
          </div>

          <div className="mt-4 bg-white/90 border border-slate-200 p-3.5 text-sm text-slate-800 italic">
            {officeDialogue}
          </div>
        </div>

        {/* Barra de Paciencia del Candidato */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="bg-slate-50 border border-slate-200 p-4 space-y-2">
            <div className="flex justify-between text-xs font-extrabold">
              <span className="text-slate-600">Paciencia del candidato en mesa</span>
              <span
                className={`tabular-nums ${
                  officePatience <= 30
                    ? 'text-rose-600'
                    : officePatience <= 60
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {officePatience}% restante
              </span>
            </div>
            <div className="h-3 bg-slate-200 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  officePatience <= 30
                    ? 'bg-rose-500'
                    : officePatience <= 60
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${officePatience}%` }}
              />
            </div>
            <p className="text-xs text-slate-600">
              Solo conocerás su respuesta cuando presentes formalmente la oferta. Cada rechazo consume
              su paciencia.
            </p>
          </div>

          {/* Respuesta específica SOLO tras haber lanzado una oferta */}
          {lastOfferResult && (
            <div className="bg-amber-50 border border-amber-300 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-800">
                  Respuesta a tu oferta #{lastOfferResult.offerNumber}
                </span>
                <span className="text-xs font-extrabold text-rose-600 tabular-nums">
                  -{lastOfferResult.patienceDrop}% paciencia
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {lastOfferResult.clauses.map((c) => (
                  <div
                    key={c.label}
                    className={`p-2.5 border text-xs ${
                      c.ok
                        ? 'border-emerald-300 bg-emerald-50'
                        : 'border-rose-300 bg-rose-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-extrabold text-xs">
                      <span className="text-slate-900">{c.label}</span>
                      <span className={c.ok ? 'text-emerald-700' : 'text-rose-700'}>
                        {c.ok ? 'Bien' : 'Mejorar'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 mt-0.5">{c.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!failed ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1 font-bold">
                    <span className="text-slate-600">Salario por carrera</span>
                    <span className="text-sky-700 tabular-nums">€{salaryOffer.toFixed(2)}M</span>
                  </div>
                  <input
                    type="range"
                    min={Number((baseSalary * 0.65).toFixed(2))}
                    max={Number((baseSalary * 2.1).toFixed(2))}
                    step={0.04}
                    value={salaryOffer}
                    onChange={(e) => setSalaryOffer(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1 font-bold">
                    <span className="text-slate-600">Bono objetivo fin de temporada</span>
                    <span className="text-emerald-700 tabular-nums">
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
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1 font-bold">
                  <span className="text-slate-600">
                    {isRenew ? 'Ampliación de contrato' : 'Duración del contrato'}
                  </span>
                  <span className="text-slate-900 tabular-nums">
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
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <span className="text-xs font-bold text-slate-600 block mb-2">
                  Importancia en el equipo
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
                        className={`py-2 px-1 text-[10px] font-extrabold border cursor-pointer transition-colors ${
                          driverImp === imp
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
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
                        className={`py-2 px-2 text-[10px] font-extrabold border cursor-pointer transition-colors ${
                          staffImp === imp
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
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
                className="w-full py-3.5 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-md"
              >
                {isRenew && target.kind === 'renew'
                  ? `Presentar oferta de renovación (€${getDriverRenewalFeeM(target.driver).toFixed(2)}M)`
                  : 'Presentar contrato en despacho'}
              </button>
            </div>
          ) : (
            <div className="text-center space-y-3 py-2">
              <p className="text-lg font-extrabold text-rose-600">Negociación cerrada</p>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer"
              >
                Salir del despacho
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
