import React, { useState } from 'react';
import { DISCIPLINES_CONFIG, MARKET_DRIVERS, MARKET_STAFF } from '../data/gameData';
import { isRosterComplete, useGame } from '../context/GameContext';
import {
  DriverImportance,
  DriverTier,
  MarketDriver,
  MarketStaff,
  StaffImportance,
  StaffRole,
} from '../types';

function StarRating({ stars }: { stars: number }) {
  const items = [1, 2, 3, 4, 5];
  return (
    <div className="flex items-center gap-0.5" aria-label={`${stars} de 5 estrellas`}>
      {items.map((n) => {
        if (stars >= n) {
          return (
            <span
              key={n}
              className="material-symbols-outlined material-symbols-filled text-tertiary-fixed-dim text-base"
            >
              star
            </span>
          );
        }
        if (stars >= n - 0.5) {
          return (
            <span key={n} className="material-symbols-outlined text-tertiary-fixed-dim text-base">
              star_half
            </span>
          );
        }
        return (
          <span key={n} className="material-symbols-outlined text-on-surface-variant/40 text-base">
            star_outline
          </span>
        );
      })}
      <span className="font-data-mono text-xs text-tertiary-fixed-dim ml-1.5 tabular-nums">
        {stars.toFixed(1)}/5
      </span>
    </div>
  );
}

