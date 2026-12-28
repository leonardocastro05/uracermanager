import React, { useMemo, useState } from 'react';
import { CIRCUITS_CALENDAR } from '../data/circuitsCalendar';
import { PRESET_LEAGUE_LOGOS } from '../data/onlineData';
import { CarLivery, CircuitSpec, DisciplineId } from '../types';
import { CircuitPreview3D } from './CircuitPreview3D';
import { CircuitTrack2D } from './CircuitTrack2D';
import { LeagueVehicleGarageSelector3D } from './LeagueVehicleGarageSelector3D';
import { LeagueVisualClockPicker } from './LeagueVisualClockPicker';

type CreatorStep = 'vehiculo' | 'horario' | 'calendario' | 'identidad';

const WEEKDAY_CARDS: { iso: number; short: string; label: string }[] = [
  { iso: 1, short: 'L', label: 'Lunes' },
  { iso: 2, short: 'M', label: 'Martes' },
  { iso: 3, short: 'X', label: 'Miércoles' },
  { iso: 4, short: 'J', label: 'Jueves' },
  { iso: 5, short: 'V', label: 'Viernes' },
  { iso: 6, short: 'S', label: 'Sábado' },
  { iso: 7, short: 'D', label: 'Domingo' },
];

const DISCIPLINE_META: Record<DisciplineId, { label: string; color: string }> = {
  monoplazas: { label: 'Monoplazas', color: 'bg-sky-600 text-white' },
  gt: { label: 'GT & Turismos', color: 'bg-rose-600 text-white' },
  resistencia: { label: 'Hypercar', color: 'bg-amber-500 text-slate-950' },
};

const STEPS: { id: CreatorStep; num: string; label: string; icon: string }[] = [
  { id: 'vehiculo', num: '1', label: 'Vehículo 3D', icon: 'directions_car' },
  { id: 'horario', num: '2', label: 'Reloj y Días', icon: 'schedule' },
  { id: 'calendario', num: '3', label: 'Calendario (30 Pistas)', icon: 'calendar_month' },
  { id: 'identidad', num: '4', label: 'Identidad & Fundar', icon: 'shield' },
];

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
  } catch {
    return 'Europe/Madrid';
  }
}

function getIsoWeekday(d: Date): number {
  const day = d.getDay();
  return day === 0 ? 7 : day;
}

