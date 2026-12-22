/** A pen's id ("pen-3") as the player reads it ("Pen 3"). Unknown shapes are shown as they are. */
export function penLabel(id: string): string {
  const n = /^pen-(\d+)$/.exec(id)?.[1]
  return n ? `Pen ${n}` : id
}
