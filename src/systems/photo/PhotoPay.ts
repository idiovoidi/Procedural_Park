/**
 * Photo pay
 * Decides what a photo earns, so photography pays for finding and framing creatures, not for
 * pressing T. A photo with no creature in it pays nothing. Each wild creature pays once per park
 * day; a better shot of it the same day pays the difference, so a careful retake is still worth
 * it. Repeat shots still go to the gallery and count toward studying a species.
 */

export interface PhotoPaySnapshot {
  version: 1
  /** The park day these payments belong to. */
  day: number
  /** [creature genome seed, coins paid for it today]. */
  paid: Array<[number, number]>
}

export type PhotoPayChange = () => void

export class PhotoPay {
  private day = 0
  private paid = new Map<number, number>()
  private listeners = new Set<PhotoPayChange>()

  /**
   * What a photo pays. `subject` is the creature's genome seed (null when the frame is empty),
   * `reward` what the shot's score is worth and `day` the park day it was taken on.
   */
  public claim(subject: number | null, reward: number, day: number): number {
    if (subject === null || !Number.isFinite(subject)) return 0
    if (!Number.isFinite(reward) || reward <= 0) return 0
    this.startDay(day)
    const before = this.paid.get(subject) ?? 0
    if (reward <= before) return 0
    this.paid.set(subject, reward)
    this.emit()
    return Math.floor(reward - before)
  }

  /** What a creature has already earned today (0 if nothing, or on a new day). */
  public paidToday(subject: number, day: number): number {
    return day === this.day ? (this.paid.get(subject) ?? 0) : 0
  }

  public onChange(listener: PhotoPayChange): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  public serialize(): PhotoPaySnapshot {
    return { version: 1, day: this.day, paid: [...this.paid] }
  }

  /** Restore from a save. Bad entries are skipped; returns false if the data is unusable. */
  public restore(data: unknown): boolean {
    this.day = 0
    this.paid.clear()
    if (typeof data !== 'object' || data === null) return false
    const d = data as Partial<PhotoPaySnapshot>
    if (d.version !== 1 || typeof d.day !== 'number' || !Number.isFinite(d.day)) return false
    this.day = Math.max(0, Math.floor(d.day))
    if (Array.isArray(d.paid)) {
      for (const entry of d.paid) {
        if (!Array.isArray(entry) || entry.length !== 2) continue
        const [seed, coins] = entry
        if (typeof seed !== 'number' || !Number.isFinite(seed)) continue
        if (typeof coins !== 'number' || !Number.isFinite(coins) || coins <= 0) continue
        this.paid.set(seed, coins)
      }
    }
    this.emit()
    return true
  }

  private startDay(day: number): void {
    const d = Number.isFinite(day) ? Math.floor(day) : 0
    if (d === this.day) return
    this.day = d
    this.paid.clear()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
