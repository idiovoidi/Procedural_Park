import type { CraftId } from '@systems/nests'
import type { Kit } from '../kit'
import { burrow } from './burrow'
import { cairn } from './cairn'
import { hut } from './hut'
import { lodge } from './lodge'
import { type Design, type NestLook, pieceRand, type Rand } from './pieces'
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

/**
 * Put a structure together at a stage of building and a state of repair (`wear` 0 new, 1 all but
 * gone). Returns where each piece ends in the kit's triangles, so a mesh of the finished thing
 * can show it going up piece by piece.
 */
export function raiseNest(
  kit: Kit,
  look: NestLook,
  { stage = 1, wear = 0, design = designNest(look) } = {}
): number[] {
  const pieces = [...design.home, ...design.more]
  const count = piecesAt(design, stage)
  const ends: number[] = []
  for (let i = 0; i < count; i++) {
    const piece = pieces[i]
    const rand = pieceRand(look.seed, i)
    const luck = pieceRand(look.seed, i, 0x77)()
    const hold = piece.loose * (piece.stacked ? 1 : 0.75 + luck * 0.5)
    const down = wear > 0 && hold > 1.05 - wear * 0.9
    if (!down) piece.draw(kit, rand)
    // Much of what falls is carried off or rots away
    else if (piece.rubble && luck < 0.45) piece.rubble(kit, rand)
    ends.push(kit.drawn)
  }
  return ends
}
