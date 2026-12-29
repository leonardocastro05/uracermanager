export type QualityTier = 'baja' | 'media' | 'alta';

export interface RaceGraphicsProfile {
  tier: QualityTier;
  isUpgradedTrack: boolean;
  pixelRatioCap: number;
  antialias: boolean;
  /** Step 1: Enhanced PBR clearcoat & metallic flake response */
  enhancedPbrPaint: boolean;
  /** Step 2: Biome HDRI PMREM sky environment reflections */
  hdriSkyEnabled: boolean;
  hdriBlur: number;
  /** Step 3: Soft shadow map resolution (0 = shadows disabled) */
  shadowMapSize: 0 | 1024 | 2048;
  shadowRadius: number;
  shadowFollowHero: boolean;
  /** Step 4: EffectComposer bloom + split-tone color grading */
  colorGradingEnabled: boolean;
  bloomScale: number;
  /** Step 5: GPU-instanced scenery density + extra static prop batching */
  sceneryDensity: number;
  upgradedInstancing: boolean;
  /** Step 6: Night headlight beams mode */
  headlightMode: 'off' | 'cones' | 'spotlight';
  /** Step 7: High-res procedural track texture + surface/audio polish */
  trackTextureSize: 256 | 512;
  enhancedTrackAndAudio: boolean;
  /** Step 8: Raymarched volumetric clouds step count (0 = off) */
  cloudSteps: 0 | 2 | 5;
}

export function normalizeQualityTier(raw: string | undefined): QualityTier {
  if (raw === 'baja' || raw === 'rendimiento') return 'baja';
  if (raw === 'alta') return 'alta';
  return 'media';
}

/**
 * Shared 8-step race graphics pipeline applied across all 30 circuits,
 * scaling cleanly with Low (baja) / Medium (media) / High (alta) settings.
 */
export function resolveRaceGraphicsProfile(
  _circuitId: string,
  rawQuality: string | undefined,
  isSoftwareGl: boolean
): RaceGraphicsProfile {
  const tier = normalizeQualityTier(rawQuality);

  if (isSoftwareGl) {
    return {
      tier,
      isUpgradedTrack: true,
      pixelRatioCap: 1,
      antialias: false,
      enhancedPbrPaint: tier !== 'baja',
      hdriSkyEnabled: true,
      hdriBlur: 0.04,
      shadowMapSize: 0,
      shadowRadius: 0,
      shadowFollowHero: false,
      colorGradingEnabled: false,
      bloomScale: 0,
      sceneryDensity: tier === 'baja' ? 0.45 : tier === 'media' ? 0.78 : 1.0,
      upgradedInstancing: true,
      headlightMode: tier === 'baja' ? 'off' : 'cones',
      trackTextureSize: 256,
      enhancedTrackAndAudio: true,
      cloudSteps: tier === 'baja' ? 0 : tier === 'media' ? 2 : 5,
    };
  }

  if (tier === 'baja') {
    return {
      tier,
      isUpgradedTrack: true,
      pixelRatioCap: 1.0,
      antialias: false,
      enhancedPbrPaint: false,
      hdriSkyEnabled: false,
      hdriBlur: 0.05,
      shadowMapSize: 0,
      shadowRadius: 0,
      shadowFollowHero: false,
      colorGradingEnabled: false,
      bloomScale: 0,
      sceneryDensity: 0.45,
      upgradedInstancing: true,
      headlightMode: 'off',
      trackTextureSize: 256,
      enhancedTrackAndAudio: true,
      cloudSteps: 0,
    };
  }

  if (tier === 'media') {
    return {
      tier,
      isUpgradedTrack: true,
      pixelRatioCap: 1.5,
      antialias: true,
      enhancedPbrPaint: true,
      hdriSkyEnabled: true,
      hdriBlur: 0.028,
      shadowMapSize: 1024,
      shadowRadius: 3.2,
      shadowFollowHero: true,
      colorGradingEnabled: true,
      bloomScale: 0.72,
      sceneryDensity: 0.78,
      upgradedInstancing: true,
      headlightMode: 'cones',
      trackTextureSize: 512,
      enhancedTrackAndAudio: true,
      cloudSteps: 2,
    };
  }

  return {
    tier,
    isUpgradedTrack: true,
    pixelRatioCap: 2.0,
    antialias: true,
    enhancedPbrPaint: true,
    hdriSkyEnabled: true,
    hdriBlur: 0.018,
    shadowMapSize: 2048,
    shadowRadius: 5.0,
    shadowFollowHero: true,
    colorGradingEnabled: true,
    bloomScale: 1.15,
    sceneryDensity: 1.0,
    upgradedInstancing: true,
    headlightMode: 'spotlight',
    trackTextureSize: 512,
    enhancedTrackAndAudio: true,
    cloudSteps: 5,
  };
}
