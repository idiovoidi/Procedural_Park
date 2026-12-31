import type { Job, StaffStatus } from '@systems/staff'

/**
 * Icons for the park's employees, in the same line style as ui/kit/icons (from Lucide, ISC
 * License). Kept apart from that set so they are fetched with the employees, not before the game
 * starts.
 */
const JOBS: Record<Job, string> = {
  // A pail
  keeper:
    '<path d="M4 9h16l-1.6 10.2a2 2 0 0 1-2 1.8H7.6a2 2 0 0 1-2-1.8z"/><path d="M4 9a8 6 0 0 1 16 0"/><path d="M8.5 13.5h7"/>',
  groomer:
    '<path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/>',
  vet: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
}

/** What shows over someone's head when they aren't getting on with it. */
const TROUBLES: Partial<Record<StaffStatus, string>> = {
  unpaid:
    '<circle cx="12" cy="12" r="9"/><path d="M12 7v10"/><path d="M15 9.2c-.6-.9-1.7-1.3-3-1.3-1.7 0-2.9.8-2.9 2 0 2.9 6 1.3 6 4.2 0 1.3-1.3 2.1-3.1 2.1-1.500 0-2.700-.5-3.300-1.500"/>',
  noTrough:
    '<path d="M4 12a1 1 0 0 0-.99 1.133A9 9 0 0 0 12 21a9 9 0 0 0 8.99-7.867A1 1 0 0 0 20 12z"/><path d="M12 3v3"/><path d="M12 9h.01"/>',
  noFood:
    '<path d="M4 12a1 1 0 0 0-.99 1.133A9 9 0 0 0 12 21a9 9 0 0 0 8.99-7.867A1 1 0 0 0 20 12z"/><path d="M12 3v3"/><path d="M12 9h.01"/>',
}

const svg = (shape: string, className: string): SVGSVGElement => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  node.setAttribute('viewBox', '0 0 24 24')
  node.setAttribute('class', `icon ${className}`.trim())
  node.setAttribute('aria-hidden', 'true')
  node.innerHTML = shape
  return node
}

export const jobIcon = (job: Job, className = ''): SVGSVGElement => svg(JOBS[job], className)

/** The drawing itself, for a sign in the park. */
export const jobShape = (job: Job): string => JOBS[job]
export const troubleShape = (status: StaffStatus): string | null => TROUBLES[status] ?? null
