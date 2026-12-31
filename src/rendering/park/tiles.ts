import { GAME_CONFIG } from '@core/constants'
import { BUMP_GLSL, patchMaterial } from '@rendering/world/world-uniforms'
import type { WaterLevel } from '@systems/park'
import type { BiomeType } from '@systems/terrain'
import * as THREE from 'three'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

export type TileKind = Exclude<BiomeType, 'snowfield' | 'savanna'> | Exclude<WaterLevel, 'none'>

interface TileLook {
  /** The two colours it is mottled from, sRGB. */
  from: number
  to: number
  /** How rough the surface is, in metres of bump. */
  bump: number
  water?: boolean
  glow?: number
}

const LOOKS: Record<TileKind, TileLook> = {
  meadow: { from: 0x55752c, to: 0x9ab04e, bump: 0.03 },
  forest: { from: 0x3a2b1a, to: 0x8a6a3d, bump: 0.05 },
  rocky: { from: 0x5d5a55, to: 0xa39d92, bump: 0.09 },
  wetland: { from: 0x2f3a20, to: 0x6d7440, bump: 0.05 },
  crystal_cave: { from: 0x3f3266, to: 0xa58be0, bump: 0.08, glow: 0.35 },
  floating_islands: { from: 0x9db7b0, to: 0xe6f0ea, bump: 0.05 },
  shallow: { from: 0x3f8490, to: 0x6fb0ae, bump: 0.025, water: true },
  deep: { from: 0x14384a, to: 0x235d72, bump: 0.035, water: true },
}

/**
 * A square of laid ground or water whose outer edges wander and round off, so neighbouring cells
 * join into one patch with a natural outline. `open` marks the sides (north, east, south, west)
 * with nothing of the same kind next to them.
 */
export function buildTile(
  open: readonly [boolean, boolean, boolean, boolean]
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2)
  const sides = open.map((o) => (o ? 1 : 0))
  geometry.setAttribute(
    'open',
    new THREE.Float32BufferAttribute([...sides, ...sides, ...sides, ...sides], 4)
  )
  return geometry
}

const materials = new Map<TileKind, THREE.MeshStandardMaterial>()

export function tileMaterial(kind: TileKind): THREE.MeshStandardMaterial {
  let material = materials.get(kind)
  if (material) return material
  const look = LOOKS[kind]
  material = patchMaterial(
    new THREE.MeshStandardMaterial({
      transparent: true,
      roughness: look.water ? 0.08 : 0.92,
      envMapIntensity: look.water ? 1.5 : 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
    }),
    'tile',
    {
      uniforms: {
        uFrom: { value: new THREE.Color(look.from) },
        uTo: { value: new THREE.Color(look.to) },
        uBump: { value: look.bump },
        uWater: { value: look.water ? 1 : 0 },
        uGlow: { value: look.glow ?? 0 },
      },
      vertexHead:
        'attribute vec4 open;\nvarying vec3 vWorld;\nvarying vec4 vOpen;\nvarying vec2 vCell;',
      vertex: {
        begin_vertex: `{
          vec4 at = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            at = instanceMatrix * at;
          #endif
          vWorld = (modelMatrix * at).xyz;
          vOpen = open;
          vCell = position.xz / ${CELL.toFixed(1)} + 0.5;
        }`,
      },
      fragmentHead: `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uFrom;
uniform vec3 uTo;
uniform float uBump;
uniform float uWater;
uniform float uGlow;
varying vec3 vWorld;
varying vec4 vOpen;
varying vec2 vCell;
float tHeight;
float tSpark;
${BUMP_GLSL}`,
      fragment: {
        color_fragment: `{
          vec2 p = vWorld.xz;
          vec4 mid = texture2D(uNoise, p * 0.16);
          vec4 fine = texture2D(uNoise, p * 0.8 + uWater * uTime * 0.03);
          // Distance in from each open side (metres); corners between two of them round off
          vec4 inside = vec4(vCell.y, 1.0 - vCell.x, 1.0 - vCell.y, vCell.x) * ${CELL.toFixed(1)};
          inside = mix(vec4(9.0), inside, vOpen);
          vec2 to = max(vec2(0.0), 0.75 - vec2(min(inside.y, inside.w), min(inside.x, inside.z)));
          float edge = 0.75 - length(to);
          edge += (mid.g - 0.5) * 0.34 + (texture2D(uNoise, p * 0.55).r - 0.5) * 0.24;
          float laid = smoothstep(0.1, 0.24, edge);
          vec3 c = mix(uFrom, uTo, clamp(fine.r * 0.65 + mid.r * 0.5 - 0.08, 0.0, 1.0)) * (0.75 + 0.5 * fine.g);
          if (uWater > 0.5) {
            c = mix(uFrom, uTo, 0.35 + 0.4 * fine.r);
            // Wet earth shows round the rim
            c = mix(vec3(0.12, 0.085, 0.05), c, smoothstep(0.26, 0.42, edge));
          }
          tHeight = (fine.r + fine.b * 0.6) * uBump * mix(1.0, smoothstep(0.26, 0.5, edge), uWater);
          tSpark = smoothstep(0.75, 0.95, fine.b) * uGlow;
          diffuseColor.rgb = c;
          diffuseColor.a = laid * mix(1.0, 0.94, uWater);
        }`,
        normal_fragment_maps:
          'normal = worldBump(normal, -vViewPosition, tHeight, 0.6, faceDirection);',
        emissivemap_fragment: 'totalEmissiveRadiance += uTo * tSpark;',
      },
    }
  )
  materials.set(kind, material)
  return material
}
