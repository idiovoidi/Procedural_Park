import { OPTIONAL_PARTS } from '@systems/breeding'
import {
  type Contract,
  describeContract,
  describeRequirement,
  type Requirement,
} from '@systems/contracts'
import type { Genome } from '@systems/creatures/genome'

export interface AssistantTargetOption {
  /** Stable id for the target ('' is "no target"). */
  id: string
  label: string
  target: Requirement[]
}

/** A stable id for a target, so the panel can show which option is chosen. */
export function targetId(target: readonly Requirement[]): string {
  return target.map((r) => `${r.kind}:${r.value}`).join('+')
}

/** Rarity tiers a target can ask for: uncommon (1) to legendary (4). */
const TIERS = [1, 2, 3, 4]

/**
 * What a breeders' assistant can be told to breed toward: each open contract's whole ask, then
 * single traits the pen's residents have (archetype, size, a part) and a minimum rarity. The
 * current target is kept in the list even if nobody in the pen has it any more.
 */
export function assistantTargets(
  residents: readonly Genome[],
  contracts: ReadonlyArray<Pick<Contract, 'requirements'>>,
  current: readonly Requirement[] = []
): AssistantTargetOption[] {
  const options: AssistantTargetOption[] = [
    { id: '', label: 'No target (does not breed)', target: [] },
  ]
  const seen = new Set([''])
  const add = (target: Requirement[], label: string) => {
    const id = targetId(target)
    if (seen.has(id)) return
    seen.add(id)
    options.push({ id, label, target })
  }

  for (const contract of contracts) {
    add([...contract.requirements], `Contract: ${describeContract(contract)}`)
  }
  const traits: Requirement[] = []
  for (const value of new Set(residents.map((g) => g.archetype))) {
    traits.push({ kind: 'archetype', value })
  }
  for (const value of new Set(residents.map((g) => g.size))) traits.push({ kind: 'size', value })
  for (const [label, has] of OPTIONAL_PARTS) {
    if (residents.some(has)) traits.push({ kind: 'part', value: label })
  }
  for (const value of TIERS) traits.push({ kind: 'tier', value })
  for (const r of traits) add([r], describeRequirement(r))

  if (current.length > 0) add([...current], current.map(describeRequirement).join(' · '))
  return options
}
