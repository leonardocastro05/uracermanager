import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';

export function AudioController() {
  const { view, settings, musicEnergyMode, showToast } = useGame();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const interactedRef = useRef(false);

  // Silenciar la música inicial en Modo Historia y Modo Online para priorizar motor, velocidad y lluvia
  const suppressBackgroundMusic =
    view === 'online_mode' ||
    view === 'story_pc' ||
    view === 'category_select' ||
    view === 'prologue_1986' ||
    view === 'car_customizer';

  const syncPlayback = () => {
    audioEngine.setVolumes(settings.musicVolume, settings.sfxVolume);
    audioEngine.setEnergyMode(musicEnergyMode);

    const el = audioRef.current;
    if (!settings.audioEnabled || suppressBackgroundMusic) {
      audioEngine.stopAllMusic();
      if (el) el.pause();
      return;
    }

    if (!interactedRef.current) return;

    if (settings.musicSource === 'custom_file' && settings.musicTrackUrl) {
      audioEngine.stopAllMusic();
      if (el) {
        el.volume = Math.max(0, Math.min(1, settings.musicVolume / 100));
        if (el.getAttribute('src') !== settings.musicTrackUrl) {
          el.src = settings.musicTrackUrl;
        }
        el.play().catch(() => {});
      }
      return;
    }

    if (el) el.pause();
    if (settings.musicSource === 'rock_synth') {
      audioEngine.startRock();
    } else {
      audioEngine.startAmbient();
    }
  };

  useEffect(() => {
    syncPlayback();
  }, [
    view,
    suppressBackgroundMusic,
    settings.audioEnabled,
    settings.musicVolume,
    settings.sfxVolume,
    settings.musicSource,
    settings.musicTrackUrl,
    musicEnergyMode,
  ]);

  useEffect(() => {
    if (interactedRef.current) return;

    const cleanup = () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };

    const onFirstGesture = () => {
      if (interactedRef.current) return;
      interactedRef.current = true;
      cleanup();
      audioEngine.unlock().then(() => {
        syncPlayback();
      });
    };

    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    return cleanup;
  }, [
    view,
    suppressBackgroundMusic,
    settings.audioEnabled,
    settings.musicVolume,
    settings.sfxVolume,
    settings.musicSource,
    settings.musicTrackUrl,
    musicEnergyMode,
  ]);

  useEffect(() => {
    return () => {
      audioEngine.stopAllMusic();
    };
  }, []);

  if (settings.musicSource !== 'custom_file') return null;

  return (
    <audio
      ref={audioRef}
      loop
      preload="none"
      onError={() => {
        showToast(
          'No se encontró el archivo de audio indicado. Coloca opening.mp3 en public/audio/ o carga uno local.'
        );
      }}
    />
  );
}
