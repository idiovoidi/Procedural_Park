/**
 * Render a consistent error state into the loading container.
 *
 * Players always see a one-line reason, so a failure on the live site can be reported and
 * diagnosed. The full stack trace is only shown in development.
 */

/** Escape text for safe use inside innerHTML. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** A short, human-readable reason for an unknown thrown value (empty if there is none). */
export function errorReason(error: unknown): string {
  if (error === undefined || error === null) return ''
  if (error instanceof Error) {
    const message = error.message.trim()
    return message ? `${error.name}: ${message}` : error.name
  }
  if (typeof error === 'string') return error.trim()
  try {
    return JSON.stringify(error) ?? String(error)
  } catch {
    return String(error)
  }
}

export function showErrorScreen(message: string, error?: unknown, title: string = 'Error'): void {
  const loadingEl = document.getElementById('loading')
  if (!loadingEl) return

  const reason = errorReason(error)
  const reasonLine = reason
    ? `<p style="margin-bottom: 1rem; color: #fbbf24; font-size: 0.85rem; max-width: 600px; overflow-wrap: anywhere;">Reason: ${escapeHtml(
        reason
      )}</p>`
    : ''

  const errorDetails =
    import.meta.env.DEV && error instanceof Error && error.stack
      ? `<pre style="margin-top: 1rem; text-align: left; font-size: 0.75rem; color: #fbbf24; max-width: 600px; overflow: auto;">${escapeHtml(
          error.stack
        )}</pre>`
      : ''

  loadingEl.innerHTML = `
    <div style="text-align: center; color: #ef4444;">
      <h2 style="margin-bottom: 1rem;">⚠️ ${escapeHtml(title)}</h2>
      <p style="margin-bottom: 1rem;">${escapeHtml(message)}</p>
      ${reasonLine}
      <button
        onclick="location.reload()"
        style="padding: 0.5rem 1rem; background: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer;"
      >
        Reload Page
      </button>
      ${errorDetails}
    </div>
  `
  loadingEl.classList.remove('hidden')
}
