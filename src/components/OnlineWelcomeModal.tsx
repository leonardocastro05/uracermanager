import React, { useState } from 'react';

type WelcomeLangView = 'both' | 'es' | 'en';

interface GuideItem {
  icon: string;
  accent: string;
  titleEs: string;
  bodyEs: string;
  titleEn: string;
  bodyEn: string;
}

const GUIDE_ITEMS: GuideItem[] = [
  {
    icon: 'groups',
    accent: 'text-sky-600 bg-sky-50 border-sky-200',
    titleEs: '100% Jugadores Reales',
    bodyEs: 'Sin bots, cuentas fantasma ni relleno. Todas las ligas, parrillas y clasificaciones son de mánagers reales.',
    titleEn: '100% Real Players',
    bodyEn: 'No bots, ghost accounts, or fake entries. Every league, grid, and ranking is made of real managers.',
  },
  {
    icon: 'schedule',
    accent: 'text-amber-600 bg-amber-50 border-amber-200',
    titleEs: 'Ligas con Horario Fijo',
    bodyEs: 'Crea una liga o únete a una pública (máximo 1 a la vez). Las carreras arrancan únicamente a la hora fijada, mostrada en tu hora local. El lobby abre 10 minutos antes.',
    titleEn: 'Fixed-Schedule Leagues',
    bodyEn: 'Create a league or join a public one (1 at a time). Races run only at the scheduled time, shown in your local time zone. The lobby opens 10 minutes before start.',
  },
  {
    icon: 'dns',
    accent: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    titleEs: 'Servidor en Vivo y Ausencias',
    bodyEs: 'El servidor simula la carrera para todos por igual. Se necesitan al menos 2 jugadores reales o la ronda se cancela. Si no puedes conectar, tu coche corre con tu estrategia base.',
    titleEn: 'Live Server & Absences',
    bodyEn: 'The server simulates the exact same race for everyone. At least 2 real players are required or the round is cancelled. If you miss the start, your car runs your default strategy.',
  },
  {
    icon: 'tune',
    accent: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    titleEs: 'Preparación y Estrategia',
    bodyEs: 'Prepara tu reglaje, práctica y qualy antes del lobby. Mejora coche, piloto y Sede Central. En carrera controla ritmo, boxes, neumáticos y combustible en tiempo real.',
    titleEn: 'Preparation & Live Strategy',
    bodyEn: 'Dial in setup, practice, and qualifying before the lobby opens. Upgrade your car, driver, and HQ. During races, control pace, pit stops, tyres, and fuel in real time.',
  },
];

export function OnlineWelcomeModal({
  username,
  onClose,
}: {
  username?: string;
  onClose: () => void;
}) {
  const [langView, setLangView] = useState<WelcomeLangView>('both');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-welcome-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white/95 backdrop-blur-xl border border-sky-200 shadow-[0_24px_70px_rgba(15,23,42,0.3)] font-store text-slate-900 overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="bg-gradient-to-r from-sky-600 via-sky-700 to-slate-900 text-white px-5 sm:px-7 py-5 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300 block">
              Bienvenido al Paddock Online · Welcome to Online Mode
            </span>
            <h2
              id="online-welcome-title"
              className="text-xl sm:text-2xl font-extrabold leading-tight"
            >
              {username ? `¡Hola, ${username}! / Hi, ${username}!` : 'Modo Online · Online Mode'}
            </h2>
            <p className="text-xs sm:text-sm text-sky-100 max-w-2xl">
              {langView !== 'en' && (
                <span>
                  Primera vez en el multijugador oficial. Así funciona tu temporada.
                </span>
              )}
              {langView === 'both' && <span className="mx-2 text-sky-300">|</span>}
              {langView !== 'es' && (
                <span>
                  Your first time in official multiplayer. Here is how it works.
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex bg-slate-950/40 border border-white/20 p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: 'both', label: 'ES + EN' },
                  { id: 'es', label: 'ES' },
                  { id: 'en', label: 'EN' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLangView(opt.id)}
                  className={`px-2.5 py-1 cursor-pointer transition-colors ${
                    langView === opt.id
                      ? 'bg-white text-slate-900'
                      : 'text-sky-100 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar bienvenida / Close welcome"
              className="p-1.5 bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg block">close</span>
            </button>
          </div>
        </div>

        {/* Contenido bilingüe */}
        <div className="p-5 sm:p-7 space-y-5 max-h-[68vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {GUIDE_ITEMS.map((item) => (
              <div
                key={item.icon}
                className="bg-white border border-slate-200 p-4 flex items-start gap-3.5 shadow-sm"
              >
                <div
                  className={`w-10 h-10 border flex items-center justify-center shrink-0 ${item.accent}`}
                >
                  <span className="material-symbols-outlined text-xl">{item.icon}</span>
                </div>
                <div className="space-y-2 min-w-0 text-xs leading-relaxed">
                  {langView !== 'en' && (
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {item.titleEs}
                      </h3>
                      <p className="text-slate-600 mt-0.5">{item.bodyEs}</p>
                    </div>
                  )}
                  {langView === 'both' && (
                    <div className="border-t border-slate-100 pt-2" />
                  )}
                  {langView !== 'es' && (
                    <div>
                      <h3 className="text-sm font-extrabold text-sky-900">
                        {item.titleEn}
                      </h3>
                      <p className="text-slate-600 mt-0.5">{item.bodyEn}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Nota rápida sobre las secciones */}
          <div className="bg-sky-50 border border-sky-200 px-4 py-3 text-xs text-sky-950 space-y-1">
            {langView !== 'en' && (
              <p>
                <strong>Consejo rápido:</strong> Empieza en la pestaña{' '}
                <strong>Liga</strong> para unirte o crear la tuya, y usa el botón{' '}
                <strong>?</strong> en la barra superior si quieres volver a ver esta guía.
              </p>
            )}
            {langView !== 'es' && (
              <p>
                <strong>Quick tip:</strong> Start in the <strong>Liga</strong> tab to join or
                create yours, and click the <strong>?</strong> button in the top bar anytime
                to reopen this guide.
              </p>
            )}
          </div>
        </div>

        {/* Pie */}
        <div className="px-5 sm:px-7 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-slate-500">
            uRacer Manager · Online Leagues
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-sm transition-colors"
          >
            {langView === 'es'
              ? '¡Entendido, vamos a pista!'
              : langView === 'en'
                ? 'Got it, let’s race!'
                : '¡Entendido! / Got it!'}
          </button>
        </div>
      </div>
    </div>
  );
}
