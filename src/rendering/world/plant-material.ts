import * as THREE from 'three'
import { leafAtlas } from './leaf-atlas'
import { patchMaterial } from './world-uniforms'

let shared: THREE.MeshStandardMaterial | null = null

/**
 * The one material every plant is drawn with. Leaves are cut out of the leaf atlas, lit softly by
 * the shape of the whole crown, let light through from behind, and sway: the `extra` number on
 * each corner says how far.
 */
export function plantMaterial(): THREE.MeshStandardMaterial {
  if (shared) return shared
  shared = patchMaterial(
    new THREE.MeshStandardMaterial({
      map: leafAtlas(),
      vertexColors: true,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0,
      envMapIntensity: 0.7,
    }),
    'plant',
    {
      matte: true,
      vertexHead: 'attribute float extra;\nuniform float uTime;\nvarying float vLeaf;',
      vertex: {
        begin_vertex: `{
          vec3 root = vec3(0.0);
          #ifdef USE_INSTANCING
            root = instanceMatrix[3].xyz;
          #endif
          float phase = root.x * 0.13 + root.z * 0.17;
          float slow = sin(uTime * 0.9 + phase) + 0.5 * sin(uTime * 1.7 + phase * 2.3);
          float quick = sin(uTime * 3.1 + phase * 5.0 + position.x * 2.0 + position.y * 1.3);
          transformed.x += extra * (slow * 0.045 + quick * 0.018);
          transformed.z += extra * (slow * 0.03 + quick * 0.014);
          vLeaf = step(0.001, extra);
        }`,
      },
      fragmentHead: 'varying float vLeaf;',
      fragment: {
        map_fragment: `{
          // Smaller copies of a leaf picture lose their edges; put the lost cover back
          vec2 dx = dFdx(vMapUv) * vec2(768.0, 512.0);
          vec2 dy = dFdy(vMapUv) * vec2(768.0, 512.0);
          float level = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
          diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + level * 0.28));
        }`,
        normal_fragment_maps: 'normal *= faceDirection;',
        lights_fragment_end: `#if NUM_DIR_LIGHTS > 0
          float behind = max(0.0, dot(normalize(-vViewPosition), directionalLights[0].direction));
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vLeaf
            #ifdef FOG_EXP2
              // Weed glows against the light from above
              * 3.2
            #endif
            * (0.035 + 0.11 * behind * behind);
        #endif`,
      },
    }
  )
  shared.userData.shared = true
  return shared
}
