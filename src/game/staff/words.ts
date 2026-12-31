import type { Employee, Job, StaffStatus } from '@systems/staff'

const DOING: Record<Job, string> = {
  keeper: 'Feeding and tidying',
  groomer: 'Brushing and playing',
  vet: 'Doing check-ups',
}
export const UNPAID = 'Not working: there were no coins for their wage'
const TROUBLE: Record<Exclude<StaffStatus, 'working'>, string> = {
  resting: 'Waiting for a pen to look after',
  unpaid: UNPAID,
  noTrough: "Can't feed a pen: it has no trough",
  noFood: "Can't feed a pen: there are no coins for food",
}

/** What someone is doing, or why they aren't. */
export const describeStatus = (e: Pick<Employee, 'job' | 'status'>): string =>
  e.status === 'working' ? DOING[e.job] : TROUBLE[e.status]
