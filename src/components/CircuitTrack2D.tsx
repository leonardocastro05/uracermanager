import React, { useEffect, useId, useRef, useState } from 'react';
import { CircuitSpec } from '../types';

export interface TrackCarMarker {
  id: string;
  progress: number; // 0..1 along circuit path
  lateralOffset?: number;
  pitProgress?: number; // 0..1 along pit lane path
  color: string;
  label?: string;
  subLabel?: string;
  subLabelColor?: string;
  positionNumber?: number;
  isPlayer?: boolean;
  inPit?: boolean;
  radius?: number;
  glow?: boolean;
}

const SAMPLE_COUNT = 360;
const PIT_SAMPLE_COUNT = 80;

export function CircuitTrack2D({
  circuit,
  cars = [],
  compact = false,
  showDetails = true,
  className = 'w-full h-auto',
}: {
  circuit: CircuitSpec;
  cars?: TrackCarMarker[];
  compact?: boolean;
  showDetails?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const pathRef = useRef<SVGPathElement | null>(null);
  const pitRef = useRef<SVGPathElement | null>(null);
  const [sampledPoints, setSampledPoints] = useState<{ x: number; y: number }[]>([]);
  const [sampledPitPoints, setSampledPitPoints] = useState<{ x: number; y: number }[]>([]);

  useEffect(() => {
    const el = pathRef.current;
    if (!el) return;
    const len = el.getTotalLength();
    if (len > 0) {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const p = el.getPointAtLength((i / SAMPLE_COUNT) * len);
        pts.push({ x: p.x, y: p.y });
      }
      setSampledPoints(pts);
    }

    const pitEl = pitRef.current;
    if (pitEl) {
      const pitLen = pitEl.getTotalLength();
      if (pitLen > 0) {
        const pPts: { x: number; y: number }[] = [];
        for (let i = 0; i < PIT_SAMPLE_COUNT; i++) {
          const p = pitEl.getPointAtLength((i / PIT_SAMPLE_COUNT) * pitLen);
          pPts.push({ x: p.x, y: p.y });
        }
        setSampledPitPoints(pPts);
      }
    } else {
      setSampledPitPoints([]);
    }
  }, [circuit.id, circuit.svg.trackPath, circuit.svg.pitPath]);

  const { svg } = circuit;

  const getPoint = (
    progress: number,
    inPit?: boolean,
    pitProgress?: number,
    lateralOffset?: number
  ) => {
    if (inPit && sampledPitPoints.length > 0) {
      const pNorm = Math.max(0, Math.min(1, pitProgress ?? 0.5));
      const idx = Math.min(
        sampledPitPoints.length - 1,
        Math.floor(pNorm * (sampledPitPoints.length - 1))
      );
      return sampledPitPoints[idx];
    }
    if (sampledPoints.length === 0) {
      return { x: svg.startLine.x1, y: svg.startLine.y1 };
    }
    const n = sampledPoints.length;
    const norm = ((progress % 1) + 1) % 1;
    const idx = Math.floor(norm * n) % n;
    const base = sampledPoints[idx];
    if (!lateralOffset || Math.abs(lateralOffset) < 0.05) {
      return base;
    }
    const prev = sampledPoints[(idx - 1 + n) % n];
    const next = sampledPoints[(idx + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    // Normal derecha coherente con el mundo 3D: (-ty, tx)
    const nx = -ty / tLen;
    const ny = tx / tLen;
    const svgShift = Math.max(-8.5, Math.min(8.5, lateralOffset * 1.9));
    return { x: base.x + nx * svgShift, y: base.y + ny * svgShift };
  };

  // Dibujar primero rivales y encima los pilotos del jugador
  const sortedCars = [...cars].sort((a, b) => Number(Boolean(a.isPlayer)) - Number(Boolean(b.isPlayer)));

  return (
    <svg
      viewBox="0 0 640 280"
      className={className}
      role="img"
      aria-label={`Trazado del circuito ${circuit.name}`}
    >
      <defs>
        <filter id={`track-glow-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id={`asphalt-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2b2b3b" />
          <stop offset="100%" stopColor="#1b1b26" />
        </linearGradient>
      </defs>

      {/* Fondo de cuadrícula técnica sutil en modo completo */}
      {!compact && (
        <g opacity="0.14" stroke="#00dce3" strokeWidth="0.6">
          <line x1="40" y1="70" x2="600" y2="70" strokeDasharray="3 6" />
          <line x1="40" y1="140" x2="600" y2="140" strokeDasharray="3 6" />
          <line x1="40" y1="210" x2="600" y2="210" strokeDasharray="3 6" />
          <line x1="160" y1="24" x2="160" y2="256" strokeDasharray="3 6" />
          <line x1="320" y1="24" x2="320" y2="256" strokeDasharray="3 6" />
          <line x1="480" y1="24" x2="480" y2="256" strokeDasharray="3 6" />
        </g>
      )}

      {/* Carril de boxes (Pit Lane) */}
      {!compact && (
        <path
          ref={pitRef}
          d={svg.pitPath}
          fill="none"
          stroke="#475569"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="4 2"
          opacity="0.82"
        />
      )}

      {/* Halo / escapatoria exterior de pista */}
      <path
        d={svg.trackPath}
        fill="none"
        stroke="#0a0a12"
        strokeWidth={compact ? 26 : 31}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Borde exterior tipo piano sutil */}
      <path
        d={svg.trackPath}
        fill="none"
        stroke="#3c3c4f"
        strokeWidth={compact ? 21 : 25}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Capa principal de asfalto */}
      <path
        ref={pathRef}
        d={svg.trackPath}
        fill="none"
        stroke={`url(#asphalt-${uid})`}
        strokeWidth={compact ? 15 : 19}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Trazada ideal de telemetría */}
      <path
        d={svg.trackPath}
        fill="none"
        stroke="#00dce3"
        strokeOpacity={compact ? 0.45 : 0.32}
        strokeWidth={compact ? 2 : 1.75}
        strokeDasharray={compact ? undefined : '5 5'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Zonas DRS resaltadas en cian neón */}
      {svg.drsPaths.map((d, i) => (
        <path
          key={`${circuit.id}-drs-${i}`}
          d={d}
          fill="none"
          stroke="#00f7ff"
          strokeWidth={compact ? 4 : 5}
          strokeLinecap="round"
          opacity="0.9"
          filter={compact ? undefined : `url(#track-glow-${uid})`}
        />
      ))}

      {/* Paso elevado en puente (Suzuka figura en 8) */}
      {svg.bridgeOverlayPath && (
        <g>
          <path
            d={svg.bridgeOverlayPath}
            fill="none"
            stroke="#0a0a12"
            strokeWidth={compact ? 25 : 29}
            strokeLinecap="round"
          />
          <path
            d={svg.bridgeOverlayPath}
            fill="none"
            stroke="#3c3c4f"
            strokeWidth={compact ? 21 : 25}
            strokeLinecap="round"
          />
          <path
            d={svg.bridgeOverlayPath}
            fill="none"
            stroke={`url(#asphalt-${uid})`}
            strokeWidth={compact ? 15 : 19}
            strokeLinecap="round"
          />
          <path
            d={svg.bridgeOverlayPath}
            fill="none"
            stroke="#00dce3"
            strokeOpacity="0.45"
            strokeWidth="1.75"
            strokeDasharray="5 5"
          />
        </g>
      )}

      {/* Línea de salida / meta */}
      <line
        x1={svg.startLine.x1}
        y1={svg.startLine.y1}
        x2={svg.startLine.x2}
        y2={svg.startLine.y2}
        stroke="#ffffff"
        strokeWidth={compact ? 3 : 3.5}
      />
      <line
        x1={svg.startLine.x1}
        y1={svg.startLine.y1}
        x2={svg.startLine.x2}
        y2={svg.startLine.y2}
        stroke="#e00600"
        strokeWidth={compact ? 3 : 3.5}
        strokeDasharray="3 3"
      />

      {/* Flecha de sentido de giro */}
      {!compact && (
        <g
          transform={`translate(${svg.directionArrow.x}, ${svg.directionArrow.y}) rotate(${svg.directionArrow.angle})`}
        >
          <polygon points="-7,-5 8,0 -7,5 -3,0" fill="#00f7ff" />
        </g>
      )}

      {/* Marcadores de sector y curvas notables */}
      {!compact && showDetails && (
        <g>
          {svg.sectorMarkers.map((s) => (
            <g key={s.label} transform={`translate(${s.x}, ${s.y})`}>
              <rect
                x="-11"
                y="-8"
                width="22"
                height="14"
                rx="2"
                fill="#12121d"
                stroke="#00dce3"
                strokeOpacity="0.6"
                strokeWidth="1"
              />
              <text
                x="0"
                y="2"
                textAnchor="middle"
                fill="#00f7ff"
                fontSize="8.5"
                fontFamily="JetBrains Mono"
                fontWeight="700"
              >
                {s.label}
              </text>
            </g>
          ))}

          {svg.keyCorners.map((c) => (
            <text
              key={c.name}
              x={c.x}
              y={c.y}
              textAnchor="middle"
              fill="#b9caca"
              fontSize="9"
              fontFamily="Rajdhani"
              fontWeight="600"
              opacity="0.88"
            >
              {c.name}
            </text>
          ))}
        </g>
      )}

      {/* Coches animados siguiendo la longitud real del trazado */}
      {sampledPoints.length > 0 &&
        sortedCars.map((car) => {
          const pt = getPoint(car.progress, car.inPit, car.pitProgress, car.lateralOffset);
          const r = car.radius ?? (car.isPlayer ? 9.5 : 6.5);
          return (
            <g key={car.id}>
              {(car.glow || car.isPlayer) && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r + 4.5}
                  fill="none"
                  stroke={car.color}
                  strokeWidth="1.6"
                  opacity="0.7"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={car.color}
                stroke={car.isPlayer ? '#ffffff' : '#0f172a'}
                strokeWidth={car.isPlayer ? '2' : '1.4'}
              />
              {typeof car.positionNumber === 'number' && (
                <text
                  x={pt.x}
                  y={pt.y + 3}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={car.isPlayer ? '8.5' : '7'}
                  fontFamily="JetBrains Mono"
                  fontWeight="800"
                >
                  {car.positionNumber}
                </text>
              )}
              {car.label && (
                <g transform={`translate(${pt.x + r + 5}, ${pt.y - 4})`}>
                  <rect
                    x="-2"
                    y="-9"
                    width={car.label.length * 6.2 + 8}
                    height="13"
                    rx="2"
                    fill="#0b0e18"
                    fillOpacity="0.9"
                    stroke={car.isPlayer ? car.color : '#334155'}
                    strokeWidth="0.8"
                  />
                  <text
                    x="2"
                    y="1"
                    fill="#ffffff"
                    fontSize="9"
                    fontFamily="Orbitron"
                    fontWeight="700"
                  >
                    {car.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}
    </svg>
  );
}
