/**
 * The park sign, top left: the coins, the park's tier (click it to see what the next one needs)
 * and the time of day.
 */

import { icon, setText } from '../kit'

export class CurrencyDisplay {
  private balanceElement: HTMLElement
  private tierElement: HTMLElement
  private clock: HTMLElement | null
  private balance: number | null = null
  private night: boolean | null = null
  private flash: ReturnType<typeof setTimeout> | null = null

  constructor() {
    this.balanceElement = document.getElementById('currency-display') as HTMLElement
    this.tierElement = document.getElementById('park-tier') as HTMLElement
    this.clock = document.getElementById('dayNightToggle')
  }

  /** Update the displayed balance, tinting it for a moment to show which way it went. */
  public updateBalance(amount: number): void {
    const before = this.balance
    this.balance = amount
    setText(this.balanceElement, `🪙 ${amount.toLocaleString('en-US')}`)
    if (before === null || before === amount) return
    this.balanceElement.classList.toggle('up', amount > before)
    this.balanceElement.classList.toggle('down', amount < before)
    if (this.flash) clearTimeout(this.flash)
    this.flash = setTimeout(() => this.balanceElement.classList.remove('up', 'down'), 700)
  }

  /** Called when the player clicks the tier (to show what the next tier needs). */
  public onTierClick(callback: () => void): void {
    this.tierElement.addEventListener('click', callback)
  }

  /** Show the park tier (GDD 15.1); the hint says what the next tier needs, on hover. */
  public setTier(name: string, hint: string): void {
    this.tierElement.textContent = name
    this.tierElement.title = hint
  }

  /** Show the time ("08:40") beside a sun or a moon. */
  public setClock(time: string, night: boolean): void {
    if (!this.clock) return
    const text = this.clock.querySelector('.clock')
    if (text && text.textContent !== time) text.textContent = time
    if (night === this.night) return
    this.night = night
    this.clock.querySelector('.icon')?.remove()
    this.clock.prepend(icon(night ? 'moon' : 'sun'))
  }
}
