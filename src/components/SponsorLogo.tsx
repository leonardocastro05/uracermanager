import React from 'react';

interface SponsorLogoProps {
  brandName: string;
  size?: number;
  className?: string;
}

interface BrandVisual {
  primary: string;
  secondary: string;
  bg: string;
  code: string;
  shape: 'shield' | 'bolt' | 'wing' | 'ring' | 'hex' | 'prism';
}

const BRAND_CATALOG: Record<string, BrandVisual> = {
  'Taller Ibérico Motorsport': {
    primary: '#f97316',
    secondary: '#fde047',
    bg: '#1c120d',
    code: 'TI',
    shape: 'shield',
  },
  'Lubricantes Veloce': {
    primary: '#ef4444',
    secondary: '#facc15',
    bg: '#1f0d10',
    code: 'VL',
    shape: 'prism',
  },
  'Baterías Norte': {
    primary: '#22d3ee',
    secondary: '#38bdf8',
    bg: '#091824',
    code: 'BN',
    shape: 'bolt',
  },
  'Café Circuito': {
    primary: '#d97706',
    secondary: '#fef3c7',
    bg: '#1c140c',
    code: 'CC',
    shape: 'ring',
  },
  'Frenos Solís': {
    primary: '#dc2626',
    secondary: '#cbd5e1',
    bg: '#1b0d12',
    code: 'FS',
    shape: 'ring',
  },
  'Transportes Atlas': {
    primary: '#3b82f6',
    secondary: '#93c5fd',
    bg: '#0b1426',
    code: 'TA',
    shape: 'wing',
  },
  'VoltCore Energy': {
    primary: '#a3e635',
    secondary: '#22d3ee',
    bg: '#101d0c',
    code: 'VC',
    shape: 'bolt',
  },
  'Chronos Aero Watches': {
    primary: '#f59e0b',
    secondary: '#fde68a',
    bg: '#18140b',
    code: 'CA',
    shape: 'ring',
  },
  'Kinetix Cloud Systems': {
    primary: '#38bdf8',
    secondary: '#818cf8',
    bg: '#0b1326',
    code: 'KX',
    shape: 'hex',
  },
  'Solvex Synthetic Fuels': {
    primary: '#10b981',
    secondary: '#6ee7b7',
    bg: '#091c15',
    code: 'SX',
    shape: 'prism',
  },
  'Helios Solar Grids': {
    primary: '#fbbf24',
    secondary: '#fb923c',
    bg: '#1e160a',
    code: 'HS',
    shape: 'hex',
  },
  'Nordic Carbon Works': {
    primary: '#94a3b8',
    secondary: '#00f7ff',
    bg: '#0f141d',
    code: 'NC',
    shape: 'shield',
  },
  'Aetherion Quantum Tech': {
    primary: '#c084fc',
    secondary: '#38bdf8',
    bg: '#150e28',
    code: 'AQ',
    shape: 'hex',
  },
  'Vanguard Global Banking': {
    primary: '#e2e8f0',
    secondary: '#fbbf24',
    bg: '#111622',
    code: 'VG',
    shape: 'shield',
  },
  'Orion Aerospace Group': {
    primary: '#00f7ff',
    secondary: '#60a5fa',
    bg: '#081324',
    code: 'OA',
    shape: 'wing',
  },
  'Sovereign Luxury Motors': {
    primary: '#eab308',
    secondary: '#fef08a',
    bg: '#1a1509',
    code: 'SL',
    shape: 'shield',
  },
  'Apex Prime Telecommunications': {
    primary: '#f43f5e',
    secondary: '#00f7ff',
    bg: '#1b0d17',
    code: 'AP',
    shape: 'prism',
  },
  'Zenith HyperCompute': {
    primary: '#06b6d4',
    secondary: '#a78bfa',
    bg: '#0a1423',
    code: 'ZH',
    shape: 'bolt',
  },
  // Patrocinadores Online
  'Paddock Spark': {
    primary: '#f59e0b',
    secondary: '#fde047',
    bg: '#1a1409',
    code: 'PS',
    shape: 'bolt',
  },
  'Apex Fuels': {
    primary: '#ef4444',
    secondary: '#38bdf8',
    bg: '#1a0e12',
    code: 'AF',
    shape: 'prism',
  },
  'Quantum Grid': {
    primary: '#00f7ff',
    secondary: '#818cf8',
    bg: '#0a1224',
    code: 'QG',
    shape: 'hex',
  },
  'Hyperion Cloud': {
    primary: '#a855f7',
    secondary: '#38bdf8',
    bg: '#140d24',
    code: 'HC',
    shape: 'wing',
  },
  'Stellar Motorsports': {
    primary: '#eab308',
    secondary: '#ffffff',
    bg: '#191408',
    code: 'SM',
    shape: 'shield',
  },
};

