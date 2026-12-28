import React, { useMemo, useRef, useState } from 'react';

const COMMON_TIMEZONES = [
  'Europe/Madrid',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Mexico_City',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Sao_Paulo',
  'Asia/Tokyo',
  'UTC',
];

const QUICK_HOURS = ['18:00', '19:30', '20:00', '21:00', '21:30', '22:00', '23:00'];

function parseTime(value: string): { hour: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  const hour = m ? Math.max(0, Math.min(23, Number(m[1]))) : 21;
  const minute = m ? Math.max(0, Math.min(59, Number(m[2]))) : 0;
  return { hour, minute };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function computeLocalEquivalent(timeStr: string, leagueTz: string): string {
  try {
    const { hour, minute } = parseTime(timeStr);
    const now = new Date();
    // Create a reference UTC timestamp using today's date in the target league TZ
    const dateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: leagueTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const [y, mo, d] = dateFmt.split('-').map(Number);

    // Binary/iterative offset lookup so DST is exact
    let guessUtc = Date.UTC(y, mo - 1, d, hour, minute);
    for (let i = 0; i < 2; i++) {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: leagueTz,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).formatToParts(new Date(guessUtc));
      const map: Record<string, number> = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = Number(p.value);
      }
      const zonedHour = map.hour === 24 ? 0 : map.hour;
      const asUtc = Date.UTC(map.year, map.month - 1, map.day, zonedHour, map.minute);
      guessUtc += Date.UTC(y, mo - 1, d, hour, minute) - asUtc;
    }

    const playerTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const localTime = new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: playerTz,
    }).format(new Date(guessUtc));
    return `${localTime} (${playerTz})`;
  } catch {
    return timeStr;
  }
}

