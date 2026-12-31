/**
 * Dialog
 * The one window every menu opens in: a sign board with a title, a close button and a scrolling
 * body. Opening one closes whichever was open, frees the mouse from the 3D view, and closing it
 * hands the mouse back, so a menu can always be clicked and never leaves the player stuck.
 *
 * Screen-reader roles, focus and Escape come from ui/accessibility.ts, which watches every
 * `.modal-overlay`.
 */

import type { UICallbacks } from '@core/types'
import { el, setText } from './dom'
import { type IconName, icon } from './icons'

export interface DialogOptions {
  id: string
  title: string
  icon: IconName
  /** `narrow` for a short list, `wide` for grids and tables. */
  size?: 'narrow' | 'wide'
  /** The world shows round it and can be used: no shade, and a click beside it doesn't close it. */
  seeThrough?: boolean
}

/** The dialog on screen, if any. */
let current: Dialog | null = null
/** The mouse was steering the camera when the menus opened. */
let returnMouse = false
let toggleListener: ((open: boolean) => void) | null = null

/** Hear every menu open and close (one listener: the sound). */
export function onDialogToggle(listener: ((open: boolean) => void) | null): void {
  toggleListener = listener
}

export class Dialog {
  protected readonly overlay: HTMLDivElement
  protected readonly body: HTMLDivElement
  /** Space in the title bar for a balance, tabs or a link. */
  protected readonly headerSide: HTMLDivElement
  protected audio: UICallbacks = {}
  private readonly title: HTMLHeadingElement
  private open_ = false

  constructor(options: DialogOptions) {
    this.overlay = el('div', `modal-overlay hidden${options.seeThrough ? ' see-through' : ''}`)
    this.overlay.id = options.id
    this.overlay.style.display = 'none'

    const board = el('div', `market-modal board ${options.size ?? ''}`.trim())
    const header = el('div', 'board-header')
    this.title = el('h2', undefined, options.title)
    header.append(icon(options.icon, 'board-icon'), this.title)
    this.headerSide = el('div', 'board-side')
    const close = el('button', 'close-btn')
    close.type = 'button'
    close.title = 'Close (Esc)'
    close.setAttribute('aria-label', 'Close')
    close.append(icon('close'))
    close.addEventListener('click', () => {
      this.audio.onClick?.()
      this.close()
    })
    header.append(this.headerSide, close)

    this.body = el('div', 'board-body')
    board.append(header, this.body)
    this.overlay.append(board)
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay && !options.seeThrough) this.close()
    })
    document.body.appendChild(this.overlay)
  }

  public setAudioCallbacks(callbacks: UICallbacks): void {
    this.audio = callbacks
  }

  /** Change the title, for a dialog about one thing (a creature's stats). */
  protected setTitle(title: string): void {
    setText(this.title, title)
    this.overlay.setAttribute('aria-label', title)
  }

  public isOpen(): boolean {
    return this.open_
  }

  public open(): void {
    if (this.open_) return
    if (!current) {
      returnMouse = document.pointerLockElement !== null
      if (returnMouse) document.exitPointerLock()
    }
    const previous = current
    current = this
    previous?.hide()
    this.open_ = true
    this.overlay.classList.remove('hidden')
    this.overlay.style.display = 'flex'
    this.onOpen()
    toggleListener?.(true)
  }

  public close(): void {
    if (!this.open_) return
    this.hide()
    if (current !== this) return
    current = null
    toggleListener?.(false)
    if (returnMouse) {
      returnMouse = false
      recaptureMouse()
    }
  }

  public toggle(): void {
    if (this.open_) this.close()
    else this.open()
  }

  /** Draw what the dialog shows; called each time it opens. */
  protected onOpen(): void {}

  /** Drop anything half done (a pending confirmation); called each time it closes. */
  protected onClose(): void {}

  /** Wrap an action so it clicks audibly, like every other button. */
  protected act(action: () => void): () => void {
    return () => {
      this.audio.onClick?.()
      action()
    }
  }

  private hide(): void {
    this.open_ = false
    this.overlay.classList.add('hidden')
    this.overlay.style.display = 'none'
    this.onClose()
  }
}

/** A coin balance for a dialog's title bar. */
export function balanceTag(): { node: HTMLElement; set: (balance: number) => void } {
  const node = el('span', 'balance')
  const set = (balance: number) => setText(node, `🪙 ${balance.toLocaleString('en-US')}`)
  set(0)
  return { node, set }
}

/** Steer with the mouse again. The browser may refuse; a click in the view does it then. */
function recaptureMouse(): void {
  try {
    const request = document.querySelector('canvas')?.requestPointerLock?.() as
      | Promise<void>
      | undefined
    request?.catch(() => {})
  } catch {
    // Not allowed right now: clicking the view captures the mouse as usual.
  }
}
