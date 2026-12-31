import type { CraftId } from '@systems/nests'
import type { Kit } from '../kit'
import { burrow } from './burrow'
import { cairn } from './cairn'
import { hut } from './hut'
import { lodge } from './lodge'
import { type Design, type NestLook, type Piece, pieceRand, type Rand } from './pieces'
import { spire } from './spire'
import { weave } from './weave'

export type { Design, NestLook, Piece } from './pieces'

const CRAFTS: Record<CraftId, (look: NestLook, rand: Rand) => Design> = {
  weave,
  burrow,
  spire,
  lodge,
  cairn,
  hut,
}

/** The whole design a builder has in mind, the same every time for the same look. */
export const designNest = (look: NestLook): Design =>
  CRAFTS[look.craft](look, pieceRand(look.seed, 0, 0x6465))

/** How many pieces stand at a stage: 0 to 1 raises the home, 1 to 2 adds the rest. */
export function piecesAt(design: Design, stage: number): number {
  const { home, more } = design
  return (
    Math.round(home.length * Math.min(1, Math.max(0, stage))) +
    Math.round(more.length * Math.min(1, Math.max(0, stage - 1)))
  )
}

export interface Raising {
  /** How far it has got: 0 to 1 the home, to 2 the rest. */
  stage?: number
  /** 0 new, 1 all but gone. */
  wear?: number
  design?: Design
  /** Only what can be made out from far off. */
  far?: boolean
  /** Pieces a later one will cover too: for a part (the home, or the rest) still going up. */
  open?: boolean
}

/**
 * Put a structure together, a piece at each step, so a caller can spread the work over frames.
 * Ends with where each piece ends in the kit's triangles: a mesh of the finished thing can show
 * itself going up by drawing only so far.
 */
export function* raising(
  kit: Kit,
  look: NestLook,
  options: Raising = {}
): Generator<void, number[]> {
  const { stage = 1, wear = 0, design = designNest(look), far = false, open = false } = options
  const pieces = [...design.home, ...design.more]
  const count = piecesAt(design, stage)
  const ends: number[] = []
  const falls = (piece: Piece, luck: number) =>
    wear > 0 && piece.loose * (piece.stacked ? 1 : 0.75 + luck * 0.5) > 1.05 - wear * 0.9
  for (let i = 0; i < count; i++) {
    const piece = pieces[i]
    const rand = pieceRand(look.seed, i)
    const luck = pieceRand(look.seed, i, 0x77)()
    const isHome = i < design.home.length
    const complete = stage >= (isHome ? 1 : 2) && !(open && (stage <= 1 || !isHome))
    const hidden = piece.under && complete && wear < 0.3
    if (!hidden && !(far && piece.fine)) {
      if (!falls(piece, luck)) piece.draw(kit, rand, far)
      // Much of what falls is carried off or rots away
      else if (piece.rubble && luck < 0.45) piece.rubble(kit, rand)
    }
    ends.push(kit.drawn)
    yield
  }
  if (far && stage >= 1) {
    for (const piece of design.far ?? []) if (!falls(piece, 0.5)) piece.draw(kit, () => 0.5)
  }
  return ends
}

/** The same all at once. */
export function raiseNest(kit: Kit, look: NestLook, options: Raising = {}): number[] {
  const work = raising(kit, look, options)
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}
