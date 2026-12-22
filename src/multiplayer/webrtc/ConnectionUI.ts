import { icon } from '@ui/kit'
import type { ConnectionStatus } from '../types'
import { CONNECTION_UI_CSS } from './connection-ui-styles'

/**
 * ConnectionUI manages the user interface for WebRTC multiplayer connections
 * Provides modal overlay for connection management and status indicators
 */
export class ConnectionUI {
  private container: HTMLElement
  private modal: HTMLElement | null = null
  private status: ConnectionStatus = { state: 'disconnected' }
  private statusIndicator: HTMLElement | null = null
  private notificationContainer: HTMLElement | null = null

  // Callbacks for user interactions
  public onCreateSession: () => void = () => {}
  public onJoinSession: (offerData: string) => void = () => {}
  public onAnswerProvided: (answerData: string) => void = () => {}
  public onDisconnect: () => void = () => {}

  constructor() {
    this.container = document.body
    this.createStatusIndicator()
    this.injectStyles()
  }

  /**
   * Inject CSS styles for the multiplayer UI
   */
  private injectStyles(): void {
    if (document.getElementById('multiplayer-ui-styles')) return

    const style = document.createElement('style')
    style.id = 'multiplayer-ui-styles'
    style.textContent = CONNECTION_UI_CSS
    document.head.appendChild(style)
  }

  /**
   * Create the status indicator that shows connection state
   */
  private createStatusIndicator(): void {
    const indicator = document.createElement('div')
    indicator.className = 'mp-status-indicator disconnected'
    indicator.innerHTML = `
      <span class="mp-status-dot"></span>
      <span class="mp-status-text">Offline</span>
    `
    this.container.appendChild(indicator)
    this.statusIndicator = indicator
  }

