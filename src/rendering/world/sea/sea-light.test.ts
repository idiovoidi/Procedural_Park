import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { SeaFog, teachWater } from './sea-light'

/** A shader as Three.js puts it together, before the parts that depend on the scene. */
const whole = (source: string) =>
  source.replace(
    /#include <([\w]+)>/g,
    (_, name) => (THREE.ShaderChunk as Record<string, string>)[name]
  )

describe('light under water', () => {
  teachWater()

  it('reaches every standard material through the fog, and only in the sea', () => {
    const { fragmentShader, vertexShader } = THREE.ShaderLib.standard
    const fragment = whole(fragmentShader)
    for (const part of ['seaNet(', 'seaDaylight(', 'seaBetween(']) {
      expect(fragment, part).toContain(part)
    }
    expect(whole(vertexShader)).toContain('vSeaWay = ')
    // Other worlds keep Three.js's own fog
    expect(fragment).toContain('float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);')
    const open = (fragment.match(/#if/g) ?? []).length
    expect((fragment.match(/#endif/g) ?? []).length).toBe(open)
  })

  it('can be taught twice without harm', () => {
    const before = THREE.ShaderChunk.fog_fragment
    teachWater()
    expect(THREE.ShaderChunk.fog_fragment).toBe(before)
  })

  it('is a kind of fog that no other world uses', () => {
    expect(new SeaFog()).toBeInstanceOf(THREE.FogExp2)
  })
})