function buildUpcomingRaceDates(
  raceDays: number[],
  roundCount: number
): { date: Date; key: string; roundIndex: number }[] {
  const allowed = new Set(raceDays.length > 0 ? raceDays : [1, 2, 3, 4, 5]);
  const out: { date: Date; key: string; roundIndex: number }[] = [];
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  let guard = 0;
  while (out.length < Math.min(roundCount, 30) && guard < 180) {
    if (allowed.has(getIsoWeekday(cursor))) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`;
      out.push({ date: new Date(cursor), key, roundIndex: out.length });
    }
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return out;
}

function formatDayShort(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join(',') === '1,2,3,4,5') return 'L–V';
  if (sorted.join(',') === '6,7') return 'S–D';
  if (sorted.length === 7) return 'Todos los días';
  return sorted
    .map((d) => WEEKDAY_CARDS.find((w) => w.iso === d)?.short ?? '')
    .filter(Boolean)
    .join(', ');
}

export function OnlineLeagueCreatorView({
  onlineBudgetM,
  creationFeeM,
  playerLivery,
  onClose,
  onSubmit,
}: {
  onlineBudgetM: number;
  creationFeeM: number;
  playerLivery?: CarLivery;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    description: string;
    country: string;
    scheduleTime: string;
    timezone: string;
    raceDays: number[];
    discipline: DisciplineId;
    logoUrl: string;
    calendarCircuitIds: string[];
  }) => Promise<boolean>;
}) {
  const [step, setStep] = useState<CreatorStep>('vehiculo');
  const [busy, setBusy] = useState(false);

  // League state
  const [discipline, setDiscipline] = useState<DisciplineId>('monoplazas');
  const [scheduleTime, setScheduleTime] = useState('21:00');
  const [timezone, setTimezone] = useState<string>(getBrowserTimeZone);
  const [raceDays, setRaceDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedCircuitIds, setSelectedCircuitIds] = useState<string[]>(() =>
    CIRCUITS_CALENDAR.slice(0, 10).map((c) => c.id)
  );

  // Calendar explorer UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyCompatible, setOnlyCompatible] = useState(false);
  const [previewMode, setPreviewMode] = useState<'2d' | '3d'>('3d');
  const [focusedCircuitId, setFocusedCircuitId] = useState<string>(
    CIRCUITS_CALENDAR[0]?.id ?? 'estados_unidos'
  );

  // Identity state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState('España');
  const [logoUrl, setLogoUrl] = useState(PRESET_LEAGUE_LOGOS[0].url);

  const circuitMap = useMemo(() => {
    const m = new Map<string, CircuitSpec>();
    for (const c of CIRCUITS_CALENDAR) m.set(c.id, c);
    return m;
  }, []);

  const focusedCircuit = circuitMap.get(focusedCircuitId) ?? CIRCUITS_CALENDAR[0];

  const filteredCircuits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CIRCUITS_CALENDAR.filter((c) => {
      if (onlyCompatible && !c.disciplines.includes(discipline)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.characteristics.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, onlyCompatible, discipline]);

  const upcomingDates = useMemo(
    () => buildUpcomingRaceDates(raceDays, selectedCircuitIds.length),
    [raceDays, selectedCircuitIds.length]
  );

  const upcomingByKey = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of upcomingDates) {
      if (!m.has(item.key)) m.set(item.key, item.roundIndex);
    }
    return m;
  }, [upcomingDates]);

  // Build 35-day visual calendar starting Monday of current week
  const miniCalendarDays = useMemo(() => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const iso = getIsoWeekday(today);
    const start = new Date(today);
    start.setDate(today.getDate() - (iso - 1));
    const list: { date: Date; key: string; isToday: boolean; roundIdx: number | undefined }[] = [];
    for (let i = 0; i < 35; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      list.push({
        date: d,
        key,
        isToday: d.toDateString() === today.toDateString(),
        roundIdx: upcomingByKey.get(key),
      });
    }
    return list;
  }, [upcomingByKey]);

  const toggleRaceDay = (iso: number) => {
    setRaceDays((prev) => {
      if (prev.includes(iso)) {
        return prev.length > 1 ? prev.filter((d) => d !== iso) : prev;
      }
      return [...prev, iso].sort((a, b) => a - b);
    });
  };

  const toggleCircuitInCalendar = (id: string) => {
    setSelectedCircuitIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((cid) => cid !== id);
      }
      if (prev.length >= 30) return prev;
      return [...prev, id];
    });
  };

  const moveSelectedRound = (idx: number, dir: -1 | 1) => {
    setSelectedCircuitIds((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const applyPresetRounds = (count: number) => {
    const pool = CIRCUITS_CALENDAR.filter((c) => c.disciplines.includes(discipline));
    const source = pool.length >= count ? pool : CIRCUITS_CALENDAR;
    setSelectedCircuitIds(source.slice(0, Math.min(count, 30)).map((c) => c.id));
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const canSubmit =
    !busy &&
    name.trim().length >= 3 &&
    selectedCircuitIds.length >= 1 &&
    raceDays.length >= 1 &&
    onlineBudgetM >= creationFeeM;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const ok = await onSubmit({
        name: name.trim(),
        description: description.trim(),
        country: country.trim() || 'España',
        scheduleTime,
        timezone,
        raceDays,
        discipline,
        logoUrl,
        calendarCircuitIds: selectedCircuitIds,
      });
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col font-store text-slate-900 overflow-hidden">
      {/* Top Studio Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={logoUrl}
            alt="Emblema liga"
            className="w-10 h-10 border border-sky-400/70 object-cover shrink-0"
          />
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-widest text-sky-400 block">
              Estudio de Creación de Liga Online
            </span>
            <h2 className="text-base sm:text-lg font-extrabold truncate">
              {name.trim() || 'Nueva Liga Competitiva'}
            </h2>
          </div>
        </div>

        {/* Step Navigation */}
        <nav className="flex items-center gap-1 overflow-x-auto max-w-full">
          {STEPS.map((s) => {
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`px-2.5 sm:px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-sky-500 border-sky-400 text-slate-950'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <span className="material-symbols-outlined text-[15px] leading-none">{s.icon}</span>
                <span className="hidden sm:inline">{s.num}. {s.label}</span>
                <span className="sm:hidden">{s.num}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:block text-right text-[11px] leading-tight pr-1">
            <span className="text-slate-400 block">Coste fundación</span>
            <strong className={onlineBudgetM >= creationFeeM ? 'text-emerald-400' : 'text-rose-400'}>
              €{creationFeeM}M / €{onlineBudgetM.toFixed(1)}M
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold cursor-pointer flex items-center gap-1"
            aria-label="Cerrar creador de liga"
          >
            <span className="material-symbols-outlined text-base leading-none">close</span>
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        {/* STEP 1: 3D GARAGE VEHICLE SELECTOR */}
        {step === 'vehiculo' && (
          <div className="h-full min-h-[500px] p-3 sm:p-4 flex flex-col">
            <LeagueVehicleGarageSelector3D
              value={discipline}
              onChange={setDiscipline}
              playerLivery={playerLivery}
            />
          </div>
        )}

        {/* STEP 2: VISUAL CLOCK + WEEKLY CALENDAR */}
        {step === 'horario' && (
          <div className="max-w-7xl mx-auto p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-6">
              <LeagueVisualClockPicker
                time={scheduleTime}
                onTimeChange={setScheduleTime}
                timezone={timezone}
                onTimezoneChange={setTimezone}
              />
            </div>

            <div className="xl:col-span-6 space-y-4">
              {/* Weekly Day Selector */}
              <div className="bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">
                      Días Semanales de Carrera
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900">
                      Selecciona qué días se disputa cada ronda
                    </h4>
                  </div>
                  <span className="px-2.5 py-1 bg-slate-900 text-white text-xs font-bold tabular-nums">
                    {raceDays.length} {raceDays.length === 1 ? 'día/sem' : 'días/sem'}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {WEEKDAY_CARDS.map((wd) => {
                    const active = raceDays.includes(wd.iso);
                    return (
                      <button
                        key={wd.iso}
                        type="button"
                        onClick={() => toggleRaceDay(wd.iso)}
                        className={`py-3 sm:py-4 border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-600 border-sky-700 text-white shadow-sm'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                        }`}
                      >
                        <span className="text-base sm:text-lg font-black leading-none">{wd.short}</span>
                        <span className="text-[9px] sm:text-[10px] font-bold hidden sm:block">
                          {wd.label.slice(0, 3)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setRaceDays([1, 2, 3, 4, 5])}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-slate-800 cursor-pointer"
                  >
                    Lunes a Viernes
                  </button>
                  <button
                    type="button"
                    onClick={() => setRaceDays([2, 4])}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-slate-800 cursor-pointer"
                  >
                    Mar y Jue
                  </button>
                  <button
                    type="button"
                    onClick={() => setRaceDays([6, 7])}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-slate-800 cursor-pointer"
                  >
                    Fin de semana
                  </button>
                  <button
                    type="button"
                    onClick={() => setRaceDays([1, 2, 3, 4, 5, 6, 7])}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-slate-800 cursor-pointer"
                  >
                    Todos los días
                  </button>
                </div>
              </div>

              {/* Live 5-Week Calendar Preview */}
              <div className="bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                      Vista Previa de Fechas Reales
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900">
                      Próximas 5 semanas · {selectedCircuitIds.length} rondas programadas
                    </h4>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">
                    Salida fija {scheduleTime}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-500">
                  {WEEKDAY_CARDS.map((wd) => (
                    <div key={`h-${wd.iso}`}>{wd.short}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {miniCalendarDays.map((cell) => {
                    const hasRound = cell.roundIdx !== undefined;
                    const cId = hasRound ? selectedCircuitIds[cell.roundIdx!] : undefined;
                    const cName = cId ? circuitMap.get(cId)?.name : undefined;
                    return (
                      <div
                        key={cell.key}
                        title={
                          hasRound
                            ? `Ronda ${(cell.roundIdx ?? 0) + 1}: ${cName ?? ''} · ${scheduleTime}`
                            : cell.key
                        }
                        className={`p-1.5 min-h-[48px] border text-left flex flex-col justify-between ${
                          hasRound
                            ? 'bg-sky-600 border-sky-700 text-white'
                            : cell.isToday
                              ? 'bg-amber-50 border-amber-400 text-slate-900'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <span className="text-[10px] font-extrabold tabular-nums">
                          {cell.date.getDate()}
                        </span>
                        {hasRound && (
                          <span className="text-[9px] font-bold leading-tight truncate">
                            R{(cell.roundIdx ?? 0) + 1} {cName?.slice(0, 5)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: ALL 30 CIRCUITS WITH 2D / 3D PREVIEW & STORY-MODE SEASON STRIP */}
        {step === 'calendario' && (
          <div className="max-w-[1600px] mx-auto p-3 sm:p-4 space-y-4">
            {/* Top Split: Interactive Preview Stage (left) + 30 Circuit Library (right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left: Story-mode-like 2D / 3D Track Preview */}
              <div className="lg:col-span-5 bg-white border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 block">
                      Vista Previa · {focusedCircuit.country}
                    </span>
                    <h3 className="text-lg font-extrabold truncate">{focusedCircuit.name}</h3>
                  </div>

                  {/* 2D / 3D Toggle */}
                  <div className="flex border border-slate-700">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('2d')}
                      className={`px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        previewMode === '2d'
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      2D
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('3d')}
                      className={`px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        previewMode === '3d'
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      3D
                    </button>
                  </div>
                </div>

                {/* Viewport */}
                <div className="h-[260px] sm:h-[310px] bg-slate-950">
                  {previewMode === '3d' ? (
                    <CircuitPreview3D circuit={focusedCircuit} className="w-full h-full" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-4 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
                      <CircuitTrack2D
                        circuit={focusedCircuit}
                        showDetails
                        className="w-full h-full max-h-[280px]"
                      />
                    </div>
                  )}
                </div>

                {/* Track Info & Toggle Add/Remove */}
                <div className="p-4 space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {focusedCircuit.characteristics}
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500 block">Vueltas</span>
                      <strong className="text-slate-900 tabular-nums">{focusedCircuit.laps}</strong>
                    </div>
                    <div className="p-2 bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500 block">Vuelta base</span>
                      <strong className="text-slate-900 tabular-nums">
                        {focusedCircuit.baseLapSec.toFixed(1)}s
                      </strong>
                    </div>
                    <div className="p-2 bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500 block">Sentido</span>
                      <strong className="text-slate-900">{focusedCircuit.svg.direction}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCircuitInCalendar(focusedCircuit.id)}
                    className={`w-full py-2.5 font-extrabold text-xs cursor-pointer border transition-colors ${
                      selectedCircuitIds.includes(focusedCircuit.id)
                        ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-700'
                        : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-700 text-white'
                    }`}
                  >
                    {selectedCircuitIds.includes(focusedCircuit.id)
                      ? `Quitar de la liga (Ronda ${selectedCircuitIds.indexOf(focusedCircuit.id) + 1})`
                      : `+ Añadir ${focusedCircuit.name} al calendario`}
                  </button>
                </div>
              </div>

              {/* Right: All 30 Circuits Selector Grid */}
              <div className="lg:col-span-7 bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">
                      Catálogo Completo ({CIRCUITS_CALENDAR.length} Circuitos)
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900">
                      Elige cuántas rondas y qué pistas formarán la temporada
                    </h4>
                  </div>
                  <span className="px-3 py-1 bg-slate-900 text-white text-xs font-extrabold tabular-nums">
                    {selectedCircuitIds.length} / 30 Rondas
                  </span>
                </div>

                {/* Search + Filter + Quick Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar circuito o país..."
                    className="flex-1 min-w-[180px] px-3 py-2 bg-slate-50 border border-slate-300 text-xs focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setOnlyCompatible((v) => !v)}
                    className={`px-3 py-2 text-xs font-bold border cursor-pointer ${
                      onlyCompatible
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    Solo {DISCIPLINE_META[discipline].label}
                  </button>
                  <div className="flex flex-wrap gap-1">
                    {[5, 10, 15, 30].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => applyPresetRounds(n)}
                        className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer tabular-nums"
                      >
                        {n === 30 ? 'Todas (30)' : `${n}`}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSelectedCircuitIds([])}
                      className="px-2.5 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-700 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                {/* 30 Circuits Visual Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[380px] overflow-y-auto pr-1">
                  {filteredCircuits.map((c) => {
                    const roundIdx = selectedCircuitIds.indexOf(c.id);
                    const isSelected = roundIdx >= 0;
                    const isFocused = c.id === focusedCircuit.id;
                    return (
                      <div
                        key={c.id}
                        onClick={() => setFocusedCircuitId(c.id)}
                        className={`group p-2 border cursor-pointer transition-colors flex flex-col gap-1.5 ${
                          isFocused
                            ? 'border-sky-600 ring-2 ring-sky-500/40 bg-sky-50/70'
                            : isSelected
                              ? 'border-emerald-500 bg-emerald-50/50'
                              : 'border-slate-200 hover:border-slate-400 bg-white'
                        }`}
                      >
                        <div className="relative h-14 bg-slate-950 p-1 flex items-center justify-center">
                          <CircuitTrack2D
                            circuit={c}
                            compact
                            showDetails={false}
                            className="w-full h-full"
                          />
                          {isSelected && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-emerald-500 text-slate-950 text-[9px] font-black tabular-nums">
                              R{roundIdx + 1}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFocusedCircuitId(c.id);
                              toggleCircuitInCalendar(c.id);
                            }}
                            aria-label={isSelected ? `Quitar ${c.name}` : `Añadir ${c.name}`}
                            className={`absolute top-1 right-1 w-5 h-5 flex items-center justify-center text-[11px] font-black cursor-pointer ${
                              isSelected
                                ? 'bg-rose-600 text-white hover:bg-rose-500'
                                : 'bg-white text-slate-900 hover:bg-sky-400'
                            }`}
                          >
                            {isSelected ? '−' : '+'}
                          </button>
                        </div>

                        <div className="min-w-0">
                          <span className="text-[11px] font-extrabold text-slate-900 block truncate">
                            {c.name}
                          </span>
                          <span className="text-[9px] font-semibold text-slate-500 block truncate">
                            {c.laps} vtas · {c.baseLapSec.toFixed(0)}s
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Story-Mode Style Ordered Season Calendar Strip */}
            <div className="bg-slate-950 text-white border border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                    Calendario Oficial de tu Temporada
                  </span>
                  <h4 className="text-sm font-extrabold">
                    {selectedCircuitIds.length}{' '}
                    {selectedCircuitIds.length === 1 ? 'ronda seleccionada' : 'rondas seleccionadas'}{' '}
                    · Orden exacto de disputa ({formatDayShort(raceDays)} · {scheduleTime})
                  </h4>
                </div>
                <span className="text-[11px] text-slate-400">
                  Pulsa una ronda para verla en 2D / 3D arriba
                </span>
              </div>

              {selectedCircuitIds.length === 0 ? (
                <div className="p-6 border border-dashed border-slate-700 text-center text-xs text-slate-400">
                  Aún no has seleccionado ningún circuito. Pulsa <strong>+</strong> en cualquiera de
                  los 30 circuitos o usa un atajo (5, 10, 15 o 30).
                </div>
              ) : (
                <div className="flex gap-2.5 overflow-x-auto pb-2">
                  {selectedCircuitIds.map((cid, idx) => {
                    const spec = circuitMap.get(cid);
                    if (!spec) return null;
                    const isFocused = cid === focusedCircuit.id;
                    const dateObj = upcomingDates[idx]?.date;
                    return (
                      <div
                        key={`${cid}-${idx}`}
                        onClick={() => setFocusedCircuitId(cid)}
                        className={`w-36 shrink-0 border p-2 cursor-pointer transition-colors ${
                          isFocused
                            ? 'bg-sky-950 border-sky-400'
                            : 'bg-slate-900 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-extrabold mb-1">
                          <span className="text-amber-400 tabular-nums">RONDA {idx + 1}</span>
                          {dateObj && (
                            <span className="text-slate-400 tabular-nums">
                              {dateObj.getDate()}/{dateObj.getMonth() + 1}
                            </span>
                          )}
                        </div>
                        <div className="h-14 bg-slate-950 p-1 mb-1.5 flex items-center justify-center">
                          <CircuitTrack2D
                            circuit={spec}
                            compact
                            showDetails={false}
                            className="w-full h-full"
                          />
                        </div>
                        <span className="text-xs font-extrabold block truncate mb-1.5">
                          {spec.name}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveSelectedRound(idx, -1);
                            }}
                            className="flex-1 py-0.5 bg-slate-800 hover:bg-slate-700 text-[10px] font-bold disabled:opacity-30 cursor-pointer"
                            title="Mover antes"
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedCircuitIds.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveSelectedRound(idx, 1);
                            }}
                            className="flex-1 py-0.5 bg-slate-800 hover:bg-slate-700 text-[10px] font-bold disabled:opacity-30 cursor-pointer"
                            title="Mover después"
                          >
                            →
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCircuitIds((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="px-1.5 py-0.5 bg-rose-900/80 hover:bg-rose-700 text-[10px] font-bold cursor-pointer"
                            title="Quitar ronda"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: IDENTITY & FINAL SUMMARY */}
        {step === 'identidad' && (
          <div className="max-w-6xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Identity Form */}
            <div className="lg:col-span-6 bg-white border border-slate-200 p-5 space-y-4 shadow-sm">
              <div className="border-b border-slate-200 pb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">
                  Paso Final · Identidad Oficial
                </span>
                <h3 className="text-xl font-extrabold text-slate-900">Bautiza tu Campeonato</h3>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nombre de la Liga *
                </label>
                <input
                  type="text"
                  maxLength={44}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Copa Ibérica Pro 2026"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-sm font-semibold focus:outline-none focus:border-sky-600"
                />
                {name.trim().length > 0 && name.trim().length < 3 && (
                  <span className="text-[11px] text-rose-600 font-semibold">
                    Escribe al menos 3 caracteres.
                  </span>
                )}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">País Sede</label>
                <input
                  type="text"
                  maxLength={28}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-sm focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Descripción y Reglamento
                </label>
                <textarea
                  rows={3}
                  maxLength={220}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ambiente, nivel esperado, normas de respeto y horario..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 text-sm focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <span className="text-xs font-bold text-slate-700 block mb-2">Emblema Oficial</span>
                <div className="flex flex-wrap gap-2.5">
                  {PRESET_LEAGUE_LOGOS.map((lg) => {
                    const active = logoUrl === lg.url;
                    return (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => setLogoUrl(lg.url)}
                        className={`p-1 border cursor-pointer ${
                          active
                            ? 'border-sky-600 ring-2 ring-sky-500/40 bg-sky-50'
                            : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <img src={lg.url} alt={lg.label} className="w-14 h-14 object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live League Card Summary */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-slate-950 text-white border border-slate-800 p-5 space-y-4 shadow-md">
                <div className="flex items-center gap-4 border-b border-slate-800 pb-4">
                  <img
                    src={logoUrl}
                    alt={name || 'Liga'}
                    className="w-16 h-16 border-2 border-sky-400 object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-2 py-0.5 text-[10px] font-black uppercase mb-1 ${DISCIPLINE_META[discipline].color}`}
                    >
                      {DISCIPLINE_META[discipline].label}
                    </span>
                    <h4 className="text-xl font-extrabold truncate">
                      {name.trim() || 'Tu Nueva Liga'}
                    </h4>
                    <span className="text-xs text-slate-400">{country || 'España'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-900 border border-slate-800 p-3">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">
                      Horario Fijo
                    </span>
                    <strong className="text-lg text-sky-400 tabular-nums">{scheduleTime}</strong>
                    <span className="text-[10px] text-slate-400 block truncate">{timezone}</span>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-3">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">
                      Días de Carrera
                    </span>
                    <strong className="text-base text-white">{formatDayShort(raceDays)}</strong>
                    <span className="text-[10px] text-emerald-400 block">
                      Lobby abre 10 min antes
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300">
                      Calendario ({selectedCircuitIds.length}{' '}
                      {selectedCircuitIds.length === 1 ? 'ronda' : 'rondas'})
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('calendario')}
                      className="text-sky-400 hover:text-sky-300 font-bold text-[11px] cursor-pointer"
                    >
                      Editar pistas
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {selectedCircuitIds.map((cid, idx) => (
                      <span
                        key={`sum-${cid}-${idx}`}
                        className="px-2 py-1 bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-200 tabular-nums"
                      >
                        R{idx + 1} {circuitMap.get(cid)?.name ?? cid}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-3 bg-emerald-950/60 border border-emerald-700/70 text-[11px] text-emerald-200">
                  <strong>100% Jugadores Reales:</strong> Sin bots ni parrillas de relleno. El
                  servidor arranca cada carrera exactamente a la hora elegida.
                </div>

                {onlineBudgetM < creationFeeM && (
                  <div className="p-3 bg-rose-950/70 border border-rose-600 text-xs font-bold text-rose-200">
                    Presupuesto Online insuficiente: necesitas €{creationFeeM}M (disponible €
                    {onlineBudgetM.toFixed(1)}M).
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => void handleSubmit()}
                  className="w-full py-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  {busy ? 'Fundando liga...' : `Fundar Liga Oficial (-€${creationFeeM}M)`}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Persistent Bottom Navigation Footer */}
      <footer className="bg-white border-t border-slate-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (stepIndex > 0) setStep(STEPS[stepIndex - 1].id);
            else onClose();
          }}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
        >
          {stepIndex === 0 ? 'Cancelar' : '← Paso Anterior'}
        </button>

        <div className="hidden md:flex items-center gap-3 text-xs font-bold text-slate-600">
          <span>Clase: <strong className="text-slate-900">{DISCIPLINE_META[discipline].label}</strong></span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Hora: <strong className="text-slate-900">{scheduleTime}</strong> ({formatDayShort(raceDays)})</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Rondas: <strong className="text-slate-900">{selectedCircuitIds.length}</strong></span>
        </div>

        {stepIndex < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => setStep(STEPS[stepIndex + 1].id)}
            className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer"
          >
            Siguiente: {STEPS[stepIndex + 1].label} →
          </button>
        ) : (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
            className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-45"
          >
            {busy ? 'Fundando...' : `Fundar Liga (-€${creationFeeM}M)`}
          </button>
        )}
      </footer>
    </div>
  );
}
