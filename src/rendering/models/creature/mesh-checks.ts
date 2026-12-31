/** Checks on a finished creature's skin, shared by the tests. */

import type * as THREE from 'three'
import type { CreatureModel } from './model'

/** How many separate pieces the triangles fall into, joining corners at the same place. */
export function pieces(model: CreatureModel): number {
  const index = model.mesh.geometry.index as THREE.BufferAttribute
  const position = model.mesh.geometry.getAttribute('position')
  const at = new Map<string, number>()
  const parent: number[] = []
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const node = (v: number): number => {
    const key = [position.getX(v), position.getY(v), position.getZ(v)]
      .map((n) => n.toFixed(5))
      .join()
    let id = at.get(key)
    if (id === undefined) {
      id = parent.length
      parent.push(id)
      at.set(key, id)
    }
    return id
  }
  for (let t = 0; t < model.skinTriangles; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => find(node(index.getX(t * 3 + k))))
    parent[b] = a
    parent[find(c)] = find(a)
  }
  return new Set(parent.map((_, i) => find(i))).size
}

/** Edges of the skin that don't have a triangle on each side, joining corners at the same place. */
export function openEdges(model: CreatureModel): number {
  const index = model.mesh.geometry.index as THREE.BufferAttribute
  const p = model.mesh.geometry.getAttribute('position').array
  const spots = new Map<string, number>()
  const spot = (i: number): number => {
    const v = index.getX(i) * 3
    const key = `${Math.round(p[v] * 1e5)},${Math.round(p[v + 1] * 1e5)},${Math.round(p[v + 2] * 1e5)}`
    const id = spots.get(key) ?? spots.size
    spots.set(key, id)
    return id
  }
  const uses = new Map<number, number>()
  for (let t = 0; t < model.skinTriangles * 3; t += 3) {
    const ids = [spot(t), spot(t + 1), spot(t + 2)]
    for (let e = 0; e < 3; e++) {
      const [a, b] = [ids[e], ids[(e + 1) % 3]]
      if (a === b) continue
      const key = Math.min(a, b) * 1e6 + Math.max(a, b)
      uses.set(key, (uses.get(key) ?? 0) + 1)
    }
  }
  return [...uses.values()].filter((n) => n % 2 === 1).length
}
