import { INSCRYPTION_SHADER_DEFAULTS } from './InscryptionShaderConfig'

/**
 * Development presets for testing different aesthetic variations. Only the shader panel
 * needs them, so they load with it and stay out of the first download.
 */
export const DEVELOPMENT_PRESETS = {
  // Original Inscryption-style (default)
  inscryption: INSCRYPTION_SHADER_DEFAULTS,

  // More aggressive posterization and heavy grit for dramatic effect
  dramatic: {
    ...INSCRYPTION_SHADER_DEFAULTS,
    luminanceThreshold: 0.4,
    colorSteps: 6,
    darknessBias: 0.6,
    grittiness: 0.9,
    filmGrainIntensity: 1.2,
    vignetteStrength: 0.6,
    ditheringIntensity: 0.5,
    crtCurvature: 0.0,
    crtScanlines: 0.5,
    crtPhosphor: 0.6,
  },

  // Pixel art style with heavy dithering and pixelation
  pixelArt: {
    ...INSCRYPTION_SHADER_DEFAULTS,
    colorSteps: 4,
    intensity: 1.0,
    ditheringIntensity: 0.8,
    pixelSize: 3.0,
    grittiness: 0.2,
    filmGrainIntensity: 0.1,
    vignetteStrength: 0.1,
    crtCurvature: 0.0,
    crtScanlines: 0.0,
    crtPhosphor: 0.0,
  },

  // Retro CRT monitor style (no curvature)
  retroCRT: {
    ...INSCRYPTION_SHADER_DEFAULTS,
    colorSteps: 6,
    intensity: 0.9,
    ditheringIntensity: 0.2,
    pixelSize: 1.5,
    crtCurvature: 0.0,
    crtScanlines: 0.7,
    crtPhosphor: 0.8,
    grittiness: 0.4,
    filmGrainIntensity: 0.3,
    vignetteStrength: 0.5,
  },

  // Subtle effect for less stylized look with minimal effects
  subtle: {
    ...INSCRYPTION_SHADER_DEFAULTS,
    luminanceThreshold: 0.2,
    colorSteps: 12,
    intensity: 0.7,
    darknessBias: 0.2,
    grittiness: 0.3,
    filmGrainIntensity: 0.4,
    vignetteStrength: 0.2,
    ditheringIntensity: 0.1,
    crtCurvature: 0.0,
    crtScanlines: 0.1,
    crtPhosphor: 0.2,
  },

  // High contrast with intense effects for testing
  highContrast: {
    ...INSCRYPTION_SHADER_DEFAULTS,
    luminanceThreshold: 0.5,
    colorSteps: 4,
    intensity: 1.0,
    darknessBias: 0.8,
    grittiness: 0.7,
    filmGrainIntensity: 0.9,
    vignetteStrength: 0.5,
    ditheringIntensity: 0.6,
    crtCurvature: 0.0,
    crtScanlines: 0.4,
    crtPhosphor: 0.5,
  },

  // Clean preset with no effects for comparison
  clean: {
    ...INSCRYPTION_SHADER_DEFAULTS,
    grittiness: 0.0,
    filmGrainIntensity: 0.0,
    vignetteStrength: 0.0,
    ditheringIntensity: 0.0,
    crtCurvature: 0.0,
    crtScanlines: 0.0,
    crtPhosphor: 0.0,
  },
} as const
