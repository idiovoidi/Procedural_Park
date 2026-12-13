// Inscryption Shader System
// Main exports for the post-processing shader system

export { InscryptionShader } from './InscryptionShader'
export {
  DEVELOPMENT_PRESETS,
  getQualityPresetForPerformance,
  INSCRYPTION_SHADER_DEFAULTS,
  SHADER_QUALITY_PRESETS,
  validateShaderConfig,
} from './InscryptionShaderConfig'
// ShaderDebugUI is not exported here: UIManager loads it on first open, to keep it out of the
// first download. Import it from './ShaderDebugUI' directly.
export { ShaderManager } from './ShaderManager'
export { ShaderPerformanceMonitor } from './ShaderPerformanceMonitor'

// Export types
export type {
  InscryptionShaderUniforms,
  PerformanceCallbacks,
  PerformanceMetrics,
  ShaderConfig,
  ShaderDebugCallbacks,
  ShaderManagerCallbacks,
} from './types'
