/**
 * BuildInput
 * Reads the mouse, touch and keyboard for build mode and reports what the player means: press,
 * drag and release to build, right-click to remove, and moving the view from above. It knows the
 * two views (from above with a free pointer, on foot with the crosshair) but no building rules.
 */

import { GAME_CONFIG } from '@core/constants'

const V = GAME_CONFIG.ECONOMY.BUILD.VIEW

export interface ScreenPoint {
  x: number
  y: number
}

export interface BuildInputHandlers {
  isAbove: () => boolean
  /** The main button went down over the view: a build (or a drag) starts at the pointer. */
  onPress: () => void
  /** It came up: build whatever the drag covers. */
  onRelease: () => void
  /** The drag was called off (Esc, right button, a second finger). */
  onCancel: () => boolean
  onRemoveAt: () => void
  /** The pointer moved over the view, or left it (null). */
  onPointer: (at: ScreenPoint | null) => void
  onTurn: (radians: number) => void
  onZoom: (factor: number) => void
  /** Drag the ground itself, in pixels. */
  onPan: (dx: number, dy: number) => void
  onStep: (direction: 1 | -1) => void
  onPick: (index: number) => void
  onTab: (index: number) => void
  onRemoveTool: () => void
  onUndo: () => void
  onRedo: () => void
  onToggleView: () => void
  onLeave: () => void
}

const isView = (target: EventTarget | null): target is HTMLCanvasElement =>
  target instanceof HTMLCanvasElement && target.id !== 'mini-map-canvas'

export class BuildInput {
  private readonly on: BuildInputHandlers
  private listening = false
  /** The right or middle button is down: where, and whether it has moved enough to be a drag. */
  private grab: { button: number; last: ScreenPoint; moved: number } | null = null
  private readonly fingers = new Map<number, ScreenPoint>()
  /** Two fingers have been down, so lifting them must not build. */
  private gesture = false

  constructor(handlers: BuildInputHandlers) {
    this.on = handlers
  }

