import { ParkView } from '@rendering/park/ParkView'
import type { CreatureInstance } from '@systems/creatures'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import { PenGrid } from '@systems/park'
import { type OwnedCreature, Roster } from '@systems/roster'
import type { ParkSnapshotData } from '@systems/social'
import { visitedTeam } from '@systems/staff'
import type { GameSystems } from '../SystemsCoordinator'
import { EmployeeManager } from './EmployeeManager'
import { ResidentManager } from './ResidentManager'

/**
 * VisitManager
 * Shows a friend's park while visiting: the snapshot is restored into a separate grid and
 * roster, drawn with its own ParkView and ResidentManager, and the guest's own park is hidden
 * and locked. Leaving (or the friend disconnecting) throws the copy away.
 */
export class VisitManager {
  private readonly systems: GameSystems
  private view: ParkView | null = null
  private residents: ResidentManager | null = null
  private employees: EmployeeManager | null = null
  private roster: Roster | null = null

  constructor(systems: GameSystems) {
    this.systems = systems
  }

  public isVisiting(): boolean {
    return this.view !== null
  }

  /** The friend's creatures currently drawn (for photographing). */
  public getInstances(): CreatureInstance[] {
    return this.residents?.getInstances() ?? []
  }

  /** The friend's creatures currently drawn, with what is known of each. */
  public getCreatures(): Array<{ creature: Readonly<OwnedCreature>; instance: CreatureInstance }> {
    return (this.residents?.getDrawn() ?? []).flatMap(({ creatureId, instance }) => {
      const creature = this.roster?.get(creatureId)
      return creature ? [{ creature, instance }] : []
    })
  }

  /** Per-frame: the friend's creatures wander in their pens. */
  public update(dt: number, now: number): void {
    this.residents?.update(dt, now)
    this.employees?.update(dt)
  }

  public begin(snapshot: ParkSnapshotData): void {
    const { scene, build, residents, employees, camera, ui, maps, railway, train } = this.systems
    if (this.isVisiting()) this.end(false)
    if (!maps.isAtHub()) {
      ui.showToast('🧭 Go home before visiting a friend')
      return
    }

    const grid = new PenGrid()
    const roster = new Roster()
    if (!grid.restore(snapshot.grid) || !roster.restore(snapshot.roster).valid) {
      ui.showToast('⚠️ Could not read your friend’s park')
      return
    }
    const heightAt = (x: number, z: number) => scene.terrainSystem.getFloorHeightAt(x, z)

    build.setHubOpen(false) // hides and locks the guest's own park
    residents.setVisible(false)
    employees.setVisible(false)
    railway.showFriend(snapshot.railway, grid.getBounds(), snapshot.train)
    if (snapshot.train !== undefined) train?.setCopying(true)
    this.view = new ParkView(scene.scene, grid, heightAt, scene.terrainSystem.getGround())
    // Trees and shrubs make room for the friend's land, and the map shows it
    scene.layout.add(buildZoneFootprint(grid.getBounds()))
    this.roster = roster
    this.residents = new ResidentManager({ scene: scene.scene, roster, grid, camera, heightAt })
    this.employees = new EmployeeManager({
      scene: scene.scene,
      camera,
      grid,
      roster,
      residents: this.residents,
      staff: visitedTeam(snapshot.staff, roster, grid),
      heightAt,
    })
    ui.showToast(
      `🏡 Visiting your friend’s park: ${grid.getPens().length} pen(s), ${roster.count()} creatures`,
      4000
    )
  }

  /** Leave the friend's park and bring the guest's own back. */
  public end(announce = true): void {
    if (!this.view) return
    const { scene, build, residents, employees, ui, railway, train } = this.systems
    this.employees?.dispose()
    this.employees = null
    this.residents?.dispose()
    scene.scene.remove(this.view.group)
    this.view.dispose()
    this.view = null
    this.residents = null
    train?.setCopying(false)
    railway.showOwn()
    this.roster = null
    build.setHubOpen(true)
    residents.setVisible(true)
    employees.setVisible(true)
    if (announce) ui.showToast('🏠 Back in your own park')
  }
}
