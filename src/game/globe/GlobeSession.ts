import { GAME_CONFIG } from '@core/constants'
import type { HoloGlobe } from '@rendering/scene/globe/HoloGlobe'
import { WorldPicker } from '@ui/components/world-picker'
import * as THREE from 'three'
import type { GameSystems } from '../SystemsCoordinator'
import { tellGlobe } from './globe-moments'
import { worldCards } from './world-cards'

const { PICKER } = GAME_CONFIG.MAPS.GLOBE

const _to = new THREE.Vector3()
const _middle = new THREE.Vector3()
const _look = new THREE.Matrix4()
const _turn = new THREE.Quaternion()
const _point = new THREE.Vector2()

/**
 * GlobeSession
 * Choosing a world at a globe: the view glides up to it, the board opens beside it, and the globe
 * turns to whatever is chosen. Ends by stepping back, or by setting off.
 */
export class GlobeSession {
  private readonly systems: GameSystems
  private readonly picker = new WorldPicker()
  private readonly caster = new THREE.Raycaster()
  private globe: HoloGlobe | null = null
  private chosen: string | null = null
  /** 0 as the view leaves the player's eyes, 1 once it is in place. */
  private arrived = 0
  private bearing = 0
  /** When the journey began, in ms; null while still choosing. */
  private leaving: { id: string; at: number; veil: HTMLElement } | null = null

  constructor(systems: GameSystems) {
    this.systems = systems
    const { audio } = systems
    this.picker.setAudioCallbacks({
      onClick: () => audio.playSoundEffect('ui_click', GAME_CONFIG.AUDIO_UI_CLICK),
    })
    this.picker.setCallbacks({
      onChoose: (id) => this.choose(id),
      onStep: (direction) => this.step(direction),
      onTravel: (id) => this.leave(id),
      onUnlock: (id) => this.unlock(id),
      onSpin: (dx) => this.globe?.spin(dx * PICKER.DRAG_RADIANS_PER_PX),
      onPoint: (x, y) => this.point(x, y),
      onClosed: () => this.end(),
    })
    const { input, maps, currency, codex, tier } = systems
    const refresh = () => this.refresh()
    for (const source of [maps, codex, tier]) source.onChange(refresh)
    currency.onBalanceChange(refresh)
    input.on('globe.previous', () => this.step(-1))
    input.on('globe.next', () => this.step(1))
    input.on('globe.confirm', () => this.isOpen() && this.picker.confirm())
    input.on('globe.close', () => this.picker.close())
  }

  public isOpen(): boolean {
    return this.globe !== null
  }

  public open(globe: HoloGlobe): void {
    if (this.globe) return
    const { camera, input, maps } = this.systems
    this.globe = globe
    const ball = globe.getBall()
    const from = camera.camera.position
    this.bearing = Math.atan2(from.x - ball.x, from.z - ball.z)
    this.arrived = 0
    const here = maps.getCurrentId()
    if (!this.chosen || this.chosen === here) {
      this.chosen = worldCards(this.systems).find((w) => w.state === 'open')?.id ?? 'greenwood'
    }
    globe.choose(this.chosen)
    input.setPadLayout('globe')
    camera.setViewDriver((view, dt) => this.drive(view, dt))
    window.addEventListener('keydown', this.swallowGameKeys, true)
    this.picker.open()
    this.refresh()
    tellGlobe('globe_open')
  }

  /** The picker has closed: give the view and the controls back. */
  private end(): void {
    if (!this.globe) return
    const { camera, input } = this.systems
    window.removeEventListener('keydown', this.swallowGameKeys, true)
    this.globe.choose(null)
    this.globe.setFlare(0)
    this.globe = null
    input.setPadLayout('walk')
    camera.camera.clearViewOffset()
    camera.setViewDriver(null)
  }

