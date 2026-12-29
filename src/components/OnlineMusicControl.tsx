import React, { useEffect, useRef, useState } from 'react';
import {
  onlineBattlefieldAudio,
  OnlineMusicSettings,
} from '../audio/onlineBattlefieldAudio';

interface OnlineMusicControlProps {
  variant?: 'light' | 'dark';
  dropUp?: boolean;
  className?: string;
}

/**
 * Compact single-icon button matching the Online toolbar height.
 * Clicking opens a lightweight floating popover with Mute toggle and Volume slider.
 */
export function OnlineMusicControl({
  variant = 'light',
  dropUp = false,
  className = '',
}: OnlineMusicControlProps) {
  const [musicSettings, setMusicSettings] = useState<OnlineMusicSettings>(() =>
    onlineBattlefieldAudio.getSettings()
  );
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return onlineBattlefieldAudio.subscribe(setMusicSettings);
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const isLight = variant === 'light';
  const effectiveMuted = musicSettings.muted || musicSettings.volumePct === 0;

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => {
          void onlineBattlefieldAudio.unlock().then(() => {
            void onlineBattlefieldAudio.start();
          });
          setOpen((prev) => !prev);
        }}
        title="Música Online / Online Soundtrack"
        aria-label="Control de música online / Online music control"
        aria-expanded={open}
        className={`w-9 h-9 flex items-center justify-center border font-extrabold cursor-pointer shrink-0 transition-colors ${
          effectiveMuted
            ? isLight
              ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
              : 'bg-rose-950/60 hover:bg-rose-900/60 border-rose-500/40 text-rose-400'
            : isLight
              ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-400'
        }`}
      >
        <span className="material-symbols-outlined text-lg leading-none">
          {effectiveMuted ? 'music_off' : 'music_note'}
        </span>
      </button>

      {open && (
        <div
          className={`absolute right-0 z-50 w-52 border shadow-xl p-3 flex flex-col gap-2.5 ${
            dropUp ? 'bottom-full mb-2' : 'top-full mt-2'
          } ${
            isLight
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-slate-950 border-slate-700 text-slate-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wide">
              Música Online
            </span>
            <button
              type="button"
              onClick={() => {
                void onlineBattlefieldAudio.unlock().then(() => {
                  void onlineBattlefieldAudio.start();
                });
                onlineBattlefieldAudio.toggleMuted();
              }}
              className={`px-2 py-1 text-[10px] font-bold border cursor-pointer transition-colors ${
                effectiveMuted
                  ? isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                    : 'bg-rose-950/60 border-rose-500/40 text-rose-300 hover:bg-rose-900/60'
                  : isLight
                    ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              {effectiveMuted ? 'Activar' : 'Silenciar'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={effectiveMuted ? 0 : musicSettings.volumePct}
              onChange={(e) => {
                const val = Number(e.target.value);
                void onlineBattlefieldAudio.unlock().then(() => {
                  void onlineBattlefieldAudio.start();
                });
                if (val > 0 && musicSettings.muted) {
                  onlineBattlefieldAudio.setMuted(false);
                }
                onlineBattlefieldAudio.setVolume(val);
              }}
              aria-label="Volumen música online / Online music volume"
              className={`flex-1 h-1.5 cursor-pointer ${
                isLight ? 'accent-sky-600' : 'accent-amber-400'
              }`}
            />
            <span
              className={`text-[11px] font-bold tabular-nums w-8 text-right ${
                isLight ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              {effectiveMuted ? 'OFF' : `${musicSettings.volumePct}%`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