function getVisualForBrand(brandName: string): BrandVisual {
  const direct = BRAND_CATALOG[brandName];
  if (direct) return direct;

  let h = 5381;
  for (let i = 0; i < brandName.length; i++) {
    h = (h * 33) ^ brandName.charCodeAt(i);
  }
  const palette = [
    ['#00f7ff', '#38bdf8', '#081523'],
    ['#f59e0b', '#fde047', '#1a1408'],
    ['#10b981', '#6ee7b7', '#091b14'],
    ['#f43f5e', '#fb923c', '#1c0c14'],
    ['#a855f7', '#c4b5fd', '#150d26'],
  ];
  const pick = palette[Math.abs(h) % palette.length];
  const shapes: BrandVisual['shape'][] = ['shield', 'bolt', 'wing', 'ring', 'hex', 'prism'];
  const words = brandName.trim().split(/\s+/);
  const code =
    words.length >= 2
      ? `${words[0][0] ?? 'S'}${words[1][0] ?? 'P'}`.toUpperCase()
      : brandName.slice(0, 2).toUpperCase();

  return {
    primary: pick[0],
    secondary: pick[1],
    bg: pick[2],
    code,
    shape: shapes[Math.abs(h >> 3) % shapes.length],
  };
}

export function SponsorLogo({ brandName, size = 44, className = '' }: SponsorLogoProps) {
  const vis = getVisualForBrand(brandName || 'Sponsor');
  const uid = `sp-${brandName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-label={`Logo ${brandName}`}
    >
      <defs>
        <linearGradient id={`${uid}-g`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={vis.primary} />
          <stop offset="100%" stopColor={vis.secondary} />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="6" fill={vis.bg} stroke={vis.primary} strokeOpacity="0.45" strokeWidth="2" />
      <path d="M2 14 L14 2 M50 62 L62 50" stroke={vis.secondary} strokeOpacity="0.35" strokeWidth="2" />

      {vis.shape === 'shield' && (
        <path
          d="M32 10 L50 17 V32 C50 43.5 41.5 51 32 54 C22.5 51 14 43.5 14 32 V17 L32 10 Z"
          fill={vis.primary}
          fillOpacity="0.16"
          stroke={`url(#${uid}-g)`}
          strokeWidth="2.5"
        />
      )}

      {vis.shape === 'bolt' && (
        <polygon
          points="36,9 17,34 30,34 27,55 47,29 34,29"
          fill={vis.primary}
          fillOpacity="0.22"
          stroke={`url(#${uid}-g)`}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}

      {vis.shape === 'wing' && (
        <g stroke={`url(#${uid}-g)`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 22 H54 L46 31 H16 Z" fill={vis.primary} fillOpacity="0.2" />
          <path d="M17 37 H48 L41 45 H22 Z" fill={vis.secondary} fillOpacity="0.2" />
        </g>
      )}

      {vis.shape === 'ring' && (
        <g>
          <circle cx="32" cy="32" r="19" stroke={`url(#${uid}-g)`} strokeWidth="3" strokeDasharray="88 18" />
          <circle cx="32" cy="32" r="13" fill={vis.primary} fillOpacity="0.15" stroke={vis.secondary} strokeOpacity="0.5" strokeWidth="1.5" />
        </g>
      )}

      {vis.shape === 'hex' && (
        <polygon
          points="32,10 51,21 51,43 32,54 13,43 13,21"
          fill={vis.primary}
          fillOpacity="0.16"
          stroke={`url(#${uid}-g)`}
          strokeWidth="2.5"
        />
      )}

      {vis.shape === 'prism' && (
        <g>
          <polygon
            points="32,10 54,48 10,48"
            fill={vis.primary}
            fillOpacity="0.18"
            stroke={`url(#${uid}-g)`}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <line x1="18" y1="38" x2="46" y2="38" stroke={vis.secondary} strokeOpacity="0.65" strokeWidth="1.5" />
        </g>
      )}

      <text
        x="32"
        y="36.5"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="13.5"
        fontWeight="900"
        fontFamily="Orbitron, sans-serif"
        letterSpacing="0.06em"
      >
        {vis.code}
      </text>
    </svg>
  );
}