export function RosterView({ onGoMarket }: { onGoMarket: () => void }) {
  const { story, renewDriver, releaseDriver } = useGame();
  if (!story) return null;

  const rosterDone = isRosterComplete(story);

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
              : `FALTAN ${Math.max(0, 2 - story.drivers.length)} PILOTO(S) Y ${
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

      {/* 2 Pilotos Titulares */}
      <section className="space-y-4">
        <h3 className="font-label-caps text-secondary tracking-widest">
          PILOTOS TITULARES ({story.drivers.length}/2)
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[0, 1].map((idx) => {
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
                  <button
                    type="button"
                    onClick={onGoMarket}
                    className="px-5 py-2.5 bg-secondary-container text-on-secondary-container font-label-caps text-[10px] cursor-pointer"
                  >
                    NEGOCIAR EN EL MERCADO
                  </button>
                </div>
              );
            }

            return (
              <div
                key={driver.id}
                className="glass-panel p-6 border border-primary-fixed-dim/35 space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      {driver.importance} · {driver.tier.toUpperCase()} · {driver.nationality}
                    </span>
                    <h4 className="font-headline-md text-2xl text-primary mt-0.5">{driver.name}</h4>
                    <StarRating stars={driver.stars} />
                  </div>
                  <div className="text-right font-data-mono text-xs space-y-0.5">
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
                    <span className="font-data-mono text-xl font-bold text-primary-fixed-dim tabular-nums">
                      {driver.potential}
                    </span>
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

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => renewDriver(driver.id, 6)}
                    className="flex-1 py-2 border border-primary-fixed-dim/40 text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/15 cursor-pointer"
                  >
                    RENOVAR +6 CARRERAS (€1.1M)
                  </button>
                  <button
                    type="button"
                    onClick={() => releaseDriver(driver.id)}
                    className="px-4 py-2 border border-secondary/40 text-secondary font-label-caps text-[10px] hover:bg-secondary/15 cursor-pointer"
                  >
                    RESCINDIR
                  </button>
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
                      <div>
                        <h4 className="font-headline-md text-xl text-primary">{person.name}</h4>
                        <span className="font-data-mono text-[10px] text-on-surface-variant">
                          {person.importance ?? 'ESPECIALISTA TITULAR'} · Valoración {person.rating}
                        </span>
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

  const visibleDrivers = MARKET_DRIVERS.filter((d) =>
    driverTier === 'all' ? true : d.tier === driverTier
  );
  const visibleStaff = MARKET_STAFF.filter((s) =>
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
            Al iniciar en la división más baja, los pilotos Élite rechazan bajar de categoría hasta
            que asciendas o ganes prestigio.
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
            PILOTOS ({MARKET_DRIVERS.length})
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
            TRABAJADORES ({MARKET_STAFF.length})
          </button>
        </div>
      </div>

      {marketTab === 'drivers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `TODOS (${MARKET_DRIVERS.length})` },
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

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleDrivers.map((drv) => {
              const alreadyHired = story.drivers.some((d) => d.id === drv.id);
              const categoryLocked = drv.tier === 'elite' && story.seriesTierIndex === 0;
              return (
                <div
                  key={drv.id}
                  className="glass-panel p-5 border border-outline-variant/35 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-label-caps text-[9px] text-primary-fixed-dim">
                          {drv.tier.toUpperCase()} · {drv.nationality} · {drv.age} AÑOS
                        </span>
                        <h3 className="font-headline-md text-lg text-primary mt-0.5">{drv.name}</h3>
                      </div>
                      <div className="text-right font-data-mono text-xs">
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
                { id: 'all', label: 'TODOS (15)' },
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {visibleStaff.map((st) => {
              const hiredThis = story.staff[st.role]?.id === st.id;
              return (
                <div
                  key={st.id}
                  className="glass-panel p-5 border border-outline-variant/35 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      {st.roleLabel}
                    </span>
                    <div className="flex justify-between items-baseline">
                      <h3 className="font-headline-md text-lg text-primary">{st.name}</h3>
                      <span className="font-data-mono text-sm text-secondary">{st.rating} OVR</span>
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

function OfficeNegotiationModal({
  target,
  onClose,
  onAcceptDriver,
  onAcceptStaff,
}: {
  target:
    | { kind: 'driver'; driver: MarketDriver }
    | { kind: 'staff'; staff: MarketStaff };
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
}) {
  const { story, showToast } = useGame();
  const isDriver = target.kind === 'driver';
  const baseSalary = isDriver ? target.driver.salaryPerRaceM : target.staff.salaryPerRaceM;
  const candidateName = isDriver ? target.driver.name : target.staff.name;
  const candidateStars = isDriver ? target.driver.stars : target.staff.stars;

  const maxAttempts = story?.difficulty === 'simple' ? 3 : 2;
  const [attempt, setAttempt] = useState(1);
  const [failed, setFailed] = useState(false);

  const [salaryOffer, setSalaryOffer] = useState(baseSalary);
  const [driverImp, setDriverImp] = useState<DriverImportance>('PRIMER PILOTO');
  const [staffImp, setStaffImp] = useState<StaffImportance>('JEFE DE ÁREA');
  const [seasonBonusM, setSeasonBonusM] = useState(isDriver ? 1.2 : 0.6);
  const [durationRaces, setDurationRaces] = useState(10);

  if (!story) return null;

  const categoryImpossible =
    isDriver && target.driver.tier === 'elite' && story.seriesTierIndex === 0;
  const proHardPenalty =
    isDriver && target.driver.tier === 'pro' && story.seriesTierIndex === 0 && story.reputacion < 52
      ? -18
      : 0;

  const diffTargetOffset =
    story.difficulty === 'simple' ? -12 : story.difficulty === 'desafiante' ? 2 : 13;
  const tierBaseTarget = isDriver
    ? target.driver.tier === 'elite'
      ? 96
      : target.driver.tier === 'pro'
        ? 76
        : target.driver.tier === 'novato'
          ? 60
          : 48
    : Math.round(45 + target.staff.stars * 8);

  const targetBar = Math.min(98, Math.max(40, tierBaseTarget + diffTargetOffset));

  // Cálculo transparente de conformidad actual
  const salaryRatio = salaryOffer / Math.max(0.08, baseSalary);
  const salaryPts = (salaryRatio - 0.75) * 42;
  const impPts = isDriver
    ? driverImp === 'PRIMER PILOTO'
      ? 14
      : driverImp === 'SEGUNDO PILOTO'
        ? 5
        : -8
    : staffImp === 'JEFE DE ÁREA'
      ? 12
      : 4;
  const bonusPts = Math.min(18, seasonBonusM * 5.2);
  const durPts = durationRaces >= 8 && durationRaces <= 16 ? 8 : durationRaces > 18 ? 3 : 2;
  const repPts = (story.reputacion - 45) * 0.25;
  const categoryBlock = categoryImpossible ? -65 : proHardPenalty;

  const currentScore = Math.max(
    4,
    Math.min(100, Math.round(28 + salaryPts + impPts + bonusPts + durPts + repPts + categoryBlock))
  );

  const [officeDialogue, setOfficeDialogue] = useState<string>(() =>
    categoryImpossible
      ? '“Estoy en la máxima categoría. No voy a descender al nivel inicial salvo que asciendas primero.”'
      : '“Tomemos asiento en el despacho. Preséntame tu propuesta de salario, rol, prima por objetivos y duración.”'
  );

  const handleSubmit = () => {
    if (categoryImpossible) {
      setFailed(true);
      setOfficeDialogue('“Lo siento, tu categoría actual está muy por debajo de mi nivel. Imposible firmar.”');
      showToast(`${candidateName} rechaza bajar a tu categoría actual.`);
      return;
    }

    if (currentScore >= targetBar) {
      if (isDriver) {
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

    if (attempt < maxAttempts) {
      setAttempt((a) => a + 1);
      setOfficeDialogue(
        '“Necesito mejores condiciones económicas o una prima por objetivo de fin de temporada más ambiciosa. Tienes otra oferta.”'
      );
      showToast(`${candidateName} exige mejorar la oferta (${attempt}/${maxAttempts}).`);
    } else {
      setFailed(true);
      setOfficeDialogue('“No hemos llegado a un acuerdo en el despacho. Me marcho.”');
      showToast(`Negociación fallida: ${candidateName} abandona el despacho.`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="glass-panel border border-primary-fixed-dim/55 max-w-2xl w-full overflow-hidden shadow-2xl">
        {/* Escena visual de Despacho Ejecutivo */}
        <div className="bg-gradient-to-r from-[#121622] via-[#1c2333] to-[#121622] border-b border-outline-variant/40 p-5 sm:p-6">
          <div className="flex justify-between items-start gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-[#0b0f18] border border-primary-fixed-dim/50 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-3xl text-primary-fixed-dim">
                  meeting_room
                </span>
              </div>
              <div>
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  DESPACHO DE DIRECCIÓN · RONDA {attempt} DE {maxAttempts}
                </span>
                <h3 className="font-headline-md text-2xl text-white">{candidateName}</h3>
                <div className="flex items-center gap-3 mt-0.5">
                  <StarRating stars={candidateStars} />
                  <span className="font-data-mono text-xs text-on-surface-variant">
                    {isDriver
                      ? `${target.driver.tier.toUpperCase()} · NVL ${target.driver.level} / POT ${target.driver.potential}`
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

        {/* Medidor de Acuerdo */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="bg-[#090d18] border border-outline-variant/35 p-4 space-y-2.5">
            <div className="flex justify-between font-label-caps text-[10px]">
              <span className="text-on-surface-variant">PROBABILIDAD DE FIRMA EN MESA</span>
              <span className="font-data-mono text-primary-fixed-dim tabular-nums">
                {currentScore}% / NECESARIO {targetBar}%
              </span>
            </div>
            <div className="relative h-4 bg-white/10">
              <div
                className={`h-full transition-all duration-300 ${
                  currentScore >= targetBar ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                style={{ width: `${currentScore}%` }}
              />
              <div
                className="absolute -top-2 -translate-x-1/2 flex flex-col items-center"
                style={{ left: `${targetBar}%` }}
              >
                <div className="w-0.5 h-7 bg-red-500" />
              </div>
            </div>
          </div>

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
                    DURACIÓN DEL CONTRATO
                  </span>
                  <span className="font-data-mono text-white tabular-nums">
                    {durationRaces} carreras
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
                {isDriver ? (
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
                PRESENTAR CONTRATO EN DESPACHO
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
