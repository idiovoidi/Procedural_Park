import { EVOLUTION } from '@core/constants/evolution-config'
import { denSpots } from '@rendering/world/kin-camp'
import { type Camp, Evolution, type Kind, SITES, T } from '@systems/evolution'
import { craftOfKind } from '@systems/nests'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { clearOf, HOMES, HomeField, mouthOf, Plots, type Tree, treesIn } from './homes'

const flat = () => 1
const HOMES_BIG = EVOLUTION.HOMES.COUNT.BIG[2]

function grow(seed: number, seasons: number): Evolution {
  const world = Evolution.begin(seed)
  for (let i = 0; i < seasons; i++) world.step()
  return world
}

/** A tree 14 m from every camp, with boughs all round it. */
const trees: Tree[] = SITES.map((site) => {
  const [x, z] = [site.x + 14, site.z]
  const boughs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2
    return { x: x + Math.sin(a) * 1.6, y: 5, z: z + Math.cos(a) * 1.6 }
  })
  return { x, z, boughs }
})

const builds = (world: Evolution, camp: Camp) => {
  const kind = world.kind(camp.kind)
  return kind !== undefined && kind !== null && craftOfKind(kind) !== null
}

describe('where homes stand', () => {
  it('keeps them apart from each other and clear of the story stone', () => {
    for (const seed of [1, 2, 3]) {
      const world = grow(seed, 300)
      const plots = new Plots(world, flat, trees)
      for (const camp of world.state.camps) {
        const doors = plots.doorsOf(camp).filter((door) => door.solid)
        const { x, z } = SITES[camp.site]
        for (const [i, a] of doors.entries()) {
          expect(Math.hypot(a.x - x, a.z - z)).toBeGreaterThan(a.r + 0.8)
          for (const b of doors.slice(i + 1)) {
            expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((a.r + b.r) * 0.72)
          }
        }
      }
    }
  }, 20_000)

  it('leaves room by the way in for what a whole camp puts up, however big the homes', () => {
    const world = grow(3, 300)
    const kind = world.livingKinds().find((k) => craftOfKind(k) && k.form.size !== 'tiny') as Kind
    for (const size of [40, 150, 255]) {
      const first = Uint8Array.from(kind.first)
      first[T.size] = size
      const giant = { ...kind, first }
      const plots = new Plots({ kind: () => giant } as unknown as Evolution, flat, trees)
      // Big creatures never have more than five homes
      const slots = size > 128 ? HOMES_BIG : 8
      for (const site of SITES) {
        const homes = Array.from({ length: slots }, (_, slot) => ({ slot, kind: 1, stage: 1 }))
        const camp = { site: site.id, kind: 1, level: 2, homes } as unknown as Camp
        for (const door of plots.doorsOf(camp)) {
          for (const c of clearOf(site)) {
            expect(Math.hypot(door.x - c.x, door.z - c.z) - door.r).toBeGreaterThan(0.9)
          }
        }
      }
    }
  })

  it('leaves camps of those who do not build as they always were', () => {
    const world = grow(3, 300)
    const plots = new Plots(world, flat, trees)
    const others = world.state.camps.filter((c) => !builds(world, c) && c.homes.length === 0)
    expect(others.length).toBeGreaterThan(0)
    for (const camp of others) {
      const dens = denSpots(camp.level, camp.id, mouthOf(SITES[camp.site]))
      expect(plots.densOf(camp)).toEqual(dens)
    }
  })

  it('hangs nests from the boughs of trees that stand near, and only there', () => {
    let hung = 0
    for (const seed of [1, 2, 3, 4]) {
      const world = grow(seed, 250)
      const [bare, wooded] = [new Plots(world, flat), new Plots(world, flat, trees)]
      for (const { homes, site } of world.state.camps) {
        for (const home of homes) {
          expect(bare.of(site, home).branch).toBeUndefined()
          const plot = wooded.of(site, home)
          if (plot.branch === undefined) continue
          hung++
          expect(plot.branch).toBe(4)
          const nearest = Math.min(...trees.map((t) => Math.hypot(plot.x - t.x, plot.z - t.z)))
          expect(nearest).toBeCloseTo(1.6)
        }
      }
    }
    expect(hung).toBeGreaterThan(0)
  }, 20_000)

  it('finds the boughs of the trees on show, not those of a world out of sight', () => {
    const crown = new THREE.SphereGeometry(2, 12, 8)
    crown.translate(0, 5, 0)
    const wilds = (x: number, visible: boolean) => {
      const group = new THREE.Group()
      group.name = 'Wilds'
      group.visible = visible
      const oaks = new THREE.InstancedMesh(crown, new THREE.MeshBasicMaterial(), 1)
      oaks.name = 'oak'
      oaks.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x, 1, 0))
      group.add(oaks)
      return group
    }
    const scene = new THREE.Scene()
    scene.add(wilds(-50, false), wilds(30, true))
    const found = treesIn(scene)
    expect(found.map((tree) => tree.x)).toEqual([30])
    for (const { x, y } of found[0].boughs) {
      expect(Math.abs(x - 30)).toBeLessThan(HOMES.BOUGHS.OUT_M[1] + 0.01)
      expect(y).toBeGreaterThan(4)
    }
  })
})

