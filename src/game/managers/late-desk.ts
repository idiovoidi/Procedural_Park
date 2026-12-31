import { log } from '@core/utils'

/** What fills in a menu and carries out what is pressed in it. */
interface Desk {
  refresh(): void
}

/**
 * The working half of a menu, fetched the first time the menu opens so it isn't part of the first
 * download. The menu itself opens straight away (its own code is lazy too) and is filled in as
 * soon as the desk is here.
 */
export class LateDesk<T extends Desk> {
  private readonly load: () => Promise<T>
  private desk: Promise<T> | null = null

  constructor(load: () => Promise<T>) {
    this.load = load
  }

  public toggle(panel: { toggle(): void }): void {
    panel.toggle()
    this.with((desk) => desk.refresh())
  }

  /** Do something with the desk, once it is here. */
  public with(use: (desk: T) => void): void {
    this.desk ??= this.load()
    this.desk.then(use, (error) => {
      this.desk = null // the next press tries again
      log.warn('A menu could not be loaded', error)
    })
  }
}
