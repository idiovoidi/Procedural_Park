import { GAME_CONFIG } from '@core/constants'
import { EVOLUTION } from '@core/constants/evolution-config'
import type { CreatureInstance } from '@systems/creatures'
import {
  AGES,
  changesBetween,
  Evolution,
  type Kind,
  loadWorld,
  REGIONS,
  SITES,
  saveWorld,
} from '@systems/evolution'
import {
  type BoardKind,
  type BoardPicture,
  KinlandsBoard,
  KinlandsNews,
} from '@ui/components/kinlands-board'
import type { GameSystems } from '../SystemsCoordinator'
import { CampField, kindColor } from './camps'
import { Herd } from './herd'
import { Portraits } from './portraits'
import { countOf, homesOf, lineOf, nameOf, newsSince } from './story'

const { SEASON_TICKS, MAX_CATCH_UP } = EVOLUTION

/** Seasons worked out in one frame when there are many to catch up on. */
const SEASONS_A_FRAME = 8
/** How near a story stone the player must stand to read it. */
const READ_RANGE_M = 4.6
/** Away for fewer seasons than this, nothing is worth reporting. */
const NEWS_AFTER = 8
/** The most telling lines of news shown at once. */
const NEWS_LINES = 3
const CHANGES_SHOWN = 4
const KINDS_SHOWN = 14
/** Half the width of the map on the board, in metres. */
const MAP_REACH = 132