  public start(): void {
    if (this.listening) return
    this.listening = true
    // Capture phase, so build mode's keys win over the game's own (Q collects, C rides).
    window.addEventListener('keydown', this.onKeyDown, true)
    window.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerCancel)
    window.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('wheel', this.onWheel, { passive: false })
  }

  public stop(): void {
    if (!this.listening) return
    this.listening = false
    this.grab = null
    this.fingers.clear()
    this.gesture = false
    window.removeEventListener('keydown', this.onKeyDown, true)
    window.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerCancel)
    window.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('wheel', this.onWheel)
  }

  // ---- Keys ---------------------------------------------------------------------------------

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLElement && e.target.matches('input, textarea, select')) return
    // An open menu has the keyboard.
    if (document.querySelector('.modal-overlay:not(.hidden), #world-map:not(.hidden)')) return
    if (!this.handleKey(e)) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }

  /** Returns true when the key was build mode's. */
  private handleKey(e: KeyboardEvent): boolean {
    const key = e.key.toLowerCase()
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (key === 'y' || (key === 'z' && e.shiftKey)) this.on.onRedo()
      else if (key === 'z') this.on.onUndo()
      else return false
      return true
    }
    if (e.altKey) return false
    // The digit row by position: with Shift held the key itself reads "!" or "@".
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? /^[1-9]$/.exec(e.key)?.[0]
    if (digit) {
      if (!e.repeat) {
        if (e.shiftKey) this.on.onTab(Number(digit) - 1)
        else this.on.onPick(Number(digit) - 1)
      }
      return true
    }
    if (key === 'x' || key === 'delete') {
      if (!e.repeat) this.on.onRemoveTool()
      return true
    }
    if (key === 'c') {
      if (!e.repeat) this.on.onToggleView()
      return true
    }
    if (key === 'escape') {
      if (!this.on.onCancel()) this.on.onLeave()
      return true
    }
    // Held to turn the view from above (read each frame through the input manager).
    return false
  }

  // ---- Mouse and touch ------------------------------------------------------------------------

  private onPointerDown = (e: PointerEvent): void => {
    if (!isView(e.target)) return
    if (!this.on.isAbove()) {
      // On foot: the first click into the view only captures the mouse, so it must not build.
      if (!document.pointerLockElement) return
      if (e.button === 0) this.on.onPress()
      else if (e.button === 2 && !this.on.onCancel()) this.on.onRemoveAt()
      return
    }
    const at = { x: e.clientX, y: e.clientY }
    if (e.pointerType === 'touch') {
      this.fingers.set(e.pointerId, at)
      if (this.fingers.size > 1) {
        this.gesture = true
        this.on.onCancel()
        this.on.onPointer(null)
      } else {
        this.on.onPointer(at)
        this.on.onPress()
      }
      return
    }
    this.on.onPointer(at)
    if (e.button === 0) this.on.onPress()
    else if (!this.on.onCancel()) this.grab = { button: e.button, last: at, moved: 0 }
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.on.isAbove()) return
    const at = { x: e.clientX, y: e.clientY }
    if (e.pointerType === 'touch') {
      this.moveFinger(e.pointerId, at)
      return
    }
    if (this.grab) {
      const dx = at.x - this.grab.last.x
      const dy = at.y - this.grab.last.y
      this.grab.last = at
      this.grab.moved += Math.hypot(dx, dy)
      if (this.grab.moved < V.DRAG_SLOP_PX) return
      if (this.grab.button === 2) {
        this.on.onTurn(-dx * V.TURN_RAD_PER_PX)
        this.on.onZoom(Math.exp(dy * V.ZOOM_PER_WHEEL_PX * 3))
      } else {
        this.on.onPan(dx, dy)
      }
      return
    }
    // Keep following while a drag is under way, even across the bar.
    this.on.onPointer(isView(e.target) || e.buttons & 1 ? at : null)
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.on.isAbove()) {
      if (e.button === 0) this.on.onRelease()
      return
    }
    if (e.pointerType === 'touch') {
      this.fingers.delete(e.pointerId)
      if (!this.gesture) this.on.onRelease()
      if (this.fingers.size === 0) {
        this.gesture = false
        this.on.onPointer(null)
      }
      return
    }
    if (this.grab?.button === e.button) {
      const clicked = this.grab.moved < V.DRAG_SLOP_PX
      this.grab = null
      if (clicked && e.button === 2) this.on.onRemoveAt()
      return
    }
    if (e.button === 0) this.on.onRelease()
  }

  private onPointerCancel = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId)
    this.grab = null
    if (this.fingers.size === 0) this.gesture = false
    this.on.onCancel()
  }

  /** One finger draws; two move, pinch and twist the view. */
  private moveFinger(id: number, at: ScreenPoint): void {
    const before = this.fingers.get(id)
    if (!before) return
    if (this.fingers.size === 1 && !this.gesture) {
      this.fingers.set(id, at)
      this.on.onPointer(at)
      return
    }
    const other = [...this.fingers.entries()].find(([key]) => key !== id)?.[1]
    this.fingers.set(id, at)
    if (!other) return
    // Each finger moves the middle of the pair by half its own travel.
    this.on.onPan((at.x - before.x) / 2, (at.y - before.y) / 2)
    const was = Math.hypot(before.x - other.x, before.y - other.y)
    const now = Math.hypot(at.x - other.x, at.y - other.y)
    if (was > 1 && now > 1) this.on.onZoom(was / now)
    let turn =
      Math.atan2(at.y - other.y, at.x - other.x) -
      Math.atan2(before.y - other.y, before.x - other.x)
    if (turn > Math.PI) turn -= 2 * Math.PI
    if (turn < -Math.PI) turn += 2 * Math.PI
    this.on.onTurn(turn)
  }

  private onWheel = (e: WheelEvent): void => {
    if (e.deltaY === 0 || !isView(e.target)) return
    if (this.on.isAbove()) {
      e.preventDefault()
      this.on.onZoom(Math.exp(e.deltaY * V.ZOOM_PER_WHEEL_PX))
    } else if (document.pointerLockElement) {
      this.on.onStep(e.deltaY > 0 ? 1 : -1)
    }
  }

  private onContextMenu = (e: MouseEvent): void => {
    if (isView(e.target)) e.preventDefault()
  }
}
