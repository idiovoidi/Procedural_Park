import type { Genes } from './types'

/**
 * How far each shape gene stretches a part: a gene of 0 gives the first value, 1 the second,
 * 0.5 halfway. Kept here (not in the part builders) so the variety report can measure how much
 * two creatures of one species differ. Widened so individuals can be told apart
 * (docs/CREATURES.md, "Individuals look different").
 */
export const GENE_STRETCH = {
  /** Body width and height. */
  girth: [0.8, 1.2],
  /** Body length. */
  length: [0.8, 1.24],
  /** Head size before the creature's size is applied, in world units. */
  head: [0.38, 0.76],
  /** Leg, arm and fin length. */
  limb: [0.75, 1.35],
  /** Wing span. */
  wing: [0.8, 1.4],
} as const satisfies Partial<Record<keyof Genes, readonly [number, number]>>

export type StretchedGene = keyof typeof GENE_STRETCH

export function stretch(gene: StretchedGene, value: number): number {
  const [low, high] = GENE_STRETCH[gene]
  return low + (high - low) * value
}
