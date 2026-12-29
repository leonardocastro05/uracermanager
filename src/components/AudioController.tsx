import { useEffect, useRef } from 'react';
import { onlineBattlefieldAudio } from '../audio/onlineBattlefieldAudio';
import { audioEngine } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';

export function AudioController() {
  const { view, settings, musicEnergyMode } = useGame();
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
    onlineBattlefieldAudio.setGlobalAudioEnabled(settings.audioEnabled);

    if (view !== 'online_mode') {
      onlineBattlefieldAudio.stop();
    }

    if (!settings.audioEnabled || suppressBackgroundMusic) {
      audioEngine.stopAllMusic();
      return;
    }

    if (!interactedRef.current) return;

    if (settings.musicSource === 'synth') {
      audioEngine.startAmbient();
    } else {
      audioEngine.startRock();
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
    musicEnergyMode,
  ]);

  useEffect(() => {
    return () => {
      audioEngine.stopAllMusic();
      onlineBattlefieldAudio.stop(true);
    };
  }, []);

  return null;
}
