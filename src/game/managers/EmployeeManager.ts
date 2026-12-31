import { log } from '@core/utils'
import type { Crew } from '@rendering/people/Crew'
import type { CameraController } from '@systems/camera'
import type { PenGrid } from '@systems/park'
import type { Roster } from '@systems/roster'
import type { StaffSystem } from '@systems/staff'
import type { PromptView } from '@ui/components/park-prompt'
import type * as THREE from 'three'
import type { ResidentManager } from './ResidentManager'

/** How far from a creature's middle its carers stand, by size. */
const REACH_M = { tiny: 0.6, small: 0.8, medium: 1.1, large: 1.5, huge: 2 }

export interface EmployeeDeps {
  scene: THREE.Scene
  camera: CameraController
  grid: PenGrid
  roster: Roster
  residents: ResidentManager
  staff: StaffSystem
  heightAt: (x: number, z: number) => number
}

/**
 * EmployeeManager
 * Shows the people who work in a park. Their figures are fetched the first time anyone is hired,
 * so a park with no employees never downloads them. They are only for show: `StaffSystem` does
 * their work on the economy clock.
 */
export class EmployeeManager {
  private readonly deps: EmployeeDeps
  private readonly unsubscribe: () => void
  private crew: Crew | null = null
  private loading = false
  private visible = true
  private disposed = false

  constructor(deps: EmployeeDeps) {
    this.deps = deps
    this.unsubscribe = deps.staff.onChange(() => this.sync())
    this.sync()
  }

  private sync(): void {
    const team = this.deps.staff.getTeam()
    if (this.crew) this.crew.sync(team)
    else if (team.length > 0 && !this.loading) this.load()
  }

  private load(): void {
    this.loading = true
    import('@rendering/people/Crew').then(
      (m) => {
        this.loading = false
        if (this.disposed) return
        const { scene, grid, roster, residents, heightAt } = this.deps
        this.crew = new m.Crew({
          scene,
          grid,
          heightAt,
          hold: (id, seconds) => residents.hold(id, seconds),
          creaturesIn: (penId) =>
            roster.getByPen(penId).flatMap((c) => {
              const at = residents.getInstance(c.id)?.group.position
              return at ? [{ id: c.id, x: at.x, z: at.z, reach: REACH_M[c.genome.size] }] : []
            }),
        })
        this.crew.setVisible(this.visible)
        this.sync()
      },
      (error) => {
        this.loading = false // the next change to the team tries again
        log.warn('Employees could not be shown', error)
      }
    )
  }

  public update(dt: number): void {
    if (this.visible) this.crew?.update(dt, this.deps.camera.camera.position)
  }

  /** Who the player is looking at from close by, and how they are getting on. */
  public getPrompt(): PromptView | null {
    return this.crew?.describeInView(this.deps.camera.camera) ?? null
  }

  /** Hide everyone while away from the hub. */
  public setVisible(visible: boolean): void {
    this.visible = visible
    this.crew?.setVisible(visible)
  }

  public dispose(): void {
    this.disposed = true
    this.unsubscribe()
    this.crew?.dispose()
    this.crew = null
  }
}
