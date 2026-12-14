import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { PatchChangeCategory, PATCH_NOTES } from '../data/patchNotes';

const CATEGORY_BADGE_STYLE: Record<PatchChangeCategory, string> = {
  NUEVO: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300',
  BALANCE: 'bg-amber-500/15 border-amber-400/55 text-amber-300',
  VISUAL: 'bg-orange-500/15 border-orange-400/55 text-orange-300',
  MEJORA: 'bg-sky-500/15 border-sky-400/50 text-sky-300',
};

export function PatchNotesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="patch-notes-title"
    >
      <div className="w-full max-w-2xl bg-[#0e1017] border border-primary-fixed-dim/55 shadow-[0_0_40px_rgba(245,158,11,0.14)] overflow-hidden">
        {/* Cabecera */}
        <div className="px-6 py-4 bg-[#161822] border-b border-outline-variant/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary-fixed-dim">mail</span>
            <div>
              <h2 id="patch-notes-title" className="font-headline-md text-lg text-white">
                Notas del Parche · uRacer Manager
              </h2>
              <p className="font-data-mono text-[10px] text-on-surface-variant">
                Historial de actualizaciones y cambios de equilibrio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
            aria-label="Cerrar notas del parche"
          >
            <span className="material-symbols-outlined text-lg block">close</span>
          </button>
        </div>

        {/* Lista de versiones */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {PATCH_NOTES.map((entry, idx) => (
            <article
              key={entry.version}
              className={`bg-[#090a0f] border p-4 sm:p-5 space-y-3 ${
                idx === 0 ? 'border-primary-fixed-dim/50' : 'border-outline-variant/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/25 pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 bg-primary-fixed-dim text-on-primary font-data-mono text-[11px] font-bold">
                    {entry.version}
                  </span>
                  {idx === 0 && (
                    <span className="px-2 py-0.5 bg-secondary-container/85 text-white font-label-caps text-[9px]">
                      ÚLTIMO PARCHE
                    </span>
                  )}
                  <h3 className="font-headline-md text-sm sm:text-base text-white">
                    {entry.title}
                  </h3>
                </div>
                <span className="font-data-mono text-[10px] text-on-surface-variant">
                  {entry.date}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                {entry.summary}
              </p>

              <ul className="space-y-2 pt-1">
                {entry.changes.map((chg, cIdx) => (
                  <li key={cIdx} className="flex items-start gap-2.5 text-xs sm:text-[13px] text-on-surface">
                    <span
                      className={`px-1.5 py-0.5 border font-label-caps text-[8px] shrink-0 mt-0.5 ${
                        CATEGORY_BADGE_STYLE[chg.category]
                      }`}
                    >
                      {chg.category}
                    </span>
                    <span className="leading-relaxed">{chg.text}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