describe('homes as they are drawn', () => {
  const setUp = () => {
    const world = grow(7707, 200)
    const plots = new Plots(world, flat)
    const field = new HomeField(world, plots)
    const camp = world.state.camps.find((c) => builds(world, c) && c.homes.length > 1) as Camp
    const at = SITES[camp.site]
    return { world, field, camp, at }
  }
  const away = { x: 9000, z: 0 }
  const drawn = (field: HomeField) =>
    field.group.children.filter((part) => part.visible && part.name === 'FarHomes').length
  /** Until there is nothing left to put together. */
  const settle = (field: HomeField, at: { x: number; z: number }) => {
    for (let i = 0; i < 400; i++) field.update(0.016, at)
  }

  it('are one light mesh a camp from afar, and there at once on arrival', () => {
    const { world, field, at } = setUp()
    field.update(0, at, true)
    expect(field.openHome(SITES.indexOf(at))).not.toBeUndefined()
    settle(field, away)
    const { camps, ruins } = world.state
    expect(drawn(field)).toBe([...camps, ...ruins].filter((c) => c.homes.length > 0).length)
    expect(field.group.children.length).toBe(drawn(field))
    field.dispose()
    expect(field.group.children).toHaveLength(0)
  })

  it('go up piece by piece under the hands of their builders', () => {
    const { field, camp, at } = setUp()
    camp.homes.forEach((home, i) => {
      home.stage = i === 0 ? 0.4 : 1
      home.wear = 0
    })
    field.update(0, at, true)
    const home = field.openHome(camp.site)
    if (!home) throw new Error('nothing to do')
    expect(home.home).toBe(camp.homes[0])
    const mesh = home.group.children[0] as THREE.Mesh
    const before = mesh.geometry.drawRange.count
    const spot = home.standAt()
    expect(Math.hypot(spot.x - at.x, spot.z - at.z)).toBeLessThan(16)
    expect(home.aim(new THREE.Vector3()).toArray().every(Number.isFinite)).toBe(true)
    home.place()
    expect(mesh.geometry.drawRange.count).toBeGreaterThanOrEqual(before)
    // They may get a little ahead of the season, but not finish it on their own
    for (let i = 0; i < 20 && home.open; i++) home.place()
    expect(home.open).toBe(false)
    expect(mesh.geometry.drawRange.count).toBeGreaterThan(before)
    expect(mesh.geometry.drawRange.count).toBeLessThan(mesh.geometry.index?.count ?? 0)
    // The season catches up, and there is work again
    camp.homes[0].stage = 0.8
    field.settle()
    expect(field.openHome(camp.site)).toBe(home)
  })

  it('show work nobody was seen doing after a while', () => {
    const { field, camp, at } = setUp()
    for (const home of camp.homes) {
      home.stage = 0.3
      home.wear = 0
    }
    field.update(0, at, true)
    const view = field.openHome(camp.site)
    const mesh = view?.group.children[0] as THREE.Mesh
    const before = mesh.geometry.drawRange.count
    for (const home of camp.homes) home.stage = 0.7
    field.settle()
    for (let t = 0; t < HOMES.LATE_S - 1; t += 0.5) field.update(0.5, at)
    expect(mesh.geometry.drawRange.count).toBe(before)
    for (let t = 0; t < 40; t += 0.5) field.update(0.5, at)
    expect(mesh.geometry.drawRange.count).toBeGreaterThan(before)
  })

  it('are let go of when they are gone or out of sight', () => {
    const { field, camp, at } = setUp()
    camp.homes.forEach((home) => {
      home.stage = 0.4
    })
    field.update(0, at, true)
    const view = field.openHome(camp.site)
    expect(view?.gone).toBe(false)
    camp.homes.splice(
      camp.homes.findIndex((home) => home === view?.home),
      1
    )
    settle(field, at)
    expect(view?.gone).toBe(true)
    settle(field, away)
    expect(field.openHome(camp.site)).toBeNull()
  })
})