  /**
   * Show the connection modal
   */
  public show(): void {
    if (this.modal) return
    if (document.pointerLockElement) document.exitPointerLock()

    const overlay = document.createElement('div')
    // Sharing the menus' overlay class gives it their focus handling and Escape.
    overlay.className = 'modal-overlay mp-modal-overlay'
    overlay.style.display = 'flex'
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.hide()
      }
    })

    const modal = document.createElement('div')
    modal.className = 'mp-modal market-modal board narrow'
    this.fill(modal)

    overlay.appendChild(modal)
    this.container.appendChild(overlay)
    this.modal = overlay

    this.attachEventListeners()
  }

  private fill(modal: HTMLElement): void {
    modal.innerHTML = this.createModalContent()
    modal.querySelector('.board-header')?.prepend(icon('online', 'board-icon'))
    modal.querySelector('.close-btn')?.append(icon('close'))
  }

  /**
   * Create the modal content HTML
   */
  private createModalContent(): string {
    const isConnected = this.status.state === 'connected'

    return `
      <div class="board-header">
        <h2>Play online</h2>
        <div class="board-side"></div>
        <button type="button" class="close-btn" data-action="close" title="Close (Esc)" aria-label="Close"></button>
      </div>
      <div class="board-body mp-modal-content">
        ${
          isConnected
            ? this.createConnectedView()
            : `
          <p class="note">Two players join by sending each other a code. One hosts, the other joins.</p>
          <div class="mp-button-group">
            <button type="button" class="btn" data-action="show-host">Host a friend</button>
            <button type="button" class="btn" data-action="show-guest">Join a friend</button>
          </div>

          <div class="mp-flow-container" data-flow="host">
            ${this.createHostFlow()}
          </div>

          <div class="mp-flow-container" data-flow="guest">
            ${this.createGuestFlow()}
          </div>
        `
        }
      </div>
    `
  }

  /**
   * Create the host flow UI
   */
  private createHostFlow(): string {
    return `
      <p class="note">Make a code and send it to your friend. They send one back.</p>
      <button type="button" class="btn main" data-action="create-session">Make my code</button>

      <div id="host-signal-container"></div>
      
      <div id="host-answer-input" style="display: none;">
        <label class="mp-input-group">Your friend's code
          <textarea id="answer-input" placeholder="Paste it here"></textarea>
        </label>
        <button type="button" class="btn main" data-action="submit-answer">Connect</button>
      </div>
    `
  }

  /**
   * Create the guest flow UI
   */
  private createGuestFlow(): string {
    return `
      <p class="note">Paste the code your friend sent, then send them the one you get.</p>
      <label class="mp-input-group">Your friend's code
        <textarea id="offer-input" placeholder="Paste it here"></textarea>
      </label>
      <button type="button" class="btn main" data-action="join-session">Make my code</button>

      <div id="guest-signal-container"></div>
    `
  }

  /**
   * Create the connected view
   */
  private createConnectedView(): string {
    const { latency } = this.status
    return `
      <p class="mp-connected">You are connected to your friend.</p>
      <p class="note">${latency === undefined ? '' : `The line between you takes ${latency} ms. `}Open Friends (4) to trade or visit.</p>
      <button type="button" class="btn danger" data-action="disconnect">Disconnect</button>
    `
  }

  /**
   * Attach event listeners to modal elements
   */
  private attachEventListeners(): void {
    if (!this.modal) return

    this.modal.querySelectorAll('[data-action]').forEach((element) => {
      element.addEventListener('click', (e) => {
        const action = (e.currentTarget as HTMLElement).dataset.action
        if (action) {
          this.handleAction(action)
        }
      })
    })
  }

  /**
   * Handle button actions
   */
  private handleAction(action: string): void {
    switch (action) {
      case 'close':
        this.hide()
        break
      case 'show-host':
        this.showFlow('host')
        break
      case 'show-guest':
        this.showFlow('guest')
        break
      case 'create-session':
        this.onCreateSession()
        break
      case 'join-session':
        this.handleJoinSession()
        break
      case 'submit-answer':
        this.handleSubmitAnswer()
        break
      case 'disconnect':
        this.onDisconnect()
        this.hide()
        break
    }
  }

  /**
   * Show a specific flow (host or guest)
   */
  private showFlow(flow: 'host' | 'guest'): void {
    if (!this.modal) return

    const flows = this.modal.querySelectorAll('.mp-flow-container')
    flows.forEach((f) => {
      f.classList.remove('active')
    })

    const targetFlow = this.modal.querySelector(`[data-flow="${flow}"]`)
    targetFlow?.classList.add('active')
  }

  /**
   * Handle join session action
   */
  private handleJoinSession(): void {
    if (!this.modal) return

    const input = this.modal.querySelector('#offer-input') as HTMLTextAreaElement
    const offerData = input?.value.trim()

    if (!offerData) {
      this.showNotification("Paste your friend's code first", 3000)
      return
    }

    try {
      // Validate JSON
      JSON.parse(offerData)
      this.onJoinSession(offerData)
    } catch (_error) {
      this.showNotification('That code is not complete. Copy all of it.', 3000)
    }
  }

  /**
   * Handle submit answer action
   */
  private handleSubmitAnswer(): void {
    if (!this.modal) return

    const input = this.modal.querySelector('#answer-input') as HTMLTextAreaElement
    const answerData = input?.value.trim()

    if (!answerData) {
      this.showNotification("Paste your friend's code first", 3000)
      return
    }

    try {
      // Validate JSON
      JSON.parse(answerData)
      this.onAnswerProvided(answerData)
    } catch (_error) {
      this.showNotification('That code is not complete. Copy all of it.', 3000)
    }
  }

  /**
   * Hide the connection modal
   */
  public hide(): void {
    if (this.modal) {
      this.container.removeChild(this.modal)
      this.modal = null
    }
  }

  /**
   * Dispose of the UI and clean up
   */
  public dispose(): void {
    this.hide()
    if (this.statusIndicator) {
      this.container.removeChild(this.statusIndicator)
      this.statusIndicator = null
    }
    if (this.notificationContainer) {
      this.container.removeChild(this.notificationContainer)
      this.notificationContainer = null
    }
  }

  /**
   * Update the connection status
   */
  public updateStatus(status: ConnectionStatus): void {
    const wasConnected = this.status.state === 'connected'
    this.status = status

    if (this.statusIndicator) {
      const text = this.statusIndicator.querySelector('.mp-status-text') as HTMLElement
      this.statusIndicator.classList.remove('disconnected', 'connecting', 'connected', 'error')
      this.statusIndicator.classList.add(status.state)
      const words = {
        disconnected: 'Offline',
        connecting: 'Connecting',
        connected: 'Connected to a friend',
        error: 'Connection failed',
      }
      text.textContent = words[status.state]
    }

    // Connected or no longer: an open window has to say so. In between, it holds pasted codes.
    if (this.modal && (status.state === 'connected' || wasConnected)) {
      this.refreshModal()
    }
  }

  /**
   * Refresh the modal content
   */
  private refreshModal(): void {
    if (!this.modal) return

    const modalContent = this.modal.querySelector('.mp-modal')
    if (modalContent) {
      this.fill(modalContent as HTMLElement)
      this.attachEventListeners()
    }
  }

  /**
   * Show signal data (offer or answer) in the modal
   */
  public showSignalData(data: string, type: 'offer' | 'answer'): void {
    if (!this.modal) return

    const containerId = type === 'offer' ? 'host-signal-container' : 'guest-signal-container'
    const container = this.modal.querySelector(`#${containerId}`)

    if (!container) return

    const instruction =
      type === 'offer'
        ? 'Send this to your friend, then paste the one they send back.'
        : 'Send this back to your friend. You are in as soon as they paste it.'

    container.innerHTML = `
      <p class="note">${instruction}</p>
      <div class="mp-signal-data">
        <div class="mp-signal-data-content"></div>
        <button type="button" class="btn mp-copy-btn">Copy</button>
      </div>
    `
    const content = container.querySelector('.mp-signal-data-content')
    if (content) content.textContent = data
    container.querySelector('.mp-copy-btn')?.addEventListener('click', () => {
      navigator.clipboard.writeText(data).then(() => this.showNotification('Copied', 2000))
    })

    // Show answer input for host after offer is generated
    if (type === 'offer') {
      const answerInput = this.modal.querySelector('#host-answer-input') as HTMLElement
      if (answerInput) {
        answerInput.style.display = 'block'
      }
    }
  }

  /**
   * Show a notification message
   */
  public showNotification(message: string, duration: number = 3000): void {
    const notification = document.createElement('div')
    notification.className = 'mp-notification'
    notification.textContent = message

    this.container.appendChild(notification)

    setTimeout(() => notification.remove(), duration)
  }
}