export interface KinlandsSave {
  world: unknown
  /** Park ticks not yet lived through. */
  ticks: number
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`

/**
 * KinlandsSession
 * The world whose creatures evolve, once its code has loaded: keeps its seasons in step with the
 * park clock wherever the player is, and while they are there, stands up the camps, brings the
 * near ones to life and opens the board at a story stone.
 */
export class KinlandsSession {
  private readonly systems: GameSystems
  private world: Evolution
  private ticks: number
  private camps: CampField | null = null
  private herd: Herd | null = null
  private board: KinlandsBoard | null = null
  private readonly news = new KinlandsNews()
  private readonly portraits = new Portraits()
  private chosen = -1
  /** The season the news on the board counts from. */
  private newsFrom = -1

  constructor(systems: GameSystems, saved: KinlandsSave | null) {
    this.systems = systems
    this.ticks = saved?.ticks ?? 0
    const world = saved ? loadWorld(saved.world) : null
    if (world) this.world = world
    else {
      this.world = Evolution.begin()
      this.ticks = Math.max(this.ticks, EVOLUTION.HEAD_START * SEASON_TICKS)
    }
  }

  /** The simulation itself, for tests and tools. */
  public getWorld(): Evolution {
    return this.world
  }

  public getHerd(): Herd | null {
    return this.herd
  }

  public addTicks(count: number): void {
    this.ticks = Math.min(this.ticks + count, MAX_CATCH_UP * SEASON_TICKS)
  }

  public serialize(): KinlandsSave {
    const world = saveWorld(this.world)
    // Reloading starts at home, so a save made here counts as having just left
    if (this.camps) world.seen = this.world.season
    return { world, ticks: this.ticks }
  }

  public update(dt: number): void {
    for (let i = 0; i < SEASONS_A_FRAME && this.ticks >= SEASON_TICKS; i++) this.season()
    if (!this.camps || !this.herd) return
    if (this.camps.update(dt)) this.light()
    this.herd.setNight(this.systems.scene.getDayNightMode() === 'night')
    const at = this.systems.camera.getPlayerPosition()
    this.herd.update(dt, { x: at.x, z: at.z })
  }

  /** One season, played out for whoever is near enough to see it. */
  private season(): void {
    this.ticks -= SEASON_TICKS
    this.herd?.handBack()
    const report = this.world.step()
    this.herd?.play(report)
    this.camps?.sync()
    if (this.board?.isOpen()) this.renderBoard()
  }

  // ---- Coming and going -----------------------------------------------------------------------

  public enter(): void {
    if (this.camps) return
    while (this.ticks >= SEASON_TICKS) this.season()
    const { scene, creatures, camera } = this.systems
    const { terrainSystem } = scene
    const heightAt = (x: number, z: number) => terrainSystem.getFloorHeightAt(x, z)
    this.camps = new CampField(this.world, heightAt, terrainSystem.getGround())
    scene.scene.add(this.camps.group)
    this.camps.sync(true)
    this.light()
    this.herd = new Herd(this.world, {
      spawn: (genome, x, z) => creatures.addWild(genome, x, z),
      remove: (creature) => creatures.removeCreature(creature),
      heightAt,
    })
    const at = camera.getPlayerPosition()
    this.herd.arrive({ x: at.x, z: at.z })
    this.greet()
  }

  public leave(): void {
    if (!this.camps) return
    this.world.state.seen = this.world.season
    this.news.hide()
    this.board?.close()
    this.herd?.dispose()
    this.camps.dispose()
    this.herd = null
    this.camps = null
    this.systems.scene.setAwayLamps([])
  }

  private light(): void {
    this.systems.scene.setAwayLamps(this.camps?.getLamps() ?? [])
  }

  /** Say what changed since the last visit, or how to find out on the first one. */
  private greet(): void {
    const { seen } = this.world.state
    const first = seen < 0
    this.newsFrom = first ? 0 : seen
    const news = newsSince(this.world, this.newsFrom)
    const kind = news.newKinds[0]
    const key = this.systems.input.isPadConnected() ? 'B' : 'E'
    if (first) {
      this.news.show(
        'Creatures here evolve by themselves',
        [
          'Each region suits a different body',
          'They go on living while you are away',
          'Every camp has a story stone to read',
        ],
        this.face(kind ?? this.commonest()),
        { key, onRead: () => this.openBoard() }
      )
      return
    }
    if (news.seasons < NEWS_AFTER || news.lines.length === 0) return
    this.news.show(
      `${news.seasons} seasons went by`,
      news.lines.slice(0, NEWS_LINES),
      this.face(kind ?? this.commonest()),
      { key, onRead: () => this.openBoard(kind?.id) }
    )
  }

  private face(kind: Kind | undefined): HTMLElement | null {
    return kind ? this.portraits.of(this.world.portrait(kind), nameOf(this.world, kind)) : null
  }

  private commonest(): Kind | undefined {
    return this.living()[0]
  }

  private living(): Kind[] {
    return this.world
      .livingKinds()
      .filter((k) => countOf(this.world, k.id) > 0)
      .sort((a, b) => countOf(this.world, b.id) - countOf(this.world, a.id))
  }

  // ---- The story stones -----------------------------------------------------------------------

  /** What standing here offers, if anything. */
  public prompt(): string | null {
    const camp = this.campHere()
    if (!camp) return null
    const kind = this.world.kind(camp.kind)
    return kind ? `Read the story of the ${nameOf(this.world, kind)}` : null
  }

  /** The use key while the arrival card is up opens the board. */
  public readNews(): boolean {
    return this.news.follow()
  }

  public use(): boolean {
    const camp = this.campHere()
    if (!camp) return false
    this.openBoard(camp.kind)
    return true
  }

  private campHere() {
    if (!this.camps) return null
    const at = this.systems.camera.getPlayerPosition()
    return this.camps.campAt(at.x, at.z, READ_RANGE_M)
  }

  public openBoard(kind = this.commonest()?.id ?? -1): void {
    this.news.hide()
    if (!this.board) {
      this.board = new KinlandsBoard()
      const { audio, scene } = this.systems
      this.board.setAudioCallbacks({
        onClick: () => audio.playSoundEffect('ui_click', GAME_CONFIG.AUDIO_UI_CLICK),
      })
      this.board.onChoose = (id) => {
        this.chosen = id
        this.renderBoard()
      }
      this.board.onClosed = () => this.portraits.clearQueue()
      this.board.setMap({
        reach: MAP_REACH,
        colorAt: (x, z) => scene.terrainSystem.getMapColorAt(x, z) ?? [109, 134, 86],
        labels: [
          { text: REGIONS.frost.name, x: 0, z: -112 },
          { text: 'Sunbrow', x: 98, z: 6 },
          { text: REGIONS.fen.name, x: 4, z: 120 },
          { text: 'Deepshade', x: -92, z: 8 },
          { text: 'Crossing', x: 0, z: 4 },
        ],
      })
    }
    this.chosen = kind
    this.renderBoard()
    this.board.open()
  }

  private renderBoard(): void {
    const { world } = this
    const living = this.living()
    const chosen = living.find((k) => k.id === this.chosen) ?? living[0]
    const { state } = world
    this.board?.render({
      season: world.season,
      age: AGES[state.age],
      news: newsSince(world, this.newsFrom).lines.slice(0, NEWS_LINES),
      pictures: this.pictures(),
      kinds: living.slice(0, KINDS_SHOWN).map((k) => ({
        id: k.id,
        name: nameOf(world, k),
        color: css(kindColor(k)),
        count: countOf(world, k.id),
      })),
      chosen: chosen ? this.describe(chosen) : null,
    })
  }

  private pictures(): BoardPicture[] {
    const { state } = this.world
    const now = {
      season: state.season,
      camps: state.camps.map((c) => [c.site, c.kind, c.members.length] as [number, number, number]),
    }
    const past = state.history.filter((p) => p.season < state.season)
    return [...past, now].map(({ season, camps }) => ({
      season,
      camps: camps.map(([site, id, size]) => {
        const kind = this.world.kind(id)
        return {
          x: SITES[site].x,
          z: SITES[site].z,
          size,
          kind: id,
          color: css(kind ? kindColor(kind) : 0x9a958c),
        }
      }),
    }))
  }

  private describe(kind: Kind): BoardKind {
    const { world } = this
    const root = world.kind(kind.root) ?? kind
    const name = nameOf(world, kind)
    const homes = homesOf(world, kind.id)
    const camps = world.state.camps.filter((c) => c.kind === kind.id).length
    const count = countOf(world, kind.id)
    const places = homes.map((r) => REGIONS[r].name).join(' and ')
    return {
      id: kind.id,
      name,
      color: css(kindColor(kind)),
      where:
        camps > 0
          ? `${places}: ${count} ${count === 1 ? 'creature' : 'creatures'} in ${camps} ${camps === 1 ? 'camp' : 'camps'}`
          : `${count} left, among another kind`,
      before: this.portraits.of(world.portrait(root, root.first), `The first ${name}`),
      now: this.portraits.of(world.portrait(kind), name),
      beforeName:
        root === kind ? `Season ${root.born}` : `${nameOf(world, root)}, season ${root.born}`,
      changes: changesBetween(
        { form: root.form, look: root.first },
        kind,
        homes[0] ?? kind.region
      ).slice(0, CHANGES_SHOWN),
      line: lineOf(world, kind).map((k) => ({
        id: k.id,
        name: nameOf(world, k),
        color: css(kindColor(k)),
        living: k.died < 0 && countOf(world, k.id) > 0,
      })),
    }
  }

  // ---- What the player does to them -----------------------------------------------------------

  public onFed(creature: CreatureInstance): boolean {
    return this.herd?.bodyOf(creature) !== null && this.world.favour(creature.genome.seed)
  }

  /** Why a creature can't be crated, or null if it can. */
  public refusal(creature: CreatureInstance): string | null {
    if (!this.herd?.bodyOf(creature)) return null
    return this.world.canTake(creature.genome.seed)
      ? null
      : 'This camp is too small to lose anyone. Try a bigger one'
  }

  public onCrated(creature: CreatureInstance): void {
    this.herd?.release(creature)
    this.world.take(creature.genome.seed)
  }

  public dispose(): void {
    this.leave()
    this.portraits.dispose()
  }
}
