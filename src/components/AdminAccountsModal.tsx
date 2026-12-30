import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';

interface AdminAccountRow {
  id: string;
  username: string;
  teamName: string;
  level: number;
  xp: number;
  isAdmin: boolean;
}

export function AdminAccountsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { account, listAdminAccounts, createSecondaryAdminAccount } = useGame();
  const [admins, setAdmins] = useState<AdminAccountRow[]>([]);
  const [envAdmin2Configured, setEnvAdmin2Configured] = useState(false);
  const [loading, setLoading] = useState(false);

  const [username, setUsername] = useState('movil_admin');
  const [teamName, setTeamName] = useState('uRacer Mobile Lab');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !account.isAdmin) return;
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    void listAdminAccounts().then((data) => {
      if (cancelled) return;
      if (data) {
        setAdmins(data.admins);
        setEnvAdmin2Configured(data.envAdmin2Configured);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, account.isAdmin]);

  if (!open || !account.isAdmin) return null;

  const hasMovilAdmin = admins.some((a) => a.username.toLowerCase() === 'movil_admin');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const res = await createSecondaryAdminAccount({
      username: username.trim(),
      teamName: teamName.trim() || 'uRacer Mobile Lab',
      password,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'No se pudo crear la cuenta admin.');
      return;
    }
    if (res.admins) setAdmins(res.admins);
    setPassword('');
    setSuccessMsg(
      `Cuenta "${username.trim()}" lista. Ya puedes iniciar sesión con ella en tu segundo dispositivo.`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#0e1017] border border-primary-fixed-dim/55 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#161822] border-b border-outline-variant/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary-fixed-dim text-xl">
              verified_user
            </span>
            <div>
              <h2 className="font-headline-md text-base text-white">Cuentas Admin</h2>
              <p className="font-data-mono text-[10px] text-on-surface-variant">
                Acceso directo al Modo Online para pruebas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
            aria-label="Cerrar"
          >
            <span className="material-symbols-outlined text-lg block">close</span>
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          <div className="space-y-2">
            <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
              Administradores activos
            </span>
            {loading ? (
              <p className="font-data-mono text-xs text-on-surface-variant">Cargando...</p>
            ) : (
              <div className="space-y-1.5">
                {admins.map((adm) => (
                  <div
                    key={adm.id}
                    className="flex items-center justify-between bg-[#090a0f] border border-outline-variant/35 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="font-body-bold text-xs text-white block truncate">
                        {adm.username}
                      </span>
                      <span className="font-data-mono text-[10px] text-on-surface-variant block truncate">
                        {adm.teamName}
                      </span>
                    </div>
                    <span className="font-data-mono text-[10px] text-primary-fixed-dim border border-primary-fixed-dim/40 px-2 py-0.5 shrink-0">
                      NVL {adm.level} · ADMIN
                    </span>
                  </div>
                ))}
                {admins.length === 0 && (
                  <p className="font-data-mono text-xs text-on-surface-variant">
                    Sin cuentas adicionales registradas.
                  </p>
                )}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-outline-variant/30 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                Crear segunda cuenta Admin
              </span>
              {hasMovilAdmin && (
                <span className="font-data-mono text-[10px] text-emerald-400">
                  movil_admin activa
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-label-caps text-[9px] text-on-surface-variant block">
                  Usuario
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={28}
                  className="w-full bg-[#090a0f] border border-outline-variant/50 px-3 py-2 text-xs text-white focus:outline-none focus:border-primary-fixed-dim"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-label-caps text-[9px] text-on-surface-variant block">
                  Escudería
                </span>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={40}
                  className="w-full bg-[#090a0f] border border-outline-variant/50 px-3 py-2 text-xs text-white focus:outline-none focus:border-primary-fixed-dim"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-label-caps text-[9px] text-on-surface-variant block">
                Contraseña (mín. 8 caracteres, letras y números)
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                placeholder="Elige una contraseña segura"
                className="w-full bg-[#090a0f] border border-outline-variant/50 px-3 py-2 text-xs text-white focus:outline-none focus:border-primary-fixed-dim"
              />
            </label>

            {errorMsg && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/35 px-3 py-2">
                {errorMsg}
              </p>
            )}
            {successMsg && (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/35 px-3 py-2">
                {successMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-primary-fixed-dim/20 border border-primary-fixed-dim text-primary-fixed-dim hover:bg-primary-fixed-dim/30 font-label-caps text-[10px] font-bold tracking-wider cursor-pointer disabled:opacity-50 transition-colors"
            >
              {submitting ? 'CREANDO...' : 'CREAR CUENTA ADMIN'}
            </button>

            <p className="font-data-mono text-[9px] text-on-surface-variant leading-relaxed">
              {envAdmin2Configured
                ? 'ADMIN2_USERNAME / ADMIN2_PASSCODE están configurados en el servidor.'
                : 'Opcional en despliegue: define ADMIN2_USERNAME="movil_admin" y ADMIN2_PASSCODE en los secretos del servidor para mantenerla fija tras reinicios.'}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
