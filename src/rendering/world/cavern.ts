import { smoothstep } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { FAR_HEAD, FAR_VARYINGS, type HazeUniforms, ringSheet } from './backdrop'
import { noise3 } from './shape-noise'
import { patchMaterial } from './world-uniforms'

/** Rock closing overhead: walls that lean in to a hung roof of stalactites and glowing veins. */
export function buildCavern(haze: HazeUniforms): THREE.Mesh {
  const geometry = ringSheet(64, (t, angle) => {
    const lean = t * (Math.PI / 2) * 1.02
    const swell = 1 + noise3(Math.cos(angle) * 2.3, Math.sin(angle) * 2.3, t * 3) * 0.16
    const r = Math.max(0.5, Math.max(0, Math.cos(lean)) ** 0.55 * 205 * swell)
    const x = Math.cos(angle) * r
    const z = Math.sin(angle) * r
    const roof = Math.sin(lean) ** 0.7 * 66
    const teeth = Math.max(0, noise3(x * 0.085, z * 0.085, 9)) ** 2 * 42 * smoothstep(0.35, 0.7, t)
    return [x, -9 + roof + noise3(x * 0.03, z * 0.03, t * 6) * 7 - teeth, z]
  })
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, fog: false }),
    'cavern',
    {
      ...FAR_VARYINGS,
      uniforms: haze,
      fragmentHead: FAR_HEAD,
      fragment: {
        color_fragment: `vec4 cMid = mTri(0.035);
        vec4 cFine = mTri(0.13);
        diffuseColor.rgb = mix(vec3(0.06, 0.05, 0.10), vec3(0.24, 0.21, 0.32), cMid.b * cFine.g * 1.5) * (0.5 + cFine.b * 0.7);`,
        emissivemap_fragment: `{
          vec4 cWide = mTri(0.011);
          // Seams run where two broad folds of noise meet, so they read as long glowing cracks
          float seam = 1.0 - smoothstep(0.0, 0.022, abs(cWide.r - 0.5) + (cFine.r - 0.5) * 0.02);
          float vein = seam * smoothstep(0.42, 0.68, cWide.g + (cMid.g - 0.5) * 0.4);
          float halo = (1.0 - smoothstep(0.0, 0.11, abs(cWide.r - 0.5))) * smoothstep(0.42, 0.7, cWide.g);
          float pulse = 0.7 + 0.3 * sin(uTime * 0.6 + vWorld.x * 0.05);
          totalEmissiveRadiance += mix(vec3(0.16, 0.75, 0.9), vec3(0.6, 0.28, 0.95), cMid.r) * (vein * 1.6 + halo * 0.16) * pulse;
        }`,
        opaque_fragment: `{
          float dist = length(vViewPosition);
          float air = clamp(1.0 - exp(-dist / uHazeDepth), 0.0, 0.92);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, air);
        }`,
      },
    }
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Cavern'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}