export function LeagueVisualClockPicker({
  time,
  onTimeChange,
  timezone,
  onTimezoneChange,
}: {
  time: string;
  onTimeChange: (nextTime: string) => void;
  timezone: string;
  onTimezoneChange: (nextTz: string) => void;
}) {
  const { hour, minute } = parseTime(time);
  const [dialMode, setDialMode] = useState<'hour' | 'minute'>('hour');
  const [isDragging, setIsDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const isPM = hour >= 12;
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;

  const timezoneOptions = useMemo(
    () => (COMMON_TIMEZONES.includes(timezone) ? COMMON_TIMEZONES : [timezone, ...COMMON_TIMEZONES]),
    [timezone]
  );

  const localPreview = useMemo(
    () => computeLocalEquivalent(time, timezone),
    [time, timezone]
  );

  const applyFromClientPoint = (clientX: number, clientY: number, commitModeSwap = false) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    let angle = Math.atan2(dy, dx) + Math.PI / 2;
    if (angle < 0) angle += Math.PI * 2;
    const norm = angle / (Math.PI * 2);

    if (dialMode === 'hour') {
      const dist = Math.hypot(dx, dy);
      const radius = rect.width / 2;
      const idx = Math.round(norm * 12) % 12;
      // Outer ring = PM (12..23), inner ring = AM (0..11) for direct 24h control
      const nextHour = dist < radius * 0.62 ? idx : idx + 12;
      onTimeChange(`${pad2(nextHour)}:${pad2(minute)}`);
      if (commitModeSwap) setDialMode('minute');
    } else {
      const snappedMin = (Math.round(norm * 12) * 5) % 60;
      onTimeChange(`${pad2(hour)}:${pad2(snappedMin)}`);
    }
  };

  const hourAngleDeg = ((hour % 12) + minute / 60) * 30;
  const minuteAngleDeg = minute * 6;
  const outerHourRadius = 104;
  const innerHourRadius = 70;
  const activeHourRadius = isPM ? outerHourRadius : innerHourRadius;
  const activeHourRad = ((hour % 12) * 30 - 90) * (Math.PI / 180);
  const hourTipX = 140 + Math.cos(activeHourRad) * activeHourRadius;
  const hourTipY = 140 + Math.sin(activeHourRad) * activeHourRadius;

  const minRad = (minuteAngleDeg - 90) * (Math.PI / 180);
  const minTipX = 140 + Math.cos(minRad) * 104;
  const minTipY = 140 + Math.sin(minRad) * 104;

  // Lobby opens 10 min before race start
  const totalMins = hour * 60 + minute;
  const lobbyTotal = (totalMins - 10 + 1440) % 1440;
  const lobbyTimeStr = `${pad2(Math.floor(lobbyTotal / 60))}:${pad2(lobbyTotal % 60)}`;

  return (
    <div className="bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
      {/* Header + Digital Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">
            Reloj Oficial de Carrera
          </span>
          <h4 className="text-base font-extrabold text-slate-900">
            Arrastra o pulsa en la esfera para elegir la hora
          </h4>
        </div>

        <div className="flex items-center gap-1 bg-slate-900 p-1.5 text-white tabular-nums">
          <button
            type="button"
            onClick={() => setDialMode('hour')}
            className={`px-2.5 py-1 text-2xl font-black cursor-pointer ${
              dialMode === 'hour' ? 'bg-sky-500 text-slate-950' : 'text-white hover:bg-slate-800'
            }`}
          >
            {pad2(hour)}
          </button>
          <span className="text-2xl font-black text-slate-400">:</span>
          <button
            type="button"
            onClick={() => setDialMode('minute')}
            className={`px-2.5 py-1 text-2xl font-black cursor-pointer ${
              dialMode === 'minute' ? 'bg-sky-500 text-slate-950' : 'text-white hover:bg-slate-800'
            }`}
          >
            {pad2(minute)}
          </button>
        </div>
      </div>

      {/* Mode switch + analog clock */}
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative select-none touch-none">
          <svg
            ref={svgRef}
            viewBox="0 0 280 280"
            className="w-60 h-60 sm:w-64 sm:h-64 cursor-pointer"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              applyFromClientPoint(e.clientX, e.clientY, false);
            }}
            onPointerMove={(e) => {
              if (!isDragging) return;
              applyFromClientPoint(e.clientX, e.clientY, false);
            }}
            onPointerUp={(e) => {
              if (!isDragging) return;
              setIsDragging(false);
              applyFromClientPoint(e.clientX, e.clientY, dialMode === 'hour');
            }}
            onPointerCancel={() => setIsDragging(false)}
          >
            <defs>
              <radialGradient id="clockDialGrad" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#e2e8f0" />
              </radialGradient>
            </defs>

            {/* Outer bezel */}
            <circle cx="140" cy="140" r="134" fill="#0f172a" />
            <circle cx="140" cy="140" r="126" fill="url(#clockDialGrad)" stroke="#cbd5e1" strokeWidth="2" />

            {/* Subtle inner AM guide ring when in hour mode */}
            {dialMode === 'hour' && (
              <circle
                cx="140"
                cy="140"
                r="86"
                fill="none"
                stroke="#cbd5e1"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
            )}

            {/* Minute ticks */}
            {Array.from({ length: 60 }, (_, i) => {
              const a = (i * 6 - 90) * (Math.PI / 180);
              const major = i % 5 === 0;
              const r1 = major ? 116 : 120;
              const r2 = 123;
              return (
                <line
                  key={`tk-${i}`}
                  x1={140 + Math.cos(a) * r1}
                  y1={140 + Math.sin(a) * r1}
                  x2={140 + Math.cos(a) * r2}
                  y2={140 + Math.sin(a) * r2}
                  stroke={major ? '#0f172a' : '#94a3b8'}
                  strokeWidth={major ? 2.2 : 1}
                />
              );
            })}

            {/* Passive analog hands for realistic feel */}
            <line
              x1="140"
              y1="140"
              x2={140 + Math.cos(((hourAngleDeg - 90) * Math.PI) / 180) * 58}
              y2={140 + Math.sin(((hourAngleDeg - 90) * Math.PI) / 180) * 58}
              stroke="#0f172a"
              strokeWidth="4"
              strokeLinecap="round"
              opacity={dialMode === 'hour' ? 0.25 : 0.7}
            />
            <line
              x1="140"
              y1="140"
              x2={140 + Math.cos(((minuteAngleDeg - 90) * Math.PI) / 180) * 86}
              y2={140 + Math.sin(((minuteAngleDeg - 90) * Math.PI) / 180) * 86}
              stroke="#0284c7"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity={dialMode === 'minute' ? 0.25 : 0.7}
            />

            {/* Active selection hand */}
            <line
              x1="140"
              y1="140"
              x2={dialMode === 'hour' ? hourTipX : minTipX}
              y2={dialMode === 'hour' ? hourTipY : minTipY}
              stroke="#0284c7"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle
              cx={dialMode === 'hour' ? hourTipX : minTipX}
              cy={dialMode === 'hour' ? hourTipY : minTipY}
              r="16"
              fill="#0284c7"
            />
            <circle cx="140" cy="140" r="6" fill="#0f172a" />
            <circle cx="140" cy="140" r="2.5" fill="#38bdf8" />

            {/* Numbers */}
            {dialMode === 'hour' ? (
              <>
                {/* Outer PM ring (12..23) */}
                {Array.from({ length: 12 }, (_, i) => {
                  const val = i + 12;
                  const a = (i * 30 - 90) * (Math.PI / 180);
                  const x = 140 + Math.cos(a) * outerHourRadius;
                  const y = 140 + Math.sin(a) * outerHourRadius;
                  const active = hour === val;
                  return (
                    <text
                      key={`pm-${val}`}
                      x={x}
                      y={y + 4.5}
                      textAnchor="middle"
                      fontSize="12.5"
                      fontWeight={active ? '900' : '700'}
                      fill={active ? '#ffffff' : '#0f172a'}
                    >
                      {pad2(val)}
                    </text>
                  );
                })}
                {/* Inner AM ring (00..11) */}
                {Array.from({ length: 12 }, (_, i) => {
                  const a = (i * 30 - 90) * (Math.PI / 180);
                  const x = 140 + Math.cos(a) * innerHourRadius;
                  const y = 140 + Math.sin(a) * innerHourRadius;
                  const active = hour === i;
                  return (
                    <text
                      key={`am-${i}`}
                      x={x}
                      y={y + 3.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={active ? '900' : '600'}
                      fill={active ? '#ffffff' : '#475569'}
                    >
                      {pad2(i)}
                    </text>
                  );
                })}
              </>
            ) : (
              Array.from({ length: 12 }, (_, i) => {
                const val = i * 5;
                const a = (i * 30 - 90) * (Math.PI / 180);
                const x = 140 + Math.cos(a) * 104;
                const y = 140 + Math.sin(a) * 104;
                const active = minute === val;
                return (
                  <text
                    key={`min-${val}`}
                    x={x}
                    y={y + 4.5}
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight={active ? '900' : '700'}
                    fill={active ? '#ffffff' : '#0f172a'}
                  >
                    {pad2(val)}
                  </text>
                );
              })
            )}
          </svg>
        </div>

        {/* Right controls */}
        <div className="flex-1 w-full space-y-3.5 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDialMode('hour')}
              className={`flex-1 py-2 font-bold border cursor-pointer ${
                dialMode === 'hour'
                  ? 'bg-sky-600 border-sky-700 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-700'
              }`}
            >
              Elegir Hora
            </button>
            <button
              type="button"
              onClick={() => setDialMode('minute')}
              className={`flex-1 py-2 font-bold border cursor-pointer ${
                dialMode === 'minute'
                  ? 'bg-sky-600 border-sky-700 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-700'
              }`}
            >
              Elegir Minutos
            </button>
          </div>

          <div className="space-y-1">
            <span className="font-bold text-slate-600 block">Atajos populares</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_HOURS.map((qh) => (
                <button
                  key={qh}
                  type="button"
                  onClick={() => onTimeChange(qh)}
                  className={`px-2.5 py-1.5 font-bold border cursor-pointer tabular-nums ${
                    time === qh
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                  }`}
                >
                  {qh}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-600 block">Zona horaria de la liga</label>
            <select
              value={timezone}
              onChange={(e) => onTimezoneChange(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-sky-600"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 bg-sky-50 border border-sky-200 space-y-1 text-[11px]">
            <p className="font-bold text-sky-900 tabular-nums">
              Lobby abre a las {lobbyTimeStr} · Salida oficial a las {pad2(hour)}:{pad2(minute)} (
              {hour12}:{pad2(minute)} {isPM ? 'PM' : 'AM'})
            </p>
            <p className="text-sky-800 tabular-nums">
              En tu dispositivo equivale a: <strong>{localPreview}</strong>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
