import React, { useMemo, useState } from 'react';
import { DISCIPLINES_CONFIG, DIFFICULTIES } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { DifficultyId, DisciplineId } from '../types';

interface CustomStoryModalProps {
  open: boolean;
  onClose: () => void;
}

const AI_PRESETS = [
  { offset: -6, label: 'Muy fácil' },
  { offset: -3, label: 'Fácil' },
  { offset: 0, label: 'Equilibrada' },
  { offset: 3, label: 'Exigente' },
  { offset: 6, label: 'Experto' },
  { offset: 9, label: 'Leyenda' },
];

function getAiLabel(offset: number): string {
  if (offset <= -5) return 'Muy fácil';
  if (offset <= -2) return 'Fácil';
  if (offset <= 1) return 'Equilibrada';
  if (offset <= 4) return 'Exigente';
  if (offset <= 7) return 'Experto';
  return 'Leyenda';
}

export function CustomStoryModal({ open, onClose }: CustomStoryModalProps) {
  const {
    account,
    story,
    startCustomStory,
    startCustomStoryCheckout,
    showToast,
  } = useGame();

  const unlocked = Boolean(account.customStoryUnlocked);

  // Stripe unlock state
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Builder state
  const [teamName, setTeamName] = useState('Mi Escudería Custom');
  const [discipline, setDiscipline] = useState<DisciplineId>('monoplazas');
  const [startingTierIndex, setStartingTierIndex] = useState(0);
  const [startingBudgetM, setStartingBudgetM] = useState(35);
  const [aiSkillOffset, setAiSkillOffset] = useState(0);
  const [baseDifficulty, setBaseDifficulty] = useState<DifficultyId>('desafiante');
  const [startingMoral, setStartingMoral] = useState(70);
  const [startingReputation, setStartingReputation] = useState(50);

  const discConfig = DISCIPLINES_CONFIG[discipline];
  const tiers = useMemo(() => discConfig?.tiers ?? [], [discConfig]);

  if (!open) return null;

  const handleRequestCheckout = async () => {
    setCheckoutUrl(null);
    setCheckoutError(null);
    setCheckoutLoading(true);
    try {
      const res = await startCustomStoryCheckout();
      if (res.ok && res.alreadyUnlocked) {
        showToast('Tu cuenta ya tiene "Diseña tu historia" desbloqueado.');
        return;
      }
      if (res.ok && res.url) {
        setCheckoutUrl(res.url);
      } else {
        setCheckoutError(res.error || 'No se pudo iniciar la pasarela Stripe.');
      }
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    startCustomStory({
      teamName: teamName.trim() || 'Mi Escudería Custom',
      discipline,
      startingTierIndex: Math.min(startingTierIndex, Math.max(0, tiers.length - 1)),
      startingBudgetM,
      aiSkillOffset,
      baseDifficulty,
      startingMoral,
      startingReputation,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white/95 backdrop-blur-xl border border-white shadow-[0_28px_70px_rgba(15,23,42,0.35)] text-slate-900 font-store my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-gradient-to-r from-amber-50 via-white to-sky-50">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined text-2xl">auto_stories</span>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
                {unlocked ? 'Desbloqueado para siempre' : 'Expansión opcional · Pago único'}
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                Diseña tu historia
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
            aria-label="Cerrar Diseña tu historia"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {!unlocked ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
              Crea tu propio universo de competición sin restricciones: elige el nombre de tu
              escudería, la disciplina, la categoría inicial, tu presupuesto de partida, el nivel
              exacto de la IA y las reglas económicas.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  icon: 'account_balance_wallet',
                  title: 'Presupuesto libre',
                  desc: 'Arranca desde 1M € como equipo humilde o hasta 250M € como gigante.',
                },
                {
                  icon: 'psychology',
                  title: 'Dificultad de la IA',
                  desc: 'Ajusta el ritmo rival desde Muy fácil (-6) hasta Leyenda (+9).',
                },
                {
                  icon: 'emoji_events',
                  title: 'Categoría y división',
                  desc: 'Empieza directamente en Monoplazas, GT o Resistencia en la división que quieras.',
                },
                {
                  icon: 'tune',
                  title: 'Moral, reputación y reglas',
                  desc: 'Configura la exigencia económica y el prestigio inicial de tu proyecto.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-3.5 bg-slate-50 border border-slate-200/90 flex gap-3 items-start"
                >
                  <span className="material-symbols-outlined text-amber-600 text-xl shrink-0">
                    {item.icon}
                  </span>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-gradient-to-r from-emerald-50 to-sky-50 border border-emerald-200">
              <div>
                <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide block">
                  Pago único seguro con Stripe
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">3,99 €</span>
                  <span className="text-xs text-slate-600 font-medium">
                    Acceso permanente en tu cuenta
                  </span>
                </div>
              </div>

              {checkoutUrl ? (
                <a
                  href={checkoutUrl}
                  target="_top"
                  rel="noopener noreferrer"
                  className="px-6 py-3 min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs tracking-wide inline-flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-lg">credit_card</span>
                  Pagar 3,99 € en Stripe
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleRequestCheckout}
                  disabled={checkoutLoading}
                  className="px-6 py-3 min-h-[44px] bg-amber-500 hover:bg-amber-400 disabled:opacity-65 text-slate-950 font-extrabold text-xs tracking-wide inline-flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-lg">lock_open</span>
                  {checkoutLoading ? 'Preparando Stripe...' : 'Desbloquear por 3,99 €'}
                </button>
              )}
            </div>

            {checkoutError && (
              <div className="p-3 bg-rose-50 border border-rose-300 text-xs font-medium text-rose-800">
                {checkoutError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                Ahora no
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleStart} className="p-6 space-y-5 overflow-y-auto">
            {story && (
              <div className="p-3 bg-amber-50 border border-amber-300 text-xs text-amber-900 font-medium flex items-center gap-2">
                <span className="material-symbols-outlined text-base text-amber-600 shrink-0">
                  warning
                </span>
                Iniciar una historia personalizada reemplazará tu campaña guardada actual.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-bold text-slate-700">Nombre de tu escudería</span>
                <input
                  type="text"
                  maxLength={32}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Ej. Helios Motorsport"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 focus:border-sky-500 focus:outline-none text-sm font-semibold text-slate-900"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Disciplina</span>
                <select
                  value={discipline}
                  onChange={(e) => {
                    const next = e.target.value as DisciplineId;
                    setDiscipline(next);
                    setStartingTierIndex(0);
                  }}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 focus:border-sky-500 focus:outline-none text-sm font-semibold text-slate-900"
                >
                  <option value="monoplazas">Monoplazas</option>
                  <option value="gt">GT y Turismos</option>
                  <option value="resistencia">Resistencia</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Categoría inicial</span>
                <select
                  value={Math.min(startingTierIndex, Math.max(0, tiers.length - 1))}
                  onChange={(e) => setStartingTierIndex(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 focus:border-sky-500 focus:outline-none text-sm font-semibold text-slate-900"
                >
                  {tiers.map((t, idx) => (
                    <option key={t.name} value={idx}>
                      Div. {idx + 1} · {t.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Presupuesto */}
            <div className="space-y-2 p-4 bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Presupuesto inicial</span>
                <span className="text-sm font-black text-emerald-700 tabular-nums">
                  {startingBudgetM}M €
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={250}
                step={1}
                value={startingBudgetM}
                onChange={(e) => setStartingBudgetM(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                <span>Supervivencia (1M €)</span>
                <span>Equilibrado (35M €)</span>
                <span>Magnate (250M €)</span>
              </div>
            </div>

            {/* Dificultad de la IA */}
            <div className="space-y-2 p-4 bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Dificultad de la IA en pista</span>
                <span className="text-sm font-black text-sky-700 tabular-nums">
                  {getAiLabel(aiSkillOffset)} ({aiSkillOffset >= 0 ? `+${aiSkillOffset}` : aiSkillOffset})
                </span>
              </div>
              <input
                type="range"
                min={-8}
                max={10}
                step={1}
                value={aiSkillOffset}
                onChange={(e) => setAiSkillOffset(Number(e.target.value))}
                className="w-full accent-sky-600 cursor-pointer"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {AI_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setAiSkillOffset(p.offset)}
                    className={`px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition-colors ${
                      aiSkillOffset === p.offset
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Reglas / Economía */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">
                Exigencia económica y de objetivos
              </span>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((d) => {
                  const active = baseDifficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setBaseDifficulty(d.id)}
                      className={`p-2.5 border text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 text-slate-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:border-amber-400'
                      }`}
                    >
                      <span className="text-xs font-extrabold block">{d.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Moral y reputación */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span>Moral inicial</span>
                  <span className="tabular-nums text-sky-700">{startingMoral}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={startingMoral}
                  onChange={(e) => setStartingMoral(Number(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span>Reputación inicial</span>
                  <span className="tabular-nums text-amber-700">{startingReputation}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  step={5}
                  value={startingReputation}
                  onChange={(e) => setStartingReputation(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 min-h-[42px] bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-base">rocket_launch</span>
                Crear y empezar historia
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
