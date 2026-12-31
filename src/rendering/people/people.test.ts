import type { Employee, Job } from '@systems/staff'
import type { Act } from '@systems/staff/crew/worker'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { trunkSize } from './creature-size'
import { EmployeeFigure, type FigureMoment } from './EmployeeFigure'
import { employeeLook, rankOf } from './uniform'

const someone = (id: string, job: Job, level = 1) => ({ id, name: id, job, level }) as Employee
const moment = (over: Partial<FigureMoment> = {}): FigureMoment => ({
  act: 'rest',
  actTime: 0,
  walked: 0,
  back: 1,
  look: null,
  ...over,
})
const bone = (f: EmployeeFigure, name: string) =>
  (f.group.getObjectByName(name) as THREE.Object3D).getWorldPosition(new THREE.Vector3())

describe('how employees look', () => {
  it('stays the same for the same person, whatever their level', () => {
    const [young, old] = [employeeLook(3, 'vet', 1), employeeLook(3, 'vet', 20)]
    expect({ ...old, outfit: null }).toEqual({ ...young, outfit: null })
    expect(old.outfit.scarf).toBeDefined()
    expect(young.outfit.scarf).toBeUndefined()
  })

  it('tells jobs apart, and people hired one after another', () => {
    const shirts = (['keeper', 'groomer', 'vet'] as const).map(
      (job) => employeeLook(1, job, 1).outfit.shirt
    )
    expect(new Set(shirts).size).toBe(3)
    const skins = [1, 2, 3, 4].map((seed) => employeeLook(seed, 'keeper', 1).skin)
    expect(Math.max(...skins) - Math.min(...skins)).toBeGreaterThan(0.4)
  })

  it('has a neckerchief for every few levels, up to gold', () => {
    expect([1, 3, 4, 6, 7, 12, 13, 400].map(rankOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })
})

describe('an employee at work', () => {
  const ACTS: Act[] = ['walk', 'climb', 'pour', 'gather', 'pat', 'brush', 'listen', 'rest', 'shrug']

  it('can do everything, with every joint in a real place', () => {
    for (const job of ['keeper', 'groomer', 'vet'] as const) {
      const figure = new EmployeeFigure(someone('e2', job))
      for (const act of ACTS) {
        for (const back of [0.3, 1, 2.4]) {
          for (let t = 0; t < 6; t += 0.4) {
            figure.update(0.4, moment({ act, actTime: t, back, walked: 0.3 }))
          }
          figure.group.updateMatrixWorld(true)
          figure.group.traverse((o) => {
            const p = o.getWorldPosition(new THREE.Vector3())
            expect(Number.isFinite(p.x + p.y + p.z), `${job} ${act} ${o.name}`).toBe(true)
          })
          expect(bone(figure, 'head').y).toBeGreaterThan(0.7)
        }
      }
      figure.dispose()
    }
  })

  it('kneels by a low creature and stands by a tall one, a hand at its side', () => {
    const figure = new EmployeeFigure(someone('e1', 'groomer'))
    const at = (back: number) => {
      for (let t = 0; t < 2; t += 0.1) {
        figure.update(0.1, moment({ act: 'brush', actTime: t, back }))
      }
      figure.group.updateMatrixWorld(true)
      return { head: bone(figure, 'head').y, hand: bone(figure, 'handR') }
    }
    const [low, tall] = [at(0.5), at(1.2)]
    expect(tall.head - low.head).toBeGreaterThan(0.3)
    expect(Math.abs(low.hand.y - 0.5)).toBeLessThan(0.2)
    expect(Math.abs(tall.hand.y - 1.2)).toBeLessThan(0.2)
    expect(tall.hand.z).toBeGreaterThan(0.3)
    figure.dispose()
  })

  it('empties the pail over the trough, then lets it down again', () => {
    const figure = new EmployeeFigure(someone('e1', 'keeper'))
    const stream = figure.group.getObjectByName('stream') as THREE.Object3D
    const seen: boolean[] = []
    for (const t of [0.2, 2.5, 4.8]) {
      figure.update(0.5, moment({ act: 'pour', actTime: t }))
      seen.push(stream.visible)
    }
    expect(seen).toEqual([false, true, false])
    figure.dispose()
  })
})

describe('the size of a creature', () => {
  it('is measured half way along its body, at the scale it is shown', () => {
    const creature = new THREE.Group()
    expect(trunkSize(creature)).toBeNull()
    const body = new THREE.SkinnedMesh(
      new THREE.BoxGeometry(0.8, 1, 3, 4, 8, 20),
      new THREE.MeshBasicMaterial()
    )
    creature.add(body)
    expect(trunkSize(creature)?.side).toBeCloseTo(0.4)
    expect(trunkSize(creature)?.back).toBeCloseTo(0.5)
    creature.scale.setScalar(0.5)
    expect(trunkSize(creature)?.side).toBeCloseTo(0.2)
  })
})
