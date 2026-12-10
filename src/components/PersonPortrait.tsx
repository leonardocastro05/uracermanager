import React from 'react';

export type PortraitRole = 'driver' | 'staff' | 'rival';

interface PersonPortraitProps {
  seedKey: string;
  role?: PortraitRole;
  teamColor?: string;
  size?: number;
  className?: string;
  variant?: 'card' | 'broadcast';
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SKIN_TONES = [
  { base: '#f4cbb2', shadow: '#dda687', highlight: '#fbe0ce' },
  { base: '#eab696', shadow: '#cf8e69', highlight: '#f6d0b7' },
  { base: '#d99b72', shadow: '#b8764c', highlight: '#ebb693' },
  { base: '#c28157', shadow: '#9c5d36', highlight: '#d89d76' },
  { base: '#8d583a', shadow: '#6b3e24', highlight: '#a76f4e' },
  { base: '#623a25', shadow: '#462616', highlight: '#7a4d34' },
  { base: '#f0c0a8', shadow: '#d69c82', highlight: '#fad9c8' },
];

const HAIR_COLORS = [
  '#191a21',
  '#2d2119',
  '#4f3220',
  '#7e532b',
  '#b88844',
  '#8c3c22',
  '#64748b',
  '#111319',
];

const EYE_COLORS = ['#1e293b', '#3b2416', '#255c47', '#265c8f', '#422c1b'];

const BG_TINTS = [
  ['#131b2e', '#0a0e19'],
  ['#15222c', '#0b1019'],
  ['#1e1a2b', '#0d0c16'],
  ['#1a2420', '#0c1210'],
];

export function PersonPortrait({
  seedKey,
  role = 'driver',
  teamColor = '#00dce3',
  size = 48,
  className = '',
  variant = 'card',
}: PersonPortraitProps) {
  const safeSeed = seedKey || 'Apex Pilot';
  const h1 = hashString(safeSeed);
  const h2 = hashString(`${safeSeed}:traits`);
  const h3 = hashString(`${safeSeed}:look`);

  const skin = SKIN_TONES[h1 % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[(h1 >>> 4) % HAIR_COLORS.length];
  const eyeColor = EYE_COLORS[(h2 >>> 2) % EYE_COLORS.length];
  const bg = BG_TINTS[(h2 >>> 6) % BG_TINTS.length];

  // Estilo de pelo (0..7) — permite que ocasionalmente dos perfiles compartan aire parecido
  const hairStyle = (h1 >>> 9) % 8;
  const facialHair = (h2 >>> 9) % 5; // 0-2 limpio, 3 barba corta, 4 bigote/perilla
  const hasGlasses = role === 'staff' ? (h3 % 3 === 0) : (h3 % 9 === 0);
  const hasHeadset = role === 'staff' && ((h3 >>> 3) % 2 === 0);
  const faceWidth = 24 + ((h2 >>> 12) % 4); // 24..27
  const browTilt = ((h3 >>> 6) % 3) - 1; // -1, 0, 1
  const smileType = (h3 >>> 9) % 3;

  const uid = `p-${(h1 % 99991).toString(36)}-${(h2 % 997).toString(36)}`;
  const suitSecondary = role === 'staff' ? '#1e293b' : '#111827';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={bg[0]} />
          <stop offset="100%" stopColor={bg[1]} />
        </linearGradient>
        <linearGradient id={`${uid}-suit`} x1="12" y1="54" x2="68" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={suitSecondary} />
          <stop offset="100%" stopColor="#090d16" />
        </linearGradient>
      </defs>

      {variant === 'card' && (
        <>
          <rect width="80" height="80" fill={`url(#${uid}-bg)`} />
          <path d="M0 62 L80 42 L80 80 L0 80 Z" fill={teamColor} fillOpacity="0.14" />
        </>
      )}

      {/* Hombros / Mono de competición o Polo técnico */}
      <path
        d="M11 80 C12 63 22 57 40 57 C58 57 68 63 69 80 Z"
        fill={`url(#${uid}-suit)`}
      />
      {/* Franjas laterales de equipo */}
      <path
        d="M15 80 C17 67 23 61 30 59 L33 65 L26 80 Z"
        fill={teamColor}
        fillOpacity={role === 'staff' ? 0.55 : 0.9}
      />
      <path
        d="M65 80 C63 67 57 61 50 59 L47 65 L54 80 Z"
        fill={teamColor}
        fillOpacity={role === 'staff' ? 0.55 : 0.9}
      />
      {/* Cuello del mono o camisa */}
      {role === 'staff' ? (
        <path d="M32 57 L40 66 L48 57 L45 55 L40 60 L35 55 Z" fill="#e2e8f0" fillOpacity="0.85" />
      ) : (
        <>
          <path d="M29 57 L40 65 L51 57 L49 54 L40 59 L31 54 Z" fill="#0f172a" stroke={teamColor} strokeWidth="1.2" />
          <rect x="39.2" y="64" width="1.6" height="16" fill="#94a3b8" fillOpacity="0.55" />
        </>
      )}

      {/* Cuello anatómico */}
      <path d="M33 46 L47 46 L48 60 C44 63 36 63 32 60 Z" fill={skin.shadow} />
      <path d="M35 46 L45 46 L46 57 C42 59 38 59 34 57 Z" fill={skin.base} />

      {/* Pelo trasero para estilos largos */}
      {hairStyle === 6 && (
        <path
          d="M23 28 C21 42 22 54 27 59 L53 59 C58 54 59 42 57 28 Z"
          fill={hairColor}
        />
      )}

      {/* Orejas */}
      <ellipse cx={40 - faceWidth * 0.52} cy="37" rx="3.1" ry="4.8" fill={skin.shadow} />
      <ellipse cx={40 + faceWidth * 0.52} cy="37" rx="3.1" ry="4.8" fill={skin.shadow} />

      {/* Cabeza y mandíbula */}
      <path
        d={`M ${40 - faceWidth * 0.5} 28
            C ${40 - faceWidth * 0.5} 15, ${40 + faceWidth * 0.5} 15, ${40 + faceWidth * 0.5} 28
            L ${40 + faceWidth * 0.48} 39
            C ${40 + faceWidth * 0.42} 49, ${40 + faceWidth * 0.22} 53.5, 40 53.5
            C ${40 - faceWidth * 0.22} 53.5, ${40 - faceWidth * 0.42} 49, ${40 - faceWidth * 0.48} 39 Z`}
        fill={skin.base}
      />
      {/* Sombra sutil lateral */}
      <path
        d={`M 40 18.5
            C ${40 + faceWidth * 0.48} 18.5, ${40 + faceWidth * 0.5} 26, ${40 + faceWidth * 0.48} 39
            C ${40 + faceWidth * 0.42} 49, ${40 + faceWidth * 0.2} 53.5, 40 53.5
            L 40 18.5 Z`}
        fill={skin.shadow}
        fillOpacity="0.16"
      />

      {/* Ojos y cejas */}
      <ellipse cx="34.2" cy="35" rx="2.6" ry="1.8" fill="#ffffff" />
      <ellipse cx="45.8" cy="35" rx="2.6" ry="1.8" fill="#ffffff" />
      <circle cx="34.3" cy="35" r="1.4" fill={eyeColor} />
      <circle cx="45.7" cy="35" r="1.4" fill={eyeColor} />
      <circle cx="34.7" cy="34.5" r="0.45" fill="#ffffff" />
      <circle cx="46.1" cy="34.5" r="0.45" fill="#ffffff" />

      <path
        d={`M30.5 ${31.5 + browTilt * 0.6} Q34.2 30.2 37.5 ${31.6 - browTilt * 0.5}`}
        stroke={hairColor}
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d={`M42.5 ${31.6 - browTilt * 0.5} Q45.8 30.2 49.5 ${31.5 + browTilt * 0.6}`}
        stroke={hairColor}
        strokeWidth="1.65"
        strokeLinecap="round"
      />

      {/* Nariz */}
      <path
        d="M40 35.5 L39.1 41.2 L41.2 41.6"
        stroke={skin.shadow}
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Barba / Bigote opcional */}
      {facialHair === 3 && (
        <path
          d={`M ${40 - faceWidth * 0.42} 40.5 C ${40 - faceWidth * 0.36} 50, ${40 - faceWidth * 0.16} 53.6, 40 53.6 C ${40 + faceWidth * 0.16} 53.6, ${40 + faceWidth * 0.36} 50, ${40 + faceWidth * 0.42} 40.5 C ${40 + faceWidth * 0.3} 45.2, ${40 + faceWidth * 0.14} 46, 40 46 C ${40 - faceWidth * 0.14} 46, ${40 - faceWidth * 0.3} 45.2, ${40 - faceWidth * 0.42} 40.5 Z`}
          fill={hairColor}
          fillOpacity="0.42"
        />
      )}
      {facialHair === 4 && (
        <path
          d="M35.2 44.2 Q40 42.5 44.8 44.2 Q40 45.1 35.2 44.2 Z"
          fill={hairColor}
          fillOpacity="0.82"
        />
      )}

      {/* Boca */}
      {smileType === 0 && (
        <path d="M36 46 Q40 48.2 44 46" stroke="#7c3e32" strokeWidth="1.4" strokeLinecap="round" />
      )}
      {smileType === 1 && (
        <path d="M36.5 46.2 Q40 46.8 43.5 46.2" stroke="#7c3e32" strokeWidth="1.4" strokeLinecap="round" />
      )}
      {smileType === 2 && (
        <path d="M35.8 45.5 Q40 49 44.2 45.5 Z" fill="#ffffff" stroke="#7c3e32" strokeWidth="0.9" />
      )}

      {/* Gafas técnicas */}
      {hasGlasses && (
        <g stroke="#cbd5e1" strokeWidth="1.25" fill="rgba(56,189,248,0.08)">
          <rect x="29.6" y="32.1" width="9" height="6" rx="1.4" />
          <rect x="41.4" y="32.1" width="9" height="6" rx="1.4" />
          <line x1="38.6" y1="34.8" x2="41.4" y2="34.8" />
        </g>
      )}

      {/* Peinados */}
      {hairStyle === 0 && (
        <path
          d="M27 29 C26 16, 35 12, 42 13 C51 14, 54 20, 53 29 C50 23, 44 21, 38 22 C32 23, 29 25, 27 29 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 1 && (
        <path
          d="M27 30 C26 15, 36 10, 46 13 C53 15, 55 22, 53 30 C50 22, 41 19, 31 23 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 2 && (
        <path
          d="M26 30 C24 18, 30 12, 40 12 C50 12, 56 18, 54 30 C51 24, 47 23, 43 24 C39 22, 34 22, 26 30 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 3 && (
        <path
          d="M28 29 C28 19, 33 14, 40 14 C47 14, 52 19, 52 29 C49 23, 45 21, 40 21 C35 21, 31 23, 28 29 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 4 && (
        <path
          d="M27 27 C27 17, 33 13, 40 13 C47 13, 53 17, 53 27 C49 22, 31 22, 27 27 Z"
          fill={hairColor}
          fillOpacity="0.88"
        />
      )}
      {hairStyle === 5 && (
        <path
          d="M26 30 C25 14, 34 11, 43 11 C52 11, 55 19, 53 30 C49 24, 44 20, 39 21 C34 21, 30 24, 26 30 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 6 && (
        <path
          d="M26 31 C26 15, 34 12, 40 12 C46 12, 54 15, 54 31 C49 23, 44 20, 40 22 C36 20, 31 23, 26 31 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 7 && (
        /* Rapado / casi calvo deportivo */
        <path
          d="M28 28 C29 19, 34 16, 40 16 C46 16, 51 19, 52 28 C48 22, 32 22, 28 28 Z"
          fill={hairColor}
          fillOpacity="0.32"
        />
      )}

      {/* Casco de radio para ingenieros/mecánicos */}
      {hasHeadset && (
        <g>
          <path d="M25.5 34 C25.5 21, 32 14, 40 14 C48 14, 54.5 21, 54.5 34" stroke="#64748b" strokeWidth="2.1" />
          <rect x="24" y="32.5" width="3.5" height="7" rx="1.5" fill="#0f172a" stroke={teamColor} strokeWidth="1" />
          <path d="M26 38 Q29 45 36 46" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="36.5" cy="46" r="1.2" fill={teamColor} />
        </g>
      )}
    </svg>
  );
}
