import React, { useState } from 'react';
import { ASSETS } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { ImageWithFallback } from './ImageWithFallback';
import { MainHeader } from './MainHeader';

export function MainMenuScreen() {
  const {
    story,
    account,
    setView,
    continueStory,
    deleteStoryAndRestart,
    getAdminStatus,
    claimAdminAccess,
  } = useGame();

  const isOnlineUnlocked = Boolean(account.isAdmin);

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [adminStatus, setAdminStatus] = useState<{
    hasAdmin: boolean;
    envPasscodeConfigured: boolean;
    envUsernameRequired: boolean;
    isAdmin: boolean;
  } | null>(null);
  const [secretInput, setSecretInput] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claiming, setClaiming] = useState(false);

  const handleOnlineCardAction = async () => {
    if (isOnlineUnlocked) {
      setView('online_mode');
      return;
    }
    setClaimError('');
    setSecretInput('');
    setAdminModalOpen(true);
    setStatusLoading(true);
    const st = await getAdminStatus();
    setAdminStatus(st);
    setStatusLoading(false);
  };

  const handleAdminClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminStatus) return;
    setClaimError('');
    setClaiming(true);
    const res = await claimAdminAccess(
      adminStatus.envPasscodeConfigured
        ? { passcode: secretInput }
        : { currentPassword: secretInput }
    );
    setClaiming(false);
    if (!res.ok) {
      setClaimError(res.error ?? 'No se pudo validar el acceso Admin.');
      return;
    }
    setAdminModalOpen(false);
    setSecretInput('');
    setView('online_mode');
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
      <MainHeader />

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-3 sm:px-8 py-5 sm:py-12 flex flex-col justify-center gap-5 sm:gap-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
          <div>
            <p className="font-label-caps text-[10px] sm:text-xs text-primary-fixed-dim tracking-[3px] mb-1.5 sm:mb-2">
              SELECCIÓN PRINCIPAL DEL PADDOCK
            </p>
            <h1 className="font-display-lg text-2xl sm:text-5xl text-primary uppercase">
              Elige tu modalidad
            </h1>
          </div>
          <p className="font-body-base text-on-surface-variant max-w-md text-sm sm:text-base">
            Tu perfil de escudería (<span className="font-data-mono text-primary">NVL {account.level}</span> ·{' '}
            <span className="font-data-mono text-primary-fixed-dim">{account.xp} XP</span>) guarda tu
            trayectoria y evolución técnica en el servidor.
          </p>
        </div>

        {/* Dos tarjetas principales: Modo Historia (Offline) y Modo Online */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* MODO HISTORIA / OFFLINE */}
          <section className="glass-panel relative overflow-hidden min-h-[320px] sm:min-h-[440px] flex flex-col justify-end border border-outline-variant/50 hover:border-primary-fixed-dim/80 transition-all group">
            <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
              <ImageWithFallback
                src={ASSETS.storyCardBg}
                alt="Modo Historia - Bandera roja al atardecer"
                className="w-full h-full object-cover"
                fallbackIcon="history_edu"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090a0f] via-[#0f1016]/82 to-[#0f1016]/25" />
            </div>

            <div className="relative z-10 p-5 sm:p-8 space-y-4 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                <span className="font-label-caps text-[10px] tracking-[0.2em] text-primary-fixed-dim">
                  CAMPAÑA OFFLINE · GESTIÓN DE ESCUDERÍA
                </span>
                {story && (
                  <span className="font-data-mono text-[11px] sm:text-xs text-primary">
                    ACTIVA · €{story.budgetM.toFixed(1)}M · {story.racesCompleted} GP
                  </span>
                )}
              </div>

              <div>
                <h2 className="font-display-lg text-2xl sm:text-4xl text-white uppercase">
                  Modo Historia
                </h2>
                <p className="font-body-base text-on-surface-variant text-sm sm:text-base mt-1.5 sm:mt-2 max-w-xl">
                  Revive el prólogo de cada disciplina, toma las riendas de una escudería en crisis
                  en 2026 desde tu Tablet, negocia en tu despacho, gestiona el Cuartel General 3D y
                  domina cada práctica hasta la carrera.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 sm:gap-3 pt-1">
                {story ? (
                  <>
                    <button
                      type="button"
                      onClick={continueStory}
                      className="flex-1 min-w-[180px] min-h-[44px] py-3 sm:py-3.5 px-5 sm:px-6 bg-primary-fixed-dim text-on-primary font-headline-md text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer"
                    >
                      CARGAR HISTORIA GUARDADA
                    </button>
                    <button
                      type="button"
                      onClick={deleteStoryAndRestart}
                      className="w-full sm:w-auto min-h-[44px] py-3 sm:py-3.5 px-5 bg-[#090a0f]/85 border border-secondary-container/70 text-secondary font-label-caps text-xs hover:bg-secondary-container/20 transition-colors cursor-pointer"
                    >
                      ELIMINAR Y REINICIAR
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView('category_select')}
                    className="w-full sm:w-auto min-h-[44px] py-3.5 px-8 bg-secondary-container text-on-secondary-container font-headline-md text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer"
                  >
                    COMENZAR MODO HISTORIA
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* MODO ONLINE (BLOQUEADO PARA JUGADORES, ACCESIBLE PARA ADMIN) */}
          <section
            className={`glass-panel relative overflow-hidden min-h-[320px] sm:min-h-[440px] flex flex-col justify-end border transition-all group ${
              isOnlineUnlocked
                ? 'border-primary-fixed-dim/55 hover:border-primary-fixed-dim'
                : 'border-outline-variant/40 hover:border-secondary-container/60'
            }`}
          >
            <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
              <ImageWithFallback
                src={ASSETS.onlineCardBg}
                alt="Modo Online - Parrilla mojada al atardecer"
                className={`w-full h-full object-cover transition-all ${
                  isOnlineUnlocked ? '' : 'brightness-50 saturate-50'
                }`}
                fallbackIcon="public"
              />
              <div
                className={`absolute inset-0 ${
                  isOnlineUnlocked
                    ? 'bg-gradient-to-t from-[#090a0f] via-[#0f1016]/80 to-[#0f1016]/25'
                    : 'bg-gradient-to-t from-[#090a0f] via-[#0b0c12]/88 to-[#090a0f]/65'
                }`}
              />
            </div>

            {!isOnlineUnlocked && (
              <div className="relative z-10 px-5 sm:px-8 pt-6 flex items-center gap-3">
                <div className="w-11 h-11 bg-[#090a0f]/90 border border-secondary-container/70 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-2xl text-secondary">lock</span>
                </div>
                <div>
                  <span className="font-label-caps text-[10px] tracking-[0.2em] text-secondary block">
                    ACCESO CERRADO · EN DESARROLLO
                  </span>
                  <span className="font-data-mono text-xs text-on-surface-variant">
                    Disponible únicamente para cuentas Admin mientras preparamos las ligas web.
                  </span>
                </div>
              </div>
            )}

            <div className="relative z-10 p-5 sm:p-8 space-y-4 sm:space-y-5 mt-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                <span className="font-label-caps text-[10px] tracking-[0.2em] text-primary-fixed-dim">
                  LIGAS PÚBLICAS · RANKED INTERNACIONAL · TIENDA
                </span>
                <span
                  className={`font-data-mono text-[11px] sm:text-xs flex items-center gap-1.5 ${
                    isOnlineUnlocked ? 'text-emerald-300' : 'text-secondary'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm">
                    {isOnlineUnlocked ? 'verified_user' : 'lock'}
                  </span>
                  {isOnlineUnlocked
                    ? `ADMIN ACTIVO · ${account.onlineWins}W / ${account.onlineRaces}R`
                    : 'CANDADO ACTIVO'}
                </span>
              </div>

              <div>
                <h2 className="font-display-lg text-2xl sm:text-4xl text-white uppercase">
                  Modo Online
                </h2>
                <p className="font-body-base text-on-surface-variant text-sm sm:text-base mt-1.5 sm:mt-2 max-w-xl">
                  Progreso exponencial 1–50, ligas públicas con horario propio, mercado directo sin
                  negociaciones, HQ 3D Online, Tienda de Coins y Ranked mundial cada 7 días.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleOnlineCardAction}
                  className={`w-full sm:w-auto min-h-[44px] py-3.5 px-8 font-headline-md text-xs sm:text-sm tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    isOnlineUnlocked
                      ? 'bg-primary-fixed-dim text-on-primary hover:brightness-110'
                      : 'bg-[#14161f]/95 border border-outline-variant/60 text-on-surface-variant hover:border-primary-fixed-dim/70 hover:text-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">
                    {isOnlineUnlocked ? 'public' : 'lock'}
                  </span>
                  {isOnlineUnlocked ? 'ENTRAR AL MODO ONLINE' : 'BLOQUEADO (SOLO ADMIN)'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Modal de candado / verificación Admin para Modo Online */}
      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdminModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-[#0e1017] border border-primary-fixed-dim/55 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-[#161822] border-b border-outline-variant/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary">lock</span>
                <h3 className="font-headline-md text-base text-white">
                  Modo Online Bloqueado
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="p-1.5 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
                aria-label="Cerrar"
              >
                <span className="material-symbols-outlined text-base block">close</span>
              </button>
            </div>

            <div className="p-6 space-y-4">
              {statusLoading ? (
                <p className="font-data-mono text-xs text-primary-fixed-dim">
                  Verificando permisos del servidor...
                </p>
              ) : adminStatus && !adminStatus.envPasscodeConfigured && adminStatus.hasAdmin ? (
                <div className="space-y-4">
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    El Modo Online está actualmente cerrado al público mientras preparamos la
                    infraestructura y las ligas web. Puedes disfrutar al completo del{' '}
                    <strong className="text-primary">Modo Historia</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAdminModalOpen(false)}
                    className="w-full py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest cursor-pointer"
                  >
                    ENTENDIDO
                  </button>
                </div>
              ) : adminStatus?.envUsernameRequired ? (
                <div className="space-y-4">
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    Este servidor requiere iniciar sesión con la cuenta administradora configurada
                    en las variables de entorno para desbloquear el Modo Online.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAdminModalOpen(false)}
                    className="w-full py-3 border border-outline-variant/50 text-on-surface hover:border-primary-fixed-dim font-headline-md text-xs tracking-widest cursor-pointer"
                  >
                    CERRAR
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAdminClaimSubmit} className="space-y-4">
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {adminStatus?.envPasscodeConfigured
                      ? 'Introduce el código maestro de administrador del servidor para habilitar el acceso al Modo Online.'
                      : 'No hay cuenta Admin asignada todavía en este servidor. Confirma la contraseña de esta cuenta para convertirla en el Administrador único.'}
                  </p>
                  <input
                    type="password"
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder={
                      adminStatus?.envPasscodeConfigured
                        ? 'Código Admin del servidor'
                        : 'Tu contraseña actual'
                    }
                    required
                    minLength={8}
                    maxLength={128}
                    className="w-full bg-[#14161f] border border-outline-variant/60 focus:border-primary-fixed-dim px-3.5 py-3 text-sm text-white outline-none"
                  />
                  {claimError && (
                    <p className="font-data-mono text-xs text-secondary">{claimError}</p>
                  )}
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAdminModalOpen(false)}
                      className="px-4 py-3 border border-outline-variant/50 text-on-surface-variant hover:text-white font-label-caps text-xs cursor-pointer"
                    >
                      CANCELAR
                    </button>
                    <button
                      type="submit"
                      disabled={claiming}
                      className="flex-1 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      {claiming ? 'VERIFICANDO...' : 'ACTIVAR ACCESO ADMIN'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