  /** While choosing, letters are not the park's shortcuts. */
  private swallowGameKeys = (e: KeyboardEvent): void => {
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey) {
      e.stopImmediatePropagation()
    }
  }

  private refresh(): void {
    if (!this.globe || !this.chosen) return
    this.picker.render({ worlds: worldCards(this.systems), chosen: this.chosen })
  }

  private choose(id: string): void {
    if (!this.globe || this.leaving) return
    if (id !== this.chosen) tellGlobe('globe_choose')
    this.chosen = id
    this.globe.choose(id)
    this.refresh()
  }

  private step(direction: 1 | -1): void {
    if (!this.globe) return
    const ids = worldCards(this.systems).map((w) => w.id)
    const at = ids.indexOf(this.chosen ?? '')
    this.choose(ids[(at + direction + ids.length) % ids.length])
  }

  private unlock(id: string): void {
    const { maps, currency, codex, tier, ui } = this.systems
    const result = maps.unlock(id, currency, {
      ownedSpecies: codex.ownedCount(),
      tier: tier.getIndex(),
    })
    const name = maps.getMaps().find((m) => m.id === id)?.name ?? 'The world'
    ui.showToast(result.ok ? `🧭 ${name} is open` : `⚠️ ${result.reason}`)
  }

  /** A click in the view: choose the beacon under it. */
  private point(x: number, y: number): void {
    const { camera } = this.systems.camera
    _point.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2)
    this.caster.setFromCamera(_point, camera)
    const id = this.globe?.pick(this.caster.ray)
    if (id) this.choose(id)
  }

  private leave(id: string): void {
    if (this.leaving || !this.globe) return
    const veil = document.createElement('div')
    veil.id = 'world-veil'
    veil.style.setProperty(
      '--world',
      worldCards(this.systems).find((w) => w.id === id)?.color ?? '#57e3e8'
    )
    document.body.append(veil)
    this.leaving = { id, at: performance.now(), veil }
    tellGlobe('globe_leave')
  }

  /** The globe has flared and the screen is covered: change worlds behind it, then uncover. */
  private depart(id: string, veil: HTMLElement): void {
    this.leaving = null
    this.picker.close()
    this.systems.maps.travel(id)
    // Two frames, so the new world has been drawn once before it is seen
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        veil.classList.add('lifting')
        veil.style.opacity = '0'
        setTimeout(() => veil.remove(), PICKER.VEIL_MS)
      })
    )
  }

  /** Pose the camera, frame by frame. */
  private drive(view: THREE.PerspectiveCamera, dt: number): void {
    const globe = this.globe
    if (!globe) return
    const stick = this.systems.input.getVirtualLookRate().x
    if (Math.abs(stick) > 0.05) globe.spin(stick * dt * PICKER.STICK_RADIANS_PER_S)

    if (this.leaving) {
      const share = Math.min(1, (performance.now() - this.leaving.at) / PICKER.FLARE_MS)
      globe.setFlare(share * share)
      this.leaving.veil.style.opacity = String(Math.max(0, share * 2 - 1))
      if (share === 1) {
        this.depart(this.leaving.id, this.leaving.veil)
        return
      }
    }

    const ball = globe.getBall()
    const board = this.picker.getBoard()
    const { innerWidth: w, innerHeight: h } = window
    // The board stands at one side, or along the bottom on a narrow screen
    const beside = board.width < w * 0.75
    const freeW = beside ? w - board.width : w
    const freeH = beside ? h : Math.max(h * 0.3, h - board.height)
    const half = Math.tan(THREE.MathUtils.degToRad(view.fov / 2))
    const share = Math.min(freeH / h, (freeW / w) * view.aspect)
    const away = (ball.r * PICKER.ROOM) / (half * share)
    _to.set(
      ball.x + Math.sin(this.bearing) * away,
      ball.y - ball.r * 0.1,
      ball.z + Math.cos(this.bearing) * away
    )
    _to.y = Math.max(_to.y, this.systems.scene.terrainSystem.getFloorHeightAt(_to.x, _to.z) + 0.6)
    _middle.set(ball.x, ball.y, ball.z)
    _look.lookAt(_to, _middle, view.up)
    _turn.setFromRotationMatrix(_look)

    this.arrived = Math.min(1, this.arrived + dt / PICKER.GLIDE_S)
    const ease = 1 - (1 - this.arrived) ** 3
    const player = this.systems.camera.getPlayerPosition()
    view.position.lerpVectors(player, _to, ease)
    view.quaternion.slerp(_turn, this.arrived === 1 ? 1 : Math.min(1, ease * 0.5 + dt * 4))
    view.setViewOffset(
      w,
      h,
      (beside ? board.width / 2 : 0) * ease,
      (beside ? 0 : (h - freeH) / 2) * ease,
      w,
      h
    )
  }
}
