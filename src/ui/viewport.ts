/**
 * How much room the play screen has, as classes on <html> that the styles go by.
 *
 * Media queries can't do this: the interface size setting makes everything bigger inside the same
 * window, so a large window at the largest size has as little room as a small one.
 */

/** Below this many (interface-size) pixels wide the class applies. */
const WIDTHS: ReadonlyArray<readonly [className: string, below: number]> = [
  ['fit-mid', 1270],
  ['fit-small', 880],
  ['fit-narrow', 700],
  ['fit-phone', 460],
]
const SHORT_BELOW = 520

/** The classes for a window of this size with the interface scaled by `scale`. */
export function fitClasses(width: number, height: number, scale: number): string[] {
  const factor = Number.isFinite(scale) && scale > 0 ? scale : 1
  const classes = WIDTHS.filter(([, below]) => width / factor < below).map(([name]) => name)
  if (height / factor < SHORT_BELOW) classes.push('fit-short')
  return classes
}

const ALL = [...WIDTHS.map(([name]) => name), 'fit-short']

/** Keep the classes, and the height of the top bar, current. Returns a function that stops. */
export function watchViewport(root: HTMLElement = document.documentElement): () => void {
  const top = document.getElementById('hud-top')
  const update = () => {
    const now = fitClasses(window.innerWidth, window.innerHeight, Number(root.dataset.uiScale ?? 1))
    for (const name of ALL) root.classList.toggle(name, now.includes(name))
    // Messages and the pen board sit under the top bar, however many rows it wraps to.
    if (top?.offsetHeight) root.style.setProperty('--hud-top', `${top.offsetHeight}px`)
  }
  update()
  window.addEventListener('resize', update)
  const scale = new MutationObserver(update)
  scale.observe(root, { attributes: true, attributeFilter: ['data-ui-scale'] })
  const size = top && 'ResizeObserver' in window ? new ResizeObserver(update) : null
  if (top) size?.observe(top)
  return () => {
    window.removeEventListener('resize', update)
    scale.disconnect()
    size?.disconnect()
  }
}
