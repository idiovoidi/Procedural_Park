/**
 * Messages: one line under the top bar, clear of the crosshair, for every reward, refusal and
 * event. A message stays long enough to read, and a new one replaces it at once.
 */

import { GAME_CONFIG } from '@core/constants'
import { el, type IconName, icon } from '../kit'

type Tone = 'plain' | 'good' | 'warn'

/** The mark a message starts with says what it is about; it is drawn as an icon. */
const MARKS: ReadonlyArray<[string, IconName, Tone?]> = [
  ['❌', 'warn', 'warn'],
  ['⚠️', 'warn', 'warn'],
  ['⏳', 'clock', 'warn'],
  ['✅', 'check', 'good'],
  ['🔨', 'build'],
  ['🥣', 'stock'],
  ['🧺', 'collect', 'good'],
  ['🪤', 'bait'],
  ['📦', 'crate'],
  ['📖', 'book', 'good'],
  ['📸', 'photo', 'good'],
  ['📷', 'photo'],
  ['🥚', 'breed', 'good'],
  ['🐣', 'breed', 'good'],
  ['💰', 'market', 'good'],
  ['📜', 'board', 'good'],
  ['🧑‍🌾', 'staff'],
  ['🧭', 'maps'],
  ['🤝', 'trade'],
  ['⚔️', 'arena'],
  ['🚉', 'train'],
  ['🚂', 'train'],
  ['🎢', 'train'],
  ['🌙', 'moon'],
  ['☀️', 'sun'],
  ['💾', 'save', 'good'],
  ['📂', 'load'],
  ['🌐', 'online'],
  ['🏞️', 'star', 'good'],
  ['🏞', 'star', 'good'],
  ['⚙️', 'settings'],
  ['🌸', 'plant'],
  ['🐾', 'paw'],
]

/** Marks with no icon of their own: the words say enough. Faces stay, they are the message. */
const BARE_MARK = /^(?:🎨|🧬|🏡|🏠|🎁|🗑️|🔄|📥|📤|✏️|▶|⏺|⏹|⏸|👋|🎮)\s*/u

/** Split a message into its icon, tone and words. */
export function readMark(text: string): { icon: IconName | null; tone: Tone; words: string } {
  for (const [mark, name, tone] of MARKS) {
    if (text.startsWith(mark)) {
      return { icon: name, tone: tone ?? 'plain', words: text.slice(mark.length).trimStart() }
    }
  }
  return { icon: null, tone: 'plain', words: text.replace(BARE_MARK, '') }
}

/** How long a message needs to be read. */
export function readingTime(text: string): number {
  return GAME_CONFIG.TOAST_DURATION_MS + text.length * GAME_CONFIG.TOAST_MS_PER_CHARACTER
}

export class Toast {
  private toastEl: HTMLDivElement
  private loadingEl: HTMLDivElement
  private sprintIndicator: HTMLDivElement
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor() {
    this.toastEl = document.getElementById('toast') as HTMLDivElement
    this.loadingEl = document.getElementById('loading') as HTMLDivElement
    this.sprintIndicator = document.getElementById('sprint-indicator') as HTMLDivElement
  }

  public show(text: string, duration?: number) {
    const { icon: name, tone, words } = readMark(text)
    this.toastEl.className = tone
    this.toastEl.replaceChildren(...(name ? [icon(name)] : []), el('span', undefined, words))
    // The timer of an earlier message must not cut this one short.
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(
      () => this.toastEl.classList.add('hidden'),
      Math.max(duration ?? 0, readingTime(words))
    )
  }

  public showScore(score: number) {
    if (score > 0) {
      let message = `📷 Nice! +${score}`
      if (score > GAME_CONFIG.PHOTO_SCORE_EXCELLENT) message = `📷 Excellent! +${score}`
      else if (score > GAME_CONFIG.PHOTO_SCORE_GREAT) message = `📷 Great shot! +${score}`
      else if (score > GAME_CONFIG.PHOTO_SCORE_GOOD) message = `📷 Good! +${score}`

      this.show(message)
    } else {
      this.show('📷 Nothing in the shot')
    }
  }

  public showLoading(text = 'Loading') {
    const loadingText = this.loadingEl.querySelector('.loading-text') as HTMLDivElement
    loadingText.textContent = text
    this.loadingEl.classList.remove('hidden')
  }

  public hideLoading() {
    this.loadingEl.classList.add('hidden')
  }

  public showSprintIndicator() {
    this.sprintIndicator?.classList.remove('hidden')
  }

  public hideSprintIndicator() {
    this.sprintIndicator?.classList.add('hidden')
  }
}
